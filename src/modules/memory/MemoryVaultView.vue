<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import dayjs from 'dayjs';
import { BookMarked, Plus, Trash2, Pencil, Check, X } from 'lucide-vue-next';
import type { MemoryCategory, MemoryItem } from '@/domain/types';
import { memoryRepo } from '@/repositories/localRepos';
import { useSettingsStore } from '@/modules/settings/settingsStore';

const settingsStore = useSettingsStore();

const items = ref<MemoryItem[]>([]);
const activeCat = ref<'all' | MemoryCategory>('all');
const newContent = ref('');
const newCat = ref<MemoryCategory>('preference');
const editingId = ref<string | null>(null);
const editingText = ref('');

const categories: Array<{ value: MemoryCategory; label: string }> = [
  { value: 'profile', label: '基础画像' },
  { value: 'preference', label: '偏好设置' },
  { value: 'study_context', label: '学习上下文' },
  { value: 'emotional_pattern', label: '情绪规律' },
];

const catLabel = (c: MemoryCategory): string =>
  categories.find((x) => x.value === c)?.label ?? c;

const filtered = computed(() =>
  activeCat.value === 'all' ? items.value : items.value.filter((i) => i.category === activeCat.value),
);

async function load(): Promise<void> {
  items.value = await memoryRepo.list();
}

onMounted(() => void load());

async function addItem(): Promise<void> {
  if (!newContent.value.trim()) return;
  await memoryRepo.create({
    category: newCat.value,
    content: newContent.value.trim(),
    source: 'manual',
    sourceMessageId: null,
  });
  newContent.value = '';
  await load();
}

function startEdit(item: MemoryItem): void {
  editingId.value = item.id;
  editingText.value = item.content;
}

async function saveEdit(id: string): Promise<void> {
  if (!editingText.value.trim()) return;
  await memoryRepo.update(id, { content: editingText.value.trim() });
  editingId.value = null;
  await load();
}

async function removeItem(id: string): Promise<void> {
  await memoryRepo.softDelete(id);
  await load();
}

async function clearAll(): Promise<void> {
  const ok = window.confirm('确定清空全部记忆条目吗？清空后后续对话将不再引用它们。');
  if (!ok) return;
  await memoryRepo.clearAll();
  await load();
}
</script>

<template>
  <div class="p-4 space-y-4">
    <section class="bg-surface rounded-2xl border border-line p-4 space-y-3">
      <div class="flex items-center justify-between gap-2">
        <div>
          <h2 class="text-sm font-semibold text-ink">自动提炼记忆</h2>
          <p class="text-xs text-ink-muted mt-0.5">关闭后管家不再自动保存对话中的记忆。</p>
        </div>
        <input
          v-model="settingsStore.settings.autoExtractMemory"
          type="checkbox"
          class="w-5 h-5 accent-[var(--accent-primary)]"
          @change="settingsStore.update({ autoExtractMemory: settingsStore.settings.autoExtractMemory })"
        />
      </div>

      <div class="flex gap-2">
        <select
          v-model="newCat"
          class="h-10 px-2.5 rounded-xl bg-subtle/70 border border-line text-xs text-ink"
        >
          <option v-for="c in categories" :key="c.value" :value="c.value">{{ c.label }}</option>
        </select>
        <input
          v-model="newContent"
          type="text"
          placeholder="手动添加一条记忆（如：晚间专注力更好）"
          class="flex-1 h-10 px-3 rounded-xl bg-subtle/70 border border-line text-xs text-ink"
          @keyup.enter="addItem"
        />
        <button
          type="button"
          class="w-10 h-10 rounded-xl bg-accent text-white flex items-center justify-center shrink-0"
          aria-label="添加记忆"
          @click="addItem"
        >
          <Plus class="w-4 h-4" />
        </button>
      </div>
    </section>

    <div class="flex items-center justify-between gap-2">
      <div class="flex gap-1.5 overflow-x-auto no-scrollbar">
        <button
          type="button"
          class="px-3 h-8 rounded-full text-xs border shrink-0"
          :class="activeCat === 'all' ? 'bg-accent text-white border-accent' : 'bg-surface border-line text-ink-muted'"
          @click="activeCat = 'all'"
        >
          全部 ({{ items.length }})
        </button>
        <button
          v-for="c in categories"
          :key="c.value"
          type="button"
          class="px-3 h-8 rounded-full text-xs border shrink-0"
          :class="activeCat === c.value ? 'bg-accent-soft text-accent border-accent font-medium' : 'bg-surface border-line text-ink-muted'"
          @click="activeCat = c.value"
        >
          {{ c.label }}
        </button>
      </div>
      <button
        v-if="items.length > 0"
        type="button"
        class="text-xs text-danger shrink-0"
        @click="clearAll"
      >
        清空
      </button>
    </div>

    <div v-if="filtered.length > 0" class="space-y-2.5">
      <article
        v-for="item in filtered"
        :key="item.id"
        class="bg-surface rounded-2xl border border-line p-3.5 space-y-2"
      >
        <div class="flex items-center justify-between gap-2 text-[11px]">
          <div class="flex items-center gap-1.5">
            <span class="px-2 py-0.5 rounded-full bg-accent-soft text-accent font-medium">
              {{ catLabel(item.category) }}
            </span>
            <span class="px-2 py-0.5 rounded-full bg-subtle text-ink-muted">
              {{ item.source === 'manual' ? '手动添加' : '对话提炼' }}
            </span>
          </div>
          <span class="text-ink-muted/80">{{ dayjs(item.updatedAt).format('MM-DD HH:mm') }}</span>
        </div>

        <template v-if="editingId === item.id">
          <input
            v-model="editingText"
            type="text"
            class="w-full h-9 px-3 rounded-lg bg-subtle border border-line text-xs text-ink"
          />
          <div class="flex justify-end gap-2">
            <button
              type="button"
              class="px-2.5 h-8 rounded-lg bg-subtle text-xs text-ink-muted inline-flex items-center gap-1"
              @click="editingId = null"
            >
              <X class="w-3 h-3" />
              <span>取消</span>
            </button>
            <button
              type="button"
              class="px-2.5 h-8 rounded-lg bg-success text-white text-xs inline-flex items-center gap-1"
              @click="saveEdit(item.id)"
            >
              <Check class="w-3 h-3" />
              <span>保存</span>
            </button>
          </div>
        </template>
        <div v-else class="flex items-start justify-between gap-2">
          <p class="text-sm text-ink leading-relaxed">{{ item.content }}</p>
          <div class="flex items-center gap-0.5 shrink-0">
            <button
              type="button"
              class="w-8 h-8 rounded-full flex items-center justify-center text-ink-muted hover:bg-subtle"
              @click="startEdit(item)"
            >
              <Pencil class="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              class="w-8 h-8 rounded-full flex items-center justify-center text-ink-muted hover:text-danger hover:bg-danger/10"
              @click="removeItem(item.id)"
            >
              <Trash2 class="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </article>
    </div>

    <div v-else class="bg-surface rounded-2xl border border-line p-8 text-center space-y-2">
      <div class="w-12 h-12 rounded-2xl bg-accent-soft text-accent mx-auto flex items-center justify-center">
        <BookMarked class="w-6 h-6" />
      </div>
      <p class="text-xs text-ink-muted">暂无记忆条目。删除任意记忆后，后续对话将立即不再引用。</p>
    </div>
  </div>
</template>
