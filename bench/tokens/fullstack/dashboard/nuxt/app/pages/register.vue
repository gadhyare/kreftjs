<script setup>
const name = ref('')
const email = ref('')
const password = ref('')
const error = ref('')

async function submit() {
  error.value = ''
  try {
    await $fetch('/api/auth/register', { method: 'POST', body: { name: name.value, email: email.value, password: password.value } })
    await navigateTo('/')
  } catch (e) { error.value = e?.data?.message || 'Registration failed' }
}
</script>

<template>
  <h1>Create account</h1>
  <p v-if="error">{{ error }}</p>
  <form @submit.prevent="submit">
    <input v-model="name" required />
    <input type="email" v-model="email" required />
    <input type="password" v-model="password" required />
    <button>Create account</button>
  </form>
  <NuxtLink to="/login">Sign in</NuxtLink>
</template>
