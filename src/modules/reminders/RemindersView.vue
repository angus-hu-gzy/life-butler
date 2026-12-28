<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import dayjs from 'dayjs';
import {
  AlarmClock,
  Bell,
  BookOpen,
  Check,
  ChevronRight,
  Clock,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
} from 'lucide-vue-next';
import {
  formatOverdueDuration,
  formatRecurrenceLabel,
  getEffectiveTriggerTime,
  type SnoozePreset,
} from '@/domain/recurrence';
import type { Reminder, ReminderLevel } from '@/domain/types';
import { useReminderStore } from '@/modules/reminders/reminderStore';
import { useStudyStore } from '@/modules/study/studyStore';
import ReminderFormSheet from '@/modules/reminders/ReminderFormSheet.vue';

const route = useRoute();
const router = useRouter();
const store = useReminderStore();
const studyStore = useStudyStore();

const activeSegment = ref<'all_pending' | 'today' | 'done'>('all_pending');
const formOpen = ref(false);
const editingReminder = ref<Reminder | null>(null);
const snoozeMenuId = ref<string | null>(null);

const sourceLabels: Record<Reminder['sourceType'], string> = {
  manual: '手动',
  agent: '管家',
  study_task: '学习任务',
  memo: '备忘',
};

const snoozeOptions: Array<{ preset: SnoozePreset; label: string }> = [
  { preset: '10m', label: '10 分钟后' },
  { preset: '30m', label: '30 分钟后' },
  { preset: '1h', label: '1 小时后' },
  { preset: 'tomorrow_morning', label: '明天早上' },
];

const pendingTotal = computed(
  () =>
    store.overdueReminders.length +
    store.todayReminders.length +
    store.upcomingReminders.length,
);

const studyBannerParts = computed(() => {
  const parts: string[] = [];
  if (studyStore.todayTasks.length > 0) {
    parts.push(`${studyStore.todayTasks.length} 项学习任务`);
  }
  if (studyStore.dueReviews.length > 0) {
    parts.push(`${studyStore.dueReviews.length} 项待复习`);
  }
  return parts;
});

const listEmptyText = computed(() => {
  if (activeSegment.value === 'all_pending') return '暂无待办日程，安心专注吧';
  if (activeSegment.value === 'today') return '今天暂无待办日程';
  return '还没有已完成的日程记录';
});

onMounted(() => {
  void store.load();
  void studyStore.load();
});

watch(
  () => route.path,
  (path) => {
    if (path === '/reminders') {
      void store.load();
      void studyStore.load();
    }
  },
);

function openCreate(): void {
  editingReminder.value = null;
  formOpen.value = true;
}

function openEdit(r: Reminder): void {
  editingReminder.value = r;
  formOpen.value = true;
}

async function handleSave(payload: {
  id?: string;
  title: string;
  note?: string;
  triggerAt: string;
  level: ReminderLevel;
  recurrence: Reminder['recurrence'];
}): Promise<void> {
  if (payload.id) {
    await store.update(payload.id, {
      title: payload.title,
      note: payload.note,
      triggerAt: payload.triggerAt,
      level: payload.level,
      recurrence: payload.recurrence,
      status: 'pending',
      snoozedUntil: null,
    });
  } else {
    await store.create(payload);
  }
  formOpen.value = false;
}

async function handleSnooze(id: string, preset: SnoozePreset): Promise<void> {
  snoozeMenuId.value = null;
  await store.snooze(id, preset);
}

function jumpToSource(r: Reminder): void {
  if (r.sourceType === 'study_task') {
    void router.push('/study');
  } else if (r.sourceType === 'memo') {
    void router.push('/memos');
  }
}

function openAiQuickReminder(): void {
  void router.push({
    path: '/butler',
    query: { prompt: '帮我创建一个提醒：' },
  });
}

function formatTrigger(r: Reminder): string {
  const iso = getEffectiveTriggerTime(r);
  const d = dayjs(iso);
  if (d.format('YYYY-MM-DD') === dayjs().format('YYYY-MM-DD')) {
    return `今天 ${d.format('HH:mm')}`;
  }
  if (d.format('YYYY-MM-DD') === dayjs().add(1, 'day').format('YYYY-MM-DD')) {
    return `明天 ${d.format('HH:mm')}`;
  }
  return d.format('MM-DD HH:mm');
}
</script>

<template>
  <div class="p-4 space-y-4">
    <!-- 顶部切换与 AI 快捷入口 -->
    <div class="flex items-center justify-between gap-2">
      <div class="flex-1 grid grid-cols-3 bg-subtle rounded-xl p-1 gap-1">
        <button
          type="button"
          class="min-h-[36px] rounded-lg text-xs font-medium transition"
          :class="activeSegment === 'all_pending' ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted'"
          @click="activeSegment = 'all_pending'"
        >
          待办 ({{ pendingTotal }})
        </button>
        <button
          type="button"
          class="min-h-[36px] rounded-lg text-xs font-medium transition"
          :class="activeSegment === 'today' ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted'"
          @click="activeSegment = 'today'"
        >
          今日 ({{ store.todayReminders.length + store.overdueReminders.length }})
        </button>
        <button
          type="button"
          class="min-h-[36px] rounded-lg text-xs font-medium transition"
          :class="activeSegment === 'done' ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted'"
          @click="activeSegment = 'done'"
        >
          已完成
        </button>
      </div>
      <button
        type="button"
        class="min-h-[44px] px-3 rounded-xl bg-accent-soft text-accent text-xs font-medium flex items-center gap-1 shrink-0 active:scale-95 transition"
        @click="openAiQuickReminder"
      >
        <Sparkles class="w-3.5 h-3.5" />
        <span>一句话设提醒</span>
      </button>
    </div>

    <!-- 待办 / 今日视图：逾期置顶，默认待办同时展示即将到来 -->
    <template v-if="activeSegment === 'all_pending' || activeSegment === 'today'">
      <button
        v-if="studyBannerParts.length > 0"
        type="button"
        class="w-full bg-accent-soft/70 hover:bg-accent-soft border border-accent/20 rounded-2xl px-3.5 py-2.5 flex items-center justify-between gap-2 text-left transition active:scale-[0.99]"
        @click="router.push('/study')"
      >
        <div class="flex items-center gap-2 min-w-0">
          <BookOpen class="w-4 h-4 text-accent shrink-0" />
          <span class="text-xs font-medium text-ink truncate">
            今日学习：{{ studyBannerParts.join(' · ') }}
          </span>
        </div>
        <span class="inline-flex items-center gap-0.5 text-xs font-medium text-accent shrink-0">
          <span>去学习</span>
          <ChevronRight class="w-3.5 h-3.5" />
        </span>
      </button>

      <section v-if="store.overdueReminders.length > 0" class="space-y-2">
        <div class="text-xs font-semibold text-warning flex items-center gap-1.5 px-1">
          <Clock class="w-3.5 h-3.5" />
          <span>逾期未处理（{{ store.overdueReminders.length }}）</span>
        </div>
        <article
          v-for="r in store.overdueReminders"
          :key="r.id"
          class="bg-surface rounded-2xl border border-warning/40 p-3.5 space-y-2.5"
        >
          <div class="flex items-start gap-3">
            <button
              type="button"
              class="w-7 h-7 mt-0.5 rounded-full border-2 border-warning flex items-center justify-center shrink-0 hover:bg-warning/10"
              aria-label="完成提醒"
              @click="store.complete(r.id)"
            >
              <Check class="w-3.5 h-3.5 text-warning" />
            </button>
            <div class="flex-1 min-w-0 cursor-pointer" @click="openEdit(r)">
              <div class="flex items-center gap-1.5">
                <span class="text-sm font-medium text-ink truncate">{{ r.title }}</span>
                <span
                  v-if="r.level === 'strong'"
                  class="text-[10px] px-1.5 py-0.5 rounded-full bg-danger/10 text-danger shrink-0"
                >
                  强提醒
                </span>
              </div>
              <p v-if="r.note" class="text-xs text-ink-muted mt-0.5 line-clamp-2">{{ r.note }}</p>
              <div class="flex flex-wrap items-center gap-1.5 mt-1.5 text-[11px]">
                <span class="px-2 py-0.5 rounded-full bg-warning/15 text-warning font-medium">
                  {{ formatOverdueDuration(r) }}
                </span>
                <span class="text-ink-muted">{{ formatTrigger(r) }}</span>
                <span class="px-1.5 py-0.5 rounded-full bg-subtle text-ink-muted">
                  {{ formatRecurrenceLabel(r.recurrence) }}
                </span>
              </div>
            </div>
            <button
              type="button"
              class="w-9 h-9 rounded-full flex items-center justify-center text-ink-muted hover:text-danger hover:bg-danger/10"
              aria-label="删除"
              @click="store.remove(r.id)"
            >
              <Trash2 class="w-4 h-4" />
            </button>
          </div>

          <div class="flex items-center gap-1.5 pl-10 flex-wrap">
            <button
              v-for="opt in snoozeOptions"
              :key="opt.preset"
              type="button"
              class="px-2.5 py-1 rounded-full text-[11px] bg-subtle text-ink-muted hover:text-ink"
              @click="handleSnooze(r.id, opt.preset)"
            >
              {{ opt.label }}
            </button>
          </div>
        </article>
      </section>

      <section v-if="store.todayReminders.length > 0" class="space-y-2">
        <div class="text-xs font-medium text-ink-muted px-1">今日待触发</div>
        <article
          v-for="r in store.todayReminders"
          :key="r.id"
          class="bg-surface rounded-2xl border border-line p-3.5 space-y-2"
        >
          <div class="flex items-start gap-3">
            <button
              type="button"
              class="w-7 h-7 mt-0.5 rounded-full border-2 border-line hover:border-success flex items-center justify-center shrink-0"
              aria-label="完成"
              @click="store.complete(r.id)"
            ></button>
            <div class="flex-1 min-w-0 cursor-pointer" @click="openEdit(r)">
              <div class="flex items-center gap-1.5">
                <span class="text-sm font-medium text-ink truncate">{{ r.title }}</span>
                <AlarmClock v-if="r.level === 'strong'" class="w-3.5 h-3.5 text-danger shrink-0" />
              </div>
              <p v-if="r.note" class="text-xs text-ink-muted mt-0.5 line-clamp-2">{{ r.note }}</p>
              <div class="flex flex-wrap items-center gap-1.5 mt-1.5 text-[11px] text-ink-muted">
                <span>{{ formatTrigger(r) }}</span>
                <span class="px-1.5 py-0.5 rounded-full bg-subtle">{{ formatRecurrenceLabel(r.recurrence) }}</span>
                <button
                  v-if="r.sourceType === 'study_task' || r.sourceType === 'memo'"
                  type="button"
                  class="px-1.5 py-0.5 rounded-full bg-accent-soft text-accent"
                  @click.stop="jumpToSource(r)"
                >
                  来自{{ sourceLabels[r.sourceType] }}
                </button>
                <span v-else-if="r.sourceType === 'agent'" class="px-1.5 py-0.5 rounded-full bg-accent-soft text-accent">
                  管家创建
                </span>
              </div>
            </div>
            <div class="flex items-center gap-0.5">
              <button
                type="button"
                class="w-9 h-9 rounded-full flex items-center justify-center text-ink-muted hover:bg-subtle"
                title="稍后提醒"
                @click="snoozeMenuId = snoozeMenuId === r.id ? null : r.id"
              >
                <Clock class="w-4 h-4" />
              </button>
              <button
                type="button"
                class="w-9 h-9 rounded-full flex items-center justify-center text-ink-muted hover:text-danger hover:bg-danger/10"
                title="删除"
                @click="store.remove(r.id)"
              >
                <Trash2 class="w-4 h-4" />
              </button>
            </div>
          </div>

          <div v-if="snoozeMenuId === r.id" class="flex items-center gap-1.5 pl-10 flex-wrap">
            <button
              v-for="opt in snoozeOptions"
              :key="opt.preset"
              type="button"
              class="px-2.5 py-1 rounded-full text-[11px] bg-subtle text-ink-muted hover:text-ink"
              @click="handleSnooze(r.id, opt.preset)"
            >
              {{ opt.label }}
            </button>
          </div>
        </article>
      </section>

      <section
        v-if="activeSegment === 'all_pending' && store.upcomingReminders.length > 0"
        class="space-y-2"
      >
        <div class="text-xs font-medium text-ink-muted px-1">即将到来</div>
        <article
          v-for="r in store.upcomingReminders"
          :key="r.id"
          class="bg-surface rounded-2xl border border-line p-3.5 flex items-start gap-3"
        >
          <button
            type="button"
            class="w-7 h-7 mt-0.5 rounded-full border-2 border-line hover:border-success flex items-center justify-center shrink-0"
            aria-label="完成"
            @click="store.complete(r.id)"
          ></button>
          <div class="flex-1 min-w-0 cursor-pointer" @click="openEdit(r)">
            <div class="flex items-center gap-1.5">
              <span class="text-sm font-medium text-ink truncate">{{ r.title }}</span>
              <span
                v-if="r.level === 'strong'"
                class="text-[10px] px-1.5 py-0.5 rounded-full bg-danger/10 text-danger shrink-0"
              >
                强提醒
              </span>
            </div>
            <p v-if="r.note" class="text-xs text-ink-muted mt-0.5 line-clamp-2">{{ r.note }}</p>
            <div class="flex flex-wrap items-center gap-1.5 mt-1.5 text-[11px] text-ink-muted">
              <span>{{ formatTrigger(r) }}</span>
              <span class="px-1.5 py-0.5 rounded-full bg-subtle">{{ formatRecurrenceLabel(r.recurrence) }}</span>
              <span v-if="r.sourceType !== 'manual'" class="px-1.5 py-0.5 rounded-full bg-accent-soft text-accent">
                {{ sourceLabels[r.sourceType] }}
              </span>
            </div>
          </div>
          <button
            type="button"
            class="w-9 h-9 rounded-full flex items-center justify-center text-ink-muted hover:text-danger hover:bg-danger/10"
            aria-label="删除"
            @click="store.remove(r.id)"
          >
            <Trash2 class="w-4 h-4" />
          </button>
        </article>
      </section>
    </template>

    <!-- 已完成 -->
    <template v-else>
      <section v-if="store.completedReminders.length > 0" class="space-y-2">
        <article
          v-for="r in store.completedReminders"
          :key="r.id"
          class="bg-surface/70 rounded-2xl border border-line p-3.5 flex items-center gap-3"
        >
          <div class="w-7 h-7 rounded-full bg-success/15 text-success flex items-center justify-center shrink-0">
            <Check class="w-4 h-4" />
          </div>
          <div class="flex-1 min-w-0">
            <div class="text-sm text-ink-muted line-through truncate">{{ r.title }}</div>
            <div class="text-[11px] text-ink-muted/80">{{ formatTrigger(r) }}</div>
          </div>
          <button
            type="button"
            class="w-9 h-9 rounded-full flex items-center justify-center text-ink-muted hover:bg-subtle"
            title="恢复待办"
            @click="store.reopen(r.id)"
          >
            <RotateCcw class="w-4 h-4" />
          </button>
          <button
            type="button"
            class="w-9 h-9 rounded-full flex items-center justify-center text-ink-muted hover:text-danger hover:bg-danger/10"
            title="删除"
            @click="store.remove(r.id)"
          >
            <Trash2 class="w-4 h-4" />
          </button>
        </article>
      </section>
    </template>

    <!-- 空状态 -->
    <div
      v-if="
        (activeSegment === 'all_pending' && pendingTotal === 0) ||
        (activeSegment === 'today' &&
          store.overdueReminders.length === 0 &&
          store.todayReminders.length === 0) ||
        (activeSegment === 'done' && store.completedReminders.length === 0)
      "
      class="bg-surface rounded-2xl border border-line p-8 text-center space-y-3"
    >
      <div class="w-12 h-12 rounded-2xl bg-accent-soft text-accent mx-auto flex items-center justify-center">
        <Bell class="w-6 h-6" />
      </div>
      <p class="text-sm text-ink-muted">{{ listEmptyText }}</p>
      <button
        type="button"
        class="min-h-[44px] px-5 rounded-full bg-accent text-white text-sm font-medium inline-flex items-center gap-1.5 active:scale-95 transition"
        @click="openCreate"
      >
        <Plus class="w-4 h-4" />
        <span>新建提醒</span>
      </button>
    </div>

    <!-- 底部悬浮新建按钮 -->
    <button
      type="button"
      class="fixed bottom-20 right-4 md:right-[calc(50%-15rem)] z-20 w-13 h-13 rounded-full bg-accent text-white shadow-lg flex items-center justify-center active:scale-95 transition"
      aria-label="新建提醒"
      @click="openCreate"
    >
      <Plus class="w-6 h-6" />
    </button>

    <ReminderFormSheet
      :open="formOpen"
      :editing="editingReminder"
      @close="formOpen = false"
      @save="handleSave"
    />
  </div>
</template>
