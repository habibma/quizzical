
const express = require("express");
const cors = require("cors");
const pool = require("./db");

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

// Use the student routes for any requests to /api/students
app.use("/api/students", studentRoutes);

// Use the class routes for any requests to /api/classes
app.use("/api/classes", classRoutes);

// Use the teacher routes for any requests to /api/teachers
app.use("/api/teachers", teacherRoutes);

// Use the user routes for any requests to /api/users
app.use("/api/users", userRoutes);

// Use the school routes for any requests to /api/schools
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

pool.query("SELECT 1")
  .then(() => console.log("Connected to PostgreSQL"))
  .catch((err) => console.error("Database connection failed:", err.message));

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on port ${PORT}`);
});