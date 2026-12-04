<script setup>
async function logout() {
  await $fetch('/api/auth/logout', { method: 'POST' })
  await navigateTo('/login')
}
</script>

<template>
  <header>
    <NuxtLink to="/">Dashboard</NuxtLink>
    <button @click="logout">Sign out</button>
  </header>
  <main><slot /></main>
</template>
