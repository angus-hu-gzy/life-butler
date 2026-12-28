<script setup lang="ts">
import { BookMarked } from 'lucide-vue-next';
</script>

<template>
  <div class="p-4 space-y-4">
    <div class="bg-surface rounded-2xl border border-line p-6 text-center space-y-3">
      <div class="w-12 h-12 rounded-2xl bg-accent-soft text-accent mx-auto flex items-center justify-center">
        <BookMarked class="w-6 h-6" />
      </div>
      <div class="space-y-1">
        <h2 class="text-base font-semibold">透明记忆库</h2>
        <p class="text-xs text-ink-muted leading-relaxed">
          可查看、编辑、删除基础画像、偏好设置、学习上下文与情绪规律（将在 Milestone 6 落地）。
        </p>
      </div>
    </div>
  </div>
</template>
