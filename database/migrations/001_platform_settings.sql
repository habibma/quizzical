
-- =========================================
-- 001: Platform Settings
-- =========================================

CREATE TABLE IF NOT EXISTS platform_settings (
    id SMALLINT PRIMARY KEY CHECK (id = 1),
    action_button_style TEXT NOT NULL DEFAULT 'text'
        CHECK (action_button_style IN ('icon', 'text')),
    quiz_presentation_mode TEXT NOT NULL DEFAULT 'all_at_once'
        CHECK (quiz_presentation_mode IN (
            'all_at_once',
            'one_at_a_time'
        )),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE platform_settings
    ADD COLUMN IF NOT EXISTS quiz_presentation_mode TEXT NOT NULL DEFAULT 'all_at_once'
        CHECK (quiz_presentation_mode IN (
            'all_at_once',
            'one_at_a_time'
        ));
