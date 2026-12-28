import { Camera, CameraResultType, CameraSource } from '@capacitor/camera';
import { LocalNotifications } from '@capacitor/local-notifications';
import { SpeechRecognition } from '@capacitor-community/speech-recognition';
import type { Reminder } from '@/domain/types';
import type { IPlatformBridge, ISpeechProvider, PickedImageResult } from '@/platform/bridge';

export const CHANNEL_NORMAL = 'life_butler_normal';
export const CHANNEL_STRONG = 'life_butler_alarm_strong';
export const CHANNEL_BRIEFING = 'life_butler_briefing';
export const BRIEFING_MORNING_ID = 900001;
export const BRIEFING_EVENING_ID = 900002;

class AndroidSpeechProvider implements ISpeechProvider {
  private partialListener: { remove: () => Promise<void> } | null = null;
  private lastText = '';

  async isAvailable(): Promise<boolean> {
    try {
      const res = await SpeechRecognition.available();
      return Boolean(res.available);
    } catch {
      return false;
    }
  }

  async start(onPartial: (text: string) => void): Promise<void> {
    this.lastText = '';
    const perm = await SpeechRecognition.requestPermissions();
    if (perm.speechRecognition !== 'granted') {
      throw new Error('未获得麦克风/语音识别权限，请在系统设置中开启。');
    }

    this.partialListener = await SpeechRecognition.addListener('partialResults', (data) => {
      const text = data.matches?.[0] ?? '';
      if (text) {
        this.lastText = text;
        onPartial(text);
      }
    });

    await SpeechRecognition.start({
      language: 'zh-CN',
      maxResults: 1,
      partialResults: true,
      popup: false,
    });
  }

  async stop(): Promise<string> {
    try {
      await SpeechRecognition.stop();
    } catch {
      // ignore
    }
    if (this.partialListener) {
      await this.partialListener.remove();
      this.partialListener = null;
    }
    return this.lastText.trim();
  }

  async cancel(): Promise<void> {
    await this.stop();
    this.lastText = '';
  }
}

export class AndroidBridge implements IPlatformBridge {
  readonly isNative = true;
  readonly speech: ISpeechProvider = new AndroidSpeechProvider();
  private initialized = false;

  async init(): Promise<void> {
    if (this.initialized) return;
    this.initialized = true;

    try {
      await LocalNotifications.createChannel({
        id: CHANNEL_NORMAL,
        name: '普通提醒',
        description: '常规日程与轻量事项提醒',
        importance: 4,
        visibility: 1,
        vibration: true,
      });

      await LocalNotifications.createChannel({
        id: CHANNEL_STRONG,
        name: '强提醒闹钟',
        description: '重要事项与考试/服药等精确闹钟提醒',
        importance: 5,
        visibility: 1,
        vibration: true,
      });

      await LocalNotifications.createChannel({
        id: CHANNEL_BRIEFING,
        name: '晨晚轻简报',
        description: '每日晨间简报与晚间轻复盘提醒（受免打扰时段限制）',
        importance: 3,
        visibility: 0,
        vibration: false,
      });

      await LocalNotifications.registerActionTypes({
        types: [
          {
            id: 'REMINDER_ACTIONS',
            actions: [
              { id: 'done', title: '完成' },
              { id: 'snooze_10', title: '稍后 10 分钟' },
              { id: 'snooze_30', title: '稍后 30 分钟' },
            ],
          },
        ],
      });
    } catch {
      // 通知通道初始化失败时不阻塞离线工具使用
    }
  }

  async ensureNotificationPermission(): Promise<'granted' | 'denied' | 'prompt'> {
    const status = await LocalNotifications.checkPermissions();
    if (status.display === 'granted') return 'granted';
    const requested = await LocalNotifications.requestPermissions();
    return requested.display === 'granted' ? 'granted' : 'denied';
  }

  async ensureExactAlarmPermission(): Promise<'granted' | 'denied' | 'prompt'> {
    try {
      const status = await LocalNotifications.checkExactNotificationSetting();
      return status.exact_alarm === 'granted' ? 'granted' : 'denied';
    } catch {
      return 'prompt';
    }
  }

  async openExactAlarmSettings(): Promise<void> {
    try {
      await LocalNotifications.changeExactNotificationSetting();
    } catch {
      // 某些 Android 版本无此接口时由 UI 提示手动前往设置
    }
  }

  async openBatteryOptimizationSettings(): Promise<void> {
    // M2 可按需挂载轻量原生 Intent 跳系统省电白名单设置页
  }

  async scheduleReminderNotification(reminder: Reminder): Promise<void> {
    await this.init();
    const at = new Date(reminder.snoozedUntil ?? reminder.triggerAt);
    if (Number.isNaN(at.getTime()) || at.getTime() <= Date.now()) return;

    await LocalNotifications.schedule({
      notifications: [
        {
          id: reminder.notificationId,
          title: reminder.title,
          body: reminder.note || (reminder.level === 'strong' ? '强提醒精确闹钟' : '日程提醒'),
          channelId: reminder.level === 'strong' ? CHANNEL_STRONG : CHANNEL_NORMAL,
          actionTypeId: 'REMINDER_ACTIONS',
          schedule: {
            at,
            allowWhileIdle: reminder.level === 'strong',
          },
          extra: { reminderId: reminder.id, sourceType: reminder.sourceType, sourceId: reminder.sourceId },
        },
      ],
    });
  }

  async cancelReminderNotification(notificationId: number): Promise<void> {
    try {
      await LocalNotifications.cancel({ notifications: [{ id: notificationId }] });
    } catch {
      // ignore
    }
  }

  async scheduleDailyBriefing(
    kind: 'morning' | 'evening',
    hhmm: string,
    title: string,
    body: string,
  ): Promise<void> {
    await this.init();
    const [hourStr, minuteStr] = hhmm.split(':');
    const hour = Number(hourStr);
    const minute = Number(minuteStr);
    if (Number.isNaN(hour) || Number.isNaN(minute)) return;

    const id = kind === 'morning' ? BRIEFING_MORNING_ID : BRIEFING_EVENING_ID;
    await LocalNotifications.cancel({ notifications: [{ id }] });
    await LocalNotifications.schedule({
      notifications: [
        {
          id,
          title,
          body,
          channelId: CHANNEL_BRIEFING,
          schedule: {
            on: { hour, minute },
            repeats: true,
          },
          extra: { kind: 'briefing', briefingType: kind },
        },
      ],
    });
  }

  async cancelDailyBriefing(kind: 'morning' | 'evening'): Promise<void> {
    const id = kind === 'morning' ? BRIEFING_MORNING_ID : BRIEFING_EVENING_ID;
    try {
      await LocalNotifications.cancel({ notifications: [{ id }] });
    } catch {
      // ignore
    }
  }

  async pickImage(source: 'camera' | 'gallery'): Promise<PickedImageResult | null> {
    try {
      const photo = await Camera.getPhoto({
        quality: 85,
        allowEditing: false,
        resultType: CameraResultType.DataUrl,
        source: source === 'camera' ? CameraSource.Camera : CameraSource.Photos,
      });
      if (!photo.dataUrl) return null;
      return { dataUrl: photo.dataUrl, width: 0, height: 0 };
    } catch {
      return null;
    }
  }
}
