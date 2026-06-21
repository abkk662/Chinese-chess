export type PieceColor = 'red' | 'black';

export type PieceType =
  | 'king'
  | 'advisor'
  | 'elephant'
  | 'horse'
  | 'rook'
  | 'cannon'
  | 'pawn';

export interface Position {
  row: number; // 0-9，0 为黑方底线
  col: number; // 0-8，0 为最左列
}

export interface Piece {
  type: PieceType;
  color: PieceColor;
}

export interface Move {
  from: Position;
  to: Position;
  piece: PieceType;
  captured?: PieceType; // 被吃的棋子类型，移动时不填
}

export type GameStatus =
  | 'playing'
  | 'red_check'
  | 'black_check'
  | 'red_win'
  | 'black_win'
  | 'draw';

export interface MoveRequest {
  gameId: string;
  move: Move;
}

export interface MoveResponse {
  success: boolean;
  aiMove: Move | null;
  gameStatus: GameStatus;
  evalScore?: number;
  thinking?: string; // LLM 思考过程文本
  fen: string; // 走子后的 FEN 串
}

export interface GameConfig {
  userSide: PieceColor;
  aiMode: 'engine' | 'llm';
}

// API 统一错误格式
export interface ApiError {
  success: false;
  error: {
    code: string;
    message: string;
  };
}

export type ErrorCode =
  | 'ILLEGAL_MOVE'
  | 'ILLEGAL_FORMAT'
  | 'NOT_YOUR_TURN'
  | 'GAME_NOT_FOUND'
  | 'LLM_CONFIG_ERROR'
  | 'LLM_API_ERROR'
  | 'LLM_PARSE_ERROR'
  | 'INTERNAL_ERROR';

/** 棋盘矩阵类型别名 */
export type Board = (Piece | null)[][];

/** 走法记录 — 用于棋谱展示和悔棋 */
export interface MoveRecord {
  moveNumber: number;       // 回合数，从 1 开始
  move: Move;               // 走法内容
  fen: string;              // 走子后 FEN 串
  isCheck: boolean;         // 这步是否将军
}
