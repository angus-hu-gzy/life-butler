<script setup lang="ts">
import { onBeforeUnmount, ref, watch } from 'vue';
import { Mic, MicOff, Sparkles, X, Check } from 'lucide-vue-next';
import { platformBridge } from '@/platform';

const props = defineProps<{
  open: boolean;
}>();

const emit = defineEmits<{
  close: [];
  saveDraft: [text: string];
  sendToButler: [text: string];
}>();

const available = ref(true);
const recording = ref(false);
const transcript = ref('');
const errorText = ref('');
const seconds = ref(0);
let timer: ReturnType<typeof setInterval> | null = null;

function stopTimer(): void {
  if (timer) {
    clearInterval(timer);
    timer = null;
  }
}

watch(
  () => props.open,
  async (isOpen) => {
    if (!isOpen) {
      stopTimer();
      if (recording.value) {
        await platformBridge.speech.cancel();
        recording.value = false;
      }
      return;
    }
    transcript.value = '';
    errorText.value = '';
    seconds.value = 0;
    available.value = await platformBridge.speech.isAvailable();
  },
);

onBeforeUnmount(() => {
  stopTimer();
  if (recording.value) {
    void platformBridge.speech.cancel();
  }
});

async function startRecording(): Promise<void> {
  errorText.value = '';
  try {
    recording.value = true;
    seconds.value = 0;
    timer = setInterval(() => {
      seconds.value += 1;
    }, 1000);
    await platformBridge.speech.start((partial) => {
      transcript.value = partial;
    });
  } catch (err) {
    stopTimer();
    recording.value = false;
    errorText.value =
      err instanceof Error ? err.message : '无法启动语音识别，请直接输入文字。';
  }
}

async function stopRecording(): Promise<void> {
  stopTimer();
  if (!recording.value) return;
  recording.value = false;
  const finalText = await platformBridge.speech.stop();
  if (finalText) transcript.value = finalText;
}

function formatDuration(sec: number): string {
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

async function handleCancel(): Promise<void> {
  stopTimer();
  if (recording.value) {
    await platformBridge.speech.cancel();
    recording.value = false;
  }
  emit('close');
}

function handleSave(): void {
  const text = transcript.value.trim();
  if (!text) return;
  emit('saveDraft', text);
}

function handleToButler(): void {
  const text = transcript.value.trim();
  if (!text) return;
  emit('sendToButler', text);
}
</script>

<template>
  <div
    v-if="open"
    class="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-[2px]"
    @click.self="handleCancel"
  >
    <div
      class="w-full max-w-lg bg-surface rounded-t-3xl border-t border-line p-5 pb-safe space-y-4"
    >
      <div class="flex items-center justify-between">
        <h3 class="text-base font-semibold text-ink">语音速记</h3>
        <button
          type="button"
          class="w-10 h-10 rounded-full flex items-center justify-center text-ink-muted hover:bg-subtle"
          aria-label="关闭"
          @click="handleCancel"
        >
          <X class="w-5 h-5" />
        </button>
      </div>

      <div v-if="!available" class="rounded-xl bg-warning/10 border border-warning/30 p-3 text-xs text-ink-muted">
        当前环境不支持原生语音识别（PC 浏览器或无麦克风权限），请直接在下方键盘输入后保存或交给管家整理。
      </div>

      <div class="flex flex-col items-center gap-2 py-2">
        <button
          v-if="available"
          type="button"
          class="w-16 h-16 rounded-full flex items-center justify-center transition active:scale-95"
          :class="
            recording
              ? 'bg-danger text-white ring-8 ring-danger/20 animate-pulse'
              : 'bg-accent text-white shadow-md'
          "
          :aria-label="recording ? '停止录音' : '开始录音'"
          @click="recording ? stopRecording() : startRecording()"
        >
          <MicOff v-if="recording" class="w-7 h-7" />
          <Mic v-else class="w-7 h-7" />
        </button>
        <div v-if="available" class="text-xs text-ink-muted">
          {{ recording ? `正在识别 · ${formatDuration(seconds)}（点击停止）` : '点击麦克风开始中文语音速记' }}
        </div>
      </div>

      <p v-if="errorText" class="text-xs text-danger">{{ errorText }}</p>

      <div>
        <label class="block text-xs text-ink-muted mb-1">转写草稿（可手动编辑）</label>
        <textarea
          v-model="transcript"
          rows="4"
          placeholder="口述内容将实时落在这里，也可直接键入..."
          class="w-full p-3 rounded-xl bg-subtle/70 border border-line text-sm text-ink focus:outline-none focus:border-accent resize-none"
        ></textarea>
      </div>

      <div class="grid grid-cols-2 gap-2.5">
        <button
          type="button"
          :disabled="!transcript.trim()"
          class="min-h-[44px] rounded-xl bg-subtle border border-line text-sm font-medium text-ink flex items-center justify-center gap-1.5 disabled:opacity-40"
          @click="handleSave"
        >
          <Check class="w-4 h-4" />
          <span>直接保存备忘</span>
        </button>
        <button
          type="button"
          :disabled="!transcript.trim()"
          class="min-h-[44px] rounded-xl bg-accent text-white text-sm font-medium flex items-center justify-center gap-1.5 disabled:opacity-40"
          @click="handleToButler"
        >
          <Sparkles class="w-4 h-4" />
          <span>交给管家整理</span>
        </button>
      </div>
    </div>
  </div>
</template>
