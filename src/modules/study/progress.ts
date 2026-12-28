import dayjs from 'dayjs';
import type { StudyTask } from '@/domain/types';

export interface ProgressStats {
  done: number;
  total: number;
  percent: number;
}

export interface WeeklyDeltaStats {
  thisWeek: number;
  lastWeek: number;
  diff: number;
  direction: 'up' | 'down' | 'flat';
}

export function calculateGoalProgress(tasks: StudyTask[]): ProgressStats {
  const total = tasks.length;
  if (total === 0) return { done: 0, total: 0, percent: 0 };
  const done = tasks.filter((t) => t.status === 'done').length;
  return {
    done,
    total,
    percent: Math.round((done / total) * 100),
  };
}

export function calculateMilestoneProgress(tasks: StudyTask[], milestoneId: string): ProgressStats {
  return calculateGoalProgress(tasks.filter((t) => t.milestoneId === milestoneId));
}

function getMondayStart(dateStr: string): dayjs.Dayjs {
  const d = dayjs(dateStr).startOf('day');
  const dow = d.day(); // 0=Sun, 1=Mon...
  const offset = dow === 0 ? -6 : 1 - dow;
  return d.add(offset, 'day');
}

export function calculateWeeklyDelta(
  tasks: StudyTask[],
  referenceDate: string = dayjs().format('YYYY-MM-DD'),
): WeeklyDeltaStats {
  const thisMon = getMondayStart(referenceDate);
  const nextMon = thisMon.add(7, 'day');
  const lastMon = thisMon.subtract(7, 'day');

  let thisWeek = 0;
  let lastWeek = 0;

  for (const t of tasks) {
    if (t.status !== 'done') continue;
    const dateKey = t.completedAt ? dayjs(t.completedAt) : dayjs(t.scheduledDate);
    if (!dateKey.isValid()) continue;
    if (!dateKey.isBefore(thisMon) && dateKey.isBefore(nextMon)) {
      thisWeek += 1;
    } else if (!dateKey.isBefore(lastMon) && dateKey.isBefore(thisMon)) {
      lastWeek += 1;
    }
  }

  const diff = thisWeek - lastWeek;
  return {
    thisWeek,
    lastWeek,
    diff,
    direction: diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat',
  };
}
