/**
 * Alpha-Beta 搜索引擎
 *
 * 使用迭代加深 + Alpha-Beta 剪枝 + 置换表 + 杀手启发 + 历史启发。
 * 入口函数 searchBestMove 接受当前棋盘和 AI 颜色，返回最佳走法。
 *
 * 核心结构：
 *   searchBestMove  — 迭代加深外层
 *   alphaBeta       — 递归搜索
 *   quiescenceSearch — 静态搜索（只搜吃子走法，避免地平线效应）
 *   computeZobrist  — Zobrist 哈希（置换表索引）
 */

import type { Board, PieceColor, PieceType, Move } from '@chess/shared';
import { PIECE_VALUES } from './evaluator';
import { generateAllMoves, isCheck, makeMove } from './rule-engine';
import { evaluate } from './evaluator';
import { orderMoves } from './move-orderer';

// ============================================================================
// 常量
// ============================================================================

/** 将死分值基准（负表示对方将死我方），越浅的将死绝对值越大（延迟倾向） */
const MATE_SCORE = 99999;

/** Zobrist 哈希表尺寸：每种棋子 × 每种颜色 × 10行 × 9列 */
const ZOBRIST_SIZE = 7 * 2 * 10 * 9;

// ============================================================================
// 类型定义
// ============================================================================

/** 搜索结果 */
export interface SearchResult {
  move: Move | null; // null when no legal moves available (game over)
  score: number;
  depth: number;
  nodesSearched: number;
  timeMs: number;
}

/**
 * 置换表条目。
 *
 * flag:
 *   0 = EXACT   — 精确值
 *   1 = LOWER_BOUND — 至少是这个分（来自 beta 截断）
 *   2 = UPPER_BOUND — 至多是这个分（来自 alpha 截断）
 */
interface TTEntry {
  depth: number;
  score: number;
  flag: number; // 0=EXACT, 1=LOWER_BOUND, 2=UPPER_BOUND
  bestMove: Move | null;
}

// ============================================================================
// Zobrist 哈希
// ============================================================================

/** 所有棋子类型有序列表（用于哈希表索引） */
const PIECE_TYPE_ORDER: PieceType[] = [
  'king',
  'advisor',
  'elephant',
  'horse',
  'rook',
  'cannon',
  'pawn',
];

const PIECE_COLOR_ORDER: PieceColor[] = ['red', 'black'];

/**
 * 预生成的 Zobrist 随机数表。
 *
 * 索引：[typeIndex][colorIndex][row][col]
 * typeIndex:  0=king, 1=advisor, ..., 6=pawn
 * colorIndex: 0=red, 1=black
 */
const zobristTable: number[][][][] = [];

function initZobrist(): void {
  // 简单但分布良好的伪随机数生成器（LCG）
  let seed = 0xdeadbeef;
  function nextRandom(): number {
    seed = (seed * 1664525 + 1013904223) | 0;
    return seed;
  }

  for (let ti = 0; ti < PIECE_TYPE_ORDER.length; ti++) {
    const colorArray: number[][][] = [];
    for (let ci = 0; ci < PIECE_COLOR_ORDER.length; ci++) {
      const rowArray: number[][] = [];
      for (let r = 0; r < 10; r++) {
        const colArray: number[] = [];
        for (let c = 0; c < 9; c++) {
          colArray.push(nextRandom());
        }
        rowArray.push(colArray);
      }
      colorArray.push(rowArray);
    }
    zobristTable.push(colorArray);
  }
}

/** 模块加载时初始化 Zobrist 表 */
initZobrist();

/**
 * 计算当前棋盘的 Zobrist 哈希值（仅异或，无增量更新）。
 */
function computeZobrist(board: Board): number {
  let hash = 0;
  for (let row = 0; row < 10; row++) {
    for (let col = 0; col < 9; col++) {
      const piece = board[row][col];
      if (piece) {
        const ti = PIECE_TYPE_ORDER.indexOf(piece.type);
        const ci = PIECE_COLOR_ORDER.indexOf(piece.color);
        if (ti >= 0 && ci >= 0) {
          hash ^= zobristTable[ti][ci][row][col];
        }
      }
    }
  }
  return hash;
}

// ============================================================================
// 辅助函数
// ============================================================================

/** 两个走法是否完全相同 */
function isSameMove(a: Move, b: Move): boolean {
  return (
    a.from.row === b.from.row &&
    a.from.col === b.from.col &&
    a.to.row === b.to.row &&
    a.to.col === b.to.col
  );
}

/** 更新杀手走法列表（保留最多 2 个，最新放在第 0 位） */
function updateKillerMoves(
  killers: Move[][],
  ply: number,
  move: Move,
): void {
  // 确保数组存在
  if (!killers[ply]) {
    killers[ply] = [];
  }

  const current = killers[ply];

  // 去重：如果已包含相同走法，去掉旧的
  const filtered = current.filter((m) => !isSameMove(m, move));
  // 新 move 放最前
  filtered.unshift(move);
  // 保留前 2 个
  killers[ply] = filtered.slice(0, 2);
}

// ============================================================================
// 静态搜索（Quiescence Search）
// ============================================================================

/**
 * 静态搜索：只搜索吃子走法，避免地平线效应。
 *
 * 在不搜索更深层的情况下，确保搜索停止时的局面是"安静"的
 * （即没有悬而未决的吃子交换可以大幅改变评估）。
 *
 * @returns alpha — 静态局面的评估上界
 */
function quiescenceSearch(
  board: Board,
  alpha: number,
  beta: number,
  currentPlayer: PieceColor,
  startTime: number,
  timeLimitMs: number,
): number {
  // 超时检查
  if (Date.now() - startTime > timeLimitMs) {
    return evaluate(board, currentPlayer);
  }

  // 静止评估（stand pat）
  const standPat = evaluate(board, currentPlayer);
  if (standPat >= beta) {
    return beta;
  }
  if (standPat > alpha) {
    alpha = standPat;
  }

  // 生成所有走法，只保留吃子走法
  const allMoves = generateAllMoves(board, currentPlayer);
  const captureMoves = allMoves.filter(
    (m) => board[m.to.row]?.[m.to.col] !== null,
  );

  // 按 MVV-LVA 排序吃子走法
  const orderedCaptures = orderMoves(captureMoves, board);

  const opponent: PieceColor = currentPlayer === 'red' ? 'black' : 'red';

  for (const move of orderedCaptures) {
    const result = makeMove(board, move.from, move.to);

    // 递归调用（从对手视角），分数取反
    const score = -quiescenceSearch(
      result.newBoard,
      -beta,
      -alpha,
      opponent,
      startTime,
      timeLimitMs,
    );

    if (score >= beta) {
      return beta;
    }
    if (score > alpha) {
      alpha = score;
    }
  }

  return alpha;
}

// ============================================================================
// Alpha-Beta 递归搜索
// ============================================================================

/**
 * Alpha-Beta 带剪枝的递归搜索。
 *
 * @param board       当前棋盘
 * @param depth       剩余搜索深度
 * @param alpha       alpha 值（下界）
 * @param beta        beta 值（上界）
 * @param currentPlayer 当前走棋方
 * @param aiColor     AI 的执子颜色（用于计数器等）
 * @param tt          置换表
 * @param killers     杀手走法表
 * @param historyTable 历史启发表
 * @param ply         当前搜索层数（从根节点算起）
 * @param startTime   搜索开始时间戳
 * @param timeLimitMs 时间限制（毫秒）
 * @param nodesRef    累计搜索节点数（可变引用，用于统计）
 * @returns 从 currentPlayer 视角的评估分
 */
function alphaBeta(
  board: Board,
  depth: number,
  alpha: number,
  beta: number,
  currentPlayer: PieceColor,
  _aiColor: PieceColor,
  tt: Map<number, TTEntry>,
  killers: Move[][],
  historyTable: number[][][][],
  ply: number,
  startTime: number,
  timeLimitMs: number,
  nodesRef: { count: number },
): number {
  // 超时检查
  if (Date.now() - startTime > timeLimitMs) {
    return 0;
  }

  // 叶子节点 — 进入静态搜索
  if (depth === 0) {
    nodesRef.count++;
    return quiescenceSearch(
      board,
      alpha,
      beta,
      currentPlayer,
      startTime,
      timeLimitMs,
    );
  }

  // 置换表查找
  const zobristHash = computeZobrist(board);
  const ttEntry = tt.get(zobristHash);

  if (ttEntry && ttEntry.depth >= depth) {
    if (ttEntry.flag === 0) {
      // EXACT
      return ttEntry.score;
    }
    if (ttEntry.flag === 1) {
      // LOWER_BOUND
      alpha = Math.max(alpha, ttEntry.score);
    }
    if (ttEntry.flag === 2) {
      // UPPER_BOUND
      beta = Math.min(beta, ttEntry.score);
    }
    if (alpha >= beta) {
      return ttEntry.score;
    }
  }

  // 生成所有合法走法
  const moves = generateAllMoves(board, currentPlayer);

  // 无合法走法 → 将死或困毙
  if (moves.length === 0) {
    if (isCheck(board, currentPlayer)) {
      // 被将死 — 返回负大将死分，加上 ply 让引擎偏好延迟将死
      return -(MATE_SCORE - ply);
    }
    // 困毙 → 0 分（中国象棋困毙算输，但 evaluate 本身会大幅偏斜，
    // 这里返回 0 让父节点通过正常搜索路径发现困毙方的劣势）
    return 0;
  }

  // 走法排序（杀手 + 历史启发）
  const killerList = killers[ply] ?? [];
  const orderedMoves = orderMoves(moves, board, killerList, historyTable);

  // 如果置换表中有最佳走法，提到最前面
  if (ttEntry?.bestMove) {
    const ttMove = ttEntry.bestMove;
    // 把 TT 最佳走法从列表中移除并插入最前
    const ttIndex = orderedMoves.findIndex((m) => isSameMove(m, ttMove));
    if (ttIndex > 0) {
      const [extracted] = orderedMoves.splice(ttIndex, 1);
      orderedMoves.unshift(extracted);
    }
  }

  const alphaOrig = alpha;
  let bestMove: Move | null = null;
  let bestScore = -Infinity;

  const opponent: PieceColor = currentPlayer === 'red' ? 'black' : 'red';

  for (const move of orderedMoves) {
    // 超时检查
    if (Date.now() - startTime > timeLimitMs) {
      break;
    }

    const result = makeMove(board, move.from, move.to);
    nodesRef.count++;

    // Negamax 递归：从对手视角，分数取反
    const score = -alphaBeta(
      result.newBoard,
      depth - 1,
      -beta,
      -alpha,
      opponent,
      _aiColor,
      tt,
      killers,
      historyTable,
      ply + 1,
      startTime,
      timeLimitMs,
      nodesRef,
    );

    if (score > bestScore) {
      bestScore = score;
      bestMove = move;
    }

    alpha = Math.max(alpha, score);

    if (alpha >= beta) {
      // Beta 截断
      // 只有安静走法（无吃子）才记录为杀手走法
      if (!result.captured) {
        updateKillerMoves(killers, ply, move);

        // 更新历史表：深度平方加分
        const fr = move.from.row;
        const fc = move.from.col;
        const tr = move.to.row;
        const tc = move.to.col;
        if (
          historyTable[fr]?.[fc]?.[tr]?.[tc] !== undefined
        ) {
          historyTable[fr][fc][tr][tc] += depth * depth;
        }
      }
      break;
    }
  }

  // 存储到置换表
  let flag: number;
  if (bestScore <= alphaOrig) {
    flag = 2; // UPPER_BOUND
  } else if (bestScore >= beta) {
    flag = 1; // LOWER_BOUND
  } else {
    flag = 0; // EXACT
  }

  // 不覆盖更深的条目
  if (!ttEntry || depth >= ttEntry.depth) {
    tt.set(zobristHash, { depth, score: bestScore, flag, bestMove });
  }

  return bestScore;
}

// ============================================================================
// 公开入口：迭代加深搜索
// ============================================================================

/**
 * 搜索 AI 在当前局面下的最佳走法。
 *
 * 使用迭代加深 + Alpha-Beta：
 * - 从 depth=1 开始逐层加深到 maxDepth
 * - 每层结果的最佳走法作为下一层的最优先走法
 * - 超时立即返回当前最佳结果
 *
 * @param board       当前棋盘
 * @param aiColor     AI 执子颜色
 * @param maxDepth    最大搜索深度（默认 4）
 * @param timeLimitMs 时间限制，毫秒（默认 3000）
 * @returns 搜索结果（最佳走法 + 评估分 + 统计信息）
 */
export function searchBestMove(
  board: Board,
  aiColor: PieceColor,
  maxDepth: number = 4,
  timeLimitMs: number = 3000,
): SearchResult {
  const startTime = Date.now();
  const nodesRef = { count: 0 };

  // 1. 生成 AI 的所有合法走法
  let moves = generateAllMoves(board, aiColor);

  // 无合法走法 — 游戏结束
  if (moves.length === 0) {
    return {
      move: null,
      score: 0,
      depth: 0,
      nodesSearched: 0,
      timeMs: 0,
    };
  }

  // 只有一个走法 — 直接返回，不用搜索
  if (moves.length === 1) {
    return {
      move: moves[0],
      score: 0,
      depth: 0,
      nodesSearched: 0,
      timeMs: Date.now() - startTime,
    };
  }

  // 2. 初始化数据结构
  const transpositionTable = new Map<number, TTEntry>();
  const killerMoves: Move[][] = new Array(maxDepth + 2);
  for (let i = 0; i < killerMoves.length; i++) {
    killerMoves[i] = [];
  }

  // 历史启发表 [fromRow][fromCol][toRow][toCol]
  const historyTable: number[][][][] = [];
  for (let fr = 0; fr < 10; fr++) {
    const row1: number[][][] = [];
    for (let fc = 0; fc < 9; fc++) {
      const row2: number[][] = [];
      for (let tr = 0; tr < 10; tr++) {
        const row3: number[] = [];
        for (let tc = 0; tc < 9; tc++) {
          row3.push(0);
        }
        row2.push(row3);
      }
      row1.push(row2);
    }
    historyTable.push(row1);
  }

  // 初始走法排序（MVV-LVA）
  moves = orderMoves(moves, board);

  // 3. 迭代加深
  let bestMove: Move = moves[0];
  let bestScore = 0;
  let actualDepth = 0;

  const opponent: PieceColor = aiColor === 'red' ? 'black' : 'red';

  for (let depth = 1; depth <= maxDepth; depth++) {
    // 超时检查
    if (Date.now() - startTime > timeLimitMs) {
      break;
    }

    let currentBestMove = moves[0];
    let alpha = -Infinity;
    let beta = Infinity;

    for (const move of moves) {
      // 每步之前也检查超时
      if (Date.now() - startTime > timeLimitMs) {
        break;
      }

      // 执行走法获取新棋盘
      const result = makeMove(board, move.from, move.to);

      // Negamax 递归
      const score = -alphaBeta(
        result.newBoard,
        depth - 1,
        -beta,
        -alpha,
        opponent,
        aiColor,
        transpositionTable,
        killerMoves,
        historyTable,
        1, // ply
        startTime,
        timeLimitMs,
        nodesRef,
      );

      if (score > alpha) {
        alpha = score;
        currentBestMove = move;
      }
    }

    // 如果本层完整完成（未超时），更新最佳走法
    if (Date.now() - startTime <= timeLimitMs) {
      bestMove = currentBestMove;
      bestScore = alpha;
      actualDepth = depth;

      // 将最佳走法提到最前，供下一层迭代使用
      moves = [
        currentBestMove,
        ...moves.filter((m) => !isSameMove(m, currentBestMove)),
      ];
    }
  }

  return {
    move: bestMove,
    score: bestScore,
    depth: actualDepth,
    nodesSearched: nodesRef.count,
    timeMs: Date.now() - startTime,
  };
}
