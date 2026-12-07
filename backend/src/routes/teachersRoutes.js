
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

const teacherQuery = `
    SELECT
        t.id,
        t.name,
        t.email,
        t.status,
        t.school_id,
        t.user_id,
        COALESCE(
            json_agg(
                DISTINCT jsonb_build_object('id', c.id, 'name', c.name)
            ) FILTER (WHERE c.id IS NOT NULL),
            '[]'::json
        ) AS classes_assigned
    FROM teachers t
    LEFT JOIN class_teachers ct ON ct.teacher_id = t.id
    LEFT JOIN classes c ON c.id = ct.class_id
`;

const assignClasses = async (
    client,
    teacherId,
    schoolId,
    classes
) => {
    const classIds = getClassIds(classes);

    await client.query(
        "DELETE FROM class_teachers WHERE teacher_id = $1",
        [teacherId]
    );

    for (const classId of classIds) {
        const result = await client.query(
            `INSERT INTO class_teachers (class_id, teacher_id)
             SELECT $1, $2
             WHERE EXISTS (
                 SELECT 1
                 FROM classes
                 WHERE id = $1
                   AND school_id = $3
             )`,
            [classId, teacherId, schoolId]
        );

        if (!result.rowCount) {
            throw new AppError("Invalid class for this school.", 400);
        }
    }
};

const getTeacher = async (id) => {
    const result = await db.query(
        `${teacherQuery}
         WHERE t.id = $1
         GROUP BY t.id`,
        [id]
    );

    return result.rows[0];
};

// GET all teachers
router.get(
    "/",
    authenticate,
    authorize("platform_admin", "school_admin", "teacher"),
    async (req, res) => {
        let accessFilter = "";
        let params = [];

        if (req.user.roles.includes("platform_admin")) {
            if (req.query.school_id !== undefined) {
                if (!isPositiveInteger(req.query.school_id)) {
                    throw new AppError("Invalid school_id.", 400);
                }

                accessFilter = "WHERE t.school_id = $1";
                params = [Number(req.query.school_id)];
            }
        } else if (req.user.roles.includes("school_admin")) {
            accessFilter = "WHERE t.school_id = $1";
            params = [req.user.school_id];
        } else if (req.user.roles.includes("teacher")) {
            accessFilter = `
                WHERE (
                    t.user_id = $1
                    OR EXISTS (
                        SELECT 1
                        FROM class_teachers ct1
                        JOIN class_teachers ct2
                            ON ct2.class_id = ct1.class_id
                        JOIN teachers own_teacher
                            ON own_teacher.id = ct1.teacher_id
                        WHERE own_teacher.user_id = $1
                          AND ct2.teacher_id = t.id
                    )
                )
            `;
            params = [req.user.id];
        }

        const result = await db.query(
            `${teacherQuery}
             ${accessFilter}
             GROUP BY t.id
             ORDER BY t.id ASC`,
            params
        );

        return res.json(result.rows);
    }
);

// GET teacher by ID
router.get(
    "/:id",
    authenticate,
    authorize("platform_admin", "school_admin", "teacher"),
    async (req, res) => {
        const teacherId = Number(req.params.id);

        if (!isPositiveInteger(teacherId)) {
            throw new AppError("Invalid teacher ID.", 400);
        }

        let accessFilter = "";
        const params = [teacherId];

        if (req.user.roles.includes("school_admin")) {
            accessFilter = "AND t.school_id = $2";
            params.push(req.user.school_id);
        } else if (req.user.roles.includes("teacher")) {
            accessFilter = `
                AND (
                    t.user_id = $2
                    OR EXISTS (
                        SELECT 1
                        FROM class_teachers ct1
                        JOIN class_teachers ct2
                            ON ct2.class_id = ct1.class_id
                        JOIN teachers own_teacher
                            ON own_teacher.id = ct1.teacher_id
                        WHERE own_teacher.user_id = $2
                          AND ct2.teacher_id = t.id
                    )
                )
            `;
            params.push(req.user.id);
        }

        const result = await db.query(
            `${teacherQuery}
             WHERE t.id = $1
             ${accessFilter}
             GROUP BY t.id`,
            params
        );

        if (!result.rows.length) {
            throw new AppError("Teacher not found.", 404);
        }

        return res.json(result.rows[0]);
    }
);

// CREATE teacher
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
            typeof email !== "string" ||
            !email.trim() ||
            !isPositiveInteger(targetSchoolId)
        ) {
            throw new AppError(
                "Name, email, and a valid school are required.",
                400
            );
        }

        if (!VALID_STATUSES.includes(status)) {
            throw new AppError("Invalid teacher status.", 400);
        }

        const classIds = getClassIds(classes_assigned);

        const teacher = await withTransaction(async (client) => {
            const result = await client.query(
                `INSERT INTO teachers
                    (name, email, status, school_id)
                 VALUES ($1, $2, $3, $4)
                 RETURNING id`,
                [
                    name.trim(),
                    email.trim().toLowerCase(),
                    status,
                    targetSchoolId,
                ]
            );

            const teacherId = result.rows[0].id;

            await assignClasses(
                client,
                teacherId,
                targetSchoolId,
                classIds
            );

            const teacherResult = await client.query(
                `${teacherQuery}
                 WHERE t.id = $1
                 GROUP BY t.id`,
                [teacherId]
            );

            return teacherResult.rows[0];
        });

        return res.status(201).json(teacher);
    }
);

// UPDATE teacher
router.put(
    "/:id",
    authenticate,
    authorize("platform_admin", "school_admin"),
    async (req, res) => {
        const teacherId = Number(req.params.id);

        if (!isPositiveInteger(teacherId)) {
            throw new AppError("Invalid teacher ID.", 400);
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
            typeof email !== "string" ||
            !email.trim() ||
            !isPositiveInteger(targetSchoolId)
        ) {
            throw new AppError(
                "Name, email, and a valid school are required.",
                400
            );
        }

        if (!VALID_STATUSES.includes(status)) {
            throw new AppError("Invalid teacher status.", 400);
        }

        const classIds = getClassIds(classes_assigned);

        const teacher = await withTransaction(async (client) => {
            const existing = await client.query(
                `SELECT id, school_id, user_id
                 FROM teachers
                 WHERE id = $1
                 ${isPlatformAdmin ? "" : "AND school_id = $2"}
                 FOR UPDATE`,
                isPlatformAdmin
                    ? [teacherId]
                    : [teacherId, req.user.school_id]
            );

            if (!existing.rows.length) {
                throw new AppError("Teacher not found.", 404);
            }

            const currentTeacher = existing.rows[0];

            if (
                currentTeacher.user_id &&
                currentTeacher.school_id !== targetSchoolId
            ) {
                throw new AppError(
                    "Cannot move a teacher linked to an existing user account to another school.",
                    400
                );
            }

            await client.query(
                `UPDATE teachers
                 SET name = $1,
                     email = $2,
                     status = $3,
                     school_id = $4
                 WHERE id = $5`,
                [
                    name.trim(),
                    email.trim().toLowerCase(),
                    status,
                    targetSchoolId,
                    teacherId,
                ]
            );

            await assignClasses(
                client,
                teacherId,
                targetSchoolId,
                classIds
            );

            const teacherResult = await client.query(
                `${teacherQuery}
                 WHERE t.id = $1
                 GROUP BY t.id`,
                [teacherId]
            );

            return teacherResult.rows[0];
        });

        return res.json(teacher);
    }
);

module.exports = router;
