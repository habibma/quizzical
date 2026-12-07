
const authenticate = require("../middleware/authenticate");
const authorize = require("../middleware/authorize");
const AppError = require("../utils/AppError");
const express = require("express");
const db = require("../db");

const router = express.Router();

const isPositiveInteger = (value) =>
  Number.isInteger(Number(value)) && Number(value) > 0;

const validClassName = (name) =>
  typeof name === "string" && name.trim().length > 0;

const getTeacherIds = (teacherIds = []) => {
  if (!Array.isArray(teacherIds)) {
    throw new AppError("teacher_ids must be an array.", 400);
  }

  const ids = teacherIds.map(Number);

  if (ids.some((id) => !isPositiveInteger(id))) {
    throw new AppError("Invalid teacher ID.", 400);
  }

  return [...new Set(ids)];
};

async function rollbackSafely(client) {
  try {
    await client.query("ROLLBACK");
  } catch (error) {
    console.error("Transaction rollback failed:", error);
  }
}

async function withTransaction(callback) {
  const client = await db.connect();

  try {
    await client.query("BEGIN");

    const result = await callback(client);

    await client.query("COMMIT");

    return result;
  } catch (error) {
    await rollbackSafely(client);
    throw error;
  } finally {
    client.release();
  }
}

const classQuery = `
  SELECT
    c.id,
    c.name,
    c.description,
    c.school_id,
    COALESCE(
      json_agg(DISTINCT jsonb_build_object(
        'id', t.id,
        'name', t.name
      )) FILTER (WHERE t.id IS NOT NULL),
      '[]'::json
    ) AS teachers,
    COUNT(DISTINCT cs.student_id)::int AS students_count
  FROM classes c
  LEFT JOIN class_teachers ct ON ct.class_id = c.id
  LEFT JOIN teachers t ON t.id = ct.teacher_id
  LEFT JOIN class_students cs ON cs.class_id = c.id
`;

const getClass = async (client, classId) => {
  const result = await client.query(
    `${classQuery}
     WHERE c.id = $1
     GROUP BY c.id`,
    [classId]
  );

  return result.rows[0];
};

const assignTeachers = async (
  client,
  classId,
  schoolId,
  teacherIds
) => {
  const ids = getTeacherIds(teacherIds);

  await client.query(
    "DELETE FROM class_teachers WHERE class_id = $1",
    [classId]
  );

  for (const teacherId of ids) {
    const result = await client.query(
      `INSERT INTO class_teachers (class_id, teacher_id)
       SELECT $1, id
       FROM teachers
       WHERE id = $2
         AND school_id = $3`,
      [classId, teacherId, schoolId]
    );

    if (!result.rowCount) {
      throw new AppError("Invalid teacher for this school.", 400);
    }
  }
};

// GET all accessible classes
router.get(
  "/",
  authenticate,
  authorize("platform_admin", "school_admin", "teacher", "student"),
  async (req, res) => {
    let schoolFilter = "";
    let params = [];

    if (req.user.roles.includes("platform_admin")) {
      if (req.query.school_id !== undefined) {
        if (!isPositiveInteger(req.query.school_id)) {
          throw new AppError("Invalid school_id.", 400);
        }

        schoolFilter = "WHERE c.school_id = $1";
        params = [Number(req.query.school_id)];
      }
    } else if (req.user.roles.includes("school_admin")) {
      schoolFilter = "WHERE c.school_id = $1";
      params = [req.user.school_id];
    } else if (req.user.roles.includes("teacher")) {
      schoolFilter = `
        WHERE EXISTS (
          SELECT 1
          FROM class_teachers ct2
          JOIN teachers t2 ON t2.id = ct2.teacher_id
          WHERE ct2.class_id = c.id
            AND t2.user_id = $1
        )
      `;
      params = [req.user.id];
    } else if (req.user.roles.includes("student")) {
      schoolFilter = `
        WHERE EXISTS (
          SELECT 1
          FROM class_students cs2
          JOIN students s2 ON s2.id = cs2.student_id
          WHERE cs2.class_id = c.id
            AND s2.user_id = $1
        )
      `;
      params = [req.user.id];
    }

    const result = await db.query(
      `${classQuery}
       ${schoolFilter}
       GROUP BY c.id
       ORDER BY c.name ASC`,
      params
    );

    return res.json(result.rows);
  }
);

// GET one accessible class
router.get(
  "/:id",
  authenticate,
  authorize("platform_admin", "school_admin", "teacher", "student"),
  async (req, res) => {
    const classId = Number(req.params.id);

    if (!isPositiveInteger(classId)) {
      throw new AppError("Invalid class ID.", 400);
    }

    let accessFilter = "";
    const params = [classId];

    if (req.user.roles.includes("platform_admin")) {
      // Platform admins can access every class.
    } else if (req.user.roles.includes("school_admin")) {
      accessFilter = "AND c.school_id = $2";
      params.push(req.user.school_id);
    } else if (req.user.roles.includes("teacher")) {
      accessFilter = `
        AND EXISTS (
          SELECT 1
          FROM class_teachers ct2
          JOIN teachers t2 ON t2.id = ct2.teacher_id
          WHERE ct2.class_id = c.id
            AND t2.user_id = $2
        )
      `;
      params.push(req.user.id);
    } else if (req.user.roles.includes("student")) {
      accessFilter = `
        AND EXISTS (
          SELECT 1
          FROM class_students cs2
          JOIN students s2 ON s2.id = cs2.student_id
          WHERE cs2.class_id = c.id
            AND s2.user_id = $2
        )
      `;
      params.push(req.user.id);
    }

    const result = await db.query(
      `${classQuery}
       WHERE c.id = $1
       ${accessFilter}
       GROUP BY c.id`,
      params
    );

    if (!result.rows.length) {
      throw new AppError("Class not found.", 404);
    }

    return res.json(result.rows[0]);
  }
);

// CREATE class
router.post(
  "/",
  authenticate,
  authorize("platform_admin", "school_admin"),
  async (req, res) => {
    const {
      name,
      description,
      school_id,
      teacher_ids = [],
    } = req.body;

    const isPlatformAdmin = req.user.roles.includes("platform_admin");

    const targetSchoolId = isPlatformAdmin
      ? Number(school_id)
      : req.user.school_id;

    if (!validClassName(name) || !isPositiveInteger(targetSchoolId)) {
      throw new AppError(
        "Class name and a valid school_id are required.",
        400
      );
    }

    if (
      description !== undefined &&
      description !== null &&
      typeof description !== "string"
    ) {
      throw new AppError("Invalid class description.", 400);
    }

    const teacherIds = getTeacherIds(teacher_ids);

    const newClass = await withTransaction(async (client) => {
      const created = await client.query(
        `INSERT INTO classes (name, description, school_id)
         VALUES ($1, $2, $3)
         RETURNING id`,
        [name.trim(), description ?? null, targetSchoolId]
      );

      const classId = created.rows[0].id;

      await assignTeachers(
        client,
        classId,
        targetSchoolId,
        teacherIds
      );

      return getClass(client, classId);
    });

    return res.status(201).json(newClass);
  }
);

// UPDATE class
router.put(
  "/:id",
  authenticate,
  authorize("platform_admin", "school_admin"),
  async (req, res) => {
    const classId = Number(req.params.id);

    if (!isPositiveInteger(classId)) {
      throw new AppError("Invalid class ID.", 400);
    }

    const {
      name,
      description,
      school_id,
      teacher_ids = [],
    } = req.body;

    const isPlatformAdmin = req.user.roles.includes("platform_admin");

    const targetSchoolId = isPlatformAdmin
      ? Number(school_id)
      : req.user.school_id;

    if (!validClassName(name) || !isPositiveInteger(targetSchoolId)) {
      throw new AppError(
        "Class name and a valid school_id are required.",
        400
      );
    }

    if (
      description !== undefined &&
      description !== null &&
      typeof description !== "string"
    ) {
      throw new AppError("Invalid class description.", 400);
    }

    const teacherIds = getTeacherIds(teacher_ids);

    const updatedClass = await withTransaction(async (client) => {
      const result = await client.query(
        `UPDATE classes
         SET name = $1,
             description = $2,
             school_id = $3
         WHERE id = $4
         ${isPlatformAdmin ? "" : "AND school_id = $5"}
         RETURNING id`,
        isPlatformAdmin
          ? [name.trim(), description ?? null, targetSchoolId, classId]
          : [
              name.trim(),
              description ?? null,
              targetSchoolId,
              classId,
              req.user.school_id,
            ]
      );

      if (!result.rows.length) {
        throw new AppError("Class not found.", 404);
      }

      // Prevent moving a class while it contains students
      // belonging to another school.
      const incompatibleStudents = await client.query(
        `SELECT 1
         FROM class_students cs
         JOIN students s ON s.id = cs.student_id
         WHERE cs.class_id = $1
           AND s.school_id <> $2
         LIMIT 1`,
        [classId, targetSchoolId]
      );

      if (incompatibleStudents.rows.length) {
        throw new AppError(
          "Cannot move this class while it has students from another school.",
          400
        );
      }

      await assignTeachers(
        client,
        classId,
        targetSchoolId,
        teacherIds
      );

      return getClass(client, classId);
    });

    return res.json(updatedClass);
  }
);

// DELETE class
router.delete(
  "/:id",
  authenticate,
  authorize("platform_admin", "school_admin"),
  async (req, res) => {
    const classId = Number(req.params.id);

    if (!isPositiveInteger(classId)) {
      throw new AppError("Invalid class ID.", 400);
    }

    const isPlatformAdmin = req.user.roles.includes("platform_admin");

    let result;

    try {
      result = await db.query(
        `DELETE FROM classes
         WHERE id = $1
         ${isPlatformAdmin ? "" : "AND school_id = $2"}
         RETURNING id`,
        isPlatformAdmin
          ? [classId]
          : [classId, req.user.school_id]
      );
    } catch (error) {
      if (error.code === "23503") {
        throw new AppError(
          "Class cannot be deleted while students or teachers are assigned.",
          409
        );
      }

      throw error;
    }

    if (!result.rows.length) {
      throw new AppError("Class not found.", 404);
    }

    return res.json({
      message: "Class deleted successfully.",
    });
  }
);

module.exports = router;
