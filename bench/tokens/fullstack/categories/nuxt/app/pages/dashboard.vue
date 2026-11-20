<script setup>
definePageMeta({ middleware: 'auth' })
const { user } = useUserSession()
</script>

<template>
  <h1>Dashboard</h1>
  <p>Hello, {{ user.name }}. You are signed in.</p>
</template>
