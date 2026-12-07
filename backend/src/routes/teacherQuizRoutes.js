
const authenticate = require("../middleware/authenticate");
const authorize = require("../middleware/authorize");
const AppError = require("../utils/AppError");
const express = require("express");
const pool = require("../db");

const { fetchQuestions } = require("../services/apiSourceProvider");
const { toProviderSource } = require("../services/apiSourceStore");

const router = express.Router();

function parseId(value, label = "ID") {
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

function validateFilters(input) {
    const amount = Number(input.amount ?? 10);
    const difficulty = String(input.difficulty || "any");
    const type = String(input.type || "any");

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

    return { amount, difficulty, type };
}

// Teacher quiz maker: generate questions from an available category.
router.post(
    "/questions",
    authenticate,
    authorize("teacher"),
    async (req, res) => {
        const body = req.body ?? {};

        const categoryId = parseId(
            body.categoryId,
            "Category ID"
        );

        const filters = validateFilters(body);

        const { rows } = await pool.query(
            `SELECT s.*, c.external_id
             FROM categories c
             JOIN api_sources s ON s.id = c.api_source_id
             WHERE c.id = $1
               AND c.is_active = TRUE
               AND c.is_available = TRUE
               AND s.is_active = TRUE
               AND s.available_to_teachers = TRUE`,
            [categoryId]
        );

        if (!rows[0]) {
            throw new AppError(
                "The selected category is no longer available.",
                404
            );
        }

        const source = toProviderSource(rows[0]);

        const questions = await fetchQuestions(
            source,
            rows[0],
            filters
        );

        return res.json(questions);
    }
);

module.exports = router;
