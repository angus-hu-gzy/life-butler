import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import dayjs from 'dayjs';
import { confirmTier2Card, runAgentTurn, undoActionCard } from '@/agent/orchestrator';
import { selectMicroActionOffline } from '@/domain/microActions';
import type { ActionCard, ChatMessage, MoodScore, ReasoningTrace } from '@/domain/types';
import { chatRepo, microActionLogRepo } from '@/repositories/localRepos';
import { useReminderStore } from '@/modules/reminders/reminderStore';
import { useStudyStore } from '@/modules/study/studyStore';
import { useMemoStore } from '@/modules/memos/memoStore';
import type { PetMood } from '@/modules/butler/FatFishPet.vue';

export const useButlerStore = defineStore('butler', () => {
  const sessionId = ref<string | null>(null);
  const messages = ref<ChatMessage[]>([]);
  const streaming = ref(false);
  const streamingDraft = ref('');
  const errorText = ref('');
  const lastFailedPrompt = ref('');
  const batchBusyKey = ref<string | null>(null);
  const petMood = ref<PetMood>('calm');
  const petBubble = ref('');
  const petThought = ref('');

  const hasMessages = computed(() => messages.value.length > 0);

  async function syncModule(module: 'reminders' | 'study' | 'memos' | 'mood' | 'memory'): Promise<void> {
    if (module === 'reminders') await useReminderStore().load();
    if (module === 'study') await useStudyStore().load();
    if (module === 'memos') await useMemoStore().load();
  }

  async function load(): Promise<void> {
    const sessions = await chatRepo.listSessions();
    if (sessions.length > 0) {
      sessionId.value = sessions[0].id;
    } else {
      const created = await chatRepo.createSession('日常管家');
      sessionId.value = created.id;
    }
    messages.value = await chatRepo.listMessages(sessionId.value);
  }

  function updatePetFromMood(score: MoodScore): void {
    if (score >= 4) {
      petMood.value = 'spark';
      petBubble.value = '状态很棒！稳稳保持节奏～';
    } else if (score === 3) {
      petMood.value = 'calm';
      petBubble.value = '平平稳稳的一天，也很好。';
    } else if (score === 2) {
      petMood.value = 'sleepy';
      petBubble.value = '有点累了呀，别太勉强自己。';
    } else {
      petMood.value = 'stressed';
      petBubble.value = '抱抱，先停一停做个慢呼吸吧。';
    }
  }

  async function sendMessage(text: string): Promise<void> {
    const trimmed = text.trim();
    if (!trimmed || streaming.value) return;
    if (!sessionId.value) await load();

    errorText.value = '';
    lastFailedPrompt.value = '';
    streaming.value = true;
    streamingDraft.value = '';

    const userMsg = await chatRepo.addMessage({
      sessionId: sessionId.value!,
      role: 'user',
      content: trimmed,
      actionCards: [],
    });
    messages.value.push(userMsg);

    try {
      const result = await runAgentTurn({
        sessionId: sessionId.value!,
        userMessage: trimmed,
        history: messages.value.slice(0, -1),
        onStreamDelta: (delta) => {
          streamingDraft.value += delta;
        },
        ctx: {
          messageId: userMsg.id,
          onDataChanged: syncModule,
        },
      });

      const assistantMsg = await chatRepo.addMessage({
        sessionId: sessionId.value!,
        role: 'assistant',
        content: result.content,
        actionCards: result.actionCards,
        reasoningTrace: result.reasoningTrace,
        crisisFlag: result.crisisFlag,
      });
      messages.value.push(assistantMsg);

      if (result.crisisFlag) {
        petMood.value = 'stressed';
        petBubble.value = '我一直都在，记得联系信任的人或拨打 12356。';
      } else if (result.reasoningTrace?.microActionTitle) {
        petMood.value = 'sleepy';
        petBubble.value = `试试「${result.reasoningTrace.microActionTitle}」吧`;
        petThought.value = '3~5 分钟就好';
      } else if (result.content) {
        petBubble.value = result.content.replace(/[#*`]/g, '').slice(0, 38);
        petThought.value = '';
      }
    } catch (err) {
      lastFailedPrompt.value = trimmed;
      errorText.value = err instanceof Error ? err.message : '回复失败，请稍后重试';
    } finally {
      streaming.value = false;
      streamingDraft.value = '';
    }
  }

  async function triggerOfflineMicroAction(
    contextTag: 'eye' | 'neck' | 'anxiety' | 'sleep' | 'fatigue' = 'fatigue',
  ): Promise<void> {
    if (!sessionId.value) await load();
    const logs = await microActionLogRepo.list({
      from: dayjs().subtract(30, 'day').format('YYYY-MM-DD'),
      to: dayjs().format('YYYY-MM-DD'),
    });
    const { action, reasoningTrace } = selectMicroActionOffline(contextTag, logs, new Date(), 5);
    const msg = await chatRepo.addMessage({
      sessionId: sessionId.value!,
      role: 'assistant',
      content: `给你挑了一个 ${action.minutes} 分钟的轻放松动作，离线也能直接看：`,
      actionCards: [],
      reasoningTrace: reasoningTrace as ReasoningTrace,
    });
    messages.value.push(msg);
    petMood.value = 'calm';
    petBubble.value = `陪你做「${action.title}」～`;
  }

  async function mutateMessageCard(messageId: string, updatedCard: ActionCard): Promise<void> {
    const msg = messages.value.find((m) => m.id === messageId);
    if (!msg) return;
    const nextCards = msg.actionCards.map((c) => (c.cardId === updatedCard.cardId ? updatedCard : c));
    msg.actionCards = nextCards;
    await chatRepo.updateMessage(messageId, { actionCards: nextCards });
  }

  async function handleUndo(messageId: string, card: ActionCard): Promise<void> {
    const res = await undoActionCard(card, false, { onDataChanged: syncModule });
    if (res.status === 'conflict') {
      const ok = window.confirm('该内容在你刚才手动修改过，确定仍要撤销这次自动操作吗？');
      if (!ok) return;
      await undoActionCard(card, true, { onDataChanged: syncModule });
      await mutateMessageCard(messageId, { ...card, status: 'undone' });
    } else if (res.status === 'undone') {
      await mutateMessageCard(messageId, { ...card, status: 'undone' });
    }
  }

  async function handleConfirm(messageId: string, card: ActionCard): Promise<void> {
    const res = await confirmTier2Card(card, { onDataChanged: syncModule });
    await mutateMessageCard(messageId, res.card);
    if (!res.ok && res.error) {
      errorText.value = res.error;
    }
  }

  async function handleCancel(messageId: string, card: ActionCard): Promise<void> {
    await mutateMessageCard(messageId, { ...card, status: 'cancelled' });
  }

  async function handleBatchConfirm(
    messageId: string,
    payload: { selectedIds: string[]; allPendingIds: string[] },
    groupKey?: string,
  ): Promise<void> {
    if (batchBusyKey.value) return;
    const msg = messages.value.find((m) => m.id === messageId);
    if (!msg) return;

    batchBusyKey.value = groupKey ?? messageId;
    errorText.value = '';
    const selectedSet = new Set(payload.selectedIds);
    const pendingSet = new Set(payload.allPendingIds);
    const touchedModules = new Set<'reminders' | 'study' | 'memos' | 'mood' | 'memory'>();
    const errors: string[] = [];

    try {
      const nextCards: ActionCard[] = [];
      for (const card of msg.actionCards) {
        if (!pendingSet.has(card.cardId) || card.status !== 'pending_confirm') {
          nextCards.push(card);
          continue;
        }
        if (!selectedSet.has(card.cardId)) {
          nextCards.push({ ...card, status: 'cancelled' });
          continue;
        }
        const res = await confirmTier2Card(card, {
          onDataChanged: async (mod) => {
            touchedModules.add(mod);
          },
        });
        nextCards.push(res.card);
        if (!res.ok && res.error) {
          errors.push(res.error);
        }
      }

      msg.actionCards = nextCards;
      await chatRepo.updateMessage(messageId, { actionCards: nextCards });
      for (const mod of touchedModules) {
        await syncModule(mod);
      }
      if (errors.length > 0) {
        errorText.value = `部分操作未完成：${errors[0]}${errors.length > 1 ? `（共 ${errors.length} 项）` : ''}`;
      }
    } finally {
      batchBusyKey.value = null;
    }
  }

  async function handleBatchCancel(messageId: string, allPendingIds: string[]): Promise<void> {
    if (batchBusyKey.value) return;
    const msg = messages.value.find((m) => m.id === messageId);
    if (!msg) return;

    const pendingSet = new Set(allPendingIds);
    const nextCards = msg.actionCards.map((card) =>
      pendingSet.has(card.cardId) && card.status === 'pending_confirm'
        ? { ...card, status: 'cancelled' as const }
        : card,
    );
    msg.actionCards = nextCards;
    await chatRepo.updateMessage(messageId, { actionCards: nextCards });
  }

  return {
    sessionId,
    messages,
    streaming,
    streamingDraft,
    errorText,
    lastFailedPrompt,
    batchBusyKey,
    petMood,
    petBubble,
    petThought,
    hasMessages,
    load,
    updatePetFromMood,
    sendMessage,
    triggerOfflineMicroAction,
    handleUndo,
    handleConfirm,
    handleCancel,
    handleBatchConfirm,
    handleBatchCancel,
  };
});
