import dayjs from 'dayjs';
import type { ReviewItem, ReviewStage } from '@/domain/types';

export const EBBINGHAUS_INTERVALS = [1, 3, 7, 14] as const;

export const EBBINGHAUS_STAGE_LABELS = [
  '第 1 轮 · 1天',
  '第 2 轮 · 3天',
  '第 3 轮 · 7天',
  '第 4 轮 · 14天',
] as const;

export function computeInitialReviewDate(baseDate: string = dayjs().format('YYYY-MM-DD')): string {
  return dayjs(baseDate).add(EBBINGHAUS_INTERVALS[0], 'day').format('YYYY-MM-DD');
}

export function advanceReview(
  item: Pick<ReviewItem, 'stage' | 'completedCount' | 'status'>,
  remembered: boolean,
  today: string = dayjs().format('YYYY-MM-DD'),
): Pick<ReviewItem, 'stage' | 'nextReviewDate' | 'completedCount' | 'status' | 'lastReviewedAt'> {
  const nowIso = new Date().toISOString();

  if (remembered) {
    const nextCompleted = item.completedCount + 1;
    if (item.stage >= 3) {
      return {
        stage: 3,
        nextReviewDate: today,
        completedCount: nextCompleted,
        status: 'mastered',
        lastReviewedAt: nowIso,
      };
    }
    const nextStage = (item.stage + 1) as ReviewStage;
    const days = EBBINGHAUS_INTERVALS[nextStage];
    return {
      stage: nextStage,
      nextReviewDate: dayjs(today).add(days, 'day').format('YYYY-MM-DD'),
      completedCount: nextCompleted,
      status: 'active',
      lastReviewedAt: nowIso,
    };
  }

  // 有点模糊：退回上一轮（最低第 0 轮），明天重测
  const prevStage = Math.max(0, item.stage - 1) as ReviewStage;
  return {
    stage: prevStage,
    nextReviewDate: dayjs(today).add(1, 'day').format('YYYY-MM-DD'),
    completedCount: item.completedCount,
    status: 'active',
    lastReviewedAt: nowIso,
  };
}
