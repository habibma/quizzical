
-- =========================================
-- Quizzical Database Schema
-- =========================================

-- Schools
CREATE TABLE schools (
    id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    address TEXT,
    city VARCHAR(100),
    country VARCHAR(100),
    email VARCHAR(255),
    phone VARCHAR(50),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Users
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    school_id INTEGER REFERENCES schools(id),
    name VARCHAR(150) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'invited', 'pending')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- User roles
CREATE TABLE user_roles (
    user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(20) NOT NULL
        CHECK (role IN ('platform_admin', 'school_admin', 'teacher', 'student')),
    PRIMARY KEY (user_id, role)
);

CREATE INDEX idx_user_roles_role ON user_roles (role);

-- Teachers
CREATE TABLE teachers (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('active', 'invited', 'pending')),
    user_id INTEGER UNIQUE REFERENCES users(id),
    school_id INTEGER NOT NULL REFERENCES schools(id)
);

-- Students
CREATE TABLE students (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(255) UNIQUE,
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('active', 'invited', 'pending')),
    user_id INTEGER UNIQUE REFERENCES users(id),
    school_id INTEGER NOT NULL REFERENCES schools(id)
);

-- Classes
CREATE TABLE classes (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    school_id INTEGER NOT NULL REFERENCES schools(id)
);

-- Class relationships
CREATE TABLE class_teachers (
    class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    teacher_id INTEGER NOT NULL REFERENCES teachers(id) ON DELETE CASCADE,
    assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (class_id, teacher_id)
);

CREATE TABLE class_students (
    class_id INTEGER NOT NULL REFERENCES classes(id) ON DELETE CASCADE,
    student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
    enrolled_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (class_id, student_id)
);

-- Platform settings
CREATE TABLE platform_settings (
    id SMALLINT PRIMARY KEY CHECK (id = 1),
    action_button_style TEXT NOT NULL DEFAULT 'text'
        CHECK (action_button_style IN ('icon', 'text')),
    quiz_presentation_mode TEXT NOT NULL DEFAULT 'all_at_once'
        CHECK (quiz_presentation_mode IN ('all_at_once', 'one_at_a_time')),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- API sources
CREATE TABLE api_sources (
    id SERIAL PRIMARY KEY,
    name TEXT NOT NULL UNIQUE,
    display_name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    provider TEXT NOT NULL DEFAULT '',
    base_url TEXT NOT NULL,
    version TEXT NOT NULL DEFAULT '',
    authentication TEXT NOT NULL DEFAULT 'none'
        CHECK (authentication IN ('none', 'apiKey', 'bearer')),
    auth_details JSONB NOT NULL DEFAULT '{}'::jsonb,
    endpoints JSONB NOT NULL DEFAULT '[]'::jsonb
        CHECK (jsonb_typeof(endpoints) = 'array'),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    available_to_teachers BOOLEAN NOT NULL DEFAULT TRUE,
    is_default BOOLEAN NOT NULL DEFAULT FALSE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE UNIQUE INDEX idx_api_sources_single_default
    ON api_sources (is_default)
    WHERE is_default = TRUE;

-- Categories
CREATE TABLE categories (
    id SERIAL PRIMARY KEY,
    api_source_id INTEGER NOT NULL
        REFERENCES api_sources(id) ON DELETE CASCADE,
    external_id TEXT NOT NULL,
    name TEXT NOT NULL,
    display_name TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    is_available BOOLEAN NOT NULL DEFAULT TRUE,
    icon TEXT NOT NULL DEFAULT ' ',
    color TEXT NOT NULL DEFAULT '#6366f1',
    display_order INTEGER NOT NULL DEFAULT 0,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    UNIQUE (api_source_id, external_id)
);

-- =========================================
-- Indexes
-- =========================================

CREATE INDEX idx_users_school_id ON users (school_id);
CREATE INDEX idx_teachers_school_id ON teachers (school_id);
CREATE INDEX idx_students_school_id ON students (school_id);
CREATE INDEX idx_classes_school_id ON classes (school_id);
CREATE INDEX idx_class_teachers_teacher_id ON class_teachers (teacher_id);
CREATE INDEX idx_class_students_student_id ON class_students (student_id);

CREATE INDEX idx_categories_active_source
    ON categories (api_source_id, is_active, display_order, id);
