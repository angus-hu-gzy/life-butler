<script setup lang="ts">
import { nextTick, onMounted, ref, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import {
  Leaf,
  LineChart,
  Mic,
  Moon,
  RotateCw,
  Send,
  Sparkles,
  Sun,
  WifiOff,
} from 'lucide-vue-next';
import { groupActionCards } from '@/agent/cardGrouping';
import type { ActionCard, TonePreset } from '@/domain/types';
import { useButlerStore } from '@/modules/butler/butlerStore';
import { useSettingsStore } from '@/modules/settings/settingsStore';
import MoodCheckInBar from '@/modules/butler/MoodCheckInBar.vue';
import MoodWeeklyReviewSheet from '@/modules/butler/MoodWeeklyReviewSheet.vue';
import BriefingSheet from '@/modules/butler/BriefingSheet.vue';
import ReasoningTraceCard from '@/modules/butler/ReasoningTraceCard.vue';
import ActionResultCard from '@/shared/components/ActionResultCard.vue';
import ActionConfirmCard from '@/shared/components/ActionConfirmCard.vue';
import BatchActionConfirmCard from '@/shared/components/BatchActionConfirmCard.vue';
import VoiceRecorderSheet from '@/shared/components/VoiceRecorderSheet.vue';

const route = useRoute();
const router = useRouter();
const butlerStore = useButlerStore();
const settingsStore = useSettingsStore();

const inputText = ref('');
const scrollBox = ref<HTMLElement | null>(null);
const moodSheetOpen = ref(false);
const briefingOpen = ref(false);
const briefingKind = ref<'morning' | 'evening'>('morning');
const voiceOpen = ref(false);
const isOffline = ref(typeof navigator !== 'undefined' ? !navigator.onLine : false);

const toneOptions: Array<{ value: TonePreset; label: string }> = [
  { value: 'gentle', label: '温和陪伴' },
  { value: 'coach', label: '理性教练' },
  { value: 'friend', label: '轻松好友' },
];

function scrollToBottom(): void {
  void nextTick(() => {
    if (scrollBox.value) {
      scrollBox.value.scrollTop = scrollBox.value.scrollHeight;
    }
  });
}

onMounted(async () => {
  await butlerStore.load();
  window.addEventListener('online', () => { isOffline.value = false; });
  window.addEventListener('offline', () => { isOffline.value = true; });
  handleQueryParams();
  scrollToBottom();
});

watch(() => route.query, handleQueryParams);
watch(() => [butlerStore.messages.length, butlerStore.streamingDraft], scrollToBottom);

function handleQueryParams(): void {
  const prompt = route.query.prompt;
  if (typeof prompt === 'string' && prompt.trim()) {
    inputText.value = prompt;
    void router.replace({ path: '/butler', query: {} });
  }
  const b = route.query.briefing;
  if (b === 'morning' || b === 'evening') {
    briefingKind.value = b;
    briefingOpen.value = true;
    void router.replace({ path: '/butler', query: {} });
  }
}

async function submit(): Promise<void> {
  const text = inputText.value.trim();
  if (!text) return;
  inputText.value = '';
  await butlerStore.sendMessage(text);
}

function handleViewCard(card: ActionCard): void {
  const mod = card.targetRef?.module;
  if (mod === 'reminders') void router.push('/reminders');
  else if (mod === 'study') void router.push('/study');
  else if (mod === 'memos') void router.push('/memos');
  else if (mod === 'memory') void router.push('/memory');
}

function openBriefing(kind: 'morning' | 'evening'): void {
  briefingKind.value = kind;
  briefingOpen.value = true;
}

function handleVoiceReady(text: string): void {
  voiceOpen.value = false;
  inputText.value = text;
}
</script>

<template>
  <div class="flex flex-col h-[calc(100dvh-3.5rem-4.25rem)] max-h-[calc(100dvh-3.5rem-4.25rem)]">
    <!-- 顶部语气切换与快捷栏 -->
    <div class="px-4 pt-3 pb-2 space-y-2.5 shrink-0">
      <div class="flex items-center gap-1.5 bg-subtle rounded-xl p-1">
        <button
          v-for="t in toneOptions"
          :key="t.value"
          type="button"
          class="flex-1 h-8 rounded-lg text-xs font-medium transition"
          :class="
            settingsStore.settings.tonePreset === t.value
              ? 'bg-surface text-accent shadow-sm'
              : 'text-ink-muted'
          "
          @click="settingsStore.update({ tonePreset: t.value })"
        >
          {{ t.label }}
        </button>
      </div>

      <MoodCheckInBar @logged="butlerStore.updatePetFromMood" />

      <div class="flex gap-1.5 overflow-x-auto no-scrollbar">
        <button
          type="button"
          class="px-3 h-8 rounded-full bg-surface border border-line text-xs text-ink inline-flex items-center gap-1 shrink-0"
          @click="openBriefing('morning')"
        >
          <Sun class="w-3.5 h-3.5 text-warning" />
          <span>晨间简报</span>
        </button>
        <button
          type="button"
          class="px-3 h-8 rounded-full bg-surface border border-line text-xs text-ink inline-flex items-center gap-1 shrink-0"
          @click="openBriefing('evening')"
        >
          <Moon class="w-3.5 h-3.5 text-accent" />
          <span>晚间复盘</span>
        </button>
        <button
          type="button"
          class="px-3 h-8 rounded-full bg-surface border border-line text-xs text-ink inline-flex items-center gap-1 shrink-0"
          @click="moodSheetOpen = true"
        >
          <LineChart class="w-3.5 h-3.5 text-success" />
          <span>情绪趋势</span>
        </button>
        <button
          type="button"
          class="px-3 h-8 rounded-full bg-accent-soft text-accent text-xs font-medium inline-flex items-center gap-1 shrink-0"
          @click="butlerStore.triggerOfflineMicroAction('fatigue')"
        >
          <Leaf class="w-3.5 h-3.5" />
          <span>放松一下</span>
        </button>
      </div>

      <div
        v-if="isOffline"
        class="rounded-xl bg-warning/10 border border-warning/30 px-3 py-1.5 text-[11px] text-warning flex items-center gap-1.5"
      >
        <WifiOff class="w-3.5 h-3.5 shrink-0" />
        <span>当前离线：可正常使用「晨晚简报」「情绪打卡」与「放松一下」本地微行动。</span>
      </div>
    </div>

    <!-- 对话滚动区 -->
    <div ref="scrollBox" class="flex-1 overflow-y-auto px-4 py-2 space-y-3">
      <div
        v-if="!butlerStore.hasMessages"
        class="bg-surface rounded-2xl border border-line p-5 text-center space-y-2 my-4"
      >
        <div class="w-10 h-10 rounded-2xl bg-accent-soft text-accent mx-auto flex items-center justify-center">
          <Sparkles class="w-5 h-5" />
        </div>
        <div class="text-sm font-semibold text-ink">我是「{{ settingsStore.settings.butlerName }}」</div>
        <p class="text-xs text-ink-muted leading-relaxed">
          你可以随时让我跨板块记备忘、设提醒、拆学习计划，也可以只是累了聊聊今天。
        </p>
        <div class="flex flex-wrap justify-center gap-1.5 pt-2">
          <button
            type="button"
            class="px-3 py-1.5 rounded-full bg-subtle text-[11px] text-ink"
            @click="inputText = '帮我建一条提醒：明天上午 9 点去图书馆还书'"
          >
            试着建条提醒
          </button>
          <button
            type="button"
            class="px-3 py-1.5 rounded-full bg-subtle text-[11px] text-ink"
            @click="inputText = '今天太累了学不动，帮我看看学习任务'"
          >
            累了想顺延任务
          </button>
        </div>
      </div>

      <div
        v-for="msg in butlerStore.messages"
        :key="msg.id"
        class="space-y-2"
        :class="msg.role === 'user' ? 'flex flex-col items-end' : 'flex flex-col items-start'"
      >
        <div
          v-if="msg.content"
          class="max-w-[86%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed whitespace-pre-wrap"
          :class="
            msg.role === 'user'
              ? 'bg-accent text-white rounded-br-md'
              : msg.crisisFlag
                ? 'bg-surface border-2 border-warning text-ink rounded-bl-md'
                : 'bg-surface border border-line text-ink rounded-bl-md'
          "
        >
          {{ msg.content }}
        </div>

        <div
          v-for="group in groupActionCards(msg.actionCards)"
          :key="group.key"
          class="w-full max-w-[92%]"
        >
          <ActionResultCard
            v-if="group.kind === 'tier1'"
            :card="group.card"
            @view="handleViewCard"
            @undo="butlerStore.handleUndo(msg.id, $event)"
          />
          <ActionConfirmCard
            v-else-if="group.kind === 'tier2_single'"
            :card="group.card"
            @confirm="butlerStore.handleConfirm(msg.id, $event)"
            @cancel="butlerStore.handleCancel(msg.id, $event)"
          />
          <BatchActionConfirmCard
            v-else
            :cards="group.cards"
            :busy="butlerStore.batchBusyKey === group.key"
            @confirm-batch="butlerStore.handleBatchConfirm(msg.id, $event, group.key)"
            @cancel-batch="butlerStore.handleBatchCancel(msg.id, $event)"
          />
        </div>

        <div v-if="msg.reasoningTrace" class="w-full max-w-[94%]">
          <ReasoningTraceCard :trace="msg.reasoningTrace" />
        </div>
      </div>

      <!-- 流式占位 -->
      <div v-if="butlerStore.streaming" class="flex flex-col items-start">
        <div class="max-w-[86%] rounded-2xl rounded-bl-md bg-surface border border-line px-3.5 py-2.5 text-sm text-ink whitespace-pre-wrap">
          {{ butlerStore.streamingDraft || '思考中...' }}
        </div>
      </div>

      <!-- 错误重试 -->
      <div
        v-if="butlerStore.errorText"
        class="rounded-xl bg-danger/10 border border-danger/30 px-3 py-2 text-xs text-danger flex items-center justify-between gap-2"
      >
        <span>{{ butlerStore.errorText }}</span>
        <button
          v-if="butlerStore.lastFailedPrompt"
          type="button"
          class="px-2.5 py-1 rounded-lg bg-surface border border-danger/30 text-danger shrink-0 inline-flex items-center gap-1"
          @click="butlerStore.sendMessage(butlerStore.lastFailedPrompt)"
        >
          <RotateCw class="w-3 h-3" />
          <span>重试</span>
        </button>
      </div>
    </div>

    <!-- 底部输入条 -->
    <div class="px-4 py-2.5 bg-canvas/95 border-t border-line shrink-0 flex items-end gap-2">
      <button
        type="button"
        class="w-11 h-11 rounded-full bg-surface border border-line text-accent flex items-center justify-center shrink-0 active:scale-95 transition"
        aria-label="语音输入"
        @click="voiceOpen = true"
      >
        <Mic class="w-5 h-5" />
      </button>
      <textarea
        v-model="inputText"
        rows="1"
        placeholder="说点什么、记个事、或调整计划..."
        class="flex-1 max-h-24 min-h-[44px] px-3.5 py-2.5 rounded-2xl bg-surface border border-line text-sm text-ink resize-none focus:outline-none focus:border-accent"
        @keydown.enter.exact.prevent="submit"
      ></textarea>
      <button
        type="button"
        :disabled="butlerStore.streaming || !inputText.trim()"
        class="w-11 h-11 rounded-full bg-accent text-white flex items-center justify-center shrink-0 disabled:opacity-40 active:scale-95 transition"
        aria-label="发送"
        @click="submit"
      >
        <Send class="w-4 h-4" />
      </button>
    </div>

    <MoodWeeklyReviewSheet :open="moodSheetOpen" @close="moodSheetOpen = false" />
    <BriefingSheet
      :open="briefingOpen"
      :kind="briefingKind"
      @close="briefingOpen = false"
      @chat="butlerStore.sendMessage"
    />
    <VoiceRecorderSheet
      :open="voiceOpen"
      @close="voiceOpen = false"
      @save-draft="handleVoiceReady"
      @send-to-butler="handleVoiceReady"
    />
  </div>
</template>
