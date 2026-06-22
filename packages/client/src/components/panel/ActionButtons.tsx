import React from 'react';

interface ActionButtonsProps {
  onNewGame: () => void;
  onUndo: () => void;
  onResign: () => Promise<void>;
  onOfferDraw: () => Promise<void>;
  onExport: () => void;
  canUndo: boolean;
  canAct: boolean; // 游戏中且能操作（排除已结束/动画中/AI 思考中）
  hasMoves: boolean; // 走法记录是否非空（控制导出按钮）
}

/**
 * 操作按钮 — 新对局 / 悔棋 / 求和 / 认输 / 导出棋谱。
 */
export default function ActionButtons({
  onNewGame,
  onUndo,
  onResign,
  onOfferDraw,
  onExport,
  canUndo,
  canAct,
  hasMoves,
}: ActionButtonsProps) {
  const btnBase =
    'px-4 py-2 rounded font-medium transition-colors focus:outline-none focus:ring-2 focus:ring-amber-400';

  return (
    <div className="flex flex-wrap gap-3">
      <button
        onClick={onNewGame}
        className={`${btnBase} bg-amber-600 hover:bg-amber-700 text-white`}
      >
        新对局
      </button>
      <button
        onClick={onUndo}
        disabled={!canUndo}
        className={`${btnBase} ${
          canUndo
            ? 'bg-amber-600 hover:bg-amber-700 text-white'
            : 'bg-gray-300 text-gray-500 cursor-not-allowed'
        }`}
      >
        悔棋
      </button>
      <button
        onClick={onOfferDraw}
        disabled={!canAct}
        className={`${btnBase} ${
          canAct
            ? 'bg-blue-500 hover:bg-blue-600 text-white'
            : 'bg-gray-300 text-gray-500 cursor-not-allowed'
        }`}
      >
        求和
      </button>
      <button
        onClick={onResign}
        disabled={!canAct}
        className={`${btnBase} ${
          canAct
            ? 'bg-red-500 hover:bg-red-600 text-white'
            : 'bg-gray-300 text-gray-500 cursor-not-allowed'
        }`}
      >
        认输
      </button>
      <button
        onClick={onExport}
        disabled={!hasMoves}
        className={`${btnBase} ${
          hasMoves
            ? 'bg-stone-600 hover:bg-stone-700 text-white'
            : 'bg-gray-300 text-gray-500 cursor-not-allowed'
        }`}
      >
        导出棋谱
      </button>
    </div>
  );
}
