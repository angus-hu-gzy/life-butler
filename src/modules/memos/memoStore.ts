import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import type { Memo, MemoAttachment, MemoChecklistItem } from '@/domain/types';
import { memoRepo } from '@/repositories/localRepos';
import { attachmentStorage } from '@/repositories/attachmentStorage';
import { platformBridge } from '@/platform';

export const MAX_MEMO_IMAGES = 9;

export interface SaveMemoInput {
  id?: string;
  title: string;
  content: string;
  mode: Memo['mode'];
  checklist: MemoChecklistItem[];
  tags: string[];
  pinned: boolean;
  archived: boolean;
  attachments: MemoAttachment[];
  source: Memo['source'];
}

export const useMemoStore = defineStore('memos', () => {
  const items = ref<Memo[]>([]);
  const loading = ref(false);
  const displayUrlCache = ref<Record<string, string>>({});

  const allTags = computed(() => {
    const set = new Set<string>();
    for (const m of items.value) {
      if (m.archived) continue;
      for (const t of m.tags) {
        if (t.trim()) set.add(t.trim());
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  });

  async function load(): Promise<void> {
    loading.value = true;
    try {
      items.value = await memoRepo.list({ includeArchived: true });
    } finally {
      loading.value = false;
    }
  }

  async function resolveDisplayUrl(storageKey: string): Promise<string | null> {
    if (displayUrlCache.value[storageKey]) {
      return displayUrlCache.value[storageKey];
    }
    const url = await attachmentStorage.getDisplayUrl(storageKey);
    if (url) {
      displayUrlCache.value[storageKey] = url;
    }
    return url;
  }

  async function save(input: SaveMemoInput): Promise<Memo> {
    const cleanedTags = [...new Set(input.tags.map((t) => t.trim()).filter(Boolean))].slice(0, 5);
    if (input.id) {
      const updated = await memoRepo.update(input.id, {
        title: input.title.trim(),
        content: input.content,
        mode: input.mode,
        checklist: input.checklist,
        tags: cleanedTags,
        pinned: input.pinned,
        archived: input.archived,
        attachments: input.attachments,
        source: input.source,
      });
      await load();
      return updated!;
    }
    const created = await memoRepo.create({
      title: input.title.trim(),
      content: input.content,
      mode: input.mode,
      checklist: input.checklist,
      tags: cleanedTags,
      pinned: input.pinned,
      archived: input.archived,
      attachments: input.attachments,
      source: input.source,
    });
    await load();
    return created;
  }

  async function togglePin(id: string): Promise<void> {
    const existing = await memoRepo.getById(id);
    if (!existing) return;
    await memoRepo.update(id, { pinned: !existing.pinned });
    await load();
  }

  async function toggleArchive(id: string): Promise<void> {
    const existing = await memoRepo.getById(id);
    if (!existing) return;
    await memoRepo.update(id, { archived: !existing.archived });
    await load();
  }

  async function toggleChecklistItem(memoId: string, itemId: string): Promise<void> {
    const existing = await memoRepo.getById(memoId);
    if (!existing) return;
    const nextList = existing.checklist.map((item) =>
      item.id === itemId ? { ...item, checked: !item.checked } : item,
    );
    await memoRepo.update(memoId, { checklist: nextList });
    await load();
  }

  async function pickAndStoreImage(source: 'camera' | 'gallery'): Promise<MemoAttachment | null> {
    const picked = await platformBridge.pickImage(source);
    if (!picked) return null;
    const id =
      typeof crypto !== 'undefined' && crypto.randomUUID
        ? crypto.randomUUID()
        : `att-${Date.now()}-${Math.random().toString(16).slice(2, 8)}`;
    const saved = await attachmentStorage.save(id, picked.dataUrl);
    return {
      id,
      mimeType: saved.mimeType,
      storageKey: saved.storageKey,
      width: saved.width || picked.width,
      height: saved.height || picked.height,
      sizeBytes: saved.sizeBytes,
      createdAt: new Date().toISOString(),
    };
  }

  async function deleteAttachmentFile(storageKey: string): Promise<void> {
    await attachmentStorage.remove(storageKey);
    if (displayUrlCache.value[storageKey]) {
      delete displayUrlCache.value[storageKey];
    }
  }

  async function updateAttachmentOcr(
    memoId: string,
    attachmentId: string,
    ocrText: string,
    extractedSummary?: string,
  ): Promise<void> {
    const existing = await memoRepo.getById(memoId);
    if (!existing) return;
    const nextAttachments = existing.attachments.map((att) =>
      att.id === attachmentId ? { ...att, ocrText, extractedSummary } : att,
    );
    await memoRepo.update(memoId, { attachments: nextAttachments });
    await load();
  }

  async function remove(id: string): Promise<void> {
    const existing = await memoRepo.getById(id);
    if (existing) {
      for (const att of existing.attachments) {
        await deleteAttachmentFile(att.storageKey);
      }
    }
    await memoRepo.softDelete(id);
    await load();
  }

  return {
    items,
    loading,
    allTags,
    load,
    resolveDisplayUrl,
    save,
    togglePin,
    toggleArchive,
    toggleChecklistItem,
    pickAndStoreImage,
    deleteAttachmentFile,
    updateAttachmentOcr,
    remove,
  };
});
