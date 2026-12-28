<script setup lang="ts">
import { ref } from 'vue';
import { ShieldCheck } from 'lucide-vue-next';
import { useSettingsStore } from '@/modules/settings/settingsStore';
import { reconcileBriefingSchedules } from '@/modules/reminders/scheduler';
import { platformBridge } from '@/platform';

const settingsStore = useSettingsStore();
const permStatus = ref('');

async function saveBriefing(): Promise<void> {
  await settingsStore.update({
    briefing: { ...settingsStore.settings.briefing },
  });
  await reconcileBriefingSchedules();
}

async function checkReliability(): Promise<void> {
  const n = await platformBridge.ensureNotificationPermission();
  const e = await platformBridge.ensureExactAlarmPermission();
  permStatus.value = `通知权限：${n === 'granted' ? '已授权' : n} · 精确闹钟：${e === 'granted' ? '已授权' : e}`;
}
</script>

<template>
  <section class="bg-surface rounded-2xl border border-line p-4 space-y-3.5">
    <div>
      <h2 class="text-sm font-semibold text-ink">晨晚轻触达与免打扰熔断</h2>
      <p class="text-xs text-ink-muted mt-0.5">
        仅保留可控的晨间简报与晚间复盘，断网仍展示本地汇总卡片。
      </p>
    </div>

    <div class="space-y-2.5 text-xs">
      <div class="flex items-center justify-between gap-2">
        <label class="flex items-center gap-2 cursor-pointer">
          <input
            v-model="settingsStore.settings.briefing.morningEnabled"
            type="checkbox"
            class="w-4 h-4 accent-[var(--accent-primary)]"
            @change="saveBriefing"
          />
          <span class="text-ink font-medium">晨间简报</span>
        </label>
        <input
          v-model="settingsStore.settings.briefing.morningTime"
          type="time"
          class="h-9 px-2.5 rounded-lg bg-subtle border border-line text-ink"
          @change="saveBriefing"
        />
      </div>

      <div class="flex items-center justify-between gap-2">
        <label class="flex items-center gap-2 cursor-pointer">
          <input
            v-model="settingsStore.settings.briefing.eveningEnabled"
            type="checkbox"
            class="w-4 h-4 accent-[var(--accent-primary)]"
            @change="saveBriefing"
          />
          <span class="text-ink font-medium">晚间轻复盘</span>
        </label>
        <input
          v-model="settingsStore.settings.briefing.eveningTime"
          type="time"
          class="h-9 px-2.5 rounded-lg bg-subtle border border-line text-ink"
          @change="saveBriefing"
        />
      </div>

      <div class="rounded-xl bg-subtle/60 border border-line p-3 space-y-2">
        <label class="flex items-center justify-between cursor-pointer">
          <span class="text-ink font-medium">全局免打扰时段（强提醒闹钟不受限）</span>
          <input
            v-model="settingsStore.settings.briefing.dndEnabled"
            type="checkbox"
            class="w-4 h-4 accent-[var(--accent-primary)]"
            @change="saveBriefing"
          />
        </label>

        <div v-if="settingsStore.settings.briefing.dndEnabled" class="flex items-center gap-2">
          <input
            v-model="settingsStore.settings.briefing.dndStart"
            type="time"
            class="flex-1 h-9 px-2 rounded-lg bg-surface border border-line text-ink"
            @change="saveBriefing"
          />
          <span class="text-ink-muted">至</span>
          <input
            v-model="settingsStore.settings.briefing.dndEnd"
            type="time"
            class="flex-1 h-9 px-2 rounded-lg bg-surface border border-line text-ink"
            @change="saveBriefing"
          />
        </div>

        <label class="flex items-center gap-2 text-[11px] text-ink-muted cursor-pointer">
          <input
            v-model="settingsStore.settings.briefing.dndBlockAutoLlm"
            type="checkbox"
            class="w-3.5 h-3.5 accent-[var(--accent-primary)]"
            @change="saveBriefing"
          />
          <span>静默时段熔断自动后台 LLM 寄语调用</span>
        </label>
      </div>
    </div>

    <div class="rounded-xl border border-line p-3 space-y-2 text-xs">
      <div class="flex items-center justify-between">
        <span class="font-medium text-ink inline-flex items-center gap-1">
          <ShieldCheck class="w-4 h-4 text-success" />
          <span>提醒可靠性自检</span>
        </span>
        <button
          type="button"
          class="px-2.5 h-8 rounded-lg bg-subtle text-ink"
          @click="checkReliability"
        >
          立即检测
        </button>
      </div>
      <p v-if="permStatus" class="text-[11px] text-ink-muted">{{ permStatus }}</p>
      <p class="text-[11px] text-ink-muted leading-relaxed">
        国产 Android 机型（小米/华为/OPPO/Vivo）建议在系统设置中开启「自启动」并将电池策略设为「无限制」，避免锁屏闹钟被省电清理。
      </p>
      <button
        v-if="platformBridge.isNative"
        type="button"
        class="px-3 h-8 rounded-lg bg-accent-soft text-accent font-medium"
        @click="platformBridge.openExactAlarmSettings()"
      >
        打开精确闹钟权限设置
      </button>
    </div>
  </section>
</template>
