import Dexie, { type Table } from 'dexie';
import type {
  AppSettings,
  AttachmentBlobRecord,
  ChatMessage,
  ChatSession,
  DailyReview,
  FocusSession,
  Memo,
  MemoryItem,
  MicroActionLog,
  MoodEntry,
  Reminder,
  ReviewItem,
  StudyGoal,
  StudyMilestone,
  StudyTask,
} from '@/domain/types';

export class LifeButlerDB extends Dexie {
  reminders!: Table<Reminder, string>;
  studyGoals!: Table<StudyGoal, string>;
  studyMilestones!: Table<StudyMilestone, string>;
  studyTasks!: Table<StudyTask, string>;
  focusSessions!: Table<FocusSession, string>;
  reviewItems!: Table<ReviewItem, string>;
  memos!: Table<Memo, string>;
  attachmentBlobs!: Table<AttachmentBlobRecord, string>;
  moodEntries!: Table<MoodEntry, string>;
  dailyReviews!: Table<DailyReview, string>;
  microActionLogs!: Table<MicroActionLog, string>;
  memoryItems!: Table<MemoryItem, string>;
  chatSessions!: Table<ChatSession, string>;
  chatMessages!: Table<ChatMessage, string>;
  settings!: Table<AppSettings, string>;

  constructor(name = 'life-butler-db') {
    super(name);

    this.version(1).stores({
      reminders: 'id, userId, status, triggerAt, level, [sourceType+sourceId], deletedAt',
      studyGoals: 'id, userId, status, targetDate, deletedAt',
      studyMilestones: 'id, userId, goalId, order, deletedAt',
      studyTasks: 'id, userId, goalId, milestoneId, scheduledDate, status, reminderId, deletedAt',
      memos: 'id, userId, pinned, archived, *tags, updatedAt, deletedAt',
      attachmentBlobs: 'key, createdAt',
      moodEntries: 'id, userId, date, score, deletedAt',
      dailyReviews: 'id, userId, date, deletedAt',
      microActionLogs: 'id, userId, actionId, date, createdAt',
      memoryItems: 'id, userId, category, updatedAt, deletedAt',
      chatSessions: 'id, userId, lastMessageAt, deletedAt',
      chatMessages: 'id, userId, sessionId, createdAt, deletedAt',
      settings: 'id',
    });

    this.version(2).stores({
      reminders: 'id, userId, status, triggerAt, level, [sourceType+sourceId], deletedAt',
      studyGoals: 'id, userId, status, targetDate, deletedAt',
      studyMilestones: 'id, userId, goalId, order, deletedAt',
      studyTasks: 'id, userId, goalId, milestoneId, scheduledDate, status, reminderId, deletedAt',
      focusSessions: 'id, userId, date, goalId, taskId, deletedAt',
      reviewItems: 'id, userId, nextReviewDate, status, sourceTaskId, deletedAt',
      memos: 'id, userId, pinned, archived, *tags, updatedAt, deletedAt',
      attachmentBlobs: 'key, createdAt',
      moodEntries: 'id, userId, date, score, deletedAt',
      dailyReviews: 'id, userId, date, deletedAt',
      microActionLogs: 'id, userId, actionId, date, createdAt',
      memoryItems: 'id, userId, category, updatedAt, deletedAt',
      chatSessions: 'id, userId, lastMessageAt, deletedAt',
      chatMessages: 'id, userId, sessionId, createdAt, deletedAt',
      settings: 'id',
    });
  }
}

export const db = new LifeButlerDB();

export async function requestPersistentStorage(): Promise<boolean> {
  if (typeof navigator === 'undefined' || !navigator.storage?.persist) {
    return false;
  }
  try {
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}
