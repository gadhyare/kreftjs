<script>
  let stats = $state(null)
  let updated = $state(new Date())

  async function load() {
    stats = await (await fetch('/api/stats')).json()
    updated = new Date()
  }

  $effect(() => {
    load()
    const id = setInterval(load, 30000)
    return () => clearInterval(id)
  })
</script>

<p>Visitors: {stats ? stats.visitors : '…'}</p>
<small>Updated {updated.toLocaleTimeString()}</small>
