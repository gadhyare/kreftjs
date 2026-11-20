<script setup>
const form = reactive({ email: '', password: '' })
const problem = ref('')
const busy = ref(false)
const { fetch: refreshSession } = useUserSession()

async function login() {
  busy.value = true
  try {
    await $fetch('/api/auth/login', { method: 'POST', body: form })
    await refreshSession()
    await navigateTo('/dashboard')
  } catch (error) {
    problem.value = error.data?.message
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <h1>Log in</h1>
  <form @submit.prevent="login">
    <label>Email <input v-model="form.email" type="email"></label>
    <small>{{ problem }}</small>
    <label>Password <input v-model="form.password" type="password"></label>
    <button :disabled="busy">{{ busy ? 'Logging in…' : 'Log in' }}</button>
  </form>
  <p>No account? <NuxtLink to="/register">Register</NuxtLink></p>
</template>
