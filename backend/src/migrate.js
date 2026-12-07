
const fs = require("fs");
const path = require("path");
const pool = require("./db");

const databaseDir =
    process.env.DATABASE_DIR || path.resolve(__dirname, "../../database");

async function runMigrations() {
    const client = await pool.connect();
    let lockAcquired = false;

    try {
        // Prevent two backend instances from migrating simultaneously.
        await client.query("SELECT pg_advisory_lock(741852, 963)");
        lockAcquired = true;

        await client.query(`
            CREATE TABLE IF NOT EXISTS schema_migrations (
                filename TEXT PRIMARY KEY,
                applied_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
        `);

        const migrationsDir = path.join(databaseDir, "migrations");

        if (!fs.existsSync(migrationsDir)) {
            throw new Error(
                `Migrations directory not found: ${migrationsDir}`
            );
        }

        const migrations = fs.readdirSync(migrationsDir)
            .filter((file) => file.endsWith(".sql"))
            .sort();

        for (const filename of migrations) {
            const result = await client.query(
                "SELECT 1 FROM schema_migrations WHERE filename = $1",
                [filename]
            );

            if (result.rowCount > 0) {
                console.log(`Skipping ${filename}`);
                continue;
            }

            const sql = fs.readFileSync(
                path.join(migrationsDir, filename),
                "utf8"
            );

            console.log(`Running ${filename}`);

            await client.query("BEGIN");

            try {
                await client.query(sql);

                await client.query(
                    "INSERT INTO schema_migrations (filename) VALUES ($1)",
                    [filename]
                );

                await client.query("COMMIT");
                console.log(`Applied ${filename}`);
            } catch (error) {
                await client.query("ROLLBACK");
                throw error;
            }
        }

        // Seed statements must be safe to run repeatedly.
        const seedPath = path.join(databaseDir, "seed.sql");

        if (fs.existsSync(seedPath)) {
            const seedSql = fs.readFileSync(seedPath, "utf8");

            console.log("Running seed.sql");

            await client.query("BEGIN");

            try {
                await client.query(seedSql);
                await client.query("COMMIT");
            } catch (error) {
                await client.query("ROLLBACK");
                throw error;
            }
        }

        console.log("Database setup complete.");
    } finally {
        try {
            if (lockAcquired) {
                await client.query(
                    "SELECT pg_advisory_unlock(741852, 963)"
                );
            }
        } finally {
            client.release();
        }
    }
}

module.exports = runMigrations;
