<script setup>
import { reactive, provide } from 'vue'
import ThemeButton from './ThemeButton.vue'

const settings = reactive({ theme: 'light' })
provide('settings', settings)
</script>

<template>
  <main :class="settings.theme">
    <ThemeButton />
    <slot />
  </main>
</template>
