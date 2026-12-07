
const authenticate = require("../middleware/authenticate");
const AppError = require("../utils/AppError");
const express = require("express");
const bcrypt = require("bcrypt");
const db = require("../db");

const router = express.Router();

// Login
router.post("/login", async (req, res) => {
    const { email, password } = req.body || {};

    if (
        typeof email !== "string" ||
        typeof password !== "string" ||
        !email.trim() ||
        !password
    ) {
        throw new AppError("Email and password are required.", 400);
    }

    const result = await db.query(
        `SELECT
            u.id,
            u.name,
            u.email,
            u.school_id,
            u.password_hash,
            u.status,
            COALESCE(
                array_agg(DISTINCT ur.role)
                FILTER (WHERE ur.role IS NOT NULL),
                ARRAY[]::text[]
            ) AS roles
         FROM users u
         LEFT JOIN user_roles ur ON ur.user_id = u.id
         WHERE LOWER(u.email) = LOWER($1)
         GROUP BY u.id`,
        [email.trim()]
    );

    const user = result.rows[0];

    if (
        !user ||
        user.status !== "active" ||
        !user.password_hash ||
        !user.roles.length ||
        !(await bcrypt.compare(password, user.password_hash))
    ) {
        throw new AppError("Invalid email or password.", 401);
    }

    // Regenerate session to prevent session fixation.
    await new Promise((resolve, reject) => {
        req.session.regenerate((error) => {
            if (error) reject(error);
            else resolve();
        });
    });

    req.session.userId = user.id;

    await new Promise((resolve, reject) => {
        req.session.save((error) => {
            if (error) reject(error);
            else resolve();
        });
    });

    return res.json({
        message: "Login successful.",
        user: {
            id: user.id,
            name: user.name,
            email: user.email,
            school_id: user.school_id,
            roles: user.roles,
        },
    });
});

// Current authenticated user
router.get("/me", authenticate, (req, res) => {
    return res.json({
        user: req.user,
    });
});

// Logout
router.post("/logout", authenticate, (req, res, next) => {
    req.session.destroy((error) => {
        if (error) return next(error);

        res.clearCookie("connect.sid", {
            path: "/",
            httpOnly: true,
            sameSite: "lax",
            secure: process.env.NODE_ENV === "production",
        });

        return res.json({ message: "Logout successful." });
    });
});

module.exports = router;
