import React from 'react';
import { useGameStore } from '../stores/game-store';

/**
 * 选边覆盖层 — 游戏开始前展示，选择执红或执黑。
 */
export default function SideSelector() {
  const gameStarted = useGameStore((s) => s.gameStarted);
  const startNewGame = useGameStore((s) => s.startNewGame);

  if (gameStarted) return null;

  return (
    <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-black/60">
      <h2 className="text-3xl text-white mb-8">选择执子方</h2>
      <div className="flex gap-8">
        <button
          onClick={() => startNewGame('red')}
          className="px-12 py-6 bg-red-600 hover:bg-red-700 text-white text-2xl rounded-2xl transition-colors"
        >
          执红
        </button>
        <button
          onClick={() => startNewGame('black')}
          className="px-12 py-6 bg-gray-900 hover:bg-gray-800 text-white text-2xl rounded-2xl transition-colors"
        >
          执黑
        </button>
      </div>
    </div>
  );
}
