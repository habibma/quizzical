
const authenticate = require("../middleware/authenticate");
const authorize = require("../middleware/authorize");
const AppError = require("../utils/AppError");
const express = require("express");
const pool = require("../db");

const {
    fetchCategories,
    fetchQuestions,
    normalizeConnectionTest,
    normalizeSource,
    testEndpoint,
} = require("../services/apiSourceProvider");

const {
    getApiSourceRow,
    toApiSource,
    toProviderSource,
    upsertCategories,
} = require("../services/apiSourceStore");

const router = express.Router();

function parseId(value) {
    const id = Number(value);

    if (!Number.isSafeInteger(id) || id < 1) {
        throw new AppError("API source ID must be a positive integer.", 400);
    }

    return id;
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
            console.error("Transaction rollback failed:", rollbackError);
        }

        throw error;
    } finally {
        client.release();
    }
}

function normalizeImportedCategories(input) {
    if (!Array.isArray(input) || input.length > 500) {
        throw new AppError(
            "Categories must be an array containing at most 500 entries.",
            400
        );
    }

    return input.map((category) => {
        if (
            !category ||
            typeof category !== "object" ||
            Array.isArray(category)
        ) {
            throw new AppError("Each category must be an object.", 400);
        }

        const name = String(
            category.name ||
            category.apiName ||
            category.displayName ||
            ""
        ).trim();

        const externalId = String(
            category.externalId ??
            category.external_id ??
            category.id ??
            name
        ).trim();

        const displayName = String(category.displayName || name).trim();
        const color = String(category.color || "#6366f1");
        const enabled = category.enabled ?? category.is_active ?? true;
        const displayOrder = Number(category.displayOrder ?? 0);

        if (!name || !externalId || !displayName) {
            throw new AppError(
                "Each category needs a source name, external ID, and display name.",
                400
            );
        }

        if (typeof enabled !== "boolean") {
            throw new AppError(
                `Category "${displayName}" enabled status must be a boolean.`,
                400
            );
        }

        if (!/^#[0-9a-fA-F]{6}$/.test(color)) {
            throw new AppError(
                `Category "${displayName}" has an invalid color.`,
                400
            );
        }

        if (!Number.isSafeInteger(displayOrder) || displayOrder < 0) {
            throw new AppError(
                `Category "${displayName}" has an invalid display order.`,
                400
            );
        }

        return {
            name,
            externalId,
            displayName,
            isActive: enabled,
            icon: String(category.icon || " ").slice(0, 16),
            color,
            displayOrder,
        };
    });
}

async function saveApiSource(input, id = null) {
    const source = normalizeSource(input);

    if (source.isDefault && !source.isActive) {
        throw new AppError(
            "An inactive API source cannot be the default.",
            400
        );
    }

    const existing = id !== null ? await getApiSourceRow(id) : null;

    if (existing && existing.name !== source.name) {
        throw new AppError(
            "The stable API source name cannot be changed.",
            400
        );
    }

    const categories = await fetchCategories(source);

    return withTransaction(async (client) => {
        // Serialize API source changes to protect the single-default rule.
        await client.query(
            "LOCK TABLE api_sources IN SHARE ROW EXCLUSIVE MODE"
        );

        const { rows: defaults } = await client.query(
            `SELECT id
             FROM api_sources
             WHERE is_default = TRUE
               AND ($1::INTEGER IS NULL OR id <> $1)
             LIMIT 1
             FOR UPDATE`,
            [id]
        );

        const isDefault = source.isActive && (
            source.isDefault ||
            (id === null && defaults.length === 0)
        );

        if (isDefault) {
            await client.query(
                "UPDATE api_sources SET is_default = FALSE WHERE is_default = TRUE"
            );
        }

        const values = [
            source.name,
            source.displayName,
            source.description,
            source.provider,
            source.baseUrl,
            source.version,
            source.authentication,
            JSON.stringify(source.authDetails),
            JSON.stringify(source.endpoints),
            source.isActive,
            source.availableToTeachers,
            isDefault,
        ];

        const result = id === null
            ? await client.query(
                `INSERT INTO api_sources (
                    name, display_name, description, provider, base_url,
                    version, authentication, auth_details, endpoints,
                    is_active, available_to_teachers, is_default
                )
                VALUES (
                    $1, $2, $3, $4, $5, $6, $7,
                    $8::jsonb, $9::jsonb, $10, $11, $12
                )
                RETURNING *`,
                values
            )
            : await client.query(
                `UPDATE api_sources
                 SET display_name = $2,
                     description = $3,
                     provider = $4,
                     base_url = $5,
                     version = $6,
                     authentication = $7,
                     auth_details = $8::jsonb,
                     endpoints = $9::jsonb,
                     is_active = $10,
                     available_to_teachers = $11,
                     is_default = $12,
                     updated_at = CURRENT_TIMESTAMP
                 WHERE id = $13
                 RETURNING *`,
                [...values.slice(1), id]
            );

        const savedSource = result.rows[0];

        await upsertCategories(client, savedSource.id, categories);

        // If the previous default was unset or deactivated, promote another active source.
        if (existing?.is_default && !isDefault) {
            await client.query(
                `UPDATE api_sources
                 SET is_default = TRUE
                 WHERE id = (
                     SELECT id
                     FROM api_sources
                     WHERE is_active = TRUE
                       AND id <> $1
                     ORDER BY id ASC
                     LIMIT 1
                 )`,
                [savedSource.id]
            );
        }

        return toApiSource(savedSource);
    });
}

// GET all API sources - platform admin only
router.get(
    "/",
    authenticate,
    authorize("platform_admin"),
    async (req, res) => {
        const { rows } = await pool.query(
            "SELECT * FROM api_sources ORDER BY id ASC"
        );

        return res.json(rows.map(toApiSource));
    }
);

// Test a new API source configuration - platform admin only
router.post(
    "/test",
    authenticate,
    authorize("platform_admin"),
    async (req, res) => {
        const body = req.body ?? {};
        const connection = normalizeConnectionTest(body, body.endpoint);

        await testEndpoint(connection);

        return res.json({ connected: true });
    }
);

// CREATE API source - platform admin only
router.post(
    "/",
    authenticate,
    authorize("platform_admin"),
    async (req, res) => {
        const apiSource = await saveApiSource(req.body ?? {});

        return res.status(201).json(apiSource);
    }
);

// Test an existing API source - platform admin only
router.post(
    "/:id/test",
    authenticate,
    authorize("platform_admin"),
    async (req, res) => {
        const id = parseId(req.params.id);
        const source = toProviderSource(await getApiSourceRow(id));

        await fetchCategories(source);

        return res.json({ connected: true });
    }
);

// Sync categories from the provider - platform admin only
router.post(
    "/:id/sync-categories",
    authenticate,
    authorize("platform_admin"),
    async (req, res) => {
        const id = parseId(req.params.id);
        const source = toProviderSource(await getApiSourceRow(id));
        const categories = await fetchCategories(source);

        await withTransaction(async (client) => {
            await upsertCategories(client, id, categories);

            await client.query(
                `UPDATE categories
                 SET is_available = FALSE,
                     updated_at = CURRENT_TIMESTAMP
                 WHERE api_source_id = $1
                   AND external_id <> ALL($2::TEXT[])`,
                [id, categories.map((category) => category.externalId)]
            );
        });

        return res.json({ synced: categories.length });
    }
);

// Import categories manually - platform admin only
router.post(
    "/:id/categories/import",
    authenticate,
    authorize("platform_admin"),
    async (req, res) => {
        const id = parseId(req.params.id);

        await getApiSourceRow(id);

        const categories = normalizeImportedCategories(
            req.body?.categories
        );

        await withTransaction(async (client) => {
            for (const category of categories) {
                await client.query(
                    `INSERT INTO categories (
                        api_source_id, external_id, name, display_name,
                        is_active, icon, color, display_order
                    )
                    VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
                    ON CONFLICT (api_source_id, external_id)
                    DO UPDATE SET
                        name = EXCLUDED.name,
                        display_name = EXCLUDED.display_name,
                        is_active = EXCLUDED.is_active,
                        is_available = TRUE,
                        icon = EXCLUDED.icon,
                        color = EXCLUDED.color,
                        display_order = EXCLUDED.display_order,
                        updated_at = CURRENT_TIMESTAMP`,
                    [
                        id,
                        category.externalId,
                        category.name,
                        category.displayName,
                        category.isActive,
                        category.icon,
                        category.color,
                        category.displayOrder,
                    ]
                );
            }
        });

        return res.json({ imported: categories.length });
    }
);

// UPDATE API source - platform admin only
router.put(
    "/:id",
    authenticate,
    authorize("platform_admin"),
    async (req, res) => {
        const id = parseId(req.params.id);
        const apiSource = await saveApiSource(req.body ?? {}, id);

        return res.json(apiSource);
    }
);

// DELETE API source - platform admin only
router.delete(
    "/:id",
    authenticate,
    authorize("platform_admin"),
    async (req, res) => {
        const id = parseId(req.params.id);

        const sources = await withTransaction(async (client) => {
            await client.query(
                "LOCK TABLE api_sources IN SHARE ROW EXCLUSIVE MODE"
            );

            const deleted = await client.query(
                `DELETE FROM api_sources
                 WHERE id = $1
                 RETURNING is_default`,
                [id]
            );

            if (!deleted.rowCount) {
                throw new AppError("API source not found.", 404);
            }

            if (deleted.rows[0].is_default) {
                await client.query(
                    `UPDATE api_sources
                     SET is_default = TRUE
                     WHERE id = (
                         SELECT id
                         FROM api_sources
                         WHERE is_active = TRUE
                         ORDER BY id ASC
                         LIMIT 1
                     )`
                );
            }

            const { rows } = await client.query(
                "SELECT * FROM api_sources ORDER BY id ASC"
            );

            return rows.map(toApiSource);
        });

        return res.json(sources);
    }
);

// Generate questions - teachers only
router.post(
    "/:id/questions",
    authenticate,
    authorize("teacher"),
    async (req, res) => {
        const id = parseId(req.params.id);
        const body = req.body ?? {};

        const { rows } = await pool.query(
            `SELECT *
             FROM api_sources
             WHERE id = $1
               AND is_active = TRUE
               AND available_to_teachers = TRUE`,
            [id]
        );

        if (!rows[0]) {
            throw new AppError(
                "Active API source not found or unavailable to teachers.",
                404
            );
        }

        const source = toProviderSource(rows[0]);

        const amount = Number(body.amount ?? 10);
        const difficulty = String(body.difficulty || "any");
        const type = String(body.type || "any");

        if (!Number.isInteger(amount) || amount < 1 || amount > 50) {
            throw new AppError(
                "Question amount must be between 1 and 50.",
                400
            );
        }

        if (!["any", "easy", "medium", "hard"].includes(difficulty)) {
            throw new AppError("Invalid question difficulty.", 400);
        }

        if (!["any", "multiple", "boolean"].includes(type)) {
            throw new AppError("Invalid question type.", 400);
        }

        let category;

        if (body.categoryId !== undefined && body.categoryId !== "any") {
            const categoryId = parseId(body.categoryId);

            const result = await pool.query(
                `SELECT *
                 FROM categories
                 WHERE id = $1
                   AND api_source_id = $2
                   AND is_available = TRUE
                   AND is_active = TRUE`,
                [categoryId, id]
            );

            if (!result.rows[0]) {
                throw new AppError(
                    "Category not found or unavailable for this API source.",
                    404
                );
            }

            category = result.rows[0];
        } else {
            category = { external_id: undefined };
        }

        const questions = await fetchQuestions(source, category, {
            amount,
            difficulty,
            type,
        });

        return res.json(questions);
    }
);

module.exports = router;
