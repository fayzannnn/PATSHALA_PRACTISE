import { useState } from 'react'

const STATUSES = ['pending', 'progress', 'done']

export default function TaskCard({
  task, // The task data shown and operated on by this card.
  columnId, // The column id used to choose this card's actions.
  onDelete, // Handler that deletes this task or copy.
  onEdit, // Handler that saves edits to this task.
  onMove, // Handler that moves this copy to another status.
  onCopy, // Handler that copies this master task to Pending.
  onDragStart, // Handler that configures native dragging for this task.
}) {
  const [isEditing, setIsEditing] = useState(false)
  const [draft, setDraft] = useState(task.text)
  const [isDragging, setIsDragging] = useState(false)
  const statusIndex = STATUSES.indexOf(columnId)

  const finishEdit = () => {
    const value = draft.trim().slice(0, 140)
    if (value) onEdit(task.id, columnId, value)
    setIsEditing(false)
  }

  const handleDragStart = (event) => {
    onDragStart(event, task)
    setIsDragging(true)
  }

  return (
    <div
      className={`task${isDragging ? ' dragging' : ''}`}
      data-task-id={task.id}
      draggable={!isEditing}
      onDragStart={handleDragStart}
      onDragEnd={() => setIsDragging(false)}
    >
      {isEditing ? (
        <input
          className="txt task-edit"
          type="text"
          value={draft}
          maxLength={140}
          autoFocus
          onChange={(event) => setDraft(event.target.value)}
          onBlur={finishEdit}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              event.preventDefault()
              event.currentTarget.blur()
            }
            if (event.key === 'Escape') {
              setDraft(task.text)
              setIsEditing(false)
            }
          }}
        />
      ) : (
        <div
          className="txt"
          title="Double-click to edit"
          onDoubleClick={() => {
            setDraft(task.text)
            setIsEditing(true)
          }}
        >
          {task.text}
        </div>
      )}
      <div className="acts">
        {columnId === 'all' ? (
          <button
            type="button"
            aria-label="Copy to Pending"
            onClick={() => onCopy(task.id, 'pending')}
          >
            +
          </button>
        ) : (
          <>
            {statusIndex > 0 && (
              <button
                type="button"
                aria-label="Move to previous list"
                onClick={() => onMove(task.id, STATUSES[statusIndex - 1])}
              >
                ‹
              </button>
            )}
            {statusIndex < STATUSES.length - 1 && (
              <button
                type="button"
                aria-label="Move to next list"
                onClick={() => onMove(task.id, STATUSES[statusIndex + 1])}
              >
                ›
              </button>
            )}
          </>
        )}
        <button
          type="button"
          aria-label="Delete task"
          onClick={() => onDelete(task.id, columnId)}
        >
          ×
        </button>
      </div>
    </div>
  )
}
