export const LOCAL_USER_ID = 'local-user';
export const CURRENT_SCHEMA_VERSION = 2;
export const APP_VERSION = '0.2.0';

export interface BaseEntity {
  id: string; // UUID v4
  userId: string; // P0 固定 'local-user'，为 V2 多用户预留
  createdAt: string; // ISO 8601
  updatedAt: string;
  deletedAt?: string | null; // 软删除时间戳
}

export type ReminderLevel = 'normal' | 'strong';
export type ReminderStatus = 'pending' | 'snoozed' | 'done' | 'missed';
export type RecurrenceType = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly';

export interface RecurrenceRule {
  type: RecurrenceType;
  weekdays?: number[]; // 1=周一 ... 7=周日（type === 'weekly' 时使用）
  monthDay?: number; // 1...31（type === 'monthly' 时使用，月末自动夹紧）
}

export interface Reminder extends BaseEntity {
  title: string;
  note?: string;
  triggerAt: string; // ISO 8601 本地目标时间
  level: ReminderLevel;
  recurrence: RecurrenceRule;
  status: ReminderStatus;
  snoozedUntil?: string | null;
  notificationId: number; // 稳定的 32-bit 正整数，映射 Capacitor LocalNotification ID
  sourceType: 'manual' | 'agent' | 'study_task' | 'memo';
  sourceId?: string | null;
}

export interface StudyGoal extends BaseEntity {
  title: string;
  description?: string;
  startDate: string; // YYYY-MM-DD
  targetDate?: string | null; // YYYY-MM-DD
  dailyMinutes: number; // 每日预计可用分钟数
  status: 'active' | 'completed' | 'archived';
}

export interface StudyMilestone extends BaseEntity {
  goalId: string;
  title: string;
  order: number;
  targetDate?: string | null;
}

export interface StudyTask extends BaseEntity {
  goalId: string;
  milestoneId?: string | null;
  title: string;
  note?: string;
  scheduledDate: string; // YYYY-MM-DD
  estimatedMinutes: number;
  status: 'todo' | 'done' | 'postponed';
  reminderId?: string | null; // 关联提醒 ID（顺延时联动更新）
  completedAt?: string | null;
}

export interface FocusSession extends BaseEntity {
  date: string; // YYYY-MM-DD
  goalId?: string | null;
  taskId?: string | null;
  taskTitle: string;
  plannedMinutes: number;
  actualMinutes: number;
  completed: boolean;
  startedAt: string; // ISO 8601
  endedAt: string; // ISO 8601
}

export type ReviewStage = 0 | 1 | 2 | 3; // 分别对应 1 / 3 / 7 / 14 天间隔

export interface ReviewItem extends BaseEntity {
  sourceTaskId?: string | null;
  goalId?: string | null;
  title: string;
  note?: string;
  stage: ReviewStage;
  nextReviewDate: string; // YYYY-MM-DD
  completedCount: number;
  status: 'active' | 'mastered';
  lastReviewedAt?: string | null;
  reminderId?: string | null;
}

export interface MemoChecklistItem {
  id: string;
  text: string;
  checked: boolean;
}

export interface MemoAttachment {
  id: string;
  mimeType: string; // 如 'image/jpeg'
  storageKey: string; // Android: 相对路径 'attachments/<id>.jpg'；Web: IndexedDB key
  width: number;
  height: number;
  sizeBytes: number;
  ocrText?: string; // AI 识图提取文本（纳入本地搜索）
  extractedSummary?: string;
  createdAt: string;
}

export interface Memo extends BaseEntity {
  title: string;
  content: string;
  mode: 'text' | 'checklist' | 'mixed';
  checklist: MemoChecklistItem[];
  tags: string[];
  pinned: boolean;
  archived: boolean;
  attachments: MemoAttachment[];
  source: 'manual' | 'voice' | 'image' | 'agent';
  searchIndexText: string; // 预拼接小写文本（标题+正文+清单+标签+OCR）
}

export type MoodScore = 1 | 2 | 3 | 4 | 5;

export interface MoodEntry extends BaseEntity {
  date: string; // YYYY-MM-DD
  score: MoodScore;
  tags: string[];
  note?: string;
  source: 'manual' | 'agent';
  messageId?: string | null;
}

export interface DailyReviewDimensions {
  energy: number; // 1..5
  stress: number; // 1..5
  satisfaction: number; // 1..5
  focus: number; // 1..5
  health: number; // 1..5
}

export interface DailyReview extends BaseEntity {
  date: string; // YYYY-MM-DD（同日可合并更新）
  qHighlight?: string; // 今天最满意的一件小事
  qBlocker?: string; // 卡住或消耗精力的地方
  qNextFocus?: string; // 明天最想推进的 1 件事
  dimensions?: DailyReviewDimensions;
  freeNote?: string;
  source: 'manual' | 'agent';
}

export interface MicroActionLog extends BaseEntity {
  actionId: string; // 对应 src/domain/microActions.ts 中条目 ID
  date: string; // YYYY-MM-DD
  decision: 'accepted' | 'dismissed';
  triggerContext?: string; // 触发原因摘要
}

export interface ReasoningTrace {
  signals: string[]; // 1. 感知到的信号与数据来源
  attribution: string; // 2. 个性化归因
  suggestedActionId?: string; // 3. 推荐微行动 ID
  microActionTitle?: string;
}

export type MemoryCategory = 'profile' | 'preference' | 'study_context' | 'emotional_pattern';

export interface MemoryItem extends BaseEntity {
  category: MemoryCategory;
  content: string;
  source: 'manual' | 'agent';
  sourceMessageId?: string | null;
}

export type ActionTier = 'tier1' | 'tier2';
export type ActionCardStatus =
  | 'executed'
  | 'undone'
  | 'pending_confirm'
  | 'confirmed'
  | 'cancelled'
  | 'conflict';

export interface ActionCard {
  cardId: string;
  toolName: string;
  tier: ActionTier;
  status: ActionCardStatus;
  title: string;
  summary: string;
  args: Record<string, unknown>;
  diffPreview?: Array<{ label: string; before?: string; after?: string }>;
  targetRef?: { module: 'reminders' | 'study' | 'memos' | 'mood' | 'memory'; ids: string[] };
  undoSnapshot?: {
    beforeRecords: Array<{ table: string; record: Record<string, unknown> | null }>;
    writtenAt: string;
  };
}

export interface ChatSession extends BaseEntity {
  title: string;
  lastMessageAt: string;
}

export interface ChatMessage extends BaseEntity {
  sessionId: string;
  role: 'user' | 'assistant' | 'system_card';
  content: string;
  moodExtracted?: MoodScore | null;
  actionCards: ActionCard[];
  reasoningTrace?: ReasoningTrace | null;
  crisisFlag?: boolean;
  errorMessage?: string | null;
}

export type TonePreset = 'gentle' | 'coach' | 'friend';

export interface ModelEndpointConfig {
  providerPreset: 'deepseek' | 'qwen' | 'zhipu' | 'gemini' | 'openai' | 'custom';
  baseUrl: string;
  apiKey: string;
  model: string;
  supportsVision: boolean;
}

export interface AppSettings {
  id: 'singleton';
  userId: string;
  theme: 'light' | 'dark' | 'system';
  butlerName: string; // 默认 '拾光'
  userNickname: string; // 默认 ''
  tonePreset: TonePreset; // 默认 'gentle'
  autoExtractMemory: boolean; // 默认 true
  mainModel: ModelEndpointConfig;
  visionModel: {
    enabled: boolean;
    config: Omit<ModelEndpointConfig, 'supportsVision'>;
  };
  pet: {
    enabled: boolean; // 默认 true（来自 mindmate-health FatFishPet）
    scope: 'butler_only' | 'global'; // 默认 'butler_only'
  };
  briefing: {
    morningEnabled: boolean;
    morningTime: string; // '08:00'
    eveningEnabled: boolean;
    eveningTime: string; // '21:30'
    dndEnabled: boolean;
    dndStart: string; // '23:00'
    dndEnd: string; // '07:00'
    dndBlockAutoLlm: boolean; // 默认 true
  };
  onboardingCompleted: boolean;
  schemaVersion: number; // 当前 1
}

export interface AttachmentBlobRecord {
  key: string; // 如 'attachments/<id>.jpg'
  mimeType: string;
  dataBase64: string; // 仅存放纯 base64 数据（兼容 Node 单测与跨端 ZIP 备份）
  sizeBytes: number;
  createdAt: string;
}

export function createDefaultSettings(): AppSettings {
  return {
    id: 'singleton',
    userId: LOCAL_USER_ID,
    theme: 'light',
    butlerName: '拾光',
    userNickname: '',
    tonePreset: 'gentle',
    autoExtractMemory: true,
    mainModel: {
      providerPreset: 'deepseek',
      baseUrl: 'https://api.deepseek.com/v1',
      apiKey: '',
      model: 'deepseek-chat',
      supportsVision: false,
    },
    visionModel: {
      enabled: false,
      config: {
        providerPreset: 'qwen',
        baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
        apiKey: '',
        model: 'qwen-vl-plus',
      },
    },
    pet: {
      enabled: true,
      scope: 'butler_only',
    },
    briefing: {
      morningEnabled: false,
      morningTime: '08:00',
      eveningEnabled: false,
      eveningTime: '21:30',
      dndEnabled: true,
      dndStart: '23:00',
      dndEnd: '07:00',
      dndBlockAutoLlm: true,
    },
    onboardingCompleted: false,
    schemaVersion: CURRENT_SCHEMA_VERSION,
  };
}
