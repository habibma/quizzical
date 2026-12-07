
const authenticate = require("../middleware/authenticate");
const authorize = require("../middleware/authorize");
const AppError = require("../utils/AppError");
const express = require("express");
const db = require("../db");

const router = express.Router();

function isPositiveInteger(value) {
    return /^\d+$/.test(String(value)) && Number(value) > 0;
}

function validateSchoolData(body) {
    const { name, address, city, country, email, phone } = body;

    if (typeof name !== "string" || !name.trim()) {
        throw new AppError("School name is required.", 400);
    }

    for (const [field, value] of Object.entries({
        address,
        city,
        country,
        email,
        phone,
    })) {
        if (value !== undefined && value !== null && typeof value !== "string") {
            throw new AppError(`${field} must be a string.`, 400);
        }
    }
}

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

// GET all schools
router.get(
    "/",
    authenticate,
    authorize("platform_admin"),
    async (req, res) => {
        const result = await db.query(
            "SELECT * FROM schools ORDER BY id ASC"
        );

        return res.json(result.rows);
    }
);

// GET one school
router.get(
    "/:id",
    authenticate,
    authorize("platform_admin"),
    async (req, res) => {
        const { id } = req.params;

        if (!isPositiveInteger(id)) {
            throw new AppError("Invalid school ID.", 400);
        }

        const result = await db.query(
            "SELECT * FROM schools WHERE id = $1",
            [Number(id)]
        );

        if (!result.rows.length) {
            throw new AppError("School not found.", 404);
        }

        return res.json(result.rows[0]);
    }
);

// CREATE school, subscription, and usage limits
router.post(
    "/",
    authenticate,
    authorize("platform_admin"),
    async (req, res) => {
        validateSchoolData(req.body);

        const { name, address, city, country, email, phone } = req.body;

        const school = await withTransaction(async (client) => {
            const schoolResult = await client.query(
                `INSERT INTO schools (
                    name, address, city, country, email, phone
                )
                VALUES ($1, $2, $3, $4, $5, $6)
                RETURNING *`,
                [
                    name.trim(),
                    address?.trim() || null,
                    city?.trim() || null,
                    country?.trim() || null,
                    email?.trim() || null,
                    phone?.trim() || null,
                ]
            );

            const createdSchool = schoolResult.rows[0];

            await client.query(
                `INSERT INTO school_subscriptions (school_id)
                 VALUES ($1)`,
                [createdSchool.id]
            );

            await client.query(
                `INSERT INTO school_usage_limits (school_id)
                 VALUES ($1)`,
                [createdSchool.id]
            );

            return createdSchool;
        });

        return res.status(201).json(school);
    }
);

// UPDATE school
router.put(
    "/:id",
    authenticate,
    authorize("platform_admin"),
    async (req, res) => {
        const { id } = req.params;

        if (!isPositiveInteger(id)) {
            throw new AppError("Invalid school ID.", 400);
        }

        validateSchoolData(req.body);

        const { name, address, city, country, email, phone } = req.body;

        const result = await db.query(
            `UPDATE schools
             SET name = $1, address = $2, city = $3,
                 country = $4, email = $5, phone = $6
             WHERE id = $7
             RETURNING *`,
            [
                name.trim(),
                address?.trim() || null,
                city?.trim() || null,
                country?.trim() || null,
                email?.trim() || null,
                phone?.trim() || null,
                Number(id),
            ]
        );

        if (!result.rows.length) {
            throw new AppError("School not found.", 404);
        }

        return res.json(result.rows[0]);
    }
);

// DELETE school
router.delete(
    "/:id",
    authenticate,
    authorize("platform_admin"),
    async (req, res) => {
        const { id } = req.params;

        if (!isPositiveInteger(id)) {
            throw new AppError("Invalid school ID.", 400);
        }

        let result;

        try {
            result = await db.query(
                "DELETE FROM schools WHERE id = $1 RETURNING id",
                [Number(id)]
            );
        } catch (error) {
            if (error.code === "23503") {
                throw new AppError(
                    "Cannot delete this school because related records exist.",
                    409
                );
            }

            throw error;
        }

        if (!result.rows.length) {
            throw new AppError("School not found.", 404);
        }

        return res.json({
            message: "School deleted successfully.",
        });
    }
);

module.exports = router;
