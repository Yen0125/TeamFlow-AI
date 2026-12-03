<template>
  <div class="view-container">
    <WorkspaceHeader />
    <KanbanBoard v-if="projectStore.activeProject" />
    <div v-else class="empty-state card">
      <p>請先由「專案總覽」選擇或建立一個專案。</p>
    </div>
  </div>
</template>

<script setup lang="ts">
import { useProjectStore } from '../stores/project';
import WorkspaceHeader from '../components/layout/WorkspaceHeader.vue';
import KanbanBoard from '../components/kanban/KanbanBoard.vue';

const projectStore = useProjectStore();

</script>
