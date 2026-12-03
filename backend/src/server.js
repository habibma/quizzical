const express = require("express");
const cors = require("cors");
const runMigrations = require("./migrate");

const studentRoutes = require("./routes/studentRoutes");
const classRoutes = require("./routes/classesRoutes");
const teacherRoutes = require("./routes/teachersRoutes");
const userRoutes = require("./routes/usersRoutes");
const schoolRoutes = require("./routes/schoolsRoutes");
const platformSettingsRoutes = require("./routes/platformSettingsRoutes");
const apiSourcesRoutes = require("./routes/apiSourcesRoutes");
const categoriesRoutes = require("./routes/categoriesRoutes");
const customQuizRoutes = require("./routes/customQuizRoutes");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());
app.use(cors({ origin: "http://localhost:5173" }));

app.use("/api/students", studentRoutes);
app.use("/api/classes", classRoutes);
app.use("/api/teachers", teacherRoutes);
app.use("/api/users", userRoutes);
app.use("/api/schools", schoolRoutes);
app.use("/api/platform-settings", platformSettingsRoutes);
app.use("/api/api-sources", apiSourcesRoutes);
app.use("/api/categories", categoriesRoutes);
app.use("/api/custom-quiz", customQuizRoutes);

app.use((req, res) => {
  res.status(404).json({ error: `Route not found: ${req.method} ${req.path}` });
});

app.use((error, _req, res, _next) => {
  const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 600
    ? error.status
    : 500;
  if (status >= 500) {
    console.error("API request failed:", error);
  }
  res.status(status).json({
    error: status === 500 ? "Internal server error." : error.message,
  });
});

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
