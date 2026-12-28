<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import dayjs from 'dayjs';
import { X } from 'lucide-vue-next';
import type { MoodEntry } from '@/domain/types';
import { moodRepo } from '@/repositories/localRepos';
import { NON_MEDICAL_DISCLAIMER } from '@/domain/safety';
import TrendLineSvg, { type TrendPoint } from '@/shared/components/TrendLineSvg.vue';

const props = defineProps<{
  open: boolean;
}>();

const emit = defineEmits<{
  close: [];
}>();

const days = ref<7 | 14>(7);
const entries = ref<MoodEntry[]>([]);

watch(
  [() => props.open, days],
  async ([isOpen]) => {
    if (!isOpen) return;
    const to = dayjs().format('YYYY-MM-DD');
    const from = dayjs().subtract(days.value - 1, 'day').format('YYYY-MM-DD');
    entries.value = await moodRepo.list({ from, to });
  },
  { immediate: true },
);

const trendPoints = computed<TrendPoint[]>(() => {
  const byDate = new Map<string, number[]>();
  for (const e of entries.value) {
    const arr = byDate.get(e.date) ?? [];
    arr.push(e.score);
    byDate.set(e.date, arr);
  }

  const pts: TrendPoint[] = [];
  for (let i = days.value - 1; i >= 0; i -= 1) {
    const d = dayjs().subtract(i, 'day');
    const key = d.format('YYYY-MM-DD');
    const vals = byDate.get(key);
    const avg = vals && vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
    pts.push({ label: d.format('MM/DD'), value: avg ? Number(avg.toFixed(1)) : null });
  }
  return pts;
});

const avgScore = computed(() => {
  if (entries.value.length === 0) return null;
  const sum = entries.value.reduce((a, b) => a + b.score, 0);
  return (sum / entries.value.length).toFixed(1);
});

const topTags = computed(() => {
  const counts = new Map<string, number>();
  for (const e of entries.value) {
    for (const t of e.tags) {
      counts.set(t, (counts.get(t) ?? 0) + 1);
    }
  }
  return Array.from(counts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 5);
});
</script>

<template>
  <div
    v-if="open"
    class="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-[2px]"
    @click.self="emit('close')"
  >
    <div
      class="w-full max-w-lg bg-surface rounded-t-3xl border-t border-line p-5 pb-safe space-y-4 max-h-[85dvh] overflow-y-auto"
    >
      <div class="flex items-center justify-between">
        <h3 class="text-base font-semibold text-ink">情绪趋势回顾</h3>
        <button
          type="button"
          class="w-10 h-10 rounded-full flex items-center justify-center text-ink-muted hover:bg-subtle"
          @click="emit('close')"
        >
          <X class="w-5 h-5" />
        </button>
      </div>

      <div class="grid grid-cols-2 gap-1.5 bg-subtle rounded-xl p-1">
        <button
          type="button"
          class="h-8 rounded-lg text-xs font-medium"
          :class="days === 7 ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted'"
          @click="days = 7"
        >
          近 7 天
        </button>
        <button
          type="button"
          class="h-8 rounded-lg text-xs font-medium"
          :class="days === 14 ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted'"
          @click="days = 14"
        >
          近 14 天
        </button>
      </div>

      <div class="rounded-2xl border border-line bg-canvas p-3">
        <TrendLineSvg :points="trendPoints" />
      </div>

      <div class="grid grid-cols-2 gap-2.5 text-center">
        <div class="rounded-xl bg-subtle/60 p-3">
          <div class="text-[11px] text-ink-muted">记录次数</div>
          <div class="text-lg font-bold text-ink mt-0.5">{{ entries.length }}</div>
        </div>
        <div class="rounded-xl bg-subtle/60 p-3">
          <div class="text-[11px] text-ink-muted">平均情绪</div>
          <div class="text-lg font-bold text-accent mt-0.5">{{ avgScore ?? '--' }} / 5</div>
        </div>
      </div>

      <div v-if="topTags.length > 0" class="space-y-1.5">
        <div class="text-xs font-medium text-ink">高频情绪标签</div>
        <div class="flex flex-wrap gap-1.5">
          <span
            v-for="[tag, count] in topTags"
            :key="tag"
            class="px-2.5 py-1 rounded-full bg-accent-soft text-accent text-xs"
          >
            {{ tag }} ×{{ count }}
          </span>
        </div>
      </div>

      <p class="text-[10px] text-ink-muted/80 leading-relaxed pt-2 border-t border-line">
        {{ NON_MEDICAL_DISCLAIMER }}
      </p>
    </div>
  </div>
</template>
