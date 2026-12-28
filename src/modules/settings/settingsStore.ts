import { computed, ref } from 'vue';
import { defineStore } from 'pinia';
import { createDefaultSettings, type AppSettings } from '@/domain/types';
import { settingsRepo } from '@/repositories/localRepos';

function resolveEffectiveTheme(theme: AppSettings['theme']): 'light' | 'dark' {
  if (theme === 'dark') return 'dark';
  if (theme === 'light') return 'light';
  if (typeof window !== 'undefined' && window.matchMedia?.('(prefers-color-scheme: dark)').matches) {
    return 'dark';
  }
  return 'light';
}

export function applyThemeToDom(theme: AppSettings['theme']): void {
  if (typeof document === 'undefined') return;
  const effective = resolveEffectiveTheme(theme);
  document.documentElement.dataset.theme = effective;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute('content', effective === 'dark' ? '#1B1917' : '#FAF7F2');
  }
}

export const useSettingsStore = defineStore('settings', () => {
  const settings = ref<AppSettings>(createDefaultSettings());
  const loaded = ref(false);

  const effectiveTheme = computed(() => resolveEffectiveTheme(settings.value.theme));

  async function load(): Promise<void> {
    settings.value = await settingsRepo.get();
    applyThemeToDom(settings.value.theme);
    loaded.value = true;
  }

  async function update(patch: Partial<AppSettings>): Promise<void> {
    settings.value = await settingsRepo.save(patch);
    applyThemeToDom(settings.value.theme);
  }

  async function setTheme(theme: AppSettings['theme']): Promise<void> {
    await update({ theme });
  }

  return {
    settings,
    loaded,
    effectiveTheme,
    load,
    update,
    setTheme,
  };
});
