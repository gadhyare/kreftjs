<script setup>
import { ref, computed } from 'vue'

const count = ref(0)
const double = computed(() => count.value * 2)
</script>

<template>
  <button @click="count++">Clicked {{ count }} times</button>
  <p>Double: {{ double }}</p>
</template>
