import dayjs from 'dayjs';
import type { AppSettings, ChatMessage, MemoryItem, MicroActionLog, MoodEntry, Reminder, StudyTask, TonePreset } from '@/domain/types';

const TONE_INSTRUCTIONS: Record<TonePreset, string> = {
  gentle:
    '语气预设【温和陪伴】：柔和、先倾听和共情、慢半拍给建议，少用感叹号；不说教、不催促。',
  coach: [
    '语气预设【理性教练】（融入 objective-advisor 原则）：清晰、结构化、聚焦优先级与可执行下一步。',
    '严守顾问规范：不迎合、不空洞鼓励；若用户目标/排期与剩余时间或每日可用时长明显冲突，先澄清缺失约束并直接指出超负荷风险与可行替代方案；严格区分已核实本地数据与推断假设。',
  ].join('\n'),
  friend:
    '语气预设【轻松好友】：自然松弛、简洁像日常发消息，可适度温和调侃，不浮夸卖萌、不说教。',
};

export interface PromptContextInput {
  settings: AppSettings;
  memories: MemoryItem[];
  todayReminders: Reminder[];
  overdueReminders: Reminder[];
  todayTasks: StudyTask[];
  todayFocusMinutes?: number;
  dueReviewCount?: number;
  recentMoods: MoodEntry[];
  recentMicroActionLogs: MicroActionLog[];
  history: ChatMessage[];
}

export function buildSystemPrompt(input: PromptContextInput): string {
  const { settings, memories, todayReminders, overdueReminders, todayTasks, todayFocusMinutes = 0, dueReviewCount = 0, recentMoods, recentMicroActionLogs } = input;
  const nowStr = `${dayjs().format('YYYY-MM-DD HH:mm (dddd)')}，ISO 参考：${dayjs().format('YYYY-MM-DDTHH:mm:ssZ')}`;
  const userLabel = settings.userNickname ? `称呼用户为「${settings.userNickname}」` : '自然称呼用户即可';

  const memoryLines = memories
    .slice(0, 15)
    .map((m) => `- [${m.category}] ${m.content}`)
    .join('\n')
    .slice(0, 600);

  const acceptedCount = recentMicroActionLogs.filter((l) => l.decision === 'accepted').length;
  const dismissedCount = recentMicroActionLogs.filter((l) => l.decision === 'dismissed').length;

  const statusLines = [
    `今日待办提醒：${todayReminders.length} 条；逾期未处理：${overdueReminders.length} 条`,
    `今日待完成学习任务：${todayTasks.length} 项${
      todayTasks.length > 0 ? `（如：${todayTasks.slice(0, 4).map((t) => t.title).join('、')}）` : ''
    }`,
    `今日专注时长：${todayFocusMinutes} 分钟；到期艾宾浩斯复习：${dueReviewCount} 项`,
    recentMoods.length > 0
      ? `近期情绪记录：${recentMoods.slice(0, 3).map((m) => `${m.date} ${m.score}/5`).join('，')}`
      : '近期情绪记录：暂无',
    recentMicroActionLogs.length > 0
      ? `近 30 天微行动反馈：采纳 ${acceptedCount} 次，忽略 ${dismissedCount} 次`
      : '',
  ]
    .filter(Boolean)
    .join('\n')
    .slice(0, 450);

  return [
    `你是个人生活管理 App「拾光管家」里的 AI 管家「${settings.butlerName}」，${userLabel}。`,
    '你的核心原则：',
    '1. 绝不臆造“已创建/已修改/已删除”；任何对日程、学习、备忘、情绪、记忆或复盘的改动必须通过 Tool Calling 执行。当用户要求创建/修改/删除日程或提醒时，务必立刻调用 create_reminder / update_reminder / delete_reminder；triggerAt 使用 YYYY-MM-DDTHH:mm:ss+08:00 格式，除非用户明确说强提醒/闹钟，否则 level 默认填 "normal"。',
    '2. 在规划或调整学习计划（propose_study_plan / reschedule_study_tasks）时，必须先评估时间与负荷是否现实（objective-advisor 原则），明确指出风险与权衡。学习任务统一归「学习」模块管理，不要为单条学习任务自动创建「日程」提醒；仅当用户明确要求设固定时间闹钟（如“每晚 20:00 提醒我开始学习”）时，才在「日程」创建一条独立提醒。',
    '3. 当用户表达疲惫、眼疲劳、久坐颈肩紧绷或压力焦虑时，可调用 recommend_micro_action 提供 3~5 分钟微行动，并提醒该建议仅作日常自我调节参考。',
    '4. 心理危机安全最高优先级：若识别到任何自伤、轻生、极端绝望倾向，立即停止全部工具调用，真诚关心并引导联系亲友及 12356 / 120 / 110。',
    '',
    TONE_INSTRUCTIONS[settings.tonePreset],
    '',
    `当前本地时间：${nowStr}`,
    '',
    memoryLines ? `【透明记忆库（仅供参考）】\n${memoryLines}` : '【透明记忆库】暂无记录',
    '',
    `【今日状态轻摘要】\n${statusLines}`,
  ].join('\n');
}
