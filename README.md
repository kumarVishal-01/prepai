# PrepAI

An AI-powered placement preparation platform combining **adaptive mock interviews**, **RAG-based study Q&A**, **in-browser code evaluation**, and a **personalized learning roadmap** powered by the Google Gemini API.

[![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)](https://react.dev)
[![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)](https://vite.dev)
[![Node.js](https://img.shields.io/badge/Node.js-Express-339933?logo=node.js&logoColor=white)](https://expressjs.com)
[![MongoDB](https://img.shields.io/badge/MongoDB-Mongoose-47A248?logo=mongodb&logoColor=white)](https://mongoosejs.com)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)

## Features

- **Adaptive Mock Interviews:** HR, Technical, DSA, and System Design tracks with configurable difficulty, dynamic Gemini follow-ups, and optional RAG context from your notes.
- **Evaluation & Speech Analytics:** Multi-dimensional scoring (overall, technical, communication, confidence), per-question feedback, WPM/filler-word tracking, and weak-topic detection.
- **Coding Workspace:** Multi-language editor with an AI judge for correctness, time/space complexity, and simulated output.
- **RAG Document Assistant:** Upload PDF, DOCX, TXT, or MD files (stored via Cloudinary), chunked and embedded with Gemini for grounded Q&A and practice question generation.
- **Personalized Learning Roadmap:** Auto-generated from interview weak topics with summaries, resources, and tracked prep tasks.
- **Auth & Security:** HTTP-only JWT cookies, bcrypt password hashing, and AES-256-CBC encryption for user-supplied Gemini API keys.

## Screenshots

| Dashboard | Mock Interview | RAG Assistant |
| --- | --- | --- |
| ![Dashboard](docs/screenshots/dashboard.png) | ![Mock Interview](docs/screenshots/mock_interview.png) | ![RAG Assistant](docs/screenshots/rag_assistant.png) |

| Coding Workspace | Evaluation Report | Learning Roadmap |
| --- | --- | --- |
| ![Coding Workspace](docs/screenshots/coding_workspace.png) | ![Evaluation Report](docs/screenshots/evaluation_report.png) | ![Learning Roadmap](docs/screenshots/learning_roadmap.png) |

## Tech Stack

- **Frontend:** React 19, Vite 8, Lucide React
- **Backend:** Node.js, Express, MongoDB (Mongoose), JWT, bcrypt, Multer
- **AI & Storage:** Google Gemini API (`@google/generative-ai`), `pdf-parse`, `mammoth`, Cloudinary

## Getting Started

### Prerequisites

- Node.js ≥ 18 and npm ≥ 9
- MongoDB (local or [MongoDB Atlas](https://www.mongodb.com/atlas))
- [Google Gemini API key](https://aistudio.google.com/app/apikey)
- [Cloudinary](https://cloudinary.com/) account *(optional — falls back to a mock URL if omitted)*

### Setup & Run

```bash
git clone https://github.com/kumarVishal-01/prepai.git
cd prepai
npm run install:all
cp .env.example .env   # Fill in your environment variables
npm run dev            # Starts backend (:5000) and frontend (:5173)
```

For production:

```bash
npm run build          # Builds frontend to frontend/dist
npm start              # Runs Express API (and serves dist/ when configured)
```

## Environment Variables

Configure variables in a root `.env` file (see [`.env.example`](.env.example)).

| Variable | Scope | Required | Description |
| --- | --- | --- | --- |
| `MONGODB_URI` | Backend | Yes | MongoDB connection string |
| `JWT_SECRET` | Backend | Yes | Secret for signing JWTs and encrypting API keys |
| `FRONTEND_URL` | Backend | Yes | Comma-separated CORS allowlist (default: `http://localhost:5173`) |
| `PORT` | Backend | No | Express server port (default: `5000`) |
| `GEMINI_API_KEY` | Backend | No | Fallback Gemini key (users can also add theirs in Settings) |
| `CLOUDINARY_CLOUD_NAME` / `API_KEY` / `API_SECRET` | Backend | No | Cloudinary credentials for uploaded study files |
| `VITE_API_BASE_URL` | Frontend | Prod | Backend API base URL when hosted separately (e.g. Render URL) |

## Scripts

- `npm run install:all` — Install root, `frontend`, and `backend` dependencies
- `npm run dev` — Run backend and frontend concurrently
- `npm run dev:backend` / `npm run dev:frontend` — Run either service individually
- `npm run build` — Build frontend for production
- `npm start` — Start the production backend server

## Deployment

- **Backend (Render):** Deploy `backend/server.js` with `npm run install:all` and `npm start`, connected to MongoDB Atlas with `FRONTEND_URL` set to your frontend origin.
- **Frontend (Vercel):** Deploy `frontend/` as a Vite app with `VITE_API_BASE_URL` pointing to your Render backend URL.

## License

MIT — see [`LICENSE`](LICENSE). Built by [Vishal Kumar](https://github.com/kumarVishal-01).
