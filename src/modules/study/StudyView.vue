<script setup lang="ts">
import { BookOpen, Sparkles } from 'lucide-vue-next';
</script>

<template>
  <div class="p-4 space-y-4">
    <div class="bg-surface rounded-2xl border border-line p-6 text-center space-y-3">
      <div class="w-12 h-12 rounded-2xl bg-accent-soft text-accent mx-auto flex items-center justify-center">
        <BookOpen class="w-6 h-6" />
      </div>
      <div class="space-y-1">
        <h2 class="text-base font-semibold">学习规划模块</h2>
        <p class="text-xs text-ink-muted leading-relaxed">
          支持「目标 → 阶段里程碑 → 每日任务」、SVG 进度环与周环比（将在 Milestone 4 落地）。
        </p>
      </div>
      <span
        class="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-full bg-subtle text-ink-muted"
      >
        <Sparkles class="w-3 h-3 text-accent" />
        已预留 AI 拆解目标与动态顺延入口
      </span>
    </div>
  </div>
</template>
