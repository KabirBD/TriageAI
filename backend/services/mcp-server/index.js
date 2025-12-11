import { Server } from '@modelcontextprotocol/sdk/server/index.js'
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js'
import axios from 'axios'
import dotenv from 'dotenv'

dotenv.config()

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3000'
const API_KEY = process.env.API_KEY || 'dev-key'

// Initialize MCP Server
const server = new Server(
  {
    name: 'triage-mcp',
    version: '1.0.0',
  },
  {
    capabilities: {
      resources: {},
      tools: {},
    },
  }
)

// Tool definitions
const tools = [
  {
    name: 'get_patient_profile',
    description: 'Get current patient profile including static data (age, gender, weight, last vitals)',
    inputSchema: {
      type: 'object',
      properties: {
        userId: {
          type: 'string',
          description: 'Patient user ID',
        },
      },
      required: ['userId'],
    },
  },
  {
    name: 'get_conversation_history',
    description: 'Get past triage conversations and their outcomes for context',
    inputSchema: {
      type: 'object',
      properties: {
        userId: {
          type: 'string',
          description: 'Patient user ID',
        },
        limit: {
          type: 'number',
          description: 'Number of past conversations to retrieve (default: 5)',
        },
      },
      required: ['userId'],
    },
  },
  {
    name: 'update_patient_profile',
    description: 'Update patient profile with new static data collected from conversation',
    inputSchema: {
      type: 'object',
      properties: {
        userId: {
          type: 'string',
          description: 'Patient user ID',
        },
        updates: {
          type: 'object',
          description: 'Fields to update (dob, gender, weight, last_temp, last_bp_systolic, last_bp_diastolic, last_hr, last_rr, last_o2)',
          properties: {
            dob: { type: 'string', description: 'Date of birth (YYYY-MM-DD)' },
            gender: { type: 'string', enum: ['male', 'female', 'other'] },
            weight: { type: 'number', description: 'Weight in kg' },
            last_temp: { type: 'number', description: 'Last temperature in °C' },
            last_bp_systolic: { type: 'number' },
            last_bp_diastolic: { type: 'number' },
            last_hr: { type: 'number', description: 'Heart rate in bpm' },
            last_rr: { type: 'number', description: 'Respiration rate' },
            last_o2: { type: 'number', description: 'O2 saturation percentage' },
          },
        },
      },
      required: ['userId', 'updates'],
    },
  },
  {
    name: 'save_triage_session',
    description: 'Save triage session with conversation data and ESI result',
    inputSchema: {
      type: 'object',
      properties: {
        userId: {
          type: 'string',
          description: 'Patient user ID',
        },
        conversation: {
          type: 'array',
          description: 'Array of message objects with role and content',
        },
        chiefComplaint: {
          type: 'string',
          description: 'Chief complaint from patient',
        },
        vitals: {
          type: 'object',
          description: 'Collected vital signs',
        },
        esiLevel: {
          type: 'number',
          description: 'Final ESI level (1-5)',
        },
        recommendation: {
          type: 'string',
          description: 'Clinical recommendation',
        },
        aiAssessment: {
          type: 'string',
          description: 'AI generated assessment summary',
        },
      },
      required: ['userId', 'conversation', 'chiefComplaint'],
    },
  },
  {
    name: 'get_medical_history',
    description: 'Get patient medical history, medications, and allergies',
    inputSchema: {
      type: 'object',
      properties: {
        userId: {
          type: 'string',
          description: 'Patient user ID',
        },
      },
      required: ['userId'],
    },
  },
  {
    name: 'generate_response',
    description: 'Generate AI response for triage conversation based on patient input',
    inputSchema: {
      type: 'object',
      properties: {
        userId: {
          type: 'string',
          description: 'Patient user ID',
        },
        userMessage: {
          type: 'string',
          description: 'Patient message',
        },
        conversationContext: {
          type: 'array',
          description: 'Previous messages in conversation',
        },
        patientProfile: {
          type: 'object',
          description: 'Current patient profile data',
        },
        stage: {
          type: 'string',
          enum: ['greeting', 'chief_complaint', 'symptoms', 'vitals', 'assessment', 'recommendation'],
          description: 'Current conversation stage',
        },
      },
      required: ['userId', 'userMessage'],
    },
  },
]

// List tools handler
server.setRequestHandler({ method: 'tools/list' }, async () => ({
  tools: tools,
}))

// Handle tool calls
server.setRequestHandler({ method: 'tools/call' }, async (request) => {
  const { name, arguments: args } = request
  
  try {
    switch (name) {
      case 'get_patient_profile':
        return await getPatientProfile(args.userId)
      
      case 'get_conversation_history':
        return await getConversationHistory(args.userId, args.limit || 5)
      
      case 'update_patient_profile':
        return await updatePatientProfile(args.userId, args.updates)
      
      case 'save_triage_session':
        return await saveTriageSession(args)
      
      case 'get_medical_history':
        return await getMedicalHistory(args.userId)
      
      case 'generate_response':
        return await generateResponse(args)
      
      default:
        return {
          isError: true,
          content: [{ type: 'text', text: `Unknown tool: ${name}` }],
        }
    }
  } catch (error) {
    console.error(`Tool error: ${name}`, error)
    return {
      isError: true,
      content: [
        {
          type: 'text',
          text: `Error executing tool: ${error.message}`,
        },
      ],
    }
  }
})

// Tool implementations
async function getPatientProfile(userId) {
  try {
    const response = await axios.get(`${BACKEND_URL}/api/patients/${userId}/profile`, {
      headers: { Authorization: `Bearer ${API_KEY}` },
    })
    return {
      content: [{ type: 'text', text: JSON.stringify(response.data, null, 2) }],
    }
  } catch (error) {
    throw new Error(`Failed to fetch patient profile: ${error.message}`)
  }
}

async function getConversationHistory(userId, limit) {
  try {
    const response = await axios.get(`${BACKEND_URL}/api/triage/history`, {
      params: { userId, limit },
      headers: { Authorization: `Bearer ${API_KEY}` },
    })
    return {
      content: [{ type: 'text', text: JSON.stringify(response.data, null, 2) }],
    }
  } catch (error) {
    throw new Error(`Failed to fetch conversation history: ${error.message}`)
  }
}

async function updatePatientProfile(userId, updates) {
  try {
    const response = await axios.put(`${BACKEND_URL}/api/patients/${userId}/profile`, updates, {
      headers: { Authorization: `Bearer ${API_KEY}` },
    })
    return {
      content: [{ type: 'text', text: JSON.stringify(response.data, null, 2) }],
    }
  } catch (error) {
    throw new Error(`Failed to update patient profile: ${error.message}`)
  }
}

async function saveTriageSession(data) {
  try {
    const response = await axios.post(`${BACKEND_URL}/api/triage/session`, data, {
      headers: { Authorization: `Bearer ${API_KEY}` },
    })
    return {
      content: [{ type: 'text', text: JSON.stringify(response.data, null, 2) }],
    }
  } catch (error) {
    throw new Error(`Failed to save triage session: ${error.message}`)
  }
}

async function getMedicalHistory(userId) {
  try {
    const response = await axios.get(`${BACKEND_URL}/api/patients/${userId}/medical-history`, {
      headers: { Authorization: `Bearer ${API_KEY}` },
    })
    return {
      content: [{ type: 'text', text: JSON.stringify(response.data, null, 2) }],
    }
  } catch (error) {
    throw new Error(`Failed to fetch medical history: ${error.message}`)
  }
}

async function generateResponse(args) {
  try {
    // This calls the backend's AI service which handles actual response generation
    const response = await axios.post(`${BACKEND_URL}/api/triage/ai-response`, args, {
      headers: { Authorization: `Bearer ${API_KEY}` },
    })
    return {
      content: [{ type: 'text', text: JSON.stringify(response.data, null, 2) }],
    }
  } catch (error) {
    throw new Error(`Failed to generate response: ${error.message}`)
  }
}

// Start server
async function main() {
  const transport = new StdioServerTransport()
  await server.connect(transport)
  console.error('Triage MCP Server running on stdio')
}

main().catch(console.error)
