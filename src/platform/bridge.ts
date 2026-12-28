import type { Reminder } from '@/domain/types';

export interface ISpeechProvider {
  isAvailable(): Promise<boolean>;
  start(onPartial: (text: string) => void): Promise<void>;
  stop(): Promise<string>;
  cancel(): Promise<void>;
}

export interface PickedImageResult {
  dataUrl: string;
  width: number;
  height: number;
}

export interface IPlatformBridge {
  readonly isNative: boolean;
  init(): Promise<void>;
  ensureNotificationPermission(): Promise<'granted' | 'denied' | 'prompt'>;
  ensureExactAlarmPermission(): Promise<'granted' | 'denied' | 'prompt'>;
  openExactAlarmSettings(): Promise<void>;
  openBatteryOptimizationSettings(): Promise<void>;
  scheduleReminderNotification(reminder: Reminder): Promise<void>;
  cancelReminderNotification(notificationId: number): Promise<void>;
  scheduleDailyBriefing(kind: 'morning' | 'evening', hhmm: string, title: string, body: string): Promise<void>;
  cancelDailyBriefing(kind: 'morning' | 'evening'): Promise<void>;
  pickImage(source: 'camera' | 'gallery'): Promise<PickedImageResult | null>;
  speech: ISpeechProvider;
}
