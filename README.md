# TriageAI

An intelligent medical triage system that combines machine learning, natural language processing, and conversational AI to provide accurate emergency severity index (ESI) assessments and clinical recommendations.

## ✨ Key Highlights

- 🏥 **ESI Level 1-5 Prediction** - ML-powered emergency severity assessment
- 🗣️ **Bilingual Voice Input** - Web Speech API with live transcription and pause detection
- 🤖 **AI Conversation Mode** - Natural language triage with context-aware LLM (Gemini/Ollama)
- 📊 **Dual ML Models** - Full model with vitals + symptoms-only fallback
- ⚕️ **Clinical Overrides** - Automatic escalation for high-risk conditions (chest pain, stroke, etc.)
- 📱 **Multi-Platform** - Web app (PWA) + Telegram bot
- 🔒 **Privacy-First** - Local processing, no cloud audio storage
- 📈 **Data Visualization** - ESI probability charts and confidence scores

## 🏗️ System Architecture

TriageAI consists of multiple interconnected services working together to provide comprehensive medical triage:

### Core Services

1. **Frontend (React/Vite)** - Progressive Web App with Web Speech API for voice input
2. **Backend (Node.js/Express)** - Main API server, authentication, and business logic
3. **ML Service (Python/FastAPI)** - Machine learning models, feature extraction, and ESI prediction
4. **MySQL Database** - Relational database for patient data, medical records, and triage sessions
5. **Telegram Bot** - Alternative messaging interface for patient triage
6. **Conversation Service** - MCP-style AI conversation with context-aware tool calling (integrated in Backend)

### Service Communication Flow
```
Patient Interface (Web/Telegram)
           ↓
    Backend API Server
    ↙                    ↘
ML Service        Conversation Service
    ↓                      ↓
Models &            LLM (Gemini/Ollama)
Features            with MCP-style Tools
                    (Patient Context & History)
```

## 🚀 Features

### Medical Triage
- **Dual-Mode Assessment**: 
  - **Structured Flow**: 3-step wizard (Describe → Review → Results) with editable extractions
  - **AI Conversation**: Natural language chat with context-aware LLM
- **AI-Powered Assessment**: 
  - Random Forest ML models with 100+ features
  - Dual models: full (with vitals) + symptoms-only (fallback)
  - Clinical override rules for high-risk conditions
  - Soft flags for confidence and risk indicators
- **Voice Input (Web Speech API)**: 
  - **Live transcription** - Text appears in real-time as you speak
  - **Bilingual support** - English (en-US) and Bangla (bn-BD)
  - **Interim results** - See words forming in gray before they're finalized
  - **Smart pause detection** - Auto-sends after 1.5s of silence
  - **Language selector** - Choose English or বাংলা
  - **Browser-based** - No backend needed, instant response
  - **Continuous listening** - Keeps listening until you stop it
- **Context-Aware Analysis**: 
  - Leverages patient medical history automatically
  - Considers current medications (especially anticoagulants)
  - Factors in known allergies
  - Age-binning to reduce bias
- **Multi-Modal Input**: 
  - Text or voice symptom description
  - Guided vital signs self-assessment with visual status indicators
  - Manual symptom selection from 100+ canonical symptoms
  - Severity adjustment (mild/moderate/severe)
- **Clinical Validation**: 
  - Rule-based overrides for chest pain, stroke, respiratory distress
  - Automatic escalation for critical presentations
  - Soft flags for borderline cases

### Patient Management
- **Comprehensive Profiles**: Demographics, medical history, current medications, and allergies
- **Vital Signs Tracking**: Historical vital signs with automated analysis
- **Self-Assessment Tools**: Visual vital signs self-assessment with status indicators
- **Session History**: Complete triage session records with outcomes and downloadable reports
- **Multi-Platform Access**: Web application and Telegram bot interface

### Triage Workflow
- **Step 1 - Symptom Description**: Text or voice input with real-time character counter
- **Step 2 - Review & Refine**: Edit extracted symptoms, add/remove symptoms, adjust severity, input vitals
- **Step 3 - Results**: ESI level with confidence, clinical recommendations, visual charts, soft flags, downloadable report

### AI & Machine Learning
- **Dual Random Forest Models**: Full model (with vitals) + symptoms-only fallback model
- **Feature Extraction**: Rule-based regex + LLM-enhanced (Gemini) symptom extraction
- **Clinical Overrides**: Automatic escalation for high-risk presentations (chest pain, stroke, respiratory distress)
- **Age Binning**: Clinically meaningful age categories to reduce age bias
- **Soft Flags**: Risk indicators for model confidence and clinical validation
- **Conversation AI**: Context-aware responses using MCP-style function calling (Gemini/Ollama)

## 📋 Prerequisites

- **Node.js** 18+ (for Backend and Frontend)
- **Python** 3.8+ (for ML Service)
- **MySQL** 5.7+ or 8.0+ (for database)
- **Modern Browser** (Chrome, Safari, or Edge for Web Speech API voice input)
- **npm** or **yarn** (Node package manager)
- **pip** (Python package manager)

### Optional
- **ngrok** - For exposing local server to internet (Telegram webhook)
- **Ollama** - For local LLM support (alternative to Gemini)
- **CUDA** - For GPU acceleration (speeds up ML predictions)

### Important Notes
- **ML Model Files Required**: The ML service requires trained model files (.joblib) in the `models/` directory. These are not included in the repository due to size.
- **Voice Input**: Uses Web Speech API - works in Chrome, Safari, and Edge browsers.
- **LAN Access**: Set `HOST=0.0.0.0` in backend `.env` to access from mobile devices on your network.

## 🛠️ Installation

### 1. Clone Repository
```bash
git clone https://github.com/KabirBD/TriageAI.git
cd TriageAI
```

### 2. Database Setup
```sql
CREATE DATABASE triage_db;
-- You can use root user or create a dedicated user:
CREATE USER 'triage_user'@'localhost' IDENTIFIED BY 'your_password';
GRANT ALL PRIVILEGES ON triage_db.* TO 'triage_user'@'localhost';
FLUSH PRIVILEGES;
```

**Note**: The example `.env` uses `root` user by default. Update `DB_USER` and `DB_PASSWORD` in `.env` accordingly.

### 3. Backend Setup
```bash
cd backend
npm install
cp .env.example .env
# Edit .env with your configuration
npm run db:migrate
```

### 4. ML Service Setup
```bash
cd backend/services/ml-service
pip install -r requirements.txt
cp .env.sample .env
# Edit .env with your configuration
# Models should be in the models/ directory
```

### 5. Frontend Setup
```bash
cd frontend
npm install
cp .env.example .env
# Edit .env with your configuration
```

### 7. Optional: Set up ngrok for Telegram webhook (if using Telegram bot)
```bash
# Install ngrok from https://ngrok.com/download
# Create a local ngrok.yml with your settings (do not commit it)
# Run: ngrok start --config ngrok.yml frontend backend
```

## ⚙️ Configuration

### Backend Environment (`.env`)
```bash
# Server Configuration
NODE_ENV=development
PORT=3000
HOST=0.0.0.0
# Note: Set HOST=0.0.0.0 to allow LAN/phone access, localhost=127.0.0.1 (local only)

# MySQL Database
DB_HOST=localhost
DB_PORT=3306
DB_USER=root
DB_PASSWORD=your_mysql_password
DB_NAME=triage_db

# JWT Configuration
JWT_SECRET=your_jwt_secret_key_change_in_production
JWT_EXPIRES_IN=24h

# Python ML Service
ML_SERVICE_URL=http://127.0.0.1:8000

# CORS Configuration
CORS_ORIGIN=*

# Google AI (Gemini) - Optional
GOOGLE_API_KEY=

# Local LLM Configuration (Ollama/OpenAI-compatible) - Optional
LOCAL_LLM_ENABLED=false
LOCAL_LLM_BASEURL=http://127.0.0.1:11434/v1
LOCAL_LLM_MODEL=llama3.2:3b
LOCAL_LLM_API_KEY=ollama

# Telegram Bot (Optional)
TELEGRAM_BOT_TOKEN=
```

### ML Service Environment (`.env`)
```bash
# Server Configuration
PORT=8000
HOST=127.0.0.1

# ML Configuration
MODEL_DIR=models
MODEL_CONFIDENCE_THRESHOLD=0.70
SOFT_FLAG_ESCALATION_THRESHOLD=0.85

# Optional: Enhanced Text Processing
GEMINI_API_KEY=your_gemini_api_key
```

### Frontend Environment (`.env`)
```bash
VITE_API_URL=http://localhost:3000/api
```

## 🚀 Quick Start

### Using the Start Script (Windows)
```bash
# Double-click start.bat or run:
start.bat
```

### Manual Start
```bash
# Terminal 1: ML Service (Required)
cd backend/services/ml-service
python server.py

# Terminal 2: Backend API (Required)
cd backend
npm start

# Terminal 3: Frontend (Required)
cd frontend
npm run dev

# Optional: Start ngrok for Telegram webhook
ngrok start --config ngrok.yml frontend backend
```

Access the application at: http://localhost:5173

### Service Ports
- **Frontend**: http://localhost:5173 (Vite dev server)
- **Backend API**: http://localhost:3000
- **ML Service**: http://localhost:8000 (or 127.0.0.1:8000)
- **Voice Input**: Web Speech API (Browser-based, no server needed)

**Note**: Set `HOST=0.0.0.0` in backend `.env` to allow access from other devices on your local network (e.g., testing on mobile phones).

## 📊 API Documentation

### Triage Flow

The triage process follows this workflow:

1. **Extract** (`POST /api/triage/extract`): Extract symptoms and vitals from text
   - Input: Patient's symptom description (text)
   - Output: Extracted features, suggested symptoms, demographics, vitals
   - User can review and modify before prediction

2. **Review & Refine** (Frontend Step 2): User edits extracted data
   - Add/remove symptoms
   - Adjust symptom severity (mild/moderate/severe)
   - Input/correct vitals
   - Update demographics

3. **Predict** (`POST /api/triage`): Perform ML-based triage
   - Input: Finalized symptoms, vitals, demographics
   - Output: ESI level (1-5), confidence, soft flags, clinical recommendation
   
4. **Save Session** (`POST /api/triage/session`): Store triage session
   - Input: Complete triage data + conversation history
   - Output: Session ID for future reference

### Alternative: AI Conversation Mode

Instead of structured steps, users can have natural language conversations:
- `POST /api/triage/ai-response`: Natural conversation endpoint
- Uses Gemini/Ollama with MCP-style tool calling
- Automatically fetches patient context (medical history, medications, allergies)
- Performs triage when sufficient information gathered
- Available via web app and Telegram bot (`/ai` command)

### Authentication Endpoints
- `POST /api/auth/register` - Register new patient
- `POST /api/auth/login` - Patient login
- `GET /api/auth/me` - Get current user profile
- `PUT /api/auth/me` - Update user profile

### Triage Endpoints
- `POST /api/triage` - Perform full triage assessment
- `POST /api/triage/extract` - Extract features only (no prediction)
- `POST /api/triage/ai-response` - Natural conversation endpoint
- `POST /api/triage/session` - Save triage session

### Patient Data Endpoints
- `GET /api/patients/me/context` - Get full patient context
- `GET /api/patients/me/medical-history` - Get medical history
- `GET /api/patients/me/medications` - Get current medications
- `GET /api/patients/me/allergies` - Get allergies
- `GET /api/patients/me/vitals` - Get vital signs history

### ML Service Endpoints
- `POST /extract` - Extract symptoms/vitals from text
- `POST /triage` - Full ML-based triage with clinical overrides
- `GET /health` - Service health check

## 🎤 Voice Input Feature

### Overview
TriageAI uses **Web Speech API** for live speech recognition directly in the browser - no backend server needed!

### Features
- **Live Transcription**: Text appears in real-time as you speak
- **Interim Results**: See words forming (in gray) before they're finalized
- **Bilingual Support**: English (en-US) and Bangla (bn-BD)
- **Smart Pause Detection**: Auto-sends text after 1.5s of silence
- **Continuous Listening**: Keeps listening until you stop it
- **Language Selector**: Choose English or বাংলা
- **Browser-based**: Instant response, no network latency
- **Editable Results**: Transcribed text appears in input field and can be edited

### Browser Support
- ✅ Chrome/Edge (best support)
- ✅ Safari (macOS/iOS)
- ❌ Firefox (not yet supported)

### How It Works
1. Click microphone button to start listening
2. Select language (English or বাংলা)
3. Speak naturally - text appears live as you talk
4. Interim text shows in gray, final text in black
5. Continue speaking → Recording continues for next segment
6. Stop manually or wait 5 seconds for auto-stop

### Example Usage
```
User speaks: "I have a fever" [pause 2s]
→ Text appears: "I have a fever"

User continues: "and chest pain" [pause 2s]  
→ Text appends: "I have a fever and chest pain"

User continues: "since yesterday" [pause 5s]
→ Text appends: "I have a fever and chest pain since yesterday"
→ Recording auto-stops
```

### Technology
- **Primary**: Web Speech API (browser-native, no backend required)
- **Languages**: English (en-US) and Bangla (bn-BD)
- **Privacy**: Audio stays in the browser

### Optional Server-Side STT
If you plan to add a server-side Speech-to-Text service (e.g., Whisper), you will need to implement and host it separately. This repository does not include the STT service or startup scripts.

## 🤖 Telegram Bot

The Telegram bot provides the same comprehensive health check flow as the web application:

### Features
- **3-Step Triage Flow**: Matches web application exactly
  - Step 1: Describe symptoms (text input)
  - Step 2: Optional vital signs (parsed from natural text like "temp 38.5, bp 120/80, hr 75")
  - Step 3: Review and confirm before assessment
- **ML-Powered Analysis**: Same ML service extraction and prediction as web
- **Real-time Results**: ESI level, confidence, recommendations, and clinical flags
- **Account Linking**: Syncs with web app - all sessions saved to patient history
- **Context-Aware**: Uses patient medical history, medications, and allergies automatically

### Setup with Polling (recommended)
1. Create a bot with [@BotFather](https://t.me/botfather)
2. Copy the bot token
3. Add `TELEGRAM_BOT_TOKEN=your_token_here` to backend `.env`
4. Backend will auto-initialize bot on startup
5. Link your account:
   - Generate a link code in web app: Profile → Telegram → Generate Link Code
   - Send `/link YOUR_CODE` in Telegram
   - Or share phone number if registered with one

### Setup with ngrok (for webhook - advanced)
For webhook functionality instead of polling:

1. Install ngrok from [https://ngrok.com/download](https://ngrok.com/download)
2. Create a local `ngrok.yml` with your tunnels (do not commit it):
```yaml
version: "2"
authtoken: your_ngrok_auth_token
tunnels:
  frontend:
    proto: http
    addr: 5173
  backend:
    proto: http
    addr: 3000
```
3. Run: `ngrok start --config ngrok.yml frontend backend`
4. Use the backend tunnel URL for webhook configuration

### Commands
- `/start` - Initialize bot and get linking instructions
- `/link CODE` - Link Telegram to web app account
- `/triage` - Start 3-step health check (matches web flow)
- `/ai` - Start AI conversation (uses full patient context with MCP tools)
- `/history` - View triage history
- `/profile` - View medical profile
- `/unlink` - Disconnect Telegram account
- `/cancel` - Cancel current triage session
- `/help` - Show available commands

### Telegram Flow Example
```
User: /triage
Bot: 🏥 Welcome to TriageAI Health Check
     Step 1 of 3: Describe Your Symptoms
     Please describe what you're experiencing...

User: I have fever since 2 days, headache, and body pain

Bot: ✅ Analysis Complete!
     Detected Symptoms:
     • Fever
     • Headache
     • Body pain
     
     Step 2 of 3: Vital Signs
     Do you have vital signs to provide?
     [✅ Yes, I have vitals] [⏭️ Skip vitals]

User: [Clicks "Yes, I have vitals"]
Bot: 📝 Please provide your vital signs:
     Example: "temp 38.5, bp 130/85, hr 88"

User: temp 38.5, hr 88

Bot: ✅ Vitals recorded!
     📋 Step 3 of 3: Review Your Information
     Your Symptoms: I have fever since 2 days, headache...
     Detected: 3 symptoms identified
     Vital Signs:
     • Temperature: 38.5°C
     • Heart Rate: 88 bpm
     
     Ready for triage assessment?
     [✅ Confirm & Get Assessment]

User: [Clicks "Confirm"]
Bot: 🟡 TRIAGE ASSESSMENT RESULT
     ESI Level: 3 - SEMI-URGENT
     Confidence: 85.2%
     
     🟡 MEDICAL ATTENTION RECOMMENDED
     Schedule doctor appointment within 24-48 hours.
```

## 🧠 Machine Learning Models

### Model Architecture
- **Algorithm**: Random Forest Classifier
- **Dual Models**: 
  1. **Full Model** (`rf_full.joblib`): Uses all extracted features + demographics + vitals (100+ features)
  2. **Symptoms-Only Model** (`rf_symptoms.joblib`): Uses only symptom presence (fallback when vitals unavailable)
- **Training**: ESI-labeled emergency department data
- **Validation**: Clinical rule-based overrides

### Feature Engineering
- **Age Binning**: Converts raw age to clinically meaningful categories (infant, child, adolescent, young adult, adult, middle age, senior, elderly) to reduce age bias
- **Medical History Flags**: Diabetes, kidney disease, heart failure, hypertension, asthma, epilepsy, anemia
- **Medication Flags**: Anticoagulants detection (warfarin, xarelto, eliquis, etc.)
- **Vital Signs**: Heart rate, blood pressure (systolic/diastolic), temperature, respiratory rate, oxygen saturation
- **100+ Symptoms**: Comprehensive chief complaint categories (cc_chestpain, cc_shortnessofbreath, etc.)

### Clinical Overrides
The system includes automatic escalation rules that override ML predictions for high-risk conditions:
- **Chest Pain**: Auto-escalate for cardiac symptoms
- **Stroke Signs**: FAST assessment triggers (facial droop, arm weakness, speech difficulty)
- **Respiratory Distress**: Breathing difficulty escalation
- **Trauma**: Injury mechanism analysis
- **Unresponsive/Altered Mental Status**: Immediate escalation
- **Pediatric/Geriatric**: Age-specific modifications

### Soft Flags
Risk indicators that don't necessarily override predictions but provide clinical context:
- High confidence flags for critical symptoms
- Age-based risk adjustments
- Vital sign abnormality indicators
- Medical history risk factors

### Extraction Methods
1. **Rule-Based**: Regex patterns for vitals and common symptom phrases
2. **LLM-Enhanced** (optional): Gemini API for nuanced symptom extraction and negation detection
3. **Fallback**: Token-based extraction when LLM unavailable

## 🗄️ Database Schema

### Core Tables
- `users` - Patient accounts and demographics (id, uuid, email, phone, password_hash, first_name, last_name, date_of_birth, gender, role)
- `triage_sessions` - Completed triage assessments (uuid, user_id, chief_complaint, ml_output, esi_level, status)
- `patient_vitals` - Vital signs measurements (user_id, heart_rate, systolic_bp, diastolic_bp, respiratory_rate, temperature, oxygen_saturation)
- `patient_medical_history` - Past medical conditions (user_id, condition_name, condition_code, diagnosed_date, is_active)
- `patient_medications` - Current medications (user_id, medication_name, dosage, frequency, start_date, is_active)
- `patient_allergies` - Known allergies (user_id, allergen, reaction, severity)
- `telegram_users` - Telegram account linking (user_id, telegram_chat_id, telegram_username, is_verified, verification_code)

## 🔧 Development

### Project Structure
```
TriageAI/
├── backend/                 # Node.js API server
│   ├── src/
│   │   ├── routes/         # API route definitions (auth, patients, triage, ai-triage, telegram)
│   │   ├── services/       # Business logic (triageService, conversationService, patientService, mlServiceClient)
│   │   ├── middleware/     # Auth, validation, error handling, rate limiting
│   │   ├── database/       # DB connection, migrations, and seed data
│   │   ├── telegram/       # Telegram bot implementation
│   │   └── config/         # Configuration management
│   └── services/
│       ├── ml-service/     # Python ML service (FastAPI)
│       │   ├── app/        # FastAPI app and routes
│       │   ├── services/   # Extraction, prediction, features
│       │   ├── models/     # ML model files (.joblib)
│       │   └── config/     # Settings and configuration
│       └── mcp-server/     # MCP server reference (tools integrated in conversation service)
├── frontend/               # React web application
│   └── src/
│       ├── pages/          # Main pages (Login, Register, TriageStep1-3, History, Profile)
│       ├── components/     # Reusable UI (VoiceRecorder, SymptomSelector, VitalInput, ESIBadge)
│       ├── store/          # Zustand state management (auth, triage, triageFlow, theme)
│       └── api/            # API client and endpoints
├── start.bat               # Windows all-services startup script
```

### Key Technologies

#### Backend Stack
- **Express.js**: Web framework and API routing
- **MySQL2**: Database connectivity with connection pooling
- **JWT**: Stateless authentication
- **bcryptjs**: Password hashing
- **node-telegram-bot-api**: Telegram bot integration
- **@google/generative-ai**: Gemini AI integration
- **OpenAI SDK**: Local LLM support (Ollama compatible)

#### ML Service Stack
- **FastAPI**: High-performance API framework
- **scikit-learn**: Machine learning models (Random Forest)
- **pandas**: Data manipulation and analysis
- **joblib**: Model serialization and loading
- **numpy**: Numerical computing
- **Google Generative AI**: Enhanced text processing with Gemini
- **uvicorn**: ASGI server
- **pydantic**: Data validation

#### Frontend Stack
- **React 18**: Modern React with hooks
- **Vite**: Fast build tool and dev server
- **React Router**: Client-side routing
- **Zustand**: Lightweight state management
- **Tailwind CSS**: Utility-first styling
- **Lucide React**: Icon library
- **Recharts**: Data visualization library for ESI probability charts
- **Axios**: HTTP client for API calls
- **PWA Support**: Service worker and offline capability (vite-plugin-pwa)

#### STT Service Stack
- **FastAPI**: High-performance API framework
- **OpenAI Whisper**: Speech recognition model (small - 244MB)
- **uvicorn**: ASGI server
- **Python 3.8+**: Runtime environment

#### Conversation Service (MCP-Style)
- **Google Generative AI**: Gemini API with function calling
- **OpenAI SDK**: Local LLM support (Ollama compatible)
- **Tool Calling**: MCP-style function declarations for patient context
- Available Tools: get_patient_context, get_medical_history, get_medications, get_allergies, get_vitals, perform_triage

## 🔐 Security Features

- **Password Hashing**: bcrypt with salt rounds
- **JWT Authentication**: Stateless token-based auth
- **Input Validation**: Request validation middleware
- **CORS Protection**: Configurable origin policies
- **SQL Injection Prevention**: Parameterized queries
- **Rate Limiting**: Planned for production deployment

## 🚀 Deployment

### Windows Startup Scripts

The project includes convenient batch scripts for Windows:

- **start.bat**: Launches all core services (ML service, Backend, Frontend)
  - Automatically kills existing processes on ports 3000, 5173, 8000
  - Checks if MySQL is running
  - Starts services in sequence with proper delays

### Production Considerations

1. **Environment Variables**: Secure credential management
2. **Database**: Connection pooling and backup strategies
3. **Load Balancing**: Multiple backend instances
4. **ML Service Scaling**: Model caching and optimization
5. **Monitoring**: Health checks and logging
6. **SSL/TLS**: HTTPS encryption
7. **CDN**: Static asset delivery

### Docker Support (Planned)
- Multi-service Docker Compose configuration
- Optimized production images
- Health check integration

## 🤝 Contributing

Contributions are welcome! Please feel free to submit a Pull Request. For major changes:

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

### Development Guidelines
- Follow existing code style and conventions
- Write clear, focused commits
- Update documentation as needed
- Test your changes thoroughly

## 📝 License

This project is licensed under the ISC License - see the [LICENSE](LICENSE) file for details.

## 🆘 Support

### Common Issues

**Database Connection Errors**
- Verify MySQL is running and accessible
- Check database credentials in `.env`
- Ensure database and user exist

**ML Service Errors**
- Verify Python dependencies are installed (`pip install -r requirements.txt`)
- **CRITICAL**: Ensure trained model files (.joblib) are present in `backend/services/ml-service/models/` directory:
  - `rf_full.joblib` or `rf_symptoms.joblib` (Random Forest models)
  - `feature_columns_full.joblib` or `feature_columns_symptoms.joblib`
  - `median_imputer_full.joblib` or `median_imputer_symptoms.joblib`
- Validate environment configuration in `.env`
- Check `MODEL_DIR` path in settings

**Frontend Build Issues**
- Clear npm cache: `npm cache clean --force`
- Delete `node_modules` and reinstall
- Check Node.js version compatibility

### Getting Help
- Create an issue on GitHub
- Check existing documentation
- Review console logs for error details

## 🙏 Acknowledgments

- Emergency Severity Index (ESI) framework
- Open-source medical datasets for model training
- FastAPI and React communities
- Model Context Protocol specification

---

**⚠️ Medical Disclaimer**: This system is designed for triage assistance and educational purposes. It should not replace professional medical judgment or emergency services. Always consult healthcare professionals for medical advice and call emergency services for urgent medical situations.