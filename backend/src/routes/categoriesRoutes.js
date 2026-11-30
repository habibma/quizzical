const express = require("express");
const pool = require("../db");

const router = express.Router();

const parseId = (value, label = "Category ID") => {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id < 1) {
    throw Object.assign(new Error(`${label} must be a positive integer.`), { status: 400 });
  }
  return id;
};

const toCategory = (row) => ({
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
});

const categorySelect = `
  SELECT
    c.*,
    s.name AS source_name,
    s.display_name AS source_display_name
  FROM categories c
  JOIN api_sources s ON s.id = c.api_source_id
`;

router.get("/active", async (_req, res) => {
  const { rows } = await pool.query(
    `${categorySelect}
     WHERE c.is_active = TRUE
       AND c.is_available = TRUE
       AND s.is_active = TRUE
       AND s.available_to_teachers = TRUE
     ORDER BY s.id ASC, c.display_order ASC, c.id ASC`
  );
  res.json(rows.map(toCategory));
});

router.get("/", async (req, res) => {
  const values = [];
  let where = "";
  if (req.query.api_source_id !== undefined) {
    values.push(parseId(req.query.api_source_id, "API source ID"));
    where = "WHERE c.api_source_id = $1";
  }
  const { rows } = await pool.query(
    `${categorySelect} ${where} ORDER BY c.api_source_id ASC, c.display_order ASC, c.id ASC`,
    values
  );
  res.json(rows.map(toCategory));
});

router.patch("/bulk", async (req, res) => {
  const body = req.body ?? {};
  const categoryIds = Array.isArray(body.categoryIds)
    ? [...new Set(body.categoryIds.map((id) => parseId(id)))]
    : [];
  if (!categoryIds.length || typeof body.enabled !== "boolean") {
    throw Object.assign(new Error("Provide category IDs and an enabled boolean."), { status: 400 });
  }
  const { rows } = await pool.query(
    `UPDATE categories
     SET is_active = $2, updated_at = CURRENT_TIMESTAMP
     WHERE id = ANY($1::INTEGER[])
     RETURNING id, is_active`,
    [categoryIds, body.enabled]
  );
  res.json(rows.map((row) => ({ id: row.id, enabled: row.is_active })));
});

router.patch("/:id", async (req, res) => {
  const id = parseId(req.params.id);
  const updates = req.body ?? {};
  const displayName = updates.displayName === undefined
    ? undefined
    : String(updates.displayName).trim();
  const icon = updates.icon === undefined ? undefined : String(updates.icon).slice(0, 16);
  const color = updates.color === undefined ? undefined : String(updates.color);
  const displayOrder = updates.displayOrder === undefined
    ? undefined
    : Number(updates.displayOrder);

  if (displayName !== undefined && !displayName) {
    throw Object.assign(new Error("Category display name cannot be empty."), { status: 400 });
  }
  if (color !== undefined && !/^#[0-9a-fA-F]{6}$/.test(color)) {
    throw Object.assign(new Error("Category color must be a six-digit hex value."), { status: 400 });
  }
  if (displayOrder !== undefined && (!Number.isSafeInteger(displayOrder) || displayOrder < 0)) {
    throw Object.assign(new Error("Category display order must be a non-negative integer."), { status: 400 });
  }
  if (updates.enabled !== undefined && typeof updates.enabled !== "boolean") {
    throw Object.assign(new Error("Category enabled status must be a boolean."), { status: 400 });
  }
  if (
    displayName === undefined
    && icon === undefined
    && color === undefined
    && displayOrder === undefined
    && updates.enabled === undefined
  ) {
    throw Object.assign(new Error("At least one category field must be provided."), { status: 400 });
  }

  const { rows } = await pool.query(
    `UPDATE categories
     SET display_name = COALESCE($2, display_name),
         icon = COALESCE($3, icon),
         color = COALESCE($4, color),
         display_order = COALESCE($5, display_order),
         is_active = COALESCE($6, is_active),
         updated_at = CURRENT_TIMESTAMP
     WHERE id = $1
     RETURNING *`,
    [id, displayName ?? null, icon ?? null, color ?? null, displayOrder ?? null, updates.enabled ?? null]
  );
  if (!rows[0]) {
    throw Object.assign(new Error("Category not found."), { status: 404 });
  }

  const { rows: sourceRows } = await pool.query(
    "SELECT name AS source_name, display_name AS source_display_name FROM api_sources WHERE id = $1",
    [rows[0].api_source_id]
  );
  res.json(toCategory({ ...rows[0], ...sourceRows[0] }));
});

module.exports = router;
