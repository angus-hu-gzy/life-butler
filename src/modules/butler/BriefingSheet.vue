<script setup lang="ts">
import { computed, ref, watch } from 'vue';
import dayjs from 'dayjs';
import { Sun, Moon, X, CalendarArrowUp, Sparkles } from 'lucide-vue-next';
import { isOverdueReminder } from '@/domain/recurrence';
import { selectMicroActionOffline } from '@/domain/microActions';
import type { ReasoningTrace, Reminder, StudyTask } from '@/domain/types';
import { microActionLogRepo, reminderRepo, studyRepo } from '@/repositories/localRepos';
import { useStudyStore } from '@/modules/study/studyStore';
import { useSettingsStore } from '@/modules/settings/settingsStore';
import { isInDndWindow } from '@/modules/reminders/scheduler';
import EveningReviewForm from '@/modules/butler/EveningReviewForm.vue';
import ReasoningTraceCard from '@/modules/butler/ReasoningTraceCard.vue';

const props = defineProps<{
  open: boolean;
  kind: 'morning' | 'evening';
}>();

const emit = defineEmits<{
  close: [];
  chat: [prompt: string];
}>();

const settingsStore = useSettingsStore();
const studyStore = useStudyStore();

const reminders = ref<Reminder[]>([]);
const tasks = ref<StudyTask[]>([]);
const eveningTrace = ref<ReasoningTrace | null>(null);
const postponeMsg = ref('');

const todayStr = dayjs().format('YYYY-MM-DD');

const inDnd = computed(() => {
  const b = settingsStore.settings.briefing;
  return b.dndEnabled && b.dndBlockAutoLlm && isInDndWindow(b.dndEnabled, b.dndStart, b.dndEnd);
});

const todayReminders = computed(() =>
  reminders.value.filter(
    (r) =>
      r.status !== 'done' &&
      (isOverdueReminder(r) || dayjs(r.triggerAt).format('YYYY-MM-DD') === todayStr),
  ),
);

const strongCount = computed(() => todayReminders.value.filter((r) => r.level === 'strong').length);
const todayDoneTasks = computed(() =>
  tasks.value.filter((t) => t.scheduledDate === todayStr && t.status === 'done'),
);
const todayPendingTasks = computed(() =>
  tasks.value.filter((t) => t.scheduledDate <= todayStr && t.status !== 'done'),
);

watch(
  () => [props.open, props.kind] as const,
  async ([isOpen, kind]) => {
    if (!isOpen) return;
    postponeMsg.value = '';
    const [rList, tList, logs] = await Promise.all([
      reminderRepo.list(),
      studyRepo.listTasks(),
      microActionLogRepo.list({
        from: dayjs().subtract(30, 'day').format('YYYY-MM-DD'),
        to: todayStr,
      }),
    ]);
    reminders.value = rList;
    tasks.value = tList;
    if (kind === 'evening') {
      eveningTrace.value = selectMicroActionOffline('sleep', logs, new Date(), 5).reasoningTrace;
    } else {
      eveningTrace.value = null;
    }
  },
);

async function handlePostponeAll(): Promise<void> {
  const count = await studyStore.postponeAllIncompleteToday();
  tasks.value = await studyRepo.listTasks();
  postponeMsg.value = count > 0 ? `已将 ${count} 项未完成任务顺延到明天（含关联提醒）` : '今日没有待顺延任务';
}
</script>

<template>
  <div
    v-if="open"
    class="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-[2px]"
    @click.self="emit('close')"
  >
    <div
      class="w-full max-w-lg bg-surface rounded-t-3xl border-t border-line p-5 pb-safe space-y-4 max-h-[90dvh] overflow-y-auto"
    >
      <div class="flex items-center justify-between">
        <div class="flex items-center gap-2">
          <div class="w-9 h-9 rounded-xl bg-accent-soft text-accent flex items-center justify-center">
            <Sun v-if="kind === 'morning'" class="w-5 h-5" />
            <Moon v-else class="w-5 h-5" />
          </div>
          <div>
            <h3 class="text-base font-semibold text-ink">
              {{ kind === 'morning' ? '晨间简报' : '晚间轻复盘' }}
            </h3>
            <p class="text-[11px] text-ink-muted">
              {{ dayjs().format('YYYY-MM-DD dddd') }}
              <span v-if="inDnd">· 静默时段已熔断自动 AI 寄语</span>
            </p>
          </div>
        </div>
        <button
          type="button"
          class="w-10 h-10 rounded-full flex items-center justify-center text-ink-muted hover:bg-subtle"
          @click="emit('close')"
        >
          <X class="w-5 h-5" />
        </button>
      </div>

      <!-- 本地实时汇总（离线 100% 可用） -->
      <div class="grid grid-cols-2 gap-2.5 text-center">
        <template v-if="kind === 'morning'">
          <div class="rounded-2xl bg-subtle/60 p-3">
            <div class="text-[11px] text-ink-muted">今日待办提醒</div>
            <div class="text-xl font-bold text-ink mt-0.5">
              {{ todayReminders.length }}
              <span v-if="strongCount > 0" class="text-[11px] text-danger font-normal">
                （{{ strongCount }} 强）
              </span>
            </div>
          </div>
          <div class="rounded-2xl bg-subtle/60 p-3">
            <div class="text-[11px] text-ink-muted">今日学习任务</div>
            <div class="text-xl font-bold text-accent mt-0.5">{{ todayPendingTasks.length }}</div>
          </div>
        </template>
        <template v-else>
          <div class="rounded-2xl bg-success/10 p-3">
            <div class="text-[11px] text-success">今日已完成</div>
            <div class="text-xl font-bold text-success mt-0.5">{{ todayDoneTasks.length }}</div>
          </div>
          <div class="rounded-2xl bg-warning/10 p-3">
            <div class="text-[11px] text-warning">尚未完成</div>
            <div class="text-xl font-bold text-warning mt-0.5">{{ todayPendingTasks.length }}</div>
          </div>
        </template>
      </div>

      <div v-if="kind === 'morning'" class="space-y-2">
        <div class="text-xs font-semibold text-ink">今日重点</div>
        <div
          v-for="r in todayReminders.slice(0, 5)"
          :key="r.id"
          class="text-xs px-3 py-2 rounded-xl bg-subtle/60 flex items-center justify-between"
        >
          <span class="truncate">{{ r.title }}</span>
          <span class="text-ink-muted shrink-0 ml-2">{{ dayjs(r.triggerAt).format('HH:mm') }}</span>
        </div>
        <div
          v-for="t in todayPendingTasks.slice(0, 5)"
          :key="t.id"
          class="text-xs px-3 py-2 rounded-xl bg-accent-soft/40 flex items-center justify-between"
        >
          <span class="truncate">学习：{{ t.title }}</span>
          <span class="text-accent shrink-0 ml-2">{{ t.estimatedMinutes }} 分钟</span>
        </div>
        <p v-if="todayReminders.length === 0 && todayPendingTasks.length === 0" class="text-xs text-ink-muted py-2">
          今天安排很宽松，按自己的节奏来就好。
        </p>
      </div>

      <template v-else>
        <div class="flex gap-2">
          <button
            type="button"
            class="flex-1 min-h-[40px] rounded-xl bg-subtle border border-line text-xs text-ink inline-flex items-center justify-center gap-1"
            @click="handlePostponeAll"
          >
            <CalendarArrowUp class="w-3.5 h-3.5 text-warning" />
            <span>顺延未完成任务</span>
          </button>
          <button
            type="button"
            class="flex-1 min-h-[40px] rounded-xl bg-accent-soft text-accent text-xs font-medium inline-flex items-center justify-center gap-1"
            @click="
              emit('close');
              emit('chat', '今天结束了，陪我简单聊聊今天的感受吧。');
            "
          >
            <Sparkles class="w-3.5 h-3.5" />
            <span>和管家聊聊今天</span>
          </button>
        </div>
        <p v-if="postponeMsg" class="text-xs text-success">{{ postponeMsg }}</p>

        <EveningReviewForm />

        <ReasoningTraceCard v-if="eveningTrace" :trace="eveningTrace" />
      </template>
    </div>
  </div>
</template>
