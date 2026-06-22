import { useRef } from 'react';
import { Rect, Line, Group } from 'react-konva';

// ======================================================================
// WoodTexture — 棋盘木纹质感层
// 在底板上叠加多层渐变 + 不规则细线模拟木纹
// ======================================================================

interface WoodTextureProps {
  /** 棋盘左上角 X（含 padding） */
  x: number;
  /** 棋盘左上角 Y */
  y: number;
  /** 棋盘宽度 */
  width: number;
  /** 棋盘高度 */
  height: number;
}

/** 木纹底色 */
const WOOD_BASE = '#C8A86E';

/** 单条木纹线（所有随机数据在生成时锁定） */
interface WoodLine {
  offsetY: number;
  /** 预计算的线段点数组（波动线）或 null（直线） */
  points: number[] | null;
}

/** 生成木纹线条列表 — 所有随机值在此锁死，返回纯数据 */
function generateWoodLines(boardX: number, boardWidth: number, boardHeight: number): WoodLine[] {
  const lines: WoodLine[] = [];
  let currentY = 0;

  while (currentY < boardHeight) {
    // 随机间距 8-18px
    const gap = 8 + Math.floor(Math.random() * 11);
    currentY += gap;
    if (currentY >= boardHeight) break;

    const offsetY = currentY;
    const isWave = Math.random() < 0.4;

    if (isWave) {
      // 预计算所有波动控制点
      const segCount = 2 + Math.floor(Math.random() * 2); // 2-3 段
      const segWidth = boardWidth / segCount;
      const pts: number[] = [];
      for (let s = 0; s <= segCount; s++) {
        const sx = boardX + s * segWidth;
        const waveOffset = (Math.random() - 0.5) * 3; // -1.5 ~ +1.5
        pts.push(sx, offsetY + waveOffset);
      }
      lines.push({ offsetY, points: pts });
    } else {
      lines.push({ offsetY, points: null });
    }
  }

  return lines;
}

export default function WoodTexture({ x, y, width, height }: WoodTextureProps) {
  const woodLinesRef = useRef<WoodLine[] | null>(null);
  if (!woodLinesRef.current) {
    woodLinesRef.current = generateWoodLines(x, width, height);
  }
  const woodLines = woodLinesRef.current;

  return (
    <Group listening={false}>
      {/* 底层：暖棕色底色 */}
      <Rect
        x={x}
        y={y}
        width={width}
        height={height}
        fill={WOOD_BASE}
        cornerRadius={4}
        listening={false}
      />

      {/* 中一层：纵向渐变，模拟木材深浅变化 */}
      <Rect
        x={x}
        y={y}
        width={width}
        height={height}
        fillLinearGradientStartPoint={{ x: 0, y: 0 }}
        fillLinearGradientEndPoint={{ x: 0, y: height }}
        fillLinearGradientColorStops={[
          0, '#D4B896',
          0.4, '#C9A97A',
          0.6, '#B8996E',
          1, '#C8A86E',
        ]}
        cornerRadius={4}
        listening={false}
      />

      {/* 中二层：不规则木纹细线 */}
      {woodLines.map((line, idx) => {
        if (line.points) {
          return (
            <Line
              key={`grain-${idx}`}
              points={line.points}
              stroke="rgba(139, 90, 43, 0.12)"
              strokeWidth={1}
              tension={0.35}
              lineCap="round"
              listening={false}
            />
          );
        }

        return (
          <Line
            key={`grain-${idx}`}
            points={[x, y + line.offsetY, x + width, y + line.offsetY]}
            stroke="rgba(139, 90, 43, 0.12)"
            strokeWidth={1}
            listening={false}
          />
        );
      })}

      {/* 顶层：斜向 45° 光泽渐变 */}
      <Rect
        x={x}
        y={y}
        width={width}
        height={height}
        fillLinearGradientStartPoint={{ x: 0, y: 0 }}
        fillLinearGradientEndPoint={{ x: width, y: height }}
        fillLinearGradientColorStops={[
          0, 'rgba(255,255,255,0.05)',
          0.3, 'rgba(255,255,255,0.0)',
          0.6, 'rgba(0,0,0,0.03)',
          0.85, 'rgba(0,0,0,0.08)',
          1, 'rgba(0,0,0,0.04)',
        ]}
        cornerRadius={4}
        listening={false}
      />
    </Group>
  );
}
