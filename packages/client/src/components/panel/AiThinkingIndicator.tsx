import React from 'react';

interface AiThinkingIndicatorProps {
  isThinking: boolean;
}

/**
 * AI 思考指示器 — 旋转动画 + "AI 思考中..." 文字。
 */
export default function AiThinkingIndicator({
  isThinking,
}: AiThinkingIndicatorProps) {
  if (!isThinking) return null;

  return (
    <div className="flex items-center justify-center gap-2 py-3 text-gray-500">
      <div className="w-4 h-4 border-2 border-gray-400 border-t-transparent rounded-full animate-spin" />
      <span className="text-sm">AI 思考中...</span>
    </div>
  );
}
