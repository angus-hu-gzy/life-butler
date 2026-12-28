<script setup lang="ts">
import { computed } from 'vue';
import { AlertCircle, Check, X } from 'lucide-vue-next';
import { isDestructiveCard } from '@/agent/cardGrouping';
import type { ActionCard } from '@/domain/types';

const props = defineProps<{
  card: ActionCard;
}>();

const destructive = computed(() => isDestructiveCard(props.card));

const emit = defineEmits<{
  confirm: [card: ActionCard];
  cancel: [card: ActionCard];
}>();
</script>

<template>
  <div
    class="rounded-xl border-l-4 p-3 space-y-2.5 text-xs"
    :class="
      card.status === 'pending_confirm'
        ? 'border-warning bg-warning/10'
        : card.status === 'confirmed'
          ? 'border-success bg-success/10'
          : 'border-line bg-subtle/60'
    "
  >
    <div class="flex items-center justify-between gap-2">
      <span
        class="inline-flex items-center gap-1 text-[11px] font-medium"
        :class="
          card.status === 'pending_confirm'
            ? 'text-warning'
            : card.status === 'confirmed'
              ? 'text-success'
              : 'text-ink-muted'
        "
      >
        <AlertCircle v-if="card.status === 'pending_confirm'" class="w-3.5 h-3.5" />
        <Check v-else-if="card.status === 'confirmed'" class="w-3.5 h-3.5" />
        <X v-else class="w-3.5 h-3.5" />
        <span>
          {{
            card.status === 'pending_confirm'
              ? '待你确认'
              : card.status === 'confirmed'
                ? '已确认执行'
                : card.status === 'conflict'
                  ? '内容已变化'
                  : '已取消'
          }}
        </span>
      </span>
      <span class="text-[11px] font-semibold text-ink truncate">{{ card.title }}</span>
    </div>

    <p class="text-xs text-ink-muted leading-relaxed">{{ card.summary }}</p>

    <div
      v-if="card.diffPreview && card.diffPreview.length > 0"
      class="rounded-lg bg-surface/80 border border-line/70 p-2 space-y-1 text-[11px]"
    >
      <div v-for="(row, idx) in card.diffPreview" :key="idx" class="flex items-start gap-2">
        <span class="text-ink-muted shrink-0">{{ row.label }}：</span>
        <span class="text-ink break-words">
          <template v-if="row.before">
            <span class="line-through text-ink-muted">{{ row.before }}</span>
            <span class="mx-1 text-accent">→</span>
          </template>
          <span>{{ row.after }}</span>
        </span>
      </div>
    </div>

    <div v-if="card.status === 'pending_confirm'" class="grid grid-cols-2 gap-2 pt-0.5">
      <button
        type="button"
        class="min-h-[38px] rounded-xl bg-surface border border-line text-ink-muted font-medium"
        @click="emit('cancel', card)"
      >
        取消
      </button>
      <button
        type="button"
        class="min-h-[38px] rounded-xl text-white font-medium"
        :class="destructive ? 'bg-danger' : 'bg-accent'"
        @click="emit('confirm', card)"
      >
        {{ destructive ? '确认删除' : '确认执行' }}
      </button>
    </div>
  </div>
</template>
