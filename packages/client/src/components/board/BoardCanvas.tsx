import React, { useCallback, useMemo, memo } from 'react';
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
  playerColor: PieceColor;
  onSquareClick: (pos: Position) => void;
  /** 可选：单格大小（像素），默认 60 */
  cellSize?: number;
  /** 可选：内边距（像素），默认 40 */
  padding?: number;
}

/** 基准常量（CELL_SIZE=60 时的参考值） */
const BASE_CELL_SIZE = 60;
const BASE_PADDING = 40;
const BASE_RIVER_GAP = 20;
const BASE_PIECE_RADIUS = BASE_CELL_SIZE * 0.43; // ≈ 25.8
const BASE_MOVE_DOT_RADIUS = 8;

/** 合法走法标记样式 */
const CAPTURE_RING_COLOR = '#F44336';
const MOVE_DOT_COLOR = 'rgba(76,175,80,0.6)';

/**
 * 将 stage 像素坐标转为棋盘行列。
 * 考虑 padding、cellSize 和 riverGap 偏移。
 */
function pixelToBoard(
  stageX: number,
  stageY: number,
  flipped: boolean,
  padding: number,
  cellSize: number,
  riverGap: number,
): Position | null {
  // 粗略行列
  const rawCol = Math.round((stageX - padding) / cellSize);
  let rawRow: number;

  // row 0-4: 不受 riverGap 影响
  // row 5-9: Y 坐标需要减去 riverGap
  const yNoGap = stageY - padding;
  if (yNoGap <= 4.5 * cellSize) {
    // 上半区（含 row 0-4）
    rawRow = Math.round(yNoGap / cellSize);
  } else {
    // 下半区（row 5-9），需要扣除河界偏移
    rawRow = Math.round((yNoGap - riverGap) / cellSize);
  }

  // 边界校验
  if (rawCol < 0 || rawCol > 8 || rawRow < 0 || rawRow > 9) return null;

  // 距离校验：实际点击位置到最近交点的距离
  const expectedX = padding + rawCol * cellSize;
  const expectedY =
    padding + rawRow * cellSize + (rawRow >= 5 ? riverGap : 0);
  const dist = Math.sqrt(
    (stageX - expectedX) ** 2 + (stageY - expectedY) ** 2,
  );
  if (dist > cellSize * 0.45) return null;

  let col = rawCol;
  let row = rawRow;

  if (flipped) {
    col = 8 - col;
    row = 9 - row;
  }

  return { row, col };
}

const BoardCanvas = memo(function BoardCanvas({
  board,
  selectedPiece,
  legalMoves,
  lastMove,
  flipped,
  playerColor,
  onSquareClick,
  cellSize: cellSizeProp,
  padding: paddingProp,
}: BoardCanvasProps) {
  const cellSize = cellSizeProp ?? BASE_CELL_SIZE;
  const padding = paddingProp ?? BASE_PADDING;
  const ratio = cellSize / BASE_CELL_SIZE;
  const riverGap = Math.round(BASE_RIVER_GAP * ratio);
  const pieceRadius = BASE_PIECE_RADIUS * ratio;
  const moveDotRadius = BASE_MOVE_DOT_RADIUS * ratio;

  const stageWidth = padding * 2 + 8 * cellSize;
  const stageHeight = padding * 2 + 9 * cellSize + riverGap;

  const handleStageClick = useCallback(
    (e: Konva.KonvaEventObject<MouseEvent>) => {
      const stage = e.target.getStage();
      if (!stage) return;

      const pointer = stage.getPointerPosition();
      if (!pointer) return;

      const pos = pixelToBoard(
        pointer.x,
        pointer.y,
        flipped,
        padding,
        cellSize,
        riverGap,
      );
      if (pos) {
        onSquareClick(pos);
      }
    },
    [flipped, onSquareClick, padding, cellSize, riverGap],
  );

  // 合法走法指示器 — useMemo 缓存避免每次渲染重新创建
  const legalMoveIndicators = useMemo(() => {
    const indicators: React.ReactElement[] = [];

    for (const move of legalMoves) {
      const cx = padding + move.col * cellSize;
      const cy =
        padding + move.row * cellSize + (move.row >= 5 ? riverGap : 0);

      const targetPiece = board[move.row]?.[move.col];

      if (targetPiece) {
        // 吃子位置：红色虚线圆环
        indicators.push(
          <Circle
            key={`legal-capture-${move.row}-${move.col}`}
            x={cx}
            y={cy}
            radius={pieceRadius}
            stroke={CAPTURE_RING_COLOR}
            strokeWidth={Math.max(2, Math.round(3 * ratio))}
            dash={[Math.round(6 * ratio), Math.round(4 * ratio)]}
            listening={false}
          />,
        );
      } else {
        // 空格位置：实心小绿圆点
        indicators.push(
          <Circle
            key={`legal-move-${move.row}-${move.col}`}
            x={cx}
            y={cy}
            radius={moveDotRadius}
            fill={MOVE_DOT_COLOR}
            listening={false}
          />,
        );
      }
    }

    return indicators;
  }, [legalMoves, board, cellSize, padding, riverGap, pieceRadius, moveDotRadius, ratio]);

  return (
    <Stage
      width={stageWidth}
      height={stageHeight}
      onClick={handleStageClick}
    >
      {/* Layer 1: 棋盘底板 */}
      <Layer imageSmoothingEnabled={false}>
        <BoardBackground
          x={padding}
          y={padding}
          cellSize={cellSize}
          riverGap={riverGap}
        />
      </Layer>

      {/* Layer 2: 合法走法指示器 */}
      <Layer>{legalMoveIndicators}</Layer>

      {/* Layer 3: 棋子 + 选中高亮 + 上一步标记 */}
      <Layer>
        <PieceLayer
          board={board}
          offsetX={padding}
          offsetY={padding}
          cellSize={cellSize}
          pieceRadius={pieceRadius}
          riverGap={riverGap}
          selectedPiece={selectedPiece}
          lastMove={lastMove}
          playerColor={playerColor}
        />
      </Layer>
    </Stage>
  );
});

export default BoardCanvas;
