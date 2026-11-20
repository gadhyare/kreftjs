<!-- new and edit: the API checks the fields; a 422 shows each message under its field -->
<script setup>
const props = defineProps({ id: String })
const form = reactive({ name: '', slug: '', status: 'active', parentId: '', description: '' })
const errors = ref({})
const busy = ref(false)
const { data: parents } = await useFetch('/api/categories/options')

if (props.id) {
  const { data: category } = await useFetch(`/api/categories/${props.id}`)
  const { name, slug, status, parentId, description } = category.value
  Object.assign(form, { name, slug, status, parentId: parentId ?? '', description: description ?? '' })
}

async function save() {
  busy.value = true
  try {
    const saved = await $fetch(props.id ? `/api/categories/${props.id}` : '/api/categories', {
      method: props.id ? 'PUT' : 'POST',
      body: form,
    })
    await navigateTo(`/categories/${saved.id}`)
  } catch (error) {
    errors.value = error.data?.data?.errors ?? {}
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <h1>{{ id ? 'Edit category' : 'New category' }}</h1>
  <form @submit.prevent="save">
    <label>Name <input v-model="form.name"></label>
    <small>{{ errors.name?.[0] }}</small>
    <label>Slug <input v-model="form.slug" placeholder="Made from the name when empty"></label>
    <small>{{ errors.slug?.[0] }}</small>
    <label>
      Parent
      <select v-model="form.parentId">
        <option value="">None</option>
        <option v-for="p in parents.filter((p) => p.id != id)" :key="p.id" :value="p.id">{{ p.name }}</option>
      </select>
    </label>
    <small>{{ errors.parentId?.[0] }}</small>
    <label>
      Status
      <select v-model="form.status">
        <option value="active">Active</option>
        <option value="hidden">Hidden</option>
      </select>
    </label>
    <small>{{ errors.status?.[0] }}</small>
    <label>Description <textarea v-model="form.description" /></label>
    <small>{{ errors.description?.[0] }}</small>
    <button :disabled="busy">{{ busy ? 'Saving…' : 'Save' }}</button>
    <NuxtLink :to="id ? `/categories/${id}` : '/categories'">Cancel</NuxtLink>
  </form>
</template>
