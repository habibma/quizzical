
const authenticate = require("../middleware/authenticate");
const authorize = require("../middleware/authorize");
const AppError = require("../utils/AppError");
const express = require("express");
const bcrypt = require("bcrypt");
const db = require("../db");

const router = express.Router();

const validStatuses = ["active", "invited", "pending", "suspended"];

const isPositiveInteger = (value) => {
    const number = Number(value);

    return (
        /^\d+$/.test(String(value)) &&
        Number.isSafeInteger(number) &&
        number > 0
    );
};

// Transaction helper
async function withTransaction(callback) {
    const client = await db.connect();

    try {
        await client.query("BEGIN");

        const result = await callback(client);

        await client.query("COMMIT");

        return result;
    } catch (error) {
        try {
            await client.query("ROLLBACK");
        } catch (rollbackError) {
            console.error("Transaction rollback failed:", rollbackError);
        }

        throw error;
    } finally {
        client.release();
    }
}

const userQuery = `
    SELECT
        u.id,
        u.school_id,
        u.name,
        u.email,
        u.status,
        u.created_at,
        COALESCE(
            json_agg(ur.role ORDER BY ur.role)
                FILTER (WHERE ur.role IS NOT NULL),
            '[]'::json
        ) AS roles
    FROM users u
`;

// GET all users
router.get(
    "/",
    authenticate,
    authorize("platform_admin", "school_admin"),
    async (req, res) => {
        let schoolFilter = "";
        let values = [];

        if (req.user.roles.includes("school_admin")) {
            schoolFilter = "WHERE u.school_id = $1";
            values = [req.user.school_id];
        } else if (req.query.school_id !== undefined) {
            if (!isPositiveInteger(req.query.school_id)) {
                throw new AppError("Invalid school_id.", 400);
            }

            schoolFilter = "WHERE u.school_id = $1";
            values = [Number(req.query.school_id)];
        }

        const result = await db.query(
            `${userQuery}
             LEFT JOIN user_roles ur ON ur.user_id = u.id
             ${schoolFilter}
             GROUP BY u.id
             ORDER BY u.id`,
            values
        );

        return res.json(result.rows);
    }
);

// GET user by ID
router.get(
    "/:id",
    authenticate,
    authorize("platform_admin", "school_admin"),
    async (req, res) => {
        if (!isPositiveInteger(req.params.id)) {
            throw new AppError("Invalid user ID.", 400);
        }

        const userId = Number(req.params.id);
        const isPlatformAdmin =
            req.user.roles.includes("platform_admin");

        const values = isPlatformAdmin
            ? [userId]
            : [userId, req.user.school_id];

        const schoolFilter = isPlatformAdmin
            ? ""
            : "AND u.school_id = $2";

        const result = await db.query(
            `${userQuery}
             LEFT JOIN user_roles ur ON ur.user_id = u.id
             WHERE u.id = $1
             ${schoolFilter}
             GROUP BY u.id`,
            values
        );

        if (!result.rows.length) {
            throw new AppError("User not found.", 404);
        }

        return res.json(result.rows[0]);
    }
);

// POST create user
router.post(
    "/",
    authenticate,
    authorize("platform_admin", "school_admin"),
    async (req, res) => {
        const {
            school_id,
            name,
            email,
            password,
            roles,
            status = "active",
        } = req.body;

        const isPlatformAdmin =
            req.user.roles.includes("platform_admin");

        const allowedRoles = isPlatformAdmin
            ? ["school_admin"]
            : ["teacher", "student"];

        if (
            typeof name !== "string" ||
            !name.trim() ||
            typeof email !== "string" ||
            !email.trim() ||
            typeof password !== "string" ||
            password.length < 8
        ) {
            throw new AppError(
                "Name, email, and a password of at least 8 characters are required.",
                400
            );
        }

        if (
            !Array.isArray(roles) ||
            roles.length === 0 ||
            roles.some((role) => !allowedRoles.includes(role)) ||
            new Set(roles).size !== roles.length
        ) {
            throw new AppError(
                "You cannot assign the requested roles.",
                403
            );
        }

        if (!validStatuses.includes(status)) {
            throw new AppError("Invalid user status.", 400);
        }

        const targetSchoolId = isPlatformAdmin
            ? Number(school_id)
            : req.user.school_id;

        if (!isPositiveInteger(targetSchoolId)) {
            throw new AppError(
                "A valid school_id is required.",
                400
            );
        }

        const passwordHash = await bcrypt.hash(password, 12);

        const user = await withTransaction(async (client) => {
            const created = await client.query(
                `INSERT INTO users (
                    school_id, name, email, password_hash, status
                )
                VALUES ($1, $2, $3, $4, $5)
                RETURNING id, school_id, name, email, status, created_at`,
                [
                    targetSchoolId,
                    name.trim(),
                    email.trim().toLowerCase(),
                    passwordHash,
                    status,
                ]
            );

            const newUser = created.rows[0];

            for (const role of roles) {
                await client.query(
                    `INSERT INTO user_roles (user_id, role)
                     VALUES ($1, $2)`,
                    [newUser.id, role]
                );
            }

            return {
                ...newUser,
                roles,
            };
        });

        return res.status(201).json(user);
    }
);

// PUT update user details
// Roles cannot be changed through this endpoint.
router.put(
    "/:id",
    authenticate,
    authorize("platform_admin", "school_admin"),
    async (req, res) => {
        if (!isPositiveInteger(req.params.id)) {
            throw new AppError("Invalid user ID.", 400);
        }

        const userId = Number(req.params.id);

        const {
            name,
            email,
            school_id,
            status,
            roles,
            password,
        } = req.body;

        const isPlatformAdmin =
            req.user.roles.includes("platform_admin");

        if (
            typeof name !== "string" ||
            !name.trim() ||
            typeof email !== "string" ||
            !email.trim() ||
            !validStatuses.includes(status)
        ) {
            throw new AppError("Invalid user details.", 400);
        }

        if (
            password !== undefined &&
            (typeof password !== "string" || password.length < 8)
        ) {
            throw new AppError(
                "Password must contain at least 8 characters.",
                400
            );
        }

        if (roles !== undefined) {
            throw new AppError(
                "User roles cannot be changed through this endpoint.",
                400
            );
        }

        const targetSchoolId = isPlatformAdmin
            ? Number(school_id)
            : req.user.school_id;

        if (!isPositiveInteger(targetSchoolId)) {
            throw new AppError(
                "A valid school_id is required.",
                400
            );
        }

        const updatedUser = await withTransaction(async (client) => {
            const values = isPlatformAdmin
                ? [userId]
                : [userId, req.user.school_id];

            const schoolCondition = isPlatformAdmin
                ? ""
                : "AND school_id = $2";

            const existing = await client.query(
                `SELECT id, school_id
                 FROM users
                 WHERE id = $1
                 ${schoolCondition}
                 FOR UPDATE`,
                values
            );

            if (!existing.rows.length) {
                throw new AppError("User not found.", 404);
            }

            const existingUser = existing.rows[0];

            const roleResult = await client.query(
                `SELECT role
                 FROM user_roles
                 WHERE user_id = $1`,
                [userId]
            );

            const existingRoles = roleResult.rows.map(
                (row) => row.role
            );

            const allowedRoles = isPlatformAdmin
                ? ["school_admin"]
                : ["teacher", "student"];

            if (
                existingRoles.length === 0 ||
                existingRoles.some(
                    (role) => !allowedRoles.includes(role)
                )
            ) {
                throw new AppError(
                    "You cannot manage this user's account.",
                    403
                );
            }

            if (
                isPlatformAdmin &&
                targetSchoolId !== existingUser.school_id
            ) {
                const linkedRecords = await client.query(
                    `SELECT
                        EXISTS (
                            SELECT 1 FROM teachers WHERE user_id = $1
                        ) AS is_teacher,
                        EXISTS (
                            SELECT 1 FROM students WHERE user_id = $1
                        ) AS is_student`,
                    [userId]
                );

                const { is_teacher, is_student } =
                    linkedRecords.rows[0];

                if (is_teacher || is_student) {
                    throw new AppError(
                        "Cannot change the school of a user linked to a teacher or student record.",
                        409
                    );
                }
            }

            const updateValues = [
                name.trim(),
                email.trim().toLowerCase(),
                targetSchoolId,
                status,
                userId,
            ];

            let passwordSql = "";

            if (password !== undefined) {
                const passwordHash = await bcrypt.hash(
                    password,
                    12
                );

                updateValues.push(passwordHash);
                passwordSql =
                    `, password_hash = $${updateValues.length}`;
            }

            const updated = await client.query(
                `UPDATE users
                 SET name = $1,
                     email = $2,
                     school_id = $3,
                     status = $4
                     ${passwordSql}
                 WHERE id = $5
                 RETURNING id, school_id, name, email, status, created_at`,
                updateValues
            );

            return {
                ...updated.rows[0],
                roles: existingRoles,
            };
        });

        return res.json(updatedUser);
    }
);

// PATCH change user status
// Supports suspension and reactivation without deleting records.
router.patch(
    "/:id/status",
    authenticate,
    authorize("platform_admin", "school_admin"),
    async (req, res) => {
        if (!isPositiveInteger(req.params.id)) {
            throw new AppError("Invalid user ID.", 400);
        }

        const userId = Number(req.params.id);
        const { status } = req.body;

        if (!["active", "suspended"].includes(status)) {
            throw new AppError(
                "Status must be either active or suspended.",
                400
            );
        }

        if (userId === req.user.id && status === "suspended") {
            throw new AppError(
                "You cannot suspend your own account.",
                403
            );
        }

        const isPlatformAdmin =
            req.user.roles.includes("platform_admin");

        const updatedUser = await withTransaction(async (client) => {
            const values = isPlatformAdmin
                ? [userId]
                : [userId, req.user.school_id];

            const schoolCondition = isPlatformAdmin
                ? ""
                : "AND school_id = $2";

            const existing = await client.query(
                `SELECT id
                 FROM users
                 WHERE id = $1
                 ${schoolCondition}
                 FOR UPDATE`,
                values
            );

            if (!existing.rows.length) {
                throw new AppError("User not found.", 404);
            }

            const roleResult = await client.query(
                `SELECT role
                 FROM user_roles
                 WHERE user_id = $1`,
                [userId]
            );

            const existingRoles = roleResult.rows.map(
                (row) => row.role
            );

            const allowedRoles = isPlatformAdmin
                ? ["school_admin"]
                : ["teacher", "student"];

            if (
                existingRoles.length === 0 ||
                existingRoles.some(
                    (role) => !allowedRoles.includes(role)
                )
            ) {
                throw new AppError(
                    "You cannot manage this user's account.",
                    403
                );
            }

            const updated = await client.query(
                `UPDATE users
                 SET status = $1
                 WHERE id = $2
                 RETURNING id, school_id, name, email, status, created_at`,
                [status, userId]
            );

            return {
                ...updated.rows[0],
                roles: existingRoles,
            };
        });

        return res.json(updatedUser);
    }
);

module.exports = router;
