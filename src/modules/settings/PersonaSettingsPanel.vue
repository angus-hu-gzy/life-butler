<script setup lang="ts">
import type { TonePreset } from '@/domain/types';
import { useSettingsStore } from '@/modules/settings/settingsStore';

const settingsStore = useSettingsStore();

const toneOptions: Array<{ value: TonePreset; label: string; desc: string }> = [
  { value: 'gentle', label: '温和陪伴', desc: '共情优先、温和克制、少说教' },
  { value: 'coach', label: '理性教练', desc: '结构化推进，融入 objective-advisor 风险提示' },
  { value: 'friend', label: '轻松好友', desc: '自然松弛、简洁像日常聊天' },
];

function saveBasic(): void {
  void settingsStore.update({
    butlerName: settingsStore.settings.butlerName.trim() || '拾光',
    userNickname: settingsStore.settings.userNickname.trim(),
  });
}

function savePet(): void {
  void settingsStore.update({
    pet: { ...settingsStore.settings.pet },
  });
}
</script>

<template>
  <section class="bg-surface rounded-2xl border border-line p-4 space-y-3.5">
    <h2 class="text-sm font-semibold text-ink">管家与陪伴桌宠</h2>

    <div class="grid grid-cols-2 gap-2.5">
      <div>
        <label class="block text-xs text-ink-muted mb-1">管家名称</label>
        <input
          v-model="settingsStore.settings.butlerName"
          type="text"
          class="w-full h-10 px-3 rounded-xl bg-subtle/70 border border-line text-xs text-ink"
          @blur="saveBasic"
        />
      </div>
      <div>
        <label class="block text-xs text-ink-muted mb-1">对你的称呼（可选）</label>
        <input
          v-model="settingsStore.settings.userNickname"
          type="text"
          placeholder="留空自然称呼"
          class="w-full h-10 px-3 rounded-xl bg-subtle/70 border border-line text-xs text-ink"
          @blur="saveBasic"
        />
      </div>
    </div>

    <div class="space-y-1.5">
      <div class="text-xs text-ink-muted">默认语气预设</div>
      <div class="grid grid-cols-1 gap-1.5">
        <button
          v-for="t in toneOptions"
          :key="t.value"
          type="button"
          class="text-left p-2.5 rounded-xl border transition"
          :class="
            settingsStore.settings.tonePreset === t.value
              ? 'bg-accent-soft border-accent'
              : 'bg-subtle/50 border-line'
          "
          @click="settingsStore.update({ tonePreset: t.value })"
        >
          <div class="text-xs font-semibold text-ink">{{ t.label }}</div>
          <div class="text-[11px] text-ink-muted">{{ t.desc }}</div>
        </button>
      </div>
    </div>

    <!-- FatFishPet 小橘猫桌宠设置 -->
    <div class="rounded-xl bg-subtle/60 border border-line p-3 space-y-2.5">
      <label class="flex items-center justify-between text-xs font-medium text-ink cursor-pointer">
        <span>显示小橘猫陪伴桌宠（FatFishPet）</span>
        <input
          v-model="settingsStore.settings.pet.enabled"
          type="checkbox"
          class="w-4 h-4 accent-[var(--accent-primary)]"
          @change="savePet"
        />
      </label>
      <div v-if="settingsStore.settings.pet.enabled" class="grid grid-cols-2 gap-2">
        <button
          type="button"
          class="h-9 rounded-lg text-xs border"
          :class="
            settingsStore.settings.pet.scope === 'butler_only'
              ? 'bg-accent-soft border-accent text-accent font-medium'
              : 'bg-surface border-line text-ink-muted'
          "
          @click="
            settingsStore.settings.pet.scope = 'butler_only';
            savePet();
          "
        >
          仅在管家页显示（默认）
        </button>
        <button
          type="button"
          class="h-9 rounded-lg text-xs border"
          :class="
            settingsStore.settings.pet.scope === 'global'
              ? 'bg-accent-soft border-accent text-accent font-medium'
              : 'bg-surface border-line text-ink-muted'
          "
          @click="
            settingsStore.settings.pet.scope = 'global';
            savePet();
          "
        >
          全局显示
        </button>
      </div>
    </div>
  </section>
</template>
