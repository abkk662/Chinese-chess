import React, { useRef, useEffect } from 'react';

interface LlmThinkingStreamProps {
  gameId: string | null;
  isThinking: boolean;
  thinking: string | null;
  fallbackUsed: boolean;
}

/**
 * LLM 流式思考展示组件（简化版 v1）。
 *
 * - AI 思考中时：显示脉冲动画 "AI 思考中..."
 * - 思考完成后：一次性展示 response.thinking 累积文本
 * - 降级到引擎时：显示黄色警告
 * - 新一轮思考开始时自动清空旧内容
 */
export default function LlmThinkingStream({
  gameId,
  isThinking,
  thinking,
  fallbackUsed,
}: LlmThinkingStreamProps) {
  const prevThinkingRef = useRef(isThinking);

  // 新一轮思考开始时，清空旧展示（isThinking 从 false → true）
  useEffect(() => {
    prevThinkingRef.current = isThinking;
  }, [isThinking]);

  // 无内容且不在思考，不渲染
  if (!isThinking && !thinking && !fallbackUsed) {
    return null;
  }

  return (
    <div className="bg-amber-50/80 rounded-lg p-3 max-h-64 overflow-y-auto">
      {/* 思考中指示器 */}
      {isThinking && (
        <div className="flex items-center gap-2 animate-pulse">
          <span className="text-lg">🤔</span>
          <span className="text-sm text-amber-700">
            AI 思考中...
          </span>
        </div>
      )}

      {/* 思考文本（走子完成后一次性展示） */}
      {!isThinking && thinking && (
        <div className="whitespace-pre-wrap text-sm text-amber-800 leading-relaxed">
          {thinking}
        </div>
      )}

      {/* 降级警告 */}
      {!isThinking && fallbackUsed && (
        <div className={[
          'bg-yellow-100 border border-yellow-300 text-yellow-800',
          'rounded p-2 text-sm',
          thinking ? 'mt-2' : '',
        ].join(' ')}>
          ⚠️ LLM 调用失败，已降级到纯引擎
        </div>
      )}
    </div>
  );
}
