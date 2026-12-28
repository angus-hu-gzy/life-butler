<script setup lang="ts">
import { ref, watch } from 'vue';
import dayjs from 'dayjs';
import { X } from 'lucide-vue-next';
import type { StudyMilestone } from '@/domain/types';

const props = defineProps<{
  open: boolean;
  goalId: string;
  milestones: StudyMilestone[];
}>();

const emit = defineEmits<{
  close: [];
  save: [
    payload: {
      goalId: string;
      milestoneId: string | null;
      title: string;
      scheduledDate: string;
      estimatedMinutes: number;
      reminderTimeHHMM: string | null;
    },
  ];
}>();

const title = ref('');
const milestoneId = ref<string>('');
const scheduledDate = ref(dayjs().format('YYYY-MM-DD'));
const estimatedMinutes = ref(30);
const enableReminder = ref(false);
const reminderTime = ref('20:00');
const errorText = ref('');

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return;
    title.value = '';
    milestoneId.value = props.milestones[0]?.id ?? '';
    scheduledDate.value = dayjs().format('YYYY-MM-DD');
    estimatedMinutes.value = 30;
    enableReminder.value = false;
    reminderTime.value = '20:00';
    errorText.value = '';
  },
);

function submit(): void {
  if (!title.value.trim()) {
    errorText.value = '请填写任务名称';
    return;
  }
  emit('save', {
    goalId: props.goalId,
    milestoneId: milestoneId.value || null,
    title: title.value.trim(),
    scheduledDate: scheduledDate.value,
    estimatedMinutes: Math.max(5, Number(estimatedMinutes.value) || 30),
    reminderTimeHHMM: enableReminder.value ? reminderTime.value : null,
  });
}
</script>

<template>
  <div
    v-if="open"
    class="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-[2px]"
    @click.self="emit('close')"
  >
    <div class="w-full max-w-lg bg-surface rounded-t-3xl border-t border-line p-5 pb-safe space-y-3.5">
      <div class="flex items-center justify-between">
        <h3 class="text-base font-semibold text-ink">新增学习任务</h3>
        <button
          type="button"
          class="w-10 h-10 rounded-full flex items-center justify-center text-ink-muted hover:bg-subtle"
          @click="emit('close')"
        >
          <X class="w-5 h-5" />
        </button>
      </div>

      <input
        v-model="title"
        type="text"
        placeholder="如：复习指针与数组习题 10 道"
        class="w-full h-11 px-3 rounded-xl bg-subtle/70 border border-line text-sm text-ink"
      />

      <div v-if="milestones.length > 0">
        <label class="block text-xs text-ink-muted mb-1">所属阶段</label>
        <select
          v-model="milestoneId"
          class="w-full h-11 px-3 rounded-xl bg-subtle/70 border border-line text-sm text-ink"
        >
          <option value="">未分类阶段</option>
          <option v-for="m in milestones" :key="m.id" :value="m.id">{{ m.title }}</option>
        </select>
      </div>

      <div class="grid grid-cols-2 gap-2.5">
        <div>
          <label class="block text-xs text-ink-muted mb-1">计划日期</label>
          <input
            v-model="scheduledDate"
            type="date"
            class="w-full h-11 px-3 rounded-xl bg-subtle/70 border border-line text-sm text-ink"
          />
        </div>
        <div>
          <label class="block text-xs text-ink-muted mb-1">预计时长（分钟）</label>
          <input
            v-model.number="estimatedMinutes"
            type="number"
            min="5"
            max="300"
            class="w-full h-11 px-3 rounded-xl bg-subtle/70 border border-line text-sm text-ink"
          />
        </div>
      </div>

      <div class="rounded-xl bg-subtle/60 border border-line p-3 space-y-2">
        <label class="flex items-center justify-between text-xs text-ink cursor-pointer">
          <span>同步生成学习提醒</span>
          <input v-model="enableReminder" type="checkbox" class="w-4 h-4 accent-[var(--accent-primary)]" />
        </label>
        <input
          v-if="enableReminder"
          v-model="reminderTime"
          type="time"
          class="w-full h-10 px-3 rounded-lg bg-surface border border-line text-sm text-ink"
        />
      </div>

      <p v-if="errorText" class="text-xs text-danger">{{ errorText }}</p>

      <div class="flex gap-2.5">
        <button
          type="button"
          class="flex-1 min-h-[44px] rounded-xl bg-subtle border border-line text-sm text-ink-muted"
          @click="emit('close')"
        >
          取消
        </button>
        <button
          type="button"
          class="flex-1 min-h-[44px] rounded-xl bg-accent text-white text-sm font-medium"
          @click="submit"
        >
          添加任务
        </button>
      </div>
    </div>
  </div>
</template>
