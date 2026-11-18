<script>
  import { getContext } from 'svelte'

  const settings = getContext('settings')
</script>

<button onclick={() => (settings.theme = settings.theme === 'light' ? 'dark' : 'light')}>{settings.theme}</button>
