"""Run python -m database.seed_demo [--reset] after applying database/schema.sql.

Set DEMO_DATABASE_URL explicitly in the shell. No application .env is loaded.
Reset requires DEMO_MODE=true and restores only the fixtures defined here.
"""
import argparse
import os
from contextlib import closing

import psycopg2


NGOS = [
    ("demo-river", "Riverbend Rescue", "demo-river@example.invalid", True),
    ("demo-grove", "Grove Community Kitchen", "demo-grove@example.invalid", False),
]
VOLUNTEERS = [
    ("demo-v1", "Asha Rao", ["medical", "first aid"], "demo-river", True),
    ("demo-v2", "Dev Sen", ["rescue"], "demo-river", True),
    ("demo-v3", "Leela Das", ["supplies", "food"], "demo-grove", False),
    ("demo-v4", "Kavi Roy", ["logistics"], None, False),
]
# What a reporter can pick on the form
DISASTER = "Disaster / Natural Calamity (like flood , earthquake , collapse)"
MEDICAL = "Emergency Medical / Blood Requirement"
FOOD = "Urgent Food Rescue (Banquet/Event Leftovers)"

REPORTS = [
    # id, phone, description, category, severity, state, trust, duplicate, picked
    ("demo-n1", "0000000101", "Demo collapse at the old mill", "rescue", "critical",
     "secondary_review", 52, False, DISASTER),
    ("demo-n2", "0000000101", "Demo repeat report from the old mill", "rescue", "critical",
     "secondary_review", 52, True, DISASTER),
    ("demo-n3", "0000000102", "Demo first aid at the community hall", "medical", "high",
     "open", 89, False, MEDICAL),
    ("demo-n4", "0000000103", "Demo food parcels needed at the shelter", "supplies", "medium",
     "open", 82, False, FOOD),
    ("demo-n5", "0000000104", "Demo transport to the relief camp", "logistics", "low",
     "secondary_review", 60, False, "Other"),
]


def _check_reset():
    if os.getenv("DEMO_MODE") != "true":
        raise SystemExit("Refusing reset without DEMO_MODE=true")


def _reset(cur):
    _check_reset()
    # Prevent an assignment being created between the check and deletion.
    cur.execute("LOCK TABLE needs_reports, volunteers, assignments, ngos IN SHARE ROW EXCLUSIVE MODE")
    needs = [row[0] for row in REPORTS]
    volunteers = [row[0] for row in VOLUNTEERS]
    ngos = [row[0] for row in NGOS]
    cur.execute(
        """SELECT 1 FROM assignments
           WHERE (need_id = ANY(%s) OR volunteer_id = ANY(%s))
             AND NOT COALESCE(need_id = ANY(%s) AND volunteer_id = ANY(%s), FALSE)
           UNION ALL SELECT 1 FROM volunteers
           WHERE ngo_id = ANY(%s) AND NOT (id = ANY(%s)) LIMIT 1""",
        (needs, volunteers, needs, volunteers, ngos, volunteers),
    )
    if cur.fetchone():
        raise SystemExit("Reset blocked by a link to non-demo data")
    cur.execute("DELETE FROM assignments WHERE need_id = ANY(%s) AND volunteer_id = ANY(%s)",
                (needs, volunteers))
    cur.execute("DELETE FROM needs_reports WHERE id = ANY(%s) AND source = 'demo'", (needs,))
    cur.execute("DELETE FROM volunteers WHERE id = ANY(%s) AND source = 'demo'", (volunteers,))
    for ngo_id, _, email, _ in NGOS:
        cur.execute("DELETE FROM ngos WHERE id = %s AND email = %s", (ngo_id, email))


def seed(cur, *, reset=False):
    if reset:
        _reset(cur)
    else:
        cur.execute(
            """SELECT 1 FROM needs_reports WHERE id = ANY(%s) AND source IS DISTINCT FROM 'demo'
               UNION ALL SELECT 1 FROM volunteers WHERE id = ANY(%s) AND source IS DISTINCT FROM 'demo'
               UNION ALL SELECT 1 FROM ngos WHERE id = ANY(%s) AND email IS DISTINCT FROM id || '@example.invalid'
               LIMIT 1""",
            ([r[0] for r in REPORTS], [v[0] for v in VOLUNTEERS], [n[0] for n in NGOS]),
        )
        if cur.fetchone():
            raise SystemExit("Demo ID already in use by non-demo data")
    # A collision during reset must abort the transaction, never replace a real record.
    conflict = "" if reset else " ON CONFLICT (id) DO NOTHING"
    for ngo_id, name, email, verified in NGOS:
        cur.execute(
            """INSERT INTO ngos (id, ngo_name, email, verified, location, registered_at,
                                  verified_at, lat, lng)
               VALUES (%s, %s, %s, %s, 'Demo District', NOW(),
                       CASE WHEN %s THEN NOW() END, 28.61, 77.21)""" + conflict,
            (ngo_id, name, email, verified, verified),
        )
    for i, (uid, name, skills, ngo_id, verified) in enumerate(VOLUNTEERS):
        cur.execute(
            """INSERT INTO volunteers (id, name, email, skills, ngo_id, ngo_verified,
                                        location, source, registered_at, lat, lng)
               VALUES (%s, %s, %s, %s, %s, %s, 'Demo District', 'demo', NOW(), %s, 77.21)""" + conflict,
            (uid, name, f"{uid}@example.invalid", skills, ngo_id, verified, 28.61 + i * .002),
        )
    for i, (nid, phone, description, category, severity, status, score, duplicate, picked) in enumerate(REPORTS):
        action = "auto_dispatch" if score > 75 else "secondary_review"
        reason = "Possible duplicate from the same reporter" if duplicate else "Demo scenario"
        cur.execute(
            """INSERT INTO needs_reports
               (id, reporter_name, reporter_phone, description, category, severity, status,
                trust_score, possible_duplicate, reasons, dispatch_action, priority,
                location_text, lat, lng, source, timestamp, ai_consistency, reported_category)
               VALUES (%s, 'Demo resident', %s, %s, %s, %s, %s, %s, %s, %s, %s, %s,
                       'Demo District', %s, 77.21, 'demo', NOW() - %s * INTERVAL '1 minute', 9, %s)""" + conflict,
            (nid, phone, description, category, severity, status, score, duplicate, [reason],
             action, "HIGH" if severity == "critical" else "LOW" if severity == "low" else "MEDIUM",
             28.61 + i * .001, len(REPORTS) - i, picked),
        )


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--reset", action="store_true", help="Restore demo rows and remove their assignments")
    args = parser.parse_args()
    if args.reset:
        _check_reset()
    url = os.getenv("DEMO_DATABASE_URL")
    if not url:
        parser.error("Set DEMO_DATABASE_URL to a dedicated test database")
    with closing(psycopg2.connect(url, connect_timeout=5)) as conn:
        with conn, conn.cursor() as cur:
            seed(cur, reset=args.reset)
    print("Demo ready. Two NGOs, four volunteers and five reports.")


if __name__ == "__main__":
    main()
