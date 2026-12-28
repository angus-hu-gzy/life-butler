import { describe, expect, it } from 'vitest';
import { createDefaultSettings } from '@/domain/types';
import { mapHttpStatusToError, resolveVisionEndpoint } from '@/agent/llmClient';

describe('llmClient dual-model routing & error mapping', () => {
  it('returns null when neither main nor vision model supports vision', () => {
    const s = createDefaultSettings();
    s.mainModel.apiKey = 'sk-main';
    s.mainModel.supportsVision = false;
    s.visionModel.enabled = false;
    expect(resolveVisionEndpoint(s)).toBeNull();
  });

  it('prefers dedicated vision model when enabled and complete', () => {
    const s = createDefaultSettings();
    s.mainModel.apiKey = 'sk-main';
    s.mainModel.supportsVision = true;
    s.visionModel.enabled = true;
    s.visionModel.config.apiKey = 'sk-vision';
    s.visionModel.config.model = 'qwen-vl-plus';

    const resolved = resolveVisionEndpoint(s);
    expect(resolved?.model).toBe('qwen-vl-plus');
    expect(resolved?.apiKey).toBe('sk-vision');
  });

  it('falls back to main model when it supports vision', () => {
    const s = createDefaultSettings();
    s.mainModel.apiKey = 'sk-main';
    s.mainModel.supportsVision = true;
    s.mainModel.model = 'gemini-2.0-flash';
    s.visionModel.enabled = false;

    const resolved = resolveVisionEndpoint(s);
    expect(resolved?.model).toBe('gemini-2.0-flash');
  });

  it('maps HTTP status codes clearly', () => {
    expect(mapHttpStatusToError(401, '').code).toBe('UNAUTHORIZED');
    expect(mapHttpStatusToError(429, '').code).toBe('RATE_LIMITED');
    expect(mapHttpStatusToError(500, 'oops').code).toBe('BAD_RESPONSE');
  });
});
