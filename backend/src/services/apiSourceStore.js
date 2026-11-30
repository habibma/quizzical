const pool = require("../db");
const { normalizeSource } = require("./apiSourceProvider");

const toApiSource = (row) => ({
  id: row.id,
  name: row.name,
  displayName: row.display_name,
  description: row.description,
  provider: row.provider,
  baseUrl: row.base_url,
  version: row.version,
  authentication: row.authentication,
  authDetails: row.auth_details,
  endpoints: row.endpoints,
  enabled: row.is_active,
  availableToTeachers: row.available_to_teachers,
  isDefault: row.is_default,
  adaptor: row.name,
});

const toProviderSource = (row) => normalizeSource({
  name: row.name,
  displayName: row.display_name,
  description: row.description,
  provider: row.provider,
  baseUrl: row.base_url,
  version: row.version,
  authentication: row.authentication,
  authDetails: row.auth_details,
  endpoints: row.endpoints,
  enabled: row.is_active,
  availableToTeachers: row.available_to_teachers,
  isDefault: row.is_default,
});

const getApiSourceRow = async (id, executor = pool) => {
  const { rows } = await executor.query("SELECT * FROM api_sources WHERE id = $1", [id]);
  if (!rows[0]) {
    throw Object.assign(new Error("API source not found."), { status: 404 });
  }
  return rows[0];
};

const upsertCategories = async (executor, apiSourceId, categories) => {
  for (const category of categories) {
    await executor.query(
      `INSERT INTO categories (
         api_source_id, external_id, name, display_name
       )
       VALUES ($1, $2, $3, $3)
       ON CONFLICT (api_source_id, external_id)
       DO UPDATE SET
         display_name = CASE
           WHEN categories.display_name = categories.name THEN EXCLUDED.display_name
           ELSE categories.display_name
         END,
         name = EXCLUDED.name,
         is_available = TRUE,
         updated_at = CURRENT_TIMESTAMP`,
      [apiSourceId, category.externalId, category.name]
    );
  }
};

module.exports = {
  getApiSourceRow,
  toApiSource,
  toProviderSource,
  upsertCategories,
};
