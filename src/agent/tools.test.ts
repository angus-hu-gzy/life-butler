import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LifeButlerDB } from '@/repositories/db';
import { createLocalRepositories } from '@/repositories/localRepos';
import {
  ALL_TOOL_NAMES,
  classifyToolTier,
  executeReadTool,
  executeWriteTool,
  stripNullish,
  TOOL_SCHEMAS,
} from '@/agent/tools';
import { OPENAI_TOOL_DEFINITIONS } from '@/agent/toolDefinitions';

describe('Agent Tool Registry (19 tools)', () => {
  let database: LifeButlerDB;

  beforeEach(() => {
    database = new LifeButlerDB(`tools-test-${Date.now()}-${Math.random()}`);
  });

  afterEach(async () => {
    await database.delete();
  });

  it('registers all 19 tools consistently between Zod schemas and OpenAI definitions', () => {
    expect(ALL_TOOL_NAMES.length).toBe(19);
    const defNames = OPENAI_TOOL_DEFINITIONS.map(
      (d) => (d.function as { name: string }).name,
    );
    expect(defNames.sort()).toEqual([...ALL_TOOL_NAMES].sort());
  });

  it('classifies tiered autonomy accurately', () => {
    expect(classifyToolTier('create_reminder', { level: 'normal' })).toBe('tier1');
    expect(classifyToolTier('create_reminder', { level: 'strong' })).toBe('tier2');
    expect(classifyToolTier('update_study_task_status', { taskIds: ['a'], status: 'done' })).toBe('tier1');
    expect(
      classifyToolTier('update_study_task_status', { taskIds: ['a', 'b'], status: 'done' }),
    ).toBe('tier2');
    expect(
      classifyToolTier('update_study_task_status', { taskIds: ['a'], scheduledDate: '2026-12-30' }),
    ).toBe('tier2');
    expect(classifyToolTier('save_daily_review', {})).toBe('tier1');
    expect(classifyToolTier('recommend_micro_action', { contextTag: 'eye' })).toBe('read');
  });

  it('blocks save_memory when autoExtractMemory is false', async () => {
    const repos = createLocalRepositories(database);
    await repos.settingsRepo.save({ autoExtractMemory: false });

    const res = await executeWriteTool(
      'save_memory',
      { category: 'preference', content: '喜欢晚上学编程' },
      'tier1',
      { database, skipScheduleSync: true },
    );
    expect((res.result as { blocked?: boolean }).blocked).toBe(true);
    expect((await repos.memoryRepo.list()).length).toBe(0);
  });

  it('returns 3-step reasoning trace and non-medical disclaimer for recommend_micro_action', async () => {
    const res = await executeReadTool(
      'recommend_micro_action',
      { contextTag: 'fatigue', availableMinutes: 5 },
      { database, skipScheduleSync: true },
    );
    expect(res.reasoningTrace?.signals.length).toBeGreaterThanOrEqual(2);
    expect((res.result as { disclaimer: string }).disclaimer).toContain('不构成医疗诊断');
  });

  it('strips null optional fields, defaults level to normal, and normalizes triggerAt', () => {
    const cleaned = stripNullish({
      title: '取快递',
      triggerAt: '2026-12-29 09:00',
      note: null,
      recurrence: null,
    });
    const parsed = TOOL_SCHEMAS.create_reminder.safeParse(cleaned);
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.level).toBe('normal');
      expect(parsed.data.note).toBeUndefined();
      expect(parsed.data.triggerAt).toMatch(/^2026-12-29T/);
    }

    const bad = TOOL_SCHEMAS.create_reminder.safeParse({
      title: '无效时间测试',
      triggerAt: '明天早上',
    });
    expect(bad.success).toBe(false);
  });

  it('decouples study plans and rescheduling from reminders (zero cross-writes)', async () => {
    const repos = createLocalRepositories(database);
    const planRes = await executeWriteTool(
      'propose_study_plan',
      {
        goal: { title: '高数期末冲刺', dailyMinutes: 60 },
        milestones: [
          {
            title: '第一阶段：极限与导数',
            tasks: [
              { title: '刷极限习题 15 道', scheduledDate: '2026-12-29', estimatedMinutes: 40 },
            ],
          },
        ],
      },
      'tier2',
      { database, skipScheduleSync: true },
    );

    const tasks = await repos.studyRepo.listTasks();
    expect(tasks.length).toBe(1);
    expect((planRes.result as { createdCount: number }).createdCount).toBe(1);
    expect((await repos.reminderRepo.list()).length).toBe(0);

    const reschedRes = await executeWriteTool(
      'reschedule_study_tasks',
      {
        changes: [{ taskId: tasks[0].id, newScheduledDate: '2026-12-30' }],
        reason: '今天有点累，顺延一天',
      },
      'tier2',
      { database, skipScheduleSync: true },
    );
    expect((reschedRes.result as { updatedCount: number }).updatedCount).toBe(1);
    const updatedTask = await repos.studyRepo.getTaskById(tasks[0].id);
    expect(updatedTask?.scheduledDate).toBe('2026-12-30');
    expect((await repos.reminderRepo.list()).length).toBe(0);
  });
});
