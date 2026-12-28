# 拾光管家（Life Butler）— SDD 开发任务清单（tasks.md）

> 版本：v1.1（P0 里程碑执行计划 · 已融合既有项目资产）
> 原则：按里程碑顺序推进；先打牢独立工具离线闭环，再接入 AI Agent 与跨模块联动；每项任务必须通过对应验证条件（DoD）方可勾选。
> 配套文档：[spec.md](./spec.md) · [architecture.md](./architecture.md)

---

## 里程碑概览

```mermaid
flowchart LR
    M0["M0 工程脚手架<br/>与平台壳"] --> M1["M1 本地数据层<br/>与备份基础"]
    M1 --> M2["M2 日程提醒<br/>与原生闹钟"]
    M1 --> M3["M3 备忘录<br/>语音与图片"]
    M1 --> M4["M4 学习规划<br/>三层结构"]
    M2 --> M5["M5 BYOK 客户端<br/>与 Agent 运行时"]
    M3 --> M5
    M4 --> M5
    M5 --> M6["M6 管家陪伴<br/>记忆库与晨晚简报"]
    M6 --> M7["M7 联调验证<br/>与 Android 打包"]
```

---

## Milestone 0：工程脚手架与平台壳

- [x] **T0.1 初始化 Vue 3 + TypeScript + Vite + Tailwind 工程**
  - 目标：在项目工程目录创建标准 Vite + Vue 3 + TS + Pinia + Vue Router + Tailwind CSS 脚手架，配置 Vitest。
  - 关键产物：`package.json`、`vite.config.ts`、`tsconfig.json`、`src/main.ts`、`src/router/index.ts`。
  - 验证 / DoD：`npm run build` 零报错；`npx vitest run` 可运行；PC 浏览器可正常打开。
- [x] **T0.2 初始化 Capacitor Android 工程壳**
  - 目标：集成 `@capacitor/core`、`@capacitor/android`、`@capacitor/local-notifications`、`@capacitor/camera`、`@capacitor/filesystem`、`@capacitor/app`、`@capacitor-community/speech-recognition` 并生成 `android/`。
  - 关键产物：`capacitor.config.ts`、`android/`、`android/app/src/main/AndroidManifest.xml`（声明通知、精确闹钟、重启接收、相机、录音权限）。
  - 验证 / DoD：`npx cap sync android` 无报错；Android 权限声明完整。
- [x] **T0.3 建立暖调极简设计令牌与 4-Tab 应用壳**
  - 目标：落地 `spec.md` 第 7 节全部浅/深色 CSS 变量令牌、顶栏（记忆库 / 设置入口）、底部 4 Tab（`日程 / 学习 / 备忘 / 管家`）及安全区适配。
  - 关键产物：`src/styles/tokens.css`、`src/App.vue`、`src/shared/components/BottomNav.vue`、`src/shared/components/TopBar.vue`。
  - 验证 / DoD：对应 `AC-01`（导航框架）、`AC-22`（深浅色切换与 44px 触控热区）。
- [x] **T0.4 建立 `IPlatformBridge` 运行时适配骨架**
  - 目标：定义 `IPlatformBridge` 与 `ISpeechProvider` 接口，实现 `webBridge.ts` 降级与 `androidBridge.ts` 占位及分发。
  - 关键产物：`src/platform/bridge.ts`、`src/platform/webBridge.ts`、`src/platform/androidBridge.ts`、`src/platform/index.ts`。
  - 验证 / DoD：对应 `AC-23`（PC 浏览器访问全部空壳页面零未定义插件报错）。

---

## Milestone 1：本地数据层与备份基础

- [x] **T1.1 定义全量领域实体与 Dexie 数据库**
  - 目标：按 `architecture.md` 第 2.1–2.2 节定义 `BaseEntity`（含 `userId: 'local-user'`）、`DailyReview`、`MicroActionLog` 及全部表与索引（含 `pet` 与 `dndBlockAutoLlm` 设置项），启动时尝试申请 `navigator.storage.persist()`。
  - 关键产物：`src/domain/types.ts`、`src/repositories/db.ts`。
  - 验证 / DoD：TypeScript 严格模式编译通过；浏览器 IndexedDB 可见全部表。
- [x] **T1.2 实现仓储接口与本地 CRUD 实现**
  - 目标：抽象 `IReminderRepo` / `IStudyRepo` / `IMemoRepo` / `IMoodRepo` / `IDailyReviewRepo` / `IMicroActionLogRepo` / `IMemoryRepo` / `IChatRepo` / `ISettingsRepo`，完成 Dexie 实现（含软删除与 `searchIndexText` 维护）。
  - 关键产物：`src/repositories/interfaces.ts`、`src/repositories/localRepos.ts`。
  - 验证 / DoD：Vitest 覆盖基础 CRUD、软删除过滤与全文索引拼接。
- [x] **T1.3 实现 `IAttachmentStorage` 图片压缩与双端存储**
  - 目标：封装 Canvas ≤ `1600px` JPEG 压缩；Android 端读写 `Capacitor Filesystem (Directory.Data/attachments/)`，PC Web 端读写 Dexie `attachmentBlobs`；实现删除物理清理。
  - 关键产物：`src/repositories/attachmentStorage.ts`。
  - 验证 / DoD：对应 `AC-10`（无 raw base64 进主表，删除同步清理）；PC 与 Android 接口一致。
- [x] **T1.4 实现备份导出与导入（ZIP / JSON + Zod 校验）**
  - 目标：导出包含 `manifest.json`、`data.json`（含 `dailyReviews`、`microActionLogs`）与 `attachments/` 的 ZIP（默认剔除 API Key）；导入先校验并预览各模块条数，支持合并/覆盖两种模式，导入后触发回调重排提醒。
  - 关键产物：`src/repositories/backupService.ts`、`src/modules/settings/BackupPanel.vue`。
  - 验证 / DoD：对应 `AC-21`；单测覆盖导出剥离 Key 与合并导入去重逻辑。

---

## Milestone 2：独立工具模块 — 日程提醒与原生闹钟

- [x] **T2.1 实现重复提醒计算纯函数**
  - 目标：实现 `daily`、`weekdays`、`weekly`（多星期）、`monthly`（含月末夹紧）的下一次触发时间计算与逾期判定。
  - 关键产物：`src/domain/recurrence.ts`、`src/domain/recurrence.test.ts`。
  - 验证 / DoD：Vitest 覆盖月末 31 号、跨周、跨年、工作日边界用例。
- [x] **T2.2 完成 `AndroidBridge` 与 `WebBridge` 通知/闹钟调度**
  - 目标：创建 `life_butler_normal`、`life_butler_alarm_strong`、`life_butler_briefing` 三个 Android 通道；注册通知按钮（完成 / 稍后 10 分钟 / 稍后 30 分钟）；实现 `reconcileSchedules()` 启动与回前台恢复。
  - 关键产物：`src/platform/androidBridge.ts`、`src/platform/webBridge.ts`、`src/modules/reminders/scheduler.ts`。
  - 验证 / DoD：对应 `AC-03`、`AC-04`。
- [x] **T2.3 开发 `日程提醒` Tab 页面与权限引导**
  - 目标：今日 / 即将到来 / 已完成分段视图、逾期置顶分组、新建/编辑表单（普通 vs 强提醒切换、重复规则）、稍后提醒快捷菜单、来源标签跳转、Android 精确闹钟权限与省电指引弹窗、页内 AI 入口按钮。
  - 关键产物：`src/modules/reminders/RemindersView.vue`、`src/modules/reminders/ReminderFormSheet.vue`、`src/modules/reminders/reminderStore.ts`。
  - 验证 / DoD：对应 `AC-01`、`AC-02`、`AC-03`。

---

## Milestone 3：独立工具模块 — 备忘录（文本 + 清单 + 语音 + 图片）

- [x] **T3.1 开发备忘录列表、筛选检索与文本/清单编辑器**
  - 目标：支持纯文本、可勾选清单与混排模式、手动多标签、置顶分组、归档视图、本地全文搜索（覆盖标题、正文、清单、标签、`ocrText`）与标签筛选。
  - 关键产物：`src/modules/memos/MemosView.vue`、`src/modules/memos/MemoEditorSheet.vue`、`src/modules/memos/memoStore.ts`。
  - 验证 / DoD：对应 `AC-01`、`AC-08`。
- [x] **T3.2 接入语音速记（Android 原生 STT + Web 降级）**
  - 目标：在备忘页与编辑器提供麦克风速记按钮、录音状态 UI、实时转写预览、权限拒绝引导、PC 无能力优雅降级；草稿支持「直接保存」或「交给管家整理」。
  - 关键产物：`src/shared/components/VoiceRecorderSheet.vue`、`src/platform/androidBridge.ts`（语音部分）、`src/platform/webBridge.ts`（语音部分）。
  - 验证 / DoD：对应 `AC-09`。
- [x] **T3.3 接入图片备忘（拍照/相册 + 缩略图预览 + 附件清理）**
  - 目标：支持拍照与选图添加多张附件（最多 9 张）、压缩落盘、列表缩略图角标、全屏缩放预览、删除附件同步删文件；预留图片上的「AI 识图提取」按钮（M5 接通）。
  - 关键产物：`src/modules/memos/MemoGallery.vue`、`src/modules/memos/memoStore.ts`。
  - 验证 / DoD：对应 `AC-10`。

---

## Milestone 4：独立工具模块 — 学习规划（三层结构）

- [x] **T4.1 实现学习三层 Store、进度计算与周环比统计**
  - 目标：完成 `StudyGoal -> StudyMilestone -> StudyTask` 全部 CRUD、完成率自动计算、本周较上周完成任务数对比（`↑ / ↓ / →`）、手动顺延至明天（已与 `日程` 解耦，`日程` 页顶部改为只读学习摘要条跳转）。
  - 关键产物：`src/modules/study/studyStore.ts`、`src/modules/study/progress.ts`。
  - 验证 / DoD：Vitest 覆盖进度百分比、周环比边界、无任务边界与删除里程碑行为；对应 `AC-05`、`AC-26`。
- [x] **T4.2 开发 `学习` Tab 页面、SVG 进度环与页内 AI 入口**
  - 目标：复用 `growth-dashboard` 思路开发零依赖 `ProgressRingSvg.vue`；展示进行中目标卡片（含进度环、周环比与剩余天数）、展开阶段里程碑与今日任务清单、新建/编辑目标与任务弹窗、逾期任务一键顺延、页内 AI 按钮（「AI 帮我拆计划」/「AI 帮我拆小 / 重排」）。
  - 关键产物：`src/shared/components/ProgressRingSvg.vue`、`src/modules/study/StudyView.vue`、`src/modules/study/GoalDetailSheet.vue`、`src/modules/study/StudyTaskForm.vue`。
  - 验证 / DoD：对应 `AC-01`、`AC-05`、`AC-26`。

---

## Milestone 5：BYOK 客户端、识图 OCR 与 Agent Tool 运行时

- [x] **T5.1 实现 OpenAI 兼容双模型客户端与设置页**
  - 目标：完成 `llmClient.ts`（SSE 流式 + 非流式工具调用回退 + 超时取消 + 主力/独立识图双路由 + 统一错误码）；完成设置页 BYOK 表单（6 种预设、Vision 开关、测试连接按钮）。
  - 关键产物：`src/agent/llmClient.ts`、`src/modules/settings/ModelSettingsPanel.vue`、`src/modules/settings/settingsStore.ts`。
  - 验证 / DoD：对应 `AC-20`；单测覆盖双模型路由逻辑与 `NO_VISION_MODEL` 判断。
- [x] **T5.2 接通图片备忘「AI 识图提取」与行动建议**
  - 目标：点击图片按钮读取本地文件转为 Data URL 调识图模型，提取 `ocrText` 与摘要写回备忘并更新全文搜索索引；若识别出时间/任务，生成可点击的「转为提醒 / 学习任务 / 追加清单」按钮；未配置识图模型时友好引导跳转设置。
  - 关键产物：`src/modules/memos/visionExtract.ts`、`src/modules/memos/MemoGallery.vue`。
  - 验证 / DoD：对应 `AC-11`、`AC-08`（OCR 检索命中）。
- [x] **T5.3 实现 Tool Registry（19 个工具）与 Zod 校验**
  - 目标：按 `architecture.md` 第 4.2 节注册全部只读 / Tier 1 / Tier 2 工具（含 `save_daily_review` 与 `recommend_micro_action`）、JSON Schema 定义与执行器（打通 `reminders` / `study` / `memos` / `mood` / `dailyReviews` / `memory` 仓储与通知重排）。
  - 关键产物：`src/agent/tools.ts`、`src/agent/toolDefinitions.ts`。
  - 验证 / DoD：Vitest 覆盖关键 Zod 校验、Tier 判定（含 `create_reminder` 普通/强提醒分流、`update_study_task_status` 单条/多条分流）。
- [x] **T5.4 实现 Agent Orchestrator、Tier 1/Tier 2 状态机、Undo 与 `objective-advisor` 提示词**
  - 目标：实现循环控制（`MAX_TOOL_ROUNDS = 4`）、危机预检拦截、`objective-advisor` 理性教练与学习排期风险评估提示词注入、近 30 天 `microActionLogs` 偏好上下文、参数校验失败 1 次自修复重试、Tier 1 `undoSnapshot` 记录与冲突检测、Tier 2 `pending_confirm` 确认执行/取消。
  - 关键产物：`src/agent/orchestrator.ts`、`src/agent/promptBuilder.ts`、`src/domain/safety.ts`。
  - 验证 / DoD：Vitest 覆盖 Tier 1 Undo 回滚、手动编辑后撤销冲突拦截、危机预检短路工具链；对应 `AC-12`、`AC-14`、`AC-15`、`AC-16`。
- [x] **T5.5 开发共享 Action Result Card 与 Action Confirmation Card**
  - 目标：按暖调极简视觉规范渲染已自动执行（鼠尾草绿，`查看/编辑/撤销`）与待确认（琥珀色，变更对照 + `取消/确认执行`）两类卡片，并支持结果跳回对应 Tab。
  - 关键产物：`src/shared/components/ActionResultCard.vue`、`src/shared/components/ActionConfirmCard.vue`。
  - 验证 / DoD：对应 `AC-15`、`AC-16`、`AC-17`。

---

## Milestone 6：管家情感陪伴、记忆库、晨晚简报与跨模块联动

- [x] **T6.1 开发 `管家` Tab 对话主界面与人设语气切换**
  - 目标：气泡流式对话、输入区（文字 + 语音快捷）、顶部轻量语气切换器（`温和陪伴 / 理性教练 / 轻松好友`）、自定义管家名与用户称呼、离线与异常重试态、跨模块 Action 卡片内嵌渲染。
  - 关键产物：`src/modules/butler/ButlerView.vue`、`src/modules/butler/butlerStore.ts`、`src/modules/settings/PersonaSettingsPanel.vue`。
  - 验证 / DoD：对应 `AC-12`、`AC-14`、`AC-17`、`AC-20`。
- [x] **T6.2 实现 3 秒快速情绪打卡与 7/14 天手写 SVG 趋势回顾**
  - 目标：借鉴 `mindmate-health` 完成管家页顶部 1 次点击 3 秒情绪打卡条（标签与随记选填）；复用 `growth-dashboard` 思路实现零依赖 `TrendLineSvg.vue`，展示 7 天 / 14 天情绪趋势（及可选五维状态）、高频标签与周小结。
  - 关键产物：`src/shared/components/TrendLineSvg.vue`、`src/modules/butler/MoodCheckInBar.vue`、`src/modules/butler/MoodWeeklyReviewSheet.vue`。
  - 验证 / DoD：对应 `AC-13`。
- [x] **T6.3 实现透明记忆库（Memory Vault）**
  - 目标：4 分类列表筛选、展示来源与时间、手动新增/编辑/删除/清空、`自动提炼记忆` 开关（关闭后拦截 `save_memory`）。
  - 关键产物：`src/modules/memory/MemoryVaultView.vue`、`src/modules/settings/settingsStore.ts`。
  - 验证 / DoD：对应 `AC-18`。
- [x] **T6.4 实现晨晚轻触达、晚间复盘三问、静默熔断与离线简报卡片**
  - 目标：设置页独立开关与时间选择 + DND 时段与 `dndBlockAutoLlm` 熔断配置；Android 本地调度晨间/晚间通知；点击通知直达「晨间简报 / 晚间复盘」卡片（本地实时数据汇总，在线且非静默时段可选 LLM 寄语，内嵌 `EveningReviewForm.vue` 选填三问与可折叠五维状态打分，支持一键顺延未完成学习任务与 3 秒心情打卡）。
  - 关键产物：`src/modules/settings/BriefingSettingsPanel.vue`、`src/modules/butler/BriefingSheet.vue`、`src/modules/butler/EveningReviewForm.vue`。
  - 验证 / DoD：对应 `AC-19`、`AC-26`。
- [x] **T6.5 接通前三 Tab 的上下文 AI 快捷入口**
  - 目标：把 `日程提醒`（一句话设提醒）、`学习`（AI 拆解目标 / 累了重排顺延）、`备忘`（语音草稿交给管家整理 / 自动打标）接入 `butlerStore`，带入上下文并在写入后同步刷新对应 Tab 数据。
  - 关键产物：更新 `RemindersView.vue`、`StudyView.vue`、`MemosView.vue`。
  - 验证 / DoD：对应 `AC-06`、`AC-07`、`AC-09`、`AC-17`。
- [x] **T6.6 迁移 `FatFishPet` 小橘猫陪伴桌宠与中式轻养生 3 步透明推理卡片**
  - 目标：建立 `src/domain/microActions.ts`（4 项中式轻养生 + 通用放松 + 本地规则引擎 + 非医疗免责声明常量）与 `ReasoningTraceCard.vue`（感知信号 → 个性化归因 → 微行动 + `采纳 / 暂不需要` 写 `microActionLogs`）；从 `mindmate-health` 迁移改造 `FatFishPet.vue`（TS + `tokens.css` 语义色变量 + 设置页开关与 `butler_only`/`global` 范围 + 贴边收起拉环 + 情绪/台词气泡联动）。
  - 关键产物：`src/domain/microActions.ts`、`src/modules/butler/ReasoningTraceCard.vue`、`src/modules/butler/FatFishPet.vue`、`src/modules/settings/PersonaSettingsPanel.vue`。
  - 验证 / DoD：对应 `AC-24`、`AC-25`。

---

## Milestone 7：端到端联调、Android 真机测试与验收收尾

- [x] **T7.1 PC 浏览器端全量回归**
  - 目标：运行 Vitest 与 `npm run build`；在 PC 浏览器完整走查浅/深色主题、4 Tab 独立离线 CRUD、模型联调、语音/相机降级、ZIP 导出导入。
  - 验证 / DoD：对应 `AC-01`、`AC-08`、`AC-20`、`AC-21`、`AC-22`、`AC-23`。
- [ ] **T7.2 Android 真机打包与核心场景实测**
  - 目标：执行 `npx cap sync android` 并通过 Android Studio 编译安装 Debug/Release APK，在真机验证以下关键项：
    1. 锁屏状态下普通通知与强提醒精确闹钟准时到达；
    2. 手机重启后未来提醒仍正常调度；
    3. 免打扰时段内不推送晨晚简报，但强提醒闹钟正常触发；
    4. 相机拍照 / 相册选图 + 压缩存储 + 独立识图模型 OCR + 删除清理；
    5. 语音速记中文实时识别；
    6. 对话触发 Tier 1 撤销（含手动修改后冲突提示）与 Tier 2 确认拦截（含批量顺延学习任务且不污染日程）；
    7. 心理危机表达触发安全兜底且零工具调用；
    8. `FatFishPet` 小橘猫在真机触摸拖拽、贴边收起与默认 `butler_only` 下不遮挡工具操作，中式轻养生微行动卡片底部非医疗声明清晰可见。
  - 验证 / DoD：`spec.md` 第 8.2 节 `AC-01` ～ `AC-26` 全部勾选通过并记录真机机型与 Android 版本。
- [x] **T7.3 输出首版使用说明与 V2 需求池衔接**
  - 目标：在项目内补充简明 `README.md`（安装、BYOK 配置、国产 ROM 省电设置指南、备份建议），更新 `spec.md` 版本状态为 `v1.1 P0 已结项`。
  - 关键产物：`README.md`、更新后的 `spec.md`。
  - 验证 / DoD：文档与代码实现一致，无过期字段或失效链接。

---

## Milestone 8：V2.1 学习进阶（番茄钟 + 热力图 + 艾宾浩斯复习）

- [x] **T8.1 Dexie v1→v2 数据层与向后兼容备份升级**
  - 目标：新增 `FocusSession`、`ReviewItem` 实体与 Dexie v2 表；`backupService` 兼容 v1 旧备份包导入并纳入新表导出。
  - 关键产物：`src/domain/types.ts`、`src/repositories/db.ts`、`src/repositories/interfaces.ts`、`src/repositories/localRepos.ts`、`src/repositories/backupService.ts`。
- [x] **T8.2 艾宾浩斯间隔复习与热力图纯逻辑 + 单测**
  - 目标：实现 1/3/7/14 天推进/模糊重置、`12 周 × 7 天` 综合热力图网格、连续学习天数与专注时长周环比统计。
  - 关键产物：`src/modules/study/ebbinghaus.ts`、`src/modules/study/ebbinghaus.test.ts`、`src/modules/study/heatmap.ts`、`src/modules/study/heatmap.test.ts`。
- [x] **T8.3 落地 `PomodoroPanel`、`StudyHeatmapSvg` 与 `ReviewQueuePanel` 并接入管家摘要**
  - 目标：`学习` 页升级为 `目标计划 / 番茄专注 / 间隔复习` 三分段视图，任务完成后一键加入复习，今日专注时长与到期复习数注入管家 Prompt 上下文。
  - 关键产物：`src/shared/components/StudyHeatmapSvg.vue`、`src/modules/study/PomodoroPanel.vue`、`src/modules/study/ReviewQueuePanel.vue`、`src/modules/study/StudyView.vue`、`src/agent/promptBuilder.ts`。
