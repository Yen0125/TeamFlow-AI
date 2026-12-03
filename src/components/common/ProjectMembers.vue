<template>
  <div class="project-member-stack">
    <UserAvatar v-for="member in members.slice(0, 4)" :key="member.id" :name="member.name"
      :avatar-url="member.avatar" :avatar-color="member.avatarColor" size="xs" />
    <span v-if="members.length > 4" class="mono-metadata">+{{ members.length - 4 }}</span>
    <span v-if="!members.length" class="mono-metadata">尚無成員</span>
  </div>
</template>

<script setup lang="ts">
import UserAvatar from './UserAvatar.vue';
import type { Member } from '../../types';

defineProps<{ members: Member[] }>();
</script>
