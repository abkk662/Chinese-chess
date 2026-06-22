import React, { useRef, useEffect, useState, useMemo, memo } from 'react';
import { Circle, Text, Group, Rect } from 'react-konva';
import Konva from 'konva';
import type { Board, PieceColor, Position, Piece } from '@chess/shared';
import { PIECE_NAMES } from '@chess/shared';

// ======================================================================
// PieceLayer — 棋子渲染层
// ======================================================================

interface PieceLayerProps {
  board: Board;
  offsetX: number;
  offsetY: number;
  cellSize: number;
  pieceRadius: number;
  riverGap: number;
  selectedPiece: Position | null;
  lastMove: { from: Position; to: Position } | null;
  playerColor: PieceColor;
}

/** 红黑两色主体的径向渐变色停止点 */
const RED_GRADIENT_STOPS = [0, '#FFF8E1', 0.7, '#D7B56E'];
const BLACK_GRADIENT_STOPS = [0, '#FFF8E1', 0.7, '#A1887F'];
const STROKE_COLOR = '#5D4037';
const ANIM_DURATION = 0.15; // 秒

/** 棋子文字颜色 */
function textFill(color: PieceColor): string {
  return color === 'red' ? '#C62828' : '#1A1A1A';
}

/**
 * 计算棋子 Group 的锚点坐标 (x, y)
 */
function calcPos(
  row: number,
  col: number,
  offsetX: number,
  offsetY: number,
  cellSize: number,
  riverGap: number,
): { x: number; y: number } {
  return {
    x: offsetX + col * cellSize,
    y: offsetY + row * cellSize + (row >= 5 ? riverGap : 0),
  };
}

/**
 * boardKey — 获取棋子唯一标识，用于追踪棋子跨位置移动
 */
function boardKey(row: number, col: number): string {
  return `${row},${col}`;
}

const PieceLayer = memo(function PieceLayer({
  board,
  offsetX,
  offsetY,
  cellSize,
  pieceRadius,
  riverGap,
  selectedPiece,
  lastMove,
  playerColor,
}: PieceLayerProps) {
  // —— hover 状态 ——
  const [hoveredPos, setHoveredPos] = useState<Position | null>(null);

  // —— 跟踪上一次的棋盘，检测棋子移动 ——
  const prevBoardRef = useRef<Map<string, Piece | null>>(new Map());

  // —— 存储每个棋子 Group 的 ref ——
  const groupRefMap = useRef<Map<string, Konva.Group>>(new Map());

  // 构建当前棋盘快照
  const currentSnapshot = new Map<string, Piece | null>();
  for (let row = 0; row < board.length; row++) {
    for (let col = 0; col < board[row].length; col++) {
      currentSnapshot.set(boardKey(row, col), board[row][col] ?? null);
    }
  }

  // 检测走子动画 —— 找出哪些棋子换了位置
  useEffect(() => {
    const prevSnapshot = new Map(prevBoardRef.current);

    // 更新 ref 为当前快照（useEffect 在渲染后执行，下次渲染时生效）
    prevBoardRef.current = currentSnapshot;

    // 第一次渲染，无动画
    if (prevSnapshot.size === 0) {
      return;
    }

    // 找出移动的棋子：prev 有→ curr 无 = from, prev 无→ curr 有 = to
    let fromKey: string | null = null;
    let toKey: string | null = null;

    for (const [key, prevPiece] of prevSnapshot) {
      const currPiece = currentSnapshot.get(key) ?? null;
      if (prevPiece && !currPiece) {
        fromKey = key;
      }
    }

    for (const [key, currPiece] of currentSnapshot) {
      const prevPiece = prevSnapshot.get(key) ?? null;
      if (!prevPiece && currPiece) {
        toKey = key;
      }
    }

    // 有合法的 from→to 走子？对 to 位置的棋子 Group 做滑动动画
    if (fromKey && toKey && groupRefMap.current.has(toKey)) {
      const [fromRow, fromCol] = fromKey.split(',').map(Number);
      const [toRow, toCol] = toKey.split(',').map(Number);
      const fromPos = calcPos(fromRow, fromCol, offsetX, offsetY, cellSize, riverGap);
      const toPos = calcPos(toRow, toCol, offsetX, offsetY, cellSize, riverGap);

      const group = groupRefMap.current.get(toKey)!;

      // 先将 Group 瞬移到 from 位置
      group.position({ x: fromPos.x, y: fromPos.y });

      // 动画滑动到 to 位置
      group.to({
        x: toPos.x,
        y: toPos.y,
        duration: ANIM_DURATION,
        easing: Konva.Easings.EaseInOut,
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [board, offsetX, offsetY, cellSize, riverGap]);

  // useMemo 缓存棋子元素数组，避免每次渲染重新创建 Konva 元素
  const pieces = useMemo(() => {
    const elements: React.ReactElement[] = [];

    for (let row = 0; row < board.length; row++) {
      for (let col = 0; col < board[row].length; col++) {
        const piece: Piece | null = board[row][col];
        if (!piece) continue;

        const cx = offsetX + col * cellSize;
        const cy = offsetY + row * cellSize + (row >= 5 ? riverGap : 0);
        const key = boardKey(row, col);

        // 设置 ref 回调以捕获 Konva Group 实例
        const setRef = (node: Konva.Group | null) => {
          if (node) {
            groupRefMap.current.set(key, node);
          } else {
            groupRefMap.current.delete(key);
          }
        };

        const isSelfPiece = piece.color === playerColor;
        const isHovered =
          hoveredPos !== null &&
          hoveredPos.row === row &&
          hoveredPos.col === col;

        elements.push(
          <Group
            key={key}
            ref={setRef}
            x={cx}
            y={cy}
            onMouseEnter={
              isSelfPiece
                ? () => {
                    setHoveredPos({ row, col });
                    const group = groupRefMap.current.get(key);
                    if (group) {
                      group.to({
                        scaleX: 1.08,
                        scaleY: 1.08,
                        duration: 0.1,
                        easing: Konva.Easings.EaseOut,
                      });
                    }
                  }
                : undefined
            }
            onMouseLeave={
              isSelfPiece
                ? () => {
                    setHoveredPos(null);
                    const group = groupRefMap.current.get(key);
                    if (group) {
                      group.to({
                        scaleX: 1,
                        scaleY: 1,
                        duration: 0.1,
                        easing: Konva.Easings.EaseOut,
                      });
                    }
                  }
                : undefined
            }
          >
            {/* ---- 底面暗色阴影 ---- */}
            <Circle
              x={1}
              y={1.5}
              radius={pieceRadius + 1}
              fill="rgba(0,0,0,0.15)"
              listening={false}
            />

            {/* ---- 主体圆（径向渐变） ---- */}
            <Circle
              x={0}
              y={0}
              radius={pieceRadius}
              fillRadialGradientStartPoint={{ x: -pieceRadius * 0.3, y: -pieceRadius * 0.3 }}
              fillRadialGradientEndPoint={{ x: pieceRadius * 0.7, y: pieceRadius * 0.7 }}
              fillRadialGradientColorStops={
                piece.color === 'red' ? RED_GRADIENT_STOPS : BLACK_GRADIENT_STOPS
              }
              stroke={STROKE_COLOR}
              strokeWidth={1.5}
              shadowColor="rgba(0,0,0,0.2)"
              shadowBlur={3}
              shadowOffsetX={1}
              shadowOffsetY={1}
              listening={false}
            />

            {/* ---- 左上高光层（3D 光泽） ---- */}
            <Circle
              x={-pieceRadius * 0.2}
              y={-pieceRadius * 0.25}
              radius={pieceRadius * 0.65}
              fill="white"
              opacity={0.08}
              listening={false}
            />

            {/* ---- 棋子文字 ---- */}
            <Text
              x={-pieceRadius}
              y={-pieceRadius}
              width={pieceRadius * 2}
              height={pieceRadius * 2}
              text={PIECE_NAMES[piece.color][piece.type]}
              fontSize={cellSize * 0.55}
              fill={textFill(piece.color)}
              fontFamily="'KaiTi', '楷体', 'Noto Serif SC', serif"
              fontStyle="bold"
              align="center"
              verticalAlign="middle"
              listening={false}
            />

            {/* ---- hover 蓝色外发光环 ---- */}
            {isHovered && (
              <Circle
                x={0}
                y={0}
                radius={pieceRadius + 2}
                stroke="rgba(100, 180, 255, 0.5)"
                strokeWidth={2}
                listening={false}
              />
            )}

            {/* ---- 选中高亮环 ---- */}
            {selectedPiece &&
              selectedPiece.row === row &&
              selectedPiece.col === col && (
                <Circle
                  x={0}
                  y={0}
                  radius={pieceRadius + 4}
                  stroke="#FFD700"
                  strokeWidth={3}
                  listening={false}
                />
              )}
          </Group>,
        );
      }
    }

    return elements;
  }, [board, cellSize, pieceRadius, riverGap, offsetX, offsetY, selectedPiece, playerColor, hoveredPos, lastMove]);

  // ─── 上一步走法标记 — useMemo 缓存 ─────────────────────────────────
  const markers = useMemo(() => {
    const marks: React.ReactElement[] = [];

    if (lastMove) {
      const markerSize = cellSize * 0.25;
      const halfMarker = markerSize / 2;

      // from 位置
      {
        const mx = offsetX + lastMove.from.col * cellSize - halfMarker;
        const my =
          offsetY +
          lastMove.from.row * cellSize +
          (lastMove.from.row >= 5 ? riverGap : 0) -
          halfMarker;
        marks.push(
          <Rect
            key="lastmove-from"
            x={mx}
            y={my}
            width={markerSize}
            height={markerSize}
            fill="rgba(255, 215, 0, 0.6)"
            cornerRadius={2}
            listening={false}
          />,
        );
      }

      // to 位置
      {
        const mx = offsetX + lastMove.to.col * cellSize - halfMarker;
        const my =
          offsetY +
          lastMove.to.row * cellSize +
          (lastMove.to.row >= 5 ? riverGap : 0) -
          halfMarker;
        marks.push(
          <Rect
            key="lastmove-to"
            x={mx}
            y={my}
            width={markerSize}
            height={markerSize}
            fill="rgba(255, 215, 0, 0.6)"
            cornerRadius={2}
            listening={false}
          />,
        );
      }
    }

    return marks;
  }, [lastMove, offsetX, offsetY, cellSize, riverGap]);

  return (
    <Group>
      {pieces}
      {markers}
    </Group>
  );
});

export default PieceLayer;
