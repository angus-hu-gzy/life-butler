<script setup lang="ts">
import { ref, watch } from 'vue';
import {
  Camera,
  Check,
  Image as ImageIcon,
  ListChecks,
  Pin,
  Plus,
  Sparkles,
  Trash2,
  X,
} from 'lucide-vue-next';
import type { Memo, MemoAttachment, MemoChecklistItem } from '@/domain/types';
import { MAX_MEMO_IMAGES, useMemoStore } from '@/modules/memos/memoStore';
import MemoGallery from '@/modules/memos/MemoGallery.vue';

const props = defineProps<{
  open: boolean;
  editing?: Memo | null;
  initialContent?: string;
  initialSource?: Memo['source'];
}>();

const emit = defineEmits<{
  close: [];
  saved: [];
  sendToButler: [text: string];
  ocrCreateReminder: [payload: { title: string; triggerAt?: string }];
  ocrCreateTask: [title: string];
}>();

const memoStore = useMemoStore();

const title = ref('');
const content = ref('');
const checklist = ref<MemoChecklistItem[]>([]);
const tags = ref<string[]>([]);
const newTag = ref('');
const newItemText = ref('');
const pinned = ref(false);
const archived = ref(false);
const attachments = ref<MemoAttachment[]>([]);
const source = ref<Memo['source']>('manual');
const errorText = ref('');

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return;
    errorText.value = '';
    newTag.value = '';
    newItemText.value = '';
    if (props.editing) {
      title.value = props.editing.title;
      content.value = props.editing.content;
      checklist.value = props.editing.checklist.map((i) => ({ ...i }));
      tags.value = [...props.editing.tags];
      pinned.value = props.editing.pinned;
      archived.value = props.editing.archived;
      attachments.value = props.editing.attachments.map((a) => ({ ...a }));
      source.value = props.editing.source;
    } else {
      title.value = '';
      content.value = props.initialContent ?? '';
      checklist.value = [];
      tags.value = [];
      pinned.value = false;
      archived.value = false;
      attachments.value = [];
      source.value = props.initialSource ?? 'manual';
    }
  },
);

function addTag(): void {
  const cleaned = newTag.value.trim();
  if (!cleaned) return;
  if (tags.value.length >= 5) {
    errorText.value = '每条备忘最多 5 个标签';
    return;
  }
  if (!tags.value.includes(cleaned)) tags.value.push(cleaned);
  newTag.value = '';
  errorText.value = '';
}

function removeTag(tag: string): void {
  tags.value = tags.value.filter((t) => t !== tag);
}

function addChecklistItem(): void {
  const text = newItemText.value.trim();
  if (!text) return;
  checklist.value.push({
    id: `chk-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
    text,
    checked: false,
  });
  newItemText.value = '';
}

function appendChecklistBatch(items: string[]): void {
  for (const text of items) {
    if (!text.trim()) continue;
    checklist.value.push({
      id: `chk-${Date.now()}-${Math.random().toString(16).slice(2, 6)}`,
      text: text.trim(),
      checked: false,
    });
  }
}

async function addImage(pickSource: 'camera' | 'gallery'): Promise<void> {
  if (attachments.value.length >= MAX_MEMO_IMAGES) {
    errorText.value = `单条备忘最多添加 ${MAX_MEMO_IMAGES} 张图片`;
    return;
  }
  const att = await memoStore.pickAndStoreImage(pickSource);
  if (att) {
    attachments.value.push(att);
    if (source.value === 'manual') source.value = 'image';
  }
}

async function removeAttachment(attId: string): Promise<void> {
  const target = attachments.value.find((a) => a.id === attId);
  if (target) {
    await memoStore.deleteAttachmentFile(target.storageKey);
  }
  attachments.value = attachments.value.filter((a) => a.id !== attId);
}

function handleOcrSaved(payload: { attachmentId: string; ocrText: string; summary?: string }): void {
  attachments.value = attachments.value.map((a) =>
    a.id === payload.attachmentId
      ? { ...a, ocrText: payload.ocrText, extractedSummary: payload.summary }
      : a,
  );
}

function inferMode(): Memo['mode'] {
  const hasText = Boolean(content.value.trim());
  const hasList = checklist.value.length > 0;
  if (hasText && hasList) return 'mixed';
  if (hasList) return 'checklist';
  return 'text';
}

async function handleSave(): Promise<void> {
  if (
    !title.value.trim() &&
    !content.value.trim() &&
    checklist.value.length === 0 &&
    attachments.value.length === 0
  ) {
    errorText.value = '请至少填写标题、内容、清单或图片';
    return;
  }

  await memoStore.save({
    id: props.editing?.id,
    title: title.value.trim() || content.value.trim().slice(0, 18) || '图片备忘',
    content: content.value,
    mode: inferMode(),
    checklist: checklist.value,
    tags: tags.value,
    pinned: pinned.value,
    archived: archived.value,
    attachments: attachments.value,
    source: source.value,
  });
  emit('saved');
}

function sendCurrentToButler(): void {
  const joined = [
    title.value ? `标题：${title.value}` : '',
    content.value,
    checklist.value.length > 0
      ? `清单：${checklist.value.map((c) => `${c.checked ? '[x]' : '[ ]'} ${c.text}`).join('；')}`
      : '',
  ]
    .filter(Boolean)
    .join('\n');
  emit('sendToButler', joined || '帮我整理一条备忘');
}
</script>

<template>
  <div
    v-if="open"
    class="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-[2px]"
    @click.self="emit('close')"
  >
    <div
      class="w-full max-w-lg bg-surface rounded-t-3xl border-t border-line p-5 pb-safe space-y-3.5 max-h-[92dvh] overflow-y-auto"
    >
      <div class="flex items-center justify-between gap-2">
        <h3 class="text-base font-semibold text-ink">{{ editing ? '编辑备忘' : '新建备忘' }}</h3>
        <div class="flex items-center gap-1">
          <button
            type="button"
            class="w-9 h-9 rounded-full flex items-center justify-center transition"
            :class="pinned ? 'bg-accent-soft text-accent' : 'text-ink-muted hover:bg-subtle'"
            aria-label="置顶"
            @click="pinned = !pinned"
          >
            <Pin class="w-4 h-4" />
          </button>
          <button
            type="button"
            class="px-2.5 h-9 rounded-full bg-accent-soft text-accent text-xs font-medium inline-flex items-center gap-1"
            @click="sendCurrentToButler"
          >
            <Sparkles class="w-3.5 h-3.5" />
            <span>管家整理</span>
          </button>
          <button
            type="button"
            class="w-9 h-9 rounded-full flex items-center justify-center text-ink-muted hover:bg-subtle"
            aria-label="关闭"
            @click="emit('close')"
          >
            <X class="w-5 h-5" />
          </button>
        </div>
      </div>

      <input
        v-model="title"
        type="text"
        placeholder="标题（可选，默认取首行）"
        class="w-full h-11 px-3 rounded-xl bg-subtle/70 border border-line text-sm font-medium text-ink focus:outline-none focus:border-accent"
      />

      <textarea
        v-model="content"
        rows="4"
        placeholder="随手记录想法、课堂要点、生活琐事..."
        class="w-full p-3 rounded-xl bg-subtle/70 border border-line text-sm text-ink leading-relaxed focus:outline-none focus:border-accent resize-none"
      ></textarea>

      <!-- 清单项 -->
      <div class="space-y-2">
        <div class="flex items-center gap-1.5 text-xs text-ink-muted">
          <ListChecks class="w-3.5 h-3.5" />
          <span>清单项（可选）</span>
        </div>
        <div v-for="item in checklist" :key="item.id" class="flex items-center gap-2">
          <button
            type="button"
            class="w-6 h-6 rounded-md border flex items-center justify-center shrink-0"
            :class="item.checked ? 'bg-success border-success text-white' : 'border-line bg-surface'"
            @click="item.checked = !item.checked"
          >
            <Check v-if="item.checked" class="w-3.5 h-3.5" />
          </button>
          <input
            v-model="item.text"
            type="text"
            class="flex-1 h-9 px-2.5 rounded-lg bg-subtle/60 border border-line text-xs text-ink"
            :class="item.checked ? 'line-through text-ink-muted' : ''"
          />
          <button
            type="button"
            class="w-8 h-8 rounded-full flex items-center justify-center text-ink-muted hover:text-danger"
            @click="checklist = checklist.filter((c) => c.id !== item.id)"
          >
            <Trash2 class="w-3.5 h-3.5" />
          </button>
        </div>
        <div class="flex gap-2">
          <input
            v-model="newItemText"
            type="text"
            placeholder="添加清单条目，回车新增"
            class="flex-1 h-9 px-3 rounded-lg bg-subtle/60 border border-line text-xs text-ink"
            @keyup.enter="addChecklistItem"
          />
          <button
            type="button"
            class="px-3 h-9 rounded-lg bg-subtle border border-line text-xs text-ink"
            @click="addChecklistItem"
          >
            <Plus class="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <!-- 图片附件 -->
      <div class="space-y-2">
        <div class="flex items-center justify-between">
          <span class="text-xs text-ink-muted">图片附件（{{ attachments.length }}/{{ MAX_MEMO_IMAGES }}）</span>
          <div class="flex gap-1.5">
            <button
              type="button"
              class="px-2.5 h-8 rounded-full bg-subtle border border-line text-[11px] text-ink inline-flex items-center gap-1"
              @click="addImage('camera')"
            >
              <Camera class="w-3.5 h-3.5" />
              <span>拍照</span>
            </button>
            <button
              type="button"
              class="px-2.5 h-8 rounded-full bg-subtle border border-line text-[11px] text-ink inline-flex items-center gap-1"
              @click="addImage('gallery')"
            >
              <ImageIcon class="w-3.5 h-3.5" />
              <span>相册</span>
            </button>
          </div>
        </div>
        <MemoGallery
          :attachments="attachments"
          :memo-id="editing?.id"
          @remove="removeAttachment"
          @ocr-saved="handleOcrSaved"
          @append-checklist="appendChecklistBatch"
          @create-reminder-from-ocr="emit('ocrCreateReminder', $event)"
          @create-task-from-ocr="emit('ocrCreateTask', $event)"
        />
      </div>

      <!-- 标签 -->
      <div class="space-y-2">
        <div class="flex flex-wrap gap-1.5">
          <span
            v-for="tag in tags"
            :key="tag"
            class="px-2.5 py-1 rounded-full bg-accent-soft text-accent text-xs inline-flex items-center gap-1"
          >
            <span>#{{ tag }}</span>
            <button type="button" @click="removeTag(tag)">×</button>
          </span>
        </div>
        <div class="flex gap-2">
          <input
            v-model="newTag"
            type="text"
            placeholder="输入标签（最多 5 个）"
            class="flex-1 h-9 px-3 rounded-lg bg-subtle/60 border border-line text-xs text-ink"
            @keyup.enter="addTag"
          />
          <button
            type="button"
            class="px-3 h-9 rounded-lg bg-subtle border border-line text-xs text-ink"
            @click="addTag"
          >
            添加标签
          </button>
        </div>
      </div>

      <p v-if="errorText" class="text-xs text-danger">{{ errorText }}</p>

      <div class="flex gap-2.5 pt-1">
        <button
          type="button"
          class="flex-1 min-h-[44px] rounded-xl bg-subtle border border-line text-sm text-ink-muted font-medium"
          @click="emit('close')"
        >
          取消
        </button>
        <button
          type="button"
          class="flex-1 min-h-[44px] rounded-xl bg-accent text-white text-sm font-medium active:scale-[0.98] transition"
          @click="handleSave"
        >
          保存备忘
        </button>
      </div>
    </div>
  </div>
</template>
