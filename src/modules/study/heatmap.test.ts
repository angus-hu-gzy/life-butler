import { describe, expect, it } from 'vitest';
import {
  buildHeatmapGrid,
  calculateFocusStats,
  calculateStudyStreak,
} from '@/modules/study/heatmap';
import type { FocusSession, ReviewItem, StudyTask } from '@/domain/types';

function makeSession(date: string, actualMinutes: number): FocusSession {
  return {
    id: `fs-${date}-${actualMinutes}`,
    userId: 'local-user',
    createdAt: '',
    updatedAt: '',
    date,
    taskTitle: '专注',
    plannedMinutes: 25,
    actualMinutes,
    completed: true,
    startedAt: '',
    endedAt: '',
  };
}

describe('study heatmap & focus stats', () => {
  it('builds a Monday-aligned 84-day grid with composite levels', () => {
    const tasks: StudyTask[] = [
      {
        id: 't1',
        userId: 'local-user',
        createdAt: '',
        updatedAt: '',
        goalId: 'g1',
        title: '做题',
        scheduledDate: '2026-12-28',
        estimatedMinutes: 30,
        status: 'done',
        completedAt: '2026-12-28T10:00:00',
      },
    ];
    const sessions = [makeSession('2026-12-28', 45)]; // +3 score
    const reviews: ReviewItem[] = [
      {
        id: 'r1',
        userId: 'local-user',
        createdAt: '',
        updatedAt: '',
        title: '指针',
        stage: 1,
        nextReviewDate: '2026-12-31',
        completedCount: 1,
        status: 'active',
        lastReviewedAt: '2026-12-28T15:00:00',
      },
    ];

    const grid = buildHeatmapGrid(tasks, sessions, reviews, 12, '2026-12-28');
    expect(grid.length).toBe(84);
    const todayCell = grid.find((c) => c.date === '2026-12-28')!;
    expect(todayCell.taskCount).toBe(1);
    expect(todayCell.focusMinutes).toBe(45);
    expect(todayCell.reviewCount).toBe(1);
    expect(todayCell.score).toBe(6); // 2 + 3 + 1
    expect(todayCell.level).toBe(3);
  });

  it('computes streak allowing today to be unstarted', () => {
    const sessions = [makeSession('2026-12-27', 25), makeSession('2026-12-26', 30)];
    const grid = buildHeatmapGrid([], sessions, [], 12, '2026-12-28');
    expect(calculateStudyStreak(grid, '2026-12-28')).toBe(2);
  });

  it('computes today, weekly, and diff focus minutes', () => {
    const sessions = [
      makeSession('2026-12-28', 50), // this week (Mon) + today
      makeSession('2026-12-29', 25), // this week
      makeSession('2026-12-22', 40), // last week
    ];
    const stats = calculateFocusStats(sessions, '2026-12-28');
    expect(stats.todayMinutes).toBe(50);
    expect(stats.thisWeekMinutes).toBe(75);
    expect(stats.lastWeekMinutes).toBe(40);
    expect(stats.diffMinutes).toBe(35);
    expect(stats.totalMinutes).toBe(115);
  });
});
