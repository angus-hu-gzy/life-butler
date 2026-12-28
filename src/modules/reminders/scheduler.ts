import { App } from '@capacitor/app';
import { LocalNotifications } from '@capacitor/local-notifications';
import type { Router } from 'vue-router';
import { computeNextTriggerAt, computeSnoozeTarget, isOverdueReminder } from '@/domain/recurrence';
import { reminderRepo, settingsRepo } from '@/repositories/localRepos';
import { platformBridge } from '@/platform';

let listenersBound = false;

export function isInDndWindow(
  dndEnabled: boolean,
  dndStart: string,
  dndEnd: string,
  now: Date = new Date(),
): boolean {
  if (!dndEnabled) return false;
  const parse = (hhmm: string): number => {
    const [h, m] = hhmm.split(':').map(Number);
    return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
  };
  const current = now.getHours() * 60 + now.getMinutes();
  const start = parse(dndStart);
  const end = parse(dndEnd);
  if (start === end) return false;
  if (start < end) {
    return current >= start && current < end;
  }
  // 跨午夜区间，如 23:00 - 07:00
  return current >= start || current < end;
}

export function isBriefingTimeInDnd(
  hhmm: string,
  dndEnabled: boolean,
  dndStart: string,
  dndEnd: string,
): boolean {
  if (!dndEnabled) return false;
  const [h, m] = hhmm.split(':').map(Number);
  const probe = new Date();
  probe.setHours(Number.isFinite(h) ? h : 8, Number.isFinite(m) ? m : 0, 0, 0);
  return isInDndWindow(dndEnabled, dndStart, dndEnd, probe);
}

export async function reconcileBriefingSchedules(): Promise<void> {
  const settings = await settingsRepo.get();
  const { morningEnabled, morningTime, eveningEnabled, eveningTime, dndEnabled, dndStart, dndEnd } =
    settings.briefing;

  const morningBlocked = isBriefingTimeInDnd(morningTime, dndEnabled, dndStart, dndEnd);
  if (morningEnabled && !morningBlocked) {
    await platformBridge.scheduleDailyBriefing(
      'morning',
      morningTime,
      `${settings.butlerName} · 晨间简报`,
      '点开查看今日待办提醒与学习任务汇总',
    );
  } else {
    await platformBridge.cancelDailyBriefing('morning');
  }

  const eveningBlocked = isBriefingTimeInDnd(eveningTime, dndEnabled, dndStart, dndEnd);
  if (eveningEnabled && !eveningBlocked) {
    await platformBridge.scheduleDailyBriefing(
      'evening',
      eveningTime,
      `${settings.butlerName} · 晚间轻复盘`,
      '今天辛苦了，花 1 分钟看看完成情况或打个卡吧',
    );
  } else {
    await platformBridge.cancelDailyBriefing('evening');
  }
}

export async function reconcileSchedules(): Promise<void> {
  const now = new Date();
  const reminders = await reminderRepo.list();

  for (const r of reminders) {
    if (r.status === 'done') {
      await platformBridge.cancelReminderNotification(r.notificationId);
      continue;
    }

    if (isOverdueReminder(r, now)) {
      if (r.status === 'pending') {
        await reminderRepo.update(r.id, { status: 'missed' });
      }
      continue;
    }

    await platformBridge.scheduleReminderNotification(r);
  }

  await reconcileBriefingSchedules();
}

export async function bindNativeSchedulerListeners(
  router: Router,
  onReminderMutated?: () => Promise<void>,
): Promise<void> {
  if (!platformBridge.isNative || listenersBound) return;
  listenersBound = true;

  try {
    await App.addListener('appStateChange', ({ isActive }) => {
      if (isActive) {
        void reconcileSchedules().then(() => onReminderMutated?.());
      }
    });

    await LocalNotifications.addListener('localNotificationActionPerformed', async (event) => {
      const extra = (event.notification.extra ?? {}) as Record<string, string | undefined>;
      if (extra.kind === 'briefing') {
        const type = extra.briefingType === 'evening' ? 'evening' : 'morning';
        await router.push({ path: '/butler', query: { briefing: type } });
        return;
      }

      const reminderId = extra.reminderId;
      if (!reminderId) return;
      const reminder = await reminderRepo.getById(reminderId);
      if (!reminder) return;

      const settings = await settingsRepo.get();
      if (event.actionId === 'done') {
        const nextTrigger = computeNextTriggerAt(reminder.triggerAt, reminder.recurrence);
        if (nextTrigger) {
          const updated = await reminderRepo.update(reminder.id, {
            triggerAt: nextTrigger,
            status: 'pending',
            snoozedUntil: null,
          });
          if (updated) await platformBridge.scheduleReminderNotification(updated);
        } else {
          await reminderRepo.update(reminder.id, { status: 'done', snoozedUntil: null });
          await platformBridge.cancelReminderNotification(reminder.notificationId);
        }
      } else if (event.actionId === 'snooze_10' || event.actionId === 'snooze_30') {
        const preset = event.actionId === 'snooze_10' ? '10m' : '30m';
        const snoozedUntil = computeSnoozeTarget(preset, settings.briefing.morningTime);
        const updated = await reminderRepo.update(reminder.id, { status: 'snoozed', snoozedUntil });
        if (updated) await platformBridge.scheduleReminderNotification(updated);
      } else {
        await router.push('/reminders');
      }

      await onReminderMutated?.();
    });
  } catch {
    // 监听绑定失败不阻塞主流程
  }
}
