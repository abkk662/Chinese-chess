import React, { useEffect, useRef, memo } from 'react';
import type { MoveRecord, PieceColor } from '@chess/shared';
import { PIECE_NAMES } from '@chess/shared';

interface MoveHistoryProps {
  moves: MoveRecord[];
  isMobile?: boolean;
}

/**
 * 格式化单步走法显示。
 * 示例: "車(0,0)→(0,1)" 或 "車(0,0)×(0,4)" 吃子, "+" 后缀表示将军。
 */
function formatMove(record: MoveRecord, color: PieceColor): string {
  const { move, isCheck } = record;
  const pieceName = PIECE_NAMES[color][move.piece];
  const from = `(${move.from.row},${move.from.col})`;
  const to = `(${move.to.row},${move.to.col})`;

  const connector = move.captured ? '×' : '→';
  const suffix = isCheck ? '+' : '';

  return `${pieceName}${from}${connector}${to}${suffix}`;
}

/**
 * 走法记录 — 展示每回合的红/黑走法，自动滚到底部。
 */
const MoveHistory = memo(function MoveHistory({ moves, isMobile = false }: MoveHistoryProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  // 自动滚动到底部
  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [moves]);

  // 两两分组为回合 [redMove, blackMove]
  const rounds: { round: number; red: MoveRecord; black?: MoveRecord }[] = [];
  for (let i = 0; i < moves.length; i += 2) {
    rounds.push({
      round: Math.floor(i / 2) + 1,
      red: moves[i],
      black: moves[i + 1] ?? undefined,
    });
  }

  if (moves.length === 0) {
    return (
      <div className="text-amber-500 text-sm text-center py-6">
        暂无走法记录
      </div>
    );
  }

  return (
    <div
      ref={scrollRef}
      className={`overflow-y-auto rounded-lg bg-amber-50/60 p-3 font-mono text-sm ${
        isMobile ? 'max-h-[200px]' : 'max-h-96'
      }`}
    >
      {rounds.map(({ round, red, black }) => (
        <div
          key={round}
          className="flex items-start gap-2 py-1 border-b border-amber-200/50 last:border-0"
        >
          {/* 回合号 */}
          <span className="text-amber-400 w-8 text-right shrink-0 select-none">
            {round}.
          </span>

          {/* 红方走法 */}
          <span className="text-red-700 w-36 shrink-0">
            {formatMove(red, 'red')}
          </span>

          {/* 黑方走法（可能为空，红方刚走完） */}
          <span className="text-gray-800 w-36">
            {black ? formatMove(black, 'black') : ''}
          </span>
        </div>
      ))}
    </div>
  );
});

export default MoveHistory;
