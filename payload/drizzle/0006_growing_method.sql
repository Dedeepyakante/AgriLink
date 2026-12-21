ALTER TABLE crops ADD COLUMN production_type TEXT NOT NULL DEFAULT 'unspecified' CHECK (production_type IN ('organic','traditional','unspecified'));
