# CourseCraft

UIUC four-year academic planning web application for CS 409.

Students can sign in with Firebase email/password authentication, browse real courses from the UIUC Course Explorer API, build an eight-semester academic plan, and persist that plan in MongoDB.

All application code lives in `my-app/`. The Git repository root is `cs409_coursecraft/`.

## Stack

- React 19 + Vite
- JavaScript / JSX
- Node.js + Express
- MongoDB + Mongoose
- Firebase Authentication (client SDK + Admin SDK for token verification)

Firebase is used **only for authentication**. Application data (users and academic plans) is stored in MongoDB.

## Features

- Email/password registration, login, logout, and password reset
- Persistent Firebase sessions via `onAuthStateChanged`
- Authenticated REST API for the current academic plan
- Per-user MongoDB plan isolation (scoped by verified Firebase UID)
- UIUC Course Explorer browsing, search, and department filters
- Eight-semester planner with add / move / remove
- Production Course Explorer proxy on the Express server

## Setup

```bash
cd my-app
npm install
```

### 1. Frontend environment

```bash
cp .env.local.example .env.local
```

Fill in the Firebase web app values from the Firebase Console:

- `VITE_FIREBASE_API_KEY`
- `VITE_FIREBASE_AUTH_DOMAIN`
- `VITE_FIREBASE_PROJECT_ID`
- `VITE_FIREBASE_STORAGE_BUCKET`
- `VITE_FIREBASE_MESSAGING_SENDER_ID`
- `VITE_FIREBASE_APP_ID`

Optional:

- `VITE_API_BASE_URL` — leave empty for local Vite proxy development; set when the API is hosted on a different origin

### 2. Backend environment

```bash
cp .env.example .env
```

Fill in:

- `PORT` (default `3000`)
- `MONGODB_URI`
- `FRONTEND_ORIGIN` (comma-separated allowed origins, e.g. `http://localhost:5173`)
- `SERVE_FRONTEND` (`true` to serve `dist/` from Express in production)
- `FIREBASE_PROJECT_ID`
- `FIREBASE_CLIENT_EMAIL`
- `FIREBASE_PRIVATE_KEY` (keep escaped `\n` characters)

### 3. Firebase Console

1. Create a Firebase project (or use an existing one).
2. Enable **Authentication → Sign-in method → Email/Password**.
3. Register a **Web** app and copy the config into `.env.local`.
4. Create a service account under **Project settings → Service accounts**, generate a private key, and put the values into `.env`.
5. Do **not** enable Firestore or Realtime Database for this project’s app data.

### 4. MongoDB

Provide a MongoDB Atlas connection string or a local MongoDB URI in `MONGODB_URI`.

## Run locally

Use two terminals from `my-app/`:

```bash
# Terminal 1 — API + MongoDB + Firebase Admin
npm run server

# Terminal 2 — Vite frontend (proxies /api to Express, Course Explorer separately)
npm run dev
```

Open the Vite URL (usually `http://localhost:5173`).

Useful scripts:

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite frontend |
| `npm run server` | Express API |
| `npm run dev:server` | Express API with `--watch` |
| `npm run build` | Production frontend build |
| `npm run preview` | Preview the production build |
| `npm run lint` | Oxlint |
| `npm test` | Vitest unit/integration tests |
| `npm start` | Same as `npm run server` |

## API

Protected routes require:

```http
Authorization: Bearer <Firebase ID token>
```

| Method | Path | Description |
| --- | --- | --- |
| `GET` | `/api/health` | Health check |
| `GET` | `/api/plans/current` | Load or create the signed-in user’s plan |
| `PUT` | `/api/plans/current` | Replace the signed-in user’s plan |
| `GET` | `/api/course-explorer/*` | Server-side proxy to UIUC Course Explorer |

Ownership is always derived from the verified Firebase UID. Client-supplied user IDs are ignored.

## Local proxy behavior

Vite proxies:

1. `/api/course-explorer` → `https://courses.illinois.edu/cisapp/explorer`
2. `/api` → `http://localhost:3000`

In production, set `SERVE_FRONTEND=true` after `npm run build`, or host the frontend separately and set `VITE_API_BASE_URL` + `FRONTEND_ORIGIN`.

## Project structure

```
my-app/
├── server.js                 # Express entrypoint
├── server/
│   ├── createApp.js
│   ├── firebaseAdmin.js
│   ├── planHelpers.js
│   ├── middleware/auth.js
│   ├── models/User.js
│   ├── models/Plan.js
│   └── routes/
├── src/
│   ├── firebase.js           # Firebase client init
│   ├── auth.js               # Auth helpers
│   ├── apiClient.js          # Authenticated API helper
│   ├── Login.jsx
│   ├── App.jsx
│   ├── Planner.jsx
│   ├── planStorage.js
│   └── api.js                # Course Explorer client
├── tests/
├── .env.example
└── .env.local.example
```

## Deployment notes

1. Build the frontend: `npm run build`
2. Set production env vars for Express and Firebase Admin
3. Set `FRONTEND_ORIGIN` to your deployed frontend origin(s)
4. Either:
   - Serve the SPA from Express with `SERVE_FRONTEND=true`, or
   - Deploy `dist/` separately and set `VITE_API_BASE_URL` at build time
5. Ensure `/api/course-explorer` is reachable in production (Express provides this proxy)

## Security notes

- Never commit `.env`, `.env.local`, or Firebase service-account JSON files
- Never prefix backend secrets with `VITE_`
- Passwords are managed by Firebase only; MongoDB stores no password hashes
