<script setup>
import { computed, onMounted, ref } from 'vue'

const SAMPLE = `function greet(name) {
  return 'Hello, ' + name + '!'
}

console.log(greet('Kreft'))
`

const code = ref(SAMPLE)
const language = ref('javascript')
const saved = ref(false)
const dark = ref(false)
const lines = computed(() => code.value.split('\n'))
const numbers = computed(() => lines.value.map((_, i) => i + 1).join('\n'))

onMounted(() => {
  const stored = localStorage.getItem('simple-editor')
  if (stored !== null) code.value = stored
  dark.value = localStorage.getItem('editor-theme') === 'dark'
  document.documentElement.dataset.theme = dark.value ? 'dark' : 'light'
})

function save() {
  localStorage.setItem('simple-editor', code.value)
  saved.value = true
  setTimeout(() => (saved.value = false), 1600)
}
function reset() { code.value = SAMPLE; saved.value = false }
function download() {
  const ext = language.value === 'html' ? 'html' : language.value === 'css' ? 'css' : 'js'
  const url = URL.createObjectURL(new Blob([code.value], { type: 'text/plain' }))
  const a = document.createElement('a')
  a.href = url
  a.download = `snippet.${ext}`
  a.click()
  URL.revokeObjectURL(url)
}
function toggleTheme() {
  dark.value = !dark.value
  localStorage.setItem('editor-theme', dark.value ? 'dark' : 'light')
  document.documentElement.dataset.theme = dark.value ? 'dark' : 'light'
}
</script>

<template>
  <main class="editor-app">
    <header class="bar">
      <div class="brand"><span class="mark">&lt;/&gt;</span><b>Kreft editor</b></div>
      <div class="actions">
        <select v-model="language" aria-label="Language">
          <option value="javascript">JavaScript</option>
          <option value="html">HTML</option>
          <option value="css">CSS</option>
        </select>
        <button @click="save">{{ saved ? 'Saved' : 'Save' }}</button>
        <button @click="download">Download</button>
        <button @click="reset">Reset</button>
        <button class="icon" @click="toggleTheme" aria-label="Toggle theme">{{ dark ? 'Light' : 'Dark' }}</button>
      </div>
    </header>

    <section class="workspace">
      <pre class="numbers" aria-hidden="true">{{ numbers }}</pre>
      <textarea v-model="code" spellcheck="false" aria-label="Code" @input="saved = false"></textarea>
    </section>

    <footer class="status"><span>{{ lines.length }} lines</span><span>{{ code.length }} characters</span><span>{{ saved ? 'Saved locally' : 'Local draft' }}</span></footer>
  </main>
</template>
