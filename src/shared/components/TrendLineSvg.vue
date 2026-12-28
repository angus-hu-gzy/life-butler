<script setup lang="ts">
import { computed } from 'vue';

export interface TrendPoint {
  label: string;
  value: number | null; // 1..5 or null when missing
}

const props = withDefaults(
  defineProps<{
    points: TrendPoint[];
    height?: number;
    maxVal?: number;
    minVal?: number;
  }>(),
  {
    height: 132,
    maxVal: 5,
    minVal: 1,
  },
);

const width = 320;
const padX = 22;
const padY = 16;

const coords = computed(() => {
  const n = Math.max(1, props.points.length);
  const stepX = n > 1 ? (width - padX * 2) / (n - 1) : 0;
  const spanY = props.height - padY * 2;
  return props.points.map((p, idx) => {
    const x = padX + idx * stepX;
    const y =
      p.value === null
        ? null
        : padY + spanY * (1 - (p.value - props.minVal) / Math.max(1, props.maxVal - props.minVal));
    return { x, y, label: p.label, value: p.value };
  });
});

const pathD = computed(() => {
  let d = '';
  let penDown = false;
  for (const c of coords.value) {
    if (c.y === null) {
      penDown = false;
      continue;
    }
    d += `${penDown ? 'L' : 'M'} ${c.x.toFixed(1)} ${c.y.toFixed(1)} `;
    penDown = true;
  }
  return d.trim();
});

const labelStep = computed(() => (props.points.length > 8 ? 3 : 1));
</script>

<template>
  <svg :viewBox="`0 0 ${width} ${height + 18}`" class="w-full h-auto block select-none">
    <!-- 水平参考线 -->
    <line
      v-for="lv in [1, 3, 5]"
      :key="lv"
      :x1="padX"
      :x2="width - padX"
      :y1="padY + (height - padY * 2) * (1 - (lv - minVal) / Math.max(1, maxVal - minVal))"
      :y2="padY + (height - padY * 2) * (1 - (lv - minVal) / Math.max(1, maxVal - minVal))"
      stroke="var(--border-line)"
      stroke-dasharray="3 3"
      stroke-width="1"
    />

    <!-- 趋势折线 -->
    <path
      v-if="pathD"
      :d="pathD"
      fill="none"
      stroke="var(--accent-primary)"
      stroke-width="2.5"
      stroke-linecap="round"
      stroke-linejoin="round"
    />

    <!-- 数据圆点 -->
    <template v-for="(c, idx) in coords" :key="idx">
      <circle
        v-if="c.y !== null"
        :cx="c.x"
        :cy="c.y"
        r="3.5"
        fill="var(--bg-surface)"
        stroke="var(--accent-primary)"
        stroke-width="2"
      />
      <text
        v-if="idx % labelStep === 0 || idx === coords.length - 1"
        :x="c.x"
        :y="height + 12"
        text-anchor="middle"
        font-size="9"
        fill="var(--text-secondary)"
      >
        {{ c.label }}
      </text>
    </template>
  </svg>
</template>
