import { callChatCompletion, resolveVisionEndpoint } from '@/agent/llmClient';
import { attachmentStorage } from '@/repositories/attachmentStorage';
import { settingsRepo } from '@/repositories/localRepos';

export interface VisionExtractResult {
  ocrText: string;
  summary: string;
  suggestedReminders: Array<{ title: string; triggerAt?: string }>;
  suggestedTasks: string[];
  suggestedChecklist: string[];
}

export async function extractImageWithVision(storageKey: string): Promise<VisionExtractResult> {
  const settings = await settingsRepo.get();
  const endpoint = resolveVisionEndpoint(settings);
  if (!endpoint) {
    throw new Error('NO_VISION_MODEL');
  }

  const dataUrl = await attachmentStorage.readAsDataUrl(storageKey);
  if (!dataUrl) {
    throw new Error('无法读取本地图片文件，请重新添加。');
  }

  const prompt = [
    '请准确识别这张图片中的所有文字，并仅返回合法 JSON（不要 markdown 代码块），结构如下：',
    '{',
    '  "ocrText": "完整提取的原文",',
    '  "summary": "一句简明摘要",',
    '  "suggestedReminders": [{ "title": "事项标题", "triggerAt": "如有明确时间请写 ISO 时间，否则省略" }],',
    '  "suggestedTasks": ["可转为学习任务的短标题"],',
    '  "suggestedChecklist": ["可追加为清单的条目"]',
    '}',
  ].join('\n');

  const res = await callChatCompletion({
    endpoint,
    messages: [
      {
        role: 'user',
        content: [
          { type: 'text', text: prompt },
          { type: 'image_url', image_url: { url: dataUrl } },
        ],
      },
    ],
    stream: false,
    temperature: 0.1,
    timeoutMs: 45000,
  });

  const raw = res.content.trim();
  const jsonStart = raw.indexOf('{');
  const jsonEnd = raw.lastIndexOf('}');
  if (jsonStart !== -1 && jsonEnd > jsonStart) {
    try {
      const parsed = JSON.parse(raw.slice(jsonStart, jsonEnd + 1)) as Partial<VisionExtractResult>;
      return {
        ocrText: typeof parsed.ocrText === 'string' ? parsed.ocrText : raw,
        summary: typeof parsed.summary === 'string' ? parsed.summary : '',
        suggestedReminders: Array.isArray(parsed.suggestedReminders)
          ? parsed.suggestedReminders.filter((x) => x && typeof x.title === 'string')
          : [],
        suggestedTasks: Array.isArray(parsed.suggestedTasks)
          ? parsed.suggestedTasks.filter((x): x is string => typeof x === 'string')
          : [],
        suggestedChecklist: Array.isArray(parsed.suggestedChecklist)
          ? parsed.suggestedChecklist.filter((x): x is string => typeof x === 'string')
          : [],
      };
    } catch {
      // fall through to plain OCR text
    }
  }

  return {
    ocrText: raw,
    summary: raw.slice(0, 40),
    suggestedReminders: [],
    suggestedTasks: [],
    suggestedChecklist: [],
  };
}
