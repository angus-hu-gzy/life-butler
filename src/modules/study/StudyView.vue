<script setup lang="ts">
import { onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import dayjs from 'dayjs';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BookOpen,
  Brain,
  CalendarArrowUp,
  Check,
  Flame,
  Plus,
  Sparkles,
  X,
} from 'lucide-vue-next';
import type { StudyGoal, StudyTask } from '@/domain/types';
import { useStudyStore } from '@/modules/study/studyStore';
import ProgressRingSvg from '@/shared/components/ProgressRingSvg.vue';
import StudyHeatmapSvg from '@/shared/components/StudyHeatmapSvg.vue';
import PomodoroPanel from '@/modules/study/PomodoroPanel.vue';
import ReviewQueuePanel from '@/modules/study/ReviewQueuePanel.vue';
import GoalDetailSheet from '@/modules/study/GoalDetailSheet.vue';

const router = useRouter();
const studyStore = useStudyStore();

const activeTab = ref<'plans' | 'focus' | 'review'>('plans');
const createGoalOpen = ref(false);
const selectedGoalId = ref<string | null>(null);
const goalTitle = ref('');
const goalDesc = ref('');
const targetDate = ref(dayjs().add(14, 'day').format('YYYY-MM-DD'));
const dailyMinutes = ref(60);
const justCompletedTask = ref<StudyTask | null>(null);
const reviewNotice = ref('');

onMounted(() => {
  void studyStore.load();
});

const selectedGoal = () => studyStore.goals.find((g) => g.id === selectedGoalId.value) ?? null;

async function handleCreateGoal(): Promise<void> {
  if (!goalTitle.value.trim()) return;
  await studyStore.createGoal({
    title: goalTitle.value.trim(),
    description: goalDesc.value.trim() || undefined,
    targetDate: targetDate.value || null,
    dailyMinutes: Math.max(10, Number(dailyMinutes.value) || 60),
  });
  goalTitle.value = '';
  goalDesc.value = '';
  createGoalOpen.value = false;
}

async function handleToggleTask(taskId: string): Promise<void> {
  const res = await studyStore.toggleTaskDone(taskId);
  if (res.completedNow && res.task) {
    justCompletedTask.value = res.task;
    reviewNotice.value = '';
    setTimeout(() => {
      if (justCompletedTask.value?.id === res.task?.id) {
        justCompletedTask.value = null;
      }
    }, 6000);
  }
}

async function enrollCompletedTask(): Promise<void> {
  if (!justCompletedTask.value) return;
  await studyStore.enrollReview({
    title: justCompletedTask.value.title,
    goalId: justCompletedTask.value.goalId,
    sourceTaskId: justCompletedTask.value.id,
  });
  reviewNotice.value = `已将「${justCompletedTask.value.title}」加入 1/3/7/14 天复习队列`;
  justCompletedTask.value = null;
  setTimeout(() => {
    reviewNotice.value = '';
  }, 3200);
}

function daysLeft(date?: string | null): string {
  if (!date) return '未设截止日';
  const diff = dayjs(date).startOf('day').diff(dayjs().startOf('day'), 'day');
  if (diff < 0) return `已逾期 ${Math.abs(diff)} 天`;
  if (diff === 0) return '今天截止';
  return `剩余 ${diff} 天`;
}

function askAiPlan(): void {
  void router.push({
    path: '/butler',
    query: {
      prompt: '我想让管家帮我拆解一个学习计划（请先评估时间是否合理再生成预览）：目标、截止日期、每日可用时长是：',
    },
  });
}

function askAiReschedule(title?: string): void {
  selectedGoalId.value = null;
  const suffix = title ? `「${title}」` : '最近的学习任务';
  void router.push({
    path: '/butler',
    query: {
      prompt: `我今天有点累，请帮我看看${suffix}，把任务拆小或合理顺延（请先确认后再修改）：`,
    },
  });
}
</script>

<template>
  <div class="p-4 space-y-4">
    <!-- 顶部三分段切换 -->
    <div class="grid grid-cols-3 bg-subtle rounded-xl p-1 gap-1">
      <button
        type="button"
        class="min-h-[38px] rounded-lg text-xs font-medium transition"
        :class="activeTab === 'plans' ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted'"
        @click="activeTab = 'plans'"
      >
        目标计划
      </button>
      <button
        type="button"
        class="min-h-[38px] rounded-lg text-xs font-medium transition"
        :class="activeTab === 'focus' ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted'"
        @click="activeTab = 'focus'"
      >
        番茄专注
      </button>
      <button
        type="button"
        class="min-h-[38px] rounded-lg text-xs font-medium transition"
        :class="activeTab === 'review' ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted'"
        @click="activeTab = 'review'"
      >
        间隔复习
        <span v-if="studyStore.dueReviews.length > 0" class="text-accent font-semibold">
          ({{ studyStore.dueReviews.length }})
        </span>
      </button>
    </div>

    <!-- 目标计划 -->
    <template v-if="activeTab === 'plans'">
      <!-- 紧凑统计概览 -->
      <section class="grid grid-cols-3 gap-2">
        <div class="bg-surface rounded-2xl border border-line p-3 space-y-0.5">
          <div class="text-[10px] text-ink-muted">本周任务</div>
          <div class="flex items-center gap-1">
            <span class="text-lg font-bold text-ink tabular-nums">{{ studyStore.weeklyDelta.thisWeek }}</span>
            <span
              class="inline-flex items-center text-[10px] font-medium"
              :class="
                studyStore.weeklyDelta.direction === 'up'
                  ? 'text-success'
                  : studyStore.weeklyDelta.direction === 'down'
                    ? 'text-warning'
                    : 'text-ink-muted'
              "
            >
              <ArrowUp v-if="studyStore.weeklyDelta.direction === 'up'" class="w-3 h-3" />
              <ArrowDown v-else-if="studyStore.weeklyDelta.direction === 'down'" class="w-3 h-3" />
              <ArrowRight v-else class="w-3 h-3" />
              {{ studyStore.weeklyDelta.diff >= 0 ? `+${studyStore.weeklyDelta.diff}` : studyStore.weeklyDelta.diff }}
            </span>
          </div>
        </div>
        <button
          type="button"
          class="bg-surface rounded-2xl border border-line p-3 text-left space-y-0.5"
          @click="activeTab = 'focus'"
        >
          <div class="text-[10px] text-ink-muted">今日专注</div>
          <div class="text-lg font-bold text-accent tabular-nums">
            {{ studyStore.focusStats.todayMinutes }}m
          </div>
        </button>
        <div class="bg-surface rounded-2xl border border-line p-3 space-y-0.5">
          <div class="text-[10px] text-ink-muted">连续学习</div>
          <div class="text-lg font-bold text-ink tabular-nums inline-flex items-center gap-1">
            <Flame class="w-4 h-4 text-warning" />
            <span>{{ studyStore.studyStreak }}天</span>
          </div>
        </div>
      </section>

      <!-- AI 快捷条 -->
      <div class="flex gap-2">
        <button
          type="button"
          class="flex-1 min-h-[38px] rounded-xl bg-accent-soft text-accent text-xs font-medium inline-flex items-center justify-center gap-1"
          @click="askAiPlan"
        >
          <Sparkles class="w-3.5 h-3.5" />
          <span>AI 拆解学习计划</span>
        </button>
        <button
          type="button"
          class="flex-1 min-h-[38px] rounded-xl bg-surface border border-line text-ink-muted text-xs"
          @click="askAiReschedule()"
        >
          累了 · 顺延 / 拆小
        </button>
      </div>

      <!-- GitHub 式学习打卡热力图 -->
      <StudyHeatmapSvg :cells="studyStore.heatmapGrid" :streak="studyStore.studyStreak" />

      <!-- 完成后一键加入间隔复习提示 -->
      <div
        v-if="justCompletedTask"
        class="rounded-xl bg-success/10 border border-success/30 px-3 py-2 flex items-center justify-between gap-2 text-xs"
      >
        <span class="truncate text-ink">已完成「{{ justCompletedTask.title }}」</span>
        <button
          type="button"
          class="px-2.5 py-1 rounded-lg bg-success text-white font-medium inline-flex items-center gap-1 shrink-0"
          @click="enrollCompletedTask"
        >
          <Brain class="w-3 h-3" />
          <span>加入复习</span>
        </button>
      </div>
      <p v-if="reviewNotice" class="text-xs text-success px-1">{{ reviewNotice }}</p>

      <!-- 今日待办学习任务 -->
      <section v-if="studyStore.todayTasks.length > 0" class="space-y-2">
        <div class="text-xs font-semibold text-ink px-1">
          今日待完成（{{ studyStore.todayTasks.length }}）
        </div>
        <div
          v-for="task in studyStore.todayTasks"
          :key="task.id"
          class="bg-surface rounded-2xl border border-line px-3.5 py-3 flex items-center gap-3"
        >
          <button
            type="button"
            class="w-7 h-7 rounded-full border-2 border-line hover:border-success flex items-center justify-center shrink-0"
            aria-label="完成任务"
            @click="handleToggleTask(task.id)"
          >
            <Check class="w-3.5 h-3.5 text-transparent hover:text-success" />
          </button>
          <div class="flex-1 min-w-0">
            <div class="text-sm text-ink truncate">{{ task.title }}</div>
            <div class="text-[11px] text-ink-muted">
              {{ task.scheduledDate }} · {{ task.estimatedMinutes }} 分钟
            </div>
          </div>
          <button
            type="button"
            class="px-2.5 h-8 rounded-full bg-subtle text-[11px] text-ink-muted hover:text-warning inline-flex items-center gap-1 shrink-0"
            @click="studyStore.postponeTaskToTomorrow(task.id)"
          >
            <CalendarArrowUp class="w-3 h-3" />
            <span>顺延</span>
          </button>
        </div>
      </section>

      <!-- 学习目标卡片 -->
      <section class="space-y-2.5">
        <div class="text-xs font-semibold text-ink px-1">
          学习目标（{{ studyStore.activeGoals.length }}）
        </div>

        <div v-if="studyStore.activeGoals.length > 0" class="space-y-2.5">
          <article
            v-for="goal in studyStore.activeGoals"
            :key="goal.id"
            class="bg-surface rounded-2xl border border-line p-4 flex items-center gap-3.5 cursor-pointer active:scale-[0.99] transition"
            @click="selectedGoalId = goal.id"
          >
            <ProgressRingSvg :percent="studyStore.goalProgress(goal.id).percent" :size="56" />
            <div class="flex-1 min-w-0 space-y-1">
              <h3 class="text-sm font-semibold text-ink truncate">{{ goal.title }}</h3>
              <p v-if="goal.description" class="text-xs text-ink-muted truncate">{{ goal.description }}</p>
              <div class="flex items-center gap-2 text-[11px] text-ink-muted">
                <span>{{ daysLeft(goal.targetDate) }}</span>
                <span>·</span>
                <span>
                  {{
                    studyStore.goalProgress(goal.id).total === 0
                      ? '待拆解任务'
                      : `${studyStore.goalProgress(goal.id).done}/${studyStore.goalProgress(goal.id).total} 项`
                  }}
                </span>
              </div>
            </div>
          </article>
        </div>

        <div v-else class="bg-surface rounded-2xl border border-line p-8 text-center space-y-3">
          <div class="w-12 h-12 rounded-2xl bg-accent-soft text-accent mx-auto flex items-center justify-center">
            <BookOpen class="w-6 h-6" />
          </div>
          <p class="text-sm text-ink-muted">还没有学习目标，手动创建或让管家帮你拆解吧</p>
          <button
            type="button"
            class="min-h-[44px] px-5 rounded-full bg-accent text-white text-sm font-medium inline-flex items-center gap-1.5"
            @click="createGoalOpen = true"
          >
            <Plus class="w-4 h-4" />
            <span>新建目标</span>
          </button>
        </div>
      </section>

      <button
        type="button"
        class="fixed bottom-20 right-4 md:right-[calc(50%-15rem)] z-20 w-13 h-13 rounded-full bg-accent text-white shadow-lg flex items-center justify-center active:scale-95 transition"
        aria-label="新建学习目标"
        @click="createGoalOpen = true"
      >
        <Plus class="w-6 h-6" />
      </button>
    </template>

    <!-- 番茄专注 -->
    <PomodoroPanel v-else-if="activeTab === 'focus'" />

    <!-- 间隔复习 -->
    <ReviewQueuePanel v-else />

    <!-- 新建目标弹层 -->
    <div
      v-if="createGoalOpen"
      class="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-[2px]"
      @click.self="createGoalOpen = false"
    >
      <div class="w-full max-w-lg bg-surface rounded-t-3xl border-t border-line p-5 pb-safe space-y-3.5">
        <div class="flex items-center justify-between">
          <h3 class="text-base font-semibold text-ink">新建学习目标</h3>
          <button
            type="button"
            class="w-10 h-10 rounded-full flex items-center justify-center text-ink-muted hover:bg-subtle"
            @click="createGoalOpen = false"
          >
            <X class="w-5 h-5" />
          </button>
        </div>

        <input
          v-model="goalTitle"
          type="text"
          placeholder="如：C 语言期末冲刺"
          class="w-full h-11 px-3 rounded-xl bg-subtle/70 border border-line text-sm text-ink"
        />
        <input
          v-model="goalDesc"
          type="text"
          placeholder="目标说明（可选）"
          class="w-full h-11 px-3 rounded-xl bg-subtle/70 border border-line text-sm text-ink"
        />
        <div class="grid grid-cols-2 gap-2.5">
          <div>
            <label class="block text-xs text-ink-muted mb-1">截止日期</label>
            <input
              v-model="targetDate"
              type="date"
              class="w-full h-11 px-3 rounded-xl bg-subtle/70 border border-line text-sm text-ink"
            />
          </div>
          <div>
            <label class="block text-xs text-ink-muted mb-1">每日可用（分钟）</label>
            <input
              v-model.number="dailyMinutes"
              type="number"
              min="10"
              max="600"
              class="w-full h-11 px-3 rounded-xl bg-subtle/70 border border-line text-sm text-ink"
            />
          </div>
        </div>
        <div class="flex gap-2.5">
          <button
            type="button"
            class="flex-1 min-h-[44px] rounded-xl bg-subtle border border-line text-sm text-ink-muted"
            @click="createGoalOpen = false"
          >
            取消
          </button>
          <button
            type="button"
            class="flex-1 min-h-[44px] rounded-xl bg-accent text-white text-sm font-medium"
            @click="handleCreateGoal"
          >
            创建目标
          </button>
        </div>
      </div>
    </div>

    <GoalDetailSheet
      :goal="selectedGoal() as StudyGoal | null"
      @close="selectedGoalId = null"
      @ask-reschedule="askAiReschedule"
    />
  </div>
</template>
