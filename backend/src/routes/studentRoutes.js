
const authenticate = require("../middleware/authenticate");
const authorize = require("../middleware/authorize");
const AppError = require("../utils/AppError");
const express = require("express");
const db = require("../db");

const router = express.Router();

const VALID_STATUSES = ["active", "invited", "pending"];

const isPositiveInteger = (value) =>
    Number.isInteger(Number(value)) && Number(value) > 0;

const getClassIds = (classes = []) => {
    if (!Array.isArray(classes)) {
        throw new AppError("classes_assigned must be an array.", 400);
    }

    const classIds = classes.map((item) =>
        Number(item?.id ?? item)
    );

    if (classIds.some((id) => !isPositiveInteger(id))) {
        throw new AppError("Invalid class ID.", 400);
    }

    return [...new Set(classIds)];
};

async function rollbackSafely(client) {
    try {
        await client.query("ROLLBACK");
    } catch (error) {
        console.error("Transaction rollback failed:", error);
    }
}

async function withTransaction(callback) {
    const client = await db.connect();

    try {
        await client.query("BEGIN");

        const result = await callback(client);

        await client.query("COMMIT");

        return result;
    } catch (error) {
        await rollbackSafely(client);
        throw error;
    } finally {
        client.release();
    }
}

const studentQuery = `
    SELECT
        s.id,
        s.name,
        s.email,
        s.status,
        s.school_id,
        s.user_id,
        COALESCE(
            json_agg(
                DISTINCT jsonb_build_object(
                    'id', c.id,
                    'name', c.name
                )
            ) FILTER (WHERE c.id IS NOT NULL),
            '[]'::json
        ) AS classes
    FROM students s
    LEFT JOIN class_students cs
        ON cs.student_id = s.id
    LEFT JOIN classes c
        ON c.id = cs.class_id
`;

const getStudent = async (client, studentId) => {
    const result = await client.query(
        `${studentQuery}
         WHERE s.id = $1
         GROUP BY s.id`,
        [studentId]
    );

    return result.rows[0];
};

const assignClasses = async (
    client,
    studentId,
    schoolId,
    classes
) => {
    const classIds = getClassIds(classes);

    await client.query(
        "DELETE FROM class_students WHERE student_id = $1",
        [studentId]
    );

    for (const classId of classIds) {
        const result = await client.query(
            `INSERT INTO class_students (class_id, student_id)
             SELECT $1, $2
             WHERE EXISTS (
                 SELECT 1
                 FROM classes
                 WHERE id = $1
                   AND school_id = $3
             )`,
            [classId, studentId, schoolId]
        );

        if (!result.rowCount) {
            throw new AppError("Invalid class for this school.", 400);
        }
    }
};

// GET all accessible students
router.get(
    "/",
    authenticate,
    authorize("platform_admin", "school_admin", "teacher", "student"),
    async (req, res) => {
        let accessFilter = "";
        let params = [];

        if (req.user.roles.includes("platform_admin")) {
            if (req.query.school_id !== undefined) {
                if (!isPositiveInteger(req.query.school_id)) {
                    throw new AppError("Invalid school_id.", 400);
                }

                accessFilter = "WHERE s.school_id = $1";
                params = [Number(req.query.school_id)];
            }
        } else if (req.user.roles.includes("school_admin")) {
            accessFilter = "WHERE s.school_id = $1";
            params = [req.user.school_id];
        } else if (req.user.roles.includes("teacher")) {
            accessFilter = `
                WHERE EXISTS (
                    SELECT 1
                    FROM class_students cs2
                    JOIN class_teachers ct2
                        ON ct2.class_id = cs2.class_id
                    JOIN teachers t2
                        ON t2.id = ct2.teacher_id
                    WHERE cs2.student_id = s.id
                      AND t2.user_id = $1
                )
            `;
            params = [req.user.id];
        } else if (req.user.roles.includes("student")) {
            accessFilter = "WHERE s.user_id = $1";
            params = [req.user.id];
        }

        const result = await db.query(
            `${studentQuery}
             ${accessFilter}
             GROUP BY s.id
             ORDER BY s.id ASC`,
            params
        );

        return res.json(result.rows);
    }
);

// GET one accessible student
router.get(
    "/:id",
    authenticate,
    authorize("platform_admin", "school_admin", "teacher", "student"),
    async (req, res) => {
        const studentId = Number(req.params.id);

        if (!isPositiveInteger(studentId)) {
            throw new AppError("Invalid student ID.", 400);
        }

        let accessFilter = "";
        const params = [studentId];

        if (req.user.roles.includes("school_admin")) {
            accessFilter = "AND s.school_id = $2";
            params.push(req.user.school_id);
        } else if (req.user.roles.includes("teacher")) {
            accessFilter = `
                AND EXISTS (
                    SELECT 1
                    FROM class_students cs2
                    JOIN class_teachers ct2
                        ON ct2.class_id = cs2.class_id
                    JOIN teachers t2
                        ON t2.id = ct2.teacher_id
                    WHERE cs2.student_id = s.id
                      AND t2.user_id = $2
                )
            `;
            params.push(req.user.id);
        } else if (req.user.roles.includes("student")) {
            accessFilter = "AND s.user_id = $2";
            params.push(req.user.id);
        }

        const result = await db.query(
            `${studentQuery}
             WHERE s.id = $1
             ${accessFilter}
             GROUP BY s.id`,
            params
        );

        if (!result.rows.length) {
            throw new AppError("Student not found.", 404);
        }

        return res.json(result.rows[0]);
    }
);

// CREATE student profile
router.post(
    "/",
    authenticate,
    authorize("platform_admin", "school_admin"),
    async (req, res) => {
        const {
            name,
            email,
            status = "pending",
            school_id,
            classes_assigned = [],
        } = req.body;

        const isPlatformAdmin = req.user.roles.includes("platform_admin");

        const targetSchoolId = isPlatformAdmin
            ? Number(school_id)
            : req.user.school_id;

        if (
            typeof name !== "string" ||
            !name.trim() ||
            !isPositiveInteger(targetSchoolId)
        ) {
            throw new AppError(
                "Student name and a valid school are required.",
                400
            );
        }

        if (
            email !== undefined &&
            email !== null &&
            typeof email !== "string"
        ) {
            throw new AppError("Invalid email.", 400);
        }

        if (!VALID_STATUSES.includes(status)) {
            throw new AppError("Invalid student status.", 400);
        }

        const classIds = getClassIds(classes_assigned);
        const normalizedEmail = email?.trim() || null;

        const student = await withTransaction(async (client) => {
            const result = await client.query(
                `INSERT INTO students
                    (name, email, status, school_id)
                 VALUES ($1, $2, $3, $4)
                 RETURNING id`,
                [
                    name.trim(),
                    normalizedEmail,
                    status,
                    targetSchoolId,
                ]
            );

            const studentId = result.rows[0].id;

            await assignClasses(
                client,
                studentId,
                targetSchoolId,
                classIds
            );

            return getStudent(client, studentId);
        });

        return res.status(201).json(student);
    }
);

// UPDATE student profile
router.put(
    "/:id",
    authenticate,
    authorize("platform_admin", "school_admin"),
    async (req, res) => {
        const studentId = Number(req.params.id);

        if (!isPositiveInteger(studentId)) {
            throw new AppError("Invalid student ID.", 400);
        }

        const {
            name,
            email,
            status,
            school_id,
            classes_assigned = [],
        } = req.body;

        const isPlatformAdmin = req.user.roles.includes("platform_admin");

        const targetSchoolId = isPlatformAdmin
            ? Number(school_id)
            : req.user.school_id;

        if (
            typeof name !== "string" ||
            !name.trim() ||
            !isPositiveInteger(targetSchoolId)
        ) {
            throw new AppError(
                "Student name and a valid school are required.",
                400
            );
        }

        if (
            email !== undefined &&
            email !== null &&
            typeof email !== "string"
        ) {
            throw new AppError("Invalid email.", 400);
        }

        if (!VALID_STATUSES.includes(status)) {
            throw new AppError("Invalid student status.", 400);
        }

        const classIds = getClassIds(classes_assigned);
        const normalizedEmail = email?.trim() || null;

        const student = await withTransaction(async (client) => {
            const existing = await client.query(
                `SELECT id, school_id, user_id
                 FROM students
                 WHERE id = $1
                 ${isPlatformAdmin ? "" : "AND school_id = $2"}
                 FOR UPDATE`,
                isPlatformAdmin
                    ? [studentId]
                    : [studentId, req.user.school_id]
            );

            if (!existing.rows.length) {
                throw new AppError("Student not found.", 404);
            }

            const currentStudent = existing.rows[0];

            if (
                currentStudent.user_id &&
                currentStudent.school_id !== targetSchoolId
            ) {
                throw new AppError(
                    "Cannot move a student linked to an existing user account to another school.",
                    400
                );
            }

            await client.query(
                `UPDATE students
                 SET name = $1,
                     email = $2,
                     status = $3,
                     school_id = $4
                 WHERE id = $5`,
                [
                    name.trim(),
                    normalizedEmail,
                    status,
                    targetSchoolId,
                    studentId,
                ]
            );

            await assignClasses(
                client,
                studentId,
                targetSchoolId,
                classIds
            );

            return getStudent(client, studentId);
        });

        return res.json(student);
    }
);

module.exports = router;
