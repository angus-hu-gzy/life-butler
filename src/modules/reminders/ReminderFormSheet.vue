<script setup lang="ts">
import { ref, watch } from 'vue';
import dayjs from 'dayjs';
import { X, AlarmClock, Bell, ShieldAlert } from 'lucide-vue-next';
import type { RecurrenceType, Reminder, ReminderLevel } from '@/domain/types';
import { platformBridge } from '@/platform';

const props = defineProps<{
  open: boolean;
  editing?: Reminder | null;
}>();

const emit = defineEmits<{
  close: [];
  save: [
    payload: {
      id?: string;
      title: string;
      note?: string;
      triggerAt: string;
      level: ReminderLevel;
      recurrence: Reminder['recurrence'];
    },
  ];
}>();

const title = ref('');
const note = ref('');
const dateTimeLocal = ref('');
const level = ref<ReminderLevel>('normal');
const recurrenceType = ref<RecurrenceType>('none');
const weekdays = ref<number[]>([1, 3, 5]);
const monthDay = ref(1);
const errorText = ref('');
const exactAlarmGuideVisible = ref(false);

const weekdayLabels = [
  { value: 1, label: '一' },
  { value: 2, label: '二' },
  { value: 3, label: '三' },
  { value: 4, label: '四' },
  { value: 5, label: '五' },
  { value: 6, label: '六' },
  { value: 7, label: '日' },
];

watch(
  () => props.open,
  (isOpen) => {
    if (!isOpen) return;
    errorText.value = '';
    exactAlarmGuideVisible.value = false;
    if (props.editing) {
      title.value = props.editing.title;
      note.value = props.editing.note ?? '';
      dateTimeLocal.value = dayjs(props.editing.triggerAt).format('YYYY-MM-DDTHH:mm');
      level.value = props.editing.level;
      recurrenceType.value = props.editing.recurrence.type;
      weekdays.value = props.editing.recurrence.weekdays?.length
        ? [...props.editing.recurrence.weekdays]
        : [1, 3, 5];
      monthDay.value = props.editing.recurrence.monthDay ?? dayjs(props.editing.triggerAt).date();
    } else {
      const defTime = dayjs().add(1, 'hour').minute(0).second(0);
      title.value = '';
      note.value = '';
      dateTimeLocal.value = defTime.format('YYYY-MM-DDTHH:mm');
      level.value = 'normal';
      recurrenceType.value = 'none';
      weekdays.value = [1, 3, 5];
      monthDay.value = defTime.date();
    }
  },
);

async function selectLevel(next: ReminderLevel): Promise<void> {
  level.value = next;
  if (next === 'strong' && platformBridge.isNative) {
    const status = await platformBridge.ensureExactAlarmPermission();
    exactAlarmGuideVisible.value = status !== 'granted';
  } else {
    exactAlarmGuideVisible.value = false;
  }
}

function toggleWeekday(day: number): void {
  if (weekdays.value.includes(day)) {
    if (weekdays.value.length > 1) {
      weekdays.value = weekdays.value.filter((d) => d !== day);
    }
  } else {
    weekdays.value = [...weekdays.value, day].sort();
  }
}

async function handleSubmit(): Promise<void> {
  if (!title.value.trim()) {
    errorText.value = '请填写提醒标题';
    return;
  }
  const parsed = dayjs(dateTimeLocal.value);
  if (!parsed.isValid()) {
    errorText.value = '请选择有效的触发时间';
    return;
  }

  await platformBridge.ensureNotificationPermission();

  emit('save', {
    id: props.editing?.id,
    title: title.value.trim(),
    note: note.value.trim() || undefined,
    triggerAt: parsed.second(0).millisecond(0).toISOString(),
    level: level.value,
    recurrence: {
      type: recurrenceType.value,
      weekdays: recurrenceType.value === 'weekly' ? weekdays.value : undefined,
      monthDay: recurrenceType.value === 'monthly' ? monthDay.value : undefined,
    },
  });
}
</script>

<template>
  <div
    v-if="open"
    class="fixed inset-0 z-50 flex items-end justify-center bg-black/40 backdrop-blur-[2px]"
    @click.self="emit('close')"
  >
    <div
      class="w-full max-w-lg bg-surface rounded-t-3xl border-t border-line p-5 pb-safe space-y-4 max-h-[90dvh] overflow-y-auto"
    >
      <div class="flex items-center justify-between">
        <h3 class="text-base font-semibold text-ink">
          {{ editing ? '编辑提醒' : '新建提醒' }}
        </h3>
        <button
          type="button"
          class="w-10 h-10 rounded-full flex items-center justify-center text-ink-muted hover:bg-subtle"
          aria-label="关闭"
          @click="emit('close')"
        >
          <X class="w-5 h-5" />
        </button>
      </div>

      <div class="space-y-3">
        <div>
          <label class="block text-xs text-ink-muted mb-1">标题</label>
          <input
            v-model="title"
            type="text"
            placeholder="如：周五下午带身份证去校医院"
            class="w-full h-11 px-3 rounded-xl bg-subtle/70 border border-line text-sm text-ink focus:outline-none focus:border-accent"
          />
        </div>

        <div>
          <label class="block text-xs text-ink-muted mb-1">触发时间</label>
          <input
            v-model="dateTimeLocal"
            type="datetime-local"
            class="w-full h-11 px-3 rounded-xl bg-subtle/70 border border-line text-sm text-ink focus:outline-none focus:border-accent"
          />
        </div>

        <div>
          <label class="block text-xs text-ink-muted mb-1.5">提醒等级</label>
          <div class="grid grid-cols-2 gap-2">
            <button
              type="button"
              class="min-h-[44px] rounded-xl border px-3 flex items-center justify-center gap-1.5 text-xs font-medium transition"
              :class="
                level === 'normal'
                  ? 'border-accent bg-accent-soft text-accent'
                  : 'border-line bg-subtle/50 text-ink-muted'
              "
              @click="selectLevel('normal')"
            >
              <Bell class="w-4 h-4" />
              <span>普通通知</span>
            </button>
            <button
              type="button"
              class="min-h-[44px] rounded-xl border px-3 flex items-center justify-center gap-1.5 text-xs font-medium transition"
              :class="
                level === 'strong'
                  ? 'border-danger bg-danger/10 text-danger'
                  : 'border-line bg-subtle/50 text-ink-muted'
              "
              @click="selectLevel('strong')"
            >
              <AlarmClock class="w-4 h-4" />
              <span>强提醒精确闹钟</span>
            </button>
          </div>
        </div>

        <div
          v-if="exactAlarmGuideVisible"
          class="rounded-xl border border-warning/40 bg-warning/10 p-3 text-xs space-y-2"
        >
          <div class="flex items-start gap-2 text-ink">
            <ShieldAlert class="w-4 h-4 text-warning shrink-0 mt-0.5" />
            <span>
              Android 12+ 需开启「精确闹钟」权限以确保锁屏准时响铃。国产机型（小米/华为/OPPO/Vivo）建议同时将应用设为「允许后台高耗电 / 无限制」。
            </span>
          </div>
          <button
            type="button"
            class="px-3 h-9 rounded-lg bg-warning text-white font-medium"
            @click="platformBridge.openExactAlarmSettings()"
          >
            前往系统设置开启
          </button>
        </div>

        <div>
          <label class="block text-xs text-ink-muted mb-1">重复规则</label>
          <select
            v-model="recurrenceType"
            class="w-full h-11 px-3 rounded-xl bg-subtle/70 border border-line text-sm text-ink focus:outline-none focus:border-accent"
          >
            <option value="none">单次</option>
            <option value="daily">每天</option>
            <option value="weekdays">工作日（周一至周五）</option>
            <option value="weekly">每周（自选星期）</option>
            <option value="monthly">每月</option>
          </select>

          <div v-if="recurrenceType === 'weekly'" class="flex gap-1.5 mt-2">
            <button
              v-for="w in weekdayLabels"
              :key="w.value"
              type="button"
              class="flex-1 h-9 rounded-lg text-xs font-medium border transition"
              :class="
                weekdays.includes(w.value)
                  ? 'bg-accent text-white border-accent'
                  : 'bg-subtle/60 text-ink-muted border-line'
              "
              @click="toggleWeekday(w.value)"
            >
              {{ w.label }}
            </button>
          </div>

          <div v-if="recurrenceType === 'monthly'" class="flex items-center gap-2 mt-2 text-xs text-ink-muted">
            <span>每月</span>
            <input
              v-model.number="monthDay"
              type="number"
              min="1"
              max="31"
              class="w-16 h-9 px-2 rounded-lg bg-subtle border border-line text-ink text-center"
            />
            <span>日（月末无该日时自动落到当月最后一天）</span>
          </div>
        </div>

        <div>
          <label class="block text-xs text-ink-muted mb-1">备注（可选）</label>
          <textarea
            v-model="note"
            rows="2"
            placeholder="补充地点、材料清单或注意事项..."
            class="w-full p-3 rounded-xl bg-subtle/70 border border-line text-sm text-ink focus:outline-none focus:border-accent resize-none"
          ></textarea>
        </div>

        <p v-if="errorText" class="text-xs text-danger">{{ errorText }}</p>
      </div>

      <div class="flex gap-2.5 pt-1">
        <button
          type="button"
          class="flex-1 min-h-[44px] rounded-xl bg-subtle border border-line text-sm text-ink-muted font-medium"
          @click="emit('close')"
        >
          取消
        </button>
        <button
          type="button"
          class="flex-1 min-h-[44px] rounded-xl bg-accent text-white text-sm font-medium active:scale-[0.98] transition"
          @click="handleSubmit"
        >
          保存提醒
        </button>
      </div>
    </div>
  </div>
</template>
