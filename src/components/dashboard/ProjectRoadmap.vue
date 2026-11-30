<template>
  <section class="project-roadmap card" aria-labelledby="project-roadmap-title">
    <header class="project-roadmap-header">
      <h3 id="project-roadmap-title">專案路線圖</h3>
      <p v-if="stages.length">{{ stages.length }} 個階段</p>
    </header>

    <ol v-if="stages.length" class="project-roadmap-stages">
      <li v-for="stage in stages" :key="stage.id">
        <RouterLink
          :to="{ name: 'Tasks', query: { phase: stage.id } }"
          class="project-roadmap-stage"
          :class="{ 'is-complete': stage.total > 0 && stage.done === stage.total, 'has-blockers': stage.blocked > 0 }"
        >
          <span class="project-roadmap-block" aria-hidden="true"><span></span></span>
          <span class="project-roadmap-details">
            <strong>{{ stage.title }}</strong>
            <span>{{ stage.total ? `${stage.done} / ${stage.total} 項完成` : '尚無任務' }}</span>
            <span v-if="stage.blocked" class="project-roadmap-blockers">{{ stage.blocked }} 項需要協助</span>
          </span>
          <span class="project-roadmap-arrow" aria-hidden="true">→</span>
        </RouterLink>
      </li>
    </ol>
    <p v-else class="project-roadmap-empty">
      尚未建立階段分區。
      <RouterLink :to="{ name: 'Tasks' }">前往任務清單</RouterLink>
    </p>
  </section>
</template>

<script setup lang="ts">
import { computed } from 'vue';
import type { Project } from '../../types';

const props = defineProps<{ project: Project }>();

const stages = computed(() => {
  const stages = [...props.project.phases]
    .sort((a, b) => (a.order || 0) - (b.order || 0))
    .map(({ id, title }) => ({ id, title, total: 0, done: 0, blocked: 0 }));
  const stagesById = new Map(stages.map(stage => [stage.id, stage]));

  for (const task of props.project.tasks) {
    const stage = stagesById.get(task.phaseId);
    if (!stage) continue;
    stage.total += 1;
    if (task.status === 'done') stage.done += 1;
    if (task.status === 'blocked') stage.blocked += 1;
  }

  return stages;
});
</script>
