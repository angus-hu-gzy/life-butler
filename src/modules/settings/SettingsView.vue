<script setup lang="ts">
import { Sun, Moon, Monitor } from 'lucide-vue-next';
import { useSettingsStore } from '@/modules/settings/settingsStore';
import ModelSettingsPanel from '@/modules/settings/ModelSettingsPanel.vue';
import PersonaSettingsPanel from '@/modules/settings/PersonaSettingsPanel.vue';
import BriefingSettingsPanel from '@/modules/settings/BriefingSettingsPanel.vue';
import BackupPanel from '@/modules/settings/BackupPanel.vue';
import { platformBridge } from '@/platform';

const settingsStore = useSettingsStore();

const themeOptions = [
  { value: 'light' as const, label: '浅色', icon: Sun },
  { value: 'dark' as const, label: '护眼深色', icon: Moon },
  { value: 'system' as const, label: '跟随系统', icon: Monitor },
];
</script>

<template>
  <div class="p-4 space-y-4">
    <section class="bg-surface rounded-2xl border border-line p-4 space-y-3">
      <div>
        <h2 class="text-sm font-semibold text-ink">外观主题</h2>
        <p class="text-xs text-ink-muted mt-0.5">暖调极简生活感，默认浅色护眼米白。</p>
      </div>
      <div class="grid grid-cols-3 gap-2">
        <button
          v-for="opt in themeOptions"
          :key="opt.value"
          type="button"
          class="min-h-[44px] rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 transition active:scale-[0.98]"
          :class="
            settingsStore.settings.theme === opt.value
              ? 'bg-accent-soft border-accent text-accent'
              : 'bg-subtle/60 border-line text-ink-muted hover:text-ink'
          "
          @click="settingsStore.setTheme(opt.value)"
        >
          <component :is="opt.icon" class="w-4 h-4" />
          <span>{{ opt.label }}</span>
        </button>
      </div>
    </section>

    <ModelSettingsPanel />
    <PersonaSettingsPanel />
    <BriefingSettingsPanel />
    <BackupPanel />

    <section class="bg-surface rounded-2xl border border-line p-4 text-xs text-ink-muted space-y-1">
      <div class="font-medium text-ink">运行环境信息</div>
      <div>当前平台：{{ platformBridge.isNative ? 'Android 原生（Capacitor）' : 'PC / Web 浏览器调试模式' }}</div>
      <div>数据存储：纯端侧本地优先（Dexie IndexedDB + 附件分离存储）</div>
      <div>版本：v1.1（P0 全功能基线）</div>
    </section>
  </div>
</template>
