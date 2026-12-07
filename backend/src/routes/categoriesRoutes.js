
const authenticate = require("../middleware/authenticate");
const authorize = require("../middleware/authorize");
const AppError = require("../utils/AppError");
const express = require("express");
const pool = require("../db");

const router = express.Router();

function parseId(value, label = "Category ID") {
    if (
        (typeof value !== "number" && typeof value !== "string") ||
        !/^[1-9]\d*$/.test(String(value))
    ) {
        throw new AppError(
            `${label} must be a positive integer.`,
            400
        );
    }

    const id = Number(value);

    if (!Number.isSafeInteger(id)) {
        throw new AppError(
            `${label} must be a positive integer.`,
            400
        );
    }

    return id;
}

function toCategory(row) {
    return {
        id: row.id,
        apiSourceId: row.api_source_id,
        externalId: row.external_id,
        name: row.name,
        apiName: row.name,
        displayName: row.display_name,
        enabled: row.is_active,
        available: row.is_available,
        icon: row.icon,
        color: row.color,
        displayOrder: row.display_order,
        sourceName: row.source_name,
        sourceDisplayName: row.source_display_name,
    };
}

async function withTransaction(callback) {
    const client = await pool.connect();

    try {
        await client.query("BEGIN");

        const result = await callback(client);

        await client.query("COMMIT");

        return result;
    } catch (error) {
        try {
            await client.query("ROLLBACK");
        } catch (rollbackError) {
            console.error("Category transaction rollback failed:", rollbackError);
        }

        throw error;
    } finally {
        client.release();
    }
}

const categorySelect = `
    SELECT
        c.*,
        s.name AS source_name,
        s.display_name AS source_display_name
    FROM categories c
    JOIN api_sources s ON s.id = c.api_source_id
`;

// Public: categories available for quiz generation.
router.get("/active", async (req, res) => {
    const { rows } = await pool.query(
        `${categorySelect}
         WHERE c.is_active = TRUE
           AND c.is_available = TRUE
           AND s.is_active = TRUE
           AND s.available_to_teachers = TRUE
         ORDER BY s.id ASC, c.display_order ASC, c.id ASC`
    );

    return res.json(rows.map(toCategory));
});

// Platform admin: retrieve all categories.
router.get(
    "/",
    authenticate,
    authorize("platform_admin"),
    async (req, res) => {
        const values = [];
        let where = "";

        if (req.query.api_source_id !== undefined) {
            values.push(
                parseId(req.query.api_source_id, "API source ID")
            );
            where = "WHERE c.api_source_id = $1";
        }

        const { rows } = await pool.query(
            `${categorySelect}
             ${where}
             ORDER BY c.api_source_id ASC, c.display_order ASC, c.id ASC`,
            values
        );

        return res.json(rows.map(toCategory));
    }
);

// Platform admin: enable or disable multiple categories.
router.patch(
    "/bulk",
    authenticate,
    authorize("platform_admin"),
    async (req, res) => {
        const body = req.body ?? {};

        if (!Array.isArray(body.categoryIds) || !body.categoryIds.length) {
            throw new AppError(
                "Provide at least one category ID.",
                400
            );
        }

        if (typeof body.enabled !== "boolean") {
            throw new AppError(
                "Enabled must be a boolean.",
                400
            );
        }

        const categoryIds = [
            ...new Set(body.categoryIds.map((id) => parseId(id))),
        ];

        const updatedRows = await withTransaction(async (client) => {
            const { rows } = await client.query(
                `SELECT id
                 FROM categories
                 WHERE id = ANY($1::INTEGER[])
                 FOR UPDATE`,
                [categoryIds]
            );

            if (rows.length !== categoryIds.length) {
                throw new AppError(
                    "One or more categories were not found.",
                    404
                );
            }

            const result = await client.query(
                `UPDATE categories
                 SET is_active = $2,
                     updated_at = CURRENT_TIMESTAMP
                 WHERE id = ANY($1::INTEGER[])
                 RETURNING id, is_active`,
                [categoryIds, body.enabled]
            );

            return result.rows;
        });

        return res.json(
            updatedRows.map((row) => ({
                id: row.id,
                enabled: row.is_active,
            }))
        );
    }
);

// Platform admin: update one category.
router.patch(
    "/:id",
    authenticate,
    authorize("platform_admin"),
    async (req, res) => {
        const id = parseId(req.params.id);
        const updates = req.body ?? {};

        if (
            updates === null ||
            typeof updates !== "object" ||
            Array.isArray(updates)
        ) {
            throw new AppError("Request body must be an object.", 400);
        }

        let displayName;
        let icon;
        let color;
        let displayOrder;

        if (updates.displayName !== undefined) {
            if (
                typeof updates.displayName !== "string" ||
                !updates.displayName.trim()
            ) {
                throw new AppError(
                    "Category display name must be a non-empty string.",
                    400
                );
            }

            displayName = updates.displayName.trim();
        }

        if (updates.icon !== undefined) {
            if (typeof updates.icon !== "string") {
                throw new AppError(
                    "Category icon must be a string.",
                    400
                );
            }

            icon = updates.icon.slice(0, 16);
        }

        if (updates.color !== undefined) {
            if (
                typeof updates.color !== "string" ||
                !/^#[0-9a-fA-F]{6}$/.test(updates.color)
            ) {
                throw new AppError(
                    "Category color must be a six-digit hex value.",
                    400
                );
            }

            color = updates.color;
        }

        if (updates.displayOrder !== undefined) {
            displayOrder = updates.displayOrder;

            if (
                !Number.isSafeInteger(displayOrder) ||
                displayOrder < 0
            ) {
                throw new AppError(
                    "Category display order must be a non-negative integer.",
                    400
                );
            }
        }

        if (
            updates.enabled !== undefined &&
            typeof updates.enabled !== "boolean"
        ) {
            throw new AppError(
                "Category enabled status must be a boolean.",
                400
            );
        }

        if (
            displayName === undefined &&
            icon === undefined &&
            color === undefined &&
            displayOrder === undefined &&
            updates.enabled === undefined
        ) {
            throw new AppError(
                "At least one category field must be provided.",
                400
            );
        }

        const { rows } = await pool.query(
            `UPDATE categories c
             SET display_name = COALESCE($2, c.display_name),
                 icon = COALESCE($3, c.icon),
                 color = COALESCE($4, c.color),
                 display_order = COALESCE($5, c.display_order),
                 is_active = COALESCE($6, c.is_active),
                 updated_at = CURRENT_TIMESTAMP
             WHERE c.id = $1
             RETURNING c.*,
                 (
                     SELECT s.name
                     FROM api_sources s
                     WHERE s.id = c.api_source_id
                 ) AS source_name,
                 (
                     SELECT s.display_name
                     FROM api_sources s
                     WHERE s.id = c.api_source_id
                 ) AS source_display_name`,
            [
                id,
                displayName ?? null,
                icon ?? null,
                color ?? null,
                displayOrder ?? null,
                updates.enabled ?? null,
            ]
        );

        if (!rows.length) {
            throw new AppError("Category not found.", 404);
        }

        return res.json(toCategory(rows[0]));
    }
);

module.exports = router;
