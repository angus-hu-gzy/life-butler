<script setup lang="ts">
import { onMounted, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { ScanText, Trash2, X, Loader2, Bell, BookOpen, ListPlus } from 'lucide-vue-next';
import type { MemoAttachment } from '@/domain/types';
import { useMemoStore } from '@/modules/memos/memoStore';
import { extractImageWithVision, type VisionExtractResult } from '@/modules/memos/visionExtract';

const props = defineProps<{
  attachments: MemoAttachment[];
  memoId?: string;
  readonly?: boolean;
}>();

const emit = defineEmits<{
  remove: [attachmentId: string];
  ocrSaved: [payload: { attachmentId: string; ocrText: string; summary?: string }];
  appendChecklist: [items: string[]];
  createReminderFromOcr: [item: { title: string; triggerAt?: string }];
  createTaskFromOcr: [title: string];
}>();

const router = useRouter();
const memoStore = useMemoStore();

const urls = ref<Record<string, string>>({});
const previewAtt = ref<MemoAttachment | null>(null);
const extractingId = ref<string | null>(null);
const extractError = ref('');
const needVisionConfig = ref(false);
const lastResult = ref<VisionExtractResult | null>(null);

async function loadUrls(): Promise<void> {
  for (const att of props.attachments) {
    if (!urls.value[att.storageKey]) {
      const url = await memoStore.resolveDisplayUrl(att.storageKey);
      if (url) urls.value[att.storageKey] = url;
    }
  }
}

onMounted(() => void loadUrls());
watch(() => props.attachments, () => void loadUrls(), { deep: true });

async function handleExtract(att: MemoAttachment): Promise<void> {
  extractError.value = '';
  needVisionConfig.value = false;
  lastResult.value = null;
  extractingId.value = att.id;
  try {
    const res = await extractImageWithVision(att.storageKey);
    lastResult.value = res;
    emit('ocrSaved', {
      attachmentId: att.id,
      ocrText: res.ocrText,
      summary: res.summary,
    });
    if (props.memoId) {
      await memoStore.updateAttachmentOcr(props.memoId, att.id, res.ocrText, res.summary);
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : '识图失败';
    if (msg === 'NO_VISION_MODEL') {
      needVisionConfig.value = true;
      extractError.value = '尚未配置支持识图的模型（主力模型不支持或未开启独立识图模型）。';
    } else {
      extractError.value = msg;
    }
  } finally {
    extractingId.value = null;
  }
}
</script>

<template>
  <div v-if="attachments.length > 0" class="space-y-2.5">
    <div class="grid grid-cols-3 gap-2">
      <div
        v-for="att in attachments"
        :key="att.id"
        class="relative aspect-square rounded-xl overflow-hidden border border-line bg-subtle"
      >
        <img
          v-if="urls[att.storageKey]"
          :src="urls[att.storageKey]"
          alt="备忘图片"
          class="w-full h-full object-cover cursor-pointer"
          @click="previewAtt = att"
        />
        <div
          v-if="att.ocrText"
          class="absolute bottom-1 left-1 px-1.5 py-0.5 rounded-md bg-black/55 text-white text-[10px]"
        >
          已识图
        </div>
        <button
          v-if="!readonly"
          type="button"
          class="absolute top-1 right-1 w-6 h-6 rounded-full bg-black/55 text-white flex items-center justify-center"
          aria-label="删除图片"
          @click.stop="emit('remove', att.id)"
        >
          <Trash2 class="w-3.5 h-3.5" />
        </button>
      </div>
    </div>

    <!-- 全屏预览弹层 -->
    <div
      v-if="previewAtt"
      class="fixed inset-0 z-[60] bg-black/90 flex flex-col justify-between p-4 pt-safe pb-safe"
      @click.self="previewAtt = null"
    >
      <div class="flex items-center justify-between text-white">
        <span class="text-xs opacity-80">图片预览</span>
        <button
          type="button"
          class="w-10 h-10 rounded-full bg-white/15 flex items-center justify-center"
          aria-label="关闭预览"
          @click="previewAtt = null"
        >
          <X class="w-5 h-5" />
        </button>
      </div>

      <div class="flex-1 flex items-center justify-center overflow-auto py-3">
        <img
          v-if="urls[previewAtt.storageKey]"
          :src="urls[previewAtt.storageKey]"
          alt="原图预览"
          class="max-w-full max-h-full object-contain rounded-lg"
        />
      </div>

      <div class="space-y-2.5 bg-surface rounded-2xl p-3.5 text-ink max-h-[38dvh] overflow-y-auto">
        <div class="flex items-center justify-between gap-2">
          <span class="text-xs font-medium">AI 识图提取</span>
          <button
            type="button"
            :disabled="extractingId === previewAtt.id"
            class="min-h-[36px] px-3 rounded-xl bg-accent text-white text-xs font-medium flex items-center gap-1.5 disabled:opacity-50"
            @click="handleExtract(previewAtt)"
          >
            <Loader2 v-if="extractingId === previewAtt.id" class="w-3.5 h-3.5 animate-spin" />
            <ScanText v-else class="w-3.5 h-3.5" />
            <span>{{ extractingId === previewAtt.id ? '识别中...' : '提取文字与行动' }}</span>
          </button>
        </div>

        <div v-if="extractError" class="text-xs text-danger space-y-1.5">
          <p>{{ extractError }}</p>
          <button
            v-if="needVisionConfig"
            type="button"
            class="px-3 py-1.5 rounded-lg bg-accent-soft text-accent font-medium"
            @click="
              previewAtt = null;
              router.push('/settings');
            "
          >
            去设置配置独立识图模型
          </button>
        </div>

        <div v-if="lastResult || previewAtt.ocrText" class="space-y-2 text-xs">
          <p v-if="lastResult?.summary || previewAtt.extractedSummary" class="text-ink font-medium">
            摘要：{{ lastResult?.summary || previewAtt.extractedSummary }}
          </p>
          <div class="p-2.5 rounded-xl bg-subtle text-ink-muted whitespace-pre-wrap leading-relaxed">
            {{ lastResult?.ocrText || previewAtt.ocrText }}
          </div>

          <div v-if="lastResult" class="flex flex-wrap gap-1.5 pt-1">
            <button
              v-for="(rem, idx) in lastResult.suggestedReminders"
              :key="'r-' + idx"
              type="button"
              class="px-2.5 py-1.5 rounded-full bg-accent-soft text-accent inline-flex items-center gap-1"
              @click="emit('createReminderFromOcr', rem)"
            >
              <Bell class="w-3 h-3" />
              <span>转为提醒：{{ rem.title }}</span>
            </button>
            <button
              v-for="(task, idx) in lastResult.suggestedTasks"
              :key="'t-' + idx"
              type="button"
              class="px-2.5 py-1.5 rounded-full bg-success/15 text-success inline-flex items-center gap-1"
              @click="emit('createTaskFromOcr', task)"
            >
              <BookOpen class="w-3 h-3" />
              <span>转为学习任务：{{ task }}</span>
            </button>
            <button
              v-if="lastResult.suggestedChecklist.length > 0"
              type="button"
              class="px-2.5 py-1.5 rounded-full bg-subtle border border-line text-ink inline-flex items-center gap-1"
              @click="emit('appendChecklist', lastResult.suggestedChecklist)"
            >
              <ListPlus class="w-3 h-3" />
              <span>追加 {{ lastResult.suggestedChecklist.length }} 项到清单</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>
