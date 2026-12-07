
const session = require("express-session");
const PgSession = require("connect-pg-simple")(session);
const db = require("./db");
const express = require("express");
const cors = require("cors");
const runMigrations = require("./migrate");

const errorHandler = require("./middleware/errorHandler");
const AppError = require("./utils/AppError");

const studentRoutes = require("./routes/studentRoutes");
const classRoutes = require("./routes/classesRoutes");
const teacherRoutes = require("./routes/teachersRoutes");
const userRoutes = require("./routes/usersRoutes");
const schoolRoutes = require("./routes/schoolsRoutes");
const platformSettingsRoutes = require("./routes/platformSettingsRoutes");
const apiSourcesRoutes = require("./routes/apiSourcesRoutes");
const categoriesRoutes = require("./routes/categoriesRoutes");
const authRoutes = require("./routes/authRoutes");

if (!process.env.SESSION_SECRET) {
    throw new Error("SESSION_SECRET is required.");
}

const app = express();
const PORT = process.env.PORT || 3000;

// Trust the HTTPS reverse proxy in production.
if (process.env.NODE_ENV === "production") {
    app.set("trust proxy", 1);
}

// Core middleware
app.use(
    cors({
        origin: "http://localhost:5173",
        credentials: true,
    })
);

app.use(express.json());

// Session configuration
app.use(
    session({
        store: new PgSession({
            pool: db,
            createTableIfMissing: true,
        }),
        secret: process.env.SESSION_SECRET,
        resave: false,
        saveUninitialized: false,
        cookie: {
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax",
            maxAge: 24 * 60 * 60 * 1000,
        },
    })
);

// API routes
app.use("/api/students", studentRoutes);
app.use("/api/classes", classRoutes);
app.use("/api/teachers", teacherRoutes);
app.use("/api/users", userRoutes);
app.use("/api/schools", schoolRoutes);
app.use("/api/platform-settings", platformSettingsRoutes);
app.use("/api/api-sources", apiSourcesRoutes);
app.use("/api/categories", categoriesRoutes);
app.use("/api/auth", authRoutes);

// 404 handler
app.use((req, res, next) => {
    next(
        new AppError(
            `Route not found: ${req.method} ${req.path}`,
            404
        )
    );
});

// Centralized error handler (must be last)
app.use(errorHandler);

// Start server
async function startServer() {
    try {
        await runMigrations();

        app.listen(PORT, "0.0.0.0", () => {
            console.log(`Server running on port ${PORT}`);
        });
    } catch (error) {
        console.error("Failed to initialize database:", error);
        process.exit(1);
    }
}

startServer();
