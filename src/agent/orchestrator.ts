import dayjs from 'dayjs';
import { callChatCompletion, type OpenAiMessage } from '@/agent/llmClient';
import { buildSystemPrompt } from '@/agent/promptBuilder';
import { OPENAI_TOOL_DEFINITIONS } from '@/agent/toolDefinitions';
import {
  buildTier2Card,
  classifyToolTier,
  executeReadTool,
  executeWriteTool,
  isReadTool,
  stripNullish,
  TOOL_SCHEMAS,
  type ToolName,
  type ToolRuntimeContext,
} from '@/agent/tools';
import { isOverdueReminder } from '@/domain/recurrence';
import { buildCrisisResponse, detectCrisisIntent } from '@/domain/safety';
import type { ActionCard, ChatMessage, ReasoningTrace } from '@/domain/types';
import { db, type LifeButlerDB } from '@/repositories/db';
import { createLocalRepositories } from '@/repositories/localRepos';

const MAX_TOOL_ROUNDS = 4;

export interface AgentRunResult {
  content: string;
  actionCards: ActionCard[];
  reasoningTrace: ReasoningTrace | null;
  crisisFlag: boolean;
}

export async function runAgentTurn(params: {
  sessionId: string;
  userMessage: string;
  history: ChatMessage[];
  onStreamDelta?: (text: string) => void;
  ctx?: ToolRuntimeContext;
}): Promise<AgentRunResult> {
  const database: LifeButlerDB = params.ctx?.database ?? db;
  const repos = createLocalRepositories(database);
  const settings = await repos.settingsRepo.get();

  // 1. 本地心理危机预检：命中后立即短路全部工具链
  if (detectCrisisIntent(params.userMessage)) {
    const reply = buildCrisisResponse(settings.butlerName);
    params.onStreamDelta?.(reply);
    return {
      content: reply,
      actionCards: [],
      reasoningTrace: null,
      crisisFlag: true,
    };
  }

  const todayStr = dayjs().format('YYYY-MM-DD');
  const thirtyDaysAgo = dayjs().subtract(30, 'day').format('YYYY-MM-DD');

  const [memories, allReminders, allTasks, focusSessions, reviewItems, recentMoods, recentLogs] = await Promise.all([
    repos.memoryRepo.list(),
    repos.reminderRepo.list(),
    repos.studyRepo.listTasks(),
    repos.focusSessionRepo.list({ from: todayStr, to: todayStr }),
    repos.reviewItemRepo.list('active'),
    repos.moodRepo.list({ from: dayjs().subtract(7, 'day').format('YYYY-MM-DD'), to: todayStr }),
    repos.microActionLogRepo.list({ from: thirtyDaysAgo, to: todayStr }),
  ]);

  const overdueReminders = allReminders.filter((r) => isOverdueReminder(r));
  const todayReminders = allReminders.filter(
    (r) =>
      r.status !== 'done' &&
      !isOverdueReminder(r) &&
      dayjs(r.triggerAt).format('YYYY-MM-DD') === todayStr,
  );
  const todayTasks = allTasks.filter((t) => t.scheduledDate <= todayStr && t.status !== 'done');
  const todayFocusMinutes = focusSessions.reduce((sum, s) => sum + Math.max(0, s.actualMinutes), 0);
  const dueReviewCount = reviewItems.filter((r) => r.nextReviewDate <= todayStr).length;

  const systemPrompt = buildSystemPrompt({
    settings,
    memories,
    todayReminders,
    overdueReminders,
    todayTasks,
    todayFocusMinutes,
    dueReviewCount,
    recentMoods,
    recentMicroActionLogs: recentLogs,
    history: params.history,
  });

  const messages: OpenAiMessage[] = [
    { role: 'system', content: systemPrompt },
    ...params.history
      .filter((m) => m.role === 'user' || m.role === 'assistant')
      .slice(-16)
      .map((m) => ({
        role: m.role as 'user' | 'assistant',
        content: m.content,
      })),
    { role: 'user', content: params.userMessage },
  ];

  const collectedCards: ActionCard[] = [];
  let reasoningTrace: ReasoningTrace | null = null;
  let finalText = '';

  for (let round = 0; round < MAX_TOOL_ROUNDS; round += 1) {
    // 携带 tools 时统一使用非流式请求，避免兼容模型/中转流式 tool_calls 丢字段或重复拼接
    const completion = await callChatCompletion({
      endpoint: settings.mainModel,
      messages,
      tools: OPENAI_TOOL_DEFINITIONS,
      stream: false,
    });

    if (!completion.toolCalls || completion.toolCalls.length === 0) {
      finalText = completion.content;
      if (finalText) {
        params.onStreamDelta?.(finalText);
      }
      break;
    }

    messages.push({
      role: 'assistant',
      content: completion.content || null,
      tool_calls: completion.toolCalls,
    });

    for (const tc of completion.toolCalls) {
      const toolName = tc.function.name as ToolName;
      if (!(toolName in TOOL_SCHEMAS)) {
        messages.push({
          role: 'tool',
          tool_call_id: tc.id,
          content: JSON.stringify({ error: `未知工具: ${toolName}` }),
        });
        continue;
      }

      let parsedArgs: Record<string, unknown>;
      try {
        const rawParsed = JSON.parse(tc.function.arguments || '{}');
        parsedArgs = (stripNullish(rawParsed) ?? {}) as Record<string, unknown>;
      } catch {
        messages.push({
          role: 'tool',
          tool_call_id: tc.id,
          content: JSON.stringify({ error: '工具参数不是合法 JSON，请修正后重试。' }),
        });
        continue;
      }

      const schemaCheck = TOOL_SCHEMAS[toolName].safeParse(parsedArgs);
      if (!schemaCheck.success) {
        messages.push({
          role: 'tool',
          tool_call_id: tc.id,
          content: JSON.stringify({
            error: '参数校验失败',
            issues: schemaCheck.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`),
          }),
        });
        continue;
      }

      const validArgs = schemaCheck.data as Record<string, unknown>;
      const tier = classifyToolTier(toolName, validArgs);

      try {
        if (isReadTool(toolName)) {
          const readRes = await executeReadTool(toolName, validArgs, params.ctx);
          if (readRes.reasoningTrace) reasoningTrace = readRes.reasoningTrace;
          messages.push({
            role: 'tool',
            tool_call_id: tc.id,
            content: JSON.stringify(readRes.result),
          });
        } else if (tier === 'tier1') {
          const writeRes = await executeWriteTool(toolName, validArgs, 'tier1', params.ctx);
          collectedCards.push(writeRes.card);
          messages.push({
            role: 'tool',
            tool_call_id: tc.id,
            content: JSON.stringify({ status: 'executed', result: writeRes.result }),
          });
        } else {
          const pendingCard = await buildTier2Card(toolName, validArgs, params.ctx);
          collectedCards.push(pendingCard);
          messages.push({
            role: 'tool',
            tool_call_id: tc.id,
            content: JSON.stringify({
              status: 'pending_user_confirmation',
              message: '已向用户展示确认卡片，等待用户点击确认后才会写入。请先自然说明等待确认即可，不要说已完成。',
            }),
          });
        }
      } catch (err) {
        messages.push({
          role: 'tool',
          tool_call_id: tc.id,
          content: JSON.stringify({
            error: err instanceof Error ? err.message : '工具执行失败，请检查参数后重试。',
          }),
        });
      }
    }
  }

  return {
    content: finalText || (collectedCards.length > 0 ? '已为你准备好对应操作卡片。' : ''),
    actionCards: collectedCards,
    reasoningTrace,
    crisisFlag: false,
  };
}

/**
 * 撤销 Tier 1 自动执行的操作；若目标记录在写入后被用户手动编辑，返回 conflict 提示二次确认
 */
export async function undoActionCard(
  card: ActionCard,
  force = false,
  ctx: ToolRuntimeContext = {},
): Promise<{ status: 'undone' | 'conflict' | 'noop' }> {
  if (card.tier !== 'tier1' || card.status !== 'executed' || !card.undoSnapshot) {
    return { status: 'noop' };
  }

  const database = ctx.database ?? db;
  const targetIds = card.targetRef?.ids ?? [];
  const { beforeRecords, writtenAt } = card.undoSnapshot;

  const tableNameForModule = (module?: string): string | null => {
    if (module === 'reminders') return 'reminders';
    if (module === 'study') return 'studyTasks';
    if (module === 'memos') return 'memos';
    if (module === 'mood') {
      return beforeRecords[0]?.table ?? 'moodEntries';
    }
    if (module === 'memory') return 'memoryItems';
    return null;
  };

  const targetTable = beforeRecords[0]?.table ?? tableNameForModule(card.targetRef?.module);
  if (!targetTable) return { status: 'noop' };

  const table = database.table(targetTable);

  // 冲突检测：若存在目标记录且 updatedAt 明显晚于 writtenAt + 20ms，说明用户手动二次编辑过
  if (!force) {
    const writtenMs = new Date(writtenAt).getTime();
    for (const id of targetIds) {
      const current = (await table.get(id)) as { updatedAt?: string } | undefined;
      if (current?.updatedAt && new Date(current.updatedAt).getTime() > writtenMs + 20) {
        return { status: 'conflict' };
      }
    }
  }

  // 执行回滚
  const hasNullBefore = beforeRecords.every((b) => b.record === null);
  if (hasNullBefore) {
    // 原操作是新建：软删掉这些新建记录
    const now = new Date().toISOString();
    for (const id of targetIds) {
      const current = (await table.get(id)) as Record<string, unknown> | undefined;
      if (current) {
        await table.put({ ...current, deletedAt: now, updatedAt: now });
      }
    }
  } else {
    // 原操作是修改：恢复修改前快照
    for (const snap of beforeRecords) {
      if (snap.record) {
        await database.table(snap.table).put(snap.record);
      }
    }
  }

  if (card.targetRef?.module) {
    await ctx.onDataChanged?.(card.targetRef.module);
  }

  return { status: 'undone' };
}

export async function confirmTier2Card(
  card: ActionCard,
  ctx: ToolRuntimeContext = {},
): Promise<{ ok: boolean; card: ActionCard; error?: string }> {
  if (card.tier !== 'tier2' || card.status !== 'pending_confirm') {
    return { ok: false, card, error: '卡片状态不可确认' };
  }
  try {
    const res = await executeWriteTool(card.toolName as ToolName, card.args, 'tier2', ctx);
    return {
      ok: true,
      card: {
        ...card,
        status: 'confirmed',
        title: res.card.title,
        summary: res.card.summary,
        targetRef: res.card.targetRef,
      },
    };
  } catch (err) {
    return {
      ok: false,
      card: { ...card, status: 'conflict' },
      error: err instanceof Error ? err.message : '内容已变化，请刷新后再试',
    };
  }
}
