<template>
  <div class="project-completion">
    <progress :value="value" max="100" aria-label="任務完成率"></progress>
    <span class="mono-metadata" aria-hidden="true">{{ value }}%</span>
  </div>
</template>

<script setup lang="ts">
defineProps<{ value: number }>();
</script>
