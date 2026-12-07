const db = require("../db");
const bcrypt = require("bcrypt");

async function bootstrapPlatformAdmin() {
  const { ADMIN_NAME, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;

  if (!ADMIN_NAME || !ADMIN_EMAIL || !ADMIN_PASSWORD) {
    throw new Error("ADMIN_NAME, ADMIN_EMAIL and ADMIN_PASSWORD are required.");
  }

  if (ADMIN_PASSWORD.length < 12) {
    throw new Error("Password must contain at least 12 characters.");
  }

  const client = await db.connect();

  try {
    await client.query("BEGIN");

    const existing = await client.query(
      "SELECT COUNT(*)::int AS count FROM users"
    );

    if (existing.rows[0].count > 0) {
      throw new Error("Bootstrap refused: users already exist.");
    }

    const passwordHash = await bcrypt.hash(ADMIN_PASSWORD, 12);

    const result = await client.query(
      `INSERT INTO users (school_id, name, email, password_hash, status)
       VALUES (NULL, $1, LOWER($2), $3, 'active')
       RETURNING id`,
      [ADMIN_NAME, ADMIN_EMAIL, passwordHash]
    );

    await client.query(
      `INSERT INTO user_roles (user_id, role)
       VALUES ($1, 'platform_admin')`,
      [result.rows[0].id]
    );

    await client.query("COMMIT");

    console.log("Platform admin created successfully.");
    console.log("User ID:", result.rows[0].id);
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
    await db.end();
  }
}

bootstrapPlatformAdmin().catch((error) => {
  console.error("Bootstrap failed:", error.message);
  process.exitCode = 1;
});
