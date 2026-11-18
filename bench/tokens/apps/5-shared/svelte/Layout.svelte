<script>
  import { setContext } from 'svelte'
  import ThemeButton from './ThemeButton.svelte'

  let { children } = $props()
  const settings = $state({ theme: 'light' })
  setContext('settings', settings)
</script>

<main class={settings.theme}>
  <ThemeButton />
  {@render children()}
</main>
