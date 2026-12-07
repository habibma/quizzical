
-- =========================================
-- Initial platform settings
-- =========================================

INSERT INTO platform_settings (
    id,
    action_button_style
)
VALUES (1, 'text')
ON CONFLICT (id) DO NOTHING;


-- =========================================
-- Initial school
-- =========================================

INSERT INTO schools (
    name,
    address,
    city,
    country,
    email,
    phone
)
SELECT
    'Quizzical Academy',
    'Sample Street 1',
    'Hannover',
    'Germany',
    'admin@quizzical.local',
    '+49 511 123456'
WHERE NOT EXISTS (
    SELECT 1
    FROM schools
    WHERE name = 'Quizzical Academy'
      AND city = 'Hannover'
);


-- =========================================
-- Initial school subscription
-- =========================================

INSERT INTO school_subscriptions (
    school_id
)
SELECT id
FROM schools
WHERE name = 'Quizzical Academy'
  AND city = 'Hannover'
ON CONFLICT (school_id) DO NOTHING;


-- =========================================
-- Initial school usage limits
-- =========================================

INSERT INTO school_usage_limits (
    school_id
)
SELECT id
FROM schools
WHERE name = 'Quizzical Academy'
  AND city = 'Hannover'
ON CONFLICT (school_id) DO NOTHING;
