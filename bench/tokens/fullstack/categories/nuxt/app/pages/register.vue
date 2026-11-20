<script setup>
const form = reactive({ name: '', email: '', password: '', passwordConfirmation: '' })
const errors = ref({})
const busy = ref(false)
const { fetch: refreshSession } = useUserSession()

async function register() {
  busy.value = true
  try {
    await $fetch('/api/auth/register', { method: 'POST', body: form })
    await refreshSession()
    await navigateTo('/dashboard')
  } catch (error) {
    errors.value = error.data?.data?.errors ?? {}
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <h1>Register</h1>
  <form @submit.prevent="register">
    <label>Name <input v-model="form.name"></label>
    <small>{{ errors.name?.[0] }}</small>
    <label>Email <input v-model="form.email" type="email"></label>
    <small>{{ errors.email?.[0] }}</small>
    <label>Password <input v-model="form.password" type="password"></label>
    <small>{{ errors.password?.[0] }}</small>
    <label>Confirm password <input v-model="form.passwordConfirmation" type="password"></label>
    <button :disabled="busy">{{ busy ? 'Creating…' : 'Register' }}</button>
  </form>
  <p>Have an account? <NuxtLink to="/login">Log in</NuxtLink></p>
</template>
