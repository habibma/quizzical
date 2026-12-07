
-- =========================================
-- quizzical database initialization script
-- =========================================

CREATE TABLE IF NOT EXISTS schools (
    id SERIAL PRIMARY KEY,
    name VARCHAR(150) NOT NULL,
    address TEXT,
    city VARCHAR(100),
    country VARCHAR(100),
    email VARCHAR(255),
    phone VARCHAR(50),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY,
    school_id INTEGER REFERENCES schools(id),
    name VARCHAR(150) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    password_hash TEXT,
    status VARCHAR(20) NOT NULL DEFAULT 'active'
        CHECK (status IN ('active', 'invited', 'pending', 'suspended')),
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS user_roles (
    user_id INTEGER NOT NULL
        REFERENCES users(id) ON DELETE CASCADE,
    role VARCHAR(20) NOT NULL
        CHECK (role IN (
            'platform_admin',
            'school_admin',
            'teacher',
            'student'
        )),
    PRIMARY KEY (user_id, role)
);

CREATE TABLE IF NOT EXISTS teachers (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(255) NOT NULL UNIQUE,
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('active', 'invited', 'pending', 'suspended')),
    user_id INTEGER UNIQUE REFERENCES users(id),
    school_id INTEGER NOT NULL REFERENCES schools(id)
);

CREATE TABLE IF NOT EXISTS students (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    email VARCHAR(255) UNIQUE,
    status VARCHAR(20) NOT NULL DEFAULT 'pending'
        CHECK (status IN ('active', 'invited', 'pending', 'suspended')),
    user_id INTEGER UNIQUE REFERENCES users(id),
    school_id INTEGER NOT NULL REFERENCES schools(id)
);

CREATE TABLE IF NOT EXISTS classes (
    id SERIAL PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    description TEXT,
    school_id INTEGER NOT NULL REFERENCES schools(id)
);

CREATE TABLE IF NOT EXISTS class_teachers (
    class_id INTEGER NOT NULL
        REFERENCES classes(id) ON DELETE CASCADE,
    teacher_id INTEGER NOT NULL
        REFERENCES teachers(id) ON DELETE CASCADE,
    assigned_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (class_id, teacher_id)
);

CREATE TABLE IF NOT EXISTS class_students (
    class_id INTEGER NOT NULL
        REFERENCES classes(id) ON DELETE CASCADE,
    student_id INTEGER NOT NULL
        REFERENCES students(id) ON DELETE CASCADE,
    enrolled_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (class_id, student_id)
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_users_school_id ON users (school_id);
CREATE INDEX IF NOT EXISTS idx_user_roles_role ON user_roles (role);
CREATE INDEX IF NOT EXISTS idx_teachers_school_id ON teachers (school_id);
CREATE INDEX IF NOT EXISTS idx_students_school_id ON students (school_id);
CREATE INDEX IF NOT EXISTS idx_classes_school_id ON classes (school_id);
CREATE INDEX IF NOT EXISTS idx_class_teachers_teacher_id ON class_teachers (teacher_id);
CREATE INDEX IF NOT EXISTS idx_class_students_student_id ON class_students (student_id);
