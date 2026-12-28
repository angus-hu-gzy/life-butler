<script setup lang="ts">
import { computed, ref } from 'vue';
import { Bell, BellOff, CalendarArrowUp, Check, Plus, Trash2, X } from 'lucide-vue-next';
import type { StudyGoal } from '@/domain/types';
import { useStudyStore } from '@/modules/study/studyStore';
import { calculateMilestoneProgress } from '@/modules/study/progress';
import ProgressRingSvg from '@/shared/components/ProgressRingSvg.vue';
import StudyTaskForm from '@/modules/study/StudyTaskForm.vue';

const props = defineProps<{
  goal: StudyGoal | null;
}>();

const emit = defineEmits<{
  close: [];
  askReschedule: [goalTitle: string];
}>();

const studyStore = useStudyStore();
const newMilestoneTitle = ref('');
const taskFormOpen = ref(false);

const milestones = computed(() => (props.goal ? studyStore.goalMilestones(props.goal.id) : []));
const allTasks = computed(() => (props.goal ? studyStore.goalTasks(props.goal.id) : []));
const progress = computed(() => (props.goal ? studyStore.goalProgress(props.goal.id) : { done: 0, total: 0, percent: 0 }));

const uncategorizedTasks = computed(() =>
  allTasks.value.filter((t) => !t.milestoneId || !milestones.value.some((m) => m.id === t.milestoneId)),
);

async function addMilestone(): Promise<void> {
  if (!props.goal || !newMilestoneTitle.value.trim()) return;
  await studyStore.createMilestone(props.goal.id, newMilestoneTitle.value.trim());
  newMilestoneTitle.value = '';
}

async function handleDeleteMilestone(id: string): Promise<void> {
  const ok = window.confirm('删除该阶段后，阶段内任务将移至「未分类阶段」，是否继续？');
  if (!ok) return;
  await studyStore.deleteMilestone(id, false);
}

async function handleDeleteGoal(): Promise<void> {
  if (!props.goal) return;
  const ok = window.confirm(`确定删除学习目标「${props.goal.title}」及其全部任务吗？`);
  if (!ok) return;
  await studyStore.deleteGoal(props.goal.id);
  emit('close');
}

async function handleSaveTask(payload: {
  goalId: string;
  milestoneId: string | null;
  title: string;
  scheduledDate: string;
  estimatedMinutes: number;
  reminderTimeHHMM: string | null;
}): Promise<void> {
  await studyStore.createTask(payload);
  taskFormOpen.value = false;
}
</script>

<template>
  <div
    v-if="goal"
    class="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-[2px]"
    @click.self="emit('close')"
  >
    <div
      class="w-full max-w-lg bg-surface rounded-t-3xl border-t border-line p-5 pb-safe space-y-4 max-h-[92dvh] overflow-y-auto"
    >
      <div class="flex items-start justify-between gap-2">
        <div class="flex items-center gap-3 min-w-0">
          <ProgressRingSvg :percent="progress.percent" :size="52" />
          <div class="min-w-0">
            <h3 class="text-base font-semibold text-ink truncate">{{ goal.title }}</h3>
            <p class="text-xs text-ink-muted mt-0.5">
              已完成 {{ progress.done }}/{{ progress.total }} 项 · 每日 {{ goal.dailyMinutes }} 分钟
            </p>
          </div>
        </div>
        <button
          type="button"
          class="w-10 h-10 rounded-full flex items-center justify-center text-ink-muted hover:bg-subtle shrink-0"
          @click="emit('close')"
        >
          <X class="w-5 h-5" />
        </button>
      </div>

      <div class="flex gap-2">
        <button
          type="button"
          class="flex-1 min-h-[40px] rounded-xl bg-accent text-white text-xs font-medium inline-flex items-center justify-center gap-1"
          @click="taskFormOpen = true"
        >
          <Plus class="w-3.5 h-3.5" />
          <span>添加任务</span>
        </button>
        <button
          type="button"
          class="flex-1 min-h-[40px] rounded-xl bg-accent-soft text-accent text-xs font-medium"
          @click="emit('askReschedule', goal.title)"
        >
          AI 拆小 / 重排
        </button>
        <button
          type="button"
          class="w-10 min-h-[40px] rounded-xl bg-subtle text-danger flex items-center justify-center"
          title="删除目标"
          @click="handleDeleteGoal"
        >
          <Trash2 class="w-4 h-4" />
        </button>
      </div>

      <!-- 添加阶段 -->
      <div class="flex gap-2">
        <input
          v-model="newMilestoneTitle"
          type="text"
          placeholder="新增阶段里程碑（如：第一阶段 · 基础梳理）"
          class="flex-1 h-10 px-3 rounded-xl bg-subtle/70 border border-line text-xs text-ink"
          @keyup.enter="addMilestone"
        />
        <button
          type="button"
          class="px-3 h-10 rounded-xl bg-subtle border border-line text-xs text-ink"
          @click="addMilestone"
        >
          新增阶段
        </button>
      </div>

      <!-- 阶段与任务列表 -->
      <div v-for="ms in milestones" :key="ms.id" class="rounded-2xl border border-line bg-canvas/60 p-3 space-y-2">
        <div class="flex items-center justify-between gap-2">
          <div class="min-w-0">
            <div class="text-xs font-semibold text-ink truncate">{{ ms.title }}</div>
            <div class="text-[11px] text-ink-muted">
              {{ calculateMilestoneProgress(allTasks, ms.id).percent }}%（
              {{ calculateMilestoneProgress(allTasks, ms.id).done }}/{{
                calculateMilestoneProgress(allTasks, ms.id).total
              }}）
            </div>
          </div>
          <button
            type="button"
            class="w-8 h-8 rounded-full flex items-center justify-center text-ink-muted hover:text-danger"
            @click="handleDeleteMilestone(ms.id)"
          >
            <Trash2 class="w-3.5 h-3.5" />
          </button>
        </div>

        <div
          v-for="task in allTasks.filter((t) => t.milestoneId === ms.id)"
          :key="task.id"
          class="flex items-center gap-2 bg-surface rounded-xl px-2.5 py-2 border border-line/70"
        >
          <button
            type="button"
            class="w-6 h-6 rounded-md border flex items-center justify-center shrink-0"
            :class="task.status === 'done' ? 'bg-success border-success text-white' : 'border-line'"
            @click="studyStore.toggleTaskDone(task.id)"
          >
            <Check v-if="task.status === 'done'" class="w-3.5 h-3.5" />
          </button>
          <div class="flex-1 min-w-0">
            <div
              class="text-xs truncate"
              :class="task.status === 'done' ? 'line-through text-ink-muted' : 'text-ink'"
            >
              {{ task.title }}
            </div>
            <div class="text-[10px] text-ink-muted">
              {{ task.scheduledDate }} · {{ task.estimatedMinutes }} 分钟
            </div>
          </div>
          <button
            type="button"
            class="w-8 h-8 rounded-full flex items-center justify-center text-ink-muted hover:text-accent"
            :title="task.reminderId ? '解除提醒' : '设置 20:00 提醒'"
            @click="
              task.reminderId
                ? studyStore.unbindTaskReminder(task.id)
                : studyStore.bindTaskReminder(task.id, '20:00')
            "
          >
            <Bell v-if="task.reminderId" class="w-3.5 h-3.5 text-accent" />
            <BellOff v-else class="w-3.5 h-3.5" />
          </button>
          <button
            v-if="task.status !== 'done'"
            type="button"
            class="w-8 h-8 rounded-full flex items-center justify-center text-ink-muted hover:text-warning"
            title="顺延到明天"
            @click="studyStore.postponeTaskToTomorrow(task.id)"
          >
            <CalendarArrowUp class="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            class="w-8 h-8 rounded-full flex items-center justify-center text-ink-muted hover:text-danger"
            title="删除任务"
            @click="studyStore.deleteTask(task.id)"
          >
            <Trash2 class="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <!-- 未分类任务 -->
      <div v-if="uncategorizedTasks.length > 0" class="rounded-2xl border border-line bg-canvas/60 p-3 space-y-2">
        <div class="text-xs font-semibold text-ink-muted">未分类阶段任务</div>
        <div
          v-for="task in uncategorizedTasks"
          :key="task.id"
          class="flex items-center gap-2 bg-surface rounded-xl px-2.5 py-2 border border-line/70"
        >
          <button
            type="button"
            class="w-6 h-6 rounded-md border flex items-center justify-center shrink-0"
            :class="task.status === 'done' ? 'bg-success border-success text-white' : 'border-line'"
            @click="studyStore.toggleTaskDone(task.id)"
          >
            <Check v-if="task.status === 'done'" class="w-3.5 h-3.5" />
          </button>
          <div class="flex-1 min-w-0">
            <div
              class="text-xs truncate"
              :class="task.status === 'done' ? 'line-through text-ink-muted' : 'text-ink'"
            >
              {{ task.title }}
            </div>
            <div class="text-[10px] text-ink-muted">
              {{ task.scheduledDate }} · {{ task.estimatedMinutes }} 分钟
            </div>
          </div>
          <button
            v-if="task.status !== 'done'"
            type="button"
            class="w-8 h-8 rounded-full flex items-center justify-center text-ink-muted hover:text-warning"
            title="顺延到明天"
            @click="studyStore.postponeTaskToTomorrow(task.id)"
          >
            <CalendarArrowUp class="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <StudyTaskForm
        :open="taskFormOpen"
        :goal-id="goal.id"
        :milestones="milestones"
        @close="taskFormOpen = false"
        @save="handleSaveTask"
      />
    </div>
  </div>
</template>
