
-- =========================================
-- 003: Quiz system and school usage limits
-- =========================================


-- =========================================
-- 1. Composite unique indexes
-- Ensure related records belong to the same school.
-- =========================================

CREATE UNIQUE INDEX IF NOT EXISTS idx_teachers_id_school
    ON teachers (id, school_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_students_id_school
    ON students (id, school_id);

CREATE UNIQUE INDEX IF NOT EXISTS idx_classes_id_school
    ON classes (id, school_id);


-- =========================================
-- 2. Quizzes
-- Created by teachers.
-- =========================================

CREATE TABLE IF NOT EXISTS quizzes (
    id SERIAL PRIMARY KEY,
    school_id INTEGER NOT NULL REFERENCES schools(id),
    teacher_id INTEGER NOT NULL,
    title VARCHAR(200) NOT NULL,
    description TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'draft'
        CHECK (status IN ('draft', 'published', 'archived')),
    grading_mode VARCHAR(20) NOT NULL DEFAULT 'automatic'
        CHECK (grading_mode IN ('automatic', 'manual', 'mixed')),
    time_limit_seconds INTEGER
        CHECK (time_limit_seconds IS NULL OR time_limit_seconds > 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    UNIQUE (id, school_id),

    FOREIGN KEY (teacher_id, school_id)
        REFERENCES teachers(id, school_id)
);


CREATE INDEX IF NOT EXISTS idx_quizzes_school
    ON quizzes (school_id);

CREATE INDEX IF NOT EXISTS idx_quizzes_teacher
    ON quizzes (teacher_id, school_id);

CREATE INDEX IF NOT EXISTS idx_quizzes_status
    ON quizzes (school_id, status);


-- =========================================
-- 3. Quiz questions
-- Questions are stored as snapshots.
-- =========================================

CREATE TABLE IF NOT EXISTS quiz_questions (
    id SERIAL PRIMARY KEY,
    quiz_id INTEGER NOT NULL,
    school_id INTEGER NOT NULL,
    question_text TEXT NOT NULL,
    question_type VARCHAR(30) NOT NULL DEFAULT 'multiple_choice'
        CHECK (
            question_type IN (
                'multiple_choice',
                'true_false',
                'short_answer'
            )
        ),
    difficulty VARCHAR(20)
        CHECK (
            difficulty IS NULL OR
            difficulty IN ('easy', 'medium', 'hard')
        ),
    points NUMERIC(8, 2) NOT NULL DEFAULT 1
        CHECK (points > 0),
    category_id INTEGER REFERENCES categories(id) ON DELETE SET NULL,
    source_name TEXT,
    external_question_id TEXT,
    position INTEGER NOT NULL DEFAULT 0
        CHECK (position >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    UNIQUE (id, school_id),

    FOREIGN KEY (quiz_id, school_id)
        REFERENCES quizzes(id, school_id)
        ON DELETE CASCADE
);


CREATE INDEX IF NOT EXISTS idx_quiz_questions_quiz
    ON quiz_questions (quiz_id, school_id, position);


-- =========================================
-- 4. Quiz answer options
-- =========================================

CREATE TABLE IF NOT EXISTS quiz_answer_options (
    id SERIAL PRIMARY KEY,
    question_id INTEGER NOT NULL,
    school_id INTEGER NOT NULL,
    option_text TEXT NOT NULL,
    is_correct BOOLEAN NOT NULL DEFAULT FALSE,
    position INTEGER NOT NULL DEFAULT 0
        CHECK (position >= 0),

    UNIQUE (id, question_id, school_id),

    FOREIGN KEY (question_id, school_id)
        REFERENCES quiz_questions(id, school_id)
        ON DELETE CASCADE
);


CREATE INDEX IF NOT EXISTS idx_quiz_options_question
    ON quiz_answer_options (question_id, school_id, position);


-- =========================================
-- 5. Quiz assignments
-- Each assignment targets exactly one class
-- or one individual student.
-- =========================================

CREATE TABLE IF NOT EXISTS quiz_assignments (
    id SERIAL PRIMARY KEY,
    quiz_id INTEGER NOT NULL,
    school_id INTEGER NOT NULL,
    class_id INTEGER,
    student_id INTEGER,
    assigned_by_teacher_id INTEGER NOT NULL,
    assigned_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    due_at TIMESTAMPTZ,
    max_attempts INTEGER NOT NULL DEFAULT 1
        CHECK (max_attempts > 0),
    results_visibility VARCHAR(30) NOT NULL DEFAULT 'immediate'
        CHECK (
            results_visibility IN (
                'immediate',
                'after_teacher_release'
            )
        ),
    results_released_at TIMESTAMPTZ,

    UNIQUE (id, school_id),

    CHECK (
        (class_id IS NOT NULL AND student_id IS NULL)
        OR
        (class_id IS NULL AND student_id IS NOT NULL)
    ),

    CHECK (due_at IS NULL OR due_at > assigned_at),

    FOREIGN KEY (quiz_id, school_id)
        REFERENCES quizzes(id, school_id),

    FOREIGN KEY (class_id, school_id)
        REFERENCES classes(id, school_id),

    FOREIGN KEY (student_id, school_id)
        REFERENCES students(id, school_id),

    FOREIGN KEY (assigned_by_teacher_id, school_id)
        REFERENCES teachers(id, school_id)
);


CREATE INDEX IF NOT EXISTS idx_quiz_assignments_school
    ON quiz_assignments (school_id);

CREATE INDEX IF NOT EXISTS idx_quiz_assignments_quiz
    ON quiz_assignments (quiz_id, school_id);

CREATE INDEX IF NOT EXISTS idx_quiz_assignments_class
    ON quiz_assignments (class_id, school_id)
    WHERE class_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_quiz_assignments_student
    ON quiz_assignments (student_id, school_id)
    WHERE student_id IS NOT NULL;


-- =========================================
-- 6. Assignment recipients
-- Snapshot of students when an assignment is created.
-- Later class membership changes do not affect it.
-- =========================================

CREATE TABLE IF NOT EXISTS quiz_assignment_students (
    assignment_id INTEGER NOT NULL,
    student_id INTEGER NOT NULL,
    school_id INTEGER NOT NULL,
    added_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    PRIMARY KEY (assignment_id, student_id),

    UNIQUE (assignment_id, student_id, school_id),

    FOREIGN KEY (assignment_id, school_id)
        REFERENCES quiz_assignments(id, school_id)
        ON DELETE CASCADE,

    FOREIGN KEY (student_id, school_id)
        REFERENCES students(id, school_id)
);


CREATE INDEX IF NOT EXISTS idx_assignment_students_student
    ON quiz_assignment_students (student_id, school_id);


-- =========================================
-- 7. Quiz attempts
-- Only students in the assignment snapshot
-- can attempt the quiz.
-- =========================================

CREATE TABLE IF NOT EXISTS quiz_attempts (
    id SERIAL PRIMARY KEY,
    assignment_id INTEGER NOT NULL,
    student_id INTEGER NOT NULL,
    school_id INTEGER NOT NULL,
    attempt_number INTEGER NOT NULL
        CHECK (attempt_number > 0),
    status VARCHAR(20) NOT NULL DEFAULT 'in_progress'
        CHECK (
            status IN ('in_progress', 'submitted', 'graded')
        ),
    score NUMERIC(10, 2),
    max_score NUMERIC(10, 2),
    started_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    submitted_at TIMESTAMPTZ,
    graded_at TIMESTAMPTZ,

    UNIQUE (assignment_id, student_id, attempt_number),
    UNIQUE (id, school_id),

    CHECK (score IS NULL OR score >= 0),
    CHECK (max_score IS NULL OR max_score >= 0),
    CHECK (
        score IS NULL
        OR max_score IS NULL
        OR score <= max_score
    ),

    FOREIGN KEY (assignment_id, student_id, school_id)
        REFERENCES quiz_assignment_students(
            assignment_id,
            student_id,
            school_id
        )
);


CREATE INDEX IF NOT EXISTS idx_quiz_attempts_student
    ON quiz_attempts (student_id, school_id);

CREATE INDEX IF NOT EXISTS idx_quiz_attempts_assignment
    ON quiz_attempts (assignment_id, school_id);


-- =========================================
-- 8. Student answers
-- Supports automatic and manual grading.
-- =========================================

CREATE TABLE IF NOT EXISTS quiz_student_answers (
    id SERIAL PRIMARY KEY,
    attempt_id INTEGER NOT NULL,
    question_id INTEGER NOT NULL,
    school_id INTEGER NOT NULL,
    selected_option_id INTEGER,
    answer_text TEXT,
    is_correct BOOLEAN,
    points_awarded NUMERIC(8, 2),
    teacher_feedback TEXT,
    graded_by_teacher_id INTEGER,
    graded_at TIMESTAMPTZ,
    answered_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    UNIQUE (attempt_id, question_id),

    CHECK (
        selected_option_id IS NULL
        OR answer_text IS NULL
    ),

    CHECK (
        points_awarded IS NULL
        OR points_awarded >= 0
    ),

    FOREIGN KEY (attempt_id, school_id)
        REFERENCES quiz_attempts(id, school_id)
        ON DELETE CASCADE,

    FOREIGN KEY (question_id, school_id)
        REFERENCES quiz_questions(id, school_id),

    FOREIGN KEY (selected_option_id, question_id, school_id)
        REFERENCES quiz_answer_options(id, question_id, school_id),

    FOREIGN KEY (graded_by_teacher_id, school_id)
        REFERENCES teachers(id, school_id)
);


CREATE INDEX IF NOT EXISTS idx_student_answers_attempt
    ON quiz_student_answers (attempt_id, school_id);


-- =========================================
-- 9. School subscriptions
-- Foundation for future subscription plans.
-- =========================================

CREATE TABLE IF NOT EXISTS school_subscriptions (
    id SERIAL PRIMARY KEY,
    school_id INTEGER NOT NULL UNIQUE
        REFERENCES schools(id),
    plan_name VARCHAR(100) NOT NULL DEFAULT 'free',
    status VARCHAR(20) NOT NULL DEFAULT 'active'
        CHECK (
            status IN ('active', 'trialing', 'suspended', 'cancelled')
        ),
    current_period_start DATE NOT NULL DEFAULT CURRENT_DATE,
    current_period_end DATE NOT NULL
        DEFAULT (CURRENT_DATE + INTERVAL '1 month'),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CHECK (current_period_end > current_period_start)
);


-- =========================================
-- 10. School usage limits
-- NULL means unlimited.
-- =========================================

CREATE TABLE IF NOT EXISTS school_usage_limits (
    id SERIAL PRIMARY KEY,
    school_id INTEGER NOT NULL UNIQUE
        REFERENCES schools(id),

    max_quizzes_per_period INTEGER
        CHECK (max_quizzes_per_period IS NULL OR max_quizzes_per_period >= 0),

    max_students INTEGER
        CHECK (max_students IS NULL OR max_students >= 0),

    max_teachers INTEGER
        CHECK (max_teachers IS NULL OR max_teachers >= 0),

    max_questions_per_quiz INTEGER
        CHECK (max_questions_per_quiz IS NULL OR max_questions_per_quiz >= 0),

    max_active_assignments INTEGER
        CHECK (max_active_assignments IS NULL OR max_active_assignments >= 0),

    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);


-- =========================================
-- 11. School usage events
-- Records quiz creation for quota accounting.
--
-- IMPORTANT:
-- quiz_id is intentionally NOT a foreign key.
-- Usage history must survive quiz deletion.
-- =========================================

CREATE TABLE IF NOT EXISTS school_usage_events (
    id SERIAL PRIMARY KEY,
    school_id INTEGER NOT NULL
        REFERENCES schools(id),

    quiz_id INTEGER NOT NULL,
    resource_type VARCHAR(30) NOT NULL DEFAULT 'quiz_created'
        CHECK (resource_type = 'quiz_created'),
    resource_id INTEGER NOT NULL,
    quantity INTEGER NOT NULL DEFAULT 1
        CHECK (quantity > 0),

    period_start DATE NOT NULL,
    period_end DATE NOT NULL,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,

    UNIQUE (school_id, quiz_id),

    CHECK (period_end > period_start)
);


CREATE INDEX IF NOT EXISTS idx_school_usage_events_period
    ON school_usage_events (school_id, period_start, period_end);

CREATE INDEX IF NOT EXISTS idx_school_usage_events_recorded
    ON school_usage_events (school_id, recorded_at);


-- =========================================
-- 12. Initialize subscriptions and limits
-- for all existing schools.
-- =========================================

INSERT INTO school_subscriptions (school_id)
SELECT id
FROM schools
ON CONFLICT (school_id) DO NOTHING;


INSERT INTO school_usage_limits (school_id)
SELECT id
FROM schools
ON CONFLICT (school_id) DO NOTHING;
