import type { AppSettings, ModelEndpointConfig } from '@/domain/types';

export type ProviderPresetKey = ModelEndpointConfig['providerPreset'];

export interface ProviderPresetMeta {
  key: ProviderPresetKey;
  label: string;
  baseUrl: string;
  defaultModel: string;
  supportsVision: boolean;
}

export const PROVIDER_PRESETS: ProviderPresetMeta[] = [
  {
    key: 'deepseek',
    label: 'DeepSeek',
    baseUrl: 'https://api.deepseek.com/v1',
    defaultModel: 'deepseek-chat',
    supportsVision: false,
  },
  {
    key: 'qwen',
    label: '通义千问 (DashScope)',
    baseUrl: 'https://dashscope.aliyuncs.com/compatible-mode/v1',
    defaultModel: 'qwen-plus',
    supportsVision: false,
  },
  {
    key: 'zhipu',
    label: '智谱 GLM',
    baseUrl: 'https://open.bigmodel.cn/api/paas/v4',
    defaultModel: 'glm-4-flash',
    supportsVision: false,
  },
  {
    key: 'gemini',
    label: 'Gemini（OpenAI 兼容）',
    baseUrl: 'https://generativelanguage.googleapis.com/v1beta/openai',
    defaultModel: 'gemini-2.0-flash',
    supportsVision: true,
  },
  {
    key: 'openai',
    label: 'OpenAI',
    baseUrl: 'https://api.openai.com/v1',
    defaultModel: 'gpt-4o-mini',
    supportsVision: true,
  },
  {
    key: 'custom',
    label: '自定义 / Ollama',
    baseUrl: 'http://127.0.0.1:11434/v1',
    defaultModel: 'qwen2.5:7b',
    supportsVision: false,
  },
];

export type LlmErrorCode =
  | 'OFFLINE'
  | 'NO_API_KEY'
  | 'NO_VISION_MODEL'
  | 'UNAUTHORIZED'
  | 'RATE_LIMITED'
  | 'TIMEOUT'
  | 'NETWORK_ERROR'
  | 'BAD_RESPONSE';

export class LlmClientError extends Error {
  readonly code: LlmErrorCode;
  readonly status?: number;

  constructor(code: LlmErrorCode, message: string, status?: number) {
    super(message);
    this.name = 'LlmClientError';
    this.code = code;
    this.status = status;
  }
}

export interface OpenAiToolCall {
  id: string;
  type: 'function';
  function: {
    name: string;
    arguments: string;
  };
}

export type OpenAiContentPart =
  | { type: 'text'; text: string }
  | { type: 'image_url'; image_url: { url: string } };

export interface OpenAiMessage {
  role: 'system' | 'user' | 'assistant' | 'tool';
  content: string | OpenAiContentPart[] | null;
  tool_calls?: OpenAiToolCall[];
  tool_call_id?: string;
}

export interface ChatCompletionOptions {
  endpoint: Pick<ModelEndpointConfig, 'baseUrl' | 'apiKey' | 'model'>;
  messages: OpenAiMessage[];
  tools?: Array<Record<string, unknown>>;
  temperature?: number;
  stream?: boolean;
  timeoutMs?: number;
  signal?: AbortSignal;
  onDelta?: (deltaText: string) => void;
}

export interface ChatCompletionResult {
  content: string;
  toolCalls: OpenAiToolCall[];
}

export function resolveVisionEndpoint(
  settings: AppSettings,
): Pick<ModelEndpointConfig, 'baseUrl' | 'apiKey' | 'model'> | null {
  const dedicated = settings.visionModel;
  if (
    dedicated.enabled &&
    dedicated.config.baseUrl.trim() &&
    dedicated.config.model.trim() &&
    dedicated.config.apiKey.trim()
  ) {
    return dedicated.config;
  }

  const main = settings.mainModel;
  if (main.supportsVision && main.baseUrl.trim() && main.model.trim() && main.apiKey.trim()) {
    return main;
  }
  return null;
}

export function mapHttpStatusToError(status: number, bodyText: string): LlmClientError {
  if (status === 401 || status === 403) {
    return new LlmClientError('UNAUTHORIZED', 'API Key 无效或无访问权限（请到设置检查）。', status);
  }
  if (status === 429) {
    return new LlmClientError('RATE_LIMITED', '请求过于频繁或额度不足，请稍后重试。', status);
  }
  const snippet = bodyText.slice(0, 160);
  return new LlmClientError(
    'BAD_RESPONSE',
    `模型服务返回异常（HTTP ${status}）${snippet ? `：${snippet}` : ''}`,
    status,
  );
}

function normalizeCompletionsUrl(baseUrl: string): string {
  const cleaned = baseUrl.trim().replace(/\/+$/, '');
  return `${cleaned}/chat/completions`;
}

export async function callChatCompletion(
  options: ChatCompletionOptions,
): Promise<ChatCompletionResult> {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    throw new LlmClientError('OFFLINE', '当前处于离线状态，工具模块可继续正常使用。');
  }

  const { endpoint, messages, tools, temperature = 0.6, timeoutMs = 30000 } = options;
  if (!endpoint.baseUrl.trim() || !endpoint.model.trim()) {
    throw new LlmClientError('NO_API_KEY', '请先在设置中填写模型 Base URL 与模型名称。');
  }

  // 允许本地 Ollama（http://127.0.0.1 / localhost）无 Key
  const isLocal = /^https?:\/\/(127\.0\.0\.1|localhost)/i.test(endpoint.baseUrl);
  if (!endpoint.apiKey.trim() && !isLocal) {
    throw new LlmClientError('NO_API_KEY', '尚未配置 API Key，请前往设置页填写。');
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
  const externalAbort = () => controller.abort();
  options.signal?.addEventListener('abort', externalAbort);

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (endpoint.apiKey.trim()) {
    headers.Authorization = `Bearer ${endpoint.apiKey.trim()}`;
  }

  const useStream = Boolean(options.stream);
  const body: Record<string, unknown> = {
    model: endpoint.model.trim(),
    messages,
    temperature,
    stream: useStream,
  };
  if (tools && tools.length > 0) {
    body.tools = tools;
    body.tool_choice = 'auto';
  }

  try {
    const response = await fetch(normalizeCompletionsUrl(endpoint.baseUrl), {
      method: 'POST',
      headers,
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (!response.ok) {
      const errText = await response.text().catch(() => '');
      throw mapHttpStatusToError(response.status, errText);
    }

    if (!useStream || !response.body) {
      const json = (await response.json()) as {
        choices?: Array<{
          message?: { content?: string | null; tool_calls?: OpenAiToolCall[] };
        }>;
      };
      const msg = json.choices?.[0]?.message;
      const content = typeof msg?.content === 'string' ? msg.content : '';
      if (content && options.onDelta) options.onDelta(content);
      return {
        content,
        toolCalls: msg?.tool_calls ?? [],
      };
    }

    // SSE 流式解析 + tool_calls 分片拼接
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = '';
    let content = '';
    const tcMap = new Map<number, OpenAiToolCall>();

    const processSseLine = (rawLine: string): void => {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) return;
      const data = line.slice(5).trim();
      if (data === '[DONE]') return;
      try {
        const chunk = JSON.parse(data) as {
          choices?: Array<{
            delta?: {
              content?: string;
              tool_calls?: Array<{
                index?: number;
                id?: string;
                type?: 'function';
                function?: { name?: string; arguments?: string };
              }>;
            };
          }>;
        };
        const delta = chunk.choices?.[0]?.delta;
        if (!delta) return;
        if (typeof delta.content === 'string' && delta.content) {
          content += delta.content;
          options.onDelta?.(delta.content);
        }
        if (Array.isArray(delta.tool_calls)) {
          for (const tc of delta.tool_calls) {
            const idx = tc.index ?? (tc.id ? tcMap.size : 0);
            const current = tcMap.get(idx) ?? {
              id: tc.id ?? `call_${idx}_${Date.now()}`,
              type: 'function' as const,
              function: { name: '', arguments: '' },
            };
            if (tc.id) current.id = tc.id;
            if (tc.function?.name && current.function.name !== tc.function.name) {
              current.function.name += tc.function.name;
            }
            if (tc.function?.arguments) current.function.arguments += tc.function.arguments;
            tcMap.set(idx, current);
          }
        }
      } catch {
        // 忽略单个畸形 SSE chunk，避免中断整段流
      }
    };

    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const lines = buffer.split('\n');
      buffer = lines.pop() ?? '';

      for (const rawLine of lines) {
        processSseLine(rawLine);
      }
    }

    if (buffer.trim()) {
      processSseLine(buffer);
    }

    const toolCalls = Array.from(tcMap.entries())
      .sort(([a], [b]) => a - b)
      .map(([, tc]) => tc);

    // 部分兼容中转在流式 tool_calls 时会返回空 name/args，自动回退一次非流式请求
    const hasInvalidStreamTool = toolCalls.some((tc) => !tc.function.name);
    if (hasInvalidStreamTool && tools && tools.length > 0) {
      return await callChatCompletion({ ...options, stream: false });
    }

    return { content, toolCalls };
  } catch (err) {
    if (err instanceof LlmClientError) throw err;
    if (err instanceof Error && err.name === 'AbortError') {
      throw new LlmClientError('TIMEOUT', '请求超时或已取消，请稍后重试。');
    }
    throw new LlmClientError(
      'NETWORK_ERROR',
      err instanceof Error ? `网络请求失败：${err.message}` : '网络不可达，请检查 Base URL 或 CORS。',
    );
  } finally {
    clearTimeout(timeoutId);
    options.signal?.removeEventListener('abort', externalAbort);
  }
}

export async function testModelConnection(
  endpoint: Pick<ModelEndpointConfig, 'baseUrl' | 'apiKey' | 'model'>,
): Promise<{ ok: boolean; latencyMs: number; error?: string }> {
  const start = Date.now();
  try {
    await callChatCompletion({
      endpoint,
      messages: [{ role: 'user', content: '请只回复：OK' }],
      stream: false,
      timeoutMs: 15000,
      temperature: 0,
    });
    return { ok: true, latencyMs: Date.now() - start };
  } catch (err) {
    return {
      ok: false,
      latencyMs: Date.now() - start,
      error: err instanceof Error ? err.message : '连接测试失败',
    };
  }
}
