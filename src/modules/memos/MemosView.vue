<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { useRouter } from 'vue-router';
import {
  Archive,
  Check,
  Image as ImageIcon,
  Mic,
  NotebookPen,
  Pin,
  Plus,
  Search,
  Trash2,
} from 'lucide-vue-next';
import dayjs from 'dayjs';
import type { Memo } from '@/domain/types';
import { useMemoStore } from '@/modules/memos/memoStore';
import { useReminderStore } from '@/modules/reminders/reminderStore';
import { useStudyStore } from '@/modules/study/studyStore';
import MemoEditorSheet from '@/modules/memos/MemoEditorSheet.vue';
import VoiceRecorderSheet from '@/shared/components/VoiceRecorderSheet.vue';

const router = useRouter();
const memoStore = useMemoStore();
const reminderStore = useReminderStore();
const studyStore = useStudyStore();

const query = ref('');
const activeFilter = ref<string>('all'); // 'all' | 'pinned' | 'checklist' | 'image' | 'archived' | tag
const editorOpen = ref(false);
const voiceOpen = ref(false);
const editingMemo = ref<Memo | null>(null);
const draftContent = ref('');
const draftSource = ref<Memo['source']>('manual');
const toastMsg = ref('');

onMounted(() => {
  void memoStore.load();
});

const filteredMemos = computed(() => {
  const q = query.value.trim().toLowerCase();
  return memoStore.items.filter((m) => {
    if (activeFilter.value === 'archived') {
      if (!m.archived) return false;
    } else if (m.archived) {
      return false;
    }

    if (activeFilter.value === 'pinned' && !m.pinned) return false;
    if (activeFilter.value === 'checklist' && m.checklist.length === 0) return false;
    if (activeFilter.value === 'image' && m.attachments.length === 0) return false;
    if (
      !['all', 'pinned', 'checklist', 'image', 'archived'].includes(activeFilter.value) &&
      !m.tags.includes(activeFilter.value)
    ) {
      return false;
    }

    if (q && !m.searchIndexText.includes(q)) return false;
    return true;
  });
});

function showToast(msg: string): void {
  toastMsg.value = msg;
  setTimeout(() => {
    if (toastMsg.value === msg) toastMsg.value = '';
  }, 2400);
}

function openCreate(initialText = '', src: Memo['source'] = 'manual'): void {
  editingMemo.value = null;
  draftContent.value = initialText;
  draftSource.value = src;
  editorOpen.value = true;
}

function openEdit(memo: Memo): void {
  editingMemo.value = memo;
  draftContent.value = '';
  draftSource.value = memo.source;
  editorOpen.value = true;
}

function handleVoiceSaveDraft(text: string): void {
  voiceOpen.value = false;
  openCreate(text, 'voice');
}

function handleSendToButler(text: string): void {
  voiceOpen.value = false;
  editorOpen.value = false;
  void router.push({
    path: '/butler',
    query: {
      prompt: `请帮我整理下面这段备忘内容，提炼要点并自动打标（如果含明确时间或待办再建议提取为提醒或学习任务）：\n${text}`,
    },
  });
}

async function handleOcrCreateReminder(payload: { title: string; triggerAt?: string }): Promise<void> {
  const triggerAt = payload.triggerAt && dayjs(payload.triggerAt).isValid()
    ? dayjs(payload.triggerAt).toISOString()
    : dayjs().add(2, 'hour').minute(0).second(0).toISOString();
  await reminderStore.create({
    title: payload.title,
    triggerAt,
    level: 'normal',
    recurrence: { type: 'none' },
    sourceType: 'memo',
    sourceId: editingMemo.value?.id ?? null,
  });
  showToast(`已创建提醒：${payload.title}`);
}

async function handleOcrCreateTask(title: string): Promise<void> {
  await studyStore.load();
  const activeGoal = studyStore.activeGoals[0];
  if (!activeGoal) {
    showToast('请先在「学习」页创建一个学习目标');
    return;
  }
  await studyStore.createTask({
    goalId: activeGoal.id,
    title,
    scheduledDate: dayjs().format('YYYY-MM-DD'),
    estimatedMinutes: 30,
  });
  showToast(`已添加到「${activeGoal.title}」`);
}
</script>

<template>
  <div class="p-4 space-y-3.5">
    <!-- 搜索框 -->
    <div class="relative">
      <Search class="w-4 h-4 text-ink-muted absolute left-3.5 top-1/2 -translate-y-1/2" />
      <input
        v-model="query"
        type="text"
        placeholder="搜索标题、正文、清单、标签或图片 OCR 文字..."
        class="w-full h-11 pl-10 pr-3 rounded-xl bg-surface border border-line text-sm text-ink focus:outline-none focus:border-accent"
      />
    </div>

    <!-- 筛选胶囊 -->
    <div class="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
      <button
        v-for="pill in [
          { key: 'all', label: '全部' },
          { key: 'pinned', label: '置顶' },
          { key: 'checklist', label: '清单' },
          { key: 'image', label: '图片' },
          { key: 'archived', label: '已归档' },
        ]"
        :key="pill.key"
        type="button"
        class="px-3 h-8 rounded-full text-xs font-medium shrink-0 border transition"
        :class="
          activeFilter === pill.key
            ? 'bg-accent text-white border-accent'
            : 'bg-surface text-ink-muted border-line'
        "
        @click="activeFilter = pill.key"
      >
        {{ pill.label }}
      </button>
      <button
        v-for="tag in memoStore.allTags"
        :key="tag"
        type="button"
        class="px-3 h-8 rounded-full text-xs shrink-0 border transition"
        :class="
          activeFilter === tag
            ? 'bg-accent-soft text-accent border-accent font-medium'
            : 'bg-surface text-ink-muted border-line'
        "
        @click="activeFilter = tag"
      >
        #{{ tag }}
      </button>
    </div>

    <p v-if="toastMsg" class="text-xs text-success bg-success/10 rounded-xl px-3 py-2">
      {{ toastMsg }}
    </p>

    <!-- 备忘卡片列表 -->
    <div v-if="filteredMemos.length > 0" class="space-y-2.5">
      <article
        v-for="memo in filteredMemos"
        :key="memo.id"
        class="bg-surface rounded-2xl border border-line p-4 space-y-2 cursor-pointer active:scale-[0.99] transition"
        @click="openEdit(memo)"
      >
        <div class="flex items-start justify-between gap-2">
          <div class="flex items-center gap-1.5 min-w-0">
            <Pin v-if="memo.pinned" class="w-3.5 h-3.5 text-accent shrink-0" />
            <h3 class="text-sm font-semibold text-ink truncate">{{ memo.title }}</h3>
          </div>
          <div class="flex items-center gap-0.5 shrink-0" @click.stop>
            <button
              type="button"
              class="w-8 h-8 rounded-full flex items-center justify-center text-ink-muted hover:bg-subtle"
              title="置顶"
              @click="memoStore.togglePin(memo.id)"
            >
              <Pin class="w-3.5 h-3.5" :class="memo.pinned ? 'text-accent' : ''" />
            </button>
            <button
              type="button"
              class="w-8 h-8 rounded-full flex items-center justify-center text-ink-muted hover:bg-subtle"
              :title="memo.archived ? '取消归档' : '归档'"
              @click="memoStore.toggleArchive(memo.id)"
            >
              <Archive class="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              class="w-8 h-8 rounded-full flex items-center justify-center text-ink-muted hover:text-danger hover:bg-danger/10"
              title="删除"
              @click="memoStore.remove(memo.id)"
            >
              <Trash2 class="w-3.5 h-3.5" />
            </button>
          </div>
        </div>

        <p v-if="memo.content" class="text-xs text-ink-muted leading-relaxed line-clamp-3 whitespace-pre-line">
          {{ memo.content }}
        </p>

        <div v-if="memo.checklist.length > 0" class="space-y-1 pt-0.5" @click.stop>
          <div
            v-for="item in memo.checklist.slice(0, 4)"
            :key="item.id"
            class="flex items-center gap-2 text-xs"
          >
            <button
              type="button"
              class="w-5 h-5 rounded border flex items-center justify-center shrink-0"
              :class="item.checked ? 'bg-success border-success text-white' : 'border-line bg-surface'"
              @click="memoStore.toggleChecklistItem(memo.id, item.id)"
            >
              <Check v-if="item.checked" class="w-3 h-3" />
            </button>
            <span :class="item.checked ? 'line-through text-ink-muted' : 'text-ink'">
              {{ item.text }}
            </span>
          </div>
          <span v-if="memo.checklist.length > 4" class="text-[11px] text-ink-muted pl-7">
            还有 {{ memo.checklist.length - 4 }} 项...
          </span>
        </div>

        <div class="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
          <span
            v-if="memo.attachments.length > 0"
            class="px-2 py-0.5 rounded-full bg-subtle text-ink-muted inline-flex items-center gap-1"
          >
            <ImageIcon class="w-3 h-3" />
            <span>{{ memo.attachments.length }} 图</span>
          </span>
          <span
            v-if="memo.source === 'voice'"
            class="px-2 py-0.5 rounded-full bg-subtle text-ink-muted inline-flex items-center gap-1"
          >
            <Mic class="w-3 h-3" />
            <span>语音</span>
          </span>
          <span
            v-for="tag in memo.tags"
            :key="tag"
            class="px-2 py-0.5 rounded-full bg-accent-soft text-accent"
          >
            #{{ tag }}
          </span>
          <span class="ml-auto text-ink-muted/75">
            {{ dayjs(memo.updatedAt).format('MM-DD HH:mm') }}
          </span>
        </div>
      </article>
    </div>

    <!-- 空状态 -->
    <div v-else class="bg-surface rounded-2xl border border-line p-8 text-center space-y-3">
      <div class="w-12 h-12 rounded-2xl bg-accent-soft text-accent mx-auto flex items-center justify-center">
        <NotebookPen class="w-6 h-6" />
      </div>
      <p class="text-sm text-ink-muted">
        {{ query ? '没有匹配该关键词的备忘' : '随手记下一句话、清单或拍张照片吧' }}
      </p>
      <div class="flex justify-center gap-2">
        <button
          type="button"
          class="min-h-[44px] px-4 rounded-full bg-subtle border border-line text-sm text-ink inline-flex items-center gap-1.5"
          @click="voiceOpen = true"
        >
          <Mic class="w-4 h-4 text-accent" />
          <span>语音速记</span>
        </button>
        <button
          type="button"
          class="min-h-[44px] px-5 rounded-full bg-accent text-white text-sm font-medium inline-flex items-center gap-1.5"
          @click="openCreate()"
        >
          <Plus class="w-4 h-4" />
          <span>新建备忘</span>
        </button>
      </div>
    </div>

    <!-- 底部双悬浮按钮（语音速记 + 新建备忘） -->
    <div class="fixed bottom-20 right-4 md:right-[calc(50%-15rem)] z-20 flex items-center gap-2.5">
      <button
        type="button"
        class="w-12 h-12 rounded-full bg-surface border border-line text-accent shadow-md flex items-center justify-center active:scale-95 transition"
        aria-label="语音速记"
        @click="voiceOpen = true"
      >
        <Mic class="w-5 h-5" />
      </button>
      <button
        type="button"
        class="w-13 h-13 rounded-full bg-accent text-white shadow-lg flex items-center justify-center active:scale-95 transition"
        aria-label="新建备忘"
        @click="openCreate()"
      >
        <Plus class="w-6 h-6" />
      </button>
    </div>

    <MemoEditorSheet
      :open="editorOpen"
      :editing="editingMemo"
      :initial-content="draftContent"
      :initial-source="draftSource"
      @close="editorOpen = false"
      @saved="editorOpen = false"
      @send-to-butler="handleSendToButler"
      @ocr-create-reminder="handleOcrCreateReminder"
      @ocr-create-task="handleOcrCreateTask"
    />

    <VoiceRecorderSheet
      :open="voiceOpen"
      @close="voiceOpen = false"
      @save-draft="handleVoiceSaveDraft"
      @send-to-butler="handleSendToButler"
    />
  </div>
</template>
