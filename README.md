# TriageAI

An intelligent medical triage system that combines machine learning, natural language processing, and conversational AI to provide accurate emergency severity index (ESI) assessments and clinical recommendations.

## 🏗️ System Architecture

TriageAI consists of multiple interconnected services working together to provide comprehensive medical triage:

### Core Services

1. **Frontend (React/Vite)** - Web application for patient interactions
2. **Backend (Node.js/Express)** - Main API server and business logic
3. **ML Service (Python/FastAPI)** - Machine learning models and feature extraction
4. **MCP Server** - Model Context Protocol server for enhanced AI conversations
5. **MySQL Database** - Patient data, medical records, and triage sessions
6. **Telegram Bot** - Alternative interface for patient triage

### Service Communication Flow
```
Patient Interface (Web/Telegram)
           ↓
    Backend API Server
    ↙        ↘
ML Service    MCP Server ← → LLM (Gemini/Ollama)
    ↓            ↓
Models &     Patient Context
Features      & History
```

## 🚀 Features

### Medical Triage
- **AI-Powered Assessment**: Natural language symptom analysis with ML-based ESI scoring
- **Context-Aware Conversations**: Leverages patient medical history, medications, and allergies
- **Multi-Modal Input**: Text-based symptom description with optional structured vitals
- **Clinical Validation**: Rule-based overrides and soft flags for critical conditions

### Patient Management
- **Comprehensive Profiles**: Demographics, medical history, current medications, and allergies
- **Vital Signs Tracking**: Historical vital signs with automated analysis
- **Session History**: Complete triage session records with outcomes
- **Multi-Platform Access**: Web application and Telegram bot interface

### AI & Machine Learning
- **Random Forest Models**: Trained ESI prediction models (full features + symptoms-only)
- **Feature Extraction**: Rule-based + LLM-enhanced symptom extraction
- **Clinical Overrides**: Automatic escalation for high-risk presentations
- **Conversation AI**: Context-aware responses using MCP tools for patient data

## 📋 Prerequisites

- **Node.js** 18+
- **Python** 3.8+
- **MySQL** 5.7+ or 8.0+
- **npm** or **yarn**

## 🛠️ Installation

### 1. Clone Repository
```bash
git clone https://github.com/yourusername/TriageAI.git
cd TriageAI
```

### 2. Database Setup
```sql
CREATE DATABASE triage_db;
CREATE USER 'triage_user'@'localhost' IDENTIFIED BY 'your_password';
GRANT ALL PRIVILEGES ON triage_db.* TO 'triage_user'@'localhost';
FLUSH PRIVILEGES;
```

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
```

### 5. Frontend Setup
```bash
cd frontend
npm install
cp .env.example .env
# Edit .env with your configuration
```

### 6. MCP Server Setup
```bash
cd backend/services/mcp-server
npm install
cp .env.example .env
# Edit .env with your configuration
```

## ⚙️ Configuration

### Backend Environment (`.env`)
```bash
# Server Configuration
NODE_ENV=development
PORT=3000
HOST=0.0.0.0

# MySQL Database
DB_HOST=localhost
DB_PORT=3306
DB_USER=triage_user
DB_PASSWORD=your_password
DB_NAME=triage_db

# JWT Configuration
JWT_SECRET=your_jwt_secret_key_change_in_production
JWT_EXPIRES_IN=24h

# Services
ML_SERVICE_URL=http://127.0.0.1:8000

# Optional: AI Enhancement
GOOGLE_API_KEY=your_gemini_api_key
LOCAL_LLM_ENABLED=false
LOCAL_LLM_BASEURL=http://127.0.0.1:11434/v1
LOCAL_LLM_MODEL=llama3.2:3b

# Optional: Telegram Bot
TELEGRAM_BOT_TOKEN=your_bot_token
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
# Terminal 1: ML Service
cd backend/services/ml-service
python server.py

# Terminal 2: Backend
cd backend
npm start

# Terminal 3: Frontend
cd frontend
npm run dev

# Terminal 4: MCP Server (Optional)
cd backend/services/mcp-server
npm start
```

Access the application at: http://localhost:5173

## 📊 API Documentation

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

## 🤖 Telegram Bot

### Setup
1. Create a bot with [@BotFather](https://t.me/botfather)
2. Add the bot token to your backend `.env`
3. Generate a link code in the web app (Profile → Telegram)
4. Use `/link CODE` command in Telegram

### Commands
- `/start` - Initialize bot and link account
- `/triage` - Start structured triage assessment
- `/ai` - Start AI conversation (uses full patient context)
- `/history` - View triage history
- `/profile` - View medical profile
- `/unlink` - Disconnect Telegram account

## 🧠 Machine Learning Models

### Model Architecture
- **Algorithm**: Random Forest Classifier
- **Features**: 100+ medical symptoms and demographic factors
- **Training**: ESI-labeled emergency department data
- **Validation**: Clinical rule-based overrides

### Model Variants
1. **Full Model**: Uses all extracted features + demographics
2. **Symptoms-Only**: Uses only symptom presence (fallback)

### Clinical Overrides
- **Chest Pain**: Auto-escalate for cardiac symptoms
- **Stroke Signs**: FAST assessment triggers
- **Respiratory Distress**: Breathing difficulty escalation
- **Trauma**: Injury mechanism analysis
- **Pediatric/Geriatric**: Age-specific modifications

## 🗄️ Database Schema

### Core Tables
- `users` - Patient accounts and demographics
- `triage_sessions` - Completed triage assessments
- `conversation_context` - Chat history and context
- `vitals` - Vital signs measurements
- `medical_history` - Past medical conditions
- `medications` - Current medications
- `allergies` - Known allergies
- `telegram_users` - Telegram account linking

## 🔧 Development

### Project Structure
```
TriageAI/
├── backend/                 # Node.js API server
│   ├── src/
│   │   ├── routes/         # API route definitions
│   │   ├── services/       # Business logic
│   │   ├── middleware/     # Auth, validation, etc.
│   │   ├── database/       # DB connection & migrations
│   │   ├── telegram/       # Telegram bot
│   │   └── config/         # Configuration management
│   └── services/
│       ├── ml-service/     # Python ML service
│       └── mcp-server/     # MCP conversation server
├── frontend/               # React web application
│   └── src/
│       ├── pages/          # Main application pages
│       ├── components/     # Reusable UI components
│       ├── store/          # Zustand state management
│       └── api/            # API client and endpoints
├── start.bat               # Windows startup script
└── ngrok.yml               # Tunneling configuration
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
- **scikit-learn**: Machine learning models
- **pandas**: Data manipulation and analysis
- **joblib**: Model serialization
- **Google Generative AI**: Enhanced text processing

#### Frontend Stack
- **React 18**: Modern React with hooks
- **Vite**: Fast build tool and dev server
- **React Router**: Client-side routing
- **Zustand**: Lightweight state management
- **Tailwind CSS**: Utility-first styling
- **Lucide React**: Icon library
- **PWA Support**: Service worker and offline capability

#### MCP Server
- **@modelcontextprotocol/sdk**: MCP protocol implementation
- **Node.js**: Runtime environment
- **Axios**: HTTP client for backend integration

## 🔐 Security Features

- **Password Hashing**: bcrypt with salt rounds
- **JWT Authentication**: Stateless token-based auth
- **Input Validation**: Request validation middleware
- **CORS Protection**: Configurable origin policies
- **SQL Injection Prevention**: Parameterized queries
- **Rate Limiting**: Planned for production deployment

## 🚀 Deployment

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

1. Fork the repository
2. Create a feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

### Development Guidelines
- Follow ESLint configuration for JavaScript/React
- Use meaningful commit messages
- Add tests for new features
- Update documentation as needed
- Ensure backward compatibility

## 📝 License

This project is licensed under the ISC License - see the [LICENSE](LICENSE) file for details.

## 🆘 Support

### Common Issues

**Database Connection Errors**
- Verify MySQL is running and accessible
- Check database credentials in `.env`
- Ensure database and user exist

**ML Service Errors**
- Verify Python dependencies are installed
- Check model files are present in `models/` directory
- Validate environment configuration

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