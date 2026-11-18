<script>
  let count = $state(0)
  let double = $derived(count * 2)
</script>

<button onclick={() => count++}>Clicked {count} times</button>
<p>Double: {double}</p>
