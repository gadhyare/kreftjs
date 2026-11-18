import { useState } from 'react'

export default function Todos() {
  const [todos, setTodos] = useState([])
  const [text, setText] = useState('')
  const left = todos.filter((t) => !t.done).length

  function add(e) {
    e.preventDefault()
    if (!text.trim()) return
    setTodos([...todos, { id: Date.now(), text, done: false }])
    setText('')
  }

  function toggle(todo) {
    setTodos(todos.map((t) => (t.id === todo.id ? { ...t, done: !t.done } : t)))
  }

  function remove(todo) {
    setTodos(todos.filter((t) => t.id !== todo.id))
  }

  return (
    <>
      <form onSubmit={add}>
        <input value={text} onChange={(e) => setText(e.target.value)} placeholder="New todo" />
      </form>
      <ul>
        {todos.length ? todos.map((todo) => (
          <li key={todo.id}>
            <input type="checkbox" checked={todo.done} onChange={() => toggle(todo)} /> {todo.text}
            <button onClick={() => remove(todo)}>×</button>
          </li>
        )) : <li>Nothing yet</li>}
      </ul>
      <p>{left} left</p>
    </>
  )
}
