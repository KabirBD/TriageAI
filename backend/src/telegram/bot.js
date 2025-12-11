const TelegramBot = require('node-telegram-bot-api');
const config = require('../config');
const { patientService, triageService, conversationService } = require('../services');
const { query } = require('../database');
const { v4: uuidv4 } = require('uuid');

// Bot instance
let bot = null;

// Conversation states
const conversationStates = new Map();

const STATES = {
  IDLE: 'idle',
  AWAITING_PHONE: 'awaiting_phone',
  AWAITING_COMPLAINT: 'awaiting_complaint',
  AWAITING_SEVERITY: 'awaiting_severity',
  AWAITING_SYMPTOMS: 'awaiting_symptoms',
  AWAITING_CONFIRMATION: 'awaiting_confirmation',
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
 * Handle /triage command - start new triage
 */
const handleNewTriage = async (msg) => {
  const chatId = msg.chat.id;
  const patient = await patientService.getByTelegramChatId(chatId);

  if (!patient) {
    await bot.sendMessage(chatId, 'Please link your account first using /start');
    return;
  }

  // Create chat session
  const sessionUuid = uuidv4();
  await query(`
    INSERT INTO chat_sessions (uuid, user_id, telegram_chat_id, status)
    VALUES (?, ?, ?, 'active')
  `, [sessionUuid, patient.id, chatId]);

  const state = getState(chatId);
  state.state = STATES.AWAITING_COMPLAINT;
  state.sessionId = sessionUuid;
  state.data = { patientId: patient.id };

  // Get patient context for personalized greeting
  const context = await patientService.getFullContext(patient.id);

  let greeting = `Hi ${patient.first_name}! Let's assess your symptoms. 🩺\n\n`;

  if (context.medicalHistory.length > 0) {
    greeting += `I see you have a history of: ${context.medicalHistory.map(h => h.condition).join(', ')}\n\n`;
  }

  greeting += `**What is your main concern or symptom today?**\n\n` +
    `Please describe what you're experiencing in your own words.`;

  await bot.sendMessage(chatId, greeting, { parse_mode: 'Markdown' });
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
    case STATES.AWAITING_COMPLAINT:
      await handleComplaintReceived(chatId, text, state);
      break;

    case STATES.AWAITING_SEVERITY:
      await handleSeverityReceived(chatId, text, state);
      break;

    case STATES.AWAITING_SYMPTOMS:
      await handleAdditionalSymptoms(chatId, text, state);
      break;

    case STATES.AWAITING_CONFIRMATION:
      // Handled by callback query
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
 * Handle chief complaint received
 */
const handleComplaintReceived = async (chatId, text, state) => {
  state.data.chiefComplaint = text;

  // Save message to chat history
  await saveMessage(state.sessionId, 'user', text);

  // Ask for severity
  const severityQuestion = `On a scale of 1-10, how severe is your ${text.toLowerCase().includes('pain') ? 'pain' : 'discomfort'}?\n\n` +
    `1-3: Mild\n4-6: Moderate\n7-10: Severe`;

  await saveMessage(state.sessionId, 'bot', severityQuestion);
  await bot.sendMessage(chatId, severityQuestion, {
    reply_markup: {
      inline_keyboard: [
        [
          { text: '1', callback_data: 'severity_1' },
          { text: '2', callback_data: 'severity_2' },
          { text: '3', callback_data: 'severity_3' },
        ],
        [
          { text: '4', callback_data: 'severity_4' },
          { text: '5', callback_data: 'severity_5' },
          { text: '6', callback_data: 'severity_6' },
        ],
        [
          { text: '7', callback_data: 'severity_7' },
          { text: '8', callback_data: 'severity_8' },
          { text: '9', callback_data: 'severity_9' },
          { text: '10', callback_data: 'severity_10' },
        ],
      ],
    },
  });

  state.state = STATES.AWAITING_SEVERITY;
};

/**
 * Handle callback queries (inline buttons)
 */
const handleCallbackQuery = async (query) => {
  const chatId = query.message.chat.id;
  const data = query.data;
  const state = getState(chatId);

  await bot.answerCallbackQuery(query.id);

  if (data.startsWith('severity_')) {
    const severity = parseInt(data.split('_')[1], 10);
    state.data.severity = severity;

    // Ask for additional symptoms
    await bot.sendMessage(chatId,
      `Severity: ${severity}/10 noted.\n\n` +
      `Do you have any of these associated symptoms? (Select all that apply)`,
      {
        reply_markup: {
          inline_keyboard: [
            [
              { text: 'Shortness of breath', callback_data: 'symptom_sob' },
              { text: 'Chest pain', callback_data: 'symptom_chest' },
            ],
            [
              { text: 'Fever', callback_data: 'symptom_fever' },
              { text: 'Nausea/Vomiting', callback_data: 'symptom_nausea' },
            ],
            [
              { text: 'Dizziness', callback_data: 'symptom_dizzy' },
              { text: 'Weakness', callback_data: 'symptom_weak' },
            ],
            [
              { text: '✅ Done - Continue', callback_data: 'symptoms_done' },
            ],
          ],
        },
      }
    );

    state.data.additionalSymptoms = [];
    state.state = STATES.AWAITING_SYMPTOMS;
  }

  else if (data.startsWith('symptom_')) {
    const symptom = data.split('_')[1];
    const symptomNames = {
      sob: 'shortness of breath',
      chest: 'chest pain',
      fever: 'fever',
      nausea: 'nausea/vomiting',
      dizzy: 'dizziness',
      weak: 'weakness',
    };

    if (!state.data.additionalSymptoms.includes(symptomNames[symptom])) {
      state.data.additionalSymptoms.push(symptomNames[symptom]);
      await bot.sendMessage(chatId, `Added: ${symptomNames[symptom]} ✓`);
    }
  }

  else if (data === 'symptoms_done') {
    await performTriageAndRespond(chatId, state);
  }

  else if (data === 'confirm_ed') {
    await bot.sendMessage(chatId,
      `🚨 **Please proceed to the nearest Emergency Department immediately.**\n\n` +
      `If symptoms worsen, call 911.\n\n` +
      `Your triage information has been saved and can be shared with ED staff.`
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
 * Perform triage and send response
 */
const performTriageAndRespond = async (chatId, state) => {
  await bot.sendMessage(chatId, '🔄 Analyzing your symptoms...');

  try {
    // Build complaint text
    let complaintText = state.data.chiefComplaint;
    if (state.data.severity) {
      complaintText += `. Severity ${state.data.severity}/10`;
    }
    if (state.data.additionalSymptoms.length > 0) {
      complaintText += `. Also experiencing: ${state.data.additionalSymptoms.join(', ')}`;
    }

    // Perform triage with patient context
    const result = await triageService.performTriage(
      state.data.patientId,
      complaintText
    );

    // Update chat session
    await query(
      'UPDATE chat_sessions SET status = ?, ended_at = NOW() WHERE uuid = ?',
      ['completed', state.sessionId]
    );

    // Format response
    const urgencyEmoji = {
      1: '🔴', 2: '🔴', 3: '🟡', 4: '🟢', 5: '🟢'
    };

    const urgencyText = {
      1: 'CRITICAL - Immediate care needed',
      2: 'CRITICAL - Emergency evaluation needed',
      3: 'URGENT - Prompt care recommended',
      4: 'SEMI-URGENT - Care within hours',
      5: 'NON-URGENT - Routine care'
    };

    let responseText = `${urgencyEmoji[result.triage.esiLevel]} **Triage Result**\n\n`;
    responseText += `**ESI Level ${result.triage.esiLevel}** - ${urgencyText[result.triage.esiLevel]}\n\n`;
    responseText += `Confidence: ${(result.triage.confidence * 100).toFixed(0)}%\n\n`;

    // Add soft flags if significant
    const softFlags = result.triage.softFlags;
    const significantFlags = Object.entries(softFlags)
      .filter(([, value]) => value > 0.5)
      .map(([flag]) => flag);

    if (significantFlags.length > 0) {
      responseText += `⚠️ Areas of concern: ${significantFlags.join(', ')}\n\n`;
    }

    // Recommendations based on ESI level
    if (result.triage.esiLevel <= 2) {
      responseText += `🚨 **Recommended Action:** Seek emergency care immediately.\n\n`;
      await bot.sendMessage(chatId, responseText, {
        parse_mode: 'Markdown',
        reply_markup: {
          inline_keyboard: [
            [{ text: '🏥 I will go to ED', callback_data: 'confirm_ed' }],
            [{ text: '💾 Save this assessment', callback_data: 'save_session' }],
          ],
        },
      });
    } else if (result.triage.esiLevel === 3) {
      responseText += `⚡ **Recommended Action:** See a doctor within the next few hours.\n\n`;
      responseText += `If symptoms worsen, seek emergency care.`;
      await bot.sendMessage(chatId, responseText, {
        parse_mode: 'Markdown',
        reply_markup: {
          inline_keyboard: [
            [{ text: '💾 Save this assessment', callback_data: 'save_session' }],
          ],
        },
      });
    } else {
      responseText += `✅ **Recommended Action:** Schedule an appointment with your doctor.\n\n`;
      responseText += `Monitor your symptoms and seek care if they worsen.`;
      await bot.sendMessage(chatId, responseText, {
        parse_mode: 'Markdown',
        reply_markup: {
          inline_keyboard: [
            [{ text: '💾 Save this assessment', callback_data: 'save_session' }],
          ],
        },
      });
    }

    state.state = STATES.AWAITING_CONFIRMATION;
  } catch (error) {
    console.error('[Telegram] Triage failed:', error);
    await bot.sendMessage(chatId,
      '❌ Sorry, there was an error processing your assessment. Please try again or contact support.'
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
