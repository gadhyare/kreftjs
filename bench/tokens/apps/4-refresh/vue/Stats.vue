<script setup>
import { ref, onMounted, onUnmounted } from 'vue'

const stats = ref(null)
const updated = ref(new Date())
let id

async function load() {
  stats.value = await (await fetch('/api/stats')).json()
  updated.value = new Date()
}

onMounted(() => {
  load()
  id = setInterval(load, 30000)
})
onUnmounted(() => clearInterval(id))
</script>

<template>
  <p>Visitors: {{ stats ? stats.visitors : '…' }}</p>
  <small>Updated {{ updated.toLocaleTimeString() }}</small>
</template>
