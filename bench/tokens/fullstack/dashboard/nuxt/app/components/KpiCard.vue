<script setup>
defineProps({ label: String, value: String, hint: String })
</script>

<template>
  <article class="kpi">
    <small>{{ label }}</small>
    <strong>{{ value }}</strong>
    <span v-if="hint">{{ hint }}</span>
  </article>
</template>
