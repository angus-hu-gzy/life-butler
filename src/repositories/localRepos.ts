import {
  LOCAL_USER_ID,
  createDefaultSettings,
  type AppSettings,
  type BaseEntity,
  type ChatMessage,
  type ChatSession,
  type DailyReview,
  type FocusSession,
  type Memo,
  type MemoryCategory,
  type MemoryItem,
  type MicroActionLog,
  type MoodEntry,
  type Reminder,
  type ReviewItem,
  type StudyGoal,
  type StudyMilestone,
  type StudyTask,
} from '@/domain/types';
import { db, type LifeButlerDB } from '@/repositories/db';
import type {
  IChatRepo,
  IDailyReviewRepo,
  IFocusSessionRepo,
  IMemoRepo,
  IMemoryRepo,
  IMicroActionLogRepo,
  IMoodRepo,
  IReminderRepo,
  IReviewItemRepo,
  ISettingsRepo,
  IStudyRepo,
  NewEntityInput,
} from '@/repositories/interfaces';

function nowIso(): string {
  return new Date().toISOString();
}

function makeId(provided?: string): string {
  if (provided) return provided;
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(16).slice(2, 10)}`;
}

function initBase(providedId?: string): BaseEntity {
  const ts = nowIso();
  return {
    id: makeId(providedId),
    userId: LOCAL_USER_ID,
    createdAt: ts,
    updatedAt: ts,
    deletedAt: null,
  };
}

export function buildMemoSearchIndex(
  memo: Pick<Memo, 'title' | 'content' | 'checklist' | 'tags' | 'attachments'>,
): string {
  const parts: string[] = [
    memo.title ?? '',
    memo.content ?? '',
    ...(memo.checklist ?? []).map((item) => item.text ?? ''),
    ...(memo.tags ?? []),
    ...(memo.attachments ?? []).flatMap((att) => [att.ocrText ?? '', att.extractedSummary ?? '']),
  ];
  return parts.join(' ').trim().toLowerCase();
}

function isNotDeleted(item: BaseEntity): boolean {
  return !item.deletedAt;
}

export function createLocalRepositories(database: LifeButlerDB = db) {
  const reminderRepo: IReminderRepo = {
    async list(includeDeleted = false): Promise<Reminder[]> {
      const items = await database.reminders.toArray();
      return (includeDeleted ? items : items.filter(isNotDeleted)).sort((a, b) =>
        a.triggerAt.localeCompare(b.triggerAt),
      );
    },
    async getById(id: string): Promise<Reminder | undefined> {
      return database.reminders.get(id);
    },
    async create(input: NewEntityInput<Reminder>): Promise<Reminder> {
      const record: Reminder = { ...initBase(input.id), ...input };
      await database.reminders.put(record);
      return record;
    },
    async update(id, patch): Promise<Reminder | undefined> {
      const existing = await database.reminders.get(id);
      if (!existing) return undefined;
      const updated: Reminder = { ...existing, ...patch, updatedAt: nowIso() };
      await database.reminders.put(updated);
      return updated;
    },
    async softDelete(id: string): Promise<boolean> {
      const existing = await database.reminders.get(id);
      if (!existing || existing.deletedAt) return false;
      const ts = nowIso();
      await database.reminders.put({ ...existing, deletedAt: ts, updatedAt: ts });
      return true;
    },
    async restore(id: string): Promise<Reminder | undefined> {
      const existing = await database.reminders.get(id);
      if (!existing) return undefined;
      const restored: Reminder = { ...existing, deletedAt: null, updatedAt: nowIso() };
      await database.reminders.put(restored);
      return restored;
    },
  };

  const studyRepo: IStudyRepo = {
    async listGoals(includeDeleted = false): Promise<StudyGoal[]> {
      const items = await database.studyGoals.toArray();
      return (includeDeleted ? items : items.filter(isNotDeleted)).sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt),
      );
    },
    async getGoalById(id: string): Promise<StudyGoal | undefined> {
      return database.studyGoals.get(id);
    },
    async createGoal(input: NewEntityInput<StudyGoal>): Promise<StudyGoal> {
      const record: StudyGoal = { ...initBase(input.id), ...input };
      await database.studyGoals.put(record);
      return record;
    },
    async updateGoal(id, patch): Promise<StudyGoal | undefined> {
      const existing = await database.studyGoals.get(id);
      if (!existing) return undefined;
      const updated: StudyGoal = { ...existing, ...patch, updatedAt: nowIso() };
      await database.studyGoals.put(updated);
      return updated;
    },
    async softDeleteGoal(id: string): Promise<boolean> {
      const existing = await database.studyGoals.get(id);
      if (!existing || existing.deletedAt) return false;
      const ts = nowIso();
      await database.studyGoals.put({ ...existing, deletedAt: ts, updatedAt: ts });
      return true;
    },

    async listMilestones(goalId?: string, includeDeleted = false): Promise<StudyMilestone[]> {
      const items = goalId
        ? await database.studyMilestones.where('goalId').equals(goalId).toArray()
        : await database.studyMilestones.toArray();
      return (includeDeleted ? items : items.filter(isNotDeleted)).sort((a, b) => a.order - b.order);
    },
    async createMilestone(input: NewEntityInput<StudyMilestone>): Promise<StudyMilestone> {
      const record: StudyMilestone = { ...initBase(input.id), ...input };
      await database.studyMilestones.put(record);
      return record;
    },
    async updateMilestone(id, patch): Promise<StudyMilestone | undefined> {
      const existing = await database.studyMilestones.get(id);
      if (!existing) return undefined;
      const updated: StudyMilestone = { ...existing, ...patch, updatedAt: nowIso() };
      await database.studyMilestones.put(updated);
      return updated;
    },
    async softDeleteMilestone(id: string): Promise<boolean> {
      const existing = await database.studyMilestones.get(id);
      if (!existing || existing.deletedAt) return false;
      const ts = nowIso();
      await database.studyMilestones.put({ ...existing, deletedAt: ts, updatedAt: ts });
      return true;
    },

    async listTasks(filter, includeDeleted = false): Promise<StudyTask[]> {
      let items = await database.studyTasks.toArray();
      if (!includeDeleted) items = items.filter(isNotDeleted);
      if (filter?.goalId) items = items.filter((t) => t.goalId === filter.goalId);
      if (filter?.milestoneId) items = items.filter((t) => t.milestoneId === filter.milestoneId);
      if (filter?.scheduledDate) items = items.filter((t) => t.scheduledDate === filter.scheduledDate);
      return items.sort((a, b) => a.scheduledDate.localeCompare(b.scheduledDate));
    },
    async getTaskById(id: string): Promise<StudyTask | undefined> {
      return database.studyTasks.get(id);
    },
    async createTask(input: NewEntityInput<StudyTask>): Promise<StudyTask> {
      const record: StudyTask = { ...initBase(input.id), ...input };
      await database.studyTasks.put(record);
      return record;
    },
    async updateTask(id, patch): Promise<StudyTask | undefined> {
      const existing = await database.studyTasks.get(id);
      if (!existing) return undefined;
      const updated: StudyTask = { ...existing, ...patch, updatedAt: nowIso() };
      await database.studyTasks.put(updated);
      return updated;
    },
    async softDeleteTask(id: string): Promise<boolean> {
      const existing = await database.studyTasks.get(id);
      if (!existing || existing.deletedAt) return false;
      const ts = nowIso();
      await database.studyTasks.put({ ...existing, deletedAt: ts, updatedAt: ts });
      return true;
    },
    async restoreTask(id: string): Promise<StudyTask | undefined> {
      const existing = await database.studyTasks.get(id);
      if (!existing) return undefined;
      const restored: StudyTask = { ...existing, deletedAt: null, updatedAt: nowIso() };
      await database.studyTasks.put(restored);
      return restored;
    },
  };

  const memoRepo: IMemoRepo = {
    async list(options): Promise<Memo[]> {
      let items = await database.memos.toArray();
      if (!options?.includeDeleted) items = items.filter(isNotDeleted);
      if (!options?.includeArchived) items = items.filter((m) => !m.archived);
      if (options?.tag) {
        const tag = options.tag;
        items = items.filter((m) => m.tags.includes(tag));
      }
      if (options?.query?.trim()) {
        const q = options.query.trim().toLowerCase();
        items = items.filter((m) => m.searchIndexText.includes(q));
      }
      return items.sort((a, b) => {
        if (a.pinned !== b.pinned) return a.pinned ? -1 : 1;
        return b.updatedAt.localeCompare(a.updatedAt);
      });
    },
    async getById(id: string): Promise<Memo | undefined> {
      return database.memos.get(id);
    },
    async create(input): Promise<Memo> {
      const record: Memo = {
        ...initBase(input.id),
        ...input,
        searchIndexText: buildMemoSearchIndex(input),
      };
      await database.memos.put(record);
      return record;
    },
    async update(id, patch): Promise<Memo | undefined> {
      const existing = await database.memos.get(id);
      if (!existing) return undefined;
      const merged = { ...existing, ...patch, updatedAt: nowIso() };
      const updated: Memo = {
        ...merged,
        searchIndexText: buildMemoSearchIndex(merged),
      };
      await database.memos.put(updated);
      return updated;
    },
    async softDelete(id: string): Promise<boolean> {
      const existing = await database.memos.get(id);
      if (!existing || existing.deletedAt) return false;
      const ts = nowIso();
      await database.memos.put({ ...existing, deletedAt: ts, updatedAt: ts });
      return true;
    },
    async restore(id: string): Promise<Memo | undefined> {
      const existing = await database.memos.get(id);
      if (!existing) return undefined;
      const restored: Memo = { ...existing, deletedAt: null, updatedAt: nowIso() };
      await database.memos.put(restored);
      return restored;
    },
  };

  const moodRepo: IMoodRepo = {
    async list(dateRange): Promise<MoodEntry[]> {
      let items = (await database.moodEntries.toArray()).filter(isNotDeleted);
      if (dateRange) {
        items = items.filter((e) => e.date >= dateRange.from && e.date <= dateRange.to);
      }
      return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async getById(id: string): Promise<MoodEntry | undefined> {
      return database.moodEntries.get(id);
    },
    async create(input: NewEntityInput<MoodEntry>): Promise<MoodEntry> {
      const record: MoodEntry = { ...initBase(input.id), ...input };
      await database.moodEntries.put(record);
      return record;
    },
    async update(id, patch): Promise<MoodEntry | undefined> {
      const existing = await database.moodEntries.get(id);
      if (!existing) return undefined;
      const updated: MoodEntry = { ...existing, ...patch, updatedAt: nowIso() };
      await database.moodEntries.put(updated);
      return updated;
    },
    async softDelete(id: string): Promise<boolean> {
      const existing = await database.moodEntries.get(id);
      if (!existing || existing.deletedAt) return false;
      const ts = nowIso();
      await database.moodEntries.put({ ...existing, deletedAt: ts, updatedAt: ts });
      return true;
    },
    async restore(id: string): Promise<MoodEntry | undefined> {
      const existing = await database.moodEntries.get(id);
      if (!existing) return undefined;
      const restored: MoodEntry = { ...existing, deletedAt: null, updatedAt: nowIso() };
      await database.moodEntries.put(restored);
      return restored;
    },
  };

  const dailyReviewRepo: IDailyReviewRepo = {
    async list(dateRange): Promise<DailyReview[]> {
      let items = (await database.dailyReviews.toArray()).filter(isNotDeleted);
      if (dateRange) {
        items = items.filter((r) => r.date >= dateRange.from && r.date <= dateRange.to);
      }
      return items.sort((a, b) => b.date.localeCompare(a.date));
    },
    async getByDate(date: string): Promise<DailyReview | undefined> {
      const items = await database.dailyReviews.where('date').equals(date).toArray();
      return items.find(isNotDeleted);
    },
    async upsertByDate(input: NewEntityInput<DailyReview>): Promise<DailyReview> {
      const existing = await this.getByDate(input.date);
      if (existing) {
        const updated: DailyReview = {
          ...existing,
          ...input,
          id: existing.id,
          updatedAt: nowIso(),
        };
        await database.dailyReviews.put(updated);
        return updated;
      }
      const record: DailyReview = { ...initBase(input.id), ...input };
      await database.dailyReviews.put(record);
      return record;
    },
    async softDelete(id: string): Promise<boolean> {
      const existing = await database.dailyReviews.get(id);
      if (!existing || existing.deletedAt) return false;
      const ts = nowIso();
      await database.dailyReviews.put({ ...existing, deletedAt: ts, updatedAt: ts });
      return true;
    },
    async restore(id: string): Promise<DailyReview | undefined> {
      const existing = await database.dailyReviews.get(id);
      if (!existing) return undefined;
      const restored: DailyReview = { ...existing, deletedAt: null, updatedAt: nowIso() };
      await database.dailyReviews.put(restored);
      return restored;
    },
  };

  const microActionLogRepo: IMicroActionLogRepo = {
    async list(dateRange): Promise<MicroActionLog[]> {
      let items = (await database.microActionLogs.toArray()).filter(isNotDeleted);
      if (dateRange) {
        items = items.filter((l) => l.date >= dateRange.from && l.date <= dateRange.to);
      }
      return items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    },
    async create(input: NewEntityInput<MicroActionLog>): Promise<MicroActionLog> {
      const record: MicroActionLog = { ...initBase(input.id), ...input };
      await database.microActionLogs.put(record);
      return record;
    },
  };

  const memoryRepo: IMemoryRepo = {
    async list(category?: MemoryCategory): Promise<MemoryItem[]> {
      let items = (await database.memoryItems.toArray()).filter(isNotDeleted);
      if (category) items = items.filter((m) => m.category === category);
      return items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    },
    async getById(id: string): Promise<MemoryItem | undefined> {
      return database.memoryItems.get(id);
    },
    async create(input: NewEntityInput<MemoryItem>): Promise<MemoryItem> {
      const record: MemoryItem = { ...initBase(input.id), ...input };
      await database.memoryItems.put(record);
      return record;
    },
    async update(id, patch): Promise<MemoryItem | undefined> {
      const existing = await database.memoryItems.get(id);
      if (!existing) return undefined;
      const updated: MemoryItem = { ...existing, ...patch, updatedAt: nowIso() };
      await database.memoryItems.put(updated);
      return updated;
    },
    async softDelete(id: string): Promise<boolean> {
      const existing = await database.memoryItems.get(id);
      if (!existing || existing.deletedAt) return false;
      const ts = nowIso();
      await database.memoryItems.put({ ...existing, deletedAt: ts, updatedAt: ts });
      return true;
    },
    async restore(id: string): Promise<MemoryItem | undefined> {
      const existing = await database.memoryItems.get(id);
      if (!existing) return undefined;
      const restored: MemoryItem = { ...existing, deletedAt: null, updatedAt: nowIso() };
      await database.memoryItems.put(restored);
      return restored;
    },
    async clearAll(): Promise<void> {
      await database.memoryItems.clear();
    },
  };

  const chatRepo: IChatRepo = {
    async listSessions(): Promise<ChatSession[]> {
      return (await database.chatSessions.toArray())
        .filter(isNotDeleted)
        .sort((a, b) => b.lastMessageAt.localeCompare(a.lastMessageAt));
    },
    async createSession(title = '日常对话'): Promise<ChatSession> {
      const base = initBase();
      const record: ChatSession = { ...base, title, lastMessageAt: base.createdAt };
      await database.chatSessions.put(record);
      return record;
    },
    async listMessages(sessionId: string): Promise<ChatMessage[]> {
      return (await database.chatMessages.where('sessionId').equals(sessionId).toArray())
        .filter(isNotDeleted)
        .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    },
    async addMessage(input: NewEntityInput<ChatMessage>): Promise<ChatMessage> {
      const record: ChatMessage = { ...initBase(input.id), ...input };
      await database.chatMessages.put(record);
      const session = await database.chatSessions.get(input.sessionId);
      if (session) {
        await database.chatSessions.put({
          ...session,
          lastMessageAt: record.createdAt,
          updatedAt: record.createdAt,
        });
      }
      return record;
    },
    async updateMessage(id, patch): Promise<ChatMessage | undefined> {
      const existing = await database.chatMessages.get(id);
      if (!existing) return undefined;
      const updated: ChatMessage = { ...existing, ...patch, updatedAt: nowIso() };
      await database.chatMessages.put(updated);
      return updated;
    },
  };

  const settingsRepo: ISettingsRepo = {
    async get(): Promise<AppSettings> {
      const existing = await database.settings.get('singleton');
      if (existing) {
        const defaults = createDefaultSettings();
        return {
          ...defaults,
          ...existing,
          mainModel: { ...defaults.mainModel, ...existing.mainModel },
          visionModel: {
            enabled: existing.visionModel?.enabled ?? defaults.visionModel.enabled,
            config: { ...defaults.visionModel.config, ...existing.visionModel?.config },
          },
          pet: { ...defaults.pet, ...existing.pet },
          briefing: { ...defaults.briefing, ...existing.briefing },
        };
      }
      return createDefaultSettings();
    },
    async save(patch: Partial<AppSettings>): Promise<AppSettings> {
      const current = await this.get();
      const merged: AppSettings = {
        ...current,
        ...patch,
        id: 'singleton',
        mainModel: patch.mainModel ? { ...current.mainModel, ...patch.mainModel } : current.mainModel,
        visionModel: patch.visionModel
          ? {
              enabled: patch.visionModel.enabled ?? current.visionModel.enabled,
              config: { ...current.visionModel.config, ...patch.visionModel.config },
            }
          : current.visionModel,
        pet: patch.pet ? { ...current.pet, ...patch.pet } : current.pet,
        briefing: patch.briefing ? { ...current.briefing, ...patch.briefing } : current.briefing,
      };
      await database.settings.put(merged);
      return merged;
    },
  };

  const focusSessionRepo: IFocusSessionRepo = {
    async list(dateRange): Promise<FocusSession[]> {
      let items = (await database.focusSessions.toArray()).filter(isNotDeleted);
      if (dateRange) {
        items = items.filter((s) => s.date >= dateRange.from && s.date <= dateRange.to);
      }
      return items.sort((a, b) => b.endedAt.localeCompare(a.endedAt));
    },
    async create(input: NewEntityInput<FocusSession>): Promise<FocusSession> {
      const record: FocusSession = { ...initBase(input.id), ...input };
      await database.focusSessions.put(record);
      return record;
    },
    async softDelete(id: string): Promise<boolean> {
      const existing = await database.focusSessions.get(id);
      if (!existing || existing.deletedAt) return false;
      const ts = nowIso();
      await database.focusSessions.put({ ...existing, deletedAt: ts, updatedAt: ts });
      return true;
    },
  };

  const reviewItemRepo: IReviewItemRepo = {
    async list(status): Promise<ReviewItem[]> {
      let items = (await database.reviewItems.toArray()).filter(isNotDeleted);
      if (status) items = items.filter((r) => r.status === status);
      return items.sort((a, b) => a.nextReviewDate.localeCompare(b.nextReviewDate));
    },
    async getById(id: string): Promise<ReviewItem | undefined> {
      return database.reviewItems.get(id);
    },
    async findBySourceTaskId(sourceTaskId: string): Promise<ReviewItem | undefined> {
      const items = await database.reviewItems.where('sourceTaskId').equals(sourceTaskId).toArray();
      return items.find(isNotDeleted);
    },
    async create(input: NewEntityInput<ReviewItem>): Promise<ReviewItem> {
      const record: ReviewItem = { ...initBase(input.id), ...input };
      await database.reviewItems.put(record);
      return record;
    },
    async update(id, patch): Promise<ReviewItem | undefined> {
      const existing = await database.reviewItems.get(id);
      if (!existing) return undefined;
      const updated: ReviewItem = { ...existing, ...patch, updatedAt: nowIso() };
      await database.reviewItems.put(updated);
      return updated;
    },
    async softDelete(id: string): Promise<boolean> {
      const existing = await database.reviewItems.get(id);
      if (!existing || existing.deletedAt) return false;
      const ts = nowIso();
      await database.reviewItems.put({ ...existing, deletedAt: ts, updatedAt: ts });
      return true;
    },
  };

  return {
    reminderRepo,
    studyRepo,
    focusSessionRepo,
    reviewItemRepo,
    memoRepo,
    moodRepo,
    dailyReviewRepo,
    microActionLogRepo,
    memoryRepo,
    chatRepo,
    settingsRepo,
  };
}

export const {
  reminderRepo,
  studyRepo,
  focusSessionRepo,
  reviewItemRepo,
  memoRepo,
  moodRepo,
  dailyReviewRepo,
  microActionLogRepo,
  memoryRepo,
  chatRepo,
  settingsRepo,
} = createLocalRepositories(db);
