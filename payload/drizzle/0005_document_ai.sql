CREATE TABLE document_screenings (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK(kind IN ('farmer','crop')),
  target_id TEXT NOT NULL,
  document_key TEXT NOT NULL,
  document_hash TEXT NOT NULL,
  claim_hash TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('pending','processing','consistent','mismatch','unreadable','incomplete','error','outdated')),
  result_json TEXT NOT NULL DEFAULT '{}',
  model TEXT NOT NULL,
  prompt_version TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  run_id TEXT NOT NULL DEFAULT '',
  consent_at INTEGER NOT NULL,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  UNIQUE(user_id,kind,target_id,claim_hash)
);
CREATE INDEX document_screenings_owner ON document_screenings(user_id,created_at);
CREATE INDEX document_screenings_hash ON document_screenings(document_hash);
