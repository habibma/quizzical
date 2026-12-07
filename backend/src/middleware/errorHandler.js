
function errorHandler(error, req, res, next) {
    if (res.headersSent) {
        return next(error);
    }

    let statusCode = error.statusCode || error.status || 500;
    let message = error.message || "Internal server error.";

    // PostgreSQL errors
    switch (error.code) {
        case "23505":
            statusCode = 409;
            message = "A record with this value already exists.";
            break;

        case "23503":
            statusCode = 409;
            message = "This operation conflicts with related records.";
            break;

        case "23502":
            statusCode = 400;
            message = "A required field is missing.";
            break;

        case "23514":
            statusCode = 400;
            message = "The provided data violates a database constraint.";
            break;

        case "22P02":
            statusCode = 400;
            message = "Invalid data format.";
            break;

        default:
            break;
    }

    // Only expose known operational errors.
    const isOperational =
        error.isOperational === true ||
        ["23505", "23503", "23502", "23514", "22P02"].includes(
            error.code
        );

    if (!isOperational) {
        statusCode = 500;
        message = "Internal server error.";
        console.error("Unexpected API error:", error);
    }

    return res.status(statusCode).json({
        error: message,
    });
}

module.exports = errorHandler;
