<script setup lang="ts">
import { computed } from 'vue';

const props = withDefaults(
  defineProps<{
    percent: number;
    size?: number;
    strokeWidth?: number;
  }>(),
  {
    size: 56,
    strokeWidth: 5,
  },
);

const clamped = computed(() => Math.min(100, Math.max(0, Math.round(props.percent))));
const radius = computed(() => (props.size - props.strokeWidth) / 2);
const circumference = computed(() => 2 * Math.PI * radius.value);
const dashOffset = computed(() => circumference.value * (1 - clamped.value / 100));
</script>

<template>
  <div
    class="relative inline-flex items-center justify-center shrink-0"
    :style="{ width: `${size}px`, height: `${size}px` }"
  >
    <svg :width="size" :height="size" class="-rotate-90">
      <circle
        :cx="size / 2"
        :cy="size / 2"
        :r="radius"
        fill="none"
        stroke="var(--border-line)"
        :stroke-width="strokeWidth"
      />
      <circle
        :cx="size / 2"
        :cy="size / 2"
        :r="radius"
        fill="none"
        :stroke="clamped === 100 ? 'var(--success)' : 'var(--accent-primary)'"
        :stroke-width="strokeWidth"
        stroke-linecap="round"
        :stroke-dasharray="circumference"
        :stroke-dashoffset="dashOffset"
        class="transition-all duration-300"
      />
    </svg>
    <span class="absolute text-[11px] font-semibold text-ink tabular-nums">{{ clamped }}%</span>
  </div>
</template>
