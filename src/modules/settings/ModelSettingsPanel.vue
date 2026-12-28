<script setup lang="ts">
import { ref } from 'vue';
import { Eye, EyeOff, Loader2, CheckCircle2, AlertCircle } from 'lucide-vue-next';
import {
  PROVIDER_PRESETS,
  testModelConnection,
  type ProviderPresetKey,
} from '@/agent/llmClient';
import { useSettingsStore } from '@/modules/settings/settingsStore';

const settingsStore = useSettingsStore();

const showMainKey = ref(false);
const showVisionKey = ref(false);
const testingMain = ref(false);
const testingVision = ref(false);
const mainResult = ref<{ ok: boolean; text: string } | null>(null);
const visionResult = ref<{ ok: boolean; text: string } | null>(null);

async function applyMainPreset(key: ProviderPresetKey): Promise<void> {
  const preset = PROVIDER_PRESETS.find((p) => p.key === key);
  if (!preset) return;
  await settingsStore.update({
    mainModel: {
      ...settingsStore.settings.mainModel,
      providerPreset: preset.key,
      baseUrl: preset.baseUrl,
      model: preset.defaultModel,
      supportsVision: preset.supportsVision,
    },
  });
  mainResult.value = null;
}

async function applyVisionPreset(key: ProviderPresetKey): Promise<void> {
  const preset = PROVIDER_PRESETS.find((p) => p.key === key);
  if (!preset) return;
  await settingsStore.update({
    visionModel: {
      enabled: settingsStore.settings.visionModel.enabled,
      config: {
        ...settingsStore.settings.visionModel.config,
        providerPreset: preset.key,
        baseUrl: preset.baseUrl,
        model: preset.key === 'qwen' ? 'qwen-vl-plus' : preset.defaultModel,
      },
    },
  });
  visionResult.value = null;
}

async function handleTestMain(): Promise<void> {
  testingMain.value = true;
  mainResult.value = null;
  try {
    const res = await testModelConnection(settingsStore.settings.mainModel);
    mainResult.value = res.ok
      ? { ok: true, text: `连接成功（${res.latencyMs}ms）` }
      : { ok: false, text: res.error || '连接失败' };
  } finally {
    testingMain.value = false;
  }
}

async function handleTestVision(): Promise<void> {
  testingVision.value = true;
  visionResult.value = null;
  try {
    const res = await testModelConnection(settingsStore.settings.visionModel.config);
    visionResult.value = res.ok
      ? { ok: true, text: `识图接口可用（${res.latencyMs}ms）` }
      : { ok: false, text: res.error || '连接失败' };
  } finally {
    testingVision.value = false;
  }
}

function saveMain(): void {
  void settingsStore.update({ mainModel: { ...settingsStore.settings.mainModel } });
}

function saveVision(): void {
  void settingsStore.update({
    visionModel: {
      enabled: settingsStore.settings.visionModel.enabled,
      config: { ...settingsStore.settings.visionModel.config },
    },
  });
}
</script>

<template>
  <section class="bg-surface rounded-2xl border border-line p-4 space-y-4">
    <div>
      <h2 class="text-sm font-semibold text-ink">AI 模型配置（BYOK · OpenAI 兼容）</h2>
      <p class="text-xs text-ink-muted mt-0.5 leading-relaxed">
        不配置时三大工具模块仍可 100% 离线使用。Key 仅存本地设备，备份默认不包含。
      </p>
    </div>

    <!-- 主力模型 -->
    <div class="space-y-2.5">
      <div class="text-xs font-semibold text-ink">主力对话与工具模型</div>
      <div class="flex flex-wrap gap-1.5">
        <button
          v-for="p in PROVIDER_PRESETS"
          :key="p.key"
          type="button"
          class="px-2.5 py-1 rounded-full text-[11px] border transition"
          :class="
            settingsStore.settings.mainModel.providerPreset === p.key
              ? 'bg-accent-soft border-accent text-accent font-medium'
              : 'bg-subtle/60 border-line text-ink-muted'
          "
          @click="applyMainPreset(p.key)"
        >
          {{ p.label }}
        </button>
      </div>

      <input
        v-model="settingsStore.settings.mainModel.baseUrl"
        type="url"
        placeholder="Base URL，如 https://api.deepseek.com/v1"
        class="w-full h-10 px-3 rounded-xl bg-subtle/70 border border-line text-xs text-ink"
        @blur="saveMain"
      />

      <div class="relative">
        <input
          v-model="settingsStore.settings.mainModel.apiKey"
          :type="showMainKey ? 'text' : 'password'"
          placeholder="API Key（sk-...）"
          class="w-full h-10 pl-3 pr-10 rounded-xl bg-subtle/70 border border-line text-xs text-ink"
          @blur="saveMain"
        />
        <button
          type="button"
          class="w-9 h-10 absolute right-0 top-0 flex items-center justify-center text-ink-muted"
          @click="showMainKey = !showMainKey"
        >
          <EyeOff v-if="showMainKey" class="w-4 h-4" />
          <Eye v-else class="w-4 h-4" />
        </button>
      </div>

      <input
        v-model="settingsStore.settings.mainModel.model"
        type="text"
        placeholder="模型名，如 deepseek-chat"
        class="w-full h-10 px-3 rounded-xl bg-subtle/70 border border-line text-xs text-ink"
        @blur="saveMain"
      />

      <div class="flex items-center justify-between gap-2">
        <label class="flex items-center gap-2 text-xs text-ink-muted cursor-pointer">
          <input
            v-model="settingsStore.settings.mainModel.supportsVision"
            type="checkbox"
            class="w-4 h-4 accent-[var(--accent-primary)]"
            @change="saveMain"
          />
          <span>此主力模型支持图片理解（Vision）</span>
        </label>
        <button
          type="button"
          :disabled="testingMain"
          class="px-3 h-9 rounded-xl bg-subtle border border-line text-xs font-medium text-ink inline-flex items-center gap-1 disabled:opacity-50"
          @click="handleTestMain"
        >
          <Loader2 v-if="testingMain" class="w-3.5 h-3.5 animate-spin" />
          <span>测试连接</span>
        </button>
      </div>

      <p
        v-if="mainResult"
        class="text-xs flex items-center gap-1.5"
        :class="mainResult.ok ? 'text-success' : 'text-danger'"
      >
        <CheckCircle2 v-if="mainResult.ok" class="w-3.5 h-3.5 shrink-0" />
        <AlertCircle v-else class="w-3.5 h-3.5 shrink-0" />
        <span>{{ mainResult.text }}</span>
      </p>
    </div>

    <!-- 独立识图模型（主模型不支持识图时高亮） -->
    <div
      class="rounded-xl p-3 space-y-2.5 border"
      :class="
        !settingsStore.settings.mainModel.supportsVision
          ? 'bg-accent-soft/35 border-accent/40'
          : 'bg-subtle/40 border-line'
      "
    >
      <label class="flex items-center justify-between text-xs font-semibold text-ink cursor-pointer">
        <span>可选独立识图模型（推荐用于 DeepSeek 等纯文本主力）</span>
        <input
          v-model="settingsStore.settings.visionModel.enabled"
          type="checkbox"
          class="w-4 h-4 accent-[var(--accent-primary)]"
          @change="saveVision"
        />
      </label>

      <template v-if="settingsStore.settings.visionModel.enabled">
        <div class="flex flex-wrap gap-1.5">
          <button
            v-for="p in PROVIDER_PRESETS"
            :key="'v-' + p.key"
            type="button"
            class="px-2 py-0.5 rounded-full text-[10px] border"
            :class="
              settingsStore.settings.visionModel.config.providerPreset === p.key
                ? 'bg-accent text-white border-accent'
                : 'bg-surface border-line text-ink-muted'
            "
            @click="applyVisionPreset(p.key)"
          >
            {{ p.label }}
          </button>
        </div>

        <input
          v-model="settingsStore.settings.visionModel.config.baseUrl"
          type="url"
          placeholder="识图模型 Base URL"
          class="w-full h-9 px-3 rounded-lg bg-surface border border-line text-xs text-ink"
          @blur="saveVision"
        />
        <div class="relative">
          <input
            v-model="settingsStore.settings.visionModel.config.apiKey"
            :type="showVisionKey ? 'text' : 'password'"
            placeholder="识图模型 API Key"
            class="w-full h-9 pl-3 pr-10 rounded-lg bg-surface border border-line text-xs text-ink"
            @blur="saveVision"
          />
          <button
            type="button"
            class="w-9 h-9 absolute right-0 top-0 flex items-center justify-center text-ink-muted"
            @click="showVisionKey = !showVisionKey"
          >
            <EyeOff v-if="showVisionKey" class="w-3.5 h-3.5" />
            <Eye v-else class="w-3.5 h-3.5" />
          </button>
        </div>
        <div class="flex gap-2">
          <input
            v-model="settingsStore.settings.visionModel.config.model"
            type="text"
            placeholder="如 qwen-vl-plus / gemini-2.0-flash"
            class="flex-1 h-9 px-3 rounded-lg bg-surface border border-line text-xs text-ink"
            @blur="saveVision"
          />
          <button
            type="button"
            :disabled="testingVision"
            class="px-3 h-9 rounded-lg bg-surface border border-line text-xs text-ink inline-flex items-center gap-1"
            @click="handleTestVision"
          >
            <Loader2 v-if="testingVision" class="w-3.5 h-3.5 animate-spin" />
            <span>测试</span>
          </button>
        </div>
        <p
          v-if="visionResult"
          class="text-xs flex items-center gap-1.5"
          :class="visionResult.ok ? 'text-success' : 'text-danger'"
        >
          <CheckCircle2 v-if="visionResult.ok" class="w-3.5 h-3.5 shrink-0" />
          <AlertCircle v-else class="w-3.5 h-3.5 shrink-0" />
          <span>{{ visionResult.text }}</span>
        </p>
      </template>
    </div>
  </section>
</template>
