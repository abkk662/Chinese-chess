import React, { useCallback } from 'react';
import { Stage, Layer, Circle } from 'react-konva';
import type Konva from 'konva';
import type { Board, PieceColor, Position } from '@chess/shared';
import BoardBackground from './BoardBackground';
import PieceLayer from './PieceLayer';

// ======================================================================
// BoardCanvas — 顶层编排组件：Stage + 图层 + 点击处理
// ======================================================================

export interface BoardCanvasProps {
  board: Board;
  selectedPiece: Position | null;
  legalMoves: Position[];
  lastMove: { from: Position; to: Position } | null;
  flipped: boolean;
  currentPlayer: PieceColor;
  onSquareClick: (pos: Position) => void;
}

/** 布局常量 */
const PADDING = 40;
const CELL_SIZE = 60;
export const RIVER_GAP = 20;
const PIECE_RADIUS = CELL_SIZE * 0.43; // ≈ 25.8，取整到 26 也行，这里保精确

/** 合法走法标记样式 */
const CAPTURE_RING_COLOR = '#F44336';
const MOVE_DOT_COLOR = 'rgba(76,175,80,0.6)';
const MOVE_DOT_RADIUS = 8;

/**
 * 将 stage 像素坐标转为棋盘行列。
 * 考虑 padding、cellSize 和 RIVER_GAP 偏移。
 */
function pixelToBoard(
  stageX: number,
  stageY: number,
  flipped: boolean,
): Position | null {
  // 粗略行列
  const rawCol = Math.round((stageX - PADDING) / CELL_SIZE);
  let rawRow: number;

  // row 0-4: 不受 riverGap 影响
  // row 5-9: Y 坐标需要减去 RIVER_GAP
  const yNoGap = stageY - PADDING;
  if (yNoGap <= 4.5 * CELL_SIZE) {
    // 上半区（含 row 0-4）
    rawRow = Math.round(yNoGap / CELL_SIZE);
  } else {
    // 下半区（row 5-9），需要扣除河界偏移
    rawRow = Math.round((yNoGap - RIVER_GAP) / CELL_SIZE);
  }

  // 边界校验
  if (rawCol < 0 || rawCol > 8 || rawRow < 0 || rawRow > 9) return null;

  // 距离校验：实际点击位置到最近交点的距离
  const expectedX = PADDING + rawCol * CELL_SIZE;
  const expectedY =
    PADDING + rawRow * CELL_SIZE + (rawRow >= 5 ? RIVER_GAP : 0);
  const dist = Math.sqrt(
    (stageX - expectedX) ** 2 + (stageY - expectedY) ** 2,
  );
  if (dist > CELL_SIZE * 0.45) return null;

  let col = rawCol;
  let row = rawRow;

  if (flipped) {
    col = 8 - col;
    row = 9 - row;
  }

  return { row, col };
}

export default function BoardCanvas({
  board,
  selectedPiece,
  legalMoves,
  lastMove,
  flipped,
  currentPlayer,
  onSquareClick,
}: BoardCanvasProps) {
  const stageWidth = PADDING * 2 + 8 * CELL_SIZE;
  const stageHeight = PADDING * 2 + 9 * CELL_SIZE + RIVER_GAP;

  const handleStageClick = useCallback(
    (e: Konva.KonvaEventObject<MouseEvent>) => {
      const stage = e.target.getStage();
      if (!stage) return;

      const pointer = stage.getPointerPosition();
      if (!pointer) return;

      const pos = pixelToBoard(pointer.x, pointer.y, flipped);
      if (pos) {
        onSquareClick(pos);
      }
    },
    [flipped, onSquareClick],
  );

  // 合法走法指示器
  const legalMoveIndicators: React.ReactElement[] = [];

  for (const move of legalMoves) {
    const cx = PADDING + move.col * CELL_SIZE;
    const cy =
      PADDING + move.row * CELL_SIZE + (move.row >= 5 ? RIVER_GAP : 0);

    const targetPiece = board[move.row]?.[move.col];

    if (targetPiece) {
      // 吃子位置：红色虚线圆环
      legalMoveIndicators.push(
        <Circle
          key={`legal-capture-${move.row}-${move.col}`}
          x={cx}
          y={cy}
          radius={PIECE_RADIUS}
          stroke={CAPTURE_RING_COLOR}
          strokeWidth={3}
          dash={[6, 4]}
          listening={false}
        />,
      );
    } else {
      // 空格位置：实心小绿圆点
      legalMoveIndicators.push(
        <Circle
          key={`legal-move-${move.row}-${move.col}`}
          x={cx}
          y={cy}
          radius={MOVE_DOT_RADIUS}
          fill={MOVE_DOT_COLOR}
          listening={false}
        />,
      );
    }
  }

  return (
    <Stage
      width={stageWidth}
      height={stageHeight}
      onClick={handleStageClick}
    >
      {/* Layer 1: 棋盘底板 */}
      <Layer>
        <BoardBackground x={PADDING} y={PADDING} cellSize={CELL_SIZE} />
      </Layer>

      {/* Layer 2: 合法走法指示器 */}
      <Layer>{legalMoveIndicators}</Layer>

      {/* Layer 3: 棋子 + 选中高亮 + 上一步标记 */}
      <Layer>
        <PieceLayer
          board={board}
          offsetX={PADDING}
          offsetY={PADDING}
          cellSize={CELL_SIZE}
          pieceRadius={PIECE_RADIUS}
          selectedPiece={selectedPiece}
          lastMove={lastMove}
          currentPlayer={currentPlayer}
        />
      </Layer>
    </Stage>
  );
}
