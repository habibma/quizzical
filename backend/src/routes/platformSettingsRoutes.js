const express = require("express");
const db = require("../db");

const router = express.Router();
const ACTION_BUTTON_STYLES = new Set(["icon", "text"]);

router.get("/", async (req, res) => {
  try {
    const result = await db.query(
      "SELECT action_button_style FROM platform_settings WHERE id = 1"
    );

    res.json({
      actionButtonStyle: result.rows[0]?.action_button_style ?? "text",
    });
  } catch (error) {
    console.error("Error fetching platform settings:", error.message);
    res.status(500).json({ error: "Unable to load platform settings" });
  }
});

router.put("/", async (req, res) => {
  const { actionButtonStyle } = req.body ?? {};

  if (!ACTION_BUTTON_STYLES.has(actionButtonStyle)) {
    return res.status(400).json({
      error: "actionButtonStyle must be either 'icon' or 'text'",
    });
  }

  try {
    const result = await db.query(
      `INSERT INTO platform_settings (id, action_button_style, updated_at)
       VALUES (1, $1, CURRENT_TIMESTAMP)
       ON CONFLICT (id) DO UPDATE
       SET action_button_style = EXCLUDED.action_button_style,
           updated_at = CURRENT_TIMESTAMP
       RETURNING action_button_style`,
      [actionButtonStyle]
    );

    res.json({ actionButtonStyle: result.rows[0].action_button_style });
  } catch (error) {
    console.error("Error updating platform settings:", error.message);
    res.status(500).json({ error: "Unable to update platform settings" });
  }
});

module.exports = router;
