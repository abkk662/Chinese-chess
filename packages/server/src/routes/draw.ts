import { Router, type IRouter, type Request, type Response } from 'express';
import type {
  DrawOfferRequest,
  DrawOfferResponse,
  PieceColor,
  ApiError,
} from '@chess/shared';
import { getGame } from '../store/game-store.js';
import { searchBestMove } from '../engine/index.js';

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

// ============================================================================
// 路由
// ============================================================================

const router: IRouter = Router();

// ============================================================================
// POST /api/game/draw — 求和
// ============================================================================
router.post('/draw', (req: Request, res: Response) => {
  try {
    const { gameId } = req.body as DrawOfferRequest;

    // 1. 校验 gameId
    if (!gameId) {
      return errorResponse(res, 400, 'ILLEGAL_FORMAT', '缺少 gameId');
    }

    // 2. 查找对局
    const session = getGame(gameId);
    if (!session) {
      return errorResponse(res, 404, 'GAME_NOT_FOUND', '对局不存在或已过期');
    }

    // 3. 检查游戏是否已结束
    if (session.gameStatus !== 'playing') {
      return errorResponse(res, 400, 'GAME_OVER', '对局已结束，无法求和');
    }

    // 4. 浅搜索获取局面评估（AI 视角）
    const aiColor: PieceColor = session.userSide === 'red' ? 'black' : 'red';
    const searchResult = searchBestMove(
      session.board,
      aiColor,
      2,       // 浅搜索 depth=2
      500,     // timeLimit=500ms
    );

    const evalScore = searchResult.score;

    // 5. 求和判定：|evalScore| < 50 厘兵 → 接受，否则拒绝
    const DRAW_THRESHOLD = 50;

    if (Math.abs(evalScore) < DRAW_THRESHOLD) {
      // 局面接近均势 → 接受求和
      session.gameStatus = 'draw';

      const response: DrawOfferResponse = {
        success: true,
        accepted: true,
        evalScore,
        gameStatus: 'draw',
      };

      return res.json(response);
    }

    // 局面有明显优势方 → 拒绝求和
    const reason =
      evalScore > 0
        ? 'AI 认为当前局面己方占优，拒绝求和'
        : evalScore < 0
          ? 'AI 认为当前局面对方占优，拒绝求和'
          : 'AI 认为局势不明朗，拒绝求和';

    const response: DrawOfferResponse = {
      success: true,
      accepted: false,
      reason,
      evalScore,
    };

    return res.json(response);
  } catch (err) {
    console.error('[POST /api/game/draw] 内部错误:', err);
    return errorResponse(res, 500, 'INTERNAL_ERROR', '服务器内部错误');
  }
});

export const drawRouter = router;
