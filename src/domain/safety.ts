export const NON_MEDICAL_DISCLAIMER =
  '仅作日常健康生活方式与自我调节参考，不构成医疗诊断或治疗建议。';

const CRISIS_PATTERNS: RegExp[] = [
  /不想活/,
  /活着没意思/,
  /想死/,
  /去死/,
  /自杀/,
  /轻生/,
  /自残/,
  /割腕/,
  /跳楼/,
  /结束生命/,
  /伤害自己/,
  /想伤害别人/,
  /kill\s*myself/i,
  /end\s*my\s*life/i,
  /suicide/i,
  /self[-\s]*harm/i,
];

/**
 * 本地保守高信号心理危机预检：命中后立即短路全部工具调用与任务催办
 */
export function detectCrisisIntent(text: string): boolean {
  if (!text || !text.trim()) return false;
  return CRISIS_PATTERNS.some((pattern) => pattern.test(text));
}

export function buildCrisisResponse(butlerName = '拾光'): string {
  return [
    `听到你现在这么难受，我很在意你的安全，先别急着看任务或计划了，也谢谢你愿意说出来。`,
    '',
    `我是 AI 助手「${butlerName}」，不是医生，也没法替代真实世界里能陪在你身边、给你专业帮助的人。如果你此刻有伤害自己或他人的念头，请先停下来，马上联系一位你信任的亲友、辅导员或老师，也可以直接拨打专业援助热线：`,
    '',
    '- **全国统一心理援助热线：12356**（24 小时免费、专业倾听）',
    '- **医疗急救：120**',
    '- **紧急报警：110**',
    '',
    '如果你只是此刻情绪很低落、压力太大，想慢慢聊聊发生了什么，我就在这里安静陪着你。',
  ].join('\n');
}
