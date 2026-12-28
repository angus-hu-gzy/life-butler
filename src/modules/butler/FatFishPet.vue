<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';

export type PetMood = 'calm' | 'spark' | 'sleepy' | 'stressed';

const props = withDefaults(
  defineProps<{
    enabled?: boolean;
    mood?: PetMood;
    externalBubble?: string;
    externalThought?: string;
    pendingCount?: number;
    inDnd?: boolean;
  }>(),
  {
    enabled: true,
    mood: 'calm',
    externalBubble: '',
    externalThought: '',
    pendingCount: 0,
    inDnd: false,
  },
);

const emit = defineEmits<{
  openButler: [];
}>();

// ---- 物理与动效常量（迁移自 mindmate-health FatFishPet.vue）----
const baseUrl = import.meta.env.BASE_URL;
const PET_W = 84;
const PET_H = 90;
const GRAVITY = 1400.0;
const RESTITUTION = 0.7;
const GROUND_FRICTION = 2.6;
const BOUNCE_DURATION_MS = 220;
const BOUNCE_C1 = 1.70158;

const modeOptions = [
  { value: 'rest' as const, label: '待命' },
  { value: 'wander' as const, label: '散步' },
  { value: 'calm' as const, label: '安静' },
];

const minimized = ref(false);
const menuOpen = ref(false);
const breathing = ref(false);
const bubbleText = ref('');
const thoughtText = ref('');
const localMood = ref<PetMood>(props.mood);
const autoSleepy = ref(false);
const displayMood = computed<PetMood>(() => (autoSleepy.value ? 'sleepy' : localMood.value));
const moveMode = ref<'rest' | 'wander' | 'calm'>('rest');
const actionAnim = ref<'' | 'petpet' | 'chew' | 'stretch'>('');

const floatingEffects = ref<Array<{ id: number; emoji: string; offsetX: number; kind: 'heart' | 'snack' }>>([]);
const pawPrints = ref<Array<{ id: number; x: number; y: number; rot: number }>>([]);
const ripples = ref<Array<{ id: number; x: number; y: number }>>([]);

const pos = reactive({ x: 16, y: 420 });
const facingRight = ref(true);
const dragging = ref(false);
const flying = ref(false);
const isWalking = ref(false);
const rig = reactive({ phase: 0 });
const dyn = reactive({
  scaleX: 1,
  scaleY: 1,
  offsetY: 0,
  tiltDeg: 0,
});

const rigStyles = computed(() => {
  const s = Math.sin(rig.phase);
  const c = Math.cos(rig.phase);
  const lfAng = s * 17.5;
  const lfLift = Math.max(0, -c) * -1.4;
  const rfAng = 8.0 - s * 16.5;
  const rfLift = Math.max(0, c) * -1.4;
  const lbAng = -2.0 - s * 15.0;
  const lbLift = Math.max(0, c) * -1.2;
  const rbAng = 6.0 + s * 15.5;
  const rbLift = Math.max(0, -c) * -1.2;
  const tailAng = s * 6.5;
  const bodyDy = -Math.abs(s) * 0.9;

  return {
    tail: { transformOrigin: '20.8% 42.0%', transform: `rotate(${tailAng.toFixed(1)}deg)` },
    legRb: { transformOrigin: '34.4% 75.3%', transform: `translateY(${rbLift.toFixed(1)}px) rotate(${rbAng.toFixed(1)}deg)` },
    legRf: { transformOrigin: '73.2% 72.7%', transform: `translateY(${rfLift.toFixed(1)}px) rotate(${rfAng.toFixed(1)}deg)` },
    body: { transform: `translateY(${bodyDy.toFixed(1)}px)` },
    legLb: { transformOrigin: '17.5% 74.7%', transform: `translateY(${lbLift.toFixed(1)}px) rotate(${lbAng.toFixed(1)}deg)` },
    legLf: { transformOrigin: '58.5% 74.0%', transform: `translateY(${lfLift.toFixed(1)}px) rotate(${lfAng.toFixed(1)}deg)` },
  };
});

const bodyTransform = computed(() => {
  const flip = facingRight.value ? 1 : -1;
  return `translateY(${dyn.offsetY.toFixed(1)}px) rotate(${dyn.tiltDeg.toFixed(1)}deg) scaleX(${(flip * dyn.scaleX).toFixed(3)}) scaleY(${dyn.scaleY.toFixed(3)})`;
});

const actionAnimClass = computed(() => {
  if (actionAnim.value === 'petpet') return 'cat-anim-petpet';
  if (actionAnim.value === 'chew') return 'cat-anim-chew';
  if (actionAnim.value === 'stretch') return 'cat-anim-stretch';
  return '';
});

const defaultStatusLine = computed(() => {
  if (localMood.value === 'spark') return '今天状态真不错，继续稳住～';
  if (localMood.value === 'sleepy') return '有点困了吧？早点减屏歇一会儿～';
  if (localMood.value === 'stressed') return '先别急着扛，陪你做 4 秒深呼吸。';
  return '点我可以聊天或伸个懒腰喵～';
});

const groundY = () => Math.max(120, window.innerHeight - PET_H - 96);
const shadowScale = computed(() => Math.max(0.4, 1 - Math.max(0, groundY() - pos.y) / 420));
const shadowOpacity = computed(() => Math.max(0.1, shadowScale.value * 0.6));

let vx = 0;
let vy = 0;
let dragSamples: Array<{ t: number; x: number; y: number }> = [];
let dragStart = { px: 0, py: 0, ox: 0, oy: 0, moved: false };
let wanderTarget: number | null = null;
let walkPhase = 0;
let idlePhase = 0;
let nextWanderPickAt = 0;
let bounceState: { startMs: number; minScaleY: number } | null = null;
let lastFrameMs = 0;
let rafId: number | null = null;
let bubbleTimer: ReturnType<typeof setTimeout> | null = null;
let animTimer: ReturnType<typeof setTimeout> | null = null;
let fxSeq = 0;
let lastPawAt = 0;

// ---- 三段式自然待机状态（零 API 消耗）----
let lastInteractAt = Date.now();
let idleStage: 0 | 1 | 2 | 3 = 0;
let stage1Ms = 25000 + Math.random() * 20000; // 25~45s 轻表情
let stage2Ms = 70000 + Math.random() * 30000; // 70~100s 短句气泡
const STAGE3_MS = 180000; // 3 分钟后犯困打盹
let nextSleepZzzAt = 0;

const IDLE_EMOJIS = ['🎵', '✨', '🐾', '🐟'];

function resetIdle(): void {
  autoSleepy.value = false;
  idleStage = 0;
  lastInteractAt = Date.now();
  stage1Ms = 25000 + Math.random() * 20000;
  stage2Ms = 70000 + Math.random() * 30000;
}

function pickIdleLine(): string {
  const comfort = [
    '别硬扛呀，点我一起做 4 秒深呼吸吧',
    '累了就发会儿呆，我陪着你～',
    '不用一下子做完，先照顾好自己。',
  ];
  if (localMood.value === 'stressed' || localMood.value === 'sleepy') {
    return comfort[Math.floor(Math.random() * comfort.length)];
  }
  if (props.pendingCount > 0 && Math.random() < 0.35) {
    return `今天还有 ${props.pendingCount} 条待办，不急，一条条来～`;
  }
  const hour = new Date().getHours();
  if (hour >= 6 && hour < 12) {
    const lines = [
      '今天先从最轻的那件小事开始吧',
      '伸个懒腰，状态慢慢热起来～',
    ];
    return lines[Math.floor(Math.random() * lines.length)];
  }
  if (hour >= 12 && hour < 18) {
    const lines = [
      '盯屏幕挺久了吧？远眺窗外 20 秒喵',
      '下午容易犯困，去接杯温水吗？',
    ];
    return lines[Math.floor(Math.random() * lines.length)];
  }
  if (hour >= 18 && hour < 23) {
    const lines = [
      '今天辛苦啦，做不完的就留给明天吧',
      '要不点开晚间复盘记一笔？',
    ];
    return lines[Math.floor(Math.random() * lines.length)];
  }
  return '好晚了呀…早点放空休息吧 🌙';
}

function showBubble(text: string, thought = '', durationMs = 5500): void {
  bubbleText.value = text;
  thoughtText.value = thought;
  if (bubbleTimer) clearTimeout(bubbleTimer);
  bubbleTimer = setTimeout(() => {
    bubbleText.value = '';
    thoughtText.value = '';
  }, durationMs);
}

function closeBubble(): void {
  bubbleText.value = '';
  thoughtText.value = '';
  menuOpen.value = false;
}

function triggerAnim(kind: 'petpet' | 'chew' | 'stretch', ms = 700): void {
  actionAnim.value = kind;
  if (animTimer) clearTimeout(animTimer);
  animTimer = setTimeout(() => {
    actionAnim.value = '';
  }, ms);
}

function spawnFx(emoji: string, kind: 'heart' | 'snack' = 'heart'): void {
  const id = ++fxSeq;
  floatingEffects.value.push({
    id,
    emoji,
    offsetX: Math.round((Math.random() - 0.5) * 32),
    kind,
  });
  setTimeout(() => {
    floatingEffects.value = floatingEffects.value.filter((item) => item.id !== id);
  }, 1100);
}

function spawnRipple(x: number, y: number): void {
  const id = ++fxSeq;
  ripples.value.push({ id, x, y });
  setTimeout(() => {
    ripples.value = ripples.value.filter((item) => item.id !== id);
  }, 360);
}

function spawnPaw(): void {
  const now = Date.now();
  if (now - lastPawAt < 260) return;
  lastPawAt = now;
  const id = ++fxSeq;
  pawPrints.value.push({
    id,
    x: pos.x + PET_W * 0.4,
    y: pos.y + PET_H - 12,
    rot: Math.round((Math.random() - 0.5) * 24),
  });
  setTimeout(() => {
    pawPrints.value = pawPrints.value.filter((item) => item.id !== id);
  }, 1200);
}

watch(
  () => props.mood,
  (m) => {
    localMood.value = m;
  },
);

watch(
  () => props.externalBubble,
  (txt) => {
    if (txt) {
      resetIdle();
      showBubble(txt, props.externalThought, 6500);
    }
  },
);

function setMoveMode(mode: 'rest' | 'wander' | 'calm'): void {
  resetIdle();
  moveMode.value = mode;
  if (mode === 'wander') {
    nextWanderPickAt = 0;
  } else {
    wanderTarget = null;
    isWalking.value = false;
  }
}

function feedSnack(): void {
  resetIdle();
  spawnFx('🐟', 'snack');
  spawnFx('💛', 'heart');
  triggerAnim('chew', 900);
  showBubble('谢谢投喂冻干！你也记得喝口水～', '嚼嚼嚼…幸福感满格', 4500);
  menuOpen.value = false;
}

function toggleBreathing(): void {
  resetIdle();
  breathing.value = !breathing.value;
  if (breathing.value) {
    showBubble('跟着光环吸气 4 秒…慢慢呼气 6 秒…', '肩颈放松一点点', 12000);
  } else {
    showBubble('呼吸练习完成，轻轻松松～', '', 3500);
  }
  menuOpen.value = false;
}

function onPointerDown(ev: PointerEvent): void {
  resetIdle();
  dragging.value = true;
  flying.value = false;
  dragSamples = [{ t: performance.now(), x: ev.clientX, y: ev.clientY }];
  dragStart = { px: ev.clientX, py: ev.clientY, ox: pos.x, oy: pos.y, moved: false };
  (ev.currentTarget as HTMLElement).setPointerCapture(ev.pointerId);
}

function onPointerMove(ev: PointerEvent): void {
  if (!dragging.value) return;
  const dx = ev.clientX - dragStart.px;
  const dy = ev.clientY - dragStart.py;
  if (Math.abs(dx) > 6 || Math.abs(dy) > 6) {
    dragStart.moved = true;
  }
  const maxX = Math.max(8, window.innerWidth - PET_W - 8);
  const maxY = groundY();
  pos.x = Math.max(8, Math.min(maxX, dragStart.ox + dx));
  pos.y = Math.max(60, Math.min(maxY, dragStart.oy + dy));

  const now = performance.now();
  dragSamples.push({ t: now, x: ev.clientX, y: ev.clientY });
  while (dragSamples.length > 0 && now - dragSamples[0].t > 180) {
    dragSamples.shift();
  }
}

const PET_POS_KEY = 'life_butler_pet_pos_v1';

function savePetPos(): void {
  try {
    localStorage.setItem(
      PET_POS_KEY,
      JSON.stringify({ x: Math.round(pos.x), y: Math.round(pos.y), minimized: minimized.value }),
    );
  } catch {
    // ignore storage errors
  }
}

function bubblePosClass(): string {
  const v = pos.y < 220 ? 'top-full mt-2' : 'bottom-full mb-2';
  const h = typeof window !== 'undefined' && pos.x > window.innerWidth / 2 ? 'right-0' : 'left-0';
  return `${v} ${h}`;
}

function onPointerUp(ev: PointerEvent): void {
  if (!dragging.value) return;
  dragging.value = false;

  if (!dragStart.moved) {
    spawnRipple(ev.clientX, ev.clientY);
    spawnFx('🧡', 'heart');
    triggerAnim('petpet', 600);
    menuOpen.value = !menuOpen.value;
    if (menuOpen.value && !bubbleText.value) {
      bubbleText.value = defaultStatusLine.value;
    }
    return;
  }

  // 松手即稳稳停在当前位置，不乱弹也不强制掉落
  flying.value = false;
  vx = 0;
  vy = 0;
  bounceState = { startMs: performance.now(), minScaleY: 0.9 };
  savePetPos();
}

function clampToViewport(): void {
  const maxX = Math.max(8, window.innerWidth - PET_W - 8);
  pos.x = Math.min(maxX, Math.max(8, pos.x));
  pos.y = Math.min(groundY(), Math.max(60, pos.y));
}

function loop(nowMs: number): void {
  const dt = lastFrameMs ? Math.min(0.05, (nowMs - lastFrameMs) / 1000) : 0.016;
  lastFrameMs = nowMs;

  if (!minimized.value && props.enabled) {
    const gy = groundY();
    const maxX = Math.max(8, window.innerWidth - PET_W - 8);

    if (flying.value && !dragging.value) {
      isWalking.value = false;
      vy += GRAVITY * dt;
      pos.x += vx * dt;
      pos.y += vy * dt;

      if (pos.x <= 8) {
        pos.x = 8;
        vx = Math.abs(vx) * RESTITUTION;
        facingRight.value = true;
      } else if (pos.x >= maxX) {
        pos.x = maxX;
        vx = -Math.abs(vx) * RESTITUTION;
        facingRight.value = false;
      }

      if (pos.y >= gy) {
        pos.y = gy;
        if (Math.abs(vy) > 220) {
          vy = -Math.abs(vy) * RESTITUTION * 0.55;
          vx *= Math.max(0, 1 - GROUND_FRICTION * dt * 2);
          bounceState = { startMs: nowMs, minScaleY: 0.78 };
        } else {
          vy = 0;
          vx = 0;
          flying.value = false;
          bounceState = { startMs: nowMs, minScaleY: 0.86 };
        }
      }
      dyn.tiltDeg = Math.max(-18, Math.min(18, vx * 0.02));
    } else if (!dragging.value) {
      dyn.tiltDeg *= 0.85;
      if (moveMode.value === 'wander') {
        if (wanderTarget === null || nowMs > nextWanderPickAt) {
          wanderTarget = 16 + Math.random() * Math.max(20, maxX - 32);
          nextWanderPickAt = nowMs + 6000 + Math.random() * 5000;
        }
        const dist = wanderTarget - pos.x;
        if (Math.abs(dist) > 8) {
          isWalking.value = true;
          facingRight.value = dist > 0;
          pos.x += Math.sign(dist) * 42 * dt;
          walkPhase += dt * 7.2;
          rig.phase = walkPhase;
          spawnPaw();
        } else {
          isWalking.value = false;
        }
      } else {
        isWalking.value = false;
        idlePhase += dt * (autoSleepy.value ? 1.2 : 2.2);
        dyn.offsetY = Math.sin(idlePhase) * (autoSleepy.value ? 0.9 : 1.4);

        // 三段式自然待机反馈（仅在「待命」且菜单未打开、未呼吸练习时生效）
        if (moveMode.value === 'rest' && !menuOpen.value && !breathing.value) {
          const elapsed = Date.now() - lastInteractAt;
          if (props.inDnd) {
            if (elapsed >= STAGE3_MS && idleStage < 3) {
              idleStage = 3;
              autoSleepy.value = true;
              nextSleepZzzAt = nowMs + 8000;
            }
          } else if (idleStage === 0 && elapsed >= stage1Ms) {
            idleStage = 1;
            const emoji = IDLE_EMOJIS[Math.floor(Math.random() * IDLE_EMOJIS.length)];
            spawnFx(emoji, 'heart');
            triggerAnim(Math.random() < 0.5 ? 'petpet' : 'stretch', 750);
          } else if (idleStage === 1 && elapsed >= stage2Ms) {
            idleStage = 2;
            if (!bubbleText.value) {
              showBubble(pickIdleLine(), '', 4200);
            }
          } else if (idleStage < 3 && elapsed >= STAGE3_MS) {
            idleStage = 3;
            autoSleepy.value = true;
            nextSleepZzzAt = nowMs + 8000;
          }

          if (idleStage === 3 && autoSleepy.value && nowMs >= nextSleepZzzAt) {
            spawnFx('💤', 'heart');
            nextSleepZzzAt = nowMs + 18000;
          }
        }
      }
    }

    if (bounceState) {
      const t = Math.min(1, (nowMs - bounceState.startMs) / BOUNCE_DURATION_MS);
      const ease = 1 + (BOUNCE_C1 + 1) * Math.pow(t - 1, 3) + BOUNCE_C1 * Math.pow(t - 1, 2);
      const sy = bounceState.minScaleY + (1 - bounceState.minScaleY) * ease;
      dyn.scaleY = sy;
      dyn.scaleX = 1 / Math.max(0.75, Math.sqrt(sy));
      if (t >= 1) {
        bounceState = null;
        dyn.scaleX = 1;
        dyn.scaleY = 1;
      }
    }
  }

  rafId = requestAnimationFrame(loop);
}

onMounted(() => {
  pos.x = Math.max(12, Math.min(window.innerWidth - PET_W - 18, window.innerWidth - PET_W - 20));
  pos.y = groundY();
  try {
    const raw = localStorage.getItem(PET_POS_KEY);
    if (raw) {
      const saved = JSON.parse(raw) as { x?: number; y?: number; minimized?: boolean };
      if (typeof saved.x === 'number') pos.x = saved.x;
      if (typeof saved.y === 'number') pos.y = saved.y;
      if (typeof saved.minimized === 'boolean') minimized.value = saved.minimized;
      clampToViewport();
    }
  } catch {
    // ignore
  }
  window.addEventListener('resize', clampToViewport);
  rafId = requestAnimationFrame(loop);
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', clampToViewport);
  if (rafId !== null) cancelAnimationFrame(rafId);
  if (bubbleTimer) clearTimeout(bubbleTimer);
  if (animTimer) clearTimeout(animTimer);
});
</script>

<template>
  <div v-if="enabled" class="fixed inset-0 pointer-events-none z-40">
    <!-- 收起态：贴边小猫耳拉环 -->
    <button
      v-if="minimized"
      type="button"
      title="呼出小橘猫陪伴桌宠"
      class="pointer-events-auto fixed right-0 bottom-28 flex items-center gap-1.5 pl-2.5 pr-2 py-2 rounded-l-full bg-surface/95 border border-r-0 border-line shadow-md text-xs text-ink font-medium hover:pr-3 transition-all"
      @click="minimized = false; resetIdle(); savePetPos()"
    >
      <span class="w-2.5 h-2.5 rounded-full bg-accent"></span>
      <span>小猫</span>
    </button>

    <!-- 散步爪印轨迹 -->
    <span
      v-for="paw in pawPrints"
      :key="paw.id"
      class="pointer-events-none fixed text-[10px] cat-paw-fade z-30"
      :style="{ left: `${paw.x}px`, top: `${paw.y}px`, transform: `rotate(${paw.rot}deg)` }"
    >
      🐾
    </span>

    <!-- 点击局部涟漪 -->
    <span
      v-for="rip in ripples"
      :key="rip.id"
      class="pointer-events-none fixed w-10 h-10 -ml-5 -mt-5 rounded-full border-2 border-accent/70 cat-ripple z-50"
      :style="{ left: `${rip.x}px`, top: `${rip.y}px` }"
    ></span>

    <!-- 展开态 -->
    <div
      v-if="!minimized"
      class="pointer-events-auto fixed select-none touch-none"
      :style="{
        left: '0px',
        top: '0px',
        transform: `translate3d(${pos.x.toFixed(1)}px, ${pos.y.toFixed(1)}px, 0)`,
        willChange: 'transform',
      }"
      @pointerdown="onPointerDown"
      @pointermove="onPointerMove"
      @pointerup="onPointerUp"
      @pointercancel="onPointerUp"
    >
      <!-- 气泡与快捷动作面板 -->
      <div
        v-if="bubbleText || thoughtText || menuOpen"
        class="absolute w-56 rounded-2xl bg-surface/95 backdrop-blur border border-line shadow-lg p-3 space-y-2 text-xs cat-bubble-in"
        :class="[bubblePosClass(), menuOpen ? 'pointer-events-auto' : 'pointer-events-none']"
        @pointerdown.stop
      >
        <div class="flex items-start justify-between gap-2">
          <div class="space-y-1 min-w-0">
            <p class="text-ink leading-relaxed">{{ bubbleText || defaultStatusLine }}</p>
            <p v-if="thoughtText" class="text-[11px] italic text-ink-muted leading-snug">
              （{{ thoughtText }}）
            </p>
          </div>
          <button
            type="button"
            class="pointer-events-auto text-ink-muted hover:text-ink text-[11px] shrink-0"
            aria-label="关闭气泡"
            @click="closeBubble"
          >
            ✕
          </button>
        </div>

        <div v-if="menuOpen" class="pt-2 border-t border-line/70 space-y-2">
          <div class="grid grid-cols-3 gap-1 bg-canvas p-0.5 rounded-xl border border-line/70">
            <button
              v-for="m in modeOptions"
              :key="m.value"
              type="button"
              class="py-1 rounded-lg text-[11px] font-medium transition"
              :class="moveMode === m.value ? 'bg-surface text-accent shadow-sm' : 'text-ink-muted'"
              @click="setMoveMode(m.value)"
            >
              {{ m.label }}
            </button>
          </div>

          <div class="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              class="px-2 py-1.5 rounded-xl bg-accent-soft text-accent font-medium"
              @click="feedSnack"
            >
              投喂冻干 🐟
            </button>
            <button
              type="button"
              class="px-2 py-1.5 rounded-xl bg-subtle border border-line text-ink font-medium"
              @click="toggleBreathing"
            >
              {{ breathing ? '结束呼吸' : '4秒深呼吸' }}
            </button>
          </div>

          <div class="flex items-center justify-between text-[10px] text-ink-muted">
            <button type="button" class="underline hover:text-accent" @click="emit('openButler'); menuOpen = false">
              去管家页聊聊
            </button>
            <button type="button" class="underline hover:text-ink" @click="minimized = true; menuOpen = false; savePetPos()">
              贴边收起
            </button>
          </div>
        </div>
      </div>

      <!-- 呼吸光环 -->
      <div
        v-if="breathing"
        class="pointer-events-none absolute -inset-4 rounded-full border-2 border-accent/60 bg-accent/10 animate-ping"
        style="animation-duration: 3.6s"
      ></div>

      <!-- 飘浮特效 -->
      <span
        v-for="fx in floatingEffects"
        :key="fx.id"
        class="pointer-events-none absolute left-1/2 -top-2 text-base z-30"
        :class="fx.kind === 'snack' ? 'cat-snack-drop' : 'cat-heart-rise'"
        :style="{ marginLeft: `${fx.offsetX}px` }"
      >
        {{ fx.emoji }}
      </span>

      <!-- 小猫主体（6 图层分件骨骼行走） -->
      <div class="relative cursor-grab active:cursor-grabbing origin-bottom" :style="{ transform: bodyTransform }">
        <span
          v-if="displayMood === 'spark'"
          class="pointer-events-none absolute -top-3 left-1/2 text-sm animate-bounce"
          :style="{ transform: `translateX(-50%) scaleX(${facingRight ? 1 : -1})` }"
        >
          ✨
        </span>
        <span
          v-else-if="displayMood === 'sleepy'"
          class="pointer-events-none absolute -top-2 right-0 text-[11px] font-bold text-accent"
          :style="{ transform: `scaleX(${facingRight ? 1 : -1})` }"
        >
          Zzz
        </span>
        <span
          v-else-if="displayMood === 'stressed'"
          class="pointer-events-none absolute -top-1 right-1 text-sm"
          :style="{ transform: `scaleX(${facingRight ? 1 : -1})` }"
        >
          💧
        </span>

        <img
          v-if="!isWalking"
          :src="`${baseUrl}pet-cat.png`"
          alt="拾光小橘猫桌宠"
          draggable="false"
          :class="actionAnimClass"
          class="h-[82px] w-auto select-none pointer-events-none drop-shadow-[0_6px_14px_rgba(45,38,32,0.2)]"
        />
        <div
          v-else
          :class="actionAnimClass"
          class="relative h-[82px] w-[100px] select-none pointer-events-none drop-shadow-[0_6px_14px_rgba(45,38,32,0.2)]"
        >
          <img :src="`${baseUrl}pet-parts/tail.png`" alt="" draggable="false" class="absolute inset-0 w-full h-full object-contain" :style="rigStyles.tail" />
          <img :src="`${baseUrl}pet-parts/leg-rb.png`" alt="" draggable="false" class="absolute inset-0 w-full h-full object-contain" :style="rigStyles.legRb" />
          <img :src="`${baseUrl}pet-parts/leg-rf.png`" alt="" draggable="false" class="absolute inset-0 w-full h-full object-contain" :style="rigStyles.legRf" />
          <img :src="`${baseUrl}pet-parts/body.png`" alt="拾光小橘猫桌宠" draggable="false" class="absolute inset-0 w-full h-full object-contain" :style="rigStyles.body" />
          <img :src="`${baseUrl}pet-parts/leg-lb.png`" alt="" draggable="false" class="absolute inset-0 w-full h-full object-contain" :style="rigStyles.legLb" />
          <img :src="`${baseUrl}pet-parts/leg-lf.png`" alt="" draggable="false" class="absolute inset-0 w-full h-full object-contain" :style="rigStyles.legLf" />
        </div>
      </div>

      <div
        class="mx-auto -mt-1.5 h-2 rounded-full bg-ink/20 blur-[2px]"
        :style="{ width: `${Math.round(52 * shadowScale)}px`, opacity: shadowOpacity }"
      ></div>
    </div>
  </div>
</template>

<style scoped>
.cat-bubble-in {
  animation: cat-bubble 0.2s ease-out;
}
@keyframes cat-bubble {
  from { opacity: 0; transform: translateY(6px) scale(0.96); }
  to { opacity: 1; transform: translateY(0) scale(1); }
}
.cat-paw-fade {
  animation: cat-paw 1.2s ease-out forwards;
}
@keyframes cat-paw {
  from { opacity: 0.7; }
  to { opacity: 0; transform: translateY(-4px); }
}
.cat-ripple {
  animation: cat-rip 0.35s ease-out forwards;
}
@keyframes cat-rip {
  from { transform: scale(0.4); opacity: 0.9; }
  to { transform: scale(1.6); opacity: 0; }
}
.cat-heart-rise {
  animation: cat-rise 1s ease-out forwards;
}
@keyframes cat-rise {
  from { transform: translateY(0) scale(0.8); opacity: 1; }
  to { transform: translateY(-42px) scale(1.15); opacity: 0; }
}
.cat-snack-drop {
  animation: cat-drop 0.9s ease-in forwards;
}
@keyframes cat-drop {
  from { transform: translateY(-28px); opacity: 1; }
  to { transform: translateY(18px) scale(0.7); opacity: 0; }
}
.cat-anim-petpet {
  animation: cat-squish 0.5s ease-in-out;
}
@keyframes cat-squish {
  0%, 100% { transform: scale(1, 1); }
  45% { transform: scale(1.08, 0.9); }
}
.cat-anim-chew {
  animation: cat-chew 0.3s ease-in-out 3;
}
@keyframes cat-chew {
  0%, 100% { transform: scaleY(1); }
  50% { transform: scaleY(0.94); }
}
.cat-anim-stretch {
  animation: cat-stretch 0.8s ease-in-out;
}
@keyframes cat-stretch {
  0%, 100% { transform: scale(1, 1); }
  45% { transform: scale(1.12, 0.88) translateY(3px); }
  75% { transform: scale(0.96, 1.06) translateY(-2px); }
}
</style>
