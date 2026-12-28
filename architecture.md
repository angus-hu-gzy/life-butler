# 拾光管家（Life Butler）— 技术架构与协议规格书（architecture.md）

> 版本：v1.1（P0 基线 · 已融合既有项目资产）
> 技术栈：Vue 3 + TypeScript + Vite + Tailwind CSS + Pinia + Vue Router + Capacitor（Android）+ Dexie.js + Zod
> 配套文档：[spec.md](./spec.md) · [tasks.md](./tasks.md)

---

## 1. 架构总览与目录结构

### 1.1 分层架构图

```mermaid
flowchart TB
    subgraph UI["表现层（Vue 3 + Tailwind CSS）"]
        Tabs["4 个独立 Tab 页面<br/>RemindersView / StudyView / MemosView / ButlerView"]
        Global["全局视图<br/>MemoryVaultView / SettingsView / BriefingSheet"]
        Cards["共享组件<br/>ActionResultCard / ActionConfirmCard / MoodBar / VoiceRecorder"]
    end

    subgraph App["应用与状态层（Pinia + Agent 编排）"]
        Stores["模块 Stores<br/>reminderStore / studyStore / memoStore / butlerStore / settingsStore"]
        Agent["Agent Orchestrator<br/>Prompt 组装 / Crisis 预检 / Loop / Undo 引擎"]
        Registry["Tool Registry（Zod 校验 + Tier 分级）"]
    end

    subgraph Domain["领域与仓储层（抽象接口，为 V2 云同步预留）"]
        Repos["Repositories<br/>IReminderRepo / IStudyRepo / IMemoRepo / IMoodRepo / IMemoryRepo / IChatRepo"]
        AttStorage["IAttachmentStorage<br/>图片压缩与生命周期管理"]
        Backup["BackupService（JSON/ZIP 导出导入 + Zod 校验）"]
    end

    subgraph Infra["基础设施与平台适配层（IPlatformBridge）"]
        Dexie["Dexie.js（IndexedDB）<br/>结构化数据本地持久化"]
        LLM["OpenAI 兼容客户端<br/>Main Model + Optional Vision Model"]
        AndroidAdapter["AndroidBridge（Capacitor 原生插件）<br/>LocalNotifications / ExactAlarm / Camera / Filesystem / SpeechRecognition"]
        WebAdapter["WebBridge（PC 浏览器降级实现）<br/>Notification API / File Input / IndexedDB Blob / Web Speech API"]
    end

    UI --> App
    App --> Domain
    Agent --> Registry
    Registry --> Repos
    Agent --> LLM
    Repos --> Dexie
    AttStorage --> AndroidAdapter
    AttStorage --> WebAdapter
    Stores --> AndroidAdapter
    Stores --> WebAdapter
    Backup --> Repos
    Backup --> AttStorage
```

### 1.2 核心工程目录规划

```text
life-butler/
├── android/                          # Capacitor 生成的 Android 原生工程（后续小组件在此扩展）
├── capacitor.config.ts
├── index.html
├── package.json
├── vite.config.ts
├── tsconfig.json
└── src/
    ├── main.ts
    ├── App.vue                       # 安全区、4-Tab 底部壳、顶栏、主题注入、启动调度恢复
    ├── router/index.ts               # /reminders, /study, /memos, /butler, /memory, /settings
    ├── styles/
    │   └── tokens.css                # 暖调极简浅/深色 CSS 变量令牌
    ├── domain/
    │   ├── types.ts                  # 全量领域实体 TypeScript 类型
    │   ├── recurrence.ts             # 重复提醒下一次触发时间纯函数（可单元测试）
    │   ├── microActions.ts           # 本地「中式轻养生」+ 通用放松 3~5 分钟微行动库与规则引擎
    │   └── safety.ts                 # 本地心理危机关键词预检规则 + 非医疗免责常量
    ├── repositories/
    │   ├── db.ts                     # Dexie 数据库定义与版本迁移
    │   ├── interfaces.ts             # 仓储接口（预留 V2 RemoteSync 替换）
    │   ├── localRepos.ts             # Dexie 本地实现
    │   ├── attachmentStorage.ts      # IAttachmentStorage（Android Filesystem / Web Blob）
    │   └── backupService.ts          # JSON/ZIP 导出导入与冲突合并
    ├── platform/
    │   ├── bridge.ts                 # IPlatformBridge & ISpeechProvider 抽象接口
    │   ├── androidBridge.ts          # Capacitor 插件实现
    │   ├── webBridge.ts              # PC 浏览器优雅降级实现
    │   └── index.ts                  # Capacitor.isNativePlatform() 运行时分发
    ├── agent/
    │   ├── llmClient.ts              # OpenAI 兼容 SSE 流式 / 非流式客户端 + 双模型路由
    │   ├── promptBuilder.ts          # System Prompt、人设语气、记忆预算与上下文组装
    │   ├── tools.ts                  # 全量 Tool Schema（Zod）与执行器
    │   ├── toolDefinitions.ts        # 导出给 OpenAI tools 参数的 JSON Schema
    │   └── orchestrator.ts           # Agent 循环、Tier 1/Tier 2 状态机、Undo 回滚引擎
    ├── modules/
    │   ├── reminders/                # 日程提醒视图、表单、权限引导、store
    │   ├── study/                    # 学习规划三层视图、进度计算、顺延弹窗、store
    │   ├── memos/                    # 备忘录列表/编辑器、语音速记、图片与 OCR、store
    │   ├── butler/                   # 管家对话、Action 卡片、情绪打卡与周回顾、FatFishPet.vue、ReasoningTraceCard.vue、EveningReviewForm.vue、store
    │   ├── memory/                   # 透明记忆库 CRUD 视图
    │   └── settings/                 # BYOK 模型、人设语气、小橘猫开关、晨晚简报/DND、备份、主题
    └── shared/
        └── components/               # BottomNav、TopBar、ActionResultCard、ActionConfirmCard、TrendLineSvg、ProgressRingSvg、Toast 等
```

### 1.3 推荐核心依赖（P0）

| 类别 | 选型 | 用途 |
| :--- | :--- | :--- |
| 前端框架 | `vue` 3.x + `typescript` + `vite` | 组件化与 PC 极速调试 |
| 状态与路由 | `pinia` + `vue-router` | 模块状态与 Tab 路由 |
| 样式与图标 | `tailwindcss` + `lucide-vue-next` | 令牌化样式与轻量线性图标 |
| 本地数据库 | `dexie` | IndexedDB 强类型封装与索引查询 |
| 校验与打包 | `zod` + `jszip` + `dayjs` | Tool 参数与备份校验、ZIP 附件备份、日期计算 |
| 原生壳与插件 | `@capacitor/core`、`@capacitor/android`、`@capacitor/local-notifications`、`@capacitor/camera`、`@capacitor/filesystem`、`@capacitor/app`、`@capacitor-community/speech-recognition` | Android 原生通知/闹钟、相机、文件存储、生命周期、语音识别 |
| 单测 | `vitest` | 重复规则、Tool 校验、Undo 与备份纯逻辑单测 |

> 注：图表（7/14 天情绪趋势折线与学习目标进度环）复用自 `growth-dashboard` 的**零依赖手写 SVG 组件**路线（`TrendLineSvg.vue` / `ProgressRingSvg.vue`），不引入 ECharts 等大型图表库。`FatFishPet.vue` 从 `mindmate-health` 迁移并改造为 TypeScript + `tokens.css` 语义色变量。

---

## 2. 本地数据模型与持久化架构

### 2.1 多用户扩展与通用基类
所有业务实体统一携带 `userId: string`（P0 固定 `'local-user'`）、`createdAt`、`updatedAt`（ISO 8601 字符串）及可选 `deletedAt`（软删标记，便于 Undo 与 V2 增量同步）。

```ts
export interface BaseEntity {
  id: string;                 // UUID v4
  userId: string;             // P0 固定 'local-user'，为 V2 多用户预留
  createdAt: string;          // ISO 8601
  updatedAt: string;
  deletedAt?: string | null;  // 软删除时间戳
}

export type ReminderLevel = 'normal' | 'strong';
export type ReminderStatus = 'pending' | 'snoozed' | 'done' | 'missed';
export type RecurrenceType = 'none' | 'daily' | 'weekdays' | 'weekly' | 'monthly';

export interface RecurrenceRule {
  type: RecurrenceType;
  weekdays?: number[];        // 1=周一 ... 7=周日（type === 'weekly' 时使用）
  monthDay?: number;          // 1...31（type === 'monthly' 时使用，月末自动夹紧）
}

export interface Reminder extends BaseEntity {
  title: string;
  note?: string;
  triggerAt: string;          // ISO 8601 本地目标时间（毫秒精度）
  level: ReminderLevel;
  recurrence: RecurrenceRule;
  status: ReminderStatus;
  snoozedUntil?: string | null;
  notificationId: number;     // 稳定的 32-bit 正整数，映射 Capacitor LocalNotification ID
  sourceType: 'manual' | 'agent' | 'study_task' | 'memo';
  sourceId?: string | null;
}

export interface StudyGoal extends BaseEntity {
  title: string;
  description?: string;
  startDate: string;          // YYYY-MM-DD
  targetDate?: string | null; // YYYY-MM-DD
  dailyMinutes: number;       // 每日预计可用分钟数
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
  scheduledDate: string;      // YYYY-MM-DD
  estimatedMinutes: number;
  status: 'todo' | 'done' | 'postponed';
  reminderId?: string | null; // 关联提醒 ID（顺延时联动更新）
  completedAt?: string | null;
}

export interface MemoChecklistItem {
  id: string;
  text: string;
  checked: boolean;
}

export interface MemoAttachment {
  id: string;
  mimeType: string;           // 如 'image/jpeg'
  storageKey: string;         // Android: 相对路径 'attachments/<id>.jpg'；Web: IndexedDB key
  width: number;
  height: number;
  sizeBytes: number;
  ocrText?: string;           // AI 识图提取文本（纳入本地搜索）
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
  searchIndexText: string;    // 预拼接小写文本（标题+正文+清单+标签+OCR），加速全文检索
}

export type MoodScore = 1 | 2 | 3 | 4 | 5;

export interface MoodEntry extends BaseEntity {
  date: string;               // YYYY-MM-DD
  score: MoodScore;
  tags: string[];
  note?: string;
  source: 'manual' | 'agent';
  messageId?: string | null;
}

export interface DailyReviewDimensions {
  energy: number;             // 1..5
  stress: number;             // 1..5
  satisfaction: number;       // 1..5
  focus: number;              // 1..5
  health: number;             // 1..5
}

export interface DailyReview extends BaseEntity {
  date: string;               // YYYY-MM-DD（同日可合并更新）
  qHighlight?: string;        // 今天最满意的一件小事
  qBlocker?: string;          // 卡住或消耗精力的地方
  qNextFocus?: string;        // 明天最想推进的 1 件事
  dimensions?: DailyReviewDimensions;
  freeNote?: string;
  source: 'manual' | 'agent';
}

export interface MicroActionLog extends BaseEntity {
  actionId: string;           // 对应 src/domain/microActions.ts 中条目 ID
  date: string;               // YYYY-MM-DD
  decision: 'accepted' | 'dismissed';
  triggerContext?: string;    // 触发原因摘要（如 '晚间疲惫' / '久坐学习'）
}

export interface ReasoningTrace {
  signals: string[];          // 1. 感知到的信号与数据来源
  attribution: string;        // 2. 个性化归因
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
export type ActionCardStatus = 'executed' | 'undone' | 'pending_confirm' | 'confirmed' | 'cancelled' | 'conflict';

export interface ActionCard {
  cardId: string;
  toolName: string;
  tier: ActionTier;
  status: ActionCardStatus;
  title: string;              // 面向用户的中文标题
  summary: string;            // 简要变更说明
  args: Record<string, unknown>;
  diffPreview?: Array<{ label: string; before?: string; after?: string }>;
  targetRef?: { module: 'reminders' | 'study' | 'memos' | 'mood' | 'memory'; ids: string[] };
  undoSnapshot?: {
    beforeRecords: Array<{ table: string; record: Record<string, unknown> | null }>;
    writtenAt: string;        // 用于检测用户是否在此之后手动编辑过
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
  butlerName: string;         // 默认 '拾光'
  userNickname: string;       // 默认 ''
  tonePreset: TonePreset;     // 默认 'gentle'
  autoExtractMemory: boolean; // 默认 true
  mainModel: ModelEndpointConfig;
  visionModel: {
    enabled: boolean;
    config: Omit<ModelEndpointConfig, 'supportsVision'>;
  };
  pet: {
    enabled: boolean;         // 默认 true（来自 mindmate-health FatFishPet）
    scope: 'butler_only' | 'global'; // 默认 'butler_only'，避免打扰工具页
  };
  briefing: {
    morningEnabled: boolean;
    morningTime: string;      // '08:00'
    eveningEnabled: boolean;
    eveningTime: string;      // '21:30'
    dndEnabled: boolean;
    dndStart: string;         // '23:00'
    dndEnd: string;           // '07:00'
    dndBlockAutoLlm: boolean; // 默认 true：静默时段熔断自动后台 LLM 润色/寄语
  };
  onboardingCompleted: boolean;
  schemaVersion: number;      // 当前 2（v2 新增 focusSessions 与 reviewItems 表）
}
```

### 2.2 Dexie 表与索引设计

```ts
db.version(1).stores({
  reminders: 'id, userId, status, triggerAt, level, [sourceType+sourceId], deletedAt',
  studyGoals: 'id, userId, status, targetDate, deletedAt',
  studyMilestones: 'id, userId, goalId, order, deletedAt',
  studyTasks: 'id, userId, goalId, milestoneId, scheduledDate, status, reminderId, deletedAt',
  memos: 'id, userId, pinned, archived, *tags, updatedAt, deletedAt',
  attachmentBlobs: 'key, createdAt', // 仅 PC Web 模式存放 Blob；Android 存 Filesystem
  moodEntries: 'id, userId, date, score, deletedAt',
  dailyReviews: 'id, userId, date, deletedAt',
  microActionLogs: 'id, userId, actionId, date, createdAt',
  memoryItems: 'id, userId, category, updatedAt, deletedAt',
  chatSessions: 'id, userId, lastMessageAt, deletedAt',
  chatMessages: 'id, userId, sessionId, createdAt, deletedAt',
  settings: 'id',
});
```

### 2.3 图片附件存储与防清理策略
- **统一压缩管线**：写入前在 Canvas 中缩放至长边 ≤ `1600px`，导出为 JPEG（质量 `0.82`），返回宽高与字节数。
- **Android 端**：通过 `Capacitor Filesystem` 写入 `Directory.Data/attachments/<id>.jpg`，Dexie 中仅记录 `storageKey` 与元数据，**严禁将原始 base64 存入数据库主表**。预览时调用 `Capacitor.convertFileSrc()` 或按需读取生成 Object URL；触发 AI 识图时才临时读取单张文件编码为 Data URL 发送。
- **PC Web 端**：通过同一 `IAttachmentStorage` 接口将压缩后 `Blob` 存入 Dexie `attachmentBlobs` 表。
- **防驱逐与备份**：启动时调用 `navigator.storage?.persist?.()`；删图/删备忘时通过 `attachmentStorage.remove(storageKey)` 同步清理物理文件。

### 2.4 备份包格式（ZIP / JSON）
- ZIP 包结构：
  - `manifest.json`：`{ schemaVersion: 1, exportedAt, appVersion, includesApiKeys: boolean, counts: {...} }`
  - `data.json`：全部表记录（含 `dailyReviews` 与 `microActionLogs`，默认剥离 `mainModel.apiKey` 与 `visionModel.config.apiKey`）
  - `attachments/<id>.jpg`：所有未删除备忘的图片文件
- 导入时先经 Zod Schema 校验，再展示条数摘要供用户选择「合并导入（按 `id` 去重，保留 `updatedAt` 较新者）」或「覆盖导入（清空业务表后写入）」，完成后统一调用 `reminderSync.rescheduleAll()`。

---

## 3. Capacitor Android 原生能力与平台适配层

### 3.1 `IPlatformBridge` 抽象接口
```ts
export interface IPlatformBridge {
  readonly isNative: boolean;
  ensureNotificationPermission(): Promise<'granted' | 'denied' | 'prompt'>;
  ensureExactAlarmPermission(): Promise<'granted' | 'denied' | 'prompt'>;
  openExactAlarmSettings(): Promise<void>;
  openBatteryOptimizationSettings(): Promise<void>;
  scheduleReminderNotification(reminder: Reminder): Promise<void>;
  cancelReminderNotification(notificationId: number): Promise<void>;
  scheduleDailyBriefing(kind: 'morning' | 'evening', hhmm: string, title: string, body: string): Promise<void>;
  cancelDailyBriefing(kind: 'morning' | 'evening'): Promise<void>;
  pickImage(source: 'camera' | 'gallery'): Promise<{ dataUrl: string; width: number; height: number } | null>;
  speech: ISpeechProvider;
}

export interface ISpeechProvider {
  isAvailable(): Promise<boolean>;
  start(onPartial: (text: string) => void): Promise<void>;
  stop(): Promise<string>;
  cancel(): Promise<void>;
}
```
> V2 预留：若后续接入云端 ASR（如 Whisper / SenseVoice），只需新增 `CloudSpeechProvider implements ISpeechProvider` 并在运行时切换即可，上层备忘录编辑器零改动。

### 3.2 通知通道与精确闹钟策略（Android）
在 `AndroidBridge` 启动初始化时创建 3 个独立 `NotificationChannel`：

| Channel ID | 名称 | Importance | 声音/震动 | 用途 |
| :--- | :--- | :--- | :--- | :--- |
| `life_butler_normal` | 普通提醒 | `4 (HIGH)` | 默认提示音 + 短震动 | 普通提醒 |
| `life_butler_alarm_strong` | 强提醒闹钟 | `5 (MAX)` | 显著闹钟音 + 强震动 + 锁屏可见 | 重要强提醒（`allowWhileIdle: true`） |
| `life_butler_briefing` | 晨晚轻简报 | `3 (DEFAULT)` | 轻柔提示音（受 DND 拦截） | 晨间简报（固定 ID `900001`）与晚间复盘（`900002`） |

- **通知动作按钮**：注册 `actionTypes`（`REMINDER_ACTIONS`），包含 `完成`、`稍后 10 分钟`、`稍后 30 分钟`；点击后通过 `localNotificationActionPerformed` 事件更新 Dexie 并重排。
- **Android 12+ 精确闹钟权限**：`AndroidManifest.xml` 声明 `POST_NOTIFICATIONS`、`SCHEDULE_EXACT_ALARM`、`RECEIVE_BOOT_COMPLETED`、`WAKE_LOCK`、`CAMERA`、`RECORD_AUDIO`。
- **重启与恢复策略**：依赖 `@capacitor/local-notifications` 持久化计划任务 + 在 `App` 启动及 `appStateChange(isActive)` 时执行一次 `reconcileSchedules()`：清理过期未处理的 `pending`（标为 `missed`）、补注册未来缺失或被系统清理的提醒，并重排晨晚简报。
- **国产 ROM 电池优化说明**：设置页内建简洁的「提醒可靠性自检」卡片，列出通知权限、精确闹钟权限状态，并提供跳转到电池优化白名单设置页的指引文案（针对小米/华为/OPPO/Vivo 常见省电拦截）。
- **V2 可选增强点**：若后续发现仅靠系统高优先级通知在锁屏下响铃时间不够长，可在 `android/` 目录新增轻量原生 Kotlin `FullScreenAlarmActivity` 挂接同一 `life_butler_alarm_strong` 通道，不改变前端数据层。

### 3.3 语音速记（STT）降级矩阵
- **Android 真机**：`@capacitor-community/speech-recognition` 调用系统原生 `SpeechRecognizer`（语言 `zh-CN`，支持 `partialResults` 实时预览）。
- **PC 浏览器**：封装 `window.SpeechRecognition || window.webkitSpeechRecognition`；在不支持的浏览器或无麦克风环境下，`isAvailable()` 返回 `false`，按钮提示“当前环境不支持语音识别，请直接输入”。
- **语音纠偏路线（基于 `asr-polish` 实测结论）**：不引入静态同音词替换词表（真实字幕评测净修正为 0），统一采用「原生 STT 快速落草稿 → 用户按需点击『交给管家整理』交由 LLM 补标点、去口语水词与纠偏专名」。

### 3.4 相机与相册
- **Android 真机**：`@capacitor/camera` 支持 `CameraSource.Camera` 与 `CameraSource.Photos`（`CameraResultType.DataUrl` 后立刻压缩写入 Filesystem）。
- **PC 浏览器**：降级为隐藏 `<input type="file" accept="image/*">`，选择后走同一套压缩与存储逻辑。

---

## 4. AI Agent 编排、Tool Calling 协议与容错机制

### 4.1 双模型 OpenAI 兼容客户端（`llmClient.ts`）
- 统一调用 `${baseUrl.replace(/\/$/, '')}/chat/completions`。
- **路由规则**：
  - 常规对话与 Tool Calling → 使用 `settings.mainModel`。
  - 图片备忘「AI 识图提取」→ 优先 `settings.visionModel.enabled ? settings.visionModel.config : (settings.mainModel.supportsVision ? settings.mainModel : null)`；若为 `null`，返回明确错误码 `NO_VISION_MODEL` 引导用户配置。
- **传输模式**：
  - 普通回复优先 SSE 流式输出，带 `AbortController` 取消与 `30s` 超时保护。
  - 若模型返回含 `tool_calls` 的分片，按 index 拼装完整参数后再做 Zod 校验。
  - 部分兼容中转在流式 `tool_calls` 上不稳定时，自动回退一次非流式请求。
- **单轮最大工具循环次数**：`MAX_TOOL_ROUNDS = 4`，防止模型陷入死循环调用。

### 4.2 Tool Registry 完整规格（与 `spec.md` 第 5.1 节严格一致）

| Tool 名称 | 模块 | 分级规则 | 关键 Zod 入参 | 返回结构 |
| :--- | :--- | :--- | :--- | :--- |
| `list_reminders` | 日程提醒 | 只读 | `{ range: 'today' \| 'upcoming' \| 'overdue' \| 'all', limit?: number }` | `{ items: Reminder[] }` |
| `create_reminder` | 日程提醒 | `level='normal'` → **Tier 1**；`level='strong'` → **Tier 2** | `{ title, triggerAt, level, recurrence?, note? }` | `{ id, status, reminder }` |
| `update_reminder` | 日程提醒 | **Tier 2** | `{ id, patch: { title?, triggerAt?, level?, recurrence?, note?, status? } }` | `{ id, status, before, after }` |
| `delete_reminder` | 日程提醒 | **Tier 2** | `{ id, reason? }` | `{ id, deleted }` |
| `list_study_plans` | 学习 | 只读 | `{ includeCompleted?: boolean, dateRange?: { from, to } }` | `{ goals, milestones, tasks }` |
| `propose_study_plan` | 学习 | **Tier 2** | `{ goal: {...}, milestones: [{ title, targetDate?, tasks: [{ title, scheduledDate, estimatedMinutes, createReminderTime? }] }] }` | `{ goalId, createdCount }` |
| `add_study_task` | 学习 | **Tier 1** | `{ goalId, milestoneId?, title, scheduledDate, estimatedMinutes, note? }` | `{ id, task }` |
| `reschedule_study_tasks` | 学习 | **Tier 2** | `{ changes: [{ taskId, newScheduledDate, newEstimatedMinutes?, syncReminder?: boolean }], reason? }` | `{ updatedCount, syncedReminders }` |
| `update_study_task_status` | 学习 | 单条仅改 `status` → **Tier 1**；多条或含日期/里程碑变更 → **Tier 2** | `{ taskIds: string[], status?, scheduledDate?, milestoneId? }` | `{ updatedIds }` |
| `search_memos` | 备忘 | 只读 | `{ query?: string, tags?: string[], limit?: number }` | `{ items: MemoSummary[] }` |
| `create_memo` | 备忘 | **Tier 1** | `{ title, content, mode?, checklist?, tags? }` | `{ id, memo }` |
| `update_memo` | 备忘 | **Tier 2** | `{ id, patch: { title?, content?, checklist?, tags?, pinned?, archived? } }` | `{ id, before, after }` |
| `delete_memo` | 备忘 | **Tier 2** | `{ id, reason? }` | `{ id, deleted }` |
| `log_mood` | 情绪 | **Tier 1** | `{ date?, score: 1\|2\|3\|4\|5, tags: string[], note? }` | `{ id, entry }` |
| `list_memories` | 记忆库 | 只读 | `{ category?: MemoryCategory }` | `{ items: MemoryItem[] }` |
| `save_memory` | 记忆库 | **Tier 1** | `{ category: MemoryCategory, content: string }` | `{ id, item }`（若 `autoExtractMemory=false` 则拒绝执行） |
| `update_or_delete_memory` | 记忆库 | **Tier 2** | `{ id, action: 'update' \| 'delete', newContent?, newCategory? }` | `{ id, action }` |
| `save_daily_review` | 晚间复盘 | **Tier 1** | `{ date?, qHighlight?, qBlocker?, qNextFocus?, dimensions?, freeNote? }` | `{ id, review }` |
| `recommend_micro_action` | 微行动 | 只读建议 | `{ contextTag: 'eye' \| 'neck' \| 'anxiety' \| 'sleep' \| 'fatigue', availableMinutes?: number }` | `{ action, reasoningTrace }`（本地 30 天反馈加权，附加非医疗免责声明） |

### 4.3 分级执行与撤销状态机

```mermaid
stateDiagram-v2
    [*] --> Idle
    Idle --> CrisisCheck: 用户发送消息
    CrisisCheck --> CrisisReply: 命中高危危机规则
    CrisisReply --> Idle: 返回安全支持与 12356/120/110

    CrisisCheck --> Streaming: 正常请求
    Streaming --> Idle: 纯文本回复完成
    Streaming --> ToolCallParsed: 解析到 tool_calls

    ToolCallParsed --> ReadExecuted: 只读工具
    ReadExecuted --> Streaming: 工具结果回传 LLM

    ToolCallParsed --> Tier1AutoExecute: Tier 1 写工具
    Tier1AutoExecute --> ExecutedCard: 记录 undoSnapshot 并落库
    ExecutedCard --> Streaming: 回传执行摘要
    ExecutedCard --> Undone: 用户点「撤销」且未冲突
    ExecutedCard --> ConflictPrompt: 用户已手动二次编辑

    ToolCallParsed --> PendingConfirmation: Tier 2 写工具
    PendingConfirmation --> Confirmed: 用户点「确认执行」
    PendingConfirmation --> Cancelled: 用户点「取消」
    Confirmed --> Idle: 校验无冲突后执行落库
    Cancelled --> Idle: 零副作用结束
```

### 4.4 Prompt 组装与上下文预算
System Prompt 固定由 6 个受控区块按顺序拼接：
1. **身份与安全边界**：声明 `butlerName`、可选 `userNickname`、工具调用守则（禁止臆造已写入，必须通过工具执行；高危危机绝对优先于一切任务）。
2. **语气预设指令**：注入 `gentle` / `coach` / `friend` 对应的简明行为指令；其中 **`coach` 模式**及调用 `propose_study_plan` / `reschedule_study_tasks` 时额外注入 **`objective-advisor` 规则**（先澄清缺失约束、直指超负荷排期风险、严格区分已核实本地数据与假设推断、不盲目附和）。
3. **当前时间上下文**：精确本地日期、星期、时刻与时区，确保“明天下午三点”解析无歧义。
4. **记忆库摘要（上限 ≤ 15 条 / ~600 字）**：按更新时间与相关性挑选未删除的 `MemoryItem`；若关闭自动提取仍保留用户手动添加的记忆。
5. **今日状态与近 30 天偏好轻摘要（上限 ~450 字）**：今日待办/逾期提醒条数、今日学习任务标题与进度、最近 3 天情绪分数、近 30 天 `microActionLogs` 采纳/忽略偏好统计（用于 3 步透明推理归因）。
6. **对话历史**：最近 `16` 条有效消息（含工具摘要文本，避免塞入庞大 JSON）。

### 4.5 容错、降级与危机安全双保险
- **离线检测**：`!navigator.onLine` 时禁用流式请求并弹出温和提示：“当前离线，你可以先在日程/学习/备忘中正常记录，联网后再找我整理。”；**但微行动 3 步透明推理仍可由 `src/domain/microActions.ts` 本地规则引擎离线输出**。
- **静默时段熔断（借鉴 `mindmate-health`）**：`dndEnabled && isInDndWindow(now) && dndBlockAutoLlm` 为真时，晨晚简报跳过一切自动 LLM 寄语调用，仅展示本地汇总数据。
- **错误分级提示**：
  - `401 / 403`：API Key 无效或无权限（附「去设置」按钮）。
  - `429`：请求过于频繁或额度不足，支持退避提示。
  - 超时 / 网络失败：保留用户原输入并提供 `重试` 按钮。
- **Tool 参数容错**：Zod 校验失败时，将简洁的字段错误回传给模型重试 1 次；若仍失败则降级为纯文本说明，绝不写入脏数据。
- **危机关键词本地预检**：在 `src/domain/safety.ts` 维护保守、低误伤的高危表达规则，命中后**在发起任何工具调用前**即强制切断工具链、切换安全回复模板（含 12356 / 120 / 110），同时在 System Prompt 中保留二次语义兜底要求。

---

## 5. 安全、隐私与 V2 扩展预留

1. **隐私最小化**：工具数据均存本地；仅当用户主动与管家对话或点击识图时，最小必要上下文发往用户自有 API Key 对应的服务商。
2. **API Key 保护**：输入框默认掩码；ZIP/JSON 导出默认剥离 Key，需显式勾选才导出；错误日志与控制台打印严禁输出完整 Key。
3. **V2 云同步替换路径**：只需为 `IReminderRepo` / `IStudyRepo` / `IMemoRepo` 等实现带远端同步队列的适配器（配合 `userId`、`updatedAt`、`deletedAt`），UI 与 Agent 工具层无需大改。
4. **V2 Android 桌面小组件预留**：未来在 `android/` 新增 Kotlin `AppWidgetProvider`，通过读取导出的轻量 JSON 快照（由前端状态变更时写入 Capacitor Filesystem `Directory.Data/widget_snapshot.json`）即可展示今日提醒与学习任务，零重复数据库实现。
