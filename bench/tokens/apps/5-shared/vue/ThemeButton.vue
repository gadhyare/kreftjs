<script setup>
import { inject } from 'vue'

const settings = inject('settings')
</script>

<template>
  <button @click="settings.theme = settings.theme === 'light' ? 'dark' : 'light'">{{ settings.theme }}</button>
</template>
