import React from 'react';
import { useGameStore } from '../../stores/game-store';
import MoveHistory from './MoveHistory';
import ActionButtons from './ActionButtons';
import EvalBar from './EvalBar';
import AiThinkingIndicator from './AiThinkingIndicator';
import LlmThinkingStream from './LlmThinkingStream';

interface SidePanelProps {
  onOpenSettings: () => void;
  isMobile?: boolean;
}

/**
 * 侧边栏 — 走法记录 + 操作按钮，直接从 store 读取状态。
 */
export default function SidePanel({ onOpenSettings, isMobile = false }: SidePanelProps) {
  const moveHistory = useGameStore((s) => s.moveHistory);
  const gameStatus = useGameStore((s) => s.gameStatus);
  const newGame = useGameStore((s) => s.newGame);
  const undoMove = useGameStore((s) => s.undoMove);
  const resignGame = useGameStore((s) => s.resignGame);
  const offerDraw = useGameStore((s) => s.offerDraw);
  const exportGameRecord = useGameStore((s) => s.exportGameRecord);
  const evalScore = useGameStore((s) => s.evalScore);
  const isThinking = useGameStore((s) => s.isThinking);
  const isAnimating = useGameStore((s) => s.isAnimating);
  const thinking = useGameStore((s) => s.thinking);
  const fallbackUsed = useGameStore((s) => s.fallbackUsed);
  const gameId = useGameStore((s) => s.gameId);
  const aiMode = useGameStore((s) => s.aiMode);

  const isGameOver =
    gameStatus === 'red_win' ||
    gameStatus === 'black_win' ||
    gameStatus === 'draw';

  const canUndo =
    moveHistory.length > 0 && !isGameOver;

  const canAct = !!gameId && !isGameOver && !isThinking && !isAnimating;

  const hasMoves = moveHistory.length > 0;

  return (
    <div className={`flex flex-col gap-4 ${isMobile ? 'w-full' : ''}`}>
      {/* 局面评估条 */}
      <EvalBar score={evalScore} />

      {/* AI 思考指示器 */}
      <AiThinkingIndicator isThinking={isThinking} />

      {/* LLM 流式思考展示（仅 LLM 模式） */}
      {aiMode === 'llm' && (
        <LlmThinkingStream
          gameId={gameId}
          isThinking={isThinking}
          thinking={thinking}
          fallbackUsed={fallbackUsed}
        />
      )}

      <div className="flex items-center justify-between border-b-2 border-amber-300 pb-1">
        <h2 className="text-lg font-bold text-amber-900">
          走法记录
        </h2>
        <button
          onClick={onOpenSettings}
          className="text-amber-700 hover:text-amber-900 transition-colors text-xl leading-none"
          title="AI 设置"
        >
          &#9881;
        </button>
      </div>
      <MoveHistory moves={moveHistory} isMobile={isMobile} />
      <ActionButtons
        onNewGame={newGame}
        onUndo={undoMove}
        onResign={resignGame}
        onOfferDraw={offerDraw}
        onExport={exportGameRecord}
        canUndo={canUndo}
        canAct={canAct}
        hasMoves={hasMoves}
      />
    </div>
  );
}
