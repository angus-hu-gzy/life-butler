<script setup lang="ts">
import { ref } from 'vue';
import { Brain, Check, Plus, RotateCcw, Trash2 } from 'lucide-vue-next';
import { useStudyStore } from '@/modules/study/studyStore';
import { EBBINGHAUS_STAGE_LABELS } from '@/modules/study/ebbinghaus';

const studyStore = useStudyStore();

const newTitle = ref('');
const newNote = ref('');
const showUpcoming = ref(false);
const showMastered = ref(false);

async function addItem(): Promise<void> {
  if (!newTitle.value.trim()) return;
  await studyStore.enrollReview({
    title: newTitle.value.trim(),
    note: newNote.value.trim() || undefined,
  });
  newTitle.value = '';
  newNote.value = '';
}
</script>

<template>
  <div class="space-y-4">
    <!-- 新增复习知识点 -->
    <section class="bg-surface rounded-2xl border border-line p-3.5 space-y-2.5">
      <div class="text-xs font-semibold text-ink">添加间隔复习知识点（1 / 3 / 7 / 14 天）</div>
      <input
        v-model="newTitle"
        type="text"
        placeholder="如：C 语言二级指针与数组名区别"
        class="w-full h-10 px-3 rounded-xl bg-subtle/70 border border-line text-xs text-ink"
        @keyup.enter="addItem"
      />
      <div class="flex gap-2">
        <input
          v-model="newNote"
          type="text"
          placeholder="可选提示/页码"
          class="flex-1 h-9 px-3 rounded-xl bg-subtle/70 border border-line text-xs text-ink"
          @keyup.enter="addItem"
        />
        <button
          type="button"
          class="px-3.5 h-9 rounded-xl bg-accent text-white text-xs font-medium inline-flex items-center gap-1 shrink-0"
          @click="addItem"
        >
          <Plus class="w-3.5 h-3.5" />
          <span>加入</span>
        </button>
      </div>
    </section>

    <!-- 今日待复习 -->
    <section class="space-y-2">
      <div class="text-xs font-semibold text-ink px-1">
        今日待复习（{{ studyStore.dueReviews.length }}）
      </div>

      <div v-if="studyStore.dueReviews.length > 0" class="space-y-2.5">
        <article
          v-for="item in studyStore.dueReviews"
          :key="item.id"
          class="bg-surface rounded-2xl border border-accent/35 p-3.5 space-y-2.5"
        >
          <div class="flex items-start justify-between gap-2">
            <div class="space-y-1 min-w-0">
              <div class="text-sm font-medium text-ink">{{ item.title }}</div>
              <p v-if="item.note" class="text-xs text-ink-muted">{{ item.note }}</p>
              <div class="flex items-center gap-1.5 text-[10px]">
                <span class="px-2 py-0.5 rounded-full bg-accent-soft text-accent font-medium">
                  {{ EBBINGHAUS_STAGE_LABELS[item.stage] }}
                </span>
                <span class="text-ink-muted">应复习：{{ item.nextReviewDate }}</span>
              </div>
            </div>
            <button
              type="button"
              class="w-8 h-8 rounded-full flex items-center justify-center text-ink-muted hover:text-danger shrink-0"
              @click="studyStore.deleteReview(item.id)"
            >
              <Trash2 class="w-3.5 h-3.5" />
            </button>
          </div>

          <div class="grid grid-cols-2 gap-2">
            <button
              type="button"
              class="min-h-[38px] rounded-xl bg-subtle border border-line text-xs text-ink-muted inline-flex items-center justify-center gap-1"
              @click="studyStore.submitReview(item.id, false)"
            >
              <RotateCcw class="w-3.5 h-3.5" />
              <span>有点模糊（明天测）</span>
            </button>
            <button
              type="button"
              class="min-h-[38px] rounded-xl bg-success text-white text-xs font-medium inline-flex items-center justify-center gap-1"
              @click="studyStore.submitReview(item.id, true)"
            >
              <Check class="w-3.5 h-3.5" />
              <span>记住啦（下一轮）</span>
            </button>
          </div>
        </article>
      </div>

      <div v-else class="bg-surface rounded-2xl border border-line p-6 text-center space-y-2">
        <div class="w-11 h-11 rounded-2xl bg-accent-soft text-accent mx-auto flex items-center justify-center">
          <Brain class="w-5 h-5" />
        </div>
        <p class="text-xs text-ink-muted">今天暂无到期复习项，完成学习任务后也可一键加入复习队列。</p>
      </div>
    </section>

    <!-- 即将复习 -->
    <section v-if="studyStore.upcomingReviews.length > 0" class="space-y-2">
      <button
        type="button"
        class="w-full text-left text-xs font-medium text-ink-muted px-1"
        @click="showUpcoming = !showUpcoming"
      >
        即将复习（{{ studyStore.upcomingReviews.length }}）{{ showUpcoming ? '▾' : '▸' }}
      </button>
      <div v-if="showUpcoming" class="space-y-1.5">
        <div
          v-for="item in studyStore.upcomingReviews"
          :key="item.id"
          class="bg-surface rounded-xl border border-line px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
        >
          <span class="truncate text-ink">{{ item.title }}</span>
          <span class="text-[11px] text-ink-muted shrink-0">
            {{ item.nextReviewDate }} · {{ EBBINGHAUS_STAGE_LABELS[item.stage] }}
          </span>
        </div>
      </div>
    </section>

    <!-- 已掌握 -->
    <section v-if="studyStore.masteredReviews.length > 0" class="space-y-2">
      <button
        type="button"
        class="w-full text-left text-xs font-medium text-success px-1"
        @click="showMastered = !showMastered"
      >
        已掌握归档（{{ studyStore.masteredReviews.length }}）{{ showMastered ? '▾' : '▸' }}
      </button>
      <div v-if="showMastered" class="space-y-1.5">
        <div
          v-for="item in studyStore.masteredReviews"
          :key="item.id"
          class="bg-success/10 rounded-xl border border-success/25 px-3 py-2 flex items-center justify-between gap-2 text-xs"
        >
          <span class="truncate text-ink">{{ item.title }}</span>
          <span class="text-[10px] text-success shrink-0">完成 {{ item.completedCount }} 轮</span>
        </div>
      </div>
    </section>
  </div>
</template>
