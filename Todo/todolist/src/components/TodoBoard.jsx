import AddTaskForm from './AddTaskForm'
import Column from './Column'
import './TodoBoard.css'

const COLUMNS = [
  { id: 'all', title: 'All Tasks' },
  { id: 'pending', title: 'Pending' },
  { id: 'progress', title: 'In Progress' },
  { id: 'done', title: 'Completed' },
]

export default function TodoBoard({
  master, // Master tasks displayed in All Tasks.
  items, // Status-specific copies displayed in their columns.
  onAdd, // Adds a master task and its optional status copy.
  onDelete, // Deletes a master task or one status copy.
  onEdit, // Edits a master task or an individual status copy.
  onMove, // Moves a copy between status columns.
  onCopy, // Creates a status copy of a master task.
  onReorder, // Reorders a copy within or between status columns.
  isLoading, // Shows whether the first database read is still pending.
  error, // Error message from the database API, when present.
}) {
  const completedCount = items.filter((item) => item.status === 'done').length
  const summary = master.length
    ? `${master.length} tasks in total, ${completedCount} completed`
    : 'No tasks yet. Add your first one.'

  return (
    <>
      <header className="board-header">
        <div>
          <h1>Task board</h1>
          <p className="sub">{summary}</p>
        </div>
      </header>

      {error && (
        <p className="board-message board-error" role="alert">
          {error}
        </p>
      )}
      {isLoading && (
        <p className="board-message" role="status">
          Loading tasks from MySQL…
        </p>
      )}

      <main className="board">
        {COLUMNS.map(({ id, title }) => (
          <Column
            key={id}
            title={title} // The visible title for this board column.
            tasks={
              id === 'all'
                ? master
                : items.filter((item) => item.status === id)
            } // The tasks to display in this column.
            columnId={id} // Identifies this column for copy, move, and delete.
            onDelete={onDelete} // Passes the delete handler to each task card.
            onEdit={onEdit} // Passes the edit handler to each task card.
            onMove={onMove} // Passes the move handler to each task card.
            onCopy={onCopy} // Passes the copy handler to each task card.
            onReorder={onReorder} // Passes the reorder handler to each task card.
            onAdd={onAdd} // Adds a master task from the All Tasks column.
            isLoading={isLoading} // Disables the All Tasks form until data loads.
            addTaskForm={id === 'all' ? AddTaskForm : null}
          />
        ))}
      </main>
    </>
  )
}
