"""Initialize a fresh, separate Supabase project with the SETU demo fixtures.

Run python -m database.setup_demo with DEMO_DATABASE_URL and DEMO_PROJECT_REF
in the environment or ignored config/.env. Keep SUPABASE_DB_URL pointing at
the existing project for comparison. Use the direct or session pooler URL.
"""
from contextlib import closing
import os
from pathlib import Path
import re

from dotenv import dotenv_values
import psycopg2
from psycopg2.extensions import parse_dsn

from database import seed_demo

ROOT = Path(__file__).resolve().parents[1]


def project_ref(url):
    try:
        params = parse_dsn(url or "")
    except psycopg2.Error:
        raise SystemExit("Invalid database connection string") from None
    host = params.get("host", "")
    direct = re.fullmatch(r"db\.([a-z0-9]+)\.supabase\.co", host)
    pooled = re.fullmatch(r"postgres\.([a-z0-9]+)", params.get("user", ""))
    if params.get("hostaddr") or params.get("service"):
        raise SystemExit("Unsupported connection override")
    if direct:
        return direct[1]
    if pooled and host.endswith(".pooler.supabase.com"):
        return pooled[1]
    raise SystemExit("Expected a Supabase database URL with a project reference")


def setup(config):
    url = config.get("DEMO_DATABASE_URL")
    ref = project_ref(url)
    if ref != config.get("DEMO_PROJECT_REF") or ref == project_ref(config.get("SUPABASE_DB_URL")):
        raise SystemExit("Demo must match DEMO_PROJECT_REF and differ from the existing project")
    with closing(psycopg2.connect(url, sslmode="require", connect_timeout=10)) as conn:
        with conn, conn.cursor() as cur:
            cur.execute("SELECT 1 FROM pg_tables WHERE schemaname = 'public' LIMIT 1")
            if cur.fetchone():
                raise SystemExit("Expected a fresh project. Use database.seed_demo for existing demo data.")
            cur.execute("SET LOCAL search_path TO public")
            cur.execute((ROOT / "database/schema.sql").read_text(encoding="utf-8"))
            # The backend uses Postgres directly. No public Data API access is needed.
            for table in ("otps", "ngos", "volunteers_auth", "volunteers", "needs_reports",
                          "assignments", "telegram_links"):
                cur.execute(f"ALTER TABLE {table} ENABLE ROW LEVEL SECURITY")
            seed_demo.seed(cur)
            cur.execute("""SELECT (SELECT count(*) FROM ngos),
                                  (SELECT count(*) FROM volunteers WHERE source = 'demo'),
                                  (SELECT count(*) FROM needs_reports WHERE source = 'demo')""")
            counts = cur.fetchone()
            if counts != (len(seed_demo.NGOS), len(seed_demo.VOLUNTEERS), len(seed_demo.REPORTS)):
                raise RuntimeError("Fixture counts did not match. Rolling back.")
    return counts


if __name__ == "__main__":
    try:
        print("Verified NGO, volunteer and report counts", setup({
            **dotenv_values(ROOT / "config/.env"), **os.environ,
        }))
    except psycopg2.Error as exc:
        raise SystemExit(f"Demo setup failed ({type(exc).__name__}). Check connection and schema.") from None
