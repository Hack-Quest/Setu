# SETU — Smart Emergency Response System

SETU takes a report of a local emergency, scores how believable it is, and sends the nearest
verified volunteer with the right skills. A coordinator stays in charge of anything doubtful.

> **Demo project.** SETU is not an emergency service. In India, call **112**.

![Home page](docs/screenshots/home.png)

*All screenshots use made-up people and reports.*

## Contents

- [How it works](#how-it-works)
- [Who can do what](#who-can-do-what)
- [Tour](#tour)
- [Run it locally](#run-it-locally)
- [Settings](#settings)
- [Google Forms](#google-forms)
- [Deploy](#deploy)
- [Project layout](#project-layout)
- [Tests](#tests)
- [Current limits](#current-limits)

## How it works

1. Someone reports a need on the website or in a Google Form.
2. The address is turned into map coordinates (India only).
3. The report gets a trust score out of 100, using format checks, Groq's reading of the text,
   the details given and nearby reports about the same thing.

   | Score | What happens |
   |---|---|
   | Above 75 | A volunteer is assigned automatically |
   | 31 to 75 | Held until an admin approves or rejects it |
   | 30 or below | Rejected |

4. One volunteer is assigned: verified, available, free, with a matching skill and within 50 km.
5. The volunteer acknowledges, sets off and closes the task with a note.
6. The reporter can follow progress with the reference they were given.

## Who can do what

| Role | Can do |
|---|---|
| Anyone | Report a need, check a report, see the map, sign up |
| Volunteer | See, accept, return and finish their own task once verified |
| NGO | Add volunteers and supplies; follow its volunteers' tasks |
| Admin | Approve and reject reports, verify NGOs and volunteers, run matching |

Volunteers who sign up on their own wait for an admin. Volunteers added by a verified NGO are
verified automatically. Volunteers and NGOs sign in with a password or an emailed code. Admins
are the addresses in `ADMIN_EMAILS` and sign in with a code.

## Tour

### Report a need

No account is needed. The location can be typed or filled in from the device.

![Report form](docs/screenshots/report-form.png)

### Check a report

![Report status](docs/screenshots/status.png)

### Reports map

Only approximate areas are public. Volunteer locations are never shown.

![Reports map](docs/screenshots/map.png)

### Sign up and sign in

| Volunteer | NGO |
|---|---|
| ![Volunteer sign-up](docs/screenshots/signup-volunteer.png) | ![NGO sign-up](docs/screenshots/signup-ngo.png) |

![Sign in](docs/screenshots/login.png)

### Coordinator

The report queue puts the most urgent first and explains every trust score.

![Reports waiting for review](docs/screenshots/coordinator.png)

![Assigned reports](docs/screenshots/coordinator-assigned.png)

### Verification

The admin sees the full details before verifying anyone.

![Verification desk](docs/screenshots/verification.png)

### Volunteer

![Volunteer tasks](docs/screenshots/volunteer-tasks.png)

![Volunteer profile](docs/screenshots/volunteer-profile.png)

### NGO

![NGO dashboard](docs/screenshots/ngo-dashboard.png)

### Privacy

![Privacy page](docs/screenshots/privacy.png)

## Run it locally

You need Python 3.11 or newer, Node.js 22 and a PostgreSQL database (Supabase works).

```bash
git clone https://github.com/Hack-Quest/Setu.git
cd Setu
python -m venv venv
venv/bin/pip install -r requirements.txt
cp config/.env.example config/.env
```

Fill in `config/.env` (see [Settings](#settings)), then create the tables. This is safe to run
again after an update.

```bash
venv/bin/python -m database.init_schema
```

Build the website and start the server:

```bash
npm --prefix frontend-react ci
```

```bash
env VITE_API_BASE_URL=/ npm --prefix frontend-react run build
```

```bash
venv/bin/python -m uvicorn backend.main:app --port 8080
```

Open <http://localhost:8080>. On Windows, or to use a local Docker database, see
[LOCAL_SETUP.md](LOCAL_SETUP.md).

A running server also retries failed alerts and switches on delayed availability, so point
development copies at their own database.

## Settings

All settings go in `config/.env`. Never commit that file.

| Variable | Needed for |
|---|---|
| `SUPABASE_DB_URL` | The database connection (required) |
| `JWT_SECRET`, `SECRET_TOKEN` | Signing sessions and protecting admin tools (required) |
| `ADMIN_EMAILS` | Who is an admin, comma separated |
| `GROQ_API_KEY` | AI scoring. Without it reports are held for review |
| `GROQ_MODEL` | Optional model override |
| `OTP_EMAIL_PROVIDER` | `smtp` for Gmail, `brevo` for Brevo |
| `GMAIL_SENDER`, `GMAIL_APP_PASSWORD` | Sending sign-in codes through Gmail |
| `BREVO_API_KEY`, `BREVO_SENDER_EMAIL` | Email through Brevo |
| `FORMS_WEBHOOK_SECRET` | Accepting Google Form responses |
| `GOOGLE_MAPS_KEY` | Optional. OpenStreetMap is used without it |
| `TELEGRAM_BOT_TOKEN`, `TELEGRAM_BOT_USERNAME`, `TELEGRAM_WEBHOOK_SECRET` | Optional Telegram alerts |

Leave `DEV_AUTH_BYPASS` off: it lets anyone sign in without a code.

## Google Forms

Reports, volunteers and NGOs can also arrive through Google Forms. The Apps Scripts and setup
steps are in [automation/README.md](automation/README.md). Forms need a public server address,
so they work only after deployment.

## Deploy

The [Dockerfile](Dockerfile) builds the website and serves it with the API on one address.
`/health` reports whether the database is reachable.

- Set the [settings](#settings) on the host. `config/.env` is not copied into the image.
- On Render, sign-in codes are sent through Brevo, so set both Brevo variables. Free Render
  services also block Gmail's sending ports.
- Free services sleep when idle, which pauses alert retries and delayed availability.

Operating rules for coordinators are in [DISPATCH_OPERATIONS.md](DISPATCH_OPERATIONS.md).

## Project layout

```
backend/          FastAPI app and routes
database/         PostgreSQL access and schema.sql
ai_processing/    Groq classification and trust scoring
notifications/    Email and Telegram alerts
frontend-react/   React and Vite website
automation/       Google Forms scripts
tests/            Pytest suite
config/           .env.example and your local .env
```

Built with FastAPI, PostgreSQL, Groq, React, Tailwind CSS and Leaflet.

## Tests

```bash
venv/bin/python -m pytest -q
```

Tests that call real services are skipped unless `SETU_LIVE_TESTS=1`.

```bash
npm --prefix frontend-react run lint
```

## Current limits

- Phone numbers are checked for format only, not ownership.
- Each report gets one volunteer.
- Reports still waiting for review appear on the public map.
- The NGO page shows tasks but cannot close them.
- Real email and Telegram delivery still need testing on a deployed server.
