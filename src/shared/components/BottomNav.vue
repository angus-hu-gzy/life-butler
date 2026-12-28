<script setup lang="ts">
import { computed } from 'vue';
import { useRoute, RouterLink } from 'vue-router';
import { Bell, BookOpen, NotebookPen, Sparkles } from 'lucide-vue-next';

const route = useRoute();
const show = computed(() => Boolean(route.meta.isTab));

const tabs = [
  { to: '/reminders', label: '日程提醒', icon: Bell },
  { to: '/study', label: '学习', icon: BookOpen },
  { to: '/memos', label: '备忘', icon: NotebookPen },
  { to: '/butler', label: '管家', icon: Sparkles },
];
</script>

<template>
  <nav
    v-if="show"
    class="fixed bottom-0 left-0 right-0 z-30 pb-safe pointer-events-none"
    aria-label="主导航"
  >
    <div
      class="pointer-events-auto max-w-lg mx-auto bg-surface/95 backdrop-blur border-t border-line px-2 py-1 grid grid-cols-4 gap-1"
    >
      <RouterLink
        v-for="tab in tabs"
        :key="tab.to"
        :to="tab.to"
        class="min-h-[48px] rounded-xl flex flex-col items-center justify-center gap-0.5 transition active:scale-95"
        :class="
          route.path === tab.to
            ? 'text-accent bg-accent-soft/70 font-medium'
            : 'text-ink-muted hover:text-ink hover:bg-subtle/60'
        "
      >
        <component :is="tab.icon" class="w-5 h-5" />
        <span class="text-[11px] leading-tight">{{ tab.label }}</span>
      </RouterLink>
    </div>
  </nav>
</template>
