import { useEffect, useState } from "react";

const API = "http://localhost:3001/todos";

export default function Todos() {
  const [todos, setTodos] = useState([]);
  const [newTitle, setNewTitle] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editValue, setEditValue] = useState("");

  const loadTodos = async () => {
    try {
      const res = await fetch(API);
      const data = await res.json();
      setTodos(data);
    } catch (err) {
      console.error("Could not load todos:", err);
    }
  };

  useEffect(() => {
    loadTodos();
  }, []);

  const addTodo = async () => {
    if (!newTitle.trim()) return;
    await fetch(API, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title: newTitle }),
    });
    setNewTitle("");
    loadTodos();
  };

  const toggle = async (id, completed) => {
    await fetch(`${API}/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ completed }),
    });
    loadTodos();
  };

  const startEdit = (todo) => {
    setEditingId(todo.id);
    setEditValue(todo.title);
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditValue("");
  };

  const saveTitle = async (todo) => {
    const title = editValue.trim();
    if (!title) {
      alert("Task title cannot be empty.");
      return;
    }
    if (title === todo.title) {
      cancelEdit();
      return;
    }

    const res = await fetch(`${API}/${todo.id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ title }),
    });
    if (!res.ok) {
      const error = await res.json();
      alert(error.error || "Could not update task.");
      return;
    }

    setTodos((prev) =>
      prev.map((t) => (t.id === todo.id ? { ...t, title } : t))
    );
    cancelEdit();
  };

  const removeTodo = async (id) => {
    await fetch(`${API}/${id}`, { method: "DELETE" });
    loadTodos();
  };

  return (
    <div>
      <h1>To-Do List</h1>

      <input
        value={newTitle}
        onChange={(e) => setNewTitle(e.target.value)}
        placeholder="New task"
      />
      <button onClick={addTodo}>Add</button>

      <ul>
        {todos.map((t) => {
          const isEditing = editingId === t.id;
          return (
            <li key={t.id}>
              <input
                type="checkbox"
                checked={!!t.completed}
                onChange={(e) => toggle(t.id, e.target.checked)}
              />

              {isEditing ? (
                <>
                  <input
                    value={editValue}
                    onChange={(e) => setEditValue(e.target.value)}
                    autoFocus
                  />
                  <button onClick={() => saveTitle(t)}>Save</button>
                  <button onClick={cancelEdit}>Cancel</button>
                </>
              ) : (
                <>
                  <span
                    style={{
                      textDecoration: t.completed ? "line-through" : "none",
                    }}
                  >
                    {t.title}
                  </span>
                  <button onClick={() => startEdit(t)}>Edit</button>
                </>
              )}

              <button onClick={() => removeTodo(t.id)}>Delete</button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}