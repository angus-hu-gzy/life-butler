import { describe, expect, it } from 'vitest';
import {
  computeNextTriggerAt,
  computeSnoozeTarget,
  generateNotificationId,
  isOverdueReminder,
} from '@/domain/recurrence';
import type { Reminder } from '@/domain/types';

describe('recurrence pure functions', () => {
  it('returns null for one-off reminder', () => {
    expect(computeNextTriggerAt('2026-12-28T09:00:00', { type: 'none' })).toBeNull();
  });

  it('advances daily reminder past now', () => {
    const now = new Date('2026-12-30T10:00:00');
    const next = computeNextTriggerAt('2026-12-28T09:00:00', { type: 'daily' }, now);
    expect(next).not.toBeNull();
    expect(new Date(next!).getTime()).toBeGreaterThan(now.getTime());
    expect(new Date(next!).getHours()).toBe(9);
  });

  it('skips weekend for weekdays recurrence', () => {
    // 2026-12-25 is Friday
    const fri = new Date('2026-12-25T08:00:00');
    const next = computeNextTriggerAt('2026-12-25T08:00:00', { type: 'weekdays' }, fri);
    const d = new Date(next!);
    expect(d.getDay()).toBe(1); // Monday
    expect(d.getDate()).toBe(28);
  });

  it('handles multi-weekday weekly recurrence', () => {
    // 2026-12-28 is Monday
    const mon = new Date('2026-12-28T09:00:00');
    const next = computeNextTriggerAt(
      '2026-12-28T09:00:00',
      { type: 'weekly', weekdays: [3, 5] }, // Wed, Fri
      mon,
    );
    const d = new Date(next!);
    expect(d.getDay()).toBe(3); // Wednesday Dec 30
    expect(d.getDate()).toBe(30);
  });

  it('clamps monthly 31st into February and handles leap/non-leap year', () => {
    const jan31 = new Date('2027-01-31T08:00:00'); // 2027 non-leap Feb has 28 days
    const feb = computeNextTriggerAt(
      '2027-01-31T08:00:00',
      { type: 'monthly', monthDay: 31 },
      jan31,
    );
    const d = new Date(feb!);
    expect(d.getFullYear()).toBe(2027);
    expect(d.getMonth()).toBe(1); // Feb
    expect(d.getDate()).toBe(28);

    const dec31 = new Date('2026-12-31T08:00:00');
    const janNext = computeNextTriggerAt(
      '2026-12-31T08:00:00',
      { type: 'monthly', monthDay: 31 },
      dec31,
    );
    const d2 = new Date(janNext!);
    expect(d2.getFullYear()).toBe(2027);
    expect(d2.getMonth()).toBe(0);
    expect(d2.getDate()).toBe(31);
  });

  it('computes snooze targets and overdue detection', () => {
    const now = new Date('2026-12-28T15:00:00');
    const t10 = new Date(computeSnoozeTarget('10m', '08:30', now));
    expect(t10.getMinutes()).toBe(10);

    const tomorrow = new Date(computeSnoozeTarget('tomorrow_morning', '08:30', now));
    expect(tomorrow.getDate()).toBe(29);
    expect(tomorrow.getHours()).toBe(8);
    expect(tomorrow.getMinutes()).toBe(30);

    const baseReminder: Reminder = {
      id: 'r1',
      userId: 'local-user',
      createdAt: '',
      updatedAt: '',
      title: 'Test',
      triggerAt: '2026-12-28T14:00:00',
      level: 'normal',
      recurrence: { type: 'none' },
      status: 'pending',
      notificationId: generateNotificationId('r1'),
      sourceType: 'manual',
    };
    expect(isOverdueReminder(baseReminder, now)).toBe(true);
    expect(isOverdueReminder({ ...baseReminder, status: 'done' }, now)).toBe(false);
    expect(baseReminder.notificationId).toBeGreaterThanOrEqual(1000);
    expect(baseReminder.notificationId).toBeLessThan(900000);
  });
});
