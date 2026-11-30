ALTER TABLE platform_settings
    ADD COLUMN IF NOT EXISTS quiz_presentation_mode TEXT NOT NULL DEFAULT 'all_at_once'
        CHECK (quiz_presentation_mode IN ('all_at_once', 'one_at_a_time'));
