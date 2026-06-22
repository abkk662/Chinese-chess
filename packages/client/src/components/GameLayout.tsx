import React, { useState, useEffect, useRef } from 'react';
import BoardCanvas from './board/BoardCanvas';
import InfoBar from './InfoBar';
import SidePanel from './panel/SidePanel';
import GameOverDialog from './GameOverDialog';
import SideSelector from './SideSelector';
import SettingsModal from './SettingsModal';
import { useGameStore } from '../stores/game-store';
import { useChessSound } from '../hooks/use-chess-sound';

/**
 * 整体布局 — 棋盘居中，左侧信息栏，右侧面板，全局弹窗。
 * 从 useGameStore 读取全部状态并分发给子组件。
 */
/**
 * 根据容器宽度动态计算棋盘单格大小。
 * - 桌面端（>=1024）：固定 60px
 * - 平板端（768-1023）：固定 48px
 * - 移动端（<768）：自适应（32-60px），填满可用空间
 */
function calcCellSize(containerWidth: number): number {
  const maxCell = 60;
  const minCell = 32;
  if (containerWidth >= 1024) return maxCell;
  if (containerWidth >= 768) return 48;
  // 9 列 + 小留白
  const fit = Math.floor((containerWidth - 8) / 9);
  return Math.max(minCell, Math.min(maxCell, fit));
}

export default function GameLayout() {
  // 挂载音效 Hook（内部监听 store.soundEvent）
  useChessSound();

  const {
    board,
    currentPlayer,
    userSide,
    gameStatus,
    selectedPiece,
    legalMoves,
    lastMove,
    handleSquareClick,
    newGame,
    llmConfig,
    aiMode,
    setLlmConfig,
    setAiMode,
  } = useGameStore();

  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [showDialog, setShowDialog] = useState(false);
  const [windowWidth, setWindowWidth] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1024,
  );
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // 监听窗口尺寸变化
  useEffect(() => {
    const handleResize = () => setWindowWidth(window.innerWidth);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const cellSize = calcCellSize(windowWidth);
  const padding = cellSize >= 48 ? 40 : Math.round(cellSize * 0.6);

  const isGameOver =
    gameStatus === 'red_win' ||
    gameStatus === 'black_win' ||
    gameStatus === 'draw';

  // 游戏结束时延迟 800ms 再显示弹窗，让最后一步走子动画走完
  useEffect(() => {
    if (isGameOver) {
      timerRef.current = setTimeout(() => {
        setShowDialog(true);
      }, 800);
    } else {
      // 游戏未结束时重置
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
      setShowDialog(false);
    }
    return () => {
      if (timerRef.current) {
        clearTimeout(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [isGameOver]);

  const handleNewGame = () => {
    if (timerRef.current) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setShowDialog(false);
    newGame();
  };

  return (
    <div className="min-h-screen bg-amber-50 flex flex-col items-center p-4 relative">
      {/* 选边覆盖层 */}
      <SideSelector />

      {/* 顶部状态栏 */}
      <InfoBar currentPlayer={currentPlayer} gameStatus={gameStatus} />

      {/* 主体：棋盘 + 侧边面板 */}
      <div className="flex flex-col lg:flex-row items-start gap-6 mt-4">
        <div className={windowWidth < 768 ? 'board-container w-full flex justify-center' : ''}>
          <BoardCanvas
            board={board}
            selectedPiece={selectedPiece}
            legalMoves={legalMoves}
            lastMove={lastMove}
            flipped={false}
            playerColor={userSide ?? currentPlayer}
            onSquareClick={handleSquareClick}
            cellSize={cellSize}
            padding={padding}
          />
        </div>
        <SidePanel onOpenSettings={() => setIsSettingsOpen(true)} isMobile={windowWidth < 768} />
      </div>

      {/* 对局结束弹窗 */}
      <GameOverDialog
        gameStatus={gameStatus}
        onNewGame={handleNewGame}
        show={showDialog}
      />

      {/* AI 设置弹窗 */}
      <SettingsModal
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
        llmConfig={llmConfig}
        aiMode={aiMode ?? 'engine'}
        onSaveConfig={setLlmConfig}
        onChangeMode={setAiMode}
      />
    </div>
  );
}
