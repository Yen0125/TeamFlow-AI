<template>
  <span class="app-icon" aria-hidden="true">{{ name }}</span>
</template>

<script setup lang="ts">
defineProps<{ name: string }>();
</script>
