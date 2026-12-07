
const db = require("../db");

async function authenticate(req, res, next) {
    try {
        const userId = req.session?.userId;

        if (!Number.isInteger(userId) || userId <= 0) {
            return res.status(401).json({
                error: "Authentication required.",
            });
        }

        const result = await db.query(
            `SELECT
                u.id,
                u.name,
                u.email,
                u.school_id,
                u.status,
                COALESCE(
                    array_agg(DISTINCT ur.role)
                    FILTER (WHERE ur.role IS NOT NULL),
                    ARRAY[]::text[]
                ) AS roles
             FROM users u
             LEFT JOIN user_roles ur ON ur.user_id = u.id
             WHERE u.id = $1 AND u.status = 'active'
             GROUP BY u.id`,
            [userId]
        );

        if (!result.rows.length) {
            return res.status(401).json({
                error: "Authentication required.",
            });
        }

        req.user = result.rows[0];
        next();
    } catch (error) {
        next(error);
    }
}

module.exports = authenticate;
