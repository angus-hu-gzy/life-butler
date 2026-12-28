import type { Reminder } from '@/domain/types';
import type { IPlatformBridge, ISpeechProvider, PickedImageResult } from '@/platform/bridge';

interface BrowserSpeechRecognitionAlternative {
  transcript: string;
}

interface BrowserSpeechRecognitionResult {
  0: BrowserSpeechRecognitionAlternative;
  isFinal: boolean;
}

interface BrowserSpeechRecognitionEvent {
  results: ArrayLike<BrowserSpeechRecognitionResult>;
}

interface BrowserSpeechRecognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: BrowserSpeechRecognitionEvent) => void) | null;
  onerror: ((ev: { error?: string }) => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}

type SpeechRecognitionCtor = new () => BrowserSpeechRecognition;

function getSpeechCtor(): SpeechRecognitionCtor | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

class WebSpeechProvider implements ISpeechProvider {
  private recognition: BrowserSpeechRecognition | null = null;
  private transcript = '';

  async isAvailable(): Promise<boolean> {
    return getSpeechCtor() !== null;
  }

  async start(onPartial: (text: string) => void): Promise<void> {
    const Ctor = getSpeechCtor();
    if (!Ctor) {
      throw new Error('当前浏览器环境不支持语音识别，请直接输入文字。');
    }
    this.transcript = '';
    const rec = new Ctor();
    rec.lang = 'zh-CN';
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (ev) => {
      const chunks: string[] = [];
      for (let i = 0; i < ev.results.length; i += 1) {
        chunks.push(ev.results[i][0].transcript);
      }
      this.transcript = chunks.join('');
      onPartial(this.transcript);
    };
    this.recognition = rec;
    rec.start();
  }

  async stop(): Promise<string> {
    if (this.recognition) {
      try {
        this.recognition.stop();
      } catch {
        // ignore
      }
      this.recognition = null;
    }
    return this.transcript.trim();
  }

  async cancel(): Promise<void> {
    if (this.recognition) {
      try {
        this.recognition.abort();
      } catch {
        // ignore
      }
      this.recognition = null;
    }
    this.transcript = '';
  }
}

export class WebBridge implements IPlatformBridge {
  readonly isNative = false;
  readonly speech: ISpeechProvider = new WebSpeechProvider();
  private timers = new Map<number, ReturnType<typeof setTimeout>>();

  async init(): Promise<void> {
    // Web 端无需初始化原生通知通道
  }

  async ensureNotificationPermission(): Promise<'granted' | 'denied' | 'prompt'> {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      return 'denied';
    }
    if (Notification.permission === 'granted') return 'granted';
    if (Notification.permission === 'denied') return 'denied';
    const res = await Notification.requestPermission();
    return res === 'granted' ? 'granted' : res === 'denied' ? 'denied' : 'prompt';
  }

  async ensureExactAlarmPermission(): Promise<'granted' | 'denied' | 'prompt'> {
    // PC 浏览器无精确闹钟权限概念，降级跟随 Notification 权限
    return this.ensureNotificationPermission();
  }

  async openExactAlarmSettings(): Promise<void> {
    // Web 端无系统设置页
  }

  async openBatteryOptimizationSettings(): Promise<void> {
    // Web 端无电池优化页
  }

  async scheduleReminderNotification(reminder: Reminder): Promise<void> {
    await this.cancelReminderNotification(reminder.notificationId);
    if (typeof window === 'undefined' || !('Notification' in window)) return;
    if (Notification.permission !== 'granted') return;

    const targetMs = new Date(reminder.triggerAt).getTime();
    const delayMs = targetMs - Date.now();
    if (delayMs <= 0 || delayMs > 2_147_000_000) return;

    const timer = setTimeout(() => {
      new Notification(reminder.title, {
        body: reminder.note || (reminder.level === 'strong' ? '强提醒事项' : '日程提醒'),
      });
      this.timers.delete(reminder.notificationId);
    }, delayMs);

    this.timers.set(reminder.notificationId, timer);
  }

  async cancelReminderNotification(notificationId: number): Promise<void> {
    const existing = this.timers.get(notificationId);
    if (existing) {
      clearTimeout(existing);
      this.timers.delete(notificationId);
    }
  }

  async scheduleDailyBriefing(
    _kind: 'morning' | 'evening',
    _hhmm: string,
    _title: string,
    _body: string,
  ): Promise<void> {
    // PC 调试端不后台常驻定时简报，后续 M6 提供预览入口
  }

  async cancelDailyBriefing(_kind: 'morning' | 'evening'): Promise<void> {
    // noop on Web
  }

  async pickImage(_source: 'camera' | 'gallery'): Promise<PickedImageResult | null> {
    if (typeof document === 'undefined') return null;

    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = 'image/*';
      input.onchange = () => {
        const file = input.files?.[0];
        if (!file) {
          resolve(null);
          return;
        }
        const reader = new FileReader();
        reader.onload = () => {
          const dataUrl = typeof reader.result === 'string' ? reader.result : '';
          if (!dataUrl) {
            resolve(null);
            return;
          }
          const img = new Image();
          img.onload = () => resolve({ dataUrl, width: img.width, height: img.height });
          img.onerror = () => resolve({ dataUrl, width: 0, height: 0 });
          img.src = dataUrl;
        };
        reader.onerror = () => resolve(null);
        reader.readAsDataURL(file);
      };
      input.click();
    });
  }
}
