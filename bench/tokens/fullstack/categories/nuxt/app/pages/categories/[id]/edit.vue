<script setup>
// part: auth
definePageMeta({ middleware: 'auth' })
// /part
</script>

<template>
  <CategoryForm :id="$route.params.id" />
</template>
