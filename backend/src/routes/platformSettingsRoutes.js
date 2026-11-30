const express = require("express");
const db = require("../db");

const router = express.Router();
const ACTION_BUTTON_STYLES = new Set(["icon", "text"]);
const QUIZ_PRESENTATION_MODES = new Set(["all_at_once", "one_at_a_time"]);

router.get("/", async (req, res) => {
  try {
    const result = await db.query(
      "SELECT action_button_style, quiz_presentation_mode FROM platform_settings WHERE id = 1"
    );

    res.json({
      actionButtonStyle: result.rows[0]?.action_button_style ?? "text",
      quizPresentationMode: result.rows[0]?.quiz_presentation_mode ?? "all_at_once",
    });
  } catch (error) {
    console.error("Error fetching platform settings:", error.message);
    res.status(500).json({ error: "Unable to load platform settings" });
  }
});

router.put("/", async (req, res) => {
  const body = req.body ?? {};
  const hasActionButtonStyle = Object.prototype.hasOwnProperty.call(body, "actionButtonStyle");
  const hasQuizPresentationMode = Object.prototype.hasOwnProperty.call(body, "quizPresentationMode");
  const actionButtonStyle = hasActionButtonStyle ? body.actionButtonStyle : null;
  const quizPresentationMode = hasQuizPresentationMode ? body.quizPresentationMode : null;

  if (!hasActionButtonStyle && !hasQuizPresentationMode) {
    return res.status(400).json({
      error: "Provide at least one platform setting to update",
    });
  }

  if (hasActionButtonStyle && !ACTION_BUTTON_STYLES.has(actionButtonStyle)) {
    return res.status(400).json({
      error: "actionButtonStyle must be either 'icon' or 'text'",
    });
  }

  if (hasQuizPresentationMode && !QUIZ_PRESENTATION_MODES.has(quizPresentationMode)) {
    return res.status(400).json({
      error: "quizPresentationMode must be either 'all_at_once' or 'one_at_a_time'",
    });
  }

  try {
    const result = await db.query(
      `INSERT INTO platform_settings (id, action_button_style, quiz_presentation_mode, updated_at)
       VALUES (1, COALESCE($1, 'text'), COALESCE($2, 'all_at_once'), CURRENT_TIMESTAMP)
       ON CONFLICT (id) DO UPDATE
       SET action_button_style = COALESCE($1, platform_settings.action_button_style),
           quiz_presentation_mode = COALESCE($2, platform_settings.quiz_presentation_mode),
           updated_at = CURRENT_TIMESTAMP
       RETURNING action_button_style, quiz_presentation_mode`,
      [actionButtonStyle, quizPresentationMode]
    );

    res.json({
      actionButtonStyle: result.rows[0].action_button_style,
      quizPresentationMode: result.rows[0].quiz_presentation_mode,
    });
  } catch (error) {
    console.error("Error updating platform settings:", error.message);
    res.status(500).json({ error: "Unable to update platform settings" });
  }
});

module.exports = router;
