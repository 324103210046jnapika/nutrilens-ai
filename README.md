# NutriLens AI

NutriLens AI is a full-stack nutrition tracking, meal analysis, and meal planning web application. It combines a React frontend, a Node.js/Express REST API, MongoDB persistence, Google Gemini Vision food recognition, and a local YOLOv8 fallback detector.

> **Project Status**: Working prototype / staging-ready build prepared ahead of upcoming improvements. No paid external APIs or paid billing are enabled by default; email and SMS OTP delivery run in mock mode unless configured with live provider credentials.

---

## Architecture Overview

- **`frontend/`**: React 19 single-page application (`react-router-dom`, `axios`, Web Push service worker).
- **`backend/`**: Express 5 REST API (`mongoose`, `bcryptjs`, `jsonwebtoken`, `helmet`, `express-rate-limit`, `multer`, `@google/genai`, `web-push`).
- **`backend/python_cv/`**: Local YOLOv8 food detection engine (`predict_foods.py`) using `backend/python_cv/models/best.pt` (5.97 MiB, 16 trained classes) as an offline/quota fallback when Gemini Vision is unavailable.
- **`scripts/`**: PowerShell and batch scripts for MongoDB backup and restore (`mongodump` / `mongorestore`).

### Key Capabilities & Current Scope

1. **Authentication & Password Recovery**:
   - JWT-based authentication with `bcryptjs` password hashing.
   - Dual Email + Mobile OTP password reset with SHA-256 OTP hashing, cooldown rate limiting, and attempt limits.
   - Email (`nodemailer`) and SMS (`MSG91`) default to mock mode (`MOCK_EMAIL=true`, `MOCK_SMS=true`) in local development unless live SMTP/MSG91 credentials are configured.
2. **Meal Capture & AI Food Recognition**:
   - Uploads JPEG, PNG, or WebP meal photos (up to 5 MB) with image preprocessing/optimization (`imagePreprocessor.js`) before analysis.
   - **Primary Vision**: Google Gemini multimodal recognition (defaults to `gemini-3.5-flash-lite`, configurable via `GEMINI_PRIMARY_MODEL` / `GEMINI_FALLBACK_MODEL`) with retry backoff and quota circuit breaking.
   - **Fallback Vision**: Local YOLOv8 (`backend/python_cv/models/best.pt`) covering 16 food classes (`oatmeal`, `berries`, `almond_butter`, `chicken`, `rice`, `broccoli`, `dal`, `egg`, `salmon`, `avocado`, `bread`, `quinoa`, `asparagus`, `salad`, `tofu`, `sweet_potato`) with bounding-box sanity and full-frame false-positive rejection.
   - **Manual Review & Confirmation**: Users can adjust portions, edit detected items, confirm not-detected planned foods, and prevent duplicate confirmations.
3. **Meal Planning & Plan-Aware Comparison**:
   - Generates 7-day and 14-day personalized meal plans with allergen filtering and calorie targets.
   - Compares visually detected foods against the user's active meal plan slot (`matched`, `not_detected`, `extra_detected`, `user_confirmed`) without marking unconfirmed planned items as eaten automatically.
4. **Dashboard, Analytics, Coach & Smart Reminders**:
   - Daily calorie/macro tracking, meal completion checklist (`MealCompletion`), 7/14/30-day nutrition insights, and an AI Nutrition Coach chat endpoint (with mock fallback when Gemini is unavailable).
   - Scheduled meal alarms and Web Push notification support (`web-push` VAPID keys).

---

## Prerequisites

- **Node.js** (v18+ recommended) and **npm**
- **MongoDB** (local instance on port `27017` or MongoDB URI)
- **Python 3.10+** (required for the local YOLOv8 fallback detector)

---

## Local Setup Instructions

### 1. Backend Setup

```bash
cd backend
npm install
```

Create `backend/.env` from `backend/.env.example`:

```bash
cp .env.example .env
```

Configure the required variables in `backend/.env`:
- `PORT=5000`
- `NODE_ENV=development`
- `MONGO_URI=mongodb://127.0.0.1:27017/nutrition_app`
- `JWT_SECRET=<your-secure-random-secret>`
- `CLIENT_URL=http://localhost:3000`
- `GEMINI_API_KEY=<your-gemini-api-key>` (optional if testing with `RECOGNITION_PROVIDER=mock` or `trained_cv`)
- `MOCK_EMAIL=true` and `MOCK_SMS=true` for local testing without external SMTP/MSG91 accounts.
- Optional Web Push keys via `npx web-push generate-vapid-keys` (`VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`).

### 2. Python Computer Vision Setup (Local YOLO Fallback)

```bash
cd backend/python_cv
pip install -r requirements.txt
```

The production fallback weights are already included at `backend/python_cv/models/best.pt`.

### 3. Frontend Setup

```bash
cd frontend
npm install
```

Create `frontend/.env` from `frontend/.env.example` if overriding the API URL (defaults to `http://localhost:5000/api` in local development):

```bash
cp .env.example .env
```

---

## Running the Application

Start MongoDB, then run the backend and frontend in separate terminals:

```bash
# Terminal 1: Backend API (port 5000)
cd backend
npm start

# Terminal 2: Frontend React dev server (port 3000)
cd frontend
npm start
```

To build the frontend for production:

```bash
cd frontend
npm run build
```

---

## Verification & Test Scripts

Available test scripts in `backend/package.json` (run from `backend/`):

- `npm run test:stage1` — Stage 1 Gemini vision preprocessing, retry, and fallback tests
- `npm run test:stage2` — Stage 2 local YOLOv8 fallback safety and box-validation tests
- `npm run test:stage3` — Stage 3 plan-aware meal comparison tests (requires MongoDB)
- `npm run test:fallback` — Fallback reliability and quota circuit-breaker tests (requires MongoDB)
- `npm run test:alarms` — Stale meal reminder invalidation tests (requires running backend + MongoDB)
- `npm test` — Core plate-scanning, end-to-end feature, and vision reliability suites (requires running backend + MongoDB)

---

## Security & Excluded Files

`.gitignore` excludes `.env`, `.env.*` (except `*.example`), `node_modules/`, `build/`, `backend/uploads/`, `backups/`, `tools/`, `runs/`, `backend/scratch/`, temporary `*.bak*` files, and large CV training datasets/checkpoints while keeping `backend/python_cv/models/best.pt`. Never commit real API keys, database credentials, or user upload files.
