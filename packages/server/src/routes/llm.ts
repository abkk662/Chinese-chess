import { Router, type IRouter, type Request, type Response } from 'express';
import { EventEmitter } from 'events';
import { z } from 'zod';
import { callLlm } from '../llm/llm-adapter.js';
import type { ApiError, LlmTestResponse } from '@chess/shared';

// ============================================================================
// Zod 校验 schema
// ============================================================================

const LlmTestRequestSchema = z.object({
  apiBaseUrl: z.string().url(),
  apiKey: z.string().min(1),
  model: z.string().min(1),
});

// ============================================================================
// SSE 消息总线
// ============================================================================

/** 每个对局的 SSE 事件发射器 */
const sseEmitters = new Map<string, EventEmitter>();

/**
 * 获取或创建指定对局的 SSE EventEmitter。
 * 对局开启 LLM 模式后由流式端点或 orchestrator 调用。
 */
export function getSseEmitter(gameId: string): EventEmitter {
  let emitter = sseEmitters.get(gameId);
  if (!emitter) {
    emitter = new EventEmitter();
    sseEmitters.set(gameId, emitter);
  }
  return emitter;
}

/**
 * 移除指定对局的 SSE EventEmitter。
 * 客户端断开或对局结束时调用。
 */
export function removeSseEmitter(gameId: string): void {
  const emitter = sseEmitters.get(gameId);
  if (emitter) {
    emitter.removeAllListeners();
    sseEmitters.delete(gameId);
  }
}

// ============================================================================
// 辅助函数
// ============================================================================

/** 返回统一 API 错误 */
function errorResponse(
  res: Response,
  statusCode: number,
  code: string,
  message: string,
): void {
  res.status(statusCode).json({
    success: false,
    error: { code, message },
  } satisfies ApiError);
}

/** 从 Zod 校验错误中提取人类可读信息 */
function formatZodError(err: z.ZodError): string {
  return err.errors
    .map((e) => `${e.path.join('.')}: ${e.message}`)
    .join('; ');
}

// ============================================================================
// 路由
// ============================================================================

const router: IRouter = Router();

// ============================================================================
// POST /api/llm/test — 测试 LLM 连接
// ============================================================================
router.post('/test', async (req: Request, res: Response) => {
  try {
    // 1. 校验请求体
    const parseResult = LlmTestRequestSchema.safeParse(req.body);
    if (!parseResult.success) {
      return errorResponse(
        res,
        400,
        'ILLEGAL_FORMAT',
        `请求格式错误: ${formatZodError(parseResult.error)}`,
      );
    }

    const { apiBaseUrl, apiKey, model } = parseResult.data;
    const startedAt = Date.now();

    // 2. 调用 LLM（10s 超时）
    const result = await callLlm(
      { apiBaseUrl, apiKey, model },
      [{ role: 'user', content: 'ping' }],
      10000,
    );

    const latencyMs = Date.now() - startedAt;

    // 3. 返回结果
    if (result.success) {
      const response: LlmTestResponse = {
        success: true,
        latencyMs,
        model: result.model,
      };
      return res.json(response);
    }

    // 失败时使用 LLM 返回的错误码
    return errorResponse(
      res,
      502,
      result.error.code,
      result.error.message,
    );
  } catch (err) {
    console.error('[POST /api/llm/test] 内部错误:', err);
    return errorResponse(res, 500, 'INTERNAL_ERROR', '服务器内部错误');
  }
});

// ============================================================================
// GET /api/llm/stream/:gameId — SSE 流式端点
// ============================================================================
router.get('/stream/:gameId', (req: Request, res: Response) => {
  const { gameId } = req.params;

  // 设置 SSE 响应头
  res.writeHead(200, {
    'Content-Type': 'text/event-stream',
    'Cache-Control': 'no-cache',
    Connection: 'keep-alive',
  });

  // 发送初始连接事件（可选，用于确认连接已建立）
  res.write(`data: ${JSON.stringify({ type: 'connected', gameId })}\n\n`);

  const emitter = getSseEmitter(gameId);

  // 为每种 SSE 事件类型绑定监听器
  const onThinking = (data: { content: string }) => {
    res.write(`data: ${JSON.stringify({ type: 'thinking', content: data.content })}\n\n`);
  };

  const onMove = (data: { move: unknown }) => {
    res.write(`data: ${JSON.stringify({ type: 'move', move: data.move })}\n\n`);
  };

  const onError = (data: { error: string }) => {
    res.write(`data: ${JSON.stringify({ type: 'error', error: data.error })}\n\n`);
  };

  const onDone = () => {
    res.write(`data: ${JSON.stringify({ type: 'done' })}\n\n`);
  };

  emitter.on('thinking', onThinking);
  emitter.on('move', onMove);
  emitter.on('error', onError);
  emitter.on('done', onDone);

  // 客户端断开时清理
  req.on('close', () => {
    emitter.removeListener('thinking', onThinking);
    emitter.removeListener('move', onMove);
    emitter.removeListener('error', onError);
    emitter.removeListener('done', onDone);
    removeSseEmitter(gameId);
  });
});

export const llmRouter = router;
