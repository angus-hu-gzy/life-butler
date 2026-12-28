<script setup lang="ts">
import { computed, ref } from 'vue';
import { Leaf, Check, X } from 'lucide-vue-next';
import type { ReasoningTrace } from '@/domain/types';
import { getMicroActionById } from '@/domain/microActions';
import { NON_MEDICAL_DISCLAIMER } from '@/domain/safety';
import { microActionLogRepo } from '@/repositories/localRepos';
import dayjs from 'dayjs';

const props = defineProps<{
  trace: ReasoningTrace;
}>();

const decided = ref<'accepted' | 'dismissed' | null>(null);
const action = computed(() =>
  props.trace.suggestedActionId ? getMicroActionById(props.trace.suggestedActionId) : undefined,
);

async function decide(decision: 'accepted' | 'dismissed'): Promise<void> {
  if (decided.value) return;
  decided.value = decision;
  if (props.trace.suggestedActionId) {
    await microActionLogRepo.create({
      actionId: props.trace.suggestedActionId,
      date: dayjs().format('YYYY-MM-DD'),
      decision,
      triggerContext: props.trace.signals[0],
    });
  }
}
</script>

<template>
  <div class="rounded-2xl border border-accent/35 bg-accent-soft/40 p-3.5 space-y-2.5 text-xs">
    <div class="flex items-center gap-1.5 text-accent font-semibold">
      <Leaf class="w-4 h-4" />
      <span>3 步透明推理 · 轻量微行动建议</span>
    </div>

    <div class="space-y-1.5 text-ink">
      <div>
        <span class="font-semibold text-ink-muted">1. 感知信号：</span>
        <span>{{ trace.signals.join('；') }}</span>
      </div>
      <div>
        <span class="font-semibold text-ink-muted">2. 个性化归因：</span>
        <span>{{ trace.attribution }}</span>
      </div>
      <div v-if="action" class="rounded-xl bg-surface/90 border border-line p-2.5 space-y-1.5 mt-1">
        <div class="flex items-center justify-between gap-2">
          <span class="font-semibold text-ink">3. {{ action.title }}</span>
          <span class="text-[10px] px-2 py-0.5 rounded-full bg-subtle text-ink-muted shrink-0">
            {{ action.category === 'tcm_wellness' ? '中式轻养生' : '放松' }} · {{ action.minutes }} 分钟
          </span>
        </div>
        <ol class="list-decimal pl-4 space-y-0.5 text-[11px] text-ink-muted leading-relaxed">
          <li v-for="(step, idx) in action.steps" :key="idx">{{ step }}</li>
        </ol>
      </div>
    </div>

    <div class="flex items-center justify-between gap-2 pt-0.5">
      <template v-if="!decided">
        <button
          type="button"
          class="flex-1 min-h-[36px] rounded-xl bg-surface border border-line text-ink-muted inline-flex items-center justify-center gap-1"
          @click="decide('dismissed')"
        >
          <X class="w-3.5 h-3.5" />
          <span>暂不需要</span>
        </button>
        <button
          type="button"
          class="flex-1 min-h-[36px] rounded-xl bg-accent text-white font-medium inline-flex items-center justify-center gap-1"
          @click="decide('accepted')"
        >
          <Check class="w-3.5 h-3.5" />
          <span>采纳试试</span>
        </button>
      </template>
      <span v-else class="text-[11px] text-success font-medium">
        {{ decided === 'accepted' ? '已记录采纳，后续会优先考虑这类轻行动。' : '已记下偏好，下次少推此类建议。' }}
      </span>
    </div>

    <p class="text-[10px] text-ink-muted/80 leading-snug pt-0.5 border-t border-line/60">
      {{ NON_MEDICAL_DISCLAIMER }}
    </p>
  </div>
</template>
