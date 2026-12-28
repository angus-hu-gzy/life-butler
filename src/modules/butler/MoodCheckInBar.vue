<script setup lang="ts">
import { ref } from 'vue';
import dayjs from 'dayjs';
import type { MoodScore } from '@/domain/types';
import { moodRepo } from '@/repositories/localRepos';

const emit = defineEmits<{
  logged: [score: MoodScore];
}>();

const moods: Array<{ score: MoodScore; emoji: string; label: string }> = [
  { score: 1, emoji: '😮‍💨', label: '疲惫' },
  { score: 2, emoji: '😔', label: '低落' },
  { score: 3, emoji: '😌', label: '平稳' },
  { score: 4, emoji: '🙂', label: '不错' },
  { score: 5, emoji: '😄', label: '很好' },
];

const tagOptions = ['学业压力', '睡眠不足', '成就感', '人际', '休息'];
const selectedScore = ref<MoodScore | null>(null);
const showMore = ref(false);
const pickedTags = ref<string[]>([]);
const note = ref('');
const savedTip = ref('');

async function quickLog(score: MoodScore): Promise<void> {
  selectedScore.value = score;
  await moodRepo.create({
    date: dayjs().format('YYYY-MM-DD'),
    score,
    tags: pickedTags.value,
    note: note.value.trim() || undefined,
    source: 'manual',
    messageId: null,
  });
  savedTip.value = `已记下今日心情：${moods.find((m) => m.score === score)?.label}`;
  pickedTags.value = [];
  note.value = '';
  showMore.value = false;
  emit('logged', score);
  setTimeout(() => {
    savedTip.value = '';
  }, 2600);
}

function toggleTag(t: string): void {
  if (pickedTags.value.includes(t)) {
    pickedTags.value = pickedTags.value.filter((x) => x !== t);
  } else {
    pickedTags.value.push(t);
  }
}
</script>

<template>
  <div class="bg-surface rounded-2xl border border-line p-3 space-y-2">
    <div class="flex items-center justify-between gap-2">
      <span class="text-xs font-medium text-ink">3 秒心情打卡</span>
      <button
        type="button"
        class="text-[11px] text-ink-muted hover:text-accent"
        @click="showMore = !showMore"
      >
        {{ showMore ? '收起标签' : '+ 可选标签' }}
      </button>
    </div>

    <div class="grid grid-cols-5 gap-1.5">
      <button
        v-for="m in moods"
        :key="m.score"
        type="button"
        class="py-1.5 rounded-xl border text-center transition active:scale-95"
        :class="
          selectedScore === m.score
            ? 'bg-accent-soft border-accent text-accent'
            : 'bg-subtle/60 border-transparent hover:border-line text-ink-muted'
        "
        @click="quickLog(m.score)"
      >
        <div class="text-base leading-none">{{ m.emoji }}</div>
        <div class="text-[10px] mt-1">{{ m.label }}</div>
      </button>
    </div>

    <div v-if="showMore" class="space-y-2 pt-1">
      <div class="flex flex-wrap gap-1.5">
        <button
          v-for="tag in tagOptions"
          :key="tag"
          type="button"
          class="px-2 py-0.5 rounded-full text-[11px] border"
          :class="
            pickedTags.includes(tag)
              ? 'bg-accent-soft border-accent text-accent'
              : 'bg-subtle border-line text-ink-muted'
          "
          @click="toggleTag(tag)"
        >
          {{ tag }}
        </button>
      </div>
      <input
        v-model="note"
        type="text"
        placeholder="选填一句随记..."
        class="w-full h-9 px-3 rounded-lg bg-subtle/60 border border-line text-xs text-ink"
      />
    </div>

    <p v-if="savedTip" class="text-[11px] text-success">{{ savedTip }}</p>
  </div>
</template>
