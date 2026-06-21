import { Router, type IRouter, type Request, type Response } from 'express';
import { GameConfigSchema, MoveRequestSchema } from '@chess/shared';
import type {
  GameConfig,
  MoveRequest,
  Move,
  NewGameResponse,
  MoveResponse,
  GameStateResponse,
  LegalMovesRequest,
  LegalMovesResponse,
  UndoRequest,
  UndoResponse,
  ResignRequest,
  ResignResponse,
  ApiError,
  PieceColor,
  Board,
  MoveRecord,
  GameStatus,
} from '@chess/shared';
import { createGame, getGame, deleteGame, updateGame } from '../store/game-store.js';
import { searchBestMove } from '../engine/index.js';
import { orchestrateLlmMove } from '../llm/llm-orchestrator.js';
import { getSseEmitter } from '../routes/llm.js';
import {
  isMoveLegal,
  makeMove,
  getGameStatus,
  boardToFen,
  getLegalMoves,
  isCheck,
} from '../engine/rule-engine.js';
import { INITIAL_BOARD } from '@chess/shared';
import { ZodError } from 'zod';

// ============================================================================
// 环境变量
// ============================================================================

const ENGINE_SEARCH_DEPTH = parseInt(process.env.ENGINE_SEARCH_DEPTH || '4', 10);
const ENGINE_TIME_LIMIT_MS = parseInt(process.env.ENGINE_TIME_LIMIT_MS || '2000', 10);

// ============================================================================
// 辅助函数
// ============================================================================

/** 返回统一 API 错误 */
function errorResponse(
  res: Response,
  statusCode: number,
  code: string,
  message: string,
): void {
  res.status(statusCode).json({
    success: false,
    error: { code, message },
  } satisfies ApiError);
}

/** 从 Zod 校验错误中提取人类可读信息 */
function formatZodError(err: ZodError): string {
  return err.errors
    .map((e) => `${e.path.join('.')}: ${e.message}`)
    .join('; ');
}

/** 创建走法记录 */
function createMoveRecord(
  move: MoveRecord['move'],
  fen: string,
  board: Board,
  moveHistory: MoveRecord[],
  currentPlayer: PieceColor,
): MoveRecord {
  const opponent: PieceColor = currentPlayer === 'red' ? 'black' : 'red';
  const moveNumber = Math.floor(moveHistory.length / 2) + 1;

  return {
    moveNumber,
    move,
    fen,
    isCheck: isCheck(board, opponent),
  };
}

/** 从 INITIAL_BOARD 重演走法历史，重建棋盘状态 */
function replayHistory(moveHistory: MoveRecord[]): Board {
  let board: Board = INITIAL_BOARD.map((row) =>
    row.map((cell) => (cell ? { ...cell } : null)),
  );

  for (const record of moveHistory) {
    const result = makeMove(board, record.move.from, record.move.to);
    board = result.newBoard;
  }

  return board;
}

// ============================================================================
// 路由
// ============================================================================

const router: IRouter = Router();

// ============================================================================
// POST /api/game/new — 创建新对局
// ============================================================================
router.post('/new', (req: Request, res: Response) => {
  try {
    // 1. 校验请求体
    const parseResult = GameConfigSchema.safeParse(req.body);
    if (!parseResult.success) {
      return errorResponse(
        res,
        400,
        'ILLEGAL_FORMAT',
        `请求格式错误: ${formatZodError(parseResult.error)}`,
      );
    }

    const config: GameConfig = parseResult.data;

    // 2. 创建游戏 session
    const session = createGame(config);
    const aiColor: PieceColor = session.userSide === 'red' ? 'black' : 'red';

    let aiMove: NewGameResponse['aiMove'] = null;

    // 3. 用户执黑时，AI（红方）先行
    if (config.userSide === 'black') {
      const searchResult = searchBestMove(
        session.board,
        'red',
        ENGINE_SEARCH_DEPTH,
        ENGINE_TIME_LIMIT_MS,
      );

      if (searchResult.move) {
        const result = makeMove(session.board, searchResult.move.from, searchResult.move.to);
        session.board = result.newBoard;

        const fen = boardToFen(session.board);
        const moveRecord = createMoveRecord(
          searchResult.move,
          fen,
          session.board,
          session.moveHistory,
          'red',
        );
        session.moveHistory.push(moveRecord);

        // 检查用户（黑方）是否被将军/将死
        const statusAfterAI = getGameStatus(session.board, 'black');
        session.gameStatus = statusAfterAI;

        // 轮到用户（黑方）
        session.currentPlayer = 'black';

        aiMove = searchResult.move;
      }
    }

    // 4. 返回响应
    const fen = boardToFen(session.board);

    const response: NewGameResponse = {
      success: true,
      gameId: session.gameId,
      board: session.board,
      currentPlayer: session.currentPlayer,
      gameStatus: session.gameStatus,
      aiMove,
      fen,
    };

    res.json(response);
  } catch (err) {
    console.error('[POST /api/game/new] 内部错误:', err);
    return errorResponse(res, 500, 'INTERNAL_ERROR', '服务器内部错误');
  }
});

// ============================================================================
// POST /api/game/move — 玩家走棋
// ============================================================================
router.post('/move', async (req: Request, res: Response) => {
  try {
    // 1. 校验请求体
    const parseResult = MoveRequestSchema.safeParse(req.body);
    if (!parseResult.success) {
      return errorResponse(
        res,
        400,
        'ILLEGAL_FORMAT',
        `请求格式错误: ${formatZodError(parseResult.error)}`,
      );
    }

    const { gameId, move } = parseResult.data as MoveRequest;

    // 2. 查找对局
    const session = getGame(gameId);
    if (!session) {
      return errorResponse(res, 404, 'GAME_NOT_FOUND', '对局不存在或已过期');
    }

    // 3. 检查是否轮到玩家
    if (session.currentPlayer !== session.userSide) {
      return errorResponse(res, 403, 'NOT_YOUR_TURN', '对方回合不可走棋');
    }

    // 4. 校验走法合法性
    if (!isMoveLegal(session.board, move.from, move.to)) {
      return errorResponse(
        res,
        400,
        'ILLEGAL_MOVE',
        `走法不合法: ${move.piece} 从 (${move.from.row},${move.from.col}) 到 (${move.to.row},${move.to.col})`,
      );
    }

    // 5. 执行玩家走子
    const userResult = makeMove(session.board, move.from, move.to);
    const newBoard = userResult.newBoard;
    const captured = userResult.captured;

    // 更新走子记录
    const userMove: MoveRecord['move'] = {
      from: move.from,
      to: move.to,
      piece: move.piece,
      captured: captured?.type,
    };

    const fenAfterUser = boardToFen(newBoard);

    // 检查将军状态：走棋后轮到对方（AI），所以检查 AI 是否被将军
    const aiColor: PieceColor = session.userSide === 'red' ? 'black' : 'red';
    const isCheckAfterUser = isCheck(newBoard, aiColor);

    const userRecord = createMoveRecord(userMove, fenAfterUser, newBoard, session.moveHistory, session.currentPlayer);
    // 使用正确的 isCheck — 走子在将军对方时记录
    userRecord.isCheck = isCheckAfterUser;
    session.moveHistory.push(userRecord);
    session.board = newBoard;

    // 6. 检查游戏结束状态（走子后轮到 AI，先检查 AI 是否被将死/困毙）
    const statusAfterUser = getGameStatus(newBoard, aiColor);

    // 如果游戏结束，直接返回
    if (statusAfterUser === 'red_win' || statusAfterUser === 'black_win') {
      session.gameStatus = statusAfterUser;
      session.currentPlayer = aiColor;

      const response: MoveResponse = {
        success: true,
        aiMove: null,
        gameStatus: statusAfterUser,
        evalScore: 0,
        fen: fenAfterUser,
        aiMode: session.aiMode,
      };

      return res.json(response);
    }

    // 7. AI 走棋 — 按模式分发
    let aiMove: Move | null = null;
    let aiScore: number | undefined;
    let thinking: string | undefined;
    let fallbackUsed: boolean | undefined;

    if (session.aiMode === 'llm' && session.llmConfig) {
      // LLM 模式：调用编排器（带重试和降级）
      const emitter = getSseEmitter(gameId);

      const result = await orchestrateLlmMove(
        newBoard,
        aiColor,
        session.moveHistory,
        session.llmConfig,
        (delta) => {
          // SSE: 发送思考过程增量
          emitter?.emit('thinking', { content: delta });
        },
      );

      // 推送最终走法到 SSE
      if (result.move) {
        emitter?.emit('move', { move: result.move });
      }
      emitter?.emit('done', {});

      aiMove = result.move;
      thinking = result.thinking;
      fallbackUsed = result.fallbackUsed;
      if (result.evalScore !== undefined) {
        aiScore = result.evalScore;
      }
    } else {
      // 纯引擎模式（保持现有逻辑）
      const searchResult = searchBestMove(
        newBoard,
        aiColor,
        ENGINE_SEARCH_DEPTH,
        ENGINE_TIME_LIMIT_MS,
      );
      aiMove = searchResult.move;
      aiScore = searchResult.score;
      // fallbackUsed 保持 undefined（JSON 中不会出现）
    }

    if (aiMove) {
      const aiResult = makeMove(newBoard, aiMove.from, aiMove.to);
      const finalBoard = aiResult.newBoard;

      const aiMoveRecord: MoveRecord['move'] = {
        from: aiMove.from,
        to: aiMove.to,
        piece: aiMove.piece,
        captured: aiResult.captured?.type,
      };

      const finalFen = boardToFen(finalBoard);

      // 检查 AI 走子后用户是否被将军
      const isCheckAfterAI = isCheck(finalBoard, session.userSide);

      const aiRecord = createMoveRecord(aiMoveRecord, finalFen, finalBoard, session.moveHistory, aiColor);
      aiRecord.isCheck = isCheckAfterAI;
      session.moveHistory.push(aiRecord);

      // 更新 session
      session.board = finalBoard;

      // 检查游戏状态（AI 走后轮到用户）
      const finalStatus = getGameStatus(finalBoard, session.userSide);
      session.gameStatus = finalStatus;
      session.currentPlayer = session.userSide;

      const response: MoveResponse = {
        success: true,
        aiMove,
        gameStatus: finalStatus,
        evalScore: aiScore,
        fen: finalFen,
        aiMode: session.aiMode,
        thinking,
        fallbackUsed,
      };

      return res.json(response);
    }

    // AI 无合法走法 — 用户赢了
    const winner = session.userSide;
    session.gameStatus = winner === 'red' ? 'red_win' : 'black_win';

    const response: MoveResponse = {
      success: true,
      aiMove: null,
      gameStatus: session.gameStatus,
      evalScore: 0,
      fen: fenAfterUser,
      aiMode: session.aiMode,
      fallbackUsed,
    };

    return res.json(response);
  } catch (err) {
    console.error('[POST /api/game/move] 内部错误:', err);
    return errorResponse(res, 500, 'INTERNAL_ERROR', '服务器内部错误');
  }
});

// ============================================================================
// POST /api/game/legal-moves — 查询某位置的合法走法
// ============================================================================
router.post('/legal-moves', (req: Request, res: Response) => {
  try {
    const { gameId, position } = req.body as LegalMovesRequest;

    if (!gameId) {
      return errorResponse(res, 400, 'ILLEGAL_FORMAT', '缺少 gameId');
    }

    const session = getGame(gameId);
    if (!session) {
      return errorResponse(res, 404, 'GAME_NOT_FOUND', '对局不存在或已过期');
    }

    if (!position || position.row === undefined || position.col === undefined) {
      return errorResponse(res, 400, 'ILLEGAL_FORMAT', '缺少 position 参数');
    }

    const moves = getLegalMoves(session.board, position);

    const response: LegalMovesResponse = {
      success: true,
      moves,
    };

    res.json(response);
  } catch (err) {
    console.error('[POST /api/game/legal-moves] 内部错误:', err);
    return errorResponse(res, 500, 'INTERNAL_ERROR', '服务器内部错误');
  }
});

// ============================================================================
// GET /api/game/state — 查询对局状态
// ============================================================================
router.get('/state', (req: Request, res: Response) => {
  try {
    const gameId = req.query.gameId as string | undefined;

    if (!gameId) {
      return errorResponse(res, 400, 'ILLEGAL_FORMAT', '缺少 gameId 查询参数');
    }

    const session = getGame(gameId);
    if (!session) {
      return errorResponse(res, 404, 'GAME_NOT_FOUND', '对局不存在或已过期');
    }

    const response: GameStateResponse = {
      success: true,
      gameId: session.gameId,
      board: session.board,
      currentPlayer: session.currentPlayer,
      gameStatus: session.gameStatus,
      moveHistory: session.moveHistory,
      userSide: session.userSide,
      aiMode: session.aiMode,
    };

    res.json(response);
  } catch (err) {
    console.error('[GET /api/game/state] 内部错误:', err);
    return errorResponse(res, 500, 'INTERNAL_ERROR', '服务器内部错误');
  }
});

// ============================================================================
// POST /api/game/undo — 悔棋
// ============================================================================
router.post('/undo', (req: Request, res: Response) => {
  try {
    const { gameId } = req.body as UndoRequest;

    if (!gameId) {
      return errorResponse(res, 400, 'ILLEGAL_FORMAT', '缺少 gameId');
    }

    const session = getGame(gameId);
    if (!session) {
      return errorResponse(res, 404, 'GAME_NOT_FOUND', '对局不存在或已过期');
    }

    if (session.moveHistory.length < 2) {
      return errorResponse(res, 400, 'ILLEGAL_FORMAT', '无可悔棋的走法');
    }

    // 移除最后 2 步（用户 + AI）
    session.moveHistory = session.moveHistory.slice(0, -2);

    // 重演剩余历史重建棋盘
    session.board = replayHistory(session.moveHistory);

    // 恢复状态
    session.currentPlayer = session.userSide;
    session.gameStatus = getGameStatus(session.board, session.currentPlayer);

    // 构建 lastMove（悔棋后的最后一步，即棋谱倒数第二步）
    const lastRecord = session.moveHistory.length > 0
      ? session.moveHistory[session.moveHistory.length - 1]
      : null;

    const response: UndoResponse = {
      success: true,
      board: session.board,
      currentPlayer: session.currentPlayer,
      gameStatus: session.gameStatus,
      lastMove: lastRecord ? lastRecord.move : null,
    };

    res.json(response);
  } catch (err) {
    console.error('[POST /api/game/undo] 内部错误:', err);
    return errorResponse(res, 500, 'INTERNAL_ERROR', '服务器内部错误');
  }
});

// ============================================================================
// POST /api/game/resign — 认输
// ============================================================================
router.post('/resign', (req: Request, res: Response) => {
  try {
    const { gameId } = req.body as ResignRequest;

    if (!gameId) {
      return errorResponse(res, 400, 'ILLEGAL_FORMAT', '缺少 gameId');
    }

    const session = getGame(gameId);
    if (!session) {
      return errorResponse(res, 404, 'GAME_NOT_FOUND', '对局不存在或已过期');
    }

    const aiColor: PieceColor = session.userSide === 'red' ? 'black' : 'red';

    // 用户认输 → AI 获胜
    session.gameStatus = aiColor === 'red' ? 'red_win' : 'black_win';

    const response: ResignResponse = {
      success: true,
      gameStatus: session.gameStatus,
      winner: aiColor,
    };

    res.json(response);
  } catch (err) {
    console.error('[POST /api/game/resign] 内部错误:', err);
    return errorResponse(res, 500, 'INTERNAL_ERROR', '服务器内部错误');
  }
});

export const gameRouter = router;
