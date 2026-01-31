const TelegramBot = require('node-telegram-bot-api');
const config = require('../config');
const { patientService, triageService, conversationService } = require('../services');
const { query } = require('../database');
const { v4: uuidv4 } = require('uuid');

// Bot instance
let bot = null;

// In-memory conversation states (consider Redis for production)
const conversationStates = new Map();

// Conversation states - Matching web flow: Step1 -> Step2 -> Step3
const STATES = {
  IDLE: 'idle',
  AWAITING_PHONE: 'awaiting_phone',
  AWAITING_LINK_CODE: 'awaiting_link_code',
  AWAITING_SYMPTOMS: 'awaiting_symptoms',      // Step 1: Describe symptoms
  AWAITING_VITALS_CHOICE: 'awaiting_vitals_choice',
  AWAITING_VITALS: 'awaiting_vitals',          // Step 2: Optional vitals
  REVIEW: 'review',                             // Step 3: Review & confirm
  AI_CONVERSATION: 'ai_conversation',
};

/**
 * Initialize Telegram bot
 */
const initBot = () => {
  if (!config.telegram.token || config.telegram.token === 'your_telegram_bot_token') {
    console.log('[Telegram] No valid bot token configured, skipping bot initialization');
    return null;
  }

  try {
    bot = new TelegramBot(config.telegram.token, { polling: true });
    console.log('[Telegram] Bot initialized');

    // Error handler
    bot.on('polling_error', (error) => {
      console.error('[Telegram] Polling error:', error.code, error.message);
    });

    // Command handlers
    bot.onText(/\/start/, handleStart);
    bot.onText(/\/link (.+)/, handleLink);
    bot.onText(/\/triage/, handleNewTriage);
    bot.onText(/\/ai/, handleAIConversation);
    bot.onText(/\/history/, handleHistory);
    bot.onText(/\/profile/, handleProfile);
    bot.onText(/\/help/, handleHelp);
    bot.onText(/\/cancel/, handleCancel);
    bot.onText(/\/unlink/, handleUnlink);

    // Message handler for conversations
    bot.on('message', handleMessage);

    // Callback query handler for inline buttons
    bot.on('callback_query', handleCallbackQuery);

    return bot;
  } catch (error) {
    console.error('[Telegram] Failed to initialize bot:', error.message);
    return null;
  }
};

/**
 * Get or create conversation state
 */
const getState = (chatId) => {
  if (!conversationStates.has(chatId)) {
    conversationStates.set(chatId, {
      state: STATES.IDLE,
      data: {},
      sessionId: null,
    });
  }
  return conversationStates.get(chatId);
};

/**
 * Handle /start command
 */
const handleStart = async (msg) => {
  const chatId = msg.chat.id;
  const patient = await patientService.getByTelegramChatId(chatId);

  if (patient) {
    await bot.sendMessage(chatId, 
      `Welcome back, ${patient.first_name}! 👋\n\n` +
      `How can I help you today?\n\n` +
      `/triage - Start a new triage assessment\n` +
      `/ai - Start an AI conversation (uses full patient context)\n` +
      `/history - View your triage history\n` +
      `/profile - View your profile\n` +
      `/unlink - Unlink this Telegram account\n` +
      `/help - Get help`,
      { parse_mode: 'Markdown' }
    );
  } else {
    await bot.sendMessage(chatId,
      `Welcome to the TriageAI Bot! 🏥\n\n` +
      `I can help you assess your symptoms and determine the urgency of your condition.\n\n` +
      `**To link your account:**\n` +
      `1. Go to your Profile on the TriageAI web app\n` +
      `2. Find the "Telegram" section\n` +
      `3. Click "Generate Link Code"\n` +
      `4. Send the code here: \`/link YOUR_CODE\`\n\n` +
      `Or share your phone number if registered with one:`,
      {
        parse_mode: 'Markdown',
        reply_markup: {
          keyboard: [[{ text: '📱 Share Phone Number', request_contact: true }]],
          one_time_keyboard: true,
          resize_keyboard: true,
        },
      }
    );
    const state = getState(chatId);
    state.state = STATES.AWAITING_PHONE;
  }
};

/**
 * Handle /link CODE command - link account using verification code
 */
const handleLink = async (msg, match) => {
  const chatId = msg.chat.id;
  const code = match[1].trim().toUpperCase();

  // Check if already linked
  const existing = await patientService.getByTelegramChatId(chatId);
  if (existing) {
    await bot.sendMessage(chatId,
      `✅ Your account is already linked to ${existing.first_name} ${existing.last_name}.\n\n` +
      `Use /unlink first if you want to link a different account.`
    );
    return;
  }

  // Verify the code
  const result = await patientService.verifyTelegramCode(code, chatId, msg.from.username);

  if (result.success) {
    await bot.sendMessage(chatId,
      `✅ **Account Linked Successfully!**\n\n` +
      `Welcome, ${result.user.first_name} ${result.user.last_name}! 🎉\n\n` +
      `Your TriageAI web account is now connected to this Telegram chat.\n\n` +
      `You can now:\n` +
      `/triage - Start a symptom assessment\n` +
      `/history - View your triage history\n` +
      `/profile - View your medical profile\n\n` +
      `All your sessions will sync automatically with the web app!`,
      { 
        parse_mode: 'Markdown',
        reply_markup: { remove_keyboard: true }
      }
    );
  } else {
    await bot.sendMessage(chatId,
      `❌ **Invalid or Expired Code**\n\n` +
      `The code "${code}" is not valid or has expired.\n\n` +
      `Please generate a new code from the TriageAI web app:\n` +
      `Profile → Telegram → Generate Link Code`,
      { parse_mode: 'Markdown' }
    );
  }
};

/**
 * Handle /unlink command - unlink Telegram account
 */
const handleUnlink = async (msg) => {
  const chatId = msg.chat.id;
  const patient = await patientService.getByTelegramChatId(chatId);

  if (!patient) {
    await bot.sendMessage(chatId, 'No account is linked to this chat.');
    return;
  }

  await patientService.unlinkTelegram(patient.id);

  await bot.sendMessage(chatId,
    `✅ Account unlinked successfully.\n\n` +
    `${patient.first_name}, your Telegram is no longer connected to your TriageAI account.\n\n` +
    `Use /start to link a different account.`
  );

  // Reset state
  const state = getState(chatId);
  state.state = STATES.IDLE;
  state.data = {};
};

/**
 * Handle /triage command - Start new health check (matching web flow)
 */
const handleNewTriage = async (msg) => {
  const chatId = msg.chat.id;
  const patient = await patientService.getByTelegramChatId(chatId);

  if (!patient) {
    await bot.sendMessage(chatId, 'Please link your account first using /link <code>');
    return;
  }

  const state = getState(chatId);
  state.state = STATES.AWAITING_SYMPTOMS;
  state.data = {
    patientId: patient.id,
    sessionId: uuidv4(),
    symptomsText: '',
    extractedData: null,
    vitals: {},
  };

  const welcomeMsg = 
    `🏥 *Welcome to TriageAI Health Check*\n\n` +
    `Hi ${patient.first_name}! Let's assess your health condition.\n\n` +
    `*Step 1 of 3: Describe Your Symptoms*\n\n` +
    `Please describe what you're experiencing:\n` +
    `• Main symptoms\n` +
    `• When did they start?\n` +
    `• How severe are they?\n\n` +
    `_Example: I have a fever since 2 days, headache, and body pain_\n\n` +
    `Or use /cancel to exit`;

  await bot.sendMessage(chatId, welcomeMsg, { parse_mode: 'Markdown' });
};

/**
 * Handle general messages (conversation flow)
 */
const handleMessage = async (msg) => {
  const chatId = msg.chat.id;
  const text = msg.text;

  // Skip command messages
  if (text && text.startsWith('/')) return;

  // Handle contact sharing
  if (msg.contact) {
    await handleContactShared(msg);
    return;
  }

  const state = getState(chatId);

  switch (state.state) {
    case STATES.AI_CONVERSATION:
      await handleAIMessage(chatId, text, state);
      break;
    
    case STATES.AWAITING_SYMPTOMS:
      await handleSymptomsReceived(chatId, text, state);
      break;

    case STATES.AWAITING_VITALS:
      await handleVitalsReceived(chatId, text, state);
      break;

    default:
      await bot.sendMessage(chatId, 
        'Use /triage to start a new assessment or /help for available commands.'
      );
  }
};

/**
 * Handle contact shared (phone verification)
 */
const handleContactShared = async (msg) => {
  const chatId = msg.chat.id;
  const phone = msg.contact.phone_number;

  // Find patient by phone
  const patient = await patientService.getByPhone(phone);

  if (patient) {
    // Link Telegram account
    await patientService.linkTelegram(patient.id, chatId, msg.from.username);

    await bot.sendMessage(chatId,
      `✅ Account linked successfully!\n\n` +
      `Welcome, ${patient.first_name}!\n\n` +
      `You can now use /triage to start a symptom assessment.`,
      {
        reply_markup: { remove_keyboard: true },
      }
    );
  } else {
    await bot.sendMessage(chatId,
      `❌ No account found with this phone number.\n\n` +
      `Please register at our patient portal first, or contact support.`,
      {
        reply_markup: { remove_keyboard: true },
      }
    );
  }

  const state = getState(chatId);
  state.state = STATES.IDLE;
};

/**
 * Handle symptoms received - Step 1 (matching web TriageStep1)
 */
const handleSymptomsReceived = async (chatId, text, state) => {
  state.data.symptomsText = text;

  // Show processing message
  const processingMsg = await bot.sendMessage(chatId, '🔄 Analyzing your symptoms...');

  try {
    // Extract features using ML service - same as web
    const mlServiceClient = require('../services/mlServiceClient');
    const extractResult = await mlServiceClient.extractFeatures(text);

    if (!extractResult.success) {
      throw new Error('Extraction failed');
    }

    state.data.extractedData = extractResult.data;

    // Delete processing message
    await bot.deleteMessage(chatId, processingMsg.message_id);

    // Show extracted information
    const extracted = extractResult.data.extracted_features || {};
    const symptoms = extractResult.data.suggested_symptoms || [];
    
    let responseText = '✅ *Analysis Complete!*\n\n';
    
    // Show extracted symptoms
    if (symptoms.length > 0) {
      responseText += `*Detected Symptoms:*\n`;
      symptoms.slice(0, 8).forEach(s => {
        responseText += `• ${s}\n`;
      });
      if (symptoms.length > 8) {
        responseText += `_...and ${symptoms.length - 8} more_\n`;
      }
      responseText += '\n';
    }

    // Show extracted vitals if any
    const hasVitals = extracted.triage_vital_hr || extracted.triage_vital_sbp || extracted.triage_vital_temp;
    if (hasVitals) {
      responseText += `*Detected Vitals:*\n`;
      if (extracted.triage_vital_temp) responseText += `• Temperature: ${extracted.triage_vital_temp}°C\n`;
      if (extracted.triage_vital_sbp && extracted.triage_vital_dbp) {
        responseText += `• Blood Pressure: ${extracted.triage_vital_sbp}/${extracted.triage_vital_dbp}\n`;
      }
      if (extracted.triage_vital_hr) responseText += `• Heart Rate: ${extracted.triage_vital_hr} bpm\n`;
      if (extracted.triage_vital_rr) responseText += `• Respiratory Rate: ${extracted.triage_vital_rr}\n`;
      if (extracted.triage_vital_o2) responseText += `• Oxygen: ${extracted.triage_vital_o2}%\n`;
      responseText += '\n';
    }

    responseText += `*Step 2 of 3: Vital Signs*\n\n`;
    responseText += `Do you have vital signs to provide?\n`;
    responseText += `_(Vitals improve accuracy but are optional)_`;

    await bot.sendMessage(chatId, responseText, {
      parse_mode: 'Markdown',
      reply_markup: {
        inline_keyboard: [
          [
            { text: '✅ Yes, I have vitals', callback_data: 'vitals_yes' },
            { text: '⏭️ Skip vitals', callback_data: 'vitals_skip' },
          ],
        ],
      },
    });

    state.state = STATES.AWAITING_VITALS_CHOICE;

  } catch (error) {
    console.error('[Telegram] Error extracting features:', error);
    await bot.deleteMessage(chatId, processingMsg.message_id);
    await bot.sendMessage(chatId, 
      '❌ Failed to analyze symptoms. Please try again or use /cancel to exit.'
    );
  }
};

/**
 * Handle vitals received - Step 2 (matching web TriageStep2)
 */
const handleVitalsReceived = async (chatId, text, state) => {
  // Parse vitals from text
  const vitals = {};
  const lowerText = text.toLowerCase();

  try {
    // Temperature
    const tempMatch = lowerText.match(/(?:temp(?:erature)?|t)[\s:]*(\d+\.?\d*)/i);
    if (tempMatch) vitals.triage_vital_temp = parseFloat(tempMatch[1]);

    // Blood Pressure
    const bpMatch = text.match(/(?:bp|blood pressure)[\s:]*(\d+)\/(\d+)/i);
    if (bpMatch) {
      vitals.triage_vital_sbp = parseInt(bpMatch[1]);
      vitals.triage_vital_dbp = parseInt(bpMatch[2]);
    }

    // Heart Rate
    const hrMatch = lowerText.match(/(?:hr|heart rate|pulse)[\s:]*(\d+)/i);
    if (hrMatch) vitals.triage_vital_hr = parseInt(hrMatch[1]);

    // Respiratory Rate
    const rrMatch = lowerText.match(/(?:rr|resp(?:iratory)? rate|breathing)[\s:]*(\d+)/i);
    if (rrMatch) vitals.triage_vital_rr = parseInt(rrMatch[1]);

    // Oxygen Saturation
    const o2Match = lowerText.match(/(?:o2|oxygen|spo2|sat(?:uration)?)[\s:]*(\d+)/i);
    if (o2Match) vitals.triage_vital_o2 = parseInt(o2Match[1]);

    state.data.vitals = { ...state.data.vitals, ...vitals };

    await bot.sendMessage(chatId, '✅ Vitals recorded!');
    await showReview(chatId, state);

  } catch (error) {
    console.error('[Telegram] Error parsing vitals:', error);
    await bot.sendMessage(chatId, 
      '⚠️ Could not parse some vitals. Continuing with available data...'
    );
    await showReview(chatId, state);
  }
};

/**
 * Show review - Step 3 (matching web TriageStep3)
 */
const showReview = async (chatId, state) => {
  const { symptomsText, extractedData, vitals } = state.data;

  let reviewText = '📋 *Step 3 of 3: Review Your Information*\n\n';
  
  // Symptoms
  reviewText += `*Your Symptoms:*\n_${symptomsText}_\n\n`;

  // Extracted symptoms count
  if (extractedData?.suggested_symptoms?.length) {
    reviewText += `*Detected:* ${extractedData.suggested_symptoms.length} symptoms identified\n\n`;
  }

  // Vitals
  reviewText += `*Vital Signs:*\n`;
  const vitalKeys = Object.keys(vitals).filter(k => vitals[k]);
  if (vitalKeys.length > 0) {
    if (vitals.triage_vital_temp) reviewText += `• Temperature: ${vitals.triage_vital_temp}°C\n`;
    if (vitals.triage_vital_sbp && vitals.triage_vital_dbp) {
      reviewText += `• BP: ${vitals.triage_vital_sbp}/${vitals.triage_vital_dbp}\n`;
    }
    if (vitals.triage_vital_hr) reviewText += `• Heart Rate: ${vitals.triage_vital_hr} bpm\n`;
    if (vitals.triage_vital_rr) reviewText += `• Respiratory Rate: ${vitals.triage_vital_rr}\n`;
    if (vitals.triage_vital_o2) reviewText += `• Oxygen: ${vitals.triage_vital_o2}%\n`;
  } else {
    reviewText += `_No vital signs provided_\n`;
  }

  reviewText += `\n*Ready for triage assessment?*`;

  await bot.sendMessage(chatId, reviewText, {
    parse_mode: 'Markdown',
    reply_markup: {
      inline_keyboard: [
        [
          { text: '✅ Confirm & Get Assessment', callback_data: 'confirm_triage' },
        ],
        [
          { text: '✏️ Edit Symptoms', callback_data: 'edit_symptoms' },
          { text: '🔄 Start Over', callback_data: 'restart_triage' },
        ],
      ],
    },
  });

  state.state = STATES.REVIEW;
};

/**
 * Perform triage prediction - Final Step (matching web flow)
 */
const performTriage = async (chatId, state) => {
  const processingMsg = await bot.sendMessage(chatId, 
    '🔄 *Analyzing your condition...*\n\nThis may take a few moments.',
    { parse_mode: 'Markdown' }
  );

  try {
    const { patientId, symptomsText, extractedData, vitals } = state.data;

    // Build features for prediction - same as web
    const features = {
      ...extractedData.extracted_features,
      ...vitals,
    };

    // Perform triage using service
    const result = await triageService.performTriage(patientId, symptomsText, features);

    // Delete processing message
    await bot.deleteMessage(chatId, processingMsg.message_id);

    // Format result - matching web display
    const esiLevel = result.triage?.esiLevel || 3;
    const confidence = (result.triage?.confidence || 0.7) * 100;
    const softFlags = result.triage?.softFlags || {};

    const levelEmoji = {
      1: '🚨',
      2: '⚠️',
      3: '🟡',
      4: '🟢',
      5: '🟢',
    };

    const levelText = {
      1: 'EMERGENCY',
      2: 'URGENT',
      3: 'SEMI-URGENT',
      4: 'LESS URGENT',
      5: 'NON-URGENT',
    };

    let resultText = `${levelEmoji[esiLevel]} *TRIAGE ASSESSMENT RESULT*\n\n`;
    resultText += `*ESI Level:* ${esiLevel} - ${levelText[esiLevel]}\n`;
    resultText += `*Confidence:* ${confidence.toFixed(1)}%\n\n`;

    // Recommendation based on ESI level
    if (esiLevel === 1) {
      resultText += `🚨 *IMMEDIATE ACTION REQUIRED*\n`;
      resultText += `Seek emergency medical attention NOW or call emergency services!\n\n`;
    } else if (esiLevel === 2) {
      resultText += `⚠️ *URGENT MEDICAL ATTENTION NEEDED*\n`;
      resultText += `Visit emergency room or urgent care within hours.\n\n`;
    } else if (esiLevel === 3) {
      resultText += `🟡 *MEDICAL ATTENTION RECOMMENDED*\n`;
      resultText += `Schedule doctor appointment within 24-48 hours.\n\n`;
    } else {
      resultText += `🟢 *ROUTINE CARE SUGGESTED*\n`;
      resultText += `Monitor symptoms. Consult if condition worsens.\n\n`;
    }

    // Soft flags if available
    if (softFlags && Object.keys(softFlags).length > 0) {
      resultText += `*Clinical Flags:*\n`;
      Object.entries(softFlags).forEach(([flag, value]) => {
        if (value > 0.5) resultText += `• ${flag.replace(/_/g, ' ')}\n`;
      });
      resultText += '\n';
    }

    resultText += `_⚠️ This is an AI-assisted triage tool. Always consult healthcare professionals for medical decisions._`;

    await bot.sendMessage(chatId, resultText, { parse_mode: 'Markdown' });

    // Offer new assessment
    await bot.sendMessage(chatId, 'Would you like to start a new assessment?', {
      reply_markup: {
        inline_keyboard: [
          [
            { text: '🔄 New Assessment', callback_data: 'new_assessment' },
            { text: '❌ Exit', callback_data: 'exit_triage' },
          ],
        ],
      },
    });

    // Reset state after showing options
    state.state = STATES.IDLE;

  } catch (error) {
    console.error('[Telegram] Triage error:', error);
    await bot.deleteMessage(chatId, processingMsg.message_id);
    await bot.sendMessage(chatId, 
      `❌ Failed to complete triage assessment.\n\n` +
      `Error: ${error.message}\n\n` +
      `Please try again with /triage`
    );
    state.state = STATES.IDLE;
  }
};

/**
 * Handle callback queries (inline buttons) - Updated for web flow
 */
const handleCallbackQuery = async (query) => {
  const chatId = query.message.chat.id;
  const data = query.data;
  const state = getState(chatId);

  await bot.answerCallbackQuery(query.id);

  // Vitals choice (Step 2)
  if (data === 'vitals_yes') {
    await bot.sendMessage(chatId, 
      `📝 *Please provide your vital signs:*\n\n` +
      `You can provide any of the following:\n` +
      `• Temperature (e.g., "temp 38.5")\n` +
      `• Blood Pressure (e.g., "bp 120/80")\n` +
      `• Heart Rate (e.g., "hr 75")\n` +
      `• Respiratory Rate (e.g., "rr 16")\n` +
      `• Oxygen Saturation (e.g., "o2 98")\n\n` +
      `_Example: "temp 38.5, bp 130/85, hr 88"_`,
      { parse_mode: 'Markdown' }
    );
    state.state = STATES.AWAITING_VITALS;
  }

  else if (data === 'vitals_skip') {
    await bot.sendMessage(chatId, '⏭️ Skipping vitals - continuing with symptoms only');
    await showReview(chatId, state);
  }

  // Review actions (Step 3)
  else if (data === 'confirm_triage') {
    await performTriage(chatId, state);
  }

  else if (data === 'edit_symptoms') {
    await bot.sendMessage(chatId, 
      `✏️ *Edit Symptoms*\n\nPlease describe your symptoms again:`,
      { parse_mode: 'Markdown' }
    );
    state.state = STATES.AWAITING_SYMPTOMS;
    // Reset extracted data
    state.data.extractedData = null;
  }

  else if (data === 'restart_triage') {
    await bot.sendMessage(chatId, '🔄 Restarting triage assessment...');
    await handleNewTriage(chatId, state);
  }

  // Post-result actions
  else if (data === 'new_assessment') {
    await bot.sendMessage(chatId, '🔄 Starting new assessment...');
    await handleNewTriage(chatId, state);
  }

  else if (data === 'exit_triage') {
    await bot.sendMessage(chatId, 
      `👋 Thank you for using TriageAI!\n\n` +
      `Your assessment has been saved to your history.\n` +
      `Use /triage anytime to start a new assessment.`
    );
    state.state = STATES.IDLE;
  }

  // Legacy handlers (can be removed later)
  else if (data === 'confirm_ed') {
    await bot.sendMessage(chatId,
      `🚨 **Please proceed to the nearest Emergency Department immediately.**\n\n` +
      `If symptoms worsen, call emergency services.\n\n` +
      `Your triage information has been saved.`
    );
    state.state = STATES.IDLE;
  }

  else if (data === 'save_session') {
    await bot.sendMessage(chatId,
      `✅ Your triage session has been saved.\n\n` +
      `You can view it anytime with /history\n\n` +
      `Take care! 💙`
    );
    state.state = STATES.IDLE;
  }
};

/**
 * Save message to chat history
 */
const saveMessage = async (sessionId, sender, text) => {
  if (!sessionId) return;
  await query(
    'INSERT INTO chat_messages (session_id, sender, message_text) VALUES ((SELECT id FROM chat_sessions WHERE uuid = ?), ?, ?)',
    [sessionId, sender, text]
  );
};

/**
 * Handle /history command
 */
const handleHistory = async (msg) => {
  const chatId = msg.chat.id;
  const patient = await patientService.getByTelegramChatId(chatId);

  if (!patient) {
    await bot.sendMessage(chatId, 'Please link your account first using /start');
    return;
  }

  const sessions = await triageService.getPatientSessions(patient.id, 5);

  if (sessions.length === 0) {
    await bot.sendMessage(chatId, 'No triage history found. Use /triage to start an assessment.');
    return;
  }

  let historyText = '📋 **Your Recent Triage History**\n\n';

  for (const s of sessions) {
    const date = new Date(s.created_at).toLocaleDateString();
    const emoji = { 1: '🔴', 2: '🔴', 3: '🟡', 4: '🟢', 5: '🟢' };
    historyText += `${emoji[s.esi_level]} **ESI ${s.esi_level}** - ${date}\n`;
    historyText += `   ${s.chief_complaint.substring(0, 50)}...\n\n`;
  }

  await bot.sendMessage(chatId, historyText, { parse_mode: 'Markdown' });
};

/**
 * Handle /profile command
 */
const handleProfile = async (msg) => {
  const chatId = msg.chat.id;
  const context = await patientService.getByTelegramChatId(chatId);

  if (!context) {
    await bot.sendMessage(chatId, 'Please link your account first using /start');
    return;
  }

  const fullContext = await patientService.getFullContext(context.id);

  let profileText = `👤 **Your Profile**\n\n`;
  profileText += `Name: ${fullContext.patient.firstName} ${fullContext.patient.lastName}\n`;
  profileText += `Age: ${fullContext.patient.age}\n`;
  profileText += `Gender: ${fullContext.patient.gender || 'Not specified'}\n\n`;

  if (fullContext.medicalHistory.length > 0) {
    profileText += `🏥 **Medical History:**\n`;
    for (const h of fullContext.medicalHistory) {
      profileText += `• ${h.condition}\n`;
    }
    profileText += '\n';
  }

  if (fullContext.medications.length > 0) {
    profileText += `💊 **Medications:**\n`;
    for (const m of fullContext.medications) {
      profileText += `• ${m.name} ${m.dosage}\n`;
    }
    profileText += '\n';
  }

  if (fullContext.allergies.length > 0) {
    profileText += `⚠️ **Allergies:**\n`;
    for (const a of fullContext.allergies) {
      profileText += `• ${a.allergen} (${a.severity})\n`;
    }
  }

  await bot.sendMessage(chatId, profileText, { parse_mode: 'Markdown' });
};

/**
 * Handle /help command
 */
const handleHelp = async (msg) => {
  const chatId = msg.chat.id;
  const patient = await patientService.getByTelegramChatId(chatId);

  let helpText = `🏥 **TriageAI Bot Help**\n\n`;

  if (patient) {
    helpText += `You are logged in as: ${patient.first_name} ${patient.last_name}\n\n`;
    helpText += `**Available commands:**\n\n`;
    helpText += `/triage - Start a new symptom assessment\n`;
    helpText += `/ai - Start an AI conversation (uses full patient context)\n`;
    helpText += `/history - View your past assessments\n`;
    helpText += `/profile - View your medical profile\n`;
    helpText += `/unlink - Disconnect this Telegram account\n`;
    helpText += `/cancel - Cancel current assessment\n`;
    helpText += `/help - Show this help message\n\n`;
  } else {
    helpText += `**To get started:**\n\n`;
    helpText += `/link CODE - Link your account using a code from the web app\n`;
    helpText += `/start - Show welcome message and link options\n`;
    helpText += `/help - Show this help message\n\n`;
    helpText += `**How to link your account:**\n`;
    helpText += `1. Log in to the TriageAI web app\n`;
    helpText += `2. Go to Profile → Telegram\n`;
    helpText += `3. Click "Generate Link Code"\n`;
    helpText += `4. Send: /link YOUR_CODE\n\n`;
  }

  helpText += `⚠️ **Important:** This bot provides guidance only. `;
  helpText += `Always seek professional medical advice for health concerns. `;
  helpText += `In an emergency, call 911.`;

  // Avoid markdown parsing issues by sending plain text
  await bot.sendMessage(chatId, helpText);
};

/**
 * Handle /cancel command
 */
const handleCancel = async (msg) => {
  const chatId = msg.chat.id;
  const state = getState(chatId);

  if (state.sessionId) {
    await query(
      'UPDATE chat_sessions SET status = ?, ended_at = NOW() WHERE uuid = ?',
      ['abandoned', state.sessionId]
    );
  }

  state.state = STATES.IDLE;
  state.data = {};
  state.sessionId = null;

  await bot.sendMessage(chatId, 'Assessment cancelled. Use /triage to start a new one.');
};

/**
 * Handle AI conversation message using ConversationService (Gemini + MCP tools + ML)
 */
const handleAIMessage = async (chatId, text, state) => {
  const patient = await patientService.getByTelegramChatId(chatId);
  if (!patient) {
    await bot.sendMessage(chatId, 'Please link your account first using /start');
    state.state = STATES.IDLE;
    return;
  }

  // Save user message
  await saveMessage(state.sessionId, 'user', text);

  // Load chat history for this session
  const historyRows = await query(
    `SELECT sender, message_text FROM chat_messages 
     WHERE session_id = (SELECT id FROM chat_sessions WHERE uuid = ?)
     ORDER BY created_at ASC`,
    [state.sessionId]
  );

  const history = historyRows.map(h => ({
    role: h.sender === 'user' ? 'user' : 'assistant',
    content: h.message_text,
  }));

  try {
    const result = await conversationService.generateResponse(patient.id, text, history);

    // Send response
    await bot.sendMessage(chatId, result.message);
    await saveMessage(state.sessionId, 'bot', result.message);

    // Mark completion if done
    if (result.isComplete) {
      await query(
        'UPDATE chat_sessions SET status = ?, ended_at = NOW() WHERE uuid = ?',
        ['completed', state.sessionId]
      );
      state.state = STATES.IDLE;
      state.sessionId = null;
    }
  } catch (error) {
    console.error('[Telegram][AI] Error:', error.message);
    await bot.sendMessage(chatId, 'Sorry, I had trouble responding. Please try again.');
    state.state = STATES.IDLE;
  }
};

/**
 * Handle /ai command - start AI conversation using ConversationService (LLM + MCP tools)
 */
const handleAIConversation = async (msg) => {
  const chatId = msg.chat.id;
  const patient = await patientService.getByTelegramChatId(chatId);

  if (!patient) {
    await bot.sendMessage(chatId,
      'Please link your account first using /start or /link CODE.\n\n' +
      'Generate a link code from the web app: Profile → Telegram → Generate Link Code'
    );
    return;
  }

  // Create chat session
  const sessionUuid = uuidv4();
  await query(
    'INSERT INTO chat_sessions (uuid, user_id, telegram_chat_id, status) VALUES (?, ?, ?, ?)',
    [sessionUuid, patient.id, chatId, 'active']
  );

  const state = getState(chatId);
  state.state = STATES.AI_CONVERSATION;
  state.sessionId = sessionUuid;
  state.data = { patientId: patient.id };

  await bot.sendMessage(chatId,
    `🤖 AI triage started. Tell me your concern in your own words, and I'll ask follow-ups.`
  );
};

module.exports = { initBot };
