import { Router, type IRouter } from 'express';
import {
  PositionSchema,
  INITIAL_BOARD,
  BOARD_ROWS,
  BOARD_COLS,
  PIECE_NAMES,
} from '@chess/shared';

const router: IRouter = Router();

// GET /api/health
router.get('/', (_req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
  });
});

// GET /api/health/validate — 前后端类型互通验证
router.get('/validate', (_req, res) => {
  const positionValid = PositionSchema.safeParse({ row: 0, col: 0 }).success;
  const positionInvalid = PositionSchema.safeParse({ row: 10, col: -1 }).success;

  res.json({
    status: 'ok',
    validation: {
      positionValid,
      positionInvalid,
      boardRows: INITIAL_BOARD.length,
      boardCols: INITIAL_BOARD[0]?.length ?? 0,
      redKing: PIECE_NAMES.red.king,
      boardRowsConst: BOARD_ROWS,
      boardColsConst: BOARD_COLS,
    },
  });
});

export const healthRouter = router;
