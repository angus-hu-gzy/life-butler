<script setup lang="ts">
import { computed, onBeforeUnmount, ref } from 'vue';
import dayjs from 'dayjs';
import { Check, Pause, Play, RotateCcw, Timer, Trash2 } from 'lucide-vue-next';
import { useStudyStore } from '@/modules/study/studyStore';
import ProgressRingSvg from '@/shared/components/ProgressRingSvg.vue';

const studyStore = useStudyStore();

const presets = [15, 25, 45, 60];
const mode = ref<'countdown' | 'stopwatch'>('countdown');
const plannedMinutes = ref(25);
const selectedTaskId = ref('');
const customTitle = ref('');

const running = ref(false);
const elapsedSec = ref(0);
const finishedNotice = ref(false);
let startedAtIso = '';
let tickTimer: ReturnType<typeof setInterval> | null = null;
let lastTickMs = 0;

const todayStr = dayjs().format('YYYY-MM-DD');
const todaySessions = computed(() =>
  studyStore.focusSessions.filter((s) => s.date === todayStr),
);

const activeLabel = computed(() => {
  if (selectedTaskId.value) {
    return studyStore.tasks.find((t) => t.id === selectedTaskId.value)?.title ?? '专注学习';
  }
  return customTitle.value.trim() || '自由专注';
});

const totalTargetSec = computed(() => plannedMinutes.value * 60);

const displayTime = computed(() => {
  if (mode.value === 'stopwatch') {
    const m = Math.floor(elapsedSec.value / 60);
    const s = elapsedSec.value % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  const remain = totalTargetSec.value - elapsedSec.value;
  if (remain >= 0) {
    const m = Math.floor(remain / 60);
    const s = remain % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  const over = Math.abs(remain);
  const m = Math.floor(over / 60);
  const s = over % 60;
  return `+${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
});

const ringPercent = computed(() => {
  if (mode.value === 'stopwatch') {
    return Math.min(100, Math.round(((elapsedSec.value % 1800) / 1800) * 100));
  }
  return Math.min(100, Math.round((elapsedSec.value / Math.max(1, totalTargetSec.value)) * 100));
});

const isOvertime = computed(
  () => mode.value === 'countdown' && elapsedSec.value >= totalTargetSec.value,
);

function playGentleChime(): void {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + i * 0.2);
      gain.gain.exponentialRampToValueAtTime(0.12, ctx.currentTime + i * 0.2 + 0.04);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.2 + 0.55);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + i * 0.2);
      osc.stop(ctx.currentTime + i * 0.2 + 0.6);
    });
  } catch {
    // 浏览器限制自动播放时静默忽略
  }
}

function stopInterval(): void {
  if (tickTimer) {
    clearInterval(tickTimer);
    tickTimer = null;
  }
}

function start(): void {
  if (running.value) return;
  if (!startedAtIso) startedAtIso = new Date().toISOString();
  running.value = true;
  lastTickMs = Date.now();
  tickTimer = setInterval(() => {
    const now = Date.now();
    const diffSec = Math.max(1, Math.round((now - lastTickMs) / 1000));
    lastTickMs = now;
    const prev = elapsedSec.value;
    elapsedSec.value += diffSec;
    if (
      mode.value === 'countdown' &&
      prev < totalTargetSec.value &&
      elapsedSec.value >= totalTargetSec.value &&
      !finishedNotice.value
    ) {
      finishedNotice.value = true;
      playGentleChime();
    }
  }, 1000);
}

function pause(): void {
  running.value = false;
  stopInterval();
}

function reset(): void {
  pause();
  elapsedSec.value = 0;
  finishedNotice.value = false;
  startedAtIso = '';
}

async function finishAndSave(): Promise<void> {
  pause();
  const actualMinutes = Math.max(1, Math.round(elapsedSec.value / 60));
  const task = studyStore.tasks.find((t) => t.id === selectedTaskId.value);
  await studyStore.logFocusSession({
    goalId: task?.goalId ?? null,
    taskId: task?.id ?? null,
    taskTitle: activeLabel.value,
    plannedMinutes: mode.value === 'countdown' ? plannedMinutes.value : actualMinutes,
    actualMinutes,
    completed: mode.value === 'countdown' ? elapsedSec.value >= totalTargetSec.value : true,
    startedAt: startedAtIso || new Date().toISOString(),
    endedAt: new Date().toISOString(),
  });
  reset();
}

function selectPreset(min: number): void {
  if (running.value) return;
  plannedMinutes.value = min;
  elapsedSec.value = 0;
  finishedNotice.value = false;
}

onBeforeUnmount(() => {
  stopInterval();
});
</script>

<template>
  <div class="space-y-4">
    <!-- 专注统计概览 -->
    <div class="grid grid-cols-3 gap-2 text-center">
      <div class="bg-surface rounded-2xl border border-line p-3">
        <div class="text-[11px] text-ink-muted">今日专注</div>
        <div class="text-lg font-bold text-accent tabular-nums mt-0.5">
          {{ studyStore.focusStats.todayMinutes }}m
        </div>
      </div>
      <div class="bg-surface rounded-2xl border border-line p-3">
        <div class="text-[11px] text-ink-muted">本周累计</div>
        <div class="text-lg font-bold text-ink tabular-nums mt-0.5">
          {{ studyStore.focusStats.thisWeekMinutes }}m
        </div>
      </div>
      <div class="bg-surface rounded-2xl border border-line p-3">
        <div class="text-[11px] text-ink-muted">较上周</div>
        <div
          class="text-lg font-bold tabular-nums mt-0.5"
          :class="
            studyStore.focusStats.diffMinutes > 0
              ? 'text-success'
              : studyStore.focusStats.diffMinutes < 0
                ? 'text-warning'
                : 'text-ink-muted'
          "
        >
          {{ studyStore.focusStats.diffMinutes >= 0 ? `+${studyStore.focusStats.diffMinutes}` : studyStore.focusStats.diffMinutes }}m
        </div>
      </div>
    </div>

    <!-- 主计时卡片 -->
    <section class="bg-surface rounded-2xl border border-line p-5 space-y-4 text-center">
      <div class="flex items-center justify-center gap-1.5 bg-subtle rounded-xl p-1 max-w-[220px] mx-auto">
        <button
          type="button"
          :disabled="running"
          class="flex-1 h-8 rounded-lg text-xs font-medium transition disabled:opacity-60"
          :class="mode === 'countdown' ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted'"
          @click="mode = 'countdown'; reset()"
        >
          倒计时
        </button>
        <button
          type="button"
          :disabled="running"
          class="flex-1 h-8 rounded-lg text-xs font-medium transition disabled:opacity-60"
          :class="mode === 'stopwatch' ? 'bg-surface text-ink shadow-sm' : 'text-ink-muted'"
          @click="mode = 'stopwatch'; reset()"
        >
          正向计时
        </button>
      </div>

      <div v-if="mode === 'countdown'" class="flex justify-center gap-2">
        <button
          v-for="min in presets"
          :key="min"
          type="button"
          :disabled="running"
          class="px-3 h-8 rounded-full text-xs border transition disabled:opacity-50"
          :class="
            plannedMinutes === min
              ? 'bg-accent-soft border-accent text-accent font-medium'
              : 'bg-subtle/60 border-line text-ink-muted'
          "
          @click="selectPreset(min)"
        >
          {{ min }}m
        </button>
      </div>

      <!-- 大圆环计时显示 -->
      <div class="relative inline-flex items-center justify-center mx-auto my-1">
        <ProgressRingSvg :percent="ringPercent" :size="172" :stroke-width="10" />
        <div class="absolute inset-0 flex flex-col items-center justify-center bg-surface rounded-full m-[14px]">
          <span
            class="text-3xl font-bold tabular-nums tracking-tight"
            :class="isOvertime ? 'text-success' : 'text-ink'"
          >
            {{ displayTime }}
          </span>
          <span class="text-[11px] text-ink-muted mt-1 max-w-[110px] truncate">
            {{ isOvertime ? '已达成 · 继续中' : activeLabel }}
          </span>
        </div>
      </div>

      <!-- 绑定任务 -->
      <div class="space-y-2 text-left">
        <select
          v-model="selectedTaskId"
          class="w-full h-10 px-3 rounded-xl bg-subtle/70 border border-line text-xs text-ink"
        >
          <option value="">自由专注（可手动填主题）</option>
          <option v-for="t in studyStore.todayTasks" :key="t.id" :value="t.id">
            关联任务：{{ t.title }}
          </option>
        </select>
        <input
          v-if="!selectedTaskId"
          v-model="customTitle"
          type="text"
          placeholder="本次专注内容（如：精读第三章 / 写 C 语言作业）"
          class="w-full h-10 px-3 rounded-xl bg-subtle/70 border border-line text-xs text-ink"
        />
      </div>

      <!-- 控制按钮 -->
      <div class="flex items-center justify-center gap-2.5 pt-1">
        <button
          v-if="!running"
          type="button"
          class="min-h-[44px] px-6 rounded-full bg-accent text-white text-sm font-medium inline-flex items-center gap-1.5 active:scale-95 transition"
          @click="start"
        >
          <Play class="w-4 h-4" />
          <span>{{ elapsedSec > 0 ? '继续专注' : '开始专注' }}</span>
        </button>
        <button
          v-else
          type="button"
          class="min-h-[44px] px-6 rounded-full bg-warning text-white text-sm font-medium inline-flex items-center gap-1.5 active:scale-95 transition"
          @click="pause"
        >
          <Pause class="w-4 h-4" />
          <span>暂停</span>
        </button>

        <button
          v-if="elapsedSec > 0"
          type="button"
          class="min-h-[44px] px-4 rounded-full bg-success text-white text-xs font-medium inline-flex items-center gap-1"
          @click="finishAndSave"
        >
          <Check class="w-4 h-4" />
          <span>完成并记录</span>
        </button>

        <button
          v-if="elapsedSec > 0"
          type="button"
          class="w-11 h-11 rounded-full bg-subtle border border-line text-ink-muted flex items-center justify-center"
          title="重置"
          @click="reset"
        >
          <RotateCcw class="w-4 h-4" />
        </button>
      </div>
      <p class="text-[11px] text-ink-muted">
        借鉴 growth-dashboard：倒计时到点柔和响铃但不强行停表，方便记录真实专注时长。
      </p>
    </section>

    <!-- 今日专注历史 -->
    <section class="space-y-2">
      <div class="text-xs font-semibold text-ink px-1">
        今日专注记录（{{ todaySessions.length }}）
      </div>
      <div v-if="todaySessions.length > 0" class="space-y-2">
        <div
          v-for="s in todaySessions"
          :key="s.id"
          class="bg-surface rounded-2xl border border-line px-3.5 py-3 flex items-center gap-3"
        >
          <div class="w-8 h-8 rounded-xl bg-accent-soft text-accent flex items-center justify-center shrink-0">
            <Timer class="w-4 h-4" />
          </div>
          <div class="flex-1 min-w-0">
            <div class="text-xs font-medium text-ink truncate">{{ s.taskTitle }}</div>
            <div class="text-[11px] text-ink-muted">
              {{ dayjs(s.startedAt).format('HH:mm') }} - {{ dayjs(s.endedAt).format('HH:mm') }} · 实际 {{ s.actualMinutes }} 分钟
            </div>
          </div>
          <button
            type="button"
            class="w-8 h-8 rounded-full flex items-center justify-center text-ink-muted hover:text-danger"
            @click="studyStore.deleteFocusSession(s.id)"
          >
            <Trash2 class="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
      <div v-else class="bg-surface rounded-2xl border border-line p-5 text-center text-xs text-ink-muted">
        今天还没有专注记录，点「开始专注」记下第一颗番茄吧。
      </div>
    </section>
  </div>
</template>
