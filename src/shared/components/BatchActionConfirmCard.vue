<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import { AlertCircle, Check, ChevronDown, ChevronUp, X } from 'lucide-vue-next';
import type { ActionCard } from '@/domain/types';
import {
  formatBatchItemLabel,
  getBatchHeaderTitle,
  isDestructiveCard,
} from '@/agent/cardGrouping';

const props = defineProps<{
  cards: ActionCard[];
  busy?: boolean;
}>();

const emit = defineEmits<{
  confirmBatch: [payload: { selectedIds: string[]; allPendingIds: string[] }];
  cancelBatch: [allPendingIds: string[]];
}>();

const pendingCards = computed(() => props.cards.filter((c) => c.status === 'pending_confirm'));
const confirmedCount = computed(() => props.cards.filter((c) => c.status === 'confirmed').length);
const cancelledCount = computed(() => props.cards.filter((c) => c.status === 'cancelled').length);
const conflictCount = computed(() => props.cards.filter((c) => c.status === 'conflict').length);
const isDestructive = computed(
  () => props.cards.length > 0 && props.cards.every((c) => isDestructiveCard(c)),
);
const headerTitle = computed(() => getBatchHeaderTitle(props.cards));

const selectedIds = ref<string[]>([]);
const expanded = ref(true);

watch(
  () => pendingCards.value.map((c) => c.cardId).join(','),
  (_nextKey, prevKey) => {
    const nextPending = pendingCards.value.map((c) => c.cardId);
    if (!prevKey) {
      selectedIds.value = [...nextPending];
      if (nextPending.length === 0 && props.cards.length > 4) {
        expanded.value = false;
      }
      return;
    }
    const prevPendingSet = new Set(prevKey.split(',').filter(Boolean));
    const currentSelected = new Set(selectedIds.value);
    selectedIds.value = nextPending.filter((id) => currentSelected.has(id) || !prevPendingSet.has(id));
    if (nextPending.length === 0 && props.cards.length > 4) {
      expanded.value = false;
    }
  },
  { immediate: true },
);

const selectedSet = computed(() => new Set(selectedIds.value));
const allSelected = computed(
  () => pendingCards.value.length > 0 && selectedIds.value.length === pendingCards.value.length,
);

const statusBadgeText = computed(() => {
  if (pendingCards.value.length > 0) {
    return `待你确认 · 共 ${pendingCards.value.length} 项`;
  }
  if (confirmedCount.value === 0 && conflictCount.value === 0) {
    return `已全部取消（${cancelledCount.value} 项）`;
  }
  const parts = [`已确认 ${confirmedCount.value} 项`];
  if (cancelledCount.value > 0) parts.push(`取消 ${cancelledCount.value} 项`);
  if (conflictCount.value > 0) parts.push(`跳过 ${conflictCount.value} 项`);
  return parts.join(' · ');
});

const containerClass = computed(() => {
  if (pendingCards.value.length > 0) return 'border-warning bg-warning/10';
  if (confirmedCount.value > 0 && conflictCount.value === 0) return 'border-success bg-success/10';
  return 'border-line bg-subtle/60';
});

const badgeClass = computed(() => {
  if (pendingCards.value.length > 0) return 'text-warning';
  if (confirmedCount.value > 0 && conflictCount.value === 0) return 'text-success';
  return 'text-ink-muted';
});

function toggleSelectAll(): void {
  if (allSelected.value) {
    selectedIds.value = [];
  } else {
    selectedIds.value = pendingCards.value.map((c) => c.cardId);
  }
}

function toggleItem(cardId: string): void {
  if (props.busy) return;
  if (selectedSet.value.has(cardId)) {
    selectedIds.value = selectedIds.value.filter((id) => id !== cardId);
  } else {
    selectedIds.value = [...selectedIds.value, cardId];
  }
}

function onConfirm(): void {
  if (props.busy || selectedIds.value.length === 0) return;
  emit('confirmBatch', {
    selectedIds: [...selectedIds.value],
    allPendingIds: pendingCards.value.map((c) => c.cardId),
  });
}

function onCancel(): void {
  if (props.busy) return;
  emit(
    'cancelBatch',
    pendingCards.value.map((c) => c.cardId),
  );
}
</script>

<template>
  <div class="rounded-xl border-l-4 p-3 space-y-2.5 text-xs" :class="containerClass">
    <div class="flex items-center justify-between gap-2">
      <span class="inline-flex items-center gap-1 text-[11px] font-medium" :class="badgeClass">
        <AlertCircle v-if="pendingCards.length > 0" class="w-3.5 h-3.5" />
        <Check v-else-if="confirmedCount > 0 && conflictCount === 0" class="w-3.5 h-3.5" />
        <X v-else class="w-3.5 h-3.5" />
        <span>{{ statusBadgeText }}</span>
      </span>
      <span class="text-[11px] font-semibold text-ink truncate">{{ headerTitle }}</span>
    </div>

    <div
      v-if="pendingCards.length === 0 && cards.length > 4"
      class="flex justify-end -mt-1"
    >
      <button
        type="button"
        class="inline-flex items-center gap-0.5 text-[11px] text-ink-muted hover:text-ink"
        @click="expanded = !expanded"
      >
        <span>{{ expanded ? '收起' : `查看明细（${cards.length} 项）` }}</span>
        <ChevronUp v-if="expanded" class="w-3.5 h-3.5" />
        <ChevronDown v-else class="w-3.5 h-3.5" />
      </button>
    </div>

    <div
      v-if="expanded || pendingCards.length > 0"
      class="rounded-lg bg-surface/85 border border-line/70 divide-y divide-line/60 max-h-60 overflow-y-auto"
    >
      <template v-for="card in cards" :key="card.cardId">
        <label
          v-if="card.status === 'pending_confirm'"
          class="flex items-start gap-2 px-2.5 py-2 cursor-pointer hover:bg-subtle/40 transition"
          @click.prevent="toggleItem(card.cardId)"
        >
          <input
            type="checkbox"
            :checked="selectedSet.has(card.cardId)"
            :disabled="busy"
            class="mt-0.5 w-3.5 h-3.5 shrink-0 accent-[var(--accent-primary)]"
            @click.stop="toggleItem(card.cardId)"
          />
          <div class="min-w-0 flex-1">
            <div class="text-xs text-ink break-words leading-snug">
              {{ formatBatchItemLabel(card).primary }}
            </div>
            <div
              v-if="formatBatchItemLabel(card).detail"
              class="text-[10px] text-ink-muted mt-0.5 break-words"
            >
              {{ formatBatchItemLabel(card).detail }}
            </div>
          </div>
        </label>

        <div v-else class="flex items-start gap-2 px-2.5 py-1.5 text-[11px] text-ink-muted">
          <Check v-if="card.status === 'confirmed'" class="w-3.5 h-3.5 mt-0.5 text-success shrink-0" />
          <AlertCircle v-else-if="card.status === 'conflict'" class="w-3.5 h-3.5 mt-0.5 text-warning shrink-0" />
          <X v-else class="w-3.5 h-3.5 mt-0.5 text-ink-muted shrink-0" />
          <span
            class="min-w-0 flex-1 break-words leading-snug"
            :class="card.status === 'cancelled' ? 'line-through opacity-75' : ''"
          >
            {{ formatBatchItemLabel(card).primary }}
          </span>
        </div>
      </template>
    </div>

    <div v-if="pendingCards.length > 0" class="space-y-2 pt-0.5">
      <div class="flex items-center justify-between text-[11px] text-ink-muted px-0.5">
        <span>已勾选 {{ selectedIds.length }} / {{ pendingCards.length }} 项</span>
        <button
          type="button"
          class="text-accent hover:underline font-medium disabled:opacity-40"
          :disabled="busy"
          @click="toggleSelectAll"
        >
          {{ allSelected ? '全不选' : '全选' }}
        </button>
      </div>

      <div class="grid grid-cols-2 gap-2">
        <button
          type="button"
          class="min-h-[38px] rounded-xl bg-surface border border-line text-ink-muted font-medium disabled:opacity-40"
          :disabled="busy"
          @click="onCancel"
        >
          全部取消
        </button>
        <button
          type="button"
          class="min-h-[38px] rounded-xl text-white font-medium disabled:opacity-40"
          :class="isDestructive ? 'bg-danger' : 'bg-accent'"
          :disabled="busy || selectedIds.length === 0"
          @click="onConfirm"
        >
          <template v-if="busy">处理中...</template>
          <template v-else-if="isDestructive">确认删除（{{ selectedIds.length }} 项）</template>
          <template v-else>确认执行（{{ selectedIds.length }} 项）</template>
        </button>
      </div>
    </div>
  </div>
</template>
