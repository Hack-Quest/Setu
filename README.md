# 🚨 SETU — Smart Emergency Response System

> Smarter Decisions. Stronger Response.

SETU is an AI-powered emergency response platform that connects distress signals to verified responders in seconds. It transforms scattered disaster data into real-time, actionable coordination—ensuring the right help reaches the right place at the right time.

---

## 🌍 Problem

In disaster scenarios, response delays are often caused by:
- ❌ Fake or duplicate distress reports  
- ❌ Unverified volunteers  
- ❌ Manual coordination and communication gaps  

These inefficiencies waste critical time—time that can cost lives.

---

## 💡 Solution

SETU covers the path from a report to a volunteer:
- 📥 Takes reports from the website or a Google Form  
- 🧠 Scores them with AI (severity and trust)  
- 🧑‍💼 Holds doubtful ones for an admin to approve  
- 📍 Sends the nearest verified volunteer with the right skills  

---

## ⚙️ How It Works

1. Someone reports a need on the website or a Google Form  
2. The report is scored  
3. High-trust reports are matched at once; others wait for the admin  
4. Matching also runs when an NGO or volunteer is verified  
5. The volunteer sees the task and marks it done  

## 👥 Who Does What

| Role | Can do |
|---|---|
| Anyone | Report a need, see the map, sign up |
| Volunteer | See and finish their own tasks, once verified |
| NGO | Provide volunteers and supplies; follow its volunteers' tasks |
| Admin | Approve reports, verify NGOs and volunteers, run matching |

Admins are the emails listed in `ADMIN_EMAILS`. Volunteers added by a verified NGO
are verified automatically; people who sign up on their own wait for the admin.

---

## 🚀 Key Features

### 🔍 AI-Powered Validation
- Classifies emergencies  
- Assigns severity levels  
- Generates Trust Score to filter unreliable reports  

### 🧑‍🚒 Verified Volunteers Only
- Nobody is sent out until verified  
- Critical cases are matched first  

### 📍 Smart Matching Engine
- Uses geospatial proximity (Haversine distance)  
- Considers skills, availability, and trust score  
- Assigns best-fit volunteer instantly  

### 📊 Real-Time Dashboard
- Live updates of needs and responders  
- Assignment tracking  
- Separate pages for admins, NGOs and volunteers  

### 📦 Bulk Volunteer Onboarding
- Upload Excel files to onboard multiple volunteers instantly  

### 🔐 OTP Authentication
- Volunteers and NGOs log in via email OTP (no password required for OTP flow)  
- OTPs are stored in Supabase PostgreSQL, expire after **10 minutes**, and are **single-use** (deleted on first successful verification)  

---

## 🛠️ Technology Stack

### 💾 Database
- Supabase PostgreSQL (hosted relational database and connection pooling)

### ☁️ Integration & Geocoding
- Google Maps API (Geocoding)  
- Google Forms (Data Ingestion)  

### ⚙️ Backend
- Python 3.11+  
- FastAPI  
- Uvicorn  

### 🤖 AI & Processing
- Gemini AI (classification + trust scoring)  
- Custom validation logic  

### 🌐 Frontend
- React + Vite (in `frontend-react/`), served by the backend  

### 🧪 Testing
- Pytest  

---

## 📁 Project Structure

```
Setu/
├── backend/               # FastAPI application
│   ├── main.py            # App entry point, CORS, WebSocket, webhooks
│   ├── auth.py            # Bearer token authentication dependency
│   ├── email_utils.py     # Gmail SMTP OTP sender
│   ├── models.py          # Pydantic request/response models
│   └── routes/            # Feature routers (need, volunteer, match, ngo, …)
├── database/              # PostgreSQL database access layer
│   ├── postgres_client.py # Threaded Connection pool and cursor management
│   ├── schema.sql         # SQL schema definitions for tables
│   ├── init_schema.py     # Database schema deployment script
│   ├── reset_db.py        # Helper to truncate tables during tests
│   ├── otp_db.py          # OTP save / verify (with expiry enforcement)
│   ├── volunteers_db.py
│   ├── needs_db.py
│   └── ngos_db.py
├── ai_processing/         # Gemini-powered need classification
├── notifications/         # Gmail alert dispatcher
├── frontend-react/        # Web UI (React)
├── tests/                 # Pytest test suite
├── config/
│   ├── .env               # Your local secrets (gitignored — never commit)
│   └── .env.example       # Template — copy this to config/.env
├── setu_cli.py            # Command-line management tool
└── requirements.txt
```

---

## ⚙️ Setup & Installation

### Prerequisites

- Python 3.11+
- A Supabase account and project with a PostgreSQL database instance

---

### 1. Clone the Repository

```bash
git clone https://github.com/Hack-Quest/Setu.git
cd Setu
```

---

### 2. Create a Virtual Environment & Install Dependencies

```bash
python -m venv venv

# Windows
venv\Scripts\activate

# macOS / Linux
source venv/bin/activate

pip install -r requirements.txt
```

---

### 3. Configure Environment Variables

Copy the example file and fill in your credentials:

```bash
# Windows
copy config\.env.example config\.env

# macOS / Linux
cp config/.env.example config/.env
```

Then open `config/.env` and replace every placeholder value. See the comments inside the file for where to obtain each key. The required variables are:

| Variable | Description |
|---|---|
| `GEMINI_API_KEY` | Google Gemini API key for AI processing |
| `GROQ_API_KEY` | Groq API key (optional fallback LLM) |
| `GOOGLE_MAPS_KEY` | Google Maps Platform key (Geocoding API) |
| `SUPABASE_DB_URL` | PostgreSQL connection string for Supabase |
| `GMAIL_SENDER` | Gmail address used to send OTP emails |
| `GMAIL_APP_PASSWORD` | Gmail App Password (requires 2FA) |
| `WEATHER_API` | OpenWeatherMap API key (optional) |
| `SECRET_TOKEN` | Shared Bearer token for API auth |
| `SETU_BASE_URL` | Backend base URL (e.g. `http://127.0.0.1:8080/`) |

---

### 4. Deploy Database Schema

Initialize the Supabase database with the required tables by running:

```bash
python database/init_schema.py
```

This connects to your PostgreSQL server and creates all table structures defined in `database/schema.sql`.

---

### 5. Run the Backend

> ⚠️ **Important:** The `uvicorn` command must be run from the **repository root** (`Setu/`), not from inside the `backend/` folder. The code uses package-relative imports (`from backend.routes…`).

```bash
# From the repo root:
uvicorn backend.main:app --host 0.0.0.0 --port 8080 --reload
```

The API will be available at `http://127.0.0.1:8080`. Visit the interactive docs at:
- **Swagger UI:** http://127.0.0.1:8080/docs  
- **ReDoc:** http://127.0.0.1:8080/redoc  

---

### 6. Build the Frontend

```bash
npm ci --prefix frontend-react
env VITE_API_BASE_URL=/ npm --prefix frontend-react run build
```

The backend then serves it. See [LOCAL_SETUP.md](LOCAL_SETUP.md).

---

### 7. Run Tests

```bash
pytest -q
```

The tests use a fake database and never touch your real one.

---

## 🔐 OTP Authentication — Behavior Notes

The OTP flow works as follows:

1. **`POST /auth/send-otp`** — generates a 6-digit OTP, saves it to database (`otps` table), and emails it via Gmail SMTP.
2. **`POST /auth/verify-otp`** — checks the OTP against the stored record:
   - Returns `401` if the OTP does not match.
   - Returns `401` if the OTP has **expired** (default TTL: **10 minutes**).
   - Deletes the OTP from database on success (**single-use enforcement**).
3. On success, the endpoint returns the user's role (`admin`, `ngo` or `volunteer`) and a signed login token.
