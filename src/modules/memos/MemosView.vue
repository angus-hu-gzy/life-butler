<script setup lang="ts">
import { NotebookPen, Sparkles } from 'lucide-vue-next';
</script>

<template>
  <div class="p-4 space-y-4">
    <div class="bg-surface rounded-2xl border border-line p-6 text-center space-y-3">
      <div class="w-12 h-12 rounded-2xl bg-accent-soft text-accent mx-auto flex items-center justify-center">
        <NotebookPen class="w-6 h-6" />
      </div>
      <div class="space-y-1">
        <h2 class="text-base font-semibold">备忘录模块</h2>
        <p class="text-xs text-ink-muted leading-relaxed">
          支持文本、清单、标签搜索、语音速记与图片备忘 OCR（将在 Milestone 3 & 5 落地）。
        </p>
      </div>
      <span
        class="inline-flex items-center gap-1 text-[11px] px-2.5 py-1 rounded-full bg-subtle text-ink-muted"
      >
        <Sparkles class="w-3 h-3 text-accent" />
        纯本地离线可用
      </span>
    </div>
  </div>
</template>
