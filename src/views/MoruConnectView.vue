<template>
  <section class="moru-connect card">
    <h1>連結 Moru 與 TeamFlow</h1>

    <template v-if="request">
      <p>授權 Moru 取得你在 TeamFlow 有權存取的專題，並開啟對應的團隊對話。</p>
      <p>目前登入帳號為 <strong>{{ authStore.currentUser?.email }}</strong>。</p>
      <p v-if="error" role="alert">{{ error }}</p>
      <div class="moru-connect-actions">
        <button type="button" class="btn btn-primary" :disabled="busy" @click="decide(true)">
          允許連結
        </button>
        <button type="button" class="btn btn-secondary" :disabled="busy" @click="decide(false)">
          取消
        </button>
      </div>
    </template>

    <template v-else>
      <p role="alert">Moru 授權資料不完整，請回到 Moru 重新開始。</p>
      <RouterLink to="/projects" class="btn btn-secondary">回專題總覽</RouterLink>
    </template>
  </section>
</template>

<script setup lang="ts">
import { computed, ref } from 'vue';
import { useRoute } from 'vue-router';
import { api } from '../api';
import { readMoruLink } from '../router/moru-link';
import { useAuthStore } from '../stores/auth';

const route = useRoute();
const authStore = useAuthStore();
const request = computed(() => readMoruLink(route.query));
const busy = ref(false);
const error = ref('');

async function decide(approve: boolean) {
  if (!request.value || busy.value) return;
  busy.value = true;
  error.value = '';
  try {
    const { redirectUrl } = await api.authorizeMoru(request.value, approve);
    window.location.replace(redirectUrl);
  } catch (err) {
    error.value = err instanceof Error ? err.message : '目前無法連結 Moru，請稍後再試。';
    busy.value = false;
  }
}
</script>
