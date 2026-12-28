<script setup lang="ts">
import { onMounted, computed } from 'vue';
import { RouterView, useRoute, useRouter } from 'vue-router';
import TopBar from '@/shared/components/TopBar.vue';
import BottomNav from '@/shared/components/BottomNav.vue';
import FatFishPet from '@/modules/butler/FatFishPet.vue';
import { useSettingsStore } from '@/modules/settings/settingsStore';
import { useButlerStore } from '@/modules/butler/butlerStore';
import { useReminderStore } from '@/modules/reminders/reminderStore';
import { bindNativeSchedulerListeners, isInDndWindow, reconcileSchedules } from '@/modules/reminders/scheduler';
import { platformBridge } from '@/platform';
import { requestPersistentStorage } from '@/repositories/db';

const route = useRoute();
const router = useRouter();
const settingsStore = useSettingsStore();
const butlerStore = useButlerStore();
const reminderStore = useReminderStore();

const isTabPage = computed(() => Boolean(route.meta.isTab));
const showPet = computed(
  () =>
    settingsStore.settings.pet.enabled &&
    (settingsStore.settings.pet.scope === 'global' || route.path === '/butler'),
);
const pendingReminderCount = computed(
  () => reminderStore.overdueReminders.length + reminderStore.todayReminders.length,
);
const inDnd = computed(() => {
  const b = settingsStore.settings.briefing;
  return isInDndWindow(b.dndEnabled, b.dndStart, b.dndEnd);
});

onMounted(async () => {
  await Promise.all([settingsStore.load(), platformBridge.init(), requestPersistentStorage()]);
  await reconcileSchedules();
  await bindNativeSchedulerListeners(router, () => reminderStore.load());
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

    <FatFishPet
      :enabled="showPet"
      :mood="butlerStore.petMood"
      :external-bubble="butlerStore.petBubble"
      :external-thought="butlerStore.petThought"
      :pending-count="pendingReminderCount"
      :in-dnd="inDnd"
      @open-butler="router.push('/butler')"
    />
  </div>
</template>
