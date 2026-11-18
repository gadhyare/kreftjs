<script setup>
import { ref, computed } from 'vue'

const todos = ref([])
const text = ref('')
const left = computed(() => todos.value.filter((t) => !t.done).length)

function add() {
  if (!text.value.trim()) return
  todos.value.push({ id: Date.now(), text: text.value, done: false })
  text.value = ''
}

function remove(todo) {
  todos.value = todos.value.filter((t) => t !== todo)
}
</script>

<template>
  <form @submit.prevent="add">
    <input v-model="text" placeholder="New todo">
  </form>
  <ul>
    <li v-for="todo in todos" :key="todo.id">
      <input type="checkbox" v-model="todo.done"> {{ todo.text }}
      <button @click="remove(todo)">×</button>
    </li>
    <li v-if="!todos.length">Nothing yet</li>
  </ul>
  <p>{{ left }} left</p>
</template>
