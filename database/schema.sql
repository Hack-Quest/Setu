-- SETU database. Columns follow the three Google Forms.
-- Run with python -m database.init_schema before deploying the dispatch update.

-- Email login codes
CREATE TABLE IF NOT EXISTS otps (
    email TEXT PRIMARY KEY,
    otp TEXT NOT NULL,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    blocked_until TIMESTAMPTZ,
    last_sent_at TIMESTAMPTZ
);

-- NGO onboarding form
CREATE TABLE IF NOT EXISTS ngos (
    id TEXT PRIMARY KEY,
    ngo_name TEXT,
    reg_number TEXT,                 -- Darpan ID
    legal_structure TEXT,
    email TEXT,
    phone TEXT,                      -- primary contact number
    focus_areas TEXT[] NOT NULL DEFAULT '{}',
    operation_level TEXT,
    volunteer_count INTEGER,
    location TEXT,
    lat DOUBLE PRECISION,
    lng DOUBLE PRECISION,
    verified BOOLEAN NOT NULL DEFAULT FALSE,
    verified_at TIMESTAMPTZ,
    registered_at TIMESTAMPTZ
);

-- Added after the first release, so existing databases get it too
ALTER TABLE ngos ADD COLUMN IF NOT EXISTS password_hash TEXT;  -- only for website sign-ups

-- What an NGO says it can lend
CREATE TABLE IF NOT EXISTS ngo_supplies (
    id TEXT PRIMARY KEY,
    ngo_id TEXT NOT NULL REFERENCES ngos(id) ON DELETE CASCADE,
    item TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK (quantity >= 0),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS ngo_supplies_item_key ON ngo_supplies (ngo_id, LOWER(item));

-- Volunteer registration form, and website sign-up
CREATE TABLE IF NOT EXISTS volunteers (
    id TEXT PRIMARY KEY,
    name TEXT,
    email TEXT,
    phone TEXT,
    password_hash TEXT,              -- only for website sign-ups
    skills TEXT[],
    location TEXT,                   -- city or area
    lat DOUBLE PRECISION,
    lng DOUBLE PRECISION,
    availability TEXT NOT NULL DEFAULT 'yes' CHECK (availability IN ('yes', 'no', 'few_hours')),
    available BOOLEAN DEFAULT TRUE,  -- can be assigned right now
    active_assignments INTEGER DEFAULT 0,
    ngo_id TEXT,                     -- optional NGO code, not proof of membership
    ngo_verified BOOLEAN DEFAULT FALSE,
    source TEXT,
    telegram_chat_id BIGINT,
    registered_at TIMESTAMPTZ,
    updated_at TIMESTAMPTZ
);

-- Emergency report form, and website reports
CREATE TABLE IF NOT EXISTS needs_reports (
    id TEXT PRIMARY KEY,
    reporter_name TEXT,
    reporter_phone TEXT,
    reported_category TEXT,          -- what the reporter picked
    description TEXT,
    location_text TEXT,
    pincode TEXT,
    lat DOUBLE PRECISION,
    lng DOUBLE PRECISION,
    -- filled in by scoring
    category TEXT,
    severity TEXT,
    priority TEXT,
    trust_score INTEGER,
    ai_consistency SMALLINT,         -- 0 when AI was unavailable, else 1-10
    reasons TEXT[] NOT NULL DEFAULT '{}',
    dispatch_action TEXT,
    possible_duplicate BOOLEAN NOT NULL DEFAULT FALSE,
    summary_en TEXT,
    summary_local TEXT,
    status TEXT DEFAULT 'open',
    source TEXT,
    submission_id TEXT,
    timestamp TIMESTAMPTZ,
    updated_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS assignments (
    id TEXT PRIMARY KEY,
    need_id TEXT,
    need_description TEXT,
    need_location TEXT,
    volunteer_id TEXT,
    volunteer_name TEXT,
    volunteer_phone TEXT,
    assigned_at TIMESTAMPTZ,
    status TEXT DEFAULT 'assigned',
    resolved_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS telegram_links (
    volunteer_id TEXT PRIMARY KEY REFERENCES volunteers(id) ON DELETE CASCADE,
    code_hash TEXT NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL
);

CREATE UNIQUE INDEX IF NOT EXISTS needs_reports_submission_id_key ON needs_reports (submission_id);
CREATE UNIQUE INDEX IF NOT EXISTS volunteers_email_key ON volunteers (LOWER(email));
CREATE INDEX IF NOT EXISTS assignments_need_id_idx ON assignments (need_id);
CREATE INDEX IF NOT EXISTS assignments_volunteer_id_idx ON assignments (volunteer_id);
CREATE INDEX IF NOT EXISTS needs_reports_status_idx ON needs_reports (status);
CREATE INDEX IF NOT EXISTS volunteers_ngo_id_idx ON volunteers (ngo_id);

-- The backend connects directly. Nothing is exposed through Supabase's public API.
ALTER TABLE otps ENABLE ROW LEVEL SECURITY;
ALTER TABLE ngos ENABLE ROW LEVEL SECURITY;
ALTER TABLE volunteers ENABLE ROW LEVEL SECURITY;
ALTER TABLE needs_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE telegram_links ENABLE ROW LEVEL SECURITY;
ALTER TABLE ngo_supplies ENABLE ROW LEVEL SECURITY;

ALTER TABLE assignments ADD COLUMN IF NOT EXISTS resolution_notes TEXT;
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS acknowledged_at TIMESTAMPTZ;
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS started_at TIMESTAMPTZ;
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS alert_state TEXT;
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS alert_attempts INTEGER NOT NULL DEFAULT 0;
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS retry_at TIMESTAMPTZ;
ALTER TABLE needs_reports ADD COLUMN IF NOT EXISTS incident_id TEXT;
ALTER TABLE needs_reports ADD COLUMN IF NOT EXISTS rejection_reason TEXT;
CREATE INDEX IF NOT EXISTS assignments_retry_idx ON assignments(retry_at) WHERE status = 'assigned';
CREATE INDEX IF NOT EXISTS reports_incident_idx ON needs_reports(incident_id);
ALTER TABLE assignments ADD COLUMN IF NOT EXISTS notified_channels TEXT[] DEFAULT '{}';

ALTER TABLE volunteers ADD COLUMN IF NOT EXISTS available_at TIMESTAMPTZ;
