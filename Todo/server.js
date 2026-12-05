const express = require("express");
const cors = require("cors");
const mysql = require("mysql2/promise");
const path = require("path");

const app = express();
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, "public"))); // serves the frontend

const pool = mysql.createPool({
  host: "localhost",
  port: 3309, // your MySQL port
  user: "root",
  password: "test", // change this
  database: "todo",
  allowPublicKeyRetrieval: true,
});

const handle = (fn) => (req, res) =>
  fn(req, res).catch((err) => {
    console.error("DB error:", err.code, "-", err.message);
    res.status(500).json({ error: err.message });
  });

// CREATE
app.post("/todos",handle(async (req, res) => {
  const title = (req.body.title || "").trim();
  const [result] = await pool.execute("INSERT INTO todos (title) VALUES (?)", [title]);
  const [rows] = await pool.execute("SELECT * FROM todos WHERE id = ?", [result.insertId]);
  res.json(rows[0]);
}));

// READ all
app.get("/todos", handle(async (req, res) => {
  const [rows] = await pool.query("SELECT * FROM todos ORDER BY id DESC");
  res.json(rows);
}));

app.get("/todos/:id",handle(async (req, res) => {
  const [rows] = await pool.execute("SELECT * FROM todos WHERE id = ?", [req.params.id]);
  res.json(rows[0]);
}));


app.put("/todos/:id", handle(async (req, res) => {
  const fields = [];
  const values = [];

  if (req.body.title !== undefined) {
    const title = String(req.body.title).trim();
    if (!title) return res.status(400).json({ error: "Title cannot be empty" });
    fields.push("title = ?");
    values.push(title);
  }

  if (req.body.completed !== undefined) {
    fields.push("completed = ?");
    values.push(req.body.completed ? 1 : 0);
  }

  const [result] = await pool.execute(
    `UPDATE todos SET ${fields.join(", ")} WHERE id = ?`,
    [...values, req.params.id]
  );
  if (result.affectedRows === 0) return res.status(404).json({ error: "Todo not found" });
  const [rows] = await pool.execute("SELECT * FROM todos WHERE id = ?", [req.params.id]);
  res.json(rows[0]);
}));

 app.delete("/todos/:id", handle(async (req, res) => {
   const [result] = await pool.execute("DELETE FROM todos WHERE id = ?", [req.params.id]);
   if (result.affectedRows === 0) return res.status(404).json({ error: "Todo not found" });
  res.json({ message: "Todo deleted", id: req.params.id });
 }));

app.listen(3001, () => {
  console.log("Server running at http://localhost:3001");
});