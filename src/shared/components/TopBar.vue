<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { ArrowLeft, BookMarked, Settings } from 'lucide-vue-next';

const route = useRoute();
const router = useRouter();

const pageTitle = computed(() => (route.meta.title as string) || '拾光管家');
const isTabPage = computed(() => Boolean(route.meta.isTab));

function goBack(): void {
  if (window.history.length > 1) {
    router.back();
  } else {
    router.push('/reminders');
  }
}
</script>

<template>
  <header
    class="sticky top-0 z-30 pt-safe bg-surface/90 backdrop-blur border-b border-line"
  >
    <div class="h-14 px-3 flex items-center justify-between gap-2">
      <div class="flex items-center gap-1 min-w-0">
        <button
          v-if="!isTabPage"
          type="button"
          class="w-11 h-11 rounded-full flex items-center justify-center text-ink hover:bg-subtle active:scale-95 transition"
          aria-label="返回"
          @click="goBack"
        >
          <ArrowLeft class="w-5 h-5" />
        </button>
        <h1 class="text-lg font-semibold tracking-tight truncate px-1">
          {{ pageTitle }}
        </h1>
      </div>

      <div v-if="isTabPage" class="flex items-center gap-0.5 shrink-0">
        <button
          type="button"
          class="w-11 h-11 rounded-full flex items-center justify-center text-ink-muted hover:text-ink hover:bg-subtle active:scale-95 transition"
          aria-label="记忆库"
          title="记忆库"
          @click="router.push('/memory')"
        >
          <BookMarked class="w-5 h-5" />
        </button>
        <button
          type="button"
          class="w-11 h-11 rounded-full flex items-center justify-center text-ink-muted hover:text-ink hover:bg-subtle active:scale-95 transition"
          aria-label="设置"
          title="设置"
          @click="router.push('/settings')"
        >
          <Settings class="w-5 h-5" />
        </button>
      </div>
    </div>
  </header>
</template>
