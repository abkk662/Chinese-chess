import React, { memo } from 'react';

interface EvalBarProps {
  score: number | null;
}

/**
 * 局面评估条 — 水平进度条，红色方优势向右偏，黑色方优势向左偏。
 */
const EvalBar = memo(function EvalBar({ score }: EvalBarProps) {
  if (score === null) {
    return (
      <div className="mb-3">
        <div className="text-xs text-gray-400 text-center mb-1">&mdash;</div>
        <div className="h-2 bg-gray-300 rounded-full" />
      </div>
    );
  }

  const clamped = Math.max(-1000, Math.min(1000, score));
  const percentage = ((clamped + 1000) / 2000) * 100;
  const displayScore = (score / 100).toFixed(2);
  const prefix = score > 0 ? '+' : '';

  return (
    <div className="mb-3">
      <div className="text-xs text-center mb-1 font-mono">
        <span
          className={
            score > 0
              ? 'text-red-500'
              : score < 0
                ? 'text-gray-800'
                : 'text-gray-500'
          }
        >
          {prefix}
          {displayScore}
        </span>
      </div>
      <div
        className="h-2 rounded-full relative overflow-hidden"
        style={{
          background:
            'linear-gradient(to right, #ef4444 0%, #ef4444 50%, #6b7280 50%, #6b7280 50.1%, #1f2937 100%)',
        }}
      >
        {/* 中间分隔线 */}
        <div className="absolute left-1/2 top-0 bottom-0 w-0.5 bg-white/50 -translate-x-1/2" />
        {/* 当前分数指示点 */}
        <div
          className="absolute top-1/2 w-2 h-2 bg-yellow-400 rounded-full -translate-x-1/2 -translate-y-1/2 shadow"
          style={{ left: `${percentage}%` }}
        />
      </div>
    </div>
  );
});

export default EvalBar;
