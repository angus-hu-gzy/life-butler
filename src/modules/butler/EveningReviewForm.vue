<script setup lang="ts">
import { onMounted, ref } from 'vue';
import dayjs from 'dayjs';
import { ChevronDown, ChevronUp, Check } from 'lucide-vue-next';
import { dailyReviewRepo } from '@/repositories/localRepos';

const today = dayjs().format('YYYY-MM-DD');
const qHighlight = ref('');
const qBlocker = ref('');
const qNextFocus = ref('');
const showDimensions = ref(false);
const dimensions = ref({
  energy: 3,
  stress: 3,
  satisfaction: 3,
  focus: 3,
  health: 3,
});
const saved = ref(false);

const dimLabels: Array<{ key: keyof typeof dimensions.value; label: string }> = [
  { key: 'energy', label: '精力' },
  { key: 'stress', label: '压力' },
  { key: 'satisfaction', label: '满意度' },
  { key: 'focus', label: '专注' },
  { key: 'health', label: '身体' },
];

onMounted(async () => {
  const existing = await dailyReviewRepo.getByDate(today);
  if (existing) {
    qHighlight.value = existing.qHighlight ?? '';
    qBlocker.value = existing.qBlocker ?? '';
    qNextFocus.value = existing.qNextFocus ?? '';
    if (existing.dimensions) {
      dimensions.value = { ...existing.dimensions };
    }
  }
});

async function saveReview(): Promise<void> {
  await dailyReviewRepo.upsertByDate({
    date: today,
    qHighlight: qHighlight.value.trim() || undefined,
    qBlocker: qBlocker.value.trim() || undefined,
    qNextFocus: qNextFocus.value.trim() || undefined,
    dimensions: showDimensions.value ? { ...dimensions.value } : undefined,
    source: 'manual',
  });
  saved.value = true;
  setTimeout(() => {
    saved.value = false;
  }, 2400);
}
</script>

<template>
  <div class="rounded-2xl border border-line bg-canvas/70 p-3.5 space-y-3 text-xs">
    <div class="font-semibold text-ink">晚间复盘三问（选填）</div>

    <div class="space-y-2">
      <div>
        <label class="block text-[11px] text-ink-muted mb-1">1. 今天最满意的一件小事</label>
        <input
          v-model="qHighlight"
          type="text"
          placeholder="哪怕很小也算..."
          class="w-full h-9 px-3 rounded-lg bg-surface border border-line text-xs text-ink"
        />
      </div>
      <div>
        <label class="block text-[11px] text-ink-muted mb-1">2. 卡住或消耗精力的地方</label>
        <input
          v-model="qBlocker"
          type="text"
          placeholder="方便明天减负或换个方法..."
          class="w-full h-9 px-3 rounded-lg bg-surface border border-line text-xs text-ink"
        />
      </div>
      <div>
        <label class="block text-[11px] text-ink-muted mb-1">3. 明天最想推进的 1 件事</label>
        <input
          v-model="qNextFocus"
          type="text"
          placeholder="只留最重要的一件..."
          class="w-full h-9 px-3 rounded-lg bg-surface border border-line text-xs text-ink"
        />
      </div>
    </div>

    <button
      type="button"
      class="w-full flex items-center justify-between text-[11px] text-ink-muted py-1"
      @click="showDimensions = !showDimensions"
    >
      <span>可选五维状态打分（精力 / 压力 / 满意度 / 专注 / 身体）</span>
      <ChevronUp v-if="showDimensions" class="w-4 h-4" />
      <ChevronDown v-else class="w-4 h-4" />
    </button>

    <div v-if="showDimensions" class="space-y-2">
      <div v-for="d in dimLabels" :key="d.key" class="flex items-center gap-2">
        <span class="w-12 text-[11px] text-ink-muted">{{ d.label }}</span>
        <input
          v-model.number="dimensions[d.key]"
          type="range"
          min="1"
          max="5"
          class="flex-1 accent-[var(--accent-primary)]"
        />
        <span class="w-5 text-right text-[11px] font-medium text-ink">{{ dimensions[d.key] }}</span>
      </div>
    </div>

    <button
      type="button"
      class="w-full min-h-[38px] rounded-xl bg-accent text-white font-medium inline-flex items-center justify-center gap-1"
      @click="saveReview"
    >
      <Check class="w-3.5 h-3.5" />
      <span>{{ saved ? '已保存今日复盘' : '保存今日复盘' }}</span>
    </button>
  </div>
</template>
