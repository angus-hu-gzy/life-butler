import { createRouter, createWebHashHistory } from 'vue-router';
import RemindersView from '@/modules/reminders/RemindersView.vue';
import StudyView from '@/modules/study/StudyView.vue';
import MemosView from '@/modules/memos/MemosView.vue';
import ButlerView from '@/modules/butler/ButlerView.vue';
import MemoryVaultView from '@/modules/memory/MemoryVaultView.vue';
import SettingsView from '@/modules/settings/SettingsView.vue';

const router = createRouter({
  history: createWebHashHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', redirect: '/reminders' },
    {
      path: '/reminders',
      name: 'reminders',
      component: RemindersView,
      meta: { title: '日程提醒', isTab: true },
    },
    {
      path: '/study',
      name: 'study',
      component: StudyView,
      meta: { title: '学习', isTab: true },
    },
    {
      path: '/memos',
      name: 'memos',
      component: MemosView,
      meta: { title: '备忘', isTab: true },
    },
    {
      path: '/butler',
      name: 'butler',
      component: ButlerView,
      meta: { title: '管家', isTab: true },
    },
    {
      path: '/memory',
      name: 'memory',
      component: MemoryVaultView,
      meta: { title: '记忆库', isTab: false },
    },
    {
      path: '/settings',
      name: 'settings',
      component: SettingsView,
      meta: { title: '设置', isTab: false },
    },
  ],
});

export default router;
