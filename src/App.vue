<script setup lang="ts">
import { onMounted, computed } from 'vue';
import { RouterView, useRoute } from 'vue-router';
import TopBar from '@/shared/components/TopBar.vue';
import BottomNav from '@/shared/components/BottomNav.vue';
import { useSettingsStore } from '@/modules/settings/settingsStore';
import { platformBridge } from '@/platform';
import { requestPersistentStorage } from '@/repositories/db';

const route = useRoute();
const settingsStore = useSettingsStore();

const isTabPage = computed(() => Boolean(route.meta.isTab));

onMounted(async () => {
  await Promise.all([settingsStore.load(), platformBridge.init(), requestPersistentStorage()]);
});
</script>

<template>
  <div class="min-h-dvh bg-canvas text-ink">
    <div
      class="max-w-lg mx-auto min-h-dvh flex flex-col bg-canvas md:border-x md:border-line/70 relative"
    >
      <TopBar />
      <main :class="isTabPage ? 'flex-1 pb-24' : 'flex-1 pb-8'">
        <RouterView />
      </main>
      <BottomNav />
    </div>
  </div>
</template>
