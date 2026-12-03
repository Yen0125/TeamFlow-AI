<template>
  <button type="button" class="btn btn-icon btn-subtle theme-toggle"
    :title="label" :aria-label="label" @click="ui.toggleTheme">
    <AppIcon :name="ui.isDark ? 'light_mode' : 'dark_mode'" />
  </button>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import { useUiStore } from '../../stores/ui';
import AppIcon from './AppIcon.vue';

const ui = useUiStore();
const label = computed(() => ui.isDark ? '切換至淺色模式' : '切換至深色模式');
</script>
