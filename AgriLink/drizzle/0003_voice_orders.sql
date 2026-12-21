CREATE TABLE voice_preferences (
 user_id TEXT PRIMARY KEY NOT NULL,
 phone TEXT NOT NULL,
 language TEXT NOT NULL CHECK(language IN ('en','hi','te')),
 consent INTEGER NOT NULL DEFAULT 0 CHECK(consent IN (0,1)),
 fpo_id TEXT REFERENCES approved_fpos(id),
 verified INTEGER NOT NULL DEFAULT 0 CHECK(verified IN (0,1)),
 verified_by TEXT,
 verification_note TEXT NOT NULL DEFAULT '',
 updated_at INTEGER NOT NULL
);
CREATE TABLE fpo_representatives (
 user_id TEXT NOT NULL,
 fpo_id TEXT NOT NULL REFERENCES approved_fpos(id),
 granted_by TEXT NOT NULL,
 PRIMARY KEY(user_id,fpo_id)
);
CREATE TABLE voice_jobs (
 id TEXT PRIMARY KEY NOT NULL,
 order_id TEXT NOT NULL REFERENCES orders(id),
 kind TEXT NOT NULL CHECK(kind IN ('accept','ready')),
 state TEXT NOT NULL DEFAULT 'queued' CHECK(state IN ('queued','calling','done','followup','cancelled')),
 attempts INTEGER NOT NULL DEFAULT 0,
 due_at INTEGER NOT NULL,
 last_error TEXT NOT NULL DEFAULT '',
 updated_at INTEGER NOT NULL,
 UNIQUE(order_id,kind)
);
CREATE INDEX voice_jobs_due ON voice_jobs(state,due_at);
CREATE TABLE voice_attempts (
 id TEXT PRIMARY KEY NOT NULL,
 job_id TEXT NOT NULL REFERENCES voice_jobs(id),
 sid TEXT UNIQUE,
 phone TEXT NOT NULL,
 language TEXT NOT NULL,
 expires_at INTEGER NOT NULL,
 handled INTEGER NOT NULL DEFAULT 0,
 created_at INTEGER NOT NULL
);
CREATE TABLE order_events (
 id TEXT PRIMARY KEY NOT NULL,
 order_id TEXT NOT NULL REFERENCES orders(id),
 actor TEXT NOT NULL,
 action TEXT NOT NULL,
 note TEXT NOT NULL DEFAULT '',
 created_at INTEGER NOT NULL
);
CREATE INDEX order_events_order ON order_events(order_id,created_at);
CREATE TABLE order_pickups (
 order_id TEXT PRIMARY KEY NOT NULL REFERENCES orders(id),
 collector TEXT NOT NULL,
 confirmed_by TEXT NOT NULL,
 picked_up_at INTEGER NOT NULL
);
