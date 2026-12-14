import { useState } from 'react'
import TaskCard from './TaskCard'

function findBeforeId(list, clientY) {
  const cards = [...list.querySelectorAll('.task:not(.dragging)')]
  const nextCard = cards.find((card) => {
    const bounds = card.getBoundingClientRect()
    return clientY < bounds.top + bounds.height / 2
  })

  return nextCard?.dataset.taskId
}

export default function Column({
  title, // The heading displayed above this column.
  tasks, // The master tasks or status copies shown in this column.
  columnId, // The id used to identify this column's behavior and styling.
  onDelete, // Handler that deletes a task or status copy.
  onEdit, // Handler that saves an edited task.
  onMove, // Handler that moves a task into another status.
  onCopy, // Handler that copies a master task into a status.
  onReorder, // Handler that places a dragged copy in its new order.
  onAdd, // Handler that adds a master task to All Tasks.
  isLoading, // Disables task creation until the board finishes loading.
  addTaskForm: AddTaskForm, // Form rendered only in the All Tasks column.
}) {
  const [isOver, setIsOver] = useState(false)

  const handleDrop = (event) => {
    event.preventDefault()
    setIsOver(false)

    if (columnId === 'all') return

    const sourceColumn = event.dataTransfer.getData(
      'application/x-task-board-column',
    )
    const taskId = event.dataTransfer.getData('text/plain')
    if (!taskId) return

    const beforeId = findBeforeId(event.currentTarget, event.clientY)
    if (sourceColumn === 'all') {
      onCopy(taskId, columnId, beforeId)
    } else if (sourceColumn === columnId) {
      onReorder(taskId, columnId, beforeId)
    } else {
      onMove(taskId, columnId, beforeId)
    }
  }

  const handleDragOver = (event) => {
    if (columnId !== 'all') {
      event.preventDefault()
      event.dataTransfer.dropEffect =
        event.dataTransfer.effectAllowed === 'copy' ? 'copy' : 'move'
      setIsOver(true)
    }
  }

  const handleTaskDragStart = (event, task) => {
    event.dataTransfer.setData('text/plain', task.id)
    event.dataTransfer.setData('application/x-task-board-column', columnId)
    event.dataTransfer.effectAllowed = columnId === 'all' ? 'copy' : 'move'
  }

  const handleDragLeave = (event) => {
    if (!event.currentTarget.contains(event.relatedTarget)) {
      setIsOver(false)
    }
  }

  return (
    <section className="col" data-col={columnId}>
      <div className="col-head">
        <h2>{title}</h2>
        <span className="count">{tasks.length}</span>
      </div>
      {AddTaskForm && (
        <div className="all-task-add">
          <AddTaskForm onAdd={onAdd} disabled={isLoading} />
        </div>
      )}
      <div
        className={`list${isOver ? ' over' : ''}`}
        data-col={columnId}
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
      >
        {tasks.map((task) => (
          <TaskCard
            key={task.id}
            task={task} // The task or copy rendered by this card.
            columnId={columnId} // Identifies this card's source column.
            onDelete={onDelete} // Passes the delete handler to this card.
            onEdit={onEdit} // Passes the edit handler to this card.
            onMove={onMove} // Passes the move handler to this card.
            onCopy={onCopy} // Passes the copy handler to this card.
            onDragStart={handleTaskDragStart} // Configures this card's native drag.
          />
        ))}
      </div>
    </section>
  )
}
