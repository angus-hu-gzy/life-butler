import dayjs from 'dayjs';
import type { MicroActionLog, ReasoningTrace } from '@/domain/types';

export type MicroActionContextTag = 'eye' | 'neck' | 'anxiety' | 'sleep' | 'fatigue';

export interface MicroActionItem {
  id: string;
  category: 'tcm_wellness' | 'general';
  title: string;
  minutes: number;
  tags: MicroActionContextTag[];
  steps: string[];
  reasonTemplate: string;
}

export const MICRO_ACTIONS: MicroActionItem[] = [
  {
    id: 'tcm_eye_press',
    category: 'tcm_wellness',
    title: '攒竹与太阳穴轻柔按压',
    minutes: 3,
    tags: ['eye', 'fatigue'],
    steps: [
      '放下屏幕，双手搓热掌心轻轻覆盖双眼 15 秒。',
      '用指腹轻柔按揉眉头内侧「攒竹穴」各 20 秒，力度以微微酸胀为宜。',
      '顺眉骨轻滑至两侧「太阳穴」打圈 20 秒，最后眺望窗外远处 30 秒。',
    ],
    reasonTemplate: '适合长时间看屏幕、眼眶发酸时给眼周快速松绑。',
  },
  {
    id: 'tcm_neck_stretch',
    category: 'tcm_wellness',
    title: '肩井风池揉按 · 两手托天',
    minutes: 4,
    tags: ['neck', 'fatigue'],
    steps: [
      '起身站直，交叉手轻揉对侧肩峰与颈根之间的「肩井穴」各 30 秒。',
      '双手拇指轻抵后脑发际凹陷处的「风池穴」轻缓画圈 30 秒。',
      '吸气时双手十指交叉掌心向上托天伸展，呼气时缓慢放下，重复 5 次。',
    ],
    reasonTemplate: '适合久坐学习后颈肩发紧时恢复血液循环。',
  },
  {
    id: 'tcm_neiguan_breath',
    category: 'tcm_wellness',
    title: '内关穴按揉 · 4-6 慢呼吸',
    minutes: 4,
    tags: ['anxiety', 'fatigue'],
    steps: [
      '手腕横纹向上三指处找到两筋之间的「内关穴」，轻柔按揉左右手各 1 分钟。',
      '同时配合 4 秒鼻吸气、6 秒缓慢口呼气，让肩颈自然下沉。',
      '重复 6 轮呼吸，把注意力回到胸腹起伏上。',
    ],
    reasonTemplate: '延长呼气配合轻按内关，适合心浮气躁或压力骤升时稳住节奏。',
  },
  {
    id: 'tcm_evening_relax',
    category: 'tcm_wellness',
    title: '晚间减屏温水放松',
    minutes: 5,
    tags: ['sleep', 'fatigue'],
    steps: [
      '把手机调低亮度并放到伸手够不到的位置 5 分钟。',
      '接一杯温水小口慢饮，有条件时用温热毛巾敷一下后颈或温水泡手脚。',
      '默想今天已经做完的一件小事，让大脑收到“可以收工了”的信号。',
    ],
    reasonTemplate: '晚间精力见底时，先温和降刺激比硬撑复习更有恢复效率。',
  },
  {
    id: 'gen_water_look',
    category: 'general',
    title: '离座倒水 · 眺望远方',
    minutes: 3,
    tags: ['eye', 'fatigue', 'neck'],
    steps: [
      '立刻离开座椅去接半杯温水，慢慢喝完。',
      '站在窗边找一个 6 米以外的目标盯看 20 秒以上，放松睫状肌。',
    ],
    reasonTemplate: '零门槛中断久坐状态，适合在两段任务之间做个小喘息。',
  },
  {
    id: 'gen_stretch_5m',
    category: 'general',
    title: '5 分钟轻量全身伸展',
    minutes: 5,
    tags: ['neck', 'fatigue', 'anxiety'],
    steps: [
      '缓慢转动双肩前后各 10 圈，松开斜方肌。',
      '站立做 3 次温和的左右侧腰伸展与小腿踮脚放松。',
      '深呼吸一次，再决定下一件最小的事。',
    ],
    reasonTemplate: '通过轻微身体活动把大脑从反复纠结里拉出来。',
  },
  {
    id: 'gen_eyes_closed',
    category: 'general',
    title: '放下手机闭目小憩',
    minutes: 4,
    tags: ['sleep', 'eye', 'anxiety', 'fatigue'],
    steps: [
      '设一个 4 分钟轻提示音，靠在椅背上闭上眼睛。',
      '不用强迫自己睡着，只是让视觉和思考暂时待机一会儿。',
    ],
    reasonTemplate: '脑子已经转不动时，短暂闭目比继续刷信息更省电。',
  },
];

export function getMicroActionById(id: string): MicroActionItem | undefined {
  return MICRO_ACTIONS.find((a) => a.id === id);
}

/**
 * 离线可用规则引擎：综合时间段、情境标签与近 30 天采纳/拒绝记录挑选微行动并输出 3 步透明推理
 */
export function selectMicroActionOffline(
  contextTag: MicroActionContextTag,
  recentLogs: MicroActionLog[],
  now: Date = new Date(),
  availableMinutes = 5,
): { action: MicroActionItem; reasoningTrace: ReasoningTrace } {
  const cutoff = dayjs(now).subtract(30, 'day').format('YYYY-MM-DD');
  const scoreMap = new Map<string, number>();

  for (const log of recentLogs) {
    if (log.date < cutoff) continue;
    const prev = scoreMap.get(log.actionId) ?? 0;
    scoreMap.set(log.actionId, prev + (log.decision === 'accepted' ? 2 : -1.5));
  }

  const hour = now.getHours();
  const isLate = hour >= 21 || hour < 6;

  const candidates = MICRO_ACTIONS.filter((a) => a.minutes <= Math.max(3, availableMinutes));
  const pool = candidates.length > 0 ? candidates : MICRO_ACTIONS;

  let best = pool[0];
  let bestScore = -Infinity;

  for (const item of pool) {
    let score = 0;
    if (item.tags.includes(contextTag)) score += 3;
    if (isLate && item.id === 'tcm_evening_relax') score += 2.2;
    if (item.category === 'tcm_wellness') score += 0.6;
    score += scoreMap.get(item.id) ?? 0;
    if (score > bestScore) {
      bestScore = score;
      best = item;
    }
  }

  const tagLabelMap: Record<MicroActionContextTag, string> = {
    eye: '眼部疲劳',
    neck: '久坐颈肩紧绷',
    anxiety: '焦虑/压力偏高',
    sleep: '晚间疲惫准备休息',
    fatigue: '精力偏低',
  };

  const signals: string[] = [
    `当前状态信号：${tagLabelMap[contextTag]}`,
    `当前时间：${dayjs(now).format('HH:mm')}${isLate ? '（偏晚时段）' : ''}`,
  ];
  const logScore = scoreMap.get(best.id);
  if (logScore && logScore > 0) {
    signals.push('历史偏好：你近 30 天曾采纳过同类放松微行动');
  } else if (recentLogs.length > 0) {
    signals.push(`已参考近 30 天 ${recentLogs.length} 条微行动反馈`);
  }

  const categoryTag = best.category === 'tcm_wellness' ? '中式轻养生' : '通用放松';
  const reasoningTrace: ReasoningTrace = {
    signals,
    attribution: `结合你的可用时长（约 ${best.minutes} 分钟）与当下状态，优先推荐「${categoryTag}」类的低门槛动作：${best.reasonTemplate}`,
    suggestedActionId: best.id,
    microActionTitle: best.title,
  };

  return { action: best, reasoningTrace };
}
