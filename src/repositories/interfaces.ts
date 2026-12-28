import type {
  AppSettings,
  ChatMessage,
  ChatSession,
  DailyReview,
  FocusSession,
  Memo,
  MemoryCategory,
  MemoryItem,
  MicroActionLog,
  MoodEntry,
  Reminder,
  ReviewItem,
  StudyGoal,
  StudyMilestone,
  StudyTask,
} from '@/domain/types';

export type NewEntityInput<T> = Omit<T, 'id' | 'userId' | 'createdAt' | 'updatedAt' | 'deletedAt'> & {
  id?: string;
};

export interface IReminderRepo {
  list(includeDeleted?: boolean): Promise<Reminder[]>;
  getById(id: string): Promise<Reminder | undefined>;
  create(input: NewEntityInput<Reminder>): Promise<Reminder>;
  update(id: string, patch: Partial<Omit<Reminder, 'id' | 'userId' | 'createdAt'>>): Promise<Reminder | undefined>;
  softDelete(id: string): Promise<boolean>;
  restore(id: string): Promise<Reminder | undefined>;
}

export interface IStudyRepo {
  listGoals(includeDeleted?: boolean): Promise<StudyGoal[]>;
  getGoalById(id: string): Promise<StudyGoal | undefined>;
  createGoal(input: NewEntityInput<StudyGoal>): Promise<StudyGoal>;
  updateGoal(id: string, patch: Partial<Omit<StudyGoal, 'id' | 'userId' | 'createdAt'>>): Promise<StudyGoal | undefined>;
  softDeleteGoal(id: string): Promise<boolean>;

  listMilestones(goalId?: string, includeDeleted?: boolean): Promise<StudyMilestone[]>;
  createMilestone(input: NewEntityInput<StudyMilestone>): Promise<StudyMilestone>;
  updateMilestone(
    id: string,
    patch: Partial<Omit<StudyMilestone, 'id' | 'userId' | 'createdAt'>>,
  ): Promise<StudyMilestone | undefined>;
  softDeleteMilestone(id: string): Promise<boolean>;

  listTasks(filter?: { goalId?: string; milestoneId?: string; scheduledDate?: string }, includeDeleted?: boolean): Promise<StudyTask[]>;
  getTaskById(id: string): Promise<StudyTask | undefined>;
  createTask(input: NewEntityInput<StudyTask>): Promise<StudyTask>;
  updateTask(id: string, patch: Partial<Omit<StudyTask, 'id' | 'userId' | 'createdAt'>>): Promise<StudyTask | undefined>;
  softDeleteTask(id: string): Promise<boolean>;
  restoreTask(id: string): Promise<StudyTask | undefined>;
}

export interface IMemoRepo {
  list(options?: { includeArchived?: boolean; includeDeleted?: boolean; tag?: string; query?: string }): Promise<Memo[]>;
  getById(id: string): Promise<Memo | undefined>;
  create(input: Omit<NewEntityInput<Memo>, 'searchIndexText'>): Promise<Memo>;
  update(
    id: string,
    patch: Partial<Omit<Memo, 'id' | 'userId' | 'createdAt' | 'searchIndexText'>>,
  ): Promise<Memo | undefined>;
  softDelete(id: string): Promise<boolean>;
  restore(id: string): Promise<Memo | undefined>;
}

export interface IMoodRepo {
  list(dateRange?: { from: string; to: string }): Promise<MoodEntry[]>;
  getById(id: string): Promise<MoodEntry | undefined>;
  create(input: NewEntityInput<MoodEntry>): Promise<MoodEntry>;
  update(id: string, patch: Partial<Omit<MoodEntry, 'id' | 'userId' | 'createdAt'>>): Promise<MoodEntry | undefined>;
  softDelete(id: string): Promise<boolean>;
  restore(id: string): Promise<MoodEntry | undefined>;
}

export interface IDailyReviewRepo {
  list(dateRange?: { from: string; to: string }): Promise<DailyReview[]>;
  getByDate(date: string): Promise<DailyReview | undefined>;
  upsertByDate(input: NewEntityInput<DailyReview>): Promise<DailyReview>;
  softDelete(id: string): Promise<boolean>;
  restore(id: string): Promise<DailyReview | undefined>;
}

export interface IMicroActionLogRepo {
  list(dateRange?: { from: string; to: string }): Promise<MicroActionLog[]>;
  create(input: NewEntityInput<MicroActionLog>): Promise<MicroActionLog>;
}

export interface IMemoryRepo {
  list(category?: MemoryCategory): Promise<MemoryItem[]>;
  getById(id: string): Promise<MemoryItem | undefined>;
  create(input: NewEntityInput<MemoryItem>): Promise<MemoryItem>;
  update(id: string, patch: Partial<Omit<MemoryItem, 'id' | 'userId' | 'createdAt'>>): Promise<MemoryItem | undefined>;
  softDelete(id: string): Promise<boolean>;
  restore(id: string): Promise<MemoryItem | undefined>;
  clearAll(): Promise<void>;
}

export interface IChatRepo {
  listSessions(): Promise<ChatSession[]>;
  createSession(title?: string): Promise<ChatSession>;
  listMessages(sessionId: string): Promise<ChatMessage[]>;
  addMessage(input: NewEntityInput<ChatMessage>): Promise<ChatMessage>;
  updateMessage(id: string, patch: Partial<Omit<ChatMessage, 'id' | 'userId' | 'createdAt'>>): Promise<ChatMessage | undefined>;
}

export interface IFocusSessionRepo {
  list(dateRange?: { from: string; to: string }): Promise<FocusSession[]>;
  create(input: NewEntityInput<FocusSession>): Promise<FocusSession>;
  softDelete(id: string): Promise<boolean>;
}

export interface IReviewItemRepo {
  list(status?: ReviewItem['status']): Promise<ReviewItem[]>;
  getById(id: string): Promise<ReviewItem | undefined>;
  findBySourceTaskId(sourceTaskId: string): Promise<ReviewItem | undefined>;
  create(input: NewEntityInput<ReviewItem>): Promise<ReviewItem>;
  update(id: string, patch: Partial<Omit<ReviewItem, 'id' | 'userId' | 'createdAt'>>): Promise<ReviewItem | undefined>;
  softDelete(id: string): Promise<boolean>;
}

export interface ISettingsRepo {
  get(): Promise<AppSettings>;
  save(patch: Partial<AppSettings>): Promise<AppSettings>;
}

export interface SavedAttachmentResult {
  storageKey: string;
  mimeType: string;
  width: number;
  height: number;
  sizeBytes: number;
}

export interface IAttachmentStorage {
  save(attachmentId: string, dataUrl: string, mimeType?: string): Promise<SavedAttachmentResult>;
  readAsDataUrl(storageKey: string): Promise<string | null>;
  getDisplayUrl(storageKey: string): Promise<string | null>;
  remove(storageKey: string): Promise<void>;
  listKeys(): Promise<string[]>;
  saveRawBase64(storageKey: string, mimeType: string, dataBase64: string): Promise<void>;
  readRawBase64(storageKey: string): Promise<{ mimeType: string; dataBase64: string } | null>;
}
