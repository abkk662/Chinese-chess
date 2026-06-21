import OpenAI from 'openai';
import type { LlmConfig } from '@chess/shared';

// ============================================================================
// 类型定义
// ============================================================================

export type LlmCallResult =
  | {
      success: true;
      content: string;
      model: string;
      usage?: {
        promptTokens: number;
        completionTokens: number;
      };
    }
  | {
      success: false;
      error: {
        code: 'LLM_CONFIG_ERROR' | 'LLM_API_ERROR' | 'TIMEOUT';
        message: string;
      };
    };

/**
 * 流式回调函数类型。
 * 每当收到一个新的 token 时调用，传入增量文本和累积文本。
 */
export type StreamCallback = (delta: string, accumulated: string) => void;

// ============================================================================
// 工具函数
// ============================================================================

/**
 * 对 URL 做脱敏处理：仅保留 scheme + host，去除路径中的敏感信息。
 */
function sanitizeUrl(url: string): string {
  try {
    const u = new URL(url);
    return `${u.protocol}//${u.host}`;
  } catch {
    return url; // 如果解析失败，返回原始（已经在别处做了校验）
  }
}

/**
 * 根据 OpenAI SDK 抛出的错误，映射为统一错误码。
 */
function mapError(err: unknown): { code: 'LLM_CONFIG_ERROR' | 'LLM_API_ERROR'; message: string } {
  // OpenAI SDK 6.x 用类名或 status 来区分错误
  if (err && typeof err === 'object') {
    const e = err as Record<string, unknown>;

    // 401 (AuthenticationError) 或 403 (PermissionDeniedError)
    // OpenAI SDK v6 中 AuthenticationError 和 PermissionDeniedError 继承自 APIError
    const status = typeof e.status === 'number' ? e.status : 0;
    if (status === 401 || status === 403) {
      return {
        code: 'LLM_CONFIG_ERROR',
        message: 'API Key 无效或没有权限，请检查配置',
      };
    }

    // 有 message 的 API 错误
    if (typeof e.message === 'string' && status > 0) {
      return {
        code: 'LLM_API_ERROR',
        message: `API 调用失败 (${status}): ${e.message}`,
      };
    }

    // 网络错误（TypeError 等无 status 的错误）
    if (typeof e.message === 'string') {
      return {
        code: 'LLM_API_ERROR',
        message: `网络请求失败: ${e.message}`,
      };
    }
  }

  // 兜底
  return {
    code: 'LLM_API_ERROR',
    message: '未知错误，LLM 调用失败',
  };
}

/**
 * 创建带超时的 AbortController。
 * 返回 { controller, signal, clear }，调用方应在完成后调用 clear()。
 */
function createTimeoutSignal(timeoutMs: number): {
  controller: AbortController;
  signal: AbortSignal;
  clear: () => void;
} {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return {
    controller,
    signal: controller.signal,
    clear: () => clearTimeout(timer),
  };
}

// ============================================================================
// 创建 OpenAI 客户端
// ============================================================================

/**
 * 根据 LlmConfig 创建 OpenAI 客户端。
 * 传入自定义 fetch 以支持 AbortSignal。
 */
function createClient(config: LlmConfig): OpenAI {
  return new OpenAI({
    baseURL: config.apiBaseUrl,
    apiKey: config.apiKey,
    dangerouslyAllowBrowser: false, // 服务端使用
  });
}

// ============================================================================
// 核心函数
// ============================================================================

/**
 * 调用 LLM API（非流式）。
 *
 * @param config    LLM 配置（apiBaseUrl, apiKey, model, temperature）
 * @param messages  对话消息数组
 * @param timeoutMs 超时毫秒数，默认 30000
 * @returns 调用结果
 */
export async function callLlm(
  config: LlmConfig,
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  timeoutMs = 30000,
): Promise<LlmCallResult> {
  const { controller, signal, clear } = createTimeoutSignal(timeoutMs);

  try {
    const client = createClient(config);

    const response = await client.chat.completions.create(
      {
        model: config.model,
        messages,
        temperature: config.temperature ?? 0.6,
        stream: false,
      },
      {
        signal,
      },
    );

    clear();

    const choice = response.choices[0];
    if (!choice?.message?.content) {
      return {
        success: false,
        error: {
          code: 'LLM_API_ERROR',
          message: 'LLM 返回了空内容',
        },
      };
    }

    const usage = response.usage
      ? {
          promptTokens: response.usage.prompt_tokens,
          completionTokens: response.usage.completion_tokens,
        }
      : undefined;

    return {
      success: true,
      content: choice.message.content,
      model: response.model,
      usage,
    };
  } catch (err: unknown) {
    clear();

    // 超时检测
    if (err instanceof Error && err.name === 'AbortError') {
      return {
        success: false,
        error: {
          code: 'TIMEOUT',
          message: `LLM 调用超时（${timeoutMs}ms），请检查网络或 API 服务是否可用`,
        },
      };
    }

    // 其他错误 → 映射
    const mapped = mapError(err);

    // 安全日志：不输出 apiKey 的任何部分
    console.error(
      `[LLM] 调用失败 | model=${config.model} | baseUrl=${sanitizeUrl(config.apiBaseUrl)} | code=${mapped.code}`,
    );

    return {
      success: false,
      error: mapped,
    };
  }
}

/**
 * 调用 LLM API（流式）。
 *
 * @param config    LLM 配置
 * @param messages  对话消息数组
 * @param onChunk   流式回调，每收到一个 token 调用一次
 * @param timeoutMs 超时毫秒数，默认 60000
 * @returns 调用结果
 */
export async function callLlmStream(
  config: LlmConfig,
  messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }>,
  onChunk: StreamCallback,
  timeoutMs = 60000,
): Promise<LlmCallResult> {
  const { controller, signal, clear } = createTimeoutSignal(timeoutMs);

  try {
    const client = createClient(config);

    const stream = await client.chat.completions.create(
      {
        model: config.model,
        messages,
        temperature: config.temperature ?? 0.6,
        stream: true,
      },
      {
        signal,
      },
    );

    let accumulated = '';
    let modelName = config.model;

    for await (const chunk of stream) {
      const delta = chunk.choices[0]?.delta?.content;
      if (delta) {
        accumulated += delta;
        onChunk(delta, accumulated);
      }
      // 记录模型名称（取第一个非空的 model 字段）
      if (chunk.model && !modelName) {
        modelName = chunk.model;
      }
    }

    clear();

    if (!accumulated) {
      return {
        success: false,
        error: {
          code: 'LLM_API_ERROR',
          message: 'LLM 流式返回了空内容',
        },
      };
    }

    return {
      success: true,
      content: accumulated,
      model: modelName,
    };
  } catch (err: unknown) {
    clear();

    // 超时检测
    if (err instanceof Error && err.name === 'AbortError') {
      return {
        success: false,
        error: {
          code: 'TIMEOUT',
          message: `LLM 流式调用超时（${timeoutMs}ms），请检查网络或 API 服务是否可用`,
        },
      };
    }

    // 其他错误 → 映射
    const mapped = mapError(err);

    console.error(
      `[LLM] 流式调用失败 | model=${config.model} | baseUrl=${sanitizeUrl(config.apiBaseUrl)} | code=${mapped.code}`,
    );

    return {
      success: false,
      error: mapped,
    };
  }
}
