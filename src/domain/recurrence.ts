import dayjs from 'dayjs';
import type { RecurrenceRule, Reminder } from '@/domain/types';

export type SnoozePreset = '10m' | '30m' | '1h' | 'tomorrow_morning';

function clampMonthDay(year: number, monthIndex0: number, targetDay: number): number {
  const maxDay = dayjs(new Date(year, monthIndex0, 1)).daysInMonth();
  return Math.min(Math.max(1, targetDay), maxDay);
}

/**
 * 将 UUID 映射为稳定的 31 位正整数，用于 Capacitor LocalNotifications ID
 */
export function generateNotificationId(seed: string): number {
  let hash = 2166136261;
  for (let i = 0; i < seed.length; i += 1) {
    hash ^= seed.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const positive = Math.abs(hash) % 890000;
  return positive + 1000; // 避开 1..999 和 900001/900002（晨晚简报保留 ID）
}

/**
 * 计算重复提醒的下一次触发时间（返回 ISO 字符串；单次提醒返回 null）
 */
export function computeNextTriggerAt(
  currentIso: string,
  rule: RecurrenceRule,
  now: Date = new Date(),
): string | null {
  if (!rule || rule.type === 'none') return null;

  let base = dayjs(currentIso);
  if (!base.isValid()) base = dayjs(now);
  const hour = base.hour();
  const minute = base.minute();
  const second = base.second();

  const applyTime = (d: dayjs.Dayjs): dayjs.Dayjs =>
    d.hour(hour).minute(minute).second(second).millisecond(0);

  if (rule.type === 'daily') {
    let next = base.add(1, 'day');
    while (!next.isAfter(now)) {
      next = next.add(1, 'day');
    }
    return applyTime(next).toISOString();
  }

  if (rule.type === 'weekdays') {
    let next = base.add(1, 'day');
    const guardMax = 365;
    for (let i = 0; i < guardMax; i += 1) {
      const dow = next.day(); // 0=周日, 6=周六
      if (dow >= 1 && dow <= 5 && next.isAfter(now)) {
        return applyTime(next).toISOString();
      }
      next = next.add(1, 'day');
    }
    return null;
  }

  if (rule.type === 'weekly') {
    // 1=周一 ... 7=周日
    const days =
      rule.weekdays && rule.weekdays.length > 0
        ? [...new Set(rule.weekdays.filter((d) => d >= 1 && d <= 7))]
        : [base.day() === 0 ? 7 : base.day()];

    let next = base.add(1, 'day');
    for (let i = 0; i < 400; i += 1) {
      const isoDow = next.day() === 0 ? 7 : next.day();
      if (days.includes(isoDow) && next.isAfter(now)) {
        return applyTime(next).toISOString();
      }
      next = next.add(1, 'day');
    }
    return null;
  }

  if (rule.type === 'monthly') {
    const desiredDay = rule.monthDay ?? base.date();
    let year = base.year();
    let month = base.month();

    for (let i = 0; i < 24; i += 1) {
      month += 1;
      if (month > 11) {
        month = 0;
        year += 1;
      }
      const clampedDay = clampMonthDay(year, month, desiredDay);
      const candidate = applyTime(dayjs(new Date(year, month, clampedDay)));
      if (candidate.isAfter(now)) {
        return candidate.toISOString();
      }
    }
    return null;
  }

  return null;
}

export function computeSnoozeTarget(
  preset: SnoozePreset,
  morningHHMM = '08:00',
  now: Date = new Date(),
): string {
  const base = dayjs(now);
  if (preset === '10m') return base.add(10, 'minute').second(0).millisecond(0).toISOString();
  if (preset === '30m') return base.add(30, 'minute').second(0).millisecond(0).toISOString();
  if (preset === '1h') return base.add(1, 'hour').second(0).millisecond(0).toISOString();

  const [hStr, mStr] = morningHHMM.split(':');
  const h = Number.isFinite(Number(hStr)) ? Number(hStr) : 8;
  const m = Number.isFinite(Number(mStr)) ? Number(mStr) : 0;
  return base.add(1, 'day').hour(h).minute(m).second(0).millisecond(0).toISOString();
}

export function getEffectiveTriggerTime(reminder: Reminder): string {
  return reminder.status === 'snoozed' && reminder.snoozedUntil
    ? reminder.snoozedUntil
    : reminder.triggerAt;
}

export function isOverdueReminder(reminder: Reminder, now: Date = new Date()): boolean {
  if (reminder.status === 'done') return false;
  const target = new Date(getEffectiveTriggerTime(reminder)).getTime();
  return !Number.isNaN(target) && target < now.getTime();
}

export function formatOverdueDuration(reminder: Reminder, now: Date = new Date()): string {
  const targetMs = new Date(getEffectiveTriggerTime(reminder)).getTime();
  const diffMin = Math.max(1, Math.floor((now.getTime() - targetMs) / 60000));
  if (diffMin < 60) return `逾期 ${diffMin} 分钟`;
  const diffHour = Math.floor(diffMin / 60);
  if (diffHour < 24) return `逾期 ${diffHour} 小时`;
  return `逾期 ${Math.floor(diffHour / 24)} 天`;
}

export function formatRecurrenceLabel(rule: RecurrenceRule): string {
  if (!rule || rule.type === 'none') return '单次';
  if (rule.type === 'daily') return '每天';
  if (rule.type === 'weekdays') return '工作日';
  if (rule.type === 'weekly') {
    const map = ['', '一', '二', '三', '四', '五', '六', '日'];
    const labels = (rule.weekdays ?? []).sort().map((d) => map[d] ?? '').filter(Boolean);
    return labels.length > 0 ? `每周${labels.join('、')}` : '每周';
  }
  if (rule.type === 'monthly') return `每月 ${rule.monthDay ?? 1} 日`;
  return '单次';
}
