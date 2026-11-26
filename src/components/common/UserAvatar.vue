<template>
  <img
    v-if="avatarUrl"
    :src="avatarUrl"
    :class="['avatar', sizeClass, extraClass]"
    style="object-fit: cover;"
    :alt="name ?? '成員'"
    :title="title || name || undefined"
  />
  <div
    v-else
    :class="['avatar', sizeClass, extraClass]"
    :style="{ backgroundColor: avatarColor || '#6B8F77', color: 'white' }"
    :title="title || name || undefined"
  >
    {{ displayText }}
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue';

const props = withDefaults(
  defineProps<{
    name?: string | null;
    avatarUrl?: string | null;
    avatarColor?: string | null;
    size?: 'xs' | 'sm' | 'md' | 'lg';
    title?: string;
    extraClass?: string;
  }>(),
  {
    name: '成員',
    avatarUrl: null,
    avatarColor: '#6B8F77',
    size: 'sm',
    title: '',
    extraClass: ''
  }
);

const sizeClass = computed(() => {
  switch (props.size) {
    case 'xs': return 'avatar-xs';
    case 'sm': return 'avatar-sm';
    case 'md': return 'avatar-md';
    case 'lg': return 'avatar-lg';
    default: return 'avatar-sm';
  }
});

const displayText = computed(() => {
  const raw = (props.name || '').trim();
  if (!raw) return '成';

  // 純數字判定（例如學號 11012345），擷取末 2~3 碼提升辨識度
  if (/^\d+$/.test(raw)) {
    return raw.length >= 3 ? raw.slice(-3) : raw;
  }

  // 中文取第一個字，英文取首字母大寫
  return raw.charAt(0).toUpperCase();
});
</script>
