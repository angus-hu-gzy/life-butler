<script setup lang="ts">
import { ref } from 'vue';
import { Download, Upload, ShieldCheck, AlertTriangle } from 'lucide-vue-next';
import { backupService, type BackupPreview } from '@/repositories/backupService';
import { useSettingsStore } from '@/modules/settings/settingsStore';
import { reconcileSchedules } from '@/modules/reminders/scheduler';
import { useReminderStore } from '@/modules/reminders/reminderStore';
import { useStudyStore } from '@/modules/study/studyStore';
import { useMemoStore } from '@/modules/memos/memoStore';

const settingsStore = useSettingsStore();

const includeApiKeys = ref(false);
const busy = ref(false);
const statusText = ref('');
const errorText = ref('');

const selectedFile = ref<File | null>(null);
const preview = ref<BackupPreview | null>(null);
const fileInputRef = ref<HTMLInputElement | null>(null);

async function handleExport(): Promise<void> {
  busy.value = true;
  errorText.value = '';
  statusText.value = '';
  try {
    const result = await backupService.exportBackup({ includeApiKeys: includeApiKeys.value });
    const url = URL.createObjectURL(result.blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = result.filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    statusText.value = `已导出 ${result.filename}（${
      result.manifest.includesApiKeys ? '包含 API Key' : '已脱敏 API Key'
    }）`;
  } catch (err) {
    errorText.value = err instanceof Error ? err.message : '导出备份失败';
  } finally {
    busy.value = false;
  }
}

function triggerFilePick(): void {
  errorText.value = '';
  statusText.value = '';
  fileInputRef.value?.click();
}

async function handleFileChange(event: Event): Promise<void> {
  const target = event.target as HTMLInputElement;
  const file = target.files?.[0];
  target.value = '';
  if (!file) return;

  busy.value = true;
  errorText.value = '';
  preview.value = null;
  selectedFile.value = null;
  try {
    const info = await backupService.inspectBackup(file);
    selectedFile.value = file;
    preview.value = info;
  } catch (err) {
    errorText.value = err instanceof Error ? err.message : '备份文件校验失败，请确认格式正确';
  } finally {
    busy.value = false;
  }
}

async function handleImport(mode: 'merge' | 'overwrite'): Promise<void> {
  if (!selectedFile.value) return;
  if (mode === 'overwrite') {
    const ok = window.confirm('覆盖导入将清空现有本地业务数据并替换为备份内容，确定继续吗？');
    if (!ok) return;
  }

  busy.value = true;
  errorText.value = '';
  try {
    await backupService.importBackup(selectedFile.value, mode, async () => {
      await reconcileSchedules();
    });
    await Promise.all([
      settingsStore.load(),
      useReminderStore().load(),
      useStudyStore().load(),
      useMemoStore().load(),
    ]);
    statusText.value = mode === 'merge' ? '合并导入完成。' : '覆盖导入完成。';
    selectedFile.value = null;
    preview.value = null;
  } catch (err) {
    errorText.value = err instanceof Error ? err.message : '导入失败';
  } finally {
    busy.value = false;
  }
}

function cancelPreview(): void {
  selectedFile.value = null;
  preview.value = null;
}
</script>

<template>
  <section class="bg-surface rounded-2xl border border-line p-4 space-y-4">
    <div>
      <h2 class="text-sm font-semibold text-ink">数据备份与迁移（ZIP）</h2>
      <p class="text-xs text-ink-muted mt-1 leading-relaxed">
        全部数据与图片仅保存在本机。导出包默认不包含 API Key，可在 PC 浏览器与 Android 端间迁移。
      </p>
    </div>

    <label class="flex items-start gap-2.5 text-xs text-ink-muted bg-subtle/70 rounded-xl p-3 cursor-pointer">
      <input
        v-model="includeApiKeys"
        type="checkbox"
        class="mt-0.5 accent-[var(--accent-primary)] w-4 h-4 rounded"
      />
      <span>
        同时导出 API Key（默认关闭，勾选后请妥善保管备份文件，勿上传公开网盘）
      </span>
    </label>

    <div class="grid grid-cols-2 gap-2.5">
      <button
        type="button"
        :disabled="busy"
        class="min-h-[44px] rounded-xl bg-accent text-white text-sm font-medium flex items-center justify-center gap-1.5 hover:opacity-95 active:scale-[0.98] transition disabled:opacity-50"
        @click="handleExport"
      >
        <Download class="w-4 h-4" />
        <span>导出备份</span>
      </button>

      <button
        type="button"
        :disabled="busy"
        class="min-h-[44px] rounded-xl bg-subtle text-ink text-sm font-medium flex items-center justify-center gap-1.5 border border-line hover:bg-subtle/80 active:scale-[0.98] transition disabled:opacity-50"
        @click="triggerFilePick"
      >
        <Upload class="w-4 h-4" />
        <span>选择备份导入</span>
      </button>
    </div>

    <input
      ref="fileInputRef"
      type="file"
      accept=".zip,application/zip"
      class="hidden"
      @change="handleFileChange"
    />

    <div
      v-if="preview"
      class="rounded-xl border border-warning/40 bg-warning/10 p-3 space-y-2.5 text-xs"
    >
      <div class="font-medium text-ink">
        已校验备份包（v{{ preview.manifest.schemaVersion }} ·
        {{ preview.manifest.exportedAt.slice(0, 10) }}）
      </div>
      <div class="grid grid-cols-2 gap-x-3 gap-y-1 text-ink-muted">
        <span>提醒：{{ preview.manifest.counts.reminders }}</span>
        <span>学习目标：{{ preview.manifest.counts.studyGoals }}</span>
        <span>学习任务：{{ preview.manifest.counts.studyTasks }}</span>
        <span>专注记录：{{ preview.manifest.counts.focusSessions }}</span>
        <span>复习条目：{{ preview.manifest.counts.reviewItems }}</span>
        <span>备忘：{{ preview.manifest.counts.memos }}</span>
        <span>情绪记录：{{ preview.manifest.counts.moodEntries }}</span>
        <span>晚间复盘：{{ preview.manifest.counts.dailyReviews }}</span>
        <span>记忆条目：{{ preview.manifest.counts.memoryItems }}</span>
        <span>图片附件：{{ preview.attachmentCount }}</span>
      </div>
      <div class="flex gap-2 pt-1">
        <button
          type="button"
          :disabled="busy"
          class="flex-1 min-h-[40px] rounded-xl bg-success text-white font-medium"
          @click="handleImport('merge')"
        >
          合并导入
        </button>
        <button
          type="button"
          :disabled="busy"
          class="flex-1 min-h-[40px] rounded-xl bg-danger text-white font-medium"
          @click="handleImport('overwrite')"
        >
          覆盖导入
        </button>
        <button
          type="button"
          class="px-3 min-h-[40px] rounded-xl bg-surface border border-line text-ink-muted"
          @click="cancelPreview"
        >
          取消
        </button>
      </div>
    </div>

    <p v-if="statusText" class="text-xs text-success flex items-center gap-1.5">
      <ShieldCheck class="w-4 h-4 shrink-0" />
      <span>{{ statusText }}</span>
    </p>
    <p v-if="errorText" class="text-xs text-danger flex items-center gap-1.5">
      <AlertTriangle class="w-4 h-4 shrink-0" />
      <span>{{ errorText }}</span>
    </p>
  </section>
</template>
