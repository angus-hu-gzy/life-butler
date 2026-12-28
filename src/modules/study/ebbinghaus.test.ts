import { describe, expect, it } from 'vitest';
import {
  advanceReview,
  computeInitialReviewDate,
  EBBINGHAUS_INTERVALS,
} from '@/modules/study/ebbinghaus';

describe('Ebbinghaus spaced repetition logic', () => {
  it('sets initial review date to +1 day', () => {
    expect(EBBINGHAUS_INTERVALS).toEqual([1, 3, 7, 14]);
    expect(computeInitialReviewDate('2026-12-28')).toBe('2026-12-29');
  });

  it('advances smoothly across 1/3/7/14 day stages to mastery', () => {
    const s1 = advanceReview({ stage: 0, completedCount: 0, status: 'active' }, true, '2026-12-29');
    expect(s1.stage).toBe(1);
    expect(s1.nextReviewDate).toBe('2027-01-01');
    expect(s1.completedCount).toBe(1);
    expect(s1.status).toBe('active');

    const s2 = advanceReview(s1, true, '2027-01-01');
    expect(s2.stage).toBe(2);
    expect(s2.nextReviewDate).toBe('2027-01-08');

    const s3 = advanceReview(s2, true, '2027-01-08');
    expect(s3.stage).toBe(3);
    expect(s3.nextReviewDate).toBe('2027-01-22');

    const mastered = advanceReview(s3, true, '2027-01-22');
    expect(mastered.status).toBe('mastered');
    expect(mastered.completedCount).toBe(4);
  });

  it('steps back and reschedules tomorrow when marked fuzzy', () => {
    const reset = advanceReview({ stage: 2, completedCount: 2, status: 'active' }, false, '2026-12-28');
    expect(reset.stage).toBe(1);
    expect(reset.nextReviewDate).toBe('2026-12-29');
    expect(reset.completedCount).toBe(2);
    expect(reset.status).toBe('active');

    const floorReset = advanceReview({ stage: 0, completedCount: 0, status: 'active' }, false, '2026-12-28');
    expect(floorReset.stage).toBe(0);
    expect(floorReset.nextReviewDate).toBe('2026-12-29');
  });
});
