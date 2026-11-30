const express = require("express");
const pool = require("../db");
const { fetchQuestions } = require("../services/apiSourceProvider");
const { toProviderSource } = require("../services/apiSourceStore");

const router = express.Router();

const validateFilters = (input) => {
  const amount = Number(input.amount ?? 10);
  const difficulty = String(input.difficulty || "any");
  const type = String(input.type || "any");
  if (!Number.isInteger(amount) || amount < 1 || amount > 50) {
    throw Object.assign(new Error("Question amount must be between 1 and 50."), { status: 400 });
  }
  if (!["any", "easy", "medium", "hard"].includes(difficulty)) {
    throw Object.assign(new Error("Invalid question difficulty."), { status: 400 });
  }
  if (!["any", "multiple", "boolean"].includes(type)) {
    throw Object.assign(new Error("Invalid question type."), { status: 400 });
  }
  return { amount, difficulty, type };
};

router.post("/questions", async (req, res) => {
  const body = req.body ?? {};
  const categoryId = Number(body.categoryId);
  if (!Number.isSafeInteger(categoryId) || categoryId < 1) {
    throw Object.assign(new Error("Category ID must be a positive integer."), { status: 400 });
  }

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
    throw Object.assign(new Error("The selected category is no longer available."), { status: 404 });
  }

  const source = toProviderSource(rows[0]);
  const questions = await fetchQuestions(source, rows[0], filters);
  res.json(questions);
});

module.exports = router;
