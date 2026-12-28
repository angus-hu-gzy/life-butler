import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import dayjs from 'dayjs';
import type { FocusSession, ReviewItem, StudyGoal, StudyMilestone, StudyTask } from '@/domain/types';
import {
  focusSessionRepo,
  reminderRepo,
  reviewItemRepo,
  studyRepo,
} from '@/repositories/localRepos';
import { calculateGoalProgress, calculateWeeklyDelta } from '@/modules/study/progress';
import { advanceReview, computeInitialReviewDate } from '@/modules/study/ebbinghaus';
import { buildHeatmapGrid, calculateFocusStats, calculateStudyStreak } from '@/modules/study/heatmap';
import { useReminderStore } from '@/modules/reminders/reminderStore';

export const useStudyStore = defineStore('study', () => {
  const goals = ref<StudyGoal[]>([]);
  const milestones = ref<StudyMilestone[]>([]);
  const tasks = ref<StudyTask[]>([]);
  const focusSessions = ref<FocusSession[]>([]);
  const reviewItems = ref<ReviewItem[]>([]);
  const loading = ref(false);

  const activeGoals = computed(() => goals.value.filter((g) => g.status === 'active'));
  const weeklyDelta = computed(() => calculateWeeklyDelta(tasks.value));
  const focusStats = computed(() => calculateFocusStats(focusSessions.value));
  const heatmapGrid = computed(() =>
    buildHeatmapGrid(tasks.value, focusSessions.value, reviewItems.value, 12),
  );
  const studyStreak = computed(() => calculateStudyStreak(heatmapGrid.value));

  const todayTasks = computed(() => {
    const today = dayjs().format('YYYY-MM-DD');
    return tasks.value
      .filter((t) => t.scheduledDate <= today && t.status !== 'done')
      .sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
  });

  const dueReviews = computed(() => {
    const today = dayjs().format('YYYY-MM-DD');
    return reviewItems.value
      .filter((r) => r.status === 'active' && r.nextReviewDate <= today)
      .sort((a, b) => a.nextReviewDate.localeCompare(b.nextReviewDate));
  });

  const upcomingReviews = computed(() => {
    const today = dayjs().format('YYYY-MM-DD');
    return reviewItems.value
      .filter((r) => r.status === 'active' && r.nextReviewDate > today)
      .sort((a, b) => a.nextReviewDate.localeCompare(b.nextReviewDate));
  });

  const masteredReviews = computed(() =>
    reviewItems.value
      .filter((r) => r.status === 'mastered')
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
  );

  function goalTasks(goalId: string): StudyTask[] {
    return tasks.value.filter((t) => t.goalId === goalId);
  }

  function goalMilestones(goalId: string): StudyMilestone[] {
    return milestones.value
      .filter((m) => m.goalId === goalId)
      .sort((a, b) => a.order - b.order);
  }

  function goalProgress(goalId: string) {
    return calculateGoalProgress(goalTasks(goalId));
  }

  async function load(): Promise<void> {
    loading.value = true;
    try {
      const [g, m, t, fs, ri] = await Promise.all([
        studyRepo.listGoals(),
        studyRepo.listMilestones(),
        studyRepo.listTasks(),
        focusSessionRepo.list(),
        reviewItemRepo.list(),
      ]);
      goals.value = g;
      milestones.value = m;
      tasks.value = t;
      focusSessions.value = fs;
      reviewItems.value = ri;
    } finally {
      loading.value = false;
    }
  }

  async function createGoal(input: {
    title: string;
    description?: string;
    startDate?: string;
    targetDate?: string | null;
    dailyMinutes: number;
  }): Promise<StudyGoal> {
    const record = await studyRepo.createGoal({
      title: input.title.trim(),
      description: input.description?.trim() || undefined,
      startDate: input.startDate ?? dayjs().format('YYYY-MM-DD'),
      targetDate: input.targetDate ?? null,
      dailyMinutes: input.dailyMinutes,
      status: 'active',
    });
    await load();
    return record;
  }

  async function updateGoal(
    id: string,
    patch: Partial<Omit<StudyGoal, 'id' | 'userId' | 'createdAt'>>,
  ): Promise<void> {
    await studyRepo.updateGoal(id, patch);
    await load();
  }

  async function deleteGoal(id: string): Promise<void> {
    const relatedTasks = tasks.value.filter((t) => t.goalId === id);
    const reminderStore = useReminderStore();
    for (const t of relatedTasks) {
      if (t.reminderId) await reminderStore.remove(t.reminderId);
      await studyRepo.softDeleteTask(t.id);
    }
    const relatedMs = milestones.value.filter((m) => m.goalId === id);
    for (const m of relatedMs) {
      await studyRepo.softDeleteMilestone(m.id);
    }
    await studyRepo.softDeleteGoal(id);
    await load();
  }

  async function createMilestone(
    goalId: string,
    title: string,
    targetDate?: string | null,
  ): Promise<StudyMilestone> {
    const current = goalMilestones(goalId);
    const record = await studyRepo.createMilestone({
      goalId,
      title: title.trim(),
      order: current.length + 1,
      targetDate: targetDate ?? null,
    });
    await load();
    return record;
  }

  async function deleteMilestone(milestoneId: string, deleteTasks: boolean): Promise<void> {
    const relatedTasks = tasks.value.filter((t) => t.milestoneId === milestoneId);
    for (const t of relatedTasks) {
      if (deleteTasks) {
        await studyRepo.softDeleteTask(t.id);
      } else {
        await studyRepo.updateTask(t.id, { milestoneId: null });
      }
    }
    await studyRepo.softDeleteMilestone(milestoneId);
    await load();
  }

  async function createTask(input: {
    goalId: string;
    milestoneId?: string | null;
    title: string;
    note?: string;
    scheduledDate: string;
    estimatedMinutes: number;
    reminderTimeHHMM?: string | null;
  }): Promise<StudyTask> {
    const task = await studyRepo.createTask({
      goalId: input.goalId,
      milestoneId: input.milestoneId ?? null,
      title: input.title.trim(),
      note: input.note?.trim() || undefined,
      scheduledDate: input.scheduledDate,
      estimatedMinutes: input.estimatedMinutes,
      status: 'todo',
      reminderId: null,
      completedAt: null,
    });

    if (input.reminderTimeHHMM) {
      await bindTaskReminder(task.id, input.reminderTimeHHMM);
    } else {
      await load();
    }
    return task;
  }

  async function toggleTaskDone(taskId: string): Promise<{ completedNow: boolean; task?: StudyTask }> {
    const task = await studyRepo.getTaskById(taskId);
    if (!task) return { completedNow: false };
    const isNowDone = task.status !== 'done';
    const updated = await studyRepo.updateTask(taskId, {
      status: isNowDone ? 'done' : 'todo',
      completedAt: isNowDone ? new Date().toISOString() : null,
    });
    await load();
    return { completedNow: isNowDone, task: updated };
  }

  async function bindTaskReminder(taskId: string, timeHHMM: string): Promise<void> {
    const task = await studyRepo.getTaskById(taskId);
    if (!task) return;
    const [h, m] = timeHHMM.split(':').map(Number);
    const triggerAt = dayjs(task.scheduledDate)
      .hour(Number.isFinite(h) ? h : 20)
      .minute(Number.isFinite(m) ? m : 0)
      .second(0)
      .millisecond(0)
      .toISOString();

    const reminderStore = useReminderStore();
    if (task.reminderId) {
      await reminderStore.update(task.reminderId, {
        title: `学习：${task.title}`,
        triggerAt,
        status: 'pending',
        snoozedUntil: null,
      });
    } else {
      const rem = await reminderStore.create({
        title: `学习：${task.title}`,
        triggerAt,
        level: 'normal',
        recurrence: { type: 'none' },
        sourceType: 'study_task',
        sourceId: task.id,
      });
      await studyRepo.updateTask(taskId, { reminderId: rem.id });
    }
    await load();
  }

  async function unbindTaskReminder(taskId: string): Promise<void> {
    const task = await studyRepo.getTaskById(taskId);
    if (!task || !task.reminderId) return;
    const reminderStore = useReminderStore();
    await reminderStore.remove(task.reminderId);
    await studyRepo.updateTask(taskId, { reminderId: null });
    await load();
  }

  async function postponeTaskToTomorrow(taskId: string): Promise<void> {
    const task = await studyRepo.getTaskById(taskId);
    if (!task) return;
    const tomorrow = dayjs().add(1, 'day').format('YYYY-MM-DD');
    await studyRepo.updateTask(taskId, { scheduledDate: tomorrow, status: 'postponed' });

    if (task.reminderId) {
      const rem = await reminderRepo.getById(task.reminderId);
      if (rem && rem.status !== 'done') {
        const oldTime = dayjs(rem.triggerAt);
        const newTrigger = dayjs(tomorrow)
          .hour(oldTime.hour())
          .minute(oldTime.minute())
          .second(0)
          .millisecond(0)
          .toISOString();
        const reminderStore = useReminderStore();
        await reminderStore.update(rem.id, {
          triggerAt: newTrigger,
          status: 'pending',
          snoozedUntil: null,
        });
      }
    }
    await load();
  }

  async function postponeAllIncompleteToday(): Promise<number> {
    const today = dayjs().format('YYYY-MM-DD');
    const targets = tasks.value.filter((t) => t.scheduledDate <= today && t.status !== 'done');
    for (const t of targets) {
      await postponeTaskToTomorrow(t.id);
    }
    return targets.length;
  }

  async function deleteTask(taskId: string): Promise<void> {
    const task = await studyRepo.getTaskById(taskId);
    if (task?.reminderId) {
      const reminderStore = useReminderStore();
      await reminderStore.remove(task.reminderId);
    }
    await studyRepo.softDeleteTask(taskId);
    await load();
  }

  // ---- 番茄钟专注记录 ----
  async function logFocusSession(input: {
    goalId?: string | null;
    taskId?: string | null;
    taskTitle: string;
    plannedMinutes: number;
    actualMinutes: number;
    completed: boolean;
    startedAt: string;
    endedAt: string;
  }): Promise<FocusSession> {
    const record = await focusSessionRepo.create({
      date: dayjs(input.endedAt).format('YYYY-MM-DD'),
      goalId: input.goalId ?? null,
      taskId: input.taskId ?? null,
      taskTitle: input.taskTitle.trim() || '自由专注',
      plannedMinutes: input.plannedMinutes,
      actualMinutes: Math.max(1, Math.round(input.actualMinutes)),
      completed: input.completed,
      startedAt: input.startedAt,
      endedAt: input.endedAt,
    });
    await load();
    return record;
  }

  async function deleteFocusSession(id: string): Promise<void> {
    await focusSessionRepo.softDelete(id);
    await load();
  }

  // ---- 艾宾浩斯间隔复习（1/3/7/14 天）----
  async function enrollReview(input: {
    title: string;
    note?: string;
    goalId?: string | null;
    sourceTaskId?: string | null;
  }): Promise<ReviewItem> {
    if (input.sourceTaskId) {
      const existing = await reviewItemRepo.findBySourceTaskId(input.sourceTaskId);
      if (existing) return existing;
    }
    const record = await reviewItemRepo.create({
      title: input.title.trim(),
      note: input.note?.trim() || undefined,
      goalId: input.goalId ?? null,
      sourceTaskId: input.sourceTaskId ?? null,
      stage: 0,
      nextReviewDate: computeInitialReviewDate(),
      completedCount: 0,
      status: 'active',
      lastReviewedAt: null,
      reminderId: null,
    });
    await load();
    return record;
  }

  async function submitReview(id: string, remembered: boolean): Promise<ReviewItem | undefined> {
    const existing = await reviewItemRepo.getById(id);
    if (!existing) return undefined;
    const patch = advanceReview(existing, remembered);
    const updated = await reviewItemRepo.update(id, patch);
    await load();
    return updated;
  }

  async function deleteReview(id: string): Promise<void> {
    await reviewItemRepo.softDelete(id);
    await load();
  }

  return {
    goals,
    milestones,
    tasks,
    focusSessions,
    reviewItems,
    loading,
    activeGoals,
    weeklyDelta,
    focusStats,
    heatmapGrid,
    studyStreak,
    todayTasks,
    dueReviews,
    upcomingReviews,
    masteredReviews,
    goalTasks,
    goalMilestones,
    goalProgress,
    load,
    createGoal,
    updateGoal,
    deleteGoal,
    createMilestone,
    deleteMilestone,
    createTask,
    toggleTaskDone,
    bindTaskReminder,
    unbindTaskReminder,
    postponeTaskToTomorrow,
    postponeAllIncompleteToday,
    deleteTask,
    logFocusSession,
    deleteFocusSession,
    enrollReview,
    submitReview,
    deleteReview,
  };
});
