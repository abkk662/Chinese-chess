/**
 * LLM 编排器
 *
 * 负责调用 LLM 获取走法，带重试和降级机制：
 * - 最多重试 MAX_RETRIES 次（每次追加纠错消息）
 * - LLM API 调用失败或超时 → 直接降级到纯引擎
 * - 全部重试失败后降级到纯引擎 searchBestMove
 *
 * 降级时在 thinking 中追加说明，fallbackUsed 标记为 true。
 */

import type { Board, PieceColor, Move, LlmConfig, MoveRecord } from '@chess/shared';
import type { StreamCallback } from './llm-adapter';

import { buildSystemPrompt, buildUserPrompt, buildCorrectionPrompt } from './prompt-builder';
import { parseMove } from './move-parser';
import { callLlmStream } from './llm-adapter';
import { boardToFen, isMoveLegal } from '../engine/rule-engine';
import { searchBestMove } from '../engine/search';

// ============================================================================
// 常量
// ============================================================================

/** 通过环境变量 LLM_MAX_RETRIES 覆盖，默认 3 */
const MAX_RETRIES = (() => {
  const env = process.env.LLM_MAX_RETRIES;
  if (env !== undefined) {
    const n = parseInt(env, 10);
    if (!isNaN(n) && n >= 0) return n;
  }
  return 3;
})();

// ============================================================================
// 类型定义
// ============================================================================

export interface LlmOrchestratorResult {
  move: Move | null;       // null 表示降级引擎也未找到走法（游戏结束）
  thinking: string;        // LLM 思考过程完整文本
  fallbackUsed: boolean;   // true 表示 LLM 失败，降级到纯引擎
  evalScore?: number;      // 来自搜索引擎的评估分（仅降级时有值）
}

// ============================================================================
// 编排函数
// ============================================================================

/**
 * 使用 LLM 决策走法，带重试和降级机制。
 *
 * 编排流程：
 * 1. 构建 system + user 消息，调用 callLlmStream 获取流式响应
 * 2. 解析 LLM 输出，校验走法合法性
 * 3. 若走法合法 → 返回结果（fallbackUsed: false）
 * 4. 若走法不合法 / 无法解析 → 追加纠错消息，重试（最多 MAX_RETRIES 次）
 * 5. 若 API 调用失败 / 超时 → 直接降级
 * 6. 全部重试失败 → 降级到纯引擎 searchBestMove
 *
 * @param board         当前棋盘
 * @param currentPlayer 当前走棋方
 * @param moveHistory   走法历史
 * @param llmConfig     LLM 配置
 * @param onThinking    流式回调，实时推送思考过程
 * @returns 编排结果（走法 + 思考文本 + 是否降级）
 */
export async function orchestrateLlmMove(
  board: Board,
  currentPlayer: PieceColor,
  moveHistory: MoveRecord[],
  llmConfig: LlmConfig,
  onThinking: StreamCallback,
): Promise<LlmOrchestratorResult> {
  // 1. 构建初始消息
  const fen = boardToFen(board);
  const messages: Array<{ role: 'system' | 'user' | 'assistant'; content: string }> = [
    { role: 'system', content: buildSystemPrompt() },
    { role: 'user', content: buildUserPrompt(fen, currentPlayer, moveHistory) },
  ];

  let allThinking = ''; // 累积所有尝试的思考文本

  // 2. 重试循环
  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    let attemptThinking = '';

    // 调用 LLM 流式接口
    const result = await callLlmStream(
      llmConfig,
      messages,
      (delta, accumulated) => {
        attemptThinking = accumulated;
        allThinking = allThinking + delta; // 逐 token 累积（任务要求）
        onThinking(delta, accumulated);
      },
      60000, // 60 秒超时
    );

    // 3. API 调用失败（含超时） → 直接降级
    if (!result.success) {
      allThinking += `\n\n[LLM API 调用失败: ${result.error.message}]`;
      break;
    }

    // 4. 解析 LLM 输出
    const parseResult = parseMove(result.content, board);

    if (parseResult.success) {
      // 5. 校验走法合法性
      if (isMoveLegal(board, parseResult.move.from, parseResult.move.to)) {
        return {
          move: parseResult.move,
          thinking: attemptThinking,
          fallbackUsed: false,
        };
      }

      // 走法不合法 → 追加纠错消息
      messages.push({ role: 'assistant', content: result.content });
      messages.push({
        role: 'user',
        content: buildCorrectionPrompt(
          result.content,
          '走法不合法，该走法违反中国象棋规则',
        ),
      });
    } else {
      // 无法解析 → 追加纠错消息
      messages.push({ role: 'assistant', content: result.content });
      messages.push({
        role: 'user',
        content: buildCorrectionPrompt(result.content, parseResult.error),
      });
    }
  }

  // 6. 全部重试失败 → 降级到纯引擎
  const searchResult = searchBestMove(board, currentPlayer);

  allThinking += '\n\n[LLM 调用失败，已降级到纯引擎模式]';

  return {
    move: searchResult.move,
    thinking: allThinking,
    fallbackUsed: true,
    evalScore: searchResult.score,
  };
}
