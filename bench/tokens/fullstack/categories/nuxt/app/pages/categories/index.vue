<!-- /categories: the list, its filters in the address (?q=&status=&parentId=&sort=&page=) -->
<script setup>
// part: auth
definePageMeta({ middleware: 'auth' })
// /part
const route = useRoute()
const router = useRouter()
const { data: list, status, error, refresh } = await useFetch('/api/categories', { query: computed(() => route.query) })
// part: filters
const { data: parents } = await useFetch('/api/categories/options')
const q = ref(route.query.q ?? '')

watch(q, (value, old, onCleanup) => {
  const timer = setTimeout(() => filter('q', value), 300)
  onCleanup(() => clearTimeout(timer))
})

function filter(key, value) {
  router.replace({ query: { ...route.query, [key]: value || undefined, page: undefined } })
}
function go(page) {
  router.replace({ query: { ...route.query, page } })
}
// /part

async function remove(category) {
  if (!confirm(`Delete ${category.name}?`)) return
  await $fetch(`/api/categories/${category.id}`, { method: 'DELETE' })
  await refresh()
}
</script>

<template>
  <h1>Categories</h1>
  <NuxtLink to="/categories/new">New category</NuxtLink>

  <!-- part: filters -->
  <p>
    <input v-model="q" type="search" placeholder="Search by name">
    <select :value="route.query.status ?? ''" @change="filter('status', $event.target.value)">
      <option value="">Any status</option>
      <option value="active">Active</option>
      <option value="hidden">Hidden</option>
    </select>
    <select :value="route.query.parentId ?? ''" @change="filter('parentId', $event.target.value)">
      <option value="">Any parent</option>
      <option value="none">No parent</option>
      <option v-for="p in parents" :key="p.id" :value="p.id">{{ p.name }}</option>
    </select>
    <select :value="route.query.sort ?? 'newest'" @change="filter('sort', $event.target.value)">
      <option value="newest">Newest</option>
      <option value="oldest">Oldest</option>
      <option value="name">Name A–Z</option>
      <option value="-name">Name Z–A</option>
    </select>
  </p>
  <!-- /part -->

  <p v-if="status === 'pending' && !list">Loading…</p>
  <p v-else-if="error">{{ error.message }} <button @click="refresh()">Retry</button></p>
  <template v-else>
    <table>
      <thead>
        <tr><th>Name</th><th>Parent</th><th>Status</th><th /></tr>
      </thead>
      <tbody>
        <tr v-for="category in list.data" :key="category.id">
          <td><NuxtLink :to="`/categories/${category.id}`">{{ category.name }}</NuxtLink></td>
          <td>{{ category.parent?.name ?? '—' }}</td>
          <td>{{ category.status }}</td>
          <td>
            <NuxtLink :to="`/categories/${category.id}/edit`">Edit</NuxtLink>
            <button @click="remove(category)">Delete</button>
          </td>
        </tr>
        <tr v-if="!list.data.length"><td colspan="4">No categories match.</td></tr>
      </tbody>
    </table>
    <!-- part: filters -->
    <p>
      <button :disabled="list.page <= 1" @click="go(list.page - 1)">Previous</button>
      Page {{ list.page }} of {{ list.lastPage }} ({{ list.total }} categories)
      <button :disabled="list.page >= list.lastPage" @click="go(list.page + 1)">Next</button>
    </p>
    <!-- /part -->
  </template>
</template>
