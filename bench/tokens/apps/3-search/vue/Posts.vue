<script setup>
import { ref, watch, onUnmounted } from 'vue'

const query = ref('')
const posts = ref([])
const loading = ref(true)
const error = ref(null)
let timer

async function load() {
  loading.value = true
  error.value = null
  try {
    const r = await fetch('/api/posts?q=' + encodeURIComponent(query.value))
    if (!r.ok) throw new Error(r.statusText)
    posts.value = await r.json()
  } catch (e) {
    error.value = e
  } finally {
    loading.value = false
  }
}

watch(query, () => {
  clearTimeout(timer)
  timer = setTimeout(load, 300)
})
onUnmounted(() => clearTimeout(timer))
load()
</script>

<template>
  <input type="search" v-model="query" placeholder="Search">
  <p v-if="loading">Loading…</p>
  <p v-else-if="error">Failed: {{ error.message }} <button @click="load">Retry</button></p>
  <ul v-else>
    <li v-for="post in posts" :key="post.id">{{ post.title }}</li>
    <li v-if="!posts.length">No posts</li>
  </ul>
</template>
