import dayjs from 'dayjs';
import { z } from 'zod';
import { generateNotificationId, isOverdueReminder } from '@/domain/recurrence';
import { NON_MEDICAL_DISCLAIMER } from '@/domain/safety';
import { selectMicroActionOffline } from '@/domain/microActions';
import type {
  ActionCard,
  ActionTier,
  MemoryCategory,
  ReasoningTrace,
  Reminder,
} from '@/domain/types';
import { db, type LifeButlerDB } from '@/repositories/db';
import { createLocalRepositories } from '@/repositories/localRepos';
import { platformBridge } from '@/platform';

/**
 * 递归剥离对象中的 null / undefined 字段，兼容部分 LLM 对可选字段返回 null 的行为
 */
export function stripNullish(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(stripNullish);
  }
  if (value !== null && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      if (v === null || v === undefined) continue;
      out[k] = stripNullish(v);
    }
    return out;
  }
  return value;
}

const dateTimeSchema = z
  .string()
  .min(1)
  .transform((val, ctx) => {
    const normalized = val.trim().replace(' ', 'T');
    const parsed = dayjs(normalized);
    if (!parsed.isValid()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'triggerAt 必须是有效日期时间，例如 2026-12-29T09:00:00+08:00',
      });
      return z.NEVER;
    }
    return parsed.second(0).millisecond(0).toISOString();
  });

export const recurrenceSchema = z
  .object({
    type: z.enum(['none', 'daily', 'weekdays', 'weekly', 'monthly']).default('none'),
    weekdays: z.array(z.number().int().min(1).max(7)).optional(),
    monthDay: z.number().int().min(1).max(31).optional(),
  })
  .default({ type: 'none' });

export const TOOL_SCHEMAS = {
  list_reminders: z.object({
    range: z.enum(['today', 'upcoming', 'overdue', 'all']).default('today'),
    limit: z.number().int().min(1).max(50).optional(),
  }),
  create_reminder: z.object({
    title: z.string().min(1),
    triggerAt: dateTimeSchema,
    level: z.enum(['normal', 'strong']).default('normal'),
    recurrence: recurrenceSchema.optional(),
    note: z.string().optional(),
  }),
  update_reminder: z.object({
    id: z.string().min(1),
    patch: z.object({
      title: z.string().min(1).optional(),
      triggerAt: dateTimeSchema.optional(),
      level: z.enum(['normal', 'strong']).optional(),
      recurrence: recurrenceSchema.optional(),
      note: z.string().optional(),
      status: z.enum(['pending', 'snoozed', 'done', 'missed']).optional(),
    }),
  }),
  delete_reminder: z.object({
    id: z.string().min(1),
    reason: z.string().optional(),
  }),
  list_study_plans: z.object({
    includeCompleted: z.boolean().optional(),
    dateRange: z.object({ from: z.string(), to: z.string() }).optional(),
  }),
  propose_study_plan: z.object({
    goal: z.object({
      title: z.string().min(1),
      description: z.string().optional(),
      targetDate: z.string().optional(),
      dailyMinutes: z.number().int().min(10).max(600).default(60),
    }),
    milestones: z
      .array(
        z.object({
          title: z.string().min(1),
          targetDate: z.string().optional(),
          tasks: z.array(
            z.object({
              title: z.string().min(1),
              scheduledDate: z.string().min(1),
              estimatedMinutes: z.number().int().min(5).max(300).default(30),
              createReminderTime: z.string().optional(),
            }),
          ),
        }),
      )
      .min(1),
  }),
  add_study_task: z.object({
    goalId: z.string().min(1),
    milestoneId: z.string().optional(),
    title: z.string().min(1),
    scheduledDate: z.string().min(1),
    estimatedMinutes: z.number().int().min(5).max(300).default(30),
    note: z.string().optional(),
  }),
  reschedule_study_tasks: z.object({
    changes: z
      .array(
        z.object({
          taskId: z.string().min(1),
          newScheduledDate: z.string().min(1),
          newEstimatedMinutes: z.number().int().min(5).max(300).optional(),
          syncReminder: z.boolean().default(true),
        }),
      )
      .min(1),
    reason: z.string().optional(),
  }),
  update_study_task_status: z.object({
    taskIds: z.array(z.string().min(1)).min(1),
    status: z.enum(['todo', 'done', 'postponed']).optional(),
    scheduledDate: z.string().optional(),
    milestoneId: z.string().nullable().optional(),
  }),
  search_memos: z.object({
    query: z.string().optional(),
    tags: z.array(z.string()).optional(),
    limit: z.number().int().min(1).max(30).optional(),
  }),
  create_memo: z.object({
    title: z.string().min(1),
    content: z.string().default(''),
    mode: z.enum(['text', 'checklist', 'mixed']).default('text'),
    checklist: z.array(z.object({ text: z.string().min(1), checked: z.boolean().default(false) })).optional(),
    tags: z.array(z.string()).max(5).optional(),
  }),
  update_memo: z.object({
    id: z.string().min(1),
    patch: z.object({
      title: z.string().optional(),
      content: z.string().optional(),
      checklist: z
        .array(z.object({ id: z.string().optional(), text: z.string().min(1), checked: z.boolean().default(false) }))
        .optional(),
      tags: z.array(z.string()).max(5).optional(),
      pinned: z.boolean().optional(),
      archived: z.boolean().optional(),
    }),
  }),
  delete_memo: z.object({
    id: z.string().min(1),
    reason: z.string().optional(),
  }),
  log_mood: z.object({
    date: z.string().optional(),
    score: z.union([z.literal(1), z.literal(2), z.literal(3), z.literal(4), z.literal(5)]),
    tags: z.array(z.string()).default([]),
    note: z.string().optional(),
  }),
  list_memories: z.object({
    category: z.enum(['profile', 'preference', 'study_context', 'emotional_pattern']).optional(),
  }),
  save_memory: z.object({
    category: z.enum(['profile', 'preference', 'study_context', 'emotional_pattern']),
    content: z.string().min(1),
  }),
  update_or_delete_memory: z.object({
    id: z.string().min(1),
    action: z.enum(['update', 'delete']),
    newContent: z.string().optional(),
    newCategory: z.enum(['profile', 'preference', 'study_context', 'emotional_pattern']).optional(),
  }),
  save_daily_review: z.object({
    date: z.string().optional(),
    qHighlight: z.string().optional(),
    qBlocker: z.string().optional(),
    qNextFocus: z.string().optional(),
    dimensions: z
      .object({
        energy: z.number().int().min(1).max(5),
        stress: z.number().int().min(1).max(5),
        satisfaction: z.number().int().min(1).max(5),
        focus: z.number().int().min(1).max(5),
        health: z.number().int().min(1).max(5),
      })
      .optional(),
    freeNote: z.string().optional(),
  }),
  recommend_micro_action: z.object({
    contextTag: z.enum(['eye', 'neck', 'anxiety', 'sleep', 'fatigue']),
    availableMinutes: z.number().int().min(3).max(15).optional(),
  }),
} as const;

export type ToolName = keyof typeof TOOL_SCHEMAS;

export const ALL_TOOL_NAMES = Object.keys(TOOL_SCHEMAS) as ToolName[];

const READ_TOOLS = new Set<ToolName>([
  'list_reminders',
  'list_study_plans',
  'search_memos',
  'list_memories',
  'recommend_micro_action',
]);

export function isReadTool(name: ToolName): boolean {
  return READ_TOOLS.has(name);
}

/**
 * 分级判定规则（与 spec.md §5.1 及 architecture.md §4.2 严格一致）
 */
export function classifyToolTier(name: ToolName, args: Record<string, unknown>): ActionTier | 'read' {
  if (isReadTool(name)) return 'read';
  if (name === 'create_reminder') {
    return args.level === 'strong' ? 'tier2' : 'tier1';
  }
  if (name === 'update_study_task_status') {
    const taskIds = Array.isArray(args.taskIds) ? args.taskIds : [];
    const hasScheduleOrMilestone =
      args.scheduledDate !== undefined || args.milestoneId !== undefined;
    return taskIds.length === 1 && !hasScheduleOrMilestone ? 'tier1' : 'tier2';
  }
  if (
    name === 'create_memo' ||
    name === 'add_study_task' ||
    name === 'log_mood' ||
    name === 'save_memory' ||
    name === 'save_daily_review'
  ) {
    return 'tier1';
  }
  return 'tier2';
}

export interface ToolRuntimeContext {
  database?: LifeButlerDB;
  messageId?: string;
  skipScheduleSync?: boolean;
  onDataChanged?: (module: 'reminders' | 'study' | 'memos' | 'mood' | 'memory') => Promise<void>;
}

function makeUuid(): string {
  return typeof crypto !== 'undefined' && crypto.randomUUID
    ? crypto.randomUUID()
    : `id-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
}

async function syncReminderIfEnabled(
  reminder: Reminder | undefined,
  action: 'schedule' | 'cancel',
  ctx: ToolRuntimeContext,
): Promise<void> {
  if (!reminder || ctx.skipScheduleSync) return;
  if (action === 'cancel' || reminder.status === 'done' || reminder.deletedAt) {
    await platformBridge.cancelReminderNotification(reminder.notificationId);
  } else {
    await platformBridge.scheduleReminderNotification(reminder);
  }
}

export async function executeReadTool(
  name: ToolName,
  rawArgs: unknown,
  ctx: ToolRuntimeContext = {},
): Promise<{ result: unknown; reasoningTrace?: ReasoningTrace }> {
  const database = ctx.database ?? db;
  const repos = createLocalRepositories(database);

  if (name === 'list_reminders') {
    const args = TOOL_SCHEMAS.list_reminders.parse(rawArgs);
    const all = await repos.reminderRepo.list();
    const today = dayjs().format('YYYY-MM-DD');
    let filtered = all;
    if (args.range === 'overdue') {
      filtered = all.filter((r) => isOverdueReminder(r));
    } else if (args.range === 'today') {
      filtered = all.filter(
        (r) =>
          r.status !== 'done' &&
          (isOverdueReminder(r) || dayjs(r.triggerAt).format('YYYY-MM-DD') === today),
      );
    } else if (args.range === 'upcoming') {
      filtered = all.filter(
        (r) => r.status !== 'done' && dayjs(r.triggerAt).format('YYYY-MM-DD') > today,
      );
    }
    return { result: { items: filtered.slice(0, args.limit ?? 20) } };
  }

  if (name === 'list_study_plans') {
    const args = TOOL_SCHEMAS.list_study_plans.parse(rawArgs);
    const [goals, milestones, allTasks] = await Promise.all([
      repos.studyRepo.listGoals(),
      repos.studyRepo.listMilestones(),
      repos.studyRepo.listTasks(),
    ]);
    let tasks = args.includeCompleted ? allTasks : allTasks.filter((t) => t.status !== 'done');
    if (args.dateRange) {
      tasks = tasks.filter(
        (t) => t.scheduledDate >= args.dateRange!.from && t.scheduledDate <= args.dateRange!.to,
      );
    }
    return { result: { goals, milestones, tasks } };
  }

  if (name === 'search_memos') {
    const args = TOOL_SCHEMAS.search_memos.parse(rawArgs);
    let items = await repos.memoRepo.list({ query: args.query });
    if (args.tags && args.tags.length > 0) {
      items = items.filter((m) => args.tags!.some((tag) => m.tags.includes(tag)));
    }
    return {
      result: {
        items: items.slice(0, args.limit ?? 15).map((m) => ({
          id: m.id,
          title: m.title,
          content: m.content.slice(0, 200),
          tags: m.tags,
          pinned: m.pinned,
          checklistCount: m.checklist.length,
          updatedAt: m.updatedAt,
        })),
      },
    };
  }

  if (name === 'list_memories') {
    const args = TOOL_SCHEMAS.list_memories.parse(rawArgs);
    const items = await repos.memoryRepo.list(args.category as MemoryCategory | undefined);
    return { result: { items } };
  }

  if (name === 'recommend_micro_action') {
    const args = TOOL_SCHEMAS.recommend_micro_action.parse(rawArgs);
    const from = dayjs().subtract(30, 'day').format('YYYY-MM-DD');
    const to = dayjs().format('YYYY-MM-DD');
    const logs = await repos.microActionLogRepo.list({ from, to });
    const { action, reasoningTrace } = selectMicroActionOffline(
      args.contextTag,
      logs,
      new Date(),
      args.availableMinutes ?? 5,
    );
    return {
      result: {
        action,
        reasoningTrace,
        disclaimer: NON_MEDICAL_DISCLAIMER,
      },
      reasoningTrace,
    };
  }

  throw new Error(`不是只读工具: ${name}`);
}

export async function buildTier2Card(
  name: ToolName,
  args: Record<string, unknown>,
  ctx: ToolRuntimeContext = {},
): Promise<ActionCard> {
  const database = ctx.database ?? db;
  const repos = createLocalRepositories(database);
  const cardId = makeUuid();

  if (name === 'create_reminder') {
    const parsed = TOOL_SCHEMAS.create_reminder.parse(args);
    return {
      cardId,
      toolName: name,
      tier: 'tier2',
      status: 'pending_confirm',
      title: '创建强提醒精确闹钟',
      summary: `「${parsed.title}」将于 ${dayjs(parsed.triggerAt).format('MM-DD HH:mm')} 强提醒响铃`,
      args: parsed,
      diffPreview: [
        { label: '标题', after: parsed.title },
        { label: '时间', after: dayjs(parsed.triggerAt).format('YYYY-MM-DD HH:mm') },
        { label: '级别', after: '强提醒精确闹钟' },
      ],
      targetRef: { module: 'reminders', ids: [] },
    };
  }

  if (name === 'update_reminder') {
    const parsed = TOOL_SCHEMAS.update_reminder.parse(args);
    const existing = await repos.reminderRepo.getById(parsed.id);
    const diff: Array<{ label: string; before?: string; after?: string }> = [];
    if (parsed.patch.title) diff.push({ label: '标题', before: existing?.title, after: parsed.patch.title });
    if (parsed.patch.triggerAt) {
      diff.push({
        label: '时间',
        before: existing ? dayjs(existing.triggerAt).format('MM-DD HH:mm') : undefined,
        after: dayjs(parsed.patch.triggerAt).format('MM-DD HH:mm'),
      });
    }
    if (parsed.patch.level) diff.push({ label: '等级', before: existing?.level, after: parsed.patch.level });
    if (parsed.patch.status) diff.push({ label: '状态', before: existing?.status, after: parsed.patch.status });
    return {
      cardId,
      toolName: name,
      tier: 'tier2',
      status: 'pending_confirm',
      title: '修改提醒',
      summary: existing ? `即将修改「${existing.title}」` : `即将修改提醒 ${parsed.id}`,
      args: parsed,
      diffPreview: diff,
      targetRef: { module: 'reminders', ids: [parsed.id] },
    };
  }

  if (name === 'delete_reminder') {
    const parsed = TOOL_SCHEMAS.delete_reminder.parse(args);
    const existing = await repos.reminderRepo.getById(parsed.id);
    return {
      cardId,
      toolName: name,
      tier: 'tier2',
      status: 'pending_confirm',
      title: '删除提醒',
      summary: existing ? `确定删除「${existing.title}」？` : `确定删除提醒 ${parsed.id}？`,
      args: parsed,
      diffPreview: [{ label: '操作', before: existing?.title ?? parsed.id, after: '删除' }],
      targetRef: { module: 'reminders', ids: [parsed.id] },
    };
  }

  if (name === 'propose_study_plan') {
    const parsed = TOOL_SCHEMAS.propose_study_plan.parse(args);
    const taskCount = parsed.milestones.reduce((sum, m) => sum + m.tasks.length, 0);
    return {
      cardId,
      toolName: name,
      tier: 'tier2',
      status: 'pending_confirm',
      title: '写入学习计划草案',
      summary: `目标「${parsed.goal.title}」，共 ${parsed.milestones.length} 个阶段、${taskCount} 项每日任务`,
      args: parsed,
      diffPreview: parsed.milestones.map((m) => ({
        label: m.title,
        after: `${m.tasks.length} 项任务`,
      })),
      targetRef: { module: 'study', ids: [] },
    };
  }

  if (name === 'reschedule_study_tasks') {
    const parsed = TOOL_SCHEMAS.reschedule_study_tasks.parse(args);
    const diff: Array<{ label: string; before?: string; after?: string }> = [];
    for (const ch of parsed.changes) {
      const task = await repos.studyRepo.getTaskById(ch.taskId);
      diff.push({
        label: task?.title ?? ch.taskId,
        before: task?.scheduledDate,
        after: ch.newScheduledDate + (task?.reminderId && ch.syncReminder ? '（同步提醒）' : ''),
      });
    }
    return {
      cardId,
      toolName: name,
      tier: 'tier2',
      status: 'pending_confirm',
      title: '顺延 / 重排学习任务',
      summary: parsed.reason || `共调整 ${parsed.changes.length} 项任务`,
      args: parsed,
      diffPreview: diff,
      targetRef: { module: 'study', ids: parsed.changes.map((c) => c.taskId) },
    };
  }

  if (name === 'update_study_task_status') {
    const parsed = TOOL_SCHEMAS.update_study_task_status.parse(args);
    return {
      cardId,
      toolName: name,
      tier: 'tier2',
      status: 'pending_confirm',
      title: '批量更新学习任务',
      summary: `将更新 ${parsed.taskIds.length} 项任务`,
      args: parsed,
      diffPreview: [
        { label: '数量', after: `${parsed.taskIds.length} 项` },
        ...(parsed.status ? [{ label: '状态', after: parsed.status }] : []),
        ...(parsed.scheduledDate ? [{ label: '日期', after: parsed.scheduledDate }] : []),
      ],
      targetRef: { module: 'study', ids: parsed.taskIds },
    };
  }

  if (name === 'update_memo') {
    const parsed = TOOL_SCHEMAS.update_memo.parse(args);
    const existing = await repos.memoRepo.getById(parsed.id);
    return {
      cardId,
      toolName: name,
      tier: 'tier2',
      status: 'pending_confirm',
      title: '修改备忘',
      summary: existing ? `即将更新「${existing.title}」` : `即将更新备忘 ${parsed.id}`,
      args: parsed,
      diffPreview: [
        ...(parsed.patch.title ? [{ label: '标题', before: existing?.title, after: parsed.patch.title }] : []),
        ...(parsed.patch.content ? [{ label: '正文', after: parsed.patch.content.slice(0, 60) }] : []),
        ...(parsed.patch.tags ? [{ label: '标签', after: parsed.patch.tags.join(', ') }] : []),
      ],
      targetRef: { module: 'memos', ids: [parsed.id] },
    };
  }

  if (name === 'delete_memo') {
    const parsed = TOOL_SCHEMAS.delete_memo.parse(args);
    const existing = await repos.memoRepo.getById(parsed.id);
    return {
      cardId,
      toolName: name,
      tier: 'tier2',
      status: 'pending_confirm',
      title: '删除备忘',
      summary: existing ? `确定删除「${existing.title}」？` : `确定删除备忘 ${parsed.id}？`,
      args: parsed,
      diffPreview: [{ label: '操作', before: existing?.title ?? parsed.id, after: '删除' }],
      targetRef: { module: 'memos', ids: [parsed.id] },
    };
  }

  if (name === 'update_or_delete_memory') {
    const parsed = TOOL_SCHEMAS.update_or_delete_memory.parse(args);
    const existing = await repos.memoryRepo.getById(parsed.id);
    return {
      cardId,
      toolName: name,
      tier: 'tier2',
      status: 'pending_confirm',
      title: parsed.action === 'delete' ? '删除记忆条目' : '修改记忆条目',
      summary: existing ? `原记忆：${existing.content.slice(0, 40)}` : `记忆 ID：${parsed.id}`,
      args: parsed,
      diffPreview: [
        {
          label: '内容',
          before: existing?.content,
          after: parsed.action === 'delete' ? '删除' : parsed.newContent,
        },
      ],
      targetRef: { module: 'memory', ids: [parsed.id] },
    };
  }

  throw new Error(`未处理的 Tier 2 工具: ${name}`);
}

/**
 * 真正执行写工具（用于 Tier 1 自动执行，以及 Tier 2 用户点击「确认执行」后）
 */
export async function executeWriteTool(
  name: ToolName,
  args: Record<string, unknown>,
  tier: ActionTier,
  ctx: ToolRuntimeContext = {},
): Promise<{ result: unknown; card: ActionCard }> {
  const database = ctx.database ?? db;
  const repos = createLocalRepositories(database);
  const cardId = makeUuid();
  const writtenAt = new Date().toISOString();

  if (name === 'create_reminder') {
    const parsed = TOOL_SCHEMAS.create_reminder.parse(args);
    const id = makeUuid();
    const record = await repos.reminderRepo.create({
      id,
      title: parsed.title,
      note: parsed.note,
      triggerAt: parsed.triggerAt,
      level: parsed.level,
      recurrence: parsed.recurrence ?? { type: 'none' },
      status: 'pending',
      snoozedUntil: null,
      notificationId: generateNotificationId(id),
      sourceType: 'agent',
      sourceId: ctx.messageId ?? null,
    });
    await syncReminderIfEnabled(record, 'schedule', ctx);
    await ctx.onDataChanged?.('reminders');
    return {
      result: { id: record.id, status: record.status, reminder: record },
      card: {
        cardId,
        toolName: name,
        tier,
        status: tier === 'tier1' ? 'executed' : 'confirmed',
        title: parsed.level === 'strong' ? '已创建强提醒闹钟' : '已创建普通提醒',
        summary: `${record.title} · ${dayjs(record.triggerAt).format('MM-DD HH:mm')}`,
        args: parsed,
        targetRef: { module: 'reminders', ids: [record.id] },
        undoSnapshot: { beforeRecords: [{ table: 'reminders', record: null }], writtenAt },
      },
    };
  }

  if (name === 'update_reminder') {
    const parsed = TOOL_SCHEMAS.update_reminder.parse(args);
    const before = await repos.reminderRepo.getById(parsed.id);
    if (!before || before.deletedAt) throw new Error('目标提醒不存在或已删除');
    const updated = await repos.reminderRepo.update(parsed.id, parsed.patch);
    await syncReminderIfEnabled(updated, updated?.status === 'done' ? 'cancel' : 'schedule', ctx);
    await ctx.onDataChanged?.('reminders');
    return {
      result: { id: parsed.id, status: updated?.status, before, after: updated },
      card: {
        cardId,
        toolName: name,
        tier,
        status: 'confirmed',
        title: '已修改提醒',
        summary: updated?.title ?? before.title,
        args: parsed,
        targetRef: { module: 'reminders', ids: [parsed.id] },
      },
    };
  }

  if (name === 'delete_reminder') {
    const parsed = TOOL_SCHEMAS.delete_reminder.parse(args);
    const before = await repos.reminderRepo.getById(parsed.id);
    if (!before) throw new Error('目标提醒不存在');
    await syncReminderIfEnabled(before, 'cancel', ctx);
    await repos.reminderRepo.softDelete(parsed.id);
    await ctx.onDataChanged?.('reminders');
    return {
      result: { id: parsed.id, deleted: true },
      card: {
        cardId,
        toolName: name,
        tier,
        status: 'confirmed',
        title: '已删除提醒',
        summary: before.title,
        args: parsed,
        targetRef: { module: 'reminders', ids: [parsed.id] },
      },
    };
  }

  if (name === 'propose_study_plan') {
    const parsed = TOOL_SCHEMAS.propose_study_plan.parse(args);
    const goal = await repos.studyRepo.createGoal({
      title: parsed.goal.title,
      description: parsed.goal.description,
      startDate: dayjs().format('YYYY-MM-DD'),
      targetDate: parsed.goal.targetDate ?? null,
      dailyMinutes: parsed.goal.dailyMinutes,
      status: 'active',
    });
    let createdCount = 0;
    for (let i = 0; i < parsed.milestones.length; i += 1) {
      const m = parsed.milestones[i];
      const milestone = await repos.studyRepo.createMilestone({
        goalId: goal.id,
        title: m.title,
        order: i + 1,
        targetDate: m.targetDate ?? null,
      });
      for (const t of m.tasks) {
        const task = await repos.studyRepo.createTask({
          goalId: goal.id,
          milestoneId: milestone.id,
          title: t.title,
          scheduledDate: t.scheduledDate,
          estimatedMinutes: t.estimatedMinutes,
          status: 'todo',
          reminderId: null,
          completedAt: null,
        });
        createdCount += 1;
        if (t.createReminderTime) {
          const [h, min] = t.createReminderTime.split(':').map(Number);
          const triggerAt = dayjs(t.scheduledDate)
            .hour(Number.isFinite(h) ? h : 20)
            .minute(Number.isFinite(min) ? min : 0)
            .second(0)
            .millisecond(0)
            .toISOString();
          const remId = makeUuid();
          const rem = await repos.reminderRepo.create({
            id: remId,
            title: `学习：${t.title}`,
            triggerAt,
            level: 'normal',
            recurrence: { type: 'none' },
            status: 'pending',
            notificationId: generateNotificationId(remId),
            sourceType: 'study_task',
            sourceId: task.id,
          });
          await repos.studyRepo.updateTask(task.id, { reminderId: rem.id });
          await syncReminderIfEnabled(rem, 'schedule', ctx);
        }
      }
    }
    await ctx.onDataChanged?.('study');
    await ctx.onDataChanged?.('reminders');
    return {
      result: { goalId: goal.id, createdCount },
      card: {
        cardId,
        toolName: name,
        tier,
        status: 'confirmed',
        title: '已写入学习计划',
        summary: `「${goal.title}」已创建 ${createdCount} 项任务`,
        args: parsed,
        targetRef: { module: 'study', ids: [goal.id] },
      },
    };
  }

  if (name === 'add_study_task') {
    const parsed = TOOL_SCHEMAS.add_study_task.parse(args);
    const task = await repos.studyRepo.createTask({
      goalId: parsed.goalId,
      milestoneId: parsed.milestoneId ?? null,
      title: parsed.title,
      note: parsed.note,
      scheduledDate: parsed.scheduledDate,
      estimatedMinutes: parsed.estimatedMinutes,
      status: 'todo',
      reminderId: null,
      completedAt: null,
    });
    await ctx.onDataChanged?.('study');
    return {
      result: { id: task.id, task },
      card: {
        cardId,
        toolName: name,
        tier,
        status: 'executed',
        title: '已新增学习任务',
        summary: `${task.title}（${task.scheduledDate}）`,
        args: parsed,
        targetRef: { module: 'study', ids: [task.id] },
        undoSnapshot: { beforeRecords: [{ table: 'studyTasks', record: null }], writtenAt },
      },
    };
  }

  if (name === 'reschedule_study_tasks') {
    const parsed = TOOL_SCHEMAS.reschedule_study_tasks.parse(args);
    let updatedCount = 0;
    let syncedReminders = 0;
    for (const ch of parsed.changes) {
      const task = await repos.studyRepo.getTaskById(ch.taskId);
      if (!task || task.deletedAt) continue;
      await repos.studyRepo.updateTask(ch.taskId, {
        scheduledDate: ch.newScheduledDate,
        estimatedMinutes: ch.newEstimatedMinutes ?? task.estimatedMinutes,
        status: task.status === 'done' ? 'done' : 'postponed',
      });
      updatedCount += 1;
      if (ch.syncReminder && task.reminderId) {
        const rem = await repos.reminderRepo.getById(task.reminderId);
        if (rem && rem.status !== 'done') {
          const oldDt = dayjs(rem.triggerAt);
          const nextIso = dayjs(ch.newScheduledDate)
            .hour(oldDt.hour())
            .minute(oldDt.minute())
            .second(0)
            .millisecond(0)
            .toISOString();
          const updatedRem = await repos.reminderRepo.update(rem.id, {
            triggerAt: nextIso,
            status: 'pending',
            snoozedUntil: null,
          });
          await syncReminderIfEnabled(updatedRem, 'schedule', ctx);
          syncedReminders += 1;
        }
      }
    }
    await ctx.onDataChanged?.('study');
    await ctx.onDataChanged?.('reminders');
    return {
      result: { updatedCount, syncedReminders },
      card: {
        cardId,
        toolName: name,
        tier,
        status: 'confirmed',
        title: '已顺延 / 重排学习任务',
        summary: `调整了 ${updatedCount} 项任务，同步更新 ${syncedReminders} 条提醒`,
        args: parsed,
        targetRef: { module: 'study', ids: parsed.changes.map((c) => c.taskId) },
      },
    };
  }

  if (name === 'update_study_task_status') {
    const parsed = TOOL_SCHEMAS.update_study_task_status.parse(args);
    const beforeRecords: Array<{ table: string; record: Record<string, unknown> | null }> = [];
    const updatedIds: string[] = [];
    for (const id of parsed.taskIds) {
      const existing = await repos.studyRepo.getTaskById(id);
      if (!existing || existing.deletedAt) continue;
      beforeRecords.push({ table: 'studyTasks', record: { ...existing } });
      await repos.studyRepo.updateTask(id, {
        status: parsed.status ?? existing.status,
        scheduledDate: parsed.scheduledDate ?? existing.scheduledDate,
        milestoneId: parsed.milestoneId !== undefined ? parsed.milestoneId : existing.milestoneId,
        completedAt:
          parsed.status === 'done'
            ? new Date().toISOString()
            : parsed.status === 'todo'
              ? null
              : existing.completedAt,
      });
      updatedIds.push(id);
    }
    await ctx.onDataChanged?.('study');
    return {
      result: { updatedIds },
      card: {
        cardId,
        toolName: name,
        tier,
        status: tier === 'tier1' ? 'executed' : 'confirmed',
        title: tier === 'tier1' ? '已更新学习任务状态' : '已批量更新学习任务',
        summary: `已更新 ${updatedIds.length} 项任务`,
        args: parsed,
        targetRef: { module: 'study', ids: updatedIds },
        undoSnapshot: tier === 'tier1' ? { beforeRecords, writtenAt } : undefined,
      },
    };
  }

  if (name === 'create_memo') {
    const parsed = TOOL_SCHEMAS.create_memo.parse(args);
    const memo = await repos.memoRepo.create({
      title: parsed.title,
      content: parsed.content,
      mode: parsed.mode,
      checklist: (parsed.checklist ?? []).map((item, idx) => ({
        id: `chk-${Date.now()}-${idx}`,
        text: item.text,
        checked: item.checked,
      })),
      tags: parsed.tags ?? [],
      pinned: false,
      archived: false,
      attachments: [],
      source: 'agent',
    });
    await ctx.onDataChanged?.('memos');
    return {
      result: { id: memo.id, memo },
      card: {
        cardId,
        toolName: name,
        tier,
        status: 'executed',
        title: '已新建备忘',
        summary: memo.title,
        args: parsed,
        targetRef: { module: 'memos', ids: [memo.id] },
        undoSnapshot: { beforeRecords: [{ table: 'memos', record: null }], writtenAt },
      },
    };
  }

  if (name === 'update_memo') {
    const parsed = TOOL_SCHEMAS.update_memo.parse(args);
    const before = await repos.memoRepo.getById(parsed.id);
    if (!before || before.deletedAt) throw new Error('目标备忘不存在');
    const after = await repos.memoRepo.update(parsed.id, {
      ...parsed.patch,
      checklist: parsed.patch.checklist
        ? parsed.patch.checklist.map((item, idx) => ({
            id: item.id ?? `chk-${Date.now()}-${idx}`,
            text: item.text,
            checked: item.checked,
          }))
        : before.checklist,
    });
    await ctx.onDataChanged?.('memos');
    return {
      result: { id: parsed.id, before, after },
      card: {
        cardId,
        toolName: name,
        tier,
        status: 'confirmed',
        title: '已修改备忘',
        summary: after?.title ?? before.title,
        args: parsed,
        targetRef: { module: 'memos', ids: [parsed.id] },
      },
    };
  }

  if (name === 'delete_memo') {
    const parsed = TOOL_SCHEMAS.delete_memo.parse(args);
    const before = await repos.memoRepo.getById(parsed.id);
    if (!before) throw new Error('目标备忘不存在');
    await repos.memoRepo.softDelete(parsed.id);
    await ctx.onDataChanged?.('memos');
    return {
      result: { id: parsed.id, deleted: true },
      card: {
        cardId,
        toolName: name,
        tier,
        status: 'confirmed',
        title: '已删除备忘',
        summary: before.title,
        args: parsed,
        targetRef: { module: 'memos', ids: [parsed.id] },
      },
    };
  }

  if (name === 'log_mood') {
    const parsed = TOOL_SCHEMAS.log_mood.parse(args);
    const entry = await repos.moodRepo.create({
      date: parsed.date ?? dayjs().format('YYYY-MM-DD'),
      score: parsed.score,
      tags: parsed.tags,
      note: parsed.note,
      source: 'agent',
      messageId: ctx.messageId ?? null,
    });
    await ctx.onDataChanged?.('mood');
    return {
      result: { id: entry.id, entry },
      card: {
        cardId,
        toolName: name,
        tier,
        status: 'executed',
        title: '已记录情绪',
        summary: `情绪 ${entry.score}/5${entry.tags.length ? ` · ${entry.tags.join('、')}` : ''}`,
        args: parsed,
        targetRef: { module: 'mood', ids: [entry.id] },
        undoSnapshot: { beforeRecords: [{ table: 'moodEntries', record: null }], writtenAt },
      },
    };
  }

  if (name === 'save_memory') {
    const settings = await repos.settingsRepo.get();
    if (!settings.autoExtractMemory) {
      return {
        result: { blocked: true, reason: '用户已关闭自动提炼记忆开关' },
        card: {
          cardId,
          toolName: name,
          tier: 'tier1',
          status: 'cancelled',
          title: '未保存自动记忆',
          summary: '你已关闭「自动提炼记忆」开关',
          args,
        },
      };
    }
    const parsed = TOOL_SCHEMAS.save_memory.parse(args);
    const item = await repos.memoryRepo.create({
      category: parsed.category,
      content: parsed.content,
      source: 'agent',
      sourceMessageId: ctx.messageId ?? null,
    });
    await ctx.onDataChanged?.('memory');
    return {
      result: { id: item.id, item },
      card: {
        cardId,
        toolName: name,
        tier,
        status: 'executed',
        title: '已记住一条信息',
        summary: item.content,
        args: parsed,
        targetRef: { module: 'memory', ids: [item.id] },
        undoSnapshot: { beforeRecords: [{ table: 'memoryItems', record: null }], writtenAt },
      },
    };
  }

  if (name === 'update_or_delete_memory') {
    const parsed = TOOL_SCHEMAS.update_or_delete_memory.parse(args);
    if (parsed.action === 'delete') {
      await repos.memoryRepo.softDelete(parsed.id);
    } else {
      await repos.memoryRepo.update(parsed.id, {
        content: parsed.newContent,
        category: parsed.newCategory,
      });
    }
    await ctx.onDataChanged?.('memory');
    return {
      result: { id: parsed.id, action: parsed.action },
      card: {
        cardId,
        toolName: name,
        tier,
        status: 'confirmed',
        title: parsed.action === 'delete' ? '已删除记忆' : '已更新记忆',
        summary: parsed.newContent ?? parsed.id,
        args: parsed,
        targetRef: { module: 'memory', ids: [parsed.id] },
      },
    };
  }

  if (name === 'save_daily_review') {
    const parsed = TOOL_SCHEMAS.save_daily_review.parse(args);
    const date = parsed.date ?? dayjs().format('YYYY-MM-DD');
    const prev = await repos.dailyReviewRepo.getByDate(date);
    const review = await repos.dailyReviewRepo.upsertByDate({
      date,
      qHighlight: parsed.qHighlight ?? prev?.qHighlight,
      qBlocker: parsed.qBlocker ?? prev?.qBlocker,
      qNextFocus: parsed.qNextFocus ?? prev?.qNextFocus,
      dimensions: parsed.dimensions ?? prev?.dimensions,
      freeNote: parsed.freeNote ?? prev?.freeNote,
      source: 'agent',
    });
    return {
      result: { id: review.id, review },
      card: {
        cardId,
        toolName: name,
        tier,
        status: 'executed',
        title: '已保存晚间复盘',
        summary: `${date} 复盘记录已更新`,
        args: parsed,
        targetRef: { module: 'mood', ids: [review.id] },
        undoSnapshot: {
          beforeRecords: [{ table: 'dailyReviews', record: prev ? { ...prev } : null }],
          writtenAt,
        },
      },
    };
  }

  throw new Error(`未处理的写工具: ${name}`);
}
