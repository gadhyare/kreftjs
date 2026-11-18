<script>
  let todos = $state([])
  let text = $state('')
  let left = $derived(todos.filter((t) => !t.done).length)

  function add(e) {
    e.preventDefault()
    if (!text.trim()) return
    todos.push({ id: Date.now(), text, done: false })
    text = ''
  }

  function remove(todo) {
    todos = todos.filter((t) => t !== todo)
  }
</script>

<form onsubmit={add}>
  <input bind:value={text} placeholder="New todo">
</form>
<ul>
  {#each todos as todo (todo.id)}
    <li>
      <input type="checkbox" bind:checked={todo.done}> {todo.text}
      <button onclick={() => remove(todo)}>×</button>
    </li>
  {:else}
    <li>Nothing yet</li>
  {/each}
</ul>
<p>{left} left</p>
