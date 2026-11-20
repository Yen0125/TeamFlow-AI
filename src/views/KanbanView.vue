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
import { onMounted } from 'vue';
import { useProjectStore } from '../stores/project';
import WorkspaceHeader from '../components/layout/WorkspaceHeader.vue';
import KanbanBoard from '../components/kanban/KanbanBoard.vue';

const projectStore = useProjectStore();

onMounted(async () => {
  if (projectStore.projects.length === 0) {
    await projectStore.fetchProjects();
  }
});
</script>

<style scoped>
.view-container {
  max-width: 1600px;
  margin: 0 auto;
  padding: 0.85rem 1rem;
  box-sizing: border-box;
}
</style>
