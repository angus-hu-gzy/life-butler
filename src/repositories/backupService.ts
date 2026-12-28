import JSZip from 'jszip';
import { z } from 'zod';
import { APP_VERSION, CURRENT_SCHEMA_VERSION, type AppSettings, type BaseEntity } from '@/domain/types';
import { db, type LifeButlerDB } from '@/repositories/db';
import { attachmentStorage as defaultAttachmentStorage } from '@/repositories/attachmentStorage';
import type { IAttachmentStorage } from '@/repositories/interfaces';

const backupCountsSchema = z.object({
  reminders: z.number().int().nonnegative(),
  studyGoals: z.number().int().nonnegative(),
  studyMilestones: z.number().int().nonnegative(),
  studyTasks: z.number().int().nonnegative(),
  focusSessions: z.number().int().nonnegative().default(0),
  reviewItems: z.number().int().nonnegative().default(0),
  memos: z.number().int().nonnegative(),
  moodEntries: z.number().int().nonnegative(),
  dailyReviews: z.number().int().nonnegative(),
  microActionLogs: z.number().int().nonnegative(),
  memoryItems: z.number().int().nonnegative(),
  chatSessions: z.number().int().nonnegative(),
  chatMessages: z.number().int().nonnegative(),
  attachments: z.number().int().nonnegative(),
});

export const backupManifestSchema = z.object({
  schemaVersion: z.number().int().min(1).max(CURRENT_SCHEMA_VERSION),
  exportedAt: z.string(),
  appVersion: z.string(),
  includesApiKeys: z.boolean(),
  counts: backupCountsSchema,
});

const baseArraySchema = z.array(z.record(z.unknown()));

export const backupDataSchema = z.object({
  reminders: baseArraySchema.default([]),
  studyGoals: baseArraySchema.default([]),
  studyMilestones: baseArraySchema.default([]),
  studyTasks: baseArraySchema.default([]),
  focusSessions: baseArraySchema.default([]),
  reviewItems: baseArraySchema.default([]),
  memos: baseArraySchema.default([]),
  moodEntries: baseArraySchema.default([]),
  dailyReviews: baseArraySchema.default([]),
  microActionLogs: baseArraySchema.default([]),
  memoryItems: baseArraySchema.default([]),
  chatSessions: baseArraySchema.default([]),
  chatMessages: baseArraySchema.default([]),
  settings: z.record(z.unknown()).nullable().optional(),
});

export type BackupManifest = z.infer<typeof backupManifestSchema>;
export type BackupData = z.infer<typeof backupDataSchema>;

export interface BackupPreview {
  manifest: BackupManifest;
  attachmentCount: number;
}

export interface ExportBackupResult {
  blob: Blob;
  bytes: Uint8Array;
  filename: string;
  manifest: BackupManifest;
}

function stripApiKeys(settings: AppSettings): AppSettings {
  return {
    ...settings,
    mainModel: { ...settings.mainModel, apiKey: '' },
    visionModel: {
      enabled: settings.visionModel.enabled,
      config: { ...settings.visionModel.config, apiKey: '' },
    },
  };
}

function mergeByUpdatedAt<T extends BaseEntity>(existing: T[], incoming: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of existing) {
    map.set(item.id, item);
  }
  for (const item of incoming) {
    const prev = map.get(item.id);
    if (!prev || (item.updatedAt ?? '') >= (prev.updatedAt ?? '')) {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values());
}

async function readZipInput(input: Blob | ArrayBuffer | Uint8Array): Promise<JSZip> {
  if (input instanceof Uint8Array || input instanceof ArrayBuffer) {
    return JSZip.loadAsync(input);
  }
  return JSZip.loadAsync(await input.arrayBuffer());
}

export function createBackupService(
  database: LifeButlerDB = db,
  storage: IAttachmentStorage = defaultAttachmentStorage,
) {
  async function exportBackup(options?: { includeApiKeys?: boolean }): Promise<ExportBackupResult> {
    const includeApiKeys = Boolean(options?.includeApiKeys);

    const [
      reminders,
      studyGoals,
      studyMilestones,
      studyTasks,
      focusSessions,
      reviewItems,
      memos,
      moodEntries,
      dailyReviews,
      microActionLogs,
      memoryItems,
      chatSessions,
      chatMessages,
      rawSettings,
    ] = await Promise.all([
      database.reminders.toArray(),
      database.studyGoals.toArray(),
      database.studyMilestones.toArray(),
      database.studyTasks.toArray(),
      database.focusSessions.toArray(),
      database.reviewItems.toArray(),
      database.memos.toArray(),
      database.moodEntries.toArray(),
      database.dailyReviews.toArray(),
      database.microActionLogs.toArray(),
      database.memoryItems.toArray(),
      database.chatSessions.toArray(),
      database.chatMessages.toArray(),
      database.settings.get('singleton'),
    ]);

    const settingsPayload = rawSettings
      ? includeApiKeys
        ? rawSettings
        : stripApiKeys(rawSettings)
      : null;

    const attachmentKeys = await storage.listKeys();
    const zip = new JSZip();
    let exportedAttachmentCount = 0;

    for (const key of attachmentKeys) {
      const att = await storage.readRawBase64(key);
      if (att && att.dataBase64) {
        zip.file(key, att.dataBase64, { base64: true });
        exportedAttachmentCount += 1;
      }
    }

    const manifest: BackupManifest = {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      appVersion: APP_VERSION,
      includesApiKeys: includeApiKeys,
      counts: {
        reminders: reminders.length,
        studyGoals: studyGoals.length,
        studyMilestones: studyMilestones.length,
        studyTasks: studyTasks.length,
        focusSessions: focusSessions.length,
        reviewItems: reviewItems.length,
        memos: memos.length,
        moodEntries: moodEntries.length,
        dailyReviews: dailyReviews.length,
        microActionLogs: microActionLogs.length,
        memoryItems: memoryItems.length,
        chatSessions: chatSessions.length,
        chatMessages: chatMessages.length,
        attachments: exportedAttachmentCount,
      },
    };

    const data = {
      reminders,
      studyGoals,
      studyMilestones,
      studyTasks,
      focusSessions,
      reviewItems,
      memos,
      moodEntries,
      dailyReviews,
      microActionLogs,
      memoryItems,
      chatSessions,
      chatMessages,
      settings: settingsPayload,
    };

    zip.file('manifest.json', JSON.stringify(manifest, null, 2));
    zip.file('data.json', JSON.stringify(data, null, 2));

    const bytes = await zip.generateAsync({ type: 'uint8array' });
    const blob = new Blob([bytes as BlobPart], { type: 'application/zip' });
    const datePart = manifest.exportedAt.slice(0, 10);
    return {
      blob,
      bytes,
      filename: `life-butler-backup-${datePart}.zip`,
      manifest,
    };
  }

  async function inspectBackup(input: Blob | ArrayBuffer | Uint8Array): Promise<BackupPreview> {
    const zip = await readZipInput(input);
    const manifestFile = zip.file('manifest.json');
    const dataFile = zip.file('data.json');
    if (!manifestFile || !dataFile) {
      throw new Error('备份包缺少 manifest.json 或 data.json');
    }

    const rawManifest = JSON.parse(await manifestFile.async('text'));
    const rawData = JSON.parse(await dataFile.async('text'));
    const manifest = backupManifestSchema.parse(rawManifest);
    backupDataSchema.parse(rawData);

    const attachmentEntries = zip.filter((relativePath, file) => {
      return !file.dir && relativePath.startsWith('attachments/');
    });

    return {
      manifest,
      attachmentCount: attachmentEntries.length,
    };
  }

  async function importBackup(
    input: Blob | ArrayBuffer | Uint8Array,
    mode: 'merge' | 'overwrite',
    onAfterImport?: () => Promise<void>,
  ): Promise<BackupManifest> {
    const zip = await readZipInput(input);
    const manifestFile = zip.file('manifest.json');
    const dataFile = zip.file('data.json');
    if (!manifestFile || !dataFile) {
      throw new Error('备份包缺少 manifest.json 或 data.json');
    }

    const manifest = backupManifestSchema.parse(JSON.parse(await manifestFile.async('text')));
    const data = backupDataSchema.parse(JSON.parse(await dataFile.async('text')));

    const existingSettings = await database.settings.get('singleton');

    await database.transaction(
      'rw',
      [
        database.reminders,
        database.studyGoals,
        database.studyMilestones,
        database.studyTasks,
        database.focusSessions,
        database.reviewItems,
        database.memos,
        database.moodEntries,
        database.dailyReviews,
        database.microActionLogs,
        database.memoryItems,
        database.chatSessions,
        database.chatMessages,
        database.settings,
      ],
      async () => {
        if (mode === 'overwrite') {
          await Promise.all([
            database.reminders.clear(),
            database.studyGoals.clear(),
            database.studyMilestones.clear(),
            database.studyTasks.clear(),
            database.focusSessions.clear(),
            database.reviewItems.clear(),
            database.memos.clear(),
            database.moodEntries.clear(),
            database.dailyReviews.clear(),
            database.microActionLogs.clear(),
            database.memoryItems.clear(),
            database.chatSessions.clear(),
            database.chatMessages.clear(),
          ]);

          await Promise.all([
            database.reminders.bulkPut(data.reminders as unknown as never[]),
            database.studyGoals.bulkPut(data.studyGoals as unknown as never[]),
            database.studyMilestones.bulkPut(data.studyMilestones as unknown as never[]),
            database.studyTasks.bulkPut(data.studyTasks as unknown as never[]),
            database.focusSessions.bulkPut(data.focusSessions as unknown as never[]),
            database.reviewItems.bulkPut(data.reviewItems as unknown as never[]),
            database.memos.bulkPut(data.memos as unknown as never[]),
            database.moodEntries.bulkPut(data.moodEntries as unknown as never[]),
            database.dailyReviews.bulkPut(data.dailyReviews as unknown as never[]),
            database.microActionLogs.bulkPut(data.microActionLogs as unknown as never[]),
            database.memoryItems.bulkPut(data.memoryItems as unknown as never[]),
            database.chatSessions.bulkPut(data.chatSessions as unknown as never[]),
            database.chatMessages.bulkPut(data.chatMessages as unknown as never[]),
          ]);
        } else {
          const [
            reminders,
            studyGoals,
            studyMilestones,
            studyTasks,
            focusSessions,
            reviewItems,
            memos,
            moodEntries,
            dailyReviews,
            microActionLogs,
            memoryItems,
            chatSessions,
            chatMessages,
          ] = await Promise.all([
            database.reminders.toArray(),
            database.studyGoals.toArray(),
            database.studyMilestones.toArray(),
            database.studyTasks.toArray(),
            database.focusSessions.toArray(),
            database.reviewItems.toArray(),
            database.memos.toArray(),
            database.moodEntries.toArray(),
            database.dailyReviews.toArray(),
            database.microActionLogs.toArray(),
            database.memoryItems.toArray(),
            database.chatSessions.toArray(),
            database.chatMessages.toArray(),
          ]);

          await Promise.all([
            database.reminders.bulkPut(
              mergeByUpdatedAt(reminders, data.reminders as unknown as BaseEntity[]) as never[],
            ),
            database.studyGoals.bulkPut(
              mergeByUpdatedAt(studyGoals, data.studyGoals as unknown as BaseEntity[]) as never[],
            ),
            database.studyMilestones.bulkPut(
              mergeByUpdatedAt(studyMilestones, data.studyMilestones as unknown as BaseEntity[]) as never[],
            ),
            database.studyTasks.bulkPut(
              mergeByUpdatedAt(studyTasks, data.studyTasks as unknown as BaseEntity[]) as never[],
            ),
            database.focusSessions.bulkPut(
              mergeByUpdatedAt(focusSessions, data.focusSessions as unknown as BaseEntity[]) as never[],
            ),
            database.reviewItems.bulkPut(
              mergeByUpdatedAt(reviewItems, data.reviewItems as unknown as BaseEntity[]) as never[],
            ),
            database.memos.bulkPut(
              mergeByUpdatedAt(memos, data.memos as unknown as BaseEntity[]) as never[],
            ),
            database.moodEntries.bulkPut(
              mergeByUpdatedAt(moodEntries, data.moodEntries as unknown as BaseEntity[]) as never[],
            ),
            database.dailyReviews.bulkPut(
              mergeByUpdatedAt(dailyReviews, data.dailyReviews as unknown as BaseEntity[]) as never[],
            ),
            database.microActionLogs.bulkPut(
              mergeByUpdatedAt(microActionLogs, data.microActionLogs as unknown as BaseEntity[]) as never[],
            ),
            database.memoryItems.bulkPut(
              mergeByUpdatedAt(memoryItems, data.memoryItems as unknown as BaseEntity[]) as never[],
            ),
            database.chatSessions.bulkPut(
              mergeByUpdatedAt(chatSessions, data.chatSessions as unknown as BaseEntity[]) as never[],
            ),
            database.chatMessages.bulkPut(
              mergeByUpdatedAt(chatMessages, data.chatMessages as unknown as BaseEntity[]) as never[],
            ),
          ]);
        }

        if (data.settings) {
          const importedSettings = data.settings as unknown as AppSettings;
          const preservedMainKey =
            manifest.includesApiKeys && importedSettings.mainModel?.apiKey
              ? importedSettings.mainModel.apiKey
              : existingSettings?.mainModel?.apiKey ?? '';
          const preservedVisionKey =
            manifest.includesApiKeys && importedSettings.visionModel?.config?.apiKey
              ? importedSettings.visionModel.config.apiKey
              : existingSettings?.visionModel?.config?.apiKey ?? '';

          await database.settings.put({
            ...importedSettings,
            id: 'singleton',
            mainModel: {
              ...importedSettings.mainModel,
              apiKey: preservedMainKey,
            },
            visionModel: {
              enabled: importedSettings.visionModel?.enabled ?? false,
              config: {
                ...importedSettings.visionModel?.config,
                apiKey: preservedVisionKey,
              },
            },
          });
        }
      },
    );

    const attachmentEntries = zip.filter((relativePath, file) => {
      return !file.dir && relativePath.startsWith('attachments/');
    });

    for (const entry of attachmentEntries) {
      const dataBase64 = await entry.async('base64');
      await storage.saveRawBase64(entry.name, 'image/jpeg', dataBase64);
    }

    if (onAfterImport) {
      await onAfterImport();
    }

    return manifest;
  }

  return { exportBackup, inspectBackup, importBackup };
}

export const backupService = createBackupService(db, defaultAttachmentStorage);
