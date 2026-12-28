"""Delete every SETU table in SUPABASE_DB_URL and create it again, empty.

    python -m database.rebuild --delete-all-data
"""
import argparse
from pathlib import Path

from dotenv import load_dotenv

from database.postgres_client import get_db_cursor

ROOT = Path(__file__).resolve().parents[1]
# volunteers_auth is no longer used, but old databases still have it
TABLES = ("ngo_supplies", "telegram_links", "assignments", "needs_reports", "volunteers",
          "volunteers_auth", "ngos", "otps")


def rebuild(cur):
    cur.execute(f"DROP TABLE IF EXISTS {', '.join(TABLES)} CASCADE")
    cur.execute((ROOT / "database/schema.sql").read_text(encoding="utf-8"))


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--delete-all-data", action="store_true", required=True)
    parser.parse_args()
    load_dotenv(ROOT / "config/.env")
    # One transaction: if creating fails, nothing is deleted
    with get_db_cursor(commit=True, dict_cursor=False) as cur:
        rebuild(cur)
    print("Done. All SETU tables are new and empty.")


if __name__ == "__main__":
    main()
