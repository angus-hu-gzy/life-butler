import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import dayjs from 'dayjs';
import {
  computeNextTriggerAt,
  computeSnoozeTarget,
  generateNotificationId,
  getEffectiveTriggerTime,
  isOverdueReminder,
  type SnoozePreset,
} from '@/domain/recurrence';
import type { RecurrenceRule, Reminder, ReminderLevel } from '@/domain/types';
import { reminderRepo, settingsRepo } from '@/repositories/localRepos';
import { platformBridge } from '@/platform';

export interface CreateReminderPayload {
  title: string;
  note?: string;
  triggerAt: string;
  level: ReminderLevel;
  recurrence: RecurrenceRule;
  sourceType?: Reminder['sourceType'];
  sourceId?: string | null;
}

export const useReminderStore = defineStore('reminders', () => {
  const items = ref<Reminder[]>([]);
  const loading = ref(false);

  const overdueReminders = computed(() =>
    items.value
      .filter((r) => isOverdueReminder(r))
      .sort((a, b) => getEffectiveTriggerTime(a).localeCompare(getEffectiveTriggerTime(b))),
  );

  const todayReminders = computed(() => {
    const todayStr = dayjs().format('YYYY-MM-DD');
    return items.value
      .filter((r) => {
        if (r.status === 'done') return false;
        if (isOverdueReminder(r)) return false;
        return dayjs(getEffectiveTriggerTime(r)).format('YYYY-MM-DD') === todayStr;
      })
      .sort((a, b) => getEffectiveTriggerTime(a).localeCompare(getEffectiveTriggerTime(b)));
  });

  const upcomingReminders = computed(() => {
    const todayStr = dayjs().format('YYYY-MM-DD');
    return items.value
      .filter((r) => {
        if (r.status === 'done') return false;
        if (isOverdueReminder(r)) return false;
        return dayjs(getEffectiveTriggerTime(r)).format('YYYY-MM-DD') > todayStr;
      })
      .sort((a, b) => getEffectiveTriggerTime(a).localeCompare(getEffectiveTriggerTime(b)));
  });

  const completedReminders = computed(() =>
    items.value
      .filter((r) => r.status === 'done')
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)),
  );

  async function load(): Promise<void> {
    loading.value = true;
    try {
      items.value = await reminderRepo.list();
    } finally {
      loading.value = false;
    }
  }

  async function create(payload: CreateReminderPayload): Promise<Reminder> {
    const id =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `rem-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;

    const record = await reminderRepo.create({
      id,
      title: payload.title.trim(),
      note: payload.note?.trim() || undefined,
      triggerAt: payload.triggerAt,
      level: payload.level,
      recurrence: payload.recurrence,
      status: 'pending',
      snoozedUntil: null,
      notificationId: generateNotificationId(id),
      sourceType: payload.sourceType ?? 'manual',
      sourceId: payload.sourceId ?? null,
    });

    await platformBridge.scheduleReminderNotification(record);
    await load();
    return record;
  }

  async function update(
    id: string,
    patch: Partial<Omit<Reminder, 'id' | 'userId' | 'createdAt'>>,
  ): Promise<Reminder | undefined> {
    const updated = await reminderRepo.update(id, patch);
    if (!updated) return undefined;
    if (updated.status === 'done' || updated.deletedAt) {
      await platformBridge.cancelReminderNotification(updated.notificationId);
    } else {
      await platformBridge.scheduleReminderNotification(updated);
    }
    await load();
    return updated;
  }

  async function complete(id: string): Promise<void> {
    const existing = await reminderRepo.getById(id);
    if (!existing) return;

    const nextIso = computeNextTriggerAt(existing.triggerAt, existing.recurrence);
    if (nextIso) {
      const updated = await reminderRepo.update(id, {
        triggerAt: nextIso,
        status: 'pending',
        snoozedUntil: null,
      });
      if (updated) await platformBridge.scheduleReminderNotification(updated);
    } else {
      await reminderRepo.update(id, { status: 'done', snoozedUntil: null });
      await platformBridge.cancelReminderNotification(existing.notificationId);
    }
    await load();
  }

  async function reopen(id: string): Promise<void> {
    const updated = await reminderRepo.update(id, { status: 'pending', snoozedUntil: null });
    if (updated) await platformBridge.scheduleReminderNotification(updated);
    await load();
  }

  async function snooze(id: string, preset: SnoozePreset): Promise<void> {
    const settings = await settingsRepo.get();
    const snoozedUntil = computeSnoozeTarget(preset, settings.briefing.morningTime);
    const updated = await reminderRepo.update(id, { status: 'snoozed', snoozedUntil });
    if (updated) await platformBridge.scheduleReminderNotification(updated);
    await load();
  }

  async function remove(id: string): Promise<void> {
    const existing = await reminderRepo.getById(id);
    if (existing) {
      await platformBridge.cancelReminderNotification(existing.notificationId);
    }
    await reminderRepo.softDelete(id);
    await load();
  }

  async function restore(id: string): Promise<void> {
    const restored = await reminderRepo.restore(id);
    if (restored && restored.status !== 'done') {
      await platformBridge.scheduleReminderNotification(restored);
    }
    await load();
  }

  return {
    items,
    loading,
    overdueReminders,
    todayReminders,
    upcomingReminders,
    completedReminders,
    load,
    create,
    update,
    complete,
    reopen,
    snooze,
    remove,
    restore,
  };
});
