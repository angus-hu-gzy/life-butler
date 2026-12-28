import dayjs from 'dayjs';
import type { FocusSession, ReviewItem, StudyTask } from '@/domain/types';

export interface HeatmapCell {
  date: string; // YYYY-MM-DD
  weekday: number; // 0=Mon ... 6=Sun
  weekIndex: number; // 0..weeks-1
  taskCount: number;
  focusMinutes: number;
  reviewCount: number;
  score: number;
  level: 0 | 1 | 2 | 3 | 4;
  isFuture: boolean;
}

export interface FocusStats {
  todayMinutes: number;
  thisWeekMinutes: number;
  lastWeekMinutes: number;
  diffMinutes: number;
  totalMinutes: number;
}

function getMonday(dateStr: string): dayjs.Dayjs {
  const d = dayjs(dateStr).startOf('day');
  const dow = d.day();
  const offset = dow === 0 ? -6 : 1 - dow;
  return d.add(offset, 'day');
}

function scoreToLevel(score: number): 0 | 1 | 2 | 3 | 4 {
  if (score <= 0) return 0;
  if (score <= 2) return 1;
  if (score <= 4) return 2;
  if (score <= 7) return 3;
  return 4;
}

export function buildHeatmapGrid(
  tasks: StudyTask[],
  sessions: FocusSession[],
  reviews: ReviewItem[],
  weeks = 12,
  referenceDate: string = dayjs().format('YYYY-MM-DD'),
): HeatmapCell[] {
  const today = dayjs(referenceDate).startOf('day');
  const thisMonday = getMonday(referenceDate);
  const startMonday = thisMonday.subtract(weeks - 1, 'week');

  const taskMap = new Map<string, number>();
  for (const t of tasks) {
    if (t.status !== 'done') continue;
    const key = t.completedAt ? dayjs(t.completedAt).format('YYYY-MM-DD') : t.scheduledDate;
    taskMap.set(key, (taskMap.get(key) ?? 0) + 1);
  }

  const focusMap = new Map<string, number>();
  for (const s of sessions) {
    focusMap.set(s.date, (focusMap.get(s.date) ?? 0) + Math.max(0, s.actualMinutes));
  }

  const reviewMap = new Map<string, number>();
  for (const r of reviews) {
    if (!r.lastReviewedAt) continue;
    const key = dayjs(r.lastReviewedAt).format('YYYY-MM-DD');
    reviewMap.set(key, (reviewMap.get(key) ?? 0) + 1);
  }

  const cells: HeatmapCell[] = [];
  const totalDays = weeks * 7;

  for (let i = 0; i < totalDays; i += 1) {
    const d = startMonday.add(i, 'day');
    const date = d.format('YYYY-MM-DD');
    const taskCount = taskMap.get(date) ?? 0;
    const focusMinutes = focusMap.get(date) ?? 0;
    const reviewCount = reviewMap.get(date) ?? 0;
    const score = taskCount * 2 + Math.floor(focusMinutes / 15) + reviewCount;

    cells.push({
      date,
      weekday: i % 7,
      weekIndex: Math.floor(i / 7),
      taskCount,
      focusMinutes,
      reviewCount,
      score,
      level: scoreToLevel(score),
      isFuture: d.isAfter(today),
    });
  }

  return cells;
}

export function calculateStudyStreak(
  cells: HeatmapCell[],
  today: string = dayjs().format('YYYY-MM-DD'),
): number {
  const byDate = new Map(cells.map((c) => [c.date, c]));
  let cursor = dayjs(today);

  // 若今天尚未开始学习，允许从昨天起算连续天数（不轻易清零）
  const todayCell = byDate.get(cursor.format('YYYY-MM-DD'));
  if (!todayCell || todayCell.score <= 0) {
    cursor = cursor.subtract(1, 'day');
  }

  let streak = 0;
  for (let i = 0; i < cells.length; i += 1) {
    const cell = byDate.get(cursor.format('YYYY-MM-DD'));
    if (!cell || cell.score <= 0) break;
    streak += 1;
    cursor = cursor.subtract(1, 'day');
  }
  return streak;
}

export function calculateFocusStats(
  sessions: FocusSession[],
  referenceDate: string = dayjs().format('YYYY-MM-DD'),
): FocusStats {
  const thisMon = getMonday(referenceDate);
  const nextMon = thisMon.add(7, 'day');
  const lastMon = thisMon.subtract(7, 'day');

  let todayMinutes = 0;
  let thisWeekMinutes = 0;
  let lastWeekMinutes = 0;
  let totalMinutes = 0;

  for (const s of sessions) {
    const mins = Math.max(0, s.actualMinutes);
    totalMinutes += mins;
    if (s.date === referenceDate) todayMinutes += mins;
    const d = dayjs(s.date).startOf('day');
    if (!d.isBefore(thisMon) && d.isBefore(nextMon)) {
      thisWeekMinutes += mins;
    } else if (!d.isBefore(lastMon) && d.isBefore(thisMon)) {
      lastWeekMinutes += mins;
    }
  }

  return {
    todayMinutes,
    thisWeekMinutes,
    lastWeekMinutes,
    diffMinutes: thisWeekMinutes - lastWeekMinutes,
    totalMinutes,
  };
}
