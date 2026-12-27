# Database

The tables and columns are in [schema.sql](schema.sql). They follow the three
Google Forms: `needs_reports` (emergency report), `volunteers` (volunteer
registration and website sign-up) and `ngos` (NGO onboarding).

`otps`, `assignments` and `telegram_links` support sign-in, matching and alerts.

Row level security is on for every table. The backend connects directly, so
Supabase's public API can read nothing.
