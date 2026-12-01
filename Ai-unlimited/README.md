# AI Chatbot Unlimited

A full-stack AI chatbot with image search, translation, and unlimited Gemini API key rotation using Node.js, Express, MongoDB, and React.

## Features

- 💬 **Text Chat** - Natural language conversations with Gemini AI
- 🖼️ **Image Analysis** - Upload images for detailed analysis and description
- 🔍 **Image Search** - Search for image concepts and descriptions
- 🔄 **Image Comparison** - Compare multiple images
- 🌐 **Translation** - Translate text between 20+ languages with auto-detection
- 🔑 **Unlimited Key Rotation** - Automatic Gemini API key rotation with health monitoring
- 💾 **Response Caching** - Intelligent caching to reduce API calls
- 📱 **Responsive UI** - Modern React interface with sidebar navigation
- 🗄️ **MongoDB Storage** - Persistent conversation history

## Tech Stack

### Backend
- Node.js + Express
- MongoDB + Mongoose
- Gemini API (Google Generative AI)
- Node-Cache for response caching
- Multer for file uploads

### Frontend
- React 18
- React Router (hash-based)
- Lucide React icons
- Axios for API calls
- Custom CSS with CSS variables

## Project Structure

```
Ai-unlimited/
├── server.js                 # Express entry point
├── package.json              # Backend dependencies
├── .env                      # Environment variables
├── models/
│   └── Conversation.js       # MongoDB conversation model
├── routes/
│   ├── chat.js               # Text chat endpoints
│   ├── image.js              # Image analysis/search endpoints
│   └── translate.js          # Translation endpoints
├── services/
│   └── geminiKeyRotation.js  # Key rotation & caching logic
└── client/                   # React frontend
    ├── package.json
    ├── public/
    │   └── index.html
    └── src/
        ├── index.js
        ├── index.css
        ├── App.js
        ├── context/
        │   └── ChatContext.jsx
        ├── services/
        │   └── api.js
        └── components/
            ├── Sidebar.jsx
            ├── ChatArea.jsx
            ├── Message.jsx
            ├── InputArea.jsx
            └── TypingIndicator.jsx
```

## Setup Instructions

### Prerequisites
- Node.js 18+
- MongoDB (local or Atlas)
- Gemini API keys (get from [Google AI Studio](https://makersuite.google.com/app/apikey))

### Backend Setup

```bash
# Install backend dependencies
npm install

# Copy and configure environment variables
cp .env.example .env
# Edit .env with your MongoDB URI and Gemini API keys

# Start backend server
npm run dev
```

### Frontend Setup

```bash
# Install frontend dependencies
cd client
npm install

# Start React development server
npm start
```

### Full Development

```bash
# From root directory - runs both backend and frontend
npm run dev:full
```

## Environment Variables

| Variable | Description | Required |
|----------|-------------|----------|
| `PORT` | Server port (default: 5000) | No |
| `MONGODB_URI` | MongoDB connection string | Yes |
| `NODE_ENV` | Environment (development/production) | No |
| `GEMINI_API_KEYS` | Comma-separated Gemini API keys | Yes |

### Example `.env`

```env
PORT=5000
MONGODB_URI=mongodb://localhost:27017/ai-chatbot
NODE_ENV=development
GEMINI_API_KEYS=key1,key2,key3,key4,key5
```

## API Endpoints

### Chat
- `POST /api/chat/send` - Send a message
- `GET /api/chat/history/:sessionId` - Get conversation history
- `GET /api/chat/sessions` - List all sessions
- `DELETE /api/chat/session/:sessionId` - Delete a session
- `PUT /api/chat/session/:sessionId` - Update session
- `GET /api/chat/key-status` - Get key rotation status
- `POST /api/chat/reset-key` - Reset key health

### Image
- `POST /api/image/analyze` - Analyze uploaded image
- `POST /api/image/search` - Search image concepts
- `POST /api/image/compare` - Compare multiple images

### Translation
- `POST /api/translate/translate` - Translate text
- `POST /api/translate/detect-language` - Detect language
- `GET /api/translate/languages` - Get supported languages
- `POST /api/translate/batch-translate` - Batch translate

## Key Rotation System

The key rotation system (`services/geminiKeyRotation.js`) provides:

1. **Round-robin with health checks** - Distributes requests across healthy keys
2. **Automatic failover** - Skips rate-limited or unhealthy keys
3. **Rate limit handling** - Respects `retry-after` headers
4. **Health monitoring** - Tracks success/error rates per key
5. **Response caching** - Caches responses by content hash (TTL: 30min-24h)
6. **Statistics logging** - Periodic key usage reports

### Cache Strategy

| Operation | Cache TTL |
|-----------|-----------|
| Chat responses | 30 minutes |
| Image analysis | 1 hour |
| Image search | 30 minutes |
| Translations | 24 hours |
| Language detection | 24 hours |

## Usage

1. **Start a conversation** - Click "New Chat" in sidebar
2. **Chat normally** - Type messages and press Enter
3. **Analyze images** - Click 📷 icon, select image, add optional prompt
4. **Search images** - Type a query and click 🔍 in input area
5. **Translate** - Click 🌐 icon to open translation panel
6. **View history** - All sessions persist in sidebar

## Production Deployment

### Backend
```bash
NODE_ENV=production npm start
```

### Frontend
```bash
cd client
npm run build
# Serve build/ folder with nginx or similar
```

### Docker (Optional)
```dockerfile
# Backend Dockerfile
FROM node:18-alpine
WORKDIR /app
COPY package*.json ./
RUN npm ci --only=production
COPY . .
EXPOSE 5000
CMD ["node", "server.js"]
```

## Key Features Explained

### Unlimited Key Rotation
- Add multiple Gemini API keys to `GEMINI_API_KEYS` (comma-separated)
- System automatically rotates through keys
- Unhealthy keys are temporarily disabled
- Rate-limited keys are skipped until reset
- Statistics available at `/api/chat/key-status`

### Image Analysis
- Supports JPEG, PNG, WebP, GIF up to 10MB
- Detailed descriptions with visual elements
- Custom prompts for specific analysis needs

### Translation
- 20+ supported languages
- Auto-detection of source language
- Context-aware translations
- Batch translation support

## License

MIT License - feel free to use for personal or commercial projects.

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Submit a pull request

## Support

For issues or questions, please open a GitHub issue.