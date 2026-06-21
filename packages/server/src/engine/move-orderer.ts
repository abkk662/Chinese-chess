/**
 * 走法排序器
 *
 * 对 Alpha-Beta 搜索中的走法列表进行排序，优先搜索更可能产生剪枝的走法。
 * 使用 MVV-LVA (Most Valuable Victim - Least Valuable Attacker)、
 * Killer Move 和 History Heuristic 三种技术联合排序。
 */

import type { Board, Move, PieceType } from '@chess/shared';

// ============================================================================
// 常量
// ============================================================================

/** 棋子基础价值（与 evaluator 中的一致，用于 MVV-LVA 计算） */
const PIECE_VALUES: Record<PieceType, number> = {
  king: 10000,
  rook: 900,
  cannon: 450,
  horse: 400,
  elephant: 200,
  advisor: 200,
  pawn: 100,
};

/** MVV-LVA 乘数，用于拉开与 killer/history 分值的差距 */
const MVV_LVA_WEIGHT = 100;

/** 同一深度的 Killer Move 加分 */
const KILLER_BONUS = 10000;

// ============================================================================
// 走法排序
// ============================================================================

/**
 * 对走法列表进行排序，优先搜索更可能产生剪枝的走法。
 *
 * 排序优先级（从高到低）：
 * 1. MVV-LVA 吃子走法 — 被吃子价值 - 攻击子价值，乘以权重
 * 2. Killer Move — 同一搜索深度曾触发剪枝的安静走法
 * 3. History Heuristic — 历史上触发剪枝频率高的走法
 * 4. 其他安静走法 — 分值保持 0
 *
 * @param moves        待排序走法列表
 * @param board        当前棋盘
 * @param killerMoves  当前深度的杀手走法列表（可选）
 * @param historyTable 历史启发表 [fromRow][fromCol][toRow][toCol] → 累计次数（可选）
 * @returns 按搜索优先级降序排列的走法列表
 */
export function orderMoves(
  moves: Move[],
  board: Board,
  killerMoves?: Move[],
  historyTable?: number[][][][],
): Move[] {
  // 为每个走法计算排序分值
  const scored: { move: Move; score: number }[] = moves.map((move) => {
    let score = 0;

    // 1. MVV-LVA 吃子走法
    const capturedPiece = board[move.to.row]?.[move.to.col];
    if (capturedPiece) {
      score +=
        MVV_LVA_WEIGHT *
        (PIECE_VALUES[capturedPiece.type] - PIECE_VALUES[move.piece]);
    }

    // 2. Killer Move 匹配
    if (killerMoves) {
      for (const km of killerMoves) {
        if (
          km.from.row === move.from.row &&
          km.from.col === move.from.col &&
          km.to.row === move.to.row &&
          km.to.col === move.to.col
        ) {
          score += KILLER_BONUS;
          break;
        }
      }
    }

    // 3. History Heuristic
    if (historyTable) {
      const fromRow = move.from.row;
      const fromCol = move.from.col;
      const toRow = move.to.row;
      const toCol = move.to.col;

      if (
        historyTable[fromRow]?.[fromCol]?.[toRow]?.[toCol] !== undefined
      ) {
        score += historyTable[fromRow][fromCol][toRow][toCol];
      }
    }

    return { move, score };
  });

  // 按分值降序排列
  scored.sort((a, b) => b.score - a.score);

  return scored.map((s) => s.move);
}
