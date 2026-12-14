const express = require("express");
const cors = require("cors");
const mysql = require("mysql2/promise");
const path = require("path");

const app = express();
const STATUSES = ["pending", "progress", "done"];
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public")));

const pool = mysql.createPool({
  host: "localhost",
  port: 3309,
  user: "root",
  password: "test",
  database: "todo",
  allowPublicKeyRetrieval: true,
});

const handle = (fn) => (req, res) =>
  fn(req, res).catch((err) => {
    console.error("DB/API error:", err.code, "-", err.message);
    res.status(500).json({ error: err.message });
  });

async function inTransaction(fn) {
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const result = await fn(connection);
    await connection.commit();
    return result;
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}

async function getStatusIds(connection, status) {
  const [rows] = await connection.execute(
    "SELECT id FROM todo_board_items WHERE status = ? ORDER BY sort_order, id",
    [status],
  );
  return rows.map((row) => row.id);
}

async function saveStatusOrder(connection, status, ids) {
  for (let index = 0; index < ids.length; index += 1) {
    await connection.execute(
      "UPDATE todo_board_items SET sort_order = ? WHERE id = ?",
      [index, ids[index]],
    );
  }
}

async function syncTodoCompleted(connection, masterId) {
  const [rows] = await connection.execute(
    `SELECT COUNT(*) AS completedCount
     FROM todo_board_items
     WHERE master_id = ? AND status = 'done'`,
    [masterId],
  );
  const completed = Number(rows[0].completedCount) > 0 ? 1 : 0;
  await connection.execute("UPDATE todos SET completed = ? WHERE id = ?", [
    completed,
    masterId,
  ]);
}

async function readBoard() {
  const [master] = await pool.query(
    "SELECT id, title AS text FROM todos ORDER BY id",
  );
  const [items] = await pool.query(
    `SELECT id, text, status, master_id AS ref
     FROM todo_board_items
     ORDER BY FIELD(status, 'pending', 'progress', 'done'), sort_order, id`,
  );
  return { master, items };
}

async function initializeBoardTables() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS todo_board_items (
      id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
      text TEXT NOT NULL,
      status ENUM('pending', 'progress', 'done') NOT NULL,
      master_id BIGINT UNSIGNED NOT NULL,
      sort_order INT UNSIGNED NOT NULL DEFAULT 0,
      created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
      PRIMARY KEY (id),
      UNIQUE KEY uq_board_master_status (master_id, status),
      KEY idx_board_status_order (status, sort_order)
    )
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS todo_board_migrations (
      name VARCHAR(100) NOT NULL PRIMARY KEY,
      applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    )
  `);

  const [migrations] = await pool.execute(
    "SELECT name FROM todo_board_migrations WHERE name = ?",
    ["import-existing-todos"],
  );
  if (!migrations.length) {
    await inTransaction(async (connection) => {
      const [todos] = await connection.query(
        "SELECT id, title, completed FROM todos ORDER BY id",
      );
      const positions = { pending: 0, progress: 0, done: 0 };

      for (const todo of todos) {
        const status = Number(todo.completed) === 1 ? "done" : "pending";
        await connection.execute(
          `INSERT IGNORE INTO todo_board_items
            (text, status, master_id, sort_order)
           VALUES (?, ?, ?, ?)`,
          [todo.title, status, todo.id, positions[status]],
        );
        positions[status] += 1;
      }

      await connection.execute(
        "INSERT IGNORE INTO todo_board_migrations (name) VALUES (?)",
        ["import-existing-todos"],
      );
    });
  }

  await pool.query(`
    UPDATE todos AS todo
    SET completed = EXISTS (
      SELECT 1
      FROM todo_board_items AS item
      WHERE item.master_id = todo.id AND item.status = 'done'
    )
  `);
}

app.get(
  "/board",
  handle(async (req, res) => {
    res.json(await readBoard());
  }),
);

app.post(
  "/board/tasks",
  handle(async (req, res) => {
    const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
    const status = req.body?.status;
    if (!text || text.length > 140) {
      return res.status(400).json({ error: "Task text must be 1–140 characters." });
    }
    if (status !== "all" && !STATUSES.includes(status)) {
      return res.status(400).json({ error: "Choose a valid task status." });
    }

    await inTransaction(async (connection) => {
      const [result] = await connection.execute(
        "INSERT INTO todos (title, completed) VALUES (?, ?)",
        [text, status === "done" ? 1 : 0],
      );
      if (status !== "all") {
        const ids = await getStatusIds(connection, status);
        await connection.execute(
          `INSERT INTO todo_board_items (text, status, master_id, sort_order)
           VALUES (?, ?, ?, ?)`,
          [text, status, result.insertId, ids.length],
        );
        if (status === "done") {
          await syncTodoCompleted(connection, result.insertId);
        }
      }
    });

    res.status(201).json(await readBoard());
  }),
);

app.put(
  "/board/tasks/:id",
  handle(async (req, res) => {
    const text = typeof req.body?.text === "string" ? req.body.text.trim() : "";
    const columnId = req.body?.columnId;
    if (!text || text.length > 140) {
      return res.status(400).json({ error: "Task text must be 1–140 characters." });
    }
    if (columnId !== "all" && !STATUSES.includes(columnId)) {
      return res.status(400).json({ error: "Choose a valid task column." });
    }

    const updated = await inTransaction(async (connection) => {
      if (columnId === "all") {
        const [result] = await connection.execute(
          "UPDATE todos SET title = ? WHERE id = ?",
          [text, req.params.id],
        );
        if (!result.affectedRows) return false;
        await connection.execute(
          "UPDATE todo_board_items SET text = ? WHERE master_id = ?",
          [text, req.params.id],
        );
        return true;
      }

      const [result] = await connection.execute(
        "UPDATE todo_board_items SET text = ? WHERE id = ? AND status = ?",
        [text, req.params.id, columnId],
      );
      return result.affectedRows > 0;
    });

    if (!updated) return res.status(404).json({ error: "Task not found." });
    res.json(await readBoard());
  }),
);

app.delete(
  "/board/tasks/:id",
  handle(async (req, res) => {
    const { columnId } = req.query;
    if (columnId !== "all" && !STATUSES.includes(columnId)) {
      return res.status(400).json({ error: "Choose a valid task column." });
    }

    const deleted = await inTransaction(async (connection) => {
      if (columnId === "all") {
        const [rows] = await connection.execute(
          "SELECT id FROM todos WHERE id = ?",
          [req.params.id],
        );
        if (!rows.length) return false;
        await connection.execute(
          "DELETE FROM todo_board_items WHERE master_id = ?",
          [req.params.id],
        );
        await connection.execute("DELETE FROM todos WHERE id = ?", [
          req.params.id,
        ]);
        return true;
      }

      const [result] = await connection.execute(
        "SELECT master_id FROM todo_board_items WHERE id = ? AND status = ?",
        [req.params.id, columnId],
      );
      if (!result.length) return false;
      await connection.execute(
        "DELETE FROM todo_board_items WHERE id = ? AND status = ?",
        [req.params.id, columnId],
      );
      await syncTodoCompleted(connection, result[0].master_id);

      const ids = await getStatusIds(connection, columnId);
      await saveStatusOrder(connection, columnId, ids);
      return true;
    });

    if (!deleted) return res.status(404).json({ error: "Task not found." });
    res.json(await readBoard());
  }),
);

app.post(
  "/board/tasks/:id/copies",
  handle(async (req, res) => {
    const { status, beforeId } = req.body || {};
    if (!STATUSES.includes(status)) {
      return res.status(400).json({ error: "Choose a valid target status." });
    }

    const sourceExists = await inTransaction(async (connection) => {
      const [masters] = await connection.execute(
        "SELECT id, title FROM todos WHERE id = ?",
        [req.params.id],
      );
      if (!masters.length) return false;

      const [copies] = await connection.execute(
        "SELECT id FROM todo_board_items WHERE master_id = ? AND status = ?",
        [req.params.id, status],
      );
      if (copies.length) {
        if (status === "done") {
          await syncTodoCompleted(connection, req.params.id);
        }
        return true;
      }

      const ids = await getStatusIds(connection, status);
      const beforeIndex = beforeId
        ? ids.findIndex((id) => String(id) === String(beforeId))
        : -1;
      const insertAt = beforeIndex < 0 ? ids.length : beforeIndex;
      const [result] = await connection.execute(
        `INSERT INTO todo_board_items (text, status, master_id, sort_order)
         VALUES (?, ?, ?, ?)`,
        [masters[0].title, status, req.params.id, insertAt],
      );
      ids.splice(insertAt, 0, result.insertId);
      await saveStatusOrder(connection, status, ids);
      if (status === "done") {
        await syncTodoCompleted(connection, req.params.id);
      }
      return true;
    });

    if (!sourceExists) return res.status(404).json({ error: "Task not found." });
    res.status(201).json(await readBoard());
  }),
);

app.patch(
  "/board/items/:id",
  handle(async (req, res) => {
    const { status, beforeId } = req.body || {};
    if (!STATUSES.includes(status)) {
      return res.status(400).json({ error: "Choose a valid target status." });
    }

    const moved = await inTransaction(async (connection) => {
      const [rows] = await connection.execute(
        "SELECT id, status, master_id FROM todo_board_items WHERE id = ?",
        [req.params.id],
      );
      if (!rows.length) return false;

      const item = rows[0];
      const sourceStatus = item.status;
      const sourceIds = (await getStatusIds(connection, sourceStatus)).filter(
        (id) => String(id) !== String(item.id),
      );
      const targetIds =
        sourceStatus === status
          ? sourceIds
          : await getStatusIds(connection, status);
      const beforeIndex = beforeId
        ? targetIds.findIndex((id) => String(id) === String(beforeId))
        : -1;
      const insertAt = beforeIndex < 0 ? targetIds.length : beforeIndex;
      targetIds.splice(insertAt, 0, item.id);

      if (sourceStatus !== status) {
        await connection.execute(
          "UPDATE todo_board_items SET status = ? WHERE id = ?",
          [status, item.id],
        );
        await saveStatusOrder(connection, sourceStatus, sourceIds);
      }
      await saveStatusOrder(connection, status, targetIds);
      await syncTodoCompleted(connection, item.master_id);
      return true;
    });

    if (!moved) return res.status(404).json({ error: "Task copy not found." });
    res.json(await readBoard());
  }),
);

// Keep copies consistent when the legacy /todos API is used.
app.put(
  "/todos/:id",
  handle(async (req, res) => {
    const fields = [];
    const values = [];
    let updatedTitle;

    if (req.body.title !== undefined) {
      updatedTitle = String(req.body.title).trim();
      if (!updatedTitle) {
        return res.status(400).json({ error: "Title cannot be empty" });
      }
      fields.push("title = ?");
      values.push(updatedTitle);
    }

    if (req.body.completed !== undefined) {
      fields.push("completed = ?");
      values.push(req.body.completed ? 1 : 0);
    }
    if (!fields.length) {
      return res.status(400).json({ error: "No todo fields were provided." });
    }

    const [result] = await pool.execute(
      `UPDATE todos SET ${fields.join(", ")} WHERE id = ?`,
      [...values, req.params.id],
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Todo not found" });
    }
    if (updatedTitle !== undefined) {
      await pool.execute(
        "UPDATE todo_board_items SET text = ? WHERE master_id = ?",
        [updatedTitle, req.params.id],
      );
    }
    const [rows] = await pool.execute("SELECT * FROM todos WHERE id = ?", [
      req.params.id,
    ]);
    res.json(rows[0]);
  }),
);

app.delete(
  "/todos/:id",
  handle(async (req, res) => {
    await pool.execute("DELETE FROM todo_board_items WHERE master_id = ?", [
      req.params.id,
    ]);
    const [result] = await pool.execute("DELETE FROM todos WHERE id = ?", [
      req.params.id,
    ]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: "Todo not found" });
    }
    res.json({ message: "Todo deleted", id: req.params.id });
  }),
);

app.post(
  "/todos",
  handle(async (req, res) => {
    const title = (req.body.title || "").trim();
    const [result] = await pool.execute(
      "INSERT INTO todos (title) VALUES (?)",
      [title],
    );
    const [rows] = await pool.execute("SELECT * FROM todos WHERE id = ?", [
      result.insertId,
    ]);
    res.json(rows[0]);
  }),
);

app.get(
  "/todos",
  handle(async (req, res) => {
    const [rows] = await pool.query("SELECT * FROM todos ORDER BY id DESC");
    res.json(rows);
  }),
);

app.get(
  "/todos/:id",
  handle(async (req, res) => {
    const [rows] = await pool.execute(
      "SELECT * FROM todos WHERE id = ?",
      [req.params.id],
    );
    res.json(rows[0]);
  }),
);

initializeBoardTables()
  .then(() => {
    app.listen(3002, () => {
      console.log("Server running at http://localhost:3002");
    });
  })
  .catch(async (error) => {
    console.error("Could not initialize the task board database:", error);
    await pool.end();
    process.exitCode = 1;
  });
