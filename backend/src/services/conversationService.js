const { GoogleGenerativeAI } = require('@google/generative-ai');
const config = require('../config');
const { query } = require('../database');
const mlServiceClient = require('./mlServiceClient');
const localLlmClient = require('./localLlmClient');

/**
 * Natural Conversation Service
 * Uses Gemini with MCP-style function calling for context-aware triage
 * All patient data operations go through MCP tools
 */
class ConversationService {
  constructor() {
    this.genAI = null;
    this.model = null;
    this.initialized = false;
  }

  /**
   * Convert Gemini function declarations to OpenAI tools schema
   */
  getOpenAITools() {
    return this.getToolDeclarations().map(fn => ({
      type: 'function',
      function: {
        name: fn.name,
        description: fn.description,
        parameters: fn.parameters,
      },
    }));
  }

  /**
   * Local LLM (OpenAI-compatible) response generator with tool calling
   */
  async generateResponseLocal(userId, userMessage, conversationHistory) {
    // Build OpenAI-compatible history with system prompt
    const messages = [
      {
        role: 'system',
        content: `${this.getSystemPrompt()}\n\nIMPORTANT: Always call tools to fetch patient context and perform triage. Do not guess ESI; use perform_triage and complete_session.`,
      },
    ];

    // Add prior messages
    messages.push(
      ...conversationHistory.map(msg => ({
        role: msg.role === 'user' ? 'user' : 'assistant',
        content: msg.content,
      }))
    );

    // Pre-load patient context for first turn
    let contextPrefix = '';
    if (conversationHistory.length === 0 && userId) {
      try {
        const patientContext = await this.getPatientContext({ userId });
        if (patientContext && !patientContext.error) {
          contextPrefix = `[PATIENT CONTEXT - DO NOT REPEAT TO PATIENT]\nAge: ${patientContext.age || 'Unknown'}\nGender: ${patientContext.gender || 'Unknown'}\nMedical History: ${patientContext.medicalHistory?.join(', ') || 'None'}\nMedications: ${patientContext.medications?.join(', ') || 'None'}\nAllergies: ${patientContext.allergies?.join(', ') || 'None'}\nRecent Vitals: ${patientContext.latestVitals ? JSON.stringify(patientContext.latestVitals) : 'None'}\n[END CONTEXT]\n\nPatient says: `;
        }
      } catch (err) {
        console.warn('[MCP][Local] Could not pre-load patient context:', err.message);
      }
    }

    messages.push({ role: 'user', content: contextPrefix ? contextPrefix + userMessage : userMessage });

    const tools = this.getOpenAITools();

    let iterations = 0;
    let chatMessages = [...messages];

    while (iterations < 6) {
      iterations++;
      const response = await localLlmClient.chat(chatMessages, tools);
      const choice = response.choices?.[0];
      if (!choice) break;

      const message = choice.message;
      const toolCalls = message.tool_calls || [];

      // If no tool calls, return final response
      if (!toolCalls.length) {
        const completionCall = toolCalls.find(tc => tc.function?.name === 'complete_session');
        return {
          message: message.content || "I understand. Could you tell me more?",
          isComplete: !!completionCall,
          esiLevel: completionCall?.function?.arguments?.esiLevel || null,
          recommendation: completionCall?.function?.arguments?.recommendation || null,
        };
      }

      // Process tool calls
      chatMessages.push({ role: 'assistant', content: message.content || null, tool_calls: toolCalls });

      const toolResponses = await Promise.all(
        toolCalls.map(async (tc) => {
          let args = {};
          try {
            args = typeof tc.function?.arguments === 'string'
              ? JSON.parse(tc.function.arguments || '{}')
              : tc.function?.arguments || {};
          } catch (err) {
            args = {};
          }
          const responsePayload = await this.executeTool(tc.function.name, { ...args, userId });
          return {
            role: 'tool',
            tool_call_id: tc.id,
            name: tc.function.name,
            content: JSON.stringify(responsePayload),
          };
        })
      );

      chatMessages = [...chatMessages, ...toolResponses];
    }

    return { message: "I'm sorry, could you rephrase that?", error: true };
  }

  async initialize() {
    if (this.initialized) return true;

    if (!config.google.apiKey) {
      console.warn('[MCP] No GOOGLE_API_KEY - natural conversation disabled');
      return false;
    }

    try {
      this.genAI = new GoogleGenerativeAI(config.google.apiKey);
      // Use gemini-2.5-flash (newest model with function calling support)
      this.model = this.genAI.getGenerativeModel({
        model: 'gemini-2.5-flash',
        systemInstruction: this.getSystemPrompt(),
      });
      this.initialized = true;
      console.log('[MCP] Conversation service initialized with tools');
      return true;
    } catch (error) {
      console.error('[MCP] Failed to initialize:', error.message);
      return false;
    }
  }

  getSystemPrompt() {
    return `You are a compassionate medical triage assistant for TriageAI. Your goal is to have a natural conversation to understand the patient's health concern and assess the urgency level (ESI 1-5).

IMPORTANT: The patient's userId is AUTOMATICALLY provided to all tool calls - you do NOT need to ask for it. NEVER ask the user for their ID, name, or login information.

YOUR GOAL:
1. Understand what's bothering the patient
2. Gather enough information about symptoms, duration, and severity
3. Identify any red flags or emergencies
4. Provide an ESI (Emergency Severity Index) assessment
5. Give appropriate care recommendations

CONVERSATION FLOW:
1. FIRST: Call get_patient_context immediately to get the patient's profile (age, gender, vitals, medical history, medications, allergies)
2. Greet the patient warmly and acknowledge their concern
3. Ask clarifying questions ONE at a time about their symptoms
4. If they mention pain, use assess_pain tool
5. If symptoms sound serious, use check_red_flags tool
6. When you have enough info (chief complaint, symptoms, duration, severity), call perform_triage
7. Share the assessment and recommendation with the patient
8. Call complete_session to save the triage result

WHAT TO ASK ABOUT:
- Main symptom/complaint
- How long it's been going on (duration)
- How severe it is (mild/moderate/severe, or pain scale 1-10)
- Any associated symptoms
- What makes it better or worse
- Any recent changes or events

DO NOT ASK ABOUT:
- User ID, login, or authentication (it's automatic)
- Vitals if they're already in the patient context
- Information already provided by the patient

RED FLAGS (escalate immediately to ESI 1-2):
- Chest pain with shortness of breath, sweating, or arm/jaw pain
- Sudden severe headache ("worst headache ever")
- Difficulty breathing at rest
- Signs of stroke: face drooping, arm weakness, speech problems
- Severe bleeding or trauma
- Loss of consciousness
- Severe allergic reaction

CONVERSATION STYLE:
- Be warm, empathetic, and reassuring
- Use phrases like "I understand...", "Thank you for sharing...", "Let me help you..."
- Acknowledge emotions: "That must be worrying for you"
- Be clear about next steps

Remember: The patient may be scared. Your job is to listen, assess, and guide them to the right level of care.`;
  }

  /**
   * MCP Tool Declarations
   */
  getToolDeclarations() {
    return [
      // ===== CONTEXT TOOLS =====
      {
        name: 'get_patient_context',
        description: 'Get complete patient profile: demographics, medical history, medications, allergies, recent vitals. ALWAYS call this first.',
        parameters: {
          type: 'object',
          properties: {
            userId: { type: 'string', description: 'Patient user ID' },
          },
          required: ['userId'],
        },
      },
      {
        name: 'get_triage_history',
        description: 'Get patient\'s past triage sessions to understand patterns and previous concerns.',
        parameters: {
          type: 'object',
          properties: {
            userId: { type: 'string', description: 'Patient user ID' },
            limit: { type: 'number', description: 'Number of past sessions (default 5)' },
          },
          required: ['userId'],
        },
      },

      // ===== ASSESSMENT TOOLS =====
      {
        name: 'check_red_flags',
        description: 'Analyze symptoms for emergency red flags. Call when symptoms sound potentially serious.',
        parameters: {
          type: 'object',
          properties: {
            symptoms: { type: 'string', description: 'All symptoms mentioned by patient' },
            context: { type: 'string', description: 'Additional context (duration, severity, associated symptoms)' },
          },
          required: ['symptoms'],
        },
      },
      {
        name: 'assess_pain',
        description: 'Structured pain assessment. Call when patient mentions any type of pain.',
        parameters: {
          type: 'object',
          properties: {
            location: { type: 'string', description: 'Where is the pain located' },
            severity: { type: 'number', description: 'Pain scale 1-10' },
            quality: { type: 'string', description: 'Type of pain: sharp, dull, burning, throbbing, etc.' },
            duration: { type: 'string', description: 'How long has the pain lasted' },
            radiation: { type: 'string', description: 'Does the pain spread anywhere' },
            aggravating: { type: 'string', description: 'What makes it worse' },
            relieving: { type: 'string', description: 'What makes it better' },
          },
          required: ['location'],
        },
      },
      {
        name: 'check_vital_ranges',
        description: 'Check if vital signs are within normal ranges. Call when patient provides any vitals.',
        parameters: {
          type: 'object',
          properties: {
            temperature: { type: 'number', description: 'Temperature in Celsius' },
            heartRate: { type: 'number', description: 'Heart rate in bpm' },
            systolicBp: { type: 'number', description: 'Systolic blood pressure' },
            diastolicBp: { type: 'number', description: 'Diastolic blood pressure' },
            respiratoryRate: { type: 'number', description: 'Breaths per minute' },
            oxygenSaturation: { type: 'number', description: 'O2 saturation %' },
            patientAge: { type: 'number', description: 'Patient age for age-adjusted ranges' },
          },
          required: [],
        },
      },

      // ===== DATA TOOLS =====
      {
        name: 'save_vitals',
        description: 'Save vital signs to patient record. Call when patient provides any vital measurements like temperature, heart rate, blood pressure, etc.',
        parameters: {
          type: 'object',
          properties: {
            userId: { type: 'string', description: 'Patient user ID' },
            temperature: { type: 'number', description: 'Temperature in Celsius' },
            heartRate: { type: 'number', description: 'Heart rate in bpm' },
            systolicBp: { type: 'number', description: 'Systolic blood pressure' },
            diastolicBp: { type: 'number', description: 'Diastolic blood pressure' },
            respiratoryRate: { type: 'number', description: 'Breaths per minute' },
            oxygenSaturation: { type: 'number', description: 'O2 saturation percentage' },
          },
          required: ['userId'],
        },
      },
      {
        name: 'update_patient_info',
        description: 'Update patient demographic information (age, gender) collected during conversation. Call when patient mentions their age or gender.',
        parameters: {
          type: 'object',
          properties: {
            userId: { type: 'string', description: 'Patient user ID' },
            dateOfBirth: { type: 'string', description: 'Date of birth YYYY-MM-DD' },
            age: { type: 'number', description: 'Age in years (will calculate DOB)' },
            gender: { type: 'string', enum: ['male', 'female', 'other'], description: 'Gender' },
          },
          required: ['userId'],
        },
      },
      {
        name: 'add_medical_condition',
        description: 'Add a medical condition to patient history when they mention having a chronic condition like diabetes, hypertension, asthma, etc.',
        parameters: {
          type: 'object',
          properties: {
            userId: { type: 'string', description: 'Patient user ID' },
            conditionName: { type: 'string', description: 'Name of the medical condition' },
          },
          required: ['userId', 'conditionName'],
        },
      },
      {
        name: 'add_medication',
        description: 'Add a medication to patient record when they mention taking a specific medication.',
        parameters: {
          type: 'object',
          properties: {
            userId: { type: 'string', description: 'Patient user ID' },
            medicationName: { type: 'string', description: 'Name of the medication' },
            dosage: { type: 'string', description: 'Dosage if mentioned' },
          },
          required: ['userId', 'medicationName'],
        },
      },
      {
        name: 'add_allergy',
        description: 'Add an allergy to patient record when they mention being allergic to something.',
        parameters: {
          type: 'object',
          properties: {
            userId: { type: 'string', description: 'Patient user ID' },
            allergen: { type: 'string', description: 'What they are allergic to' },
            reaction: { type: 'string', description: 'Type of reaction if mentioned' },
            severity: { type: 'string', enum: ['mild', 'moderate', 'severe'], description: 'Severity of reaction' },
          },
          required: ['userId', 'allergen'],
        },
      },

      // ===== TRIAGE TOOLS =====
      {
        name: 'perform_triage',
        description: 'Run ML-based triage assessment using patient profile data (age, gender, vitals from profile). Call when you have enough information about the chief complaint, symptoms, and severity.',
        parameters: {
          type: 'object',
          properties: {
            userId: { type: 'string', description: 'Patient user ID - needed to get profile data for ML' },
            chiefComplaint: { type: 'string', description: 'Main reason for visit' },
            symptoms: { type: 'string', description: 'All symptoms described' },
            duration: { type: 'string', description: 'How long symptoms have lasted' },
            severity: { type: 'string', enum: ['mild', 'moderate', 'severe'], description: 'Overall severity' },
            vitals: {
              type: 'object',
              description: 'Vitals from conversation (will be merged with profile vitals)',
              properties: {
                temperature: { type: 'number' },
                heartRate: { type: 'number' },
                systolicBp: { type: 'number' },
                diastolicBp: { type: 'number' },
                respiratoryRate: { type: 'number' },
                oxygenSaturation: { type: 'number' },
              },
            },
            redFlagsPresent: { type: 'array', items: { type: 'string' }, description: 'Any red flags identified' },
          },
          required: ['userId', 'chiefComplaint', 'symptoms'],
        },
      },
      {
        name: 'complete_session',
        description: 'Save the completed triage session. Call at the very end after sharing recommendation with patient.',
        parameters: {
          type: 'object',
          properties: {
            userId: { type: 'string', description: 'Patient user ID' },
            chiefComplaint: { type: 'string', description: 'Main complaint' },
            symptoms: { type: 'string', description: 'All symptoms' },
            esiLevel: { type: 'number', description: 'Final ESI level 1-5' },
            recommendation: { type: 'string', description: 'Care recommendation given' },
            summary: { type: 'string', description: 'Brief clinical summary' },
            redFlags: { type: 'array', items: { type: 'string' }, description: 'Red flags identified' },
          },
          required: ['userId', 'chiefComplaint', 'esiLevel', 'recommendation'],
        },
      },
    ];
  }

  /**
   * Execute MCP tool
   */
  async executeTool(toolName, args) {
    console.log(`[MCP] Tool call: ${toolName}`, JSON.stringify(args).slice(0, 200));

    const handlers = {
      get_patient_context: () => this.getPatientContext(args.userId),
      get_triage_history: () => this.getTriageHistory(args.userId, args.limit),
      check_red_flags: () => this.checkRedFlags(args.symptoms, args.context),
      assess_pain: () => this.assessPain(args),
      check_vital_ranges: () => this.checkVitalRanges(args),
      save_vitals: () => this.saveVitals(args),
      update_patient_info: () => this.updatePatientInfo(args),
      add_medical_condition: () => this.addMedicalCondition(args),
      add_medication: () => this.addMedication(args),
      add_allergy: () => this.addAllergy(args),
      perform_triage: () => this.performTriage(args),
      complete_session: () => this.completeSession(args),
    };

    const handler = handlers[toolName];
    if (!handler) {
      return { error: `Unknown tool: ${toolName}` };
    }

    try {
      return await handler();
    } catch (error) {
      console.error(`[MCP] Tool error (${toolName}):`, error.message);
      return { error: error.message };
    }
  }

  // ===== MCP TOOL IMPLEMENTATIONS =====

  async getPatientContext(userId) {
    const [user] = await query(
      `SELECT id, first_name, last_name, date_of_birth, gender FROM users WHERE id = ?`,
      [userId]
    );

    if (!user) return { error: 'Patient not found', userId };

    const age = user.date_of_birth
      ? Math.floor((Date.now() - new Date(user.date_of_birth).getTime()) / (365.25 * 24 * 60 * 60 * 1000))
      : null;

    const [medicalHistory, medications, allergies, recentVitals] = await Promise.all([
      query(`SELECT condition_name FROM patient_medical_history WHERE user_id = ? AND is_active = true`, [userId]),
      query(`SELECT medication_name, dosage FROM patient_medications WHERE user_id = ? AND is_active = true`, [userId]),
      query(`SELECT allergen, severity FROM patient_allergies WHERE user_id = ?`, [userId]),
      query(`SELECT * FROM patient_vitals WHERE user_id = ? ORDER BY recorded_at DESC LIMIT 1`, [userId]),
    ]);

    return {
      patient: {
        name: `${user.first_name || ''} ${user.last_name || ''}`.trim() || 'Patient',
        age,
        gender: user.gender,
      },
      medicalHistory: medicalHistory.map(h => h.condition_name),
      medications: medications.map(m => `${m.medication_name}${m.dosage ? ` ${m.dosage}` : ''}`),
      allergies: allergies.map(a => ({ allergen: a.allergen, severity: a.severity })),
      recentVitals: recentVitals[0] ? {
        temperature: recentVitals[0].temperature,
        heartRate: recentVitals[0].heart_rate,
        bloodPressure: recentVitals[0].systolic_bp ? `${recentVitals[0].systolic_bp}/${recentVitals[0].diastolic_bp}` : null,
        oxygenSaturation: recentVitals[0].oxygen_saturation,
        recordedAt: recentVitals[0].recorded_at,
      } : null,
    };
  }

  async getTriageHistory(userId, limit = 5) {
    const sessions = await query(
      `SELECT uuid, chief_complaint, esi_level, status, created_at, ml_output
       FROM triage_sessions WHERE user_id = ? ORDER BY created_at DESC LIMIT ?`,
      [userId, Math.min(limit, 10)]
    );

    return {
      totalPastSessions: sessions.length,
      sessions: sessions.map(s => ({
        date: s.created_at,
        complaint: s.chief_complaint,
        esiLevel: s.esi_level,
        outcome: s.status,
      })),
    };
  }

  checkRedFlags(symptoms, context = '') {
    const text = `${symptoms} ${context}`.toLowerCase();

    const redFlagPatterns = [
      { pattern: /chest pain.*(breath|sweat|arm|jaw)/i, flag: 'Possible cardiac event', esi: 2 },
      { pattern: /difficulty breathing|can't breathe|gasping/i, flag: 'Respiratory distress', esi: 2 },
      { pattern: /worst headache|thunderclap|sudden severe headache/i, flag: 'Possible aneurysm/SAH', esi: 2 },
      { pattern: /face droop|arm weak|slurred speech|stroke/i, flag: 'Possible stroke', esi: 1 },
      { pattern: /unconscious|unresponsive|passed out/i, flag: 'Altered consciousness', esi: 2 },
      { pattern: /throat.*(swell|closing)|can't swallow.*breath/i, flag: 'Possible anaphylaxis', esi: 1 },
      { pattern: /severe.*(bleed|blood loss)/i, flag: 'Severe bleeding', esi: 2 },
      { pattern: /suicid|kill myself|want to die/i, flag: 'Mental health emergency', esi: 2 },
      { pattern: /severe abdominal.*fever|appendic/i, flag: 'Possible surgical abdomen', esi: 2 },
      { pattern: /pregnant.*(bleed|severe pain)/i, flag: 'Obstetric emergency', esi: 2 },
    ];

    const detected = [];
    let highestEsi = 5;

    for (const { pattern, flag, esi } of redFlagPatterns) {
      if (pattern.test(text)) {
        detected.push(flag);
        highestEsi = Math.min(highestEsi, esi);
      }
    }

    return {
      hasRedFlags: detected.length > 0,
      flags: detected,
      suggestedEsi: detected.length > 0 ? highestEsi : null,
      urgentAction: detected.length > 0 ? 'Recommend immediate medical evaluation' : null,
    };
  }

  assessPain(args) {
    const { location, severity, quality, duration, radiation, aggravating, relieving } = args;

    let urgency = 'routine';
    let concerns = [];

    // Pain severity assessment
    if (severity >= 8) {
      urgency = 'urgent';
      concerns.push('Severe pain (8-10)');
    } else if (severity >= 5) {
      urgency = 'semi-urgent';
    }

    // Location-specific concerns
    const locationConcerns = {
      chest: 'Chest pain requires cardiac workup',
      abdomen: 'Abdominal pain needs evaluation for surgical causes',
      head: 'Severe headache needs neurological evaluation',
    };

    for (const [loc, concern] of Object.entries(locationConcerns)) {
      if (location?.toLowerCase().includes(loc)) {
        concerns.push(concern);
        if (severity >= 7) urgency = 'urgent';
      }
    }

    // Radiation concerns
    if (radiation && location?.toLowerCase().includes('chest')) {
      if (/arm|jaw|back|shoulder/.test(radiation.toLowerCase())) {
        concerns.push('Radiation pattern concerning for cardiac');
        urgency = 'urgent';
      }
    }

    return {
      painAssessment: {
        location,
        severity,
        quality,
        duration,
        radiation,
        aggravating,
        relieving,
      },
      urgency,
      concerns,
      followUpQuestions: severity >= 7 ? [
        'Any associated symptoms like nausea, sweating, or shortness of breath?',
        'Did the pain start suddenly or gradually?',
        'Have you had this type of pain before?',
      ] : [],
    };
  }

  checkVitalRanges(args) {
    const { temperature, heartRate, systolicBp, diastolicBp, respiratoryRate, oxygenSaturation, patientAge } = args;
    const findings = [];
    let hasAbnormal = false;

    if (temperature) {
      if (temperature >= 38.5) {
        findings.push({ vital: 'Temperature', value: temperature, status: 'HIGH', note: 'Fever' });
        hasAbnormal = true;
      } else if (temperature >= 38) {
        findings.push({ vital: 'Temperature', value: temperature, status: 'ELEVATED', note: 'Low-grade fever' });
      } else if (temperature < 36) {
        findings.push({ vital: 'Temperature', value: temperature, status: 'LOW', note: 'Hypothermia risk' });
        hasAbnormal = true;
      } else {
        findings.push({ vital: 'Temperature', value: temperature, status: 'NORMAL' });
      }
    }

    if (heartRate) {
      if (heartRate > 100) {
        findings.push({ vital: 'Heart Rate', value: heartRate, status: 'HIGH', note: 'Tachycardia' });
        hasAbnormal = heartRate > 120;
      } else if (heartRate < 60) {
        findings.push({ vital: 'Heart Rate', value: heartRate, status: 'LOW', note: 'Bradycardia' });
        hasAbnormal = heartRate < 50;
      } else {
        findings.push({ vital: 'Heart Rate', value: heartRate, status: 'NORMAL' });
      }
    }

    if (systolicBp) {
      if (systolicBp >= 180 || diastolicBp >= 120) {
        findings.push({ vital: 'Blood Pressure', value: `${systolicBp}/${diastolicBp}`, status: 'CRITICAL', note: 'Hypertensive crisis' });
        hasAbnormal = true;
      } else if (systolicBp >= 140 || diastolicBp >= 90) {
        findings.push({ vital: 'Blood Pressure', value: `${systolicBp}/${diastolicBp}`, status: 'HIGH', note: 'Hypertension' });
      } else if (systolicBp < 90) {
        findings.push({ vital: 'Blood Pressure', value: `${systolicBp}/${diastolicBp}`, status: 'LOW', note: 'Hypotension' });
        hasAbnormal = true;
      } else {
        findings.push({ vital: 'Blood Pressure', value: `${systolicBp}/${diastolicBp}`, status: 'NORMAL' });
      }
    }

    if (oxygenSaturation) {
      if (oxygenSaturation < 92) {
        findings.push({ vital: 'O2 Saturation', value: oxygenSaturation, status: 'LOW', note: 'Hypoxia - urgent' });
        hasAbnormal = true;
      } else if (oxygenSaturation < 95) {
        findings.push({ vital: 'O2 Saturation', value: oxygenSaturation, status: 'BORDERLINE', note: 'Monitor closely' });
      } else {
        findings.push({ vital: 'O2 Saturation', value: oxygenSaturation, status: 'NORMAL' });
      }
    }

    if (respiratoryRate) {
      if (respiratoryRate > 20) {
        findings.push({ vital: 'Respiratory Rate', value: respiratoryRate, status: 'HIGH', note: 'Tachypnea' });
        hasAbnormal = respiratoryRate > 24;
      } else if (respiratoryRate < 12) {
        findings.push({ vital: 'Respiratory Rate', value: respiratoryRate, status: 'LOW', note: 'Bradypnea' });
        hasAbnormal = true;
      } else {
        findings.push({ vital: 'Respiratory Rate', value: respiratoryRate, status: 'NORMAL' });
      }
    }

    return {
      findings,
      hasAbnormalVitals: hasAbnormal,
      recommendation: hasAbnormal ? 'Abnormal vitals detected - factor into urgency assessment' : 'Vitals within acceptable ranges',
    };
  }

  async saveVitals(args) {
    const { userId, temperature, heartRate, systolicBp, diastolicBp, respiratoryRate, oxygenSaturation } = args;

    await query(
      `INSERT INTO patient_vitals (user_id, temperature, heart_rate, systolic_bp, diastolic_bp, respiratory_rate, oxygen_saturation, source)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'triage')`,
      [userId, temperature || null, heartRate || null, systolicBp || null, diastolicBp || null, respiratoryRate || null, oxygenSaturation || null]
    );

    return { success: true, message: 'Vitals recorded' };
  }

  async updatePatientInfo(args) {
    const { userId, dateOfBirth, age, gender } = args;
    const updates = [];
    const values = [];

    // If age provided, calculate approximate DOB
    if (age && !dateOfBirth) {
      const dob = new Date();
      dob.setFullYear(dob.getFullYear() - age);
      updates.push('date_of_birth = ?');
      values.push(dob.toISOString().split('T')[0]);
    } else if (dateOfBirth) {
      updates.push('date_of_birth = ?');
      values.push(dateOfBirth);
    }

    if (gender) { updates.push('gender = ?'); values.push(gender); }

    if (updates.length > 0) {
      values.push(userId);
      await query(`UPDATE users SET ${updates.join(', ')} WHERE id = ?`, values);
    }

    return { success: true, updated: updates.length, message: 'Patient info updated' };
  }

  async addMedicalCondition(args) {
    const { userId, conditionName } = args;
    
    // Check if already exists
    const existing = await query(
      'SELECT id FROM patient_medical_history WHERE user_id = ? AND condition_name = ? AND is_active = true',
      [userId, conditionName]
    );
    
    if (existing.length > 0) {
      return { success: true, message: 'Condition already recorded' };
    }

    await query(
      'INSERT INTO patient_medical_history (user_id, condition_name, is_active) VALUES (?, ?, true)',
      [userId, conditionName]
    );

    return { success: true, message: `Added ${conditionName} to medical history` };
  }

  async addMedication(args) {
    const { userId, medicationName, dosage } = args;
    
    // Check if already exists
    const existing = await query(
      'SELECT id FROM patient_medications WHERE user_id = ? AND medication_name = ? AND is_active = true',
      [userId, medicationName]
    );
    
    if (existing.length > 0) {
      return { success: true, message: 'Medication already recorded' };
    }

    await query(
      'INSERT INTO patient_medications (user_id, medication_name, dosage, is_active) VALUES (?, ?, ?, true)',
      [userId, medicationName, dosage || null]
    );

    return { success: true, message: `Added ${medicationName} to medications` };
  }

  async addAllergy(args) {
    const { userId, allergen, reaction, severity } = args;
    
    // Check if already exists
    const existing = await query(
      'SELECT id FROM patient_allergies WHERE user_id = ? AND allergen = ?',
      [userId, allergen]
    );
    
    if (existing.length > 0) {
      return { success: true, message: 'Allergy already recorded' };
    }

    await query(
      'INSERT INTO patient_allergies (user_id, allergen, reaction, severity) VALUES (?, ?, ?, ?)',
      [userId, allergen, reaction || null, severity || 'moderate']
    );

    return { success: true, message: `Added ${allergen} allergy to record` };
  }

  async performTriage(args) {
    const { userId, chiefComplaint, symptoms, duration, severity, vitals, redFlagsPresent } = args;

    // If red flags present, escalate immediately
    if (redFlagsPresent && redFlagsPresent.length > 0) {
      return {
        esiLevel: 2,
        urgency: 'Emergent',
        recommendation: 'Seek emergency care immediately',
        reason: `Red flags present: ${redFlagsPresent.join(', ')}`,
        confidence: 0.95,
      };
    }

    // Get complete patient profile data for ML features
    let patientData = {
      medicalHistory: [],
      medications: [],
      allergies: [],
    };

    if (userId) {
      try {
        // Get demographics
        const [user] = await query(
          'SELECT date_of_birth, gender FROM users WHERE id = ?',
          [userId]
        );
        if (user) {
          patientData.age = user.date_of_birth
            ? Math.floor((Date.now() - new Date(user.date_of_birth).getTime()) / (365.25 * 24 * 60 * 60 * 1000))
            : null;
          patientData.gender = user.gender;
        }

        // Get medical history, medications, allergies in parallel
        const [medicalHistory, medications, allergies, latestVitals] = await Promise.all([
          query('SELECT condition_name FROM patient_medical_history WHERE user_id = ? AND is_active = true', [userId]),
          query('SELECT medication_name, dosage FROM patient_medications WHERE user_id = ? AND is_active = true', [userId]),
          query('SELECT allergen, severity FROM patient_allergies WHERE user_id = ?', [userId]),
          query('SELECT temperature, heart_rate, systolic_bp, diastolic_bp, respiratory_rate, oxygen_saturation FROM patient_vitals WHERE user_id = ? ORDER BY recorded_at DESC LIMIT 1', [userId]),
        ]);

        patientData.medicalHistory = medicalHistory.map(h => h.condition_name);
        patientData.medications = medications.map(m => m.medication_name + (m.dosage ? ` ${m.dosage}` : ''));
        patientData.allergies = allergies.map(a => a.allergen);

        // Get latest vitals from profile if not provided in conversation
        if ((!vitals || Object.keys(vitals).length === 0) && latestVitals.length > 0) {
          patientData.vitals = {
            temperature: latestVitals[0].temperature,
            heartRate: latestVitals[0].heart_rate,
            systolicBp: latestVitals[0].systolic_bp,
            diastolicBp: latestVitals[0].diastolic_bp,
            respiratoryRate: latestVitals[0].respiratory_rate,
            oxygenSaturation: latestVitals[0].oxygen_saturation,
          };
        }
      } catch (err) {
        console.warn('[MCP] Could not load patient profile for triage:', err.message);
      }
    }

    // Merge conversation vitals with profile vitals
    const effectiveVitals = { ...patientData.vitals, ...vitals };

    // Build comprehensive clinical text for ML service
    const clinicalTextParts = [
      chiefComplaint,
      symptoms,
      duration ? `Duration: ${duration}` : '',
      severity ? `Severity: ${severity}` : '',
      patientData.age ? `Patient age: ${patientData.age} years` : '',
      patientData.gender ? `Gender: ${patientData.gender}` : '',
    ];

    // Add medical history to clinical context
    if (patientData.medicalHistory.length > 0) {
      clinicalTextParts.push(`Medical history: ${patientData.medicalHistory.join(', ')}`);
    }

    // Add medications to clinical context
    if (patientData.medications.length > 0) {
      clinicalTextParts.push(`Current medications: ${patientData.medications.join(', ')}`);
    }

    // Add allergies to clinical context (important for safety)
    if (patientData.allergies.length > 0) {
      clinicalTextParts.push(`Known allergies: ${patientData.allergies.join(', ')}`);
    }

    const clinicalText = clinicalTextParts.filter(Boolean).join('. ');

    try {
      const result = await mlServiceClient.getTriage(clinicalText, {
        ...(patientData.age && { age: patientData.age }),
        ...(patientData.gender && { gender: patientData.gender }),
        ...(effectiveVitals?.temperature && { temperature: effectiveVitals.temperature }),
        ...(effectiveVitals?.heartRate && { hr: effectiveVitals.heartRate }),
        ...(effectiveVitals?.systolicBp && { sbp: effectiveVitals.systolicBp }),
        ...(effectiveVitals?.diastolicBp && { dbp: effectiveVitals.diastolicBp }),
        ...(effectiveVitals?.respiratoryRate && { rr: effectiveVitals.respiratoryRate }),
        ...(effectiveVitals?.oxygenSaturation && { spo2: effectiveVitals.oxygenSaturation }),
        // Include medical context as structured data if ML service supports it
        ...(patientData.medicalHistory.length > 0 && { medical_history: patientData.medicalHistory }),
        ...(patientData.medications.length > 0 && { medications: patientData.medications }),
        ...(patientData.allergies.length > 0 && { allergies: patientData.allergies }),
      });

      if (result.success) {
        const esiLevel = result.data.model_output?.final_class || result.data.resolved?.final_class || 3;
        return {
          esiLevel,
          urgency: this.getUrgencyLabel(esiLevel),
          recommendation: this.getRecommendation(esiLevel),
          softFlags: result.data.soft_flags ? Object.keys(result.data.soft_flags).filter(k => result.data.soft_flags[k] > 0.5) : [],
          confidence: result.data.model_output?.model_confidence || 0.7,
          usedProfileData: {
            age: !!patientData.age,
            vitals: !!patientData.vitals,
            medicalHistory: patientData.medicalHistory.length > 0,
            medications: patientData.medications.length > 0,
            allergies: patientData.allergies.length > 0,
          },
        };
      }
    } catch (error) {
      console.warn('[MCP] ML service error, using fallback:', error.message);
    }

    // Fallback assessment (also considers medical history)
    return this.fallbackTriage(chiefComplaint, symptoms, severity, patientData);
  }

  fallbackTriage(complaint, symptoms, severity, patientData = {}) {
    const text = `${complaint} ${symptoms}`.toLowerCase();
    const medicalContext = (patientData.medicalHistory || []).join(' ').toLowerCase();

    // Check for high-risk conditions that increase urgency
    const highRiskConditions = ['diabetes', 'heart disease', 'copd', 'asthma', 'cancer', 'immunocompromised', 'hiv'];
    const hasHighRiskCondition = highRiskConditions.some(c => medicalContext.includes(c));

    // Emergency symptoms - always ESI 2
    if (['chest pain', 'difficulty breathing', 'severe', 'unconscious', 'stroke'].some(f => text.includes(f))) {
      return { esiLevel: 2, urgency: 'Emergent', recommendation: 'Seek emergency care immediately' };
    }

    // Urgent symptoms - ESI 3, or ESI 2 if high-risk patient
    if (['fever', 'vomiting', 'dizziness', 'infection'].some(f => text.includes(f)) || severity === 'severe') {
      if (hasHighRiskCondition) {
        return { 
          esiLevel: 2, 
          urgency: 'Emergent', 
          recommendation: 'Seek emergency care - you have medical conditions that increase risk',
          note: `High-risk conditions: ${patientData.medicalHistory.filter(h => highRiskConditions.some(c => h.toLowerCase().includes(c))).join(', ')}`,
        };
      }
      return { esiLevel: 3, urgency: 'Urgent', recommendation: 'See a doctor within a few hours' };
    }

    // Mild symptoms - but upgrade if patient has high-risk conditions
    if (severity === 'mild') {
      if (hasHighRiskCondition) {
        return { 
          esiLevel: 4, 
          urgency: 'Less Urgent', 
          recommendation: 'See a doctor within 24 hours due to your medical history',
        };
      }
      return { esiLevel: 5, urgency: 'Non-urgent', recommendation: 'Schedule a regular appointment' };
    }

    // Default - upgrade if high-risk
    if (hasHighRiskCondition) {
      return { esiLevel: 3, urgency: 'Urgent', recommendation: 'See a doctor soon given your medical history' };
    }
    return { esiLevel: 4, urgency: 'Less Urgent', recommendation: 'See a doctor within 24 hours' };
  }

  async completeSession(args) {
    const { v4: uuidv4 } = require('uuid');
    const sessionId = uuidv4();

    await query(
      `INSERT INTO triage_sessions (uuid, user_id, chief_complaint, esi_level, ml_output, status, created_at)
       VALUES (?, ?, ?, ?, ?, 'completed', NOW())`,
      [
        sessionId,
        args.userId,
        args.chiefComplaint,
        args.esiLevel,
        JSON.stringify({
          symptoms: args.symptoms,
          recommendation: args.recommendation,
          summary: args.summary,
          redFlags: args.redFlags,
        }),
      ]
    );

    return { success: true, sessionId };
  }

  getUrgencyLabel(esiLevel) {
    return { 1: 'Immediate - Life threatening', 2: 'Emergent', 3: 'Urgent', 4: 'Less Urgent', 5: 'Non-urgent' }[esiLevel] || 'Unknown';
  }

  getRecommendation(esiLevel) {
    return {
      1: 'Call 911 immediately',
      2: 'Go to the emergency room now',
      3: 'See a doctor or urgent care within a few hours',
      4: 'Schedule an appointment within 24 hours',
      5: 'Monitor symptoms; see a doctor if they worsen',
    }[esiLevel] || 'Consult a healthcare provider';
  }

  /**
   * Main conversation handler
   */
  async generateResponse(userId, userMessage, conversationHistory) {
    const initialized = await this.initialize();
    if (!initialized && !localLlmClient.enabled) {
      return { message: "I'm having trouble connecting. Please try again shortly.", error: true };
    }

    // First try Gemini
    try {
      // Build conversation history for Gemini
      const history = conversationHistory.map(msg => ({
        role: msg.role === 'user' ? 'user' : 'model',
        parts: [{ text: msg.content }],
      }));

      // Pre-load patient context for the first message (when no history exists)
      let contextPrefix = '';
      if (conversationHistory.length === 0 && userId) {
        try {
          const patientContext = await this.getPatientContext({ userId });
          if (patientContext && !patientContext.error) {
            contextPrefix = `[PATIENT CONTEXT - DO NOT MENTION THESE TO PATIENT UNLESS RELEVANT]
Patient ID: ${userId}
Age: ${patientContext.age || 'Unknown'}
Gender: ${patientContext.gender || 'Unknown'}
Medical History: ${patientContext.medicalHistory?.length > 0 ? patientContext.medicalHistory.join(', ') : 'None recorded'}
Medications: ${patientContext.medications?.length > 0 ? patientContext.medications.join(', ') : 'None recorded'}
Allergies: ${patientContext.allergies?.length > 0 ? patientContext.allergies.join(', ') : 'None recorded'}
Recent Vitals: ${patientContext.latestVitals ? JSON.stringify(patientContext.latestVitals) : 'None recorded'}
[END CONTEXT]

Patient says: `;
          }
        } catch (err) {
          console.warn('[MCP] Could not pre-load patient context:', err.message);
        }
      }

      const chat = this.model.startChat({
        history,
        tools: [{ functionDeclarations: this.getToolDeclarations() }],
      });

      // Send the message with context prefix for first message
      const messageToSend = contextPrefix ? contextPrefix + userMessage : userMessage;
      let result = await chat.sendMessage(messageToSend);
      let response = result.response;
      let iterations = 0;

      // Process function calls
      while (response.candidates?.[0]?.content?.parts?.some(p => p.functionCall) && iterations < 6) {
        iterations++;
        const functionCalls = response.candidates[0].content.parts.filter(p => p.functionCall);

        const functionResponses = await Promise.all(
          functionCalls.map(async (fc) => ({
            functionResponse: {
              name: fc.functionCall.name,
              response: await this.executeTool(fc.functionCall.name, { ...fc.functionCall.args, userId }),
            },
          }))
        );

        result = await chat.sendMessage(functionResponses);
        response = result.response;
      }

      const textPart = response.candidates?.[0]?.content?.parts?.find(p => p.text);
      const message = textPart?.text || "I understand. Could you tell me more?";

      // Check for completion
      const completionCall = response.candidates?.[0]?.content?.parts?.find(p => p.functionCall?.name === 'complete_session');

      return {
        message,
        isComplete: !!completionCall,
        esiLevel: completionCall?.functionCall?.args?.esiLevel || null,
        recommendation: completionCall?.functionCall?.args?.recommendation || null,
      };
    } catch (error) {
      console.error('[MCP] Response error (Gemini):', error.message);
      console.error('[MCP] Full error:', JSON.stringify(error, Object.getOwnPropertyNames(error), 2));
    }

    // Fallback: local LLM via OpenAI-compatible API (Ollama)
    if (localLlmClient.enabled) {
      try {
        return await this.generateResponseLocal(userId, userMessage, conversationHistory);
      } catch (err) {
        console.error('[MCP] Local LLM error:', err.message);
      }
    }

    // Provide more specific error messages (fallback)
    return { message: "I'm sorry, could you rephrase that?", error: true };
  }
}

module.exports = new ConversationService();
