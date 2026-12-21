-- Land location and document detail fields on farmer profile
ALTER TABLE farmer_checks ADD COLUMN land_state TEXT NOT NULL DEFAULT '';
ALTER TABLE farmer_checks ADD COLUMN land_district TEXT NOT NULL DEFAULT '';
ALTER TABLE farmer_checks ADD COLUMN land_taluk TEXT NOT NULL DEFAULT '';
ALTER TABLE farmer_checks ADD COLUMN land_village TEXT NOT NULL DEFAULT '';
ALTER TABLE farmer_checks ADD COLUMN survey_number TEXT NOT NULL DEFAULT '';
ALTER TABLE farmer_checks ADD COLUMN survey_subdivision TEXT NOT NULL DEFAULT '';
ALTER TABLE farmer_checks ADD COLUMN document_type TEXT NOT NULL DEFAULT '' CHECK(document_type IN ('','land_record','lease','cultivation_certificate','ccrc','other'));
ALTER TABLE farmer_checks ADD COLUMN lease_start TEXT NOT NULL DEFAULT '';
ALTER TABLE farmer_checks ADD COLUMN lease_end TEXT NOT NULL DEFAULT '';
ALTER TABLE farmer_checks ADD COLUMN reg_number TEXT NOT NULL DEFAULT '';
ALTER TABLE farmer_checks ADD COLUMN reg_year TEXT NOT NULL DEFAULT '';
ALTER TABLE farmer_checks ADD COLUMN reg_sro TEXT NOT NULL DEFAULT '';
ALTER TABLE farmer_checks ADD COLUMN estamp_number TEXT NOT NULL DEFAULT '';

-- Official-source assisted verification records (one per check attempt)
CREATE TABLE land_verifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES farmer_checks(user_id),
  source TEXT NOT NULL CHECK(source IN ('meebhoomi_ap','bhubharati_ts','eservices_tn','mahabhumi_mh','ngdrs','shcil_estamp','india_gov','other')),
  method TEXT NOT NULL CHECK(method IN ('assisted_manual','user_supplied_extract')),
  official_holder TEXT NOT NULL DEFAULT '',
  official_village TEXT NOT NULL DEFAULT '',
  official_survey TEXT NOT NULL DEFAULT '',
  official_area TEXT NOT NULL DEFAULT '',
  official_land_class TEXT NOT NULL DEFAULT '',
  official_reference TEXT NOT NULL DEFAULT '',
  official_outcome TEXT NOT NULL DEFAULT '' CHECK(official_outcome IN ('matched','mismatch','unable_to_confirm','not_checked')),
  fields_compared TEXT NOT NULL DEFAULT '[]',
  outcome_detail TEXT NOT NULL DEFAULT '',
  recorded_by TEXT NOT NULL,
  recorded_at INTEGER NOT NULL,
  source_url TEXT NOT NULL DEFAULT '',
  screenshot_key TEXT NOT NULL DEFAULT '',
  verification_method_note TEXT NOT NULL DEFAULT ''
);
CREATE INDEX land_verifications_user ON land_verifications(user_id, recorded_at);
