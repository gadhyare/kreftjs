<!-- /categories/:id: one category, its parent and its subcategories -->
<script setup>
// part: auth
definePageMeta({ middleware: 'auth' })
// /part
const route = useRoute()
const { data: category, status, error } = await useFetch(() => `/api/categories/${route.params.id}`)

async function remove() {
  if (!confirm(`Delete ${category.value.name}?`)) return
  await $fetch(`/api/categories/${route.params.id}`, { method: 'DELETE' })
  await navigateTo('/categories')
}
</script>

<template>
  <p v-if="status === 'pending'">Loading…</p>
  <p v-else-if="error">{{ error.message }}</p>
  <template v-else>
    <h1>{{ category.name }}</h1>
    <dl>
      <dt>Slug</dt><dd>{{ category.slug }}</dd>
      <dt>Status</dt><dd>{{ category.status }}</dd>
      <dt>Parent</dt>
      <dd>
        <NuxtLink v-if="category.parent" :to="`/categories/${category.parent.id}`">{{ category.parent.name }}</NuxtLink>
        <template v-else>None</template>
      </dd>
      <dt>Description</dt><dd>{{ category.description || '—' }}</dd>
      <dt>Created</dt><dd>{{ new Date(category.createdAt).toLocaleDateString() }}</dd>
    </dl>
    <h2>Subcategories</h2>
    <ul>
      <li v-for="child in category.children" :key="child.id">
        <NuxtLink :to="`/categories/${child.id}`">{{ child.name }}</NuxtLink>
      </li>
      <li v-if="!category.children.length">None</li>
    </ul>
    <NuxtLink :to="`/categories/${category.id}/edit`">Edit</NuxtLink>
    <button @click="remove">Delete</button>
  </template>
</template>
