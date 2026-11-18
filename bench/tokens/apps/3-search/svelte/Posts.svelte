<script>
  let query = $state('')
  let search = $state('')
  let attempt = $state(0)
  let posts = $state([])
  let loading = $state(true)
  let error = $state(null)

  $effect(() => {
    const q = query
    const t = setTimeout(() => (search = q), 300)
    return () => clearTimeout(t)
  })

  $effect(() => {
    attempt
    const controller = new AbortController()
    loading = true
    error = null
    fetch('/api/posts?q=' + encodeURIComponent(search), { signal: controller.signal })
      .then((r) => { if (!r.ok) throw new Error(r.statusText); return r.json() })
      .then((data) => (posts = data))
      .catch((e) => { if (e.name !== 'AbortError') error = e })
      .finally(() => (loading = false))
    return () => controller.abort()
  })
</script>

<input type="search" bind:value={query} placeholder="Search">
{#if loading}
  <p>Loading…</p>
{:else if error}
  <p>Failed: {error.message} <button onclick={() => attempt++}>Retry</button></p>
{:else}
  <ul>
    {#each posts as post (post.id)}
      <li>{post.title}</li>
    {:else}
      <li>No posts</li>
    {/each}
  </ul>
{/if}
