import { useEffect, useState } from 'react'
import TodoBoard from './components/TodoBoard'

const API_URL = 'http://localhost:3001/board'

async function requestBoard(path = '', options = {}) {
  const response = await fetch(`${API_URL}${path}`, {
    ...options,
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...options.headers,
    },
  })
  const result = await response.json().catch(() => null)

  if (!response.ok) {
    throw new Error(result?.error || `Request failed (${response.status}).`)
  }

  return result
}

function App() {
  const [master, setMaster] = useState([])
  const [items, setItems] = useState([])
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState('')

  const applyBoard = (board) => {
    if (!Array.isArray(board?.master) || !Array.isArray(board?.items)) {
      throw new Error('The server returned an invalid task board.')
    }

    setMaster(board.master)
    setItems(board.items)
  }

  useEffect(() => {
    let active = true

    requestBoard()
      .then((board) => {
        if (active) applyBoard(board)
      })
      .catch((loadError) => {
        if (active) setError(`Could not load tasks from MySQL: ${loadError.message}`)
      })
      .finally(() => {
        if (active) setIsLoading(false)
      })

    return () => {
      active = false
    }
  }, [])

  const runMutation = async (path, method, body) => {
    try {
      setError('')
      applyBoard(await requestBoard(path, {
        method,
        ...(body ? { body: JSON.stringify(body) } : {}),
      }))
      return true
    } catch (mutationError) {
      setError(`Database update failed: ${mutationError.message}`)
      return false
    }
  }

  const addTask = (text, status) =>
    runMutation('/tasks', 'POST', { text, status })

  const deleteTask = (id, columnId) =>
    runMutation(
      `/tasks/${encodeURIComponent(id)}?columnId=${encodeURIComponent(columnId)}`,
      'DELETE',
    )

  const editTask = (id, columnId, text) =>
    runMutation(`/tasks/${encodeURIComponent(id)}`, 'PUT', {
      columnId,
      text,
    })

  const moveTask = (id, targetStatus, beforeId) =>
    runMutation(`/items/${encodeURIComponent(id)}`, 'PATCH', {
      status: targetStatus,
      beforeId,
    })

  const copyTask = (masterId, targetStatus, beforeId) =>
    runMutation(`/tasks/${encodeURIComponent(masterId)}/copies`, 'POST', {
      status: targetStatus,
      beforeId,
    })

  const reorderTasks = (id, targetStatus, beforeId) =>
    runMutation(`/items/${encodeURIComponent(id)}`, 'PATCH', {
      status: targetStatus,
      beforeId,
    })

  return (
    <TodoBoard
      master={master} // MySQL-backed master tasks for All Tasks.
      items={items} // MySQL-backed status copies for the other columns.
      onAdd={addTask} // Adds a task through the API.
      onDelete={deleteTask} // Deletes a task or copy through the API.
      onEdit={editTask} // Saves a task edit through the API.
      onMove={moveTask} // Moves a copy through the API.
      onCopy={copyTask} // Creates a status copy through the API.
      onReorder={reorderTasks} // Saves copy ordering through the API.
      isLoading={isLoading} // Indicates whether the initial database read is pending.
      error={error} // Displays database and API errors to the user.
    />
  )
}

export default App
