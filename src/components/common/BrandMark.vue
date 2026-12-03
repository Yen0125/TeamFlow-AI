<template>
  <span class="brand-mark"><AppIcon name="layers" /></span>
  <span class="brand-wordmark">TeamFlow</span>
  <span v-if="showVersion" class="brand-version">v{{ displayVersion }}</span>
</template>

<script setup lang="ts">
import AppIcon from './AppIcon.vue';
import { version } from '../../../package.json';

defineProps<{ showVersion?: boolean }>();
const displayVersion = version.split('.').slice(0, 2).join('.');
</script>
