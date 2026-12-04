<script setup>
const email = ref('')
const password = ref('')
const error = ref('')

async function submit() {
  error.value = ''
  try {
    await $fetch('/api/auth/login', { method: 'POST', body: { email: email.value, password: password.value } })
    await navigateTo('/')
  } catch (e) { error.value = e?.data?.message || 'Sign in failed' }
}
</script>

<template>
  <h1>Sign in</h1>
  <p v-if="error">{{ error }}</p>
  <form @submit.prevent="submit">
    <input type="email" v-model="email" required />
    <input type="password" v-model="password" required />
    <button>Sign in</button>
  </form>
  <NuxtLink to="/register">Create account</NuxtLink>
</template>
