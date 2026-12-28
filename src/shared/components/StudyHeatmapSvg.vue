<script setup lang="ts">
import { computed, ref } from 'vue';
import dayjs from 'dayjs';
import type { HeatmapCell } from '@/modules/study/heatmap';

const props = withDefaults(
  defineProps<{
    cells: HeatmapCell[];
    streak: number;
  }>(),
  {
    streak: 0,
  },
);

const cellSize = 18;
const gap = 4;
const step = cellSize + gap;
const leftPad = 18;
const topPad = 16;

const weeks = computed(() => Math.max(1, Math.ceil(props.cells.length / 7)));
const svgWidth = computed(() => leftPad + weeks.value * step + 4);
const svgHeight = topPad + 7 * step + 4;

const selected = ref<HeatmapCell | null>(null);

const levelFills = [
  'var(--bg-subtle)',
  'color-mix(in srgb, var(--accent-primary) 26%, var(--bg-subtle))',
  'color-mix(in srgb, var(--accent-primary) 50%, var(--bg-subtle))',
  'color-mix(in srgb, var(--accent-primary) 76%, var(--bg-subtle))',
  'var(--accent-primary)',
];

const monthLabels = computed(() => {
  const out: Array<{ x: number; text: string }> = [];
  let prevMonth = -1;
  for (let w = 0; w < weeks.value; w += 1) {
    const first = props.cells.find((c) => c.weekIndex === w && c.weekday === 0);
    if (!first) continue;
    const m = dayjs(first.date).month();
    if (m !== prevMonth) {
      out.push({ x: leftPad + w * step, text: `${m + 1}月` });
      prevMonth = m;
    }
  }
  return out;
});

const dayLabels = [
  { row: 0, text: '一' },
  { row: 2, text: '三' },
  { row: 4, text: '五' },
  { row: 6, text: '日' },
];
</script>

<template>
  <div class="bg-surface rounded-2xl border border-line p-3.5 space-y-2.5">
    <div class="flex items-center justify-between gap-2">
      <span class="text-xs font-semibold text-ink">学习热力图（近 12 周）</span>
      <span class="text-[11px] font-medium px-2 py-0.5 rounded-full bg-accent-soft text-accent">
        连续 {{ streak }} 天
      </span>
    </div>

    <div class="overflow-x-auto no-scrollbar">
      <svg :viewBox="`0 0 ${svgWidth} ${svgHeight}`" class="w-full min-w-[290px] h-auto block select-none">
        <text
          v-for="ml in monthLabels"
          :key="ml.x"
          :x="ml.x"
          y="10"
          font-size="9"
          fill="var(--text-secondary)"
        >
          {{ ml.text }}
        </text>

        <text
          v-for="dl in dayLabels"
          :key="dl.row"
          x="2"
          :y="topPad + dl.row * step + 12"
          font-size="8.5"
          fill="var(--text-secondary)"
        >
          {{ dl.text }}
        </text>

        <rect
          v-for="cell in cells"
          :key="cell.date"
          :x="leftPad + cell.weekIndex * step"
          :y="topPad + cell.weekday * step"
          :width="cellSize"
          :height="cellSize"
          rx="4"
          :fill="cell.isFuture ? 'transparent' : levelFills[cell.level]"
          :stroke="
            selected?.date === cell.date
              ? 'var(--text-primary)'
              : cell.isFuture
                ? 'var(--border-line)'
                : 'transparent'
          "
          :stroke-dasharray="cell.isFuture ? '2 2' : undefined"
          :stroke-width="selected?.date === cell.date ? 1.5 : 0.7"
          class="cursor-pointer transition-opacity hover:opacity-85"
          @click="selected = cell"
        />
      </svg>
    </div>

    <div class="flex items-center justify-between gap-2 text-[10px] text-ink-muted">
      <span v-if="selected" class="truncate text-ink">
        {{ selected.date }}：任务 {{ selected.taskCount }} · 专注 {{ selected.focusMinutes }}m · 复习 {{ selected.reviewCount }}
      </span>
      <span v-else>轻点任意方块查看当天明细</span>

      <div class="flex items-center gap-1 shrink-0">
        <span>少</span>
        <span
          v-for="(bg, i) in levelFills"
          :key="i"
          class="w-2.5 h-2.5 rounded-[2px]"
          :style="{ background: bg }"
        ></span>
        <span>多</span>
      </div>
    </div>
  </div>
</template>
