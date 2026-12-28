import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { LifeButlerDB } from '@/repositories/db';
import { buildMemoSearchIndex, createLocalRepositories } from '@/repositories/localRepos';
import { LOCAL_USER_ID } from '@/domain/types';

describe('localRepos (Dexie)', () => {
  let database: LifeButlerDB;
  let repos: ReturnType<typeof createLocalRepositories>;

  beforeEach(async () => {
    database = new LifeButlerDB(`test-repos-${Date.now()}-${Math.random()}`);
    repos = createLocalRepositories(database);
  });

  afterEach(async () => {
    await database.delete();
  });

  it('supports reminder CRUD, soft delete, and restore', async () => {
    const created = await repos.reminderRepo.create({
      title: '交实验报告',
      triggerAt: '2026-12-29T10:00:00.000Z',
      level: 'strong',
      recurrence: { type: 'none' },
      status: 'pending',
      notificationId: 1001,
      sourceType: 'manual',
    });

    expect(created.userId).toBe(LOCAL_USER_ID);
    expect((await repos.reminderRepo.list()).length).toBe(1);

    await repos.reminderRepo.softDelete(created.id);
    expect((await repos.reminderRepo.list()).length).toBe(0);
    expect((await repos.reminderRepo.list(true)).length).toBe(1);

    await repos.reminderRepo.restore(created.id);
    expect((await repos.reminderRepo.list()).length).toBe(1);
  });

  it('supports study goal -> milestone -> task hierarchy', async () => {
    const goal = await repos.studyRepo.createGoal({
      title: 'C 语言期末复习',
      startDate: '2026-12-28',
      targetDate: '2027-01-15',
      dailyMinutes: 60,
      status: 'active',
    });
    const milestone = await repos.studyRepo.createMilestone({
      goalId: goal.id,
      title: '指针与结构体',
      order: 1,
    });
    const task = await repos.studyRepo.createTask({
      goalId: goal.id,
      milestoneId: milestone.id,
      title: '练习二级指针习题',
      scheduledDate: '2026-12-29',
      estimatedMinutes: 30,
      status: 'todo',
    });

    const tasks = await repos.studyRepo.listTasks({ goalId: goal.id });
    expect(tasks.length).toBe(1);
    expect(tasks[0].id).toBe(task.id);

    const doneTask = await repos.studyRepo.updateTask(task.id, { status: 'done' });
    expect(doneTask?.status).toBe('done');
  });

  it('builds memo searchIndexText across title, content, checklist, tags, and OCR text', async () => {
    const idx = buildMemoSearchIndex({
      title: '课堂笔记',
      content: '今天讲了链表',
      checklist: [{ id: '1', text: '整理错题本', checked: false }],
      tags: ['C语言', '复习'],
      attachments: [
        {
          id: 'att-1',
          mimeType: 'image/jpeg',
          storageKey: 'attachments/att-1.jpg',
          width: 800,
          height: 600,
          sizeBytes: 1234,
          ocrText: '白板公式 malloc free',
          createdAt: '2026-12-28T00:00:00.000Z',
        },
      ],
    });
    expect(idx).toContain('课堂笔记');
    expect(idx).toContain('整理错题本');
    expect(idx).toContain('c语言');
    expect(idx).toContain('malloc free');

    const memo = await repos.memoRepo.create({
      title: '黑板快照',
      content: '考试重点',
      mode: 'mixed',
      checklist: [{ id: 'c1', text: '刷完第五章', checked: false }],
      tags: ['期末'],
      pinned: false,
      archived: false,
      attachments: [
        {
          id: 'att-2',
          mimeType: 'image/jpeg',
          storageKey: 'attachments/att-2.jpg',
          width: 100,
          height: 100,
          sizeBytes: 500,
          ocrText: 'struct typedef 考点',
          createdAt: '2026-12-28T00:00:00.000Z',
        },
      ],
      source: 'image',
    });

    const found = await repos.memoRepo.list({ query: 'typedef' });
    expect(found.map((m) => m.id)).toEqual([memo.id]);
  });

  it('upserts daily reviews, logs micro actions, and manages settings singleton', async () => {
    const r1 = await repos.dailyReviewRepo.upsertByDate({
      date: '2026-12-28',
      qHighlight: '完成了 SDD 规格书',
      source: 'manual',
    });
    const r2 = await repos.dailyReviewRepo.upsertByDate({
      date: '2026-12-28',
      qNextFocus: '启动 M0 开发',
      source: 'manual',
    });
    expect(r2.id).toBe(r1.id);
    expect(r2.qHighlight).toBe('完成了 SDD 规格书');
    expect(r2.qNextFocus).toBe('启动 M0 开发');

    await repos.microActionLogRepo.create({
      actionId: 'tcm_eye_press',
      date: '2026-12-28',
      decision: 'accepted',
      triggerContext: '晚间疲惫',
    });
    expect((await repos.microActionLogRepo.list()).length).toBe(1);

    const def = await repos.settingsRepo.get();
    expect(def.pet.scope).toBe('butler_only');
    expect(def.briefing.dndBlockAutoLlm).toBe(true);

    const updated = await repos.settingsRepo.save({
      theme: 'dark',
      mainModel: { ...def.mainModel, apiKey: 'sk-test-secret' },
    });
    expect(updated.theme).toBe('dark');
    expect((await repos.settingsRepo.get()).mainModel.apiKey).toBe('sk-test-secret');
  });
});
