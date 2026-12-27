# Run SETU on your own computer

You need Git, Python 3.11 or newer, and Node 20.19+ or 22.12+.
Commands are for macOS and Linux; Windows differences are at the end.
Run everything from the project folder.

## 1. Install (once)

```bash
python3 -m venv venv
venv/bin/python -m pip install -r requirements.txt
npm ci --prefix frontend-react
```

## 2. Settings (once)

Create `config/.env`. Never commit it or paste it into a public chat.

```
SECRET_TOKEN=any-long-random-text
JWT_SECRET=another-long-random-text
SUPABASE_DB_URL=see step 3
DEV_AUTH_BYPASS=true
```

Make each random value with `python3 -c "import secrets; print(secrets.token_urlsafe(32))"`.
Everything else is optional and listed in `config/.env.example`. Without AI keys,
reports are saved and held for review.

## 3. Database (pick one)

Tables made before the form-based schema must be replaced once. This **deletes
all data** in the database named by `SUPABASE_DB_URL`:

    python -m database.rebuild --delete-all-data

**A. The team's demo database.** Ask a teammate for its connection string and put
it in `SUPABASE_DB_URL`. It already has sample data.

**B. Your own, with Docker.**

```bash
docker run -d --name setu-db -p 127.0.0.1:55432:5432 -e POSTGRES_PASSWORD=localonly postgres:17-alpine
```

Wait a few seconds, then add the tables and sample data:

```bash
docker exec -i setu-db psql -h 127.0.0.1 -U postgres -v ON_ERROR_STOP=1 < database/schema.sql
env DEMO_DATABASE_URL=postgresql://postgres:localonly@127.0.0.1:55432/postgres venv/bin/python -m database.seed_demo
```

Set `SUPABASE_DB_URL=postgresql://postgres:localonly@127.0.0.1:55432/postgres`.
After a restart, run `docker start setu-db`.

## 4. Run (after every `git pull`)

```bash
env VITE_API_BASE_URL=/ npm --prefix frontend-react run build
venv/bin/python -m uvicorn backend.main:app --port 8080
```

If the pull changed dependencies, repeat step 1 first.

- App: http://localhost:8080
- Database check: http://localhost:8080/health should say `connected`
- API list: http://localhost:8080/docs

## Sign in

On the sign-in page, **Developer Quick Login** enters as a sample volunteer or NGO.
It appears only with `DEV_AUTH_BYPASS=true`, and it lets anyone who can reach the
app sign in as **any** volunteer or NGO in the database. Use it with sample data only.

To sign in as the admin, set `ADMIN_EMAILS=your-email` and fill in `GMAIL_SENDER`,
`GMAIL_APP_PASSWORD` and `OTP_EMAIL_PROVIDER=smtp`, then use the email code.

## From a phone on the same Wi-Fi

Start the server with `--host 0.0.0.0` added, then open `http://<your-computer-IP>:8080`.
Only do this on a network you trust. "Use my location" does not work this way,
because browsers require HTTPS for it.

## Editing the React app

Keep the server from step 4 running, and in a second terminal:

```bash
env VITE_API_BASE_URL=http://localhost:8080 npm --prefix frontend-react run dev
```

Open the address it prints. Changes show up as you save.

## Tests

```bash
venv/bin/python -m pytest
```

They use a fake database and no network.

## Windows (PowerShell)

Not yet tried on Windows.

- Use `py -m venv venv`, and `venv\Scripts\python` instead of `venv/bin/python`.
- Set variables first, then run the command:
  `$env:VITE_API_BASE_URL="/"; npm --prefix frontend-react run build`
- For the Docker database, load the tables with:
  `Get-Content database/schema.sql | docker exec -i setu-db psql -h 127.0.0.1 -U postgres -v ON_ERROR_STOP=1`
