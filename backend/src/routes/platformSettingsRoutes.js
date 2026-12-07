
const authenticate = require("../middleware/authenticate");
const authorize = require("../middleware/authorize");
const AppError = require("../utils/AppError");
const express = require("express");
const db = require("../db");

const router = express.Router();

const ACTION_BUTTON_STYLES = new Set(["icon", "text"]);
const QUIZ_PRESENTATION_MODES = new Set([
    "all_at_once",
    "one_at_a_time",
]);

function isPlainObject(value) {
    return (
        value !== null &&
        typeof value === "object" &&
        !Array.isArray(value)
    );
}

// Public: settings required by the frontend.
router.get("/", async (req, res) => {
    const result = await db.query(
        `SELECT action_button_style, quiz_presentation_mode
         FROM platform_settings
         WHERE id = 1`
    );

    return res.json({
        actionButtonStyle:
            result.rows[0]?.action_button_style ?? "text",
        quizPresentationMode:
            result.rows[0]?.quiz_presentation_mode ?? "all_at_once",
    });
});

// Platform admin: update global platform settings.
router.put(
    "/",
    authenticate,
    authorize("platform_admin"),
    async (req, res) => {
        const body = req.body;

        if (!isPlainObject(body)) {
            throw new AppError("Request body must be an object.", 400);
        }

        const hasActionButtonStyle =
            Object.prototype.hasOwnProperty.call(
                body,
                "actionButtonStyle"
            );

        const hasQuizPresentationMode =
            Object.prototype.hasOwnProperty.call(
                body,
                "quizPresentationMode"
            );

        if (!hasActionButtonStyle && !hasQuizPresentationMode) {
            throw new AppError(
                "Provide at least one platform setting to update.",
                400
            );
        }

        const actionButtonStyle = hasActionButtonStyle
            ? body.actionButtonStyle
            : null;

        const quizPresentationMode = hasQuizPresentationMode
            ? body.quizPresentationMode
            : null;

        if (
            hasActionButtonStyle &&
            !ACTION_BUTTON_STYLES.has(actionButtonStyle)
        ) {
            throw new AppError(
                "actionButtonStyle must be either 'icon' or 'text'.",
                400
            );
        }

        if (
            hasQuizPresentationMode &&
            !QUIZ_PRESENTATION_MODES.has(quizPresentationMode)
        ) {
            throw new AppError(
                "quizPresentationMode must be either 'all_at_once' or 'one_at_a_time'.",
                400
            );
        }

        const result = await db.query(
            `INSERT INTO platform_settings (
                id,
                action_button_style,
                quiz_presentation_mode,
                updated_at
            )
            VALUES (
                1,
                COALESCE($1, 'text'),
                COALESCE($2, 'all_at_once'),
                CURRENT_TIMESTAMP
            )
            ON CONFLICT (id) DO UPDATE
            SET
                action_button_style = COALESCE(
                    $1,
                    platform_settings.action_button_style
                ),
                quiz_presentation_mode = COALESCE(
                    $2,
                    platform_settings.quiz_presentation_mode
                ),
                updated_at = CURRENT_TIMESTAMP
            RETURNING action_button_style, quiz_presentation_mode`,
            [actionButtonStyle, quizPresentationMode]
        );

        return res.json({
            actionButtonStyle: result.rows[0].action_button_style,
            quizPresentationMode: result.rows[0].quiz_presentation_mode,
        });
    }
);

module.exports = router;
