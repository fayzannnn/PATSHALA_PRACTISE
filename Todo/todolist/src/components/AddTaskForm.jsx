import { useState } from 'react'

export default function AddTaskForm({
  onAdd, // Callback that adds the new task to the board.
  disabled, // Disables submission until the initial database load completes.
}) {
  const [text, setText] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)

  const handleSubmit = async (event) => {
    event.preventDefault()
    const value = text.trim()
    if (!value || isSubmitting) return

    setIsSubmitting(true)
    try {
      if (await onAdd(value, 'all')) setText('')
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <form className="add-task-form" onSubmit={handleSubmit}>
      <input
        type="text"
        value={text}
        onChange={(event) => setText(event.target.value)}
        placeholder="What needs doing?"
        aria-label="New task"
        maxLength={140}
        required
        disabled={disabled || isSubmitting}
      />
      <button className="add" type="submit" disabled={disabled || isSubmitting}>
        {isSubmitting ? 'Saving…' : 'Add task'}
      </button>
    </form>
  )
}
