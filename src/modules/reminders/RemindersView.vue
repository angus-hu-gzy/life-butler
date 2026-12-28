<script setup lang="ts">
import { Bell, Sparkles } from 'lucide-vue-next';
</script>

<template>
  <div class="p-4 space-y-4">
    <div class="bg-surface rounded-2xl border border-line p-6 text-center space-y-3">
      <div class="w-12 h-12 rounded-2xl bg-accent-soft text-accent mx-auto flex items-center justify-center">
        <Bell class="w-6 h-6" />
      </div>
      <div class="space-y-1">
        <h2 class="text-base font-semibold">日程提醒模块</h2>
        <p class="text-xs text-ink-muted leading-relaxed">
          独立离线工具，支持普通通知与强提醒精确闹钟（将在 Milestone 2 落地）。
        </p>
      </div>
      <span
        class="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-full bg-subtle text-ink-muted"
      >
        <Sparkles class="w-3 h-3 text-accent" />
        已预留页内 AI 入口与管家跨模块读写
      </span>
    </div>
  </div>
</template>
