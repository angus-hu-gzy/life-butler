import { describe, expect, it } from 'vitest';
import {
  calculateGoalProgress,
  calculateMilestoneProgress,
  calculateWeeklyDelta,
} from '@/modules/study/progress';
import type { StudyTask } from '@/domain/types';

function makeTask(partial: Partial<StudyTask>): StudyTask {
  return {
    id: partial.id ?? `t-${Math.random()}`,
    userId: 'local-user',
    createdAt: '',
    updatedAt: '',
    goalId: partial.goalId ?? 'g1',
    milestoneId: partial.milestoneId ?? null,
    title: partial.title ?? '任务',
    scheduledDate: partial.scheduledDate ?? '2026-12-28',
    estimatedMinutes: partial.estimatedMinutes ?? 30,
    status: partial.status ?? 'todo',
    completedAt: partial.completedAt ?? null,
  };
}

describe('study progress helpers', () => {
  it('handles zero tasks safely', () => {
    expect(calculateGoalProgress([])).toEqual({ done: 0, total: 0, percent: 0 });
  });

  it('rounds goal and milestone progress accurately', () => {
    const tasks = [
      makeTask({ milestoneId: 'm1', status: 'done' }),
      makeTask({ milestoneId: 'm1', status: 'todo' }),
      makeTask({ milestoneId: 'm2', status: 'todo' }),
    ];
    expect(calculateGoalProgress(tasks)).toEqual({ done: 1, total: 3, percent: 33 });
    expect(calculateMilestoneProgress(tasks, 'm1')).toEqual({ done: 1, total: 2, percent: 50 });
  });

  it('calculates week-over-week completion delta', () => {
    // 2026-12-28 is Monday
    const tasks = [
      makeTask({ status: 'done', completedAt: '2026-12-28T10:00:00' }),
      makeTask({ status: 'done', completedAt: '2026-12-29T10:00:00' }),
      makeTask({ status: 'done', completedAt: '2026-12-30T10:00:00' }),
      makeTask({ status: 'done', completedAt: '2026-12-22T10:00:00' }), // last week
      makeTask({ status: 'todo', scheduledDate: '2026-12-28' }),
    ];
    const delta = calculateWeeklyDelta(tasks, '2026-12-28');
    expect(delta).toEqual({ thisWeek: 3, lastWeek: 1, diff: 2, direction: 'up' });
  });
});
