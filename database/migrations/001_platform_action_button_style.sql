CREATE TABLE IF NOT EXISTS platform_settings (
    id SMALLINT PRIMARY KEY CHECK (id = 1),
    action_button_style TEXT NOT NULL DEFAULT 'text'
        CHECK (action_button_style IN ('icon', 'text')),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO platform_settings (id, action_button_style)
VALUES (1, 'text')
ON CONFLICT (id) DO NOTHING;
