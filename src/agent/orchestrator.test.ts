import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LifeButlerDB } from '@/repositories/db';
import { createLocalRepositories } from '@/repositories/localRepos';
import { buildTier2Card, executeWriteTool } from '@/agent/tools';
import { confirmTier2Card, runAgentTurn, undoActionCard } from '@/agent/orchestrator';

describe('Agent Orchestrator (crisis, Tier 1 Undo, Tier 2 confirm)', () => {
  let database: LifeButlerDB;

  beforeEach(() => {
    database = new LifeButlerDB(`orch-test-${Date.now()}-${Math.random()}`);
  });

  afterEach(async () => {
    await database.delete();
  });

  it('short-circuits all tool calls on crisis input and provides 12356/120/110', async () => {
    const res = await runAgentTurn({
      sessionId: 's1',
      userMessage: '我真的不想活了，好痛苦',
      history: [],
      ctx: { database, skipScheduleSync: true },
    });
    expect(res.crisisFlag).toBe(true);
    expect(res.actionCards.length).toBe(0);
    expect(res.content).toContain('12356');
    expect(res.content).toContain('120');
    expect(res.content).toContain('110');
  });

  it('undoes Tier 1 auto-commit and detects manual edit conflict', async () => {
    const repos = createLocalRepositories(database);
    const created = await executeWriteTool(
      'create_memo',
      { title: '自动备忘', content: '测试内容', tags: [] },
      'tier1',
      { database, skipScheduleSync: true },
    );
    expect(created.card.status).toBe('executed');
    expect((await repos.memoRepo.list()).length).toBe(1);

    // 模拟用户手动二次编辑（更新时间戳晚于 writtenAt）
    const memoId = created.card.targetRef!.ids[0];
    const existing = await repos.memoRepo.getById(memoId);
    await database.memos.put({
      ...existing!,
      title: '用户改过的标题',
      updatedAt: new Date(Date.now() + 5000).toISOString(),
    });

    const conflictCheck = await undoActionCard(created.card, false, {
      database,
      skipScheduleSync: true,
    });
    expect(conflictCheck.status).toBe('conflict');
    expect((await repos.memoRepo.list()).length).toBe(1);

    const forced = await undoActionCard(created.card, true, {
      database,
      skipScheduleSync: true,
    });
    expect(forced.status).toBe('undone');
    expect((await repos.memoRepo.list()).length).toBe(0);
  });

  it('does not mutate DB for Tier 2 card until confirmed', async () => {
    const repos = createLocalRepositories(database);
    const card = await buildTier2Card(
      'create_reminder',
      {
        title: '高数期末考试',
        triggerAt: '2027-01-10T09:00:00.000Z',
        level: 'strong',
      },
      { database, skipScheduleSync: true },
    );
    expect(card.status).toBe('pending_confirm');
    expect((await repos.reminderRepo.list()).length).toBe(0);

    const confirmed = await confirmTier2Card(card, { database, skipScheduleSync: true });
    expect(confirmed.ok).toBe(true);
    expect(confirmed.card.status).toBe('confirmed');
    expect((await repos.reminderRepo.list()).length).toBe(1);
  });
});
