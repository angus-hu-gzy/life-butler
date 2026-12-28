<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, reactive, ref, watch } from 'vue';

export type PetMood = 'calm' | 'spark' | 'sleepy' | 'stressed';
type ActionKind = '' | 'petpet' | 'wiggle' | 'stretch' | 'chew' | 'hop' | 'look' | 'tail_flick';
type MoveMode = 'stay' | 'wander';

const props = withDefaults(
  defineProps<{
    enabled?: boolean;
    mood?: PetMood;
    externalBubble?: string;
    externalThought?: string;
  }>(),
  {
    enabled: true,
    mood: 'calm',
    externalBubble: '',
    externalThought: '',
  },
);

const emit = defineEmits<{
  openButler: [];
}>();

const baseUrl = import.meta.env.BASE_URL;
const STORAGE_KEY = 'life_butler_pet_state_v2';
const PET_W = 100;
const PET_H = 88;
const SAFE_TOP = 64;
const SAFE_BOTTOM = 84;
const SAFE_SIDE = 8;

const modeOptions: Array<{ value: MoveMode; label: string }> = [
  { value: 'stay', label: '固定待命' },
  { value: 'wander', label: '轻散步' },
];

const headLines = [
  { text: '呼噜呼噜～摸头好舒服呀喵', thought: '尾巴轻轻晃起来了' },
  { text: '你刚才认真做事的样子很棒哦～', thought: '悄悄给你加点能量' },
  { text: '累了就歇两分钟，我在这儿陪着你。', thought: '乖乖蹲好' },
];

const bellyLines = [
  { text: '哎呀别戳肚肚啦，痒痒的喵～', thought: '缩一下再弹回来' },
  { text: '哼哼，本喵可是软乎乎的！', thought: '挥挥小爪子' },
  { text: '戳完记得喝口温水哦～', thought: '顺便监督一下' },
];

const minimized = ref(false);
const menuOpen = ref(false);
const breathing = ref(false);
const napping = ref(false);
const bubbleText = ref('');
const thoughtText = ref('');
const localMood = ref<PetMood>(props.mood);
const moveMode = ref<MoveMode>('stay');
const actionKind = ref<ActionKind>('');

const floatingEffects = ref<
  Array<{ id: number; emoji: string; offsetX: number; kind: 'heart' | 'snack' }>
>([]);
const pawPrints = ref<Array<{ id: number; x: number; y: number; rot: number }>>([]);
const ripples = ref<Array<{ id: number; x: number; y: number }>>([]);

const pos = reactive({ x: 20, y: 420 });
const anchorX = ref(20);
const facingRight = ref(true);
const dragging = ref(false);
const viewport = reactive({ w: 390, h: 844 });

// 60fps 骨骼变换与躯干弹簧平滑状态
const rig = reactive({
  tailAng: 0,
  lfAng: 0,
  lfLift: 0,
  rfAng: 0,
  rfLift: 0,
  lbAng: 0,
  lbLift: 0,
  rbAng: 0,
  rbLift: 0,
  bodyDy: 0,
  bodyScaleX: 1,
  bodyScaleY: 1,
  tiltDeg: 0,
  offsetY: 0,
});

const rigStyles = computed(() => ({
  tail: {
    transformOrigin: '20.8% 42.0%',
    transform: `rotate(${rig.tailAng.toFixed(2)}deg)`,
  },
  legRb: {
    transformOrigin: '34.4% 75.3%',
    transform: `translateY(${rig.rbLift.toFixed(2)}px) rotate(${rig.rbAng.toFixed(2)}deg)`,
  },
  legRf: {
    transformOrigin: '73.2% 72.7%',
    transform: `translateY(${rig.rfLift.toFixed(2)}px) rotate(${rig.rfAng.toFixed(2)}deg)`,
  },
  body: {
    transformOrigin: '50% 72%',
    transform: `translateY(${rig.bodyDy.toFixed(2)}px) scale(${rig.bodyScaleX.toFixed(3)}, ${rig.bodyScaleY.toFixed(3)})`,
  },
  legLb: {
    transformOrigin: '17.5% 74.7%',
    transform: `translateY(${rig.lbLift.toFixed(2)}px) rotate(${rig.lbAng.toFixed(2)}deg)`,
  },
  legLf: {
    transformOrigin: '58.5% 74.0%',
    transform: `translateY(${rig.lfLift.toFixed(2)}px) rotate(${rig.lfAng.toFixed(2)}deg)`,
  },
}));

const bodyTransform = computed(() => {
  const flip = facingRight.value ? 1 : -1;
  return `translateY(${rig.offsetY.toFixed(2)}px) rotate(${rig.tiltDeg.toFixed(2)}deg) scaleX(${flip})`;
});

// 气泡防越界自动翻转：靠近顶部时改在下方展开
const bubblePositionClass = computed(() => {
  const vClass = pos.y < 230 ? 'top-full mt-2' : 'bottom-full mb-2';
  const hClass = pos.x > viewport.w / 2 ? 'right-0' : 'left-0';
  return `${vClass} ${hClass}`;
});

const effectiveMood = computed<PetMood>(() => (napping.value ? 'sleepy' : localMood.value));

const defaultStatusLine = computed(() => {
  if (napping.value) return '呼噜呼噜…正在小憩打盹～';
  if (breathing.value) return '吸气 4 秒…慢慢呼气 6 秒…';
  if (effectiveMood.value === 'spark') return '今天状态真不错，稳稳推进～';
  if (effectiveMood.value === 'sleepy') return '有点困了吧？早点减屏歇一会儿～';
  if (effectiveMood.value === 'stressed') return '先别急着扛，陪你做个慢呼吸。';
  return '拖我可以放到任意位置，轻点有动作喵～';
});

const breathProgressLabel = ref('');
const breathHaloScale = ref(1);

let actionStartedAt = 0;
let actionDurationMs = 0;
let settleStartedAt = 0;
let walkPhase = 0;
let walkSpeed = 0;
let wanderTargetX: number | null = null;
let wanderPauseUntil = 0;
let nextIdleActionAt = 0;
let nextNapZzzAt = 0;
let breathStartMs = 0;
let lastFrameMs = 0;
let rafId: number | null = null;
let bubbleTimer: ReturnType<typeof setTimeout> | null = null;
let fxSeq = 0;
let lastPawAt = 0;
let lastTapAt = 0;
let tapMenuTimer: ReturnType<typeof setTimeout> | null = null;
let pokeIdx = 0;

let dragStart = { px: 0, py: 0, ox: 0, oy: 0, lastX: 0, moved: false, relY: 0.5 };
let dragTiltTarget = 0;

function getBounds() {
  const maxX = Math.max(SAFE_SIDE, viewport.w - PET_W - SAFE_SIDE);
  const maxY = Math.max(SAFE_TOP, viewport.h - PET_H - SAFE_BOTTOM);
  return { minX: SAFE_SIDE, maxX, minY: SAFE_TOP, maxY };
}

function saveState(): void {
  try {
    localStorage.setItem(
      STORAGE_KEY,
      JSON.stringify({
        x: Math.round(pos.x),
        y: Math.round(pos.y),
        facingRight: facingRight.value,
        minimized: minimized.value,
        moveMode: moveMode.value,
      }),
    );
  } catch {
    // 忽略无痕模式存储限制
  }
}

function loadState(): void {
  viewport.w = window.innerWidth;
  viewport.h = window.innerHeight;
  const b = getBounds();
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as {
        x?: number;
        y?: number;
        facingRight?: boolean;
        minimized?: boolean;
        moveMode?: MoveMode;
      };
      if (typeof parsed.x === 'number' && typeof parsed.y === 'number') {
        pos.x = Math.max(b.minX, Math.min(b.maxX, parsed.x));
        pos.y = Math.max(b.minY, Math.min(b.maxY, parsed.y));
        anchorX.value = pos.x;
        if (typeof parsed.facingRight === 'boolean') facingRight.value = parsed.facingRight;
        if (typeof parsed.minimized === 'boolean') minimized.value = parsed.minimized;
        if (parsed.moveMode === 'stay' || parsed.moveMode === 'wander') moveMode.value = parsed.moveMode;
        return;
      }
    }
  } catch {
    // fall back to default corner
  }
  pos.x = Math.max(b.minX, b.maxX - 10);
  pos.y = b.maxY;
  anchorX.value = pos.x;
}

function clampToViewport(): void {
  viewport.w = window.innerWidth;
  viewport.h = window.innerHeight;
  const b = getBounds();
  pos.x = Math.max(b.minX, Math.min(b.maxX, pos.x));
  pos.y = Math.max(b.minY, Math.min(b.maxY, pos.y));
  anchorX.value = Math.max(b.minX, Math.min(b.maxX, anchorX.value));
}

function showBubble(text: string, thought = '', durationMs = 5200): void {
  bubbleText.value = text;
  thoughtText.value = thought;
  if (bubbleTimer) clearTimeout(bubbleTimer);
  if (durationMs > 0) {
    bubbleTimer = setTimeout(() => {
      bubbleText.value = '';
      thoughtText.value = '';
    }, durationMs);
  }
}

function closeBubble(): void {
  bubbleText.value = '';
  thoughtText.value = '';
  menuOpen.value = false;
}

function triggerAction(kind: Exclude<ActionKind, ''>, durationMs: number): void {
  actionKind.value = kind;
  actionStartedAt = performance.now();
  actionDurationMs = durationMs;
}

function spawnFx(emoji: string, kind: 'heart' | 'snack' = 'heart'): void {
  const id = ++fxSeq;
  floatingEffects.value.push({
    id,
    emoji,
    offsetX: Math.round((Math.random() - 0.5) * 34),
    kind,
  });
  setTimeout(() => {
    floatingEffects.value = floatingEffects.value.filter((item) => item.id !== id);
  }, 1050);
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
  if (now - lastPawAt < 280) return;
  lastPawAt = now;
  const id = ++fxSeq;
  pawPrints.value.push({
    id,
    x: pos.x + PET_W * 0.42,
    y: pos.y + PET_H - 12,
    rot: Math.round((Math.random() - 0.5) * 20),
  });
  setTimeout(() => {
    pawPrints.value = pawPrints.value.filter((item) => item.id !== id);
  }, 1150);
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
      napping.value = false;
      triggerAction('look', 1100);
      showBubble(txt, props.externalThought, 6500);
    }
  },
);

function setMoveMode(mode: MoveMode): void {
  moveMode.value = mode;
  anchorX.value = pos.x;
  wanderTargetX = null;
  wanderPauseUntil = 0;
  if (mode === 'wander') {
    napping.value = false;
    showBubble('在附近小范围巡逻一下，不乱跑～', '±90px 轻散步', 3000);
  } else {
    showBubble('乖乖待在你放的位置不动啦～', '固定待命', 2800);
  }
  saveState();
}

function feedSnack(): void {
  napping.value = false;
  spawnFx('🐟', 'snack');
  setTimeout(() => spawnFx('💛', 'heart'), 320);
  triggerAction('chew', 1350);
  showBubble('啊呜啊呜～冻干小鱼太香啦！', '你也记得喝口温水呀', 4200);
  menuOpen.value = false;
}

function doStretch(): void {
  napping.value = false;
  triggerAction('stretch', 1500);
  spawnFx('🌿', 'heart');
  showBubble('伸个大大的懒腰～你也松一下肩膀吧', '拉长脊椎好舒服', 4200);
  menuOpen.value = false;
}

function doHop(): void {
  napping.value = false;
  triggerAction('hop', 980);
  spawnFx('✨', 'heart');
  setTimeout(() => spawnFx('🎵', 'heart'), 260);
  showBubble('嘿咻～原地蹦两下开心一下！', '精力 +5', 3800);
  menuOpen.value = false;
}

function toggleNap(): void {
  napping.value = !napping.value;
  if (napping.value) {
    moveMode.value = 'stay';
    breathing.value = false;
    triggerAction('stretch', 900);
    showBubble('蜷起来打个小盹…呼噜呼噜', '轻点可以叫醒我', 3600);
  } else {
    triggerAction('look', 900);
    showBubble('伸个懒腰醒来啦～继续陪你', '', 3200);
  }
  menuOpen.value = false;
  saveState();
}

function toggleBreathing(): void {
  breathing.value = !breathing.value;
  if (breathing.value) {
    napping.value = false;
    breathStartMs = performance.now();
    showBubble('跟着光环和我的呼吸：鼻吸 4 秒 → 缓呼 6 秒', '肩颈慢慢沉下来', 0);
  } else {
    breathProgressLabel.value = '';
    showBubble('这轮呼吸完成啦，是不是松快一点？', '', 3500);
  }
  menuOpen.value = false;
}

function minimizePet(): void {
  minimized.value = true;
  menuOpen.value = false;
  saveState();
}

function restorePet(): void {
  minimized.value = false;
  triggerAction('look', 900);
  saveState();
}

function onPointerDown(ev: PointerEvent): void {
  if (ev.button === 2) return;
  dragging.value = true;
  dragTiltTarget = 0;
  const rect = (ev.currentTarget as HTMLElement).getBoundingClientRect();
  const relY = rect.height > 0 ? (ev.clientY - rect.top) / rect.height : 0.5;
  dragStart = {
    px: ev.clientX,
    py: ev.clientY,
    ox: pos.x,
    oy: pos.y,
    lastX: ev.clientX,
    moved: false,
    relY,
  };
  (ev.currentTarget as HTMLElement).setPointerCapture?.(ev.pointerId);
}

function onPointerMove(ev: PointerEvent): void {
  if (!dragging.value) return;
  const dx = ev.clientX - dragStart.px;
  const dy = ev.clientY - dragStart.py;
  if (Math.abs(dx) > 5 || Math.abs(dy) > 5) {
    dragStart.moved = true;
  }
  const b = getBounds();
  pos.x = Math.max(b.minX, Math.min(b.maxX, dragStart.ox + dx));
  pos.y = Math.max(b.minY, Math.min(b.maxY, dragStart.oy + dy));

  const stepDx = ev.clientX - dragStart.lastX;
  dragStart.lastX = ev.clientX;
  if (Math.abs(stepDx) > 0.5) {
    facingRight.value = stepDx > 0;
    dragTiltTarget = Math.max(-10, Math.min(10, stepDx * 0.9));
  }
}

function onPointerUp(ev: PointerEvent): void {
  if (!dragging.value) return;
  dragging.value = false;
  dragTiltTarget = 0;

  if (dragStart.moved) {
    // 精准落位：松手即停在当前坐标，不重力掉落也不甩飞
    anchorX.value = pos.x;
    wanderTargetX = null;
    settleStartedAt = performance.now();
    saveState();
    return;
  }

  // 双击触发开心原地蹦蹦；单击按头/肚分部位互动并开关菜单
  const now = performance.now();
  if (now - lastTapAt < 280) {
    if (tapMenuTimer) {
      clearTimeout(tapMenuTimer);
      tapMenuTimer = null;
    }
    lastTapAt = 0;
    napping.value = false;
    spawnRipple(ev.clientX, ev.clientY);
    triggerAction('hop', 980);
    spawnFx('✨', 'heart');
    showBubble('嘿嘿！双击小猫开心蹦两下～', '', 3200);
    return;
  }

  lastTapAt = now;
  spawnRipple(ev.clientX, ev.clientY);
  napping.value = false;
  pokeIdx += 1;

  if (dragStart.relY < 0.48) {
    triggerAction('petpet', 780);
    spawnFx('💗', 'heart');
    const pick = headLines[(pokeIdx - 1) % headLines.length];
    if (!menuOpen.value) showBubble(pick.text, pick.thought, 4500);
  } else {
    triggerAction('wiggle', 720);
    spawnFx('🧡', 'heart');
    const pick = bellyLines[(pokeIdx - 1) % bellyLines.length];
    if (!menuOpen.value) showBubble(pick.text, pick.thought, 4500);
  }

  if (tapMenuTimer) clearTimeout(tapMenuTimer);
  tapMenuTimer = setTimeout(() => {
    menuOpen.value = !menuOpen.value;
    if (menuOpen.value && !bubbleText.value) {
      bubbleText.value = defaultStatusLine.value;
    }
  }, 210);
}

function damp(current: number, target: number, lambda: number, dt: number): number {
  return current + (target - current) * (1 - Math.exp(-lambda * dt));
}

function stepRig(nowMs: number): void {
  const dt = lastFrameMs ? Math.min(0.05, (nowMs - lastFrameMs) / 1000) : 0.016;
  lastFrameMs = nowMs;

  if (!minimized.value && props.enabled) {
    const t = nowMs / 1000;

    // 默认待机有机呼吸 + 双频尾巴轻摆
    let targetTail = Math.sin(t * 2.1) * 7.5 + Math.sin(t * 4.6) * 2.4;
    let targetLfAng = Math.sin(t * 1.4) * 1.6;
    let targetRfAng = -Math.sin(t * 1.4 + 0.8) * 1.4;
    let targetLbAng = 0;
    let targetRbAng = 0;
    let targetLfLift = 0;
    let targetRfLift = 0;
    let targetLbLift = 0;
    let targetRbLift = 0;
    let targetBodyDy = -Math.sin(t * 1.9) * 1.0;
    let targetBodyScaleX = 1 - Math.sin(t * 1.9) * 0.012;
    let targetBodyScaleY = 1 + Math.sin(t * 1.9) * 0.024;
    let targetTilt = 0;
    let targetOffsetY = 0;

    // 打盹呼噜态
    if (napping.value && !dragging.value && actionKind.value === '') {
      targetTail = Math.sin(t * 0.9) * 3.5;
      targetBodyScaleY = 0.93 + Math.sin(t * 1.15) * 0.026;
      targetBodyScaleX = 1.045 - Math.sin(t * 1.15) * 0.014;
      targetBodyDy = 2.5 - Math.sin(t * 1.15) * 0.8;
      if (nowMs > nextNapZzzAt) {
        spawnFx('💤', 'heart');
        nextNapZzzAt = nowMs + 3400;
      }
    }

    // 4-6 深呼吸同步（周期 10 秒：4s 缓慢吸气膨起 → 6s 温和呼气沉降）
    if (breathing.value && !dragging.value) {
      const cycle = ((nowMs - breathStartMs) % 10000) / 1000;
      if (cycle < 4) {
        const p = Math.sin((cycle / 4) * (Math.PI / 2));
        targetBodyScaleY = 1 + p * 0.07;
        targetBodyScaleX = 1 + p * 0.04;
        targetBodyDy = -p * 2.5;
        breathHaloScale.value = 0.88 + p * 0.34;
        breathProgressLabel.value = `吸气 ${Math.ceil(4 - cycle)}s`;
      } else {
        const p = Math.cos(((cycle - 4) / 6) * (Math.PI / 2));
        targetBodyScaleY = 1 + p * 0.07;
        targetBodyScaleX = 1 + p * 0.04;
        targetBodyDy = -p * 2.5;
        breathHaloScale.value = 0.88 + p * 0.34;
        breathProgressLabel.value = `呼气 ${Math.ceil(10 - cycle)}s`;
      }
    }

    // 轻散步模式：仅在锚点 ±90px 内柔和往返
    if (!dragging.value && moveMode.value === 'wander' && actionKind.value === '' && !napping.value) {
      const b = getBounds();
      const minPatrol = Math.max(b.minX, anchorX.value - 90);
      const maxPatrol = Math.min(b.maxX, anchorX.value + 90);

      if (nowMs < wanderPauseUntil) {
        walkSpeed = damp(walkSpeed, 0, 8, dt);
      } else {
        if (wanderTargetX === null || Math.abs(wanderTargetX - pos.x) < 6) {
          if (wanderTargetX !== null) {
            wanderPauseUntil = nowMs + 2200 + Math.random() * 2600;
          }
          wanderTargetX =
            minPatrol + Math.random() * Math.max(12, maxPatrol - minPatrol);
        } else {
          const dist = wanderTargetX - pos.x;
          facingRight.value = dist > 0;
          const desired = Math.sign(dist) * Math.min(34, Math.abs(dist) * 1.6 + 10);
          walkSpeed = damp(walkSpeed, desired, 6, dt);
        }
      }

      if (Math.abs(walkSpeed) > 3) {
        pos.x = Math.max(b.minX, Math.min(b.maxX, pos.x + walkSpeed * dt));
        walkPhase += dt * (3.8 + Math.abs(walkSpeed) * 0.09);
        const s = Math.sin(walkPhase);
        const c = Math.cos(walkPhase);
        targetLfAng = s * 16;
        targetLfLift = Math.max(0, -c) * -2.2;
        targetRfAng = 6 - s * 15;
        targetRfLift = Math.max(0, c) * -2.2;
        targetLbAng = -2 - s * 14;
        targetLbLift = Math.max(0, c) * -1.8;
        targetRbAng = 5 + s * 14.5;
        targetRbLift = Math.max(0, -c) * -1.8;
        targetTail = Math.sin(walkPhase) * 11;
        targetBodyDy = -Math.abs(s) * 1.6;
        spawnPaw();
      }
    } else {
      walkSpeed = 0;
    }

    // 自主待机小动作（固定待命模式下每隔 8~14 秒随机做出自然微动作，不改变位置）
    if (
      !dragging.value &&
      !napping.value &&
      !breathing.value &&
      actionKind.value === '' &&
      moveMode.value === 'stay'
    ) {
      if (nextIdleActionAt === 0) {
        nextIdleActionAt = nowMs + 7000 + Math.random() * 5000;
      } else if (nowMs > nextIdleActionAt) {
        const pool: Array<{ kind: Exclude<ActionKind, ''>; ms: number }> = [
          { kind: 'tail_flick', ms: 1000 },
          { kind: 'look', ms: 1300 },
          { kind: 'stretch', ms: 1400 },
        ];
        const chosen = pool[Math.floor(Math.random() * pool.length)];
        triggerAction(chosen.kind, chosen.ms);
        nextIdleActionAt = nowMs + 9000 + Math.random() * 7000;
      }
    }

    // 拖拽中：轻微抬起与跟随倾角
    if (dragging.value) {
      targetBodyScaleY = 1.04;
      targetBodyScaleX = 0.96;
      targetTilt = dragTiltTarget;
      targetTail = Math.sin(t * 9) * 14;
      targetLfAng = 12;
      targetRfAng = -10;
      targetLbAng = 10;
      targetRbAng = -8;
      dragTiltTarget = damp(dragTiltTarget, 0, 6, dt);
    }

    // 落位轻缓冲（软垫感，不乱弹）
    if (settleStartedAt > 0) {
      const p = (nowMs - settleStartedAt) / 240;
      if (p >= 1) {
        settleStartedAt = 0;
      } else {
        const wave = Math.sin(p * Math.PI);
        targetBodyScaleY -= wave * 0.1;
        targetBodyScaleX += wave * 0.08;
        targetBodyDy += wave * 3;
      }
    }

    // 主动动作叠加层
    if (actionKind.value !== '') {
      const elapsed = nowMs - actionStartedAt;
      const p = Math.min(1, elapsed / Math.max(1, actionDurationMs));
      if (p >= 1) {
        actionKind.value = '';
      } else if (actionKind.value === 'petpet') {
        const wave = Math.sin(p * Math.PI * 3);
        targetBodyScaleY = 0.92 + wave * 0.07;
        targetBodyScaleX = 1.07 - wave * 0.06;
        targetBodyDy = 2.5 - wave * 2;
        targetTail = Math.sin(p * Math.PI * 6) * 20;
        targetTilt = wave * 3.2;
      } else if (actionKind.value === 'wiggle') {
        const wave = Math.sin(p * Math.PI * 4);
        targetTilt = wave * 6.5;
        targetLfAng = -18 + wave * 14;
        targetRfAng = -14 - wave * 14;
        targetTail = wave * 22;
        targetBodyScaleY = 0.96 + Math.abs(wave) * 0.05;
      } else if (actionKind.value === 'stretch') {
        const env = Math.sin(p * Math.PI);
        targetBodyScaleX = 1 + env * 0.18;
        targetBodyScaleY = 1 - env * 0.15;
        targetBodyDy = env * 4;
        targetLfAng = -env * 24;
        targetRfAng = -env * 18;
        targetLbAng = env * 16;
        targetRbAng = env * 18;
        targetTail = env * 24;
      } else if (actionKind.value === 'chew') {
        const wave = Math.sin(p * Math.PI * 8);
        targetBodyScaleY = 0.97 + wave * 0.05;
        targetBodyScaleX = 1.03 - wave * 0.04;
        targetTilt = wave * 3.5;
        targetTail = Math.sin(p * Math.PI * 6) * 16;
      } else if (actionKind.value === 'hop') {
        const sub = (p * 2) % 1;
        const arc = Math.sin(sub * Math.PI);
        targetOffsetY = -arc * 22;
        targetBodyScaleY = arc > 0.25 ? 1.07 : 0.9;
        targetBodyScaleX = arc > 0.25 ? 0.94 : 1.08;
        targetLfAng = -arc * 16;
        targetRfAng = -arc * 12;
        targetLbAng = arc * 18;
        targetRbAng = arc * 14;
        targetTail = arc * 20;
      } else if (actionKind.value === 'look') {
        const wave = Math.sin(p * Math.PI * 2);
        targetTilt = wave * 6.5;
        targetTail = Math.sin(p * Math.PI * 4) * 15;
      } else if (actionKind.value === 'tail_flick') {
        targetTail = Math.sin(p * Math.PI * 5) * 26;
      }
    }

    // 指数弹簧阻尼过渡，消除生硬跳帧
    const k = dragging.value ? 20 : 12;
    rig.tailAng = damp(rig.tailAng, targetTail, k, dt);
    rig.lfAng = damp(rig.lfAng, targetLfAng, k, dt);
    rig.rfAng = damp(rig.rfAng, targetRfAng, k, dt);
    rig.lbAng = damp(rig.lbAng, targetLbAng, k, dt);
    rig.rbAng = damp(rig.rbAng, targetRbAng, k, dt);
    rig.lfLift = damp(rig.lfLift, targetLfLift, k, dt);
    rig.rfLift = damp(rig.rfLift, targetRfLift, k, dt);
    rig.lbLift = damp(rig.lbLift, targetLbLift, k, dt);
    rig.rbLift = damp(rig.rbLift, targetRbLift, k, dt);
    rig.bodyDy = damp(rig.bodyDy, targetBodyDy, k, dt);
    rig.bodyScaleX = damp(rig.bodyScaleX, targetBodyScaleX, k, dt);
    rig.bodyScaleY = damp(rig.bodyScaleY, targetBodyScaleY, k, dt);
    rig.tiltDeg = damp(rig.tiltDeg, targetTilt, k, dt);
    rig.offsetY = damp(rig.offsetY, targetOffsetY, 18, dt);
  }

  rafId = requestAnimationFrame(stepRig);
}

onMounted(() => {
  loadState();
  window.addEventListener('resize', clampToViewport);
  rafId = requestAnimationFrame(stepRig);
});

onBeforeUnmount(() => {
  window.removeEventListener('resize', clampToViewport);
  if (rafId !== null) cancelAnimationFrame(rafId);
  if (bubbleTimer) clearTimeout(bubbleTimer);
  if (tapMenuTimer) clearTimeout(tapMenuTimer);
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
      @click="restorePet"
    >
      <span class="w-2.5 h-2.5 rounded-full bg-accent"></span>
      <span>小猫</span>
    </button>

    <!-- 散步爪印 -->
    <span
      v-for="paw in pawPrints"
      :key="paw.id"
      class="pointer-events-none fixed text-[10px] cat-paw-fade z-30"
      :style="{ left: `${paw.x}px`, top: `${paw.y}px`, transform: `rotate(${paw.rot}deg)` }"
    >
      🐾
    </span>

    <!-- 点击涟漪 -->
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
      <!-- 智能翻转气泡与动作菜单 -->
      <div
        v-if="bubbleText || thoughtText || menuOpen"
        class="absolute w-60 rounded-2xl bg-surface/95 backdrop-blur border border-line shadow-lg p-3 space-y-2 text-xs cat-bubble-in z-50"
        :class="bubblePositionClass"
        @pointerdown.stop
      >
        <div class="flex items-start justify-between gap-2">
          <div class="space-y-1 min-w-0">
            <p class="text-ink leading-relaxed">{{ bubbleText || defaultStatusLine }}</p>
            <p v-if="thoughtText" class="text-[11px] italic text-ink-muted leading-snug">
              （{{ thoughtText }}）
            </p>
            <p v-if="breathing && breathProgressLabel" class="text-[11px] font-semibold text-accent">
              {{ breathProgressLabel }}
            </p>
          </div>
          <button
            type="button"
            class="text-ink-muted hover:text-ink text-[11px] shrink-0 px-1"
            aria-label="关闭气泡"
            @click="closeBubble"
          >
            ✕
          </button>
        </div>

        <div v-if="menuOpen" class="pt-2 border-t border-line/70 space-y-2">
          <div class="grid grid-cols-2 gap-1 bg-canvas p-0.5 rounded-xl border border-line/70">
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
              @click="doStretch"
            >
              伸个懒腰 🐾
            </button>
            <button
              type="button"
              class="px-2 py-1.5 rounded-xl bg-subtle border border-line text-ink font-medium"
              @click="doHop"
            >
              开心蹦蹦 ✨
            </button>
            <button
              type="button"
              class="px-2 py-1.5 rounded-xl border font-medium"
              :class="napping ? 'bg-accent text-white border-accent' : 'bg-subtle border-line text-ink'"
              @click="toggleNap"
            >
              {{ napping ? '叫醒小猫 ☀️' : '打盹呼噜 💤' }}
            </button>
          </div>

          <button
            type="button"
            class="w-full py-1.5 rounded-xl border text-[11px] font-medium"
            :class="breathing ? 'bg-success text-white border-success' : 'bg-canvas border-line text-ink'"
            @click="toggleBreathing"
          >
            {{ breathing ? '结束 4-6 深呼吸' : '4-6 深呼吸陪伴 🌿' }}
          </button>

          <div class="flex items-center justify-between text-[10px] text-ink-muted pt-0.5">
            <button type="button" class="underline hover:text-accent" @click="emit('openButler'); menuOpen = false">
              去管家聊聊
            </button>
            <button type="button" class="underline hover:text-ink" @click="minimizePet">
              贴边收起
            </button>
          </div>
        </div>
      </div>

      <!-- 4-6 呼吸同步光环 -->
      <div
        v-if="breathing"
        class="pointer-events-none absolute -inset-3 rounded-full border-2 border-accent/60 bg-accent/10 transition-transform duration-150"
        :style="{ transform: `scale(${breathHaloScale.toFixed(3)})` }"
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

      <!-- 常驻 6 图层 60fps 分件骨骼小橘猫 -->
      <div
        class="relative cursor-grab active:cursor-grabbing origin-bottom"
        :style="{ transform: bodyTransform }"
      >
        <span
          v-if="effectiveMood === 'spark'"
          class="pointer-events-none absolute -top-2.5 left-1/2 text-xs"
          :style="{ transform: `translateX(-50%) scaleX(${facingRight ? 1 : -1})` }"
        >
          ✨
        </span>
        <span
          v-else-if="effectiveMood === 'sleepy'"
          class="pointer-events-none absolute -top-2 right-0 text-[11px] font-bold text-accent"
          :style="{ transform: `scaleX(${facingRight ? 1 : -1})` }"
        >
          Zzz
        </span>
        <span
          v-else-if="effectiveMood === 'stressed'"
          class="pointer-events-none absolute -top-1 right-1 text-sm"
          :style="{ transform: `scaleX(${facingRight ? 1 : -1})` }"
        >
          💧
        </span>

        <div class="relative h-[82px] w-[100px] select-none pointer-events-none drop-shadow-[0_6px_14px_rgba(45,38,32,0.18)]">
          <img
            :src="`${baseUrl}pet-parts/tail.png`"
            alt=""
            draggable="false"
            class="absolute inset-0 w-full h-full object-contain"
            :style="rigStyles.tail"
          />
          <img
            :src="`${baseUrl}pet-parts/leg-rb.png`"
            alt=""
            draggable="false"
            class="absolute inset-0 w-full h-full object-contain"
            :style="rigStyles.legRb"
          />
          <img
            :src="`${baseUrl}pet-parts/leg-rf.png`"
            alt=""
            draggable="false"
            class="absolute inset-0 w-full h-full object-contain"
            :style="rigStyles.legRf"
          />
          <img
            :src="`${baseUrl}pet-parts/body.png`"
            alt="拾光小橘猫桌宠"
            draggable="false"
            class="absolute inset-0 w-full h-full object-contain"
            :style="rigStyles.body"
          />
          <img
            :src="`${baseUrl}pet-parts/leg-lb.png`"
            alt=""
            draggable="false"
            class="absolute inset-0 w-full h-full object-contain"
            :style="rigStyles.legLb"
          />
          <img
            :src="`${baseUrl}pet-parts/leg-lf.png`"
            alt=""
            draggable="false"
            class="absolute inset-0 w-full h-full object-contain"
            :style="rigStyles.legLf"
          />
        </div>
      </div>

      <!-- 脚底阴影（跟随起跳高度柔化） -->
      <div
        class="mx-auto -mt-1.5 h-2 rounded-full bg-ink/20 blur-[2px]"
        :style="{
          width: `${Math.round(54 * Math.max(0.55, 1 + rig.offsetY / 70))}px`,
          opacity: Math.max(0.18, 0.55 + rig.offsetY / 90),
        }"
      ></div>
    </div>
  </div>
</template>

<style scoped>
.cat-bubble-in {
  animation: cat-bubble 0.18s ease-out;
}
@keyframes cat-bubble {
  from {
    opacity: 0;
    transform: translateY(5px) scale(0.96);
  }
  to {
    opacity: 1;
    transform: translateY(0) scale(1);
  }
}
.cat-paw-fade {
  animation: cat-paw 1.15s ease-out forwards;
}
@keyframes cat-paw {
  from {
    opacity: 0.65;
  }
  to {
    opacity: 0;
    transform: translateY(-4px);
  }
}
.cat-ripple {
  animation: cat-rip 0.35s ease-out forwards;
}
@keyframes cat-rip {
  from {
    transform: scale(0.4);
    opacity: 0.85;
  }
  to {
    transform: scale(1.65);
    opacity: 0;
  }
}
.cat-heart-rise {
  animation: cat-rise 1s ease-out forwards;
}
@keyframes cat-rise {
  from {
    transform: translate(-50%, 0) scale(0.8);
    opacity: 1;
  }
  to {
    transform: translate(-50%, -40px) scale(1.15);
    opacity: 0;
  }
}
.cat-snack-drop {
  animation: cat-drop 0.85s ease-in forwards;
}
@keyframes cat-drop {
  from {
    transform: translate(-50%, -30px) scale(1.05) rotate(-14deg);
    opacity: 1;
  }
  to {
    transform: translate(-50%, 20px) scale(0.6) rotate(12deg);
    opacity: 0;
  }
}
</style>
