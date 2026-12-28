<script setup lang="ts">
import { Sparkles } from 'lucide-vue-next';
</script>

<template>
  <div class="p-4 space-y-4">
    <div class="bg-surface rounded-2xl border border-line p-6 text-center space-y-3">
      <div class="w-12 h-12 rounded-2xl bg-accent-soft text-accent mx-auto flex items-center justify-center">
        <Sparkles class="w-6 h-6" />
      </div>
      <div class="space-y-1">
        <h2 class="text-base font-semibold">管家与情感陪伴</h2>
        <p class="text-xs text-ink-muted leading-relaxed">
          集成跨模块 Tool Calling（分级确认 + 可撤销）、3 秒情绪打卡、3 步透明推理、中式轻养生微行动与小橘猫桌宠（将在 Milestone 5 & 6 落地）。
        </p>
      </div>
      <p class="text-[11px] text-ink-muted/80 pt-1">
        仅作日常健康生活方式与自我调节参考，不构成医疗诊断或治疗建议。
      </p>
    </div>
  </div>
</template>
