# LocalSuggestion - Hospital Comparison App

A React + Express application for comparing hospitals with two modes: Regular checkup and Emergency.

## Quick Start

### Prerequisites
- Node.js 18+ and npm
- MongoDB (optional — falls back to in-memory MongoMemoryServer for demo)

### Installation

**1. Root directory (server):**
```bash
npm install
```

**2. Client directory:**
```bash
cd client
npm install
cd ..
```

### Running

**Development (requires MongoDB running or uses in-memory fallback):**
```bash
npm start
# This runs: build:client -> start server on port 4000
```

The server will:
- Connect to MongoDB via `MONGODB_URI` (if set in `.env`)
- Fall back to `mongodb-memory-server` for demo (no local MongoDB needed)
- Auto-seed demo hospitals if database is empty
- Serve the built React app on port 4000

**Seed data manually:**
```bash
npm run seed
```

### Environment Variables (optional)

Create `.env` in root:
```
MONGODB_URI=mongodb://localhost:27017/localsuggestion
# Or Atlas: mongodb+srv://user:pass@cluster.mongodb.net/localsuggestion
```

### Project Structure
```
localsuggestion/
├── client/          # React + Vite + Tailwind frontend
│   ├── src/
│   │   └── App.jsx  # Main UI with two-column hospital comparison
│   └── ...
├── models/
│   └── Hospital.js  # Mongoose schema
├── server.js        # Express API + SPA fallback + graceful shutdown
├── seed.js          # Demo data seeder
└── package.json
```

### API Endpoints
- `GET /api/hospitals/compare` — Returns both regular & emergency ranked lists
- `GET /api/hospitals?emergency=true|false` — Legacy single-mode endpoint
- `GET /api/health` — Health check (if added)

### Tech Stack
- **Frontend:** React 18, Vite, Tailwind CSS, lucide-react
- **Backend:** Express, Mongoose, mongodb-memory-server (demo)
- **Build:** `npm run build:client` compiles client to `client/dist`, served by Express