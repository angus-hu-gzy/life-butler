import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import JSZip from 'jszip';
import { LifeButlerDB } from '@/repositories/db';
import { createLocalRepositories } from '@/repositories/localRepos';
import { WebAttachmentStorage } from '@/repositories/attachmentStorage';
import { createBackupService } from '@/repositories/backupService';

describe('backupService (ZIP + Zod)', () => {
  let dbA: LifeButlerDB;
  let dbB: LifeButlerDB;
  let storageA: WebAttachmentStorage;
  let storageB: WebAttachmentStorage;
  let reposA: ReturnType<typeof createLocalRepositories>;
  let reposB: ReturnType<typeof createLocalRepositories>;
  let backupA: ReturnType<typeof createBackupService>;
  let backupB: ReturnType<typeof createBackupService>;

  beforeEach(() => {
    const suffix = `${Date.now()}-${Math.random()}`;
    dbA = new LifeButlerDB(`backup-a-${suffix}`);
    dbB = new LifeButlerDB(`backup-b-${suffix}`);
    storageA = new WebAttachmentStorage(dbA);
    storageB = new WebAttachmentStorage(dbB);
    reposA = createLocalRepositories(dbA);
    reposB = createLocalRepositories(dbB);
    backupA = createBackupService(dbA, storageA);
    backupB = createBackupService(dbB, storageB);
  });

  afterEach(async () => {
    await dbA.delete();
    await dbB.delete();
  });

  it('strips API keys by default and preserves attachments', async () => {
    const def = await reposA.settingsRepo.get();
    await reposA.settingsRepo.save({
      mainModel: { ...def.mainModel, apiKey: 'sk-main-secret' },
      visionModel: {
        enabled: true,
        config: { ...def.visionModel.config, apiKey: 'sk-vision-secret' },
      },
    });
    await reposA.memoRepo.create({
      title: '带图备忘',
      content: '测试附件备份',
      mode: 'text',
      checklist: [],
      tags: ['备份'],
      pinned: true,
      archived: false,
      attachments: [],
      source: 'manual',
    });
    await storageA.saveRawBase64('attachments/sample.jpg', 'image/jpeg', 'aGVsbG8=');

    const exported = await backupA.exportBackup();
    expect(exported.manifest.includesApiKeys).toBe(false);
    expect(exported.manifest.counts.attachments).toBe(1);

    const zip = await JSZip.loadAsync(exported.bytes);
    const dataText = await zip.file('data.json')!.async('text');
    expect(dataText).not.toContain('sk-main-secret');
    expect(dataText).not.toContain('sk-vision-secret');

    const withKeys = await backupA.exportBackup({ includeApiKeys: true });
    expect(withKeys.manifest.includesApiKeys).toBe(true);
    const zipWithKeys = await JSZip.loadAsync(withKeys.bytes);
    const dataWithKeysText = await zipWithKeys.file('data.json')!.async('text');
    expect(dataWithKeysText).toContain('sk-main-secret');
    expect(dataWithKeysText).toContain('sk-vision-secret');
  });

  it('merges by updatedAt, keeps local API keys when stripped, and restores attachments', async () => {
    const sharedId = 'memo-shared-1';
    await dbA.memos.put({
      id: sharedId,
      userId: 'local-user',
      createdAt: '2026-12-20T00:00:00.000Z',
      updatedAt: '2026-12-28T12:00:00.000Z',
      deletedAt: null,
      title: '较新版本',
      content: '来自备份',
      mode: 'text',
      checklist: [],
      tags: [],
      pinned: false,
      archived: false,
      attachments: [],
      source: 'manual',
      searchIndexText: '较新版本 来自备份',
    });
    await storageA.saveRawBase64('attachments/img1.jpg', 'image/jpeg', 'AQID');
    await reposA.dailyReviewRepo.upsertByDate({
      date: '2026-12-28',
      qHighlight: '备份复盘记录',
      source: 'manual',
    });

    const defB = await reposB.settingsRepo.get();
    await reposB.settingsRepo.save({
      mainModel: { ...defB.mainModel, apiKey: 'sk-local-keep' },
    });
    await dbB.memos.put({
      id: sharedId,
      userId: 'local-user',
      createdAt: '2026-12-20T00:00:00.000Z',
      updatedAt: '2026-12-27T00:00:00.000Z',
      deletedAt: null,
      title: '较旧版本',
      content: '本地旧内容',
      mode: 'text',
      checklist: [],
      tags: [],
      pinned: false,
      archived: false,
      attachments: [],
      source: 'manual',
      searchIndexText: '较旧版本 本地旧内容',
    });

    const exported = await backupA.exportBackup({ includeApiKeys: false });
    const preview = await backupB.inspectBackup(exported.bytes);
    expect(preview.manifest.counts.memos).toBe(1);
    expect(preview.attachmentCount).toBe(1);

    let afterCalled = false;
    await backupB.importBackup(exported.bytes, 'merge', async () => {
      afterCalled = true;
    });

    expect(afterCalled).toBe(true);
    expect((await reposB.memoRepo.getById(sharedId))?.title).toBe('较新版本');
    expect((await reposB.settingsRepo.get()).mainModel.apiKey).toBe('sk-local-keep');
    expect((await storageB.readRawBase64('attachments/img1.jpg'))?.dataBase64).toBe('AQID');
    expect((await reposB.dailyReviewRepo.getByDate('2026-12-28'))?.qHighlight).toBe('备份复盘记录');
  });

  it('rejects malformed backup archive', async () => {
    const badZip = new JSZip();
    badZip.file('manifest.json', JSON.stringify({ schemaVersion: 999 }));
    badZip.file('data.json', JSON.stringify({}));
    const bytes = await badZip.generateAsync({ type: 'uint8array' });

    await expect(backupB.inspectBackup(bytes)).rejects.toThrow();
  });
});
