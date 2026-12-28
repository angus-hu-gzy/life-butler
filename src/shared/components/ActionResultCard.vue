<script setup lang="ts">
import { CheckCircle2, Undo2, ExternalLink } from 'lucide-vue-next';
import type { ActionCard } from '@/domain/types';

defineProps<{
  card: ActionCard;
}>();

const emit = defineEmits<{
  view: [card: ActionCard];
  undo: [card: ActionCard];
}>();
</script>

<template>
  <div
    class="rounded-xl border-l-4 p-3 space-y-2 text-xs"
    :class="
      card.status === 'undone'
        ? 'border-line bg-subtle/60 text-ink-muted'
        : card.status === 'cancelled'
          ? 'border-line bg-subtle/60 text-ink-muted'
          : 'border-success bg-success/10 text-ink'
    "
  >
    <div class="flex items-center justify-between gap-2">
      <span
        class="inline-flex items-center gap-1 text-[11px] font-medium"
        :class="card.status === 'executed' ? 'text-success' : 'text-ink-muted'"
      >
        <CheckCircle2 class="w-3.5 h-3.5" />
        <span>
          {{
            card.status === 'undone'
              ? '已撤销'
              : card.status === 'cancelled'
                ? '未执行'
                : '已自动执行'
          }}
        </span>
      </span>
      <span class="text-[11px] font-medium truncate">{{ card.title }}</span>
    </div>

    <p class="text-xs text-ink-muted leading-relaxed">{{ card.summary }}</p>

    <div v-if="card.status === 'executed'" class="flex items-center justify-end gap-2 pt-0.5">
      <button
        v-if="card.targetRef && card.targetRef.module !== 'mood'"
        type="button"
        class="px-2.5 h-8 rounded-lg bg-surface border border-line text-ink inline-flex items-center gap-1"
        @click="emit('view', card)"
      >
        <ExternalLink class="w-3 h-3" />
        <span>查看</span>
      </button>
      <button
        v-if="card.undoSnapshot"
        type="button"
        class="px-2.5 h-8 rounded-lg bg-surface border border-line text-ink-muted hover:text-ink inline-flex items-center gap-1"
        @click="emit('undo', card)"
      >
        <Undo2 class="w-3 h-3" />
        <span>撤销</span>
      </button>
    </div>
  </div>
</template>
