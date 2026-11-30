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

const parseId = (value) => {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw Object.assign(new Error("API source ID must be a positive integer."), { status: 400 });
  }
  return id;
};

const saveApiSource = async (input, id = null) => {
  const source = normalizeSource(input);
  if (source.isDefault && !source.isActive) {
    throw Object.assign(new Error("An inactive API source cannot be the default."), { status: 400 });
  }
  if (id !== null) {
    const existing = await getApiSourceRow(id);
    if (existing.name !== source.name) {
      throw Object.assign(new Error("The stable API source name cannot be changed."), { status: 400 });
    }
  }

  const categories = await fetchCategories(source);
  const client = await pool.connect();
  let inTransaction = false;

  try {
    await client.query("BEGIN");
    inTransaction = true;

    const { rows: defaults } = await client.query(
      `SELECT id
       FROM api_sources
       WHERE is_default = TRUE AND ($1::INTEGER IS NULL OR id <> $1)
       LIMIT 1
       FOR UPDATE`,
      [id]
    );
    const isDefault = source.isActive && (
      source.isDefault || (id === null && defaults.length === 0)
    );

    if (isDefault) {
      await client.query("UPDATE api_sources SET is_default = FALSE WHERE is_default = TRUE");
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
             name, display_name, description, provider, base_url, version,
             authentication, auth_details, endpoints, is_active,
             available_to_teachers, is_default
           )
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8::jsonb, $9::jsonb, $10, $11, $12)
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
    await client.query("COMMIT");
    inTransaction = false;
    return toApiSource(savedSource);
  } catch (error) {
    if (inTransaction) await client.query("ROLLBACK");
    if (error.code === "23505") {
      throw Object.assign(new Error("An API source with this stable name already exists."), { status: 409 });
    }
    throw error;
  } finally {
    client.release();
  }
};

const normalizeImportedCategories = (input) => {
  if (!Array.isArray(input) || input.length > 500) {
    throw Object.assign(new Error("Categories must be an array containing at most 500 entries."), { status: 400 });
  }

  return input.map((category) => {
    if (!category || typeof category !== "object" || Array.isArray(category)) {
      throw Object.assign(new Error("Each category must be an object."), { status: 400 });
    }
    const name = String(category.name || category.apiName || category.displayName || "").trim();
    const externalId = String(category.externalId ?? category.external_id ?? category.id ?? name).trim();
    const displayName = String(category.displayName || name).trim();
    const color = String(category.color || "#6366f1");
    const enabled = category.enabled ?? category.is_active ?? true;
    const displayOrder = Number(category.displayOrder ?? 0);

    if (!name || !externalId || !displayName) {
      throw Object.assign(new Error("Each category needs a source name, external ID, and display name."), { status: 400 });
    }
    if (typeof enabled !== "boolean") {
      throw Object.assign(new Error(`Category "${displayName}" enabled status must be a boolean.`), { status: 400 });
    }
    if (!/^#[0-9a-fA-F]{6}$/.test(color)) {
      throw Object.assign(new Error(`Category "${displayName}" has an invalid color.`), { status: 400 });
    }
    if (!Number.isSafeInteger(displayOrder) || displayOrder < 0) {
      throw Object.assign(new Error(`Category "${displayName}" has an invalid display order.`), { status: 400 });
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
};

router.get("/", async (_req, res) => {
  const { rows } = await pool.query("SELECT * FROM api_sources ORDER BY id ASC");
  res.json(rows.map(toApiSource));
});

router.post("/test", async (req, res) => {
  const body = req.body ?? {};
  const connection = normalizeConnectionTest(body, body.endpoint);
  await testEndpoint(connection);
  res.json({ connected: true });
});

router.post("/", async (req, res) => {
  const apiSource = await saveApiSource(req.body ?? {});
  res.status(201).json(apiSource);
});

router.post("/:id/test", async (req, res) => {
  const id = parseId(req.params.id);
  const source = toProviderSource(await getApiSourceRow(id));
  await fetchCategories(source);
  res.json({ connected: true });
});

router.post("/:id/sync-categories", async (req, res) => {
  const id = parseId(req.params.id);
  const source = toProviderSource(await getApiSourceRow(id));
  const categories = await fetchCategories(source);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    await upsertCategories(client, id, categories);
    await client.query(
      `UPDATE categories
       SET is_available = FALSE, updated_at = CURRENT_TIMESTAMP
       WHERE api_source_id = $1
         AND external_id <> ALL($2::TEXT[])`,
      [id, categories.map((category) => category.externalId)]
    );
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  res.json({ synced: categories.length });
});

router.post("/:id/categories/import", async (req, res) => {
  const id = parseId(req.params.id);
  await getApiSourceRow(id);
  const categories = normalizeImportedCategories(req.body?.categories);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    for (const category of categories) {
      await client.query(
        `INSERT INTO categories (
           api_source_id, external_id, name, display_name, is_active,
           icon, color, display_order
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
    await client.query("COMMIT");
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
  res.json({ imported: categories.length });
});

router.put("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const apiSource = await saveApiSource(req.body ?? {}, id);
  res.json(apiSource);
});

router.delete("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const deleted = await client.query(
      "DELETE FROM api_sources WHERE id = $1 RETURNING is_default",
      [id]
    );
    if (!deleted.rowCount) {
      throw Object.assign(new Error("API source not found."), { status: 404 });
    }
    if (deleted.rows[0].is_default) {
      await client.query(
        `UPDATE api_sources
         SET is_default = TRUE
         WHERE id = (
           SELECT id FROM api_sources
           WHERE is_active = TRUE
           ORDER BY id ASC
           LIMIT 1
         )`
      );
    }
    const { rows } = await client.query("SELECT * FROM api_sources ORDER BY id ASC");
    await client.query("COMMIT");
    res.json(rows.map(toApiSource));
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
});

router.post("/:id/questions", async (req, res) => {
  const id = parseId(req.params.id);
  const body = req.body ?? {};
  const { rows } = await pool.query(
    "SELECT * FROM api_sources WHERE id = $1 AND is_active = TRUE",
    [id]
  );
  if (!rows[0]) {
    throw Object.assign(new Error("Active API source not found."), { status: 404 });
  }

  const source = toProviderSource(rows[0]);
  const amount = Number(body.amount ?? 10);
  const difficulty = String(body.difficulty || "any");
  const type = String(body.type || "any");
  if (!Number.isInteger(amount) || amount < 1 || amount > 50) {
    throw Object.assign(new Error("Question amount must be between 1 and 50."), { status: 400 });
  }
  if (!["any", "easy", "medium", "hard"].includes(difficulty)) {
    throw Object.assign(new Error("Invalid question difficulty."), { status: 400 });
  }
  if (!["any", "multiple", "boolean"].includes(type)) {
    throw Object.assign(new Error("Invalid question type."), { status: 400 });
  }

  let category;
  if (body.categoryId !== undefined && body.categoryId !== "any") {
    const categoryId = Number(body.categoryId);
    if (!Number.isSafeInteger(categoryId) || categoryId < 1) {
      throw Object.assign(new Error("Category ID must be a positive integer."), { status: 400 });
    }
    const result = await pool.query(
      `SELECT * FROM categories
       WHERE id = $1 AND api_source_id = $2 AND is_available = TRUE`,
      [categoryId, id]
    );
    if (!result.rows[0]) {
      throw Object.assign(new Error("Category not found for this API source."), { status: 404 });
    }
    category = result.rows[0];
  } else {
    category = { external_id: undefined };
  }

  const questions = await fetchQuestions(source, category, { amount, difficulty, type });
  res.json(questions);
});

module.exports = router;
