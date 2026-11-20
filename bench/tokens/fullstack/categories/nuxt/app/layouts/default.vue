<!-- every page sits in here: the menu, with who is signed in -->
<script setup>
// part: auth
const { loggedIn, user, clear } = useUserSession()

async function logout() {
  await clear()
  await navigateTo('/login')
}
// /part
</script>

<template>
  <nav>
    <NuxtLink to="/dashboard">Dashboard</NuxtLink>
    <NuxtLink to="/categories">Categories</NuxtLink>
    <!-- part: auth -->
    <template v-if="loggedIn">
      <span>{{ user.name }}</span>
      <button @click="logout">Log out</button>
    </template>
    <template v-else>
      <NuxtLink to="/login">Log in</NuxtLink>
      <NuxtLink to="/register">Register</NuxtLink>
    </template>
    <!-- /part -->
  </nav>
  <main><slot /></main>
</template>
