# SETU dispatch operations

## Deployment

Back up the intended PostgreSQL project and confirm the environment points to it. Before starting the new backend, run the additive migration from the repository root with the project virtual environment active.

```powershell
python -m database.init_schema
$env:VITE_API_BASE_URL="/"
npm --prefix frontend-react run build
python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
```

Keep normal authentication enabled. Confirm the health endpoint and check the coordinator queue. Previous assignments have no delivery records and will not be resent. Previous deferred signups without a scheduled timestamp can turn availability on manually.

## Operating rules

- One initial volunteer per report. A volunteer can hold one active task. A verified NGO can verify the volunteers it registers through its own account. Admins verify independent applicants.
- A new deferred signup becomes available after three hours. Manual changes cancel the schedule. Going off duty preserves an existing task. Returning that task requires a reason, takes the volunteer off duty and requests matching if the report is reopened.
- The last active task closes a report when completed. Returned tasks remain in coordinator history. Resolution notes are visible to authorized coordinators and the volunteer's NGO. Keep sensitive information out of notes.
- Critical and very high waiting reports appear overdue after five minutes. Other waiting reports appear overdue after 30 minutes. The coordinator dashboard refreshes every 30 seconds. Unacknowledged assignments require follow-up after ten minutes or on failed delivery or missing channels. A coordinator should check contact before returning a task for reassignment. No unattended timeout silently cancels help or closes a report.
- Corroboration requires matching topics, independent reporters, a two-hour window and a radius of 1.5 km. A close overlap with an assigned rescue of the same topic within 0.0007 degrees on each axis in the past two hours holds automatic dispatch for review. Coordinators may explicitly approve a separate response or link an open or held report to an open or assigned primary. Linked references follow the primary. Check IDs carefully because linking is one-way. Medical patients are never automatically grouped.
- The FastAPI lifespan worker polls approximately every 30 seconds. Channel failures retry after 1, 2 and 4 minutes. A two-minute lease recovers abandoned jobs. Provider acceptance does not prove delivery. A restart during sending may repeat an alert. No channel means manual contact is needed. Alerts do not include free-text reports or reporter contact information.
- The follow-up indicators are in the coordinator dashboard. Staff the dashboard while accepting requests. The worker needs a running backend and an available database.

## Verification

Run the isolated suite with SETU_LIVE_TESTS set to 0. Run npm --prefix frontend-react run lint and build. Confirm provider delivery and multi-worker behavior separately in staging before release.
