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

// ===== Phase 3: LLM 配置 & AI 模式 =====

/** LLM 配置（前端→后端传递，含 API Key） */
export interface LlmConfig {
  apiBaseUrl: string;     // 如 "https://api.deepseek.com/v1"
  apiKey: string;         // API Key（后端不落盘）
  model: string;          // 如 "deepseek-chat"
  temperature?: number;   // 0-2，默认 0.6
}

/** AI 模式 */
export type AiMode = 'engine' | 'llm';

// ===== 请求 & 响应类型 =====

export interface MoveRequest {
  gameId: string;
  move: Move;
}

export interface MoveResponse {
  success: boolean;
  aiMove: Move | null;
  gameStatus: GameStatus;
  evalScore?: number;
  thinking?: string;       // LLM 思考过程文本
  fen: string;             // 走子后的 FEN 串
  aiMode: AiMode;          // ← 告知前端本次走子用的哪种模式
  fallbackUsed?: boolean;  // ← LLM 失败后是否降级到引擎
}

export interface GameConfig {
  userSide: PieceColor;
  aiMode: AiMode;          // AI 模式：'engine' 或 'llm'
  llmConfig?: LlmConfig;   // LLM 模式时必填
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

// ===== Phase 2: AI 引擎 API 契约类型 =====

/** POST /api/game/new 响应 */
export interface NewGameResponse {
  success: boolean;
  gameId: string;
  board: Board;
  currentPlayer: PieceColor;
  gameStatus: GameStatus;
  aiMove: Move | null;   // 用户执黑时 AI（红方）先行第一步
  fen: string;
}

/** GET /api/game/state 响应 */
export interface GameStateResponse {
  success: boolean;
  gameId: string;
  board: Board;
  currentPlayer: PieceColor;
  gameStatus: GameStatus;
  moveHistory: MoveRecord[];
  userSide: PieceColor;
  aiMode: AiMode;
}

/** POST /api/game/legal-moves 请求 */
export interface LegalMovesRequest {
  gameId: string;
  position: Position;
}

/** POST /api/game/legal-moves 响应 */
export interface LegalMovesResponse {
  success: boolean;
  moves: Position[];
}

/** POST /api/game/undo 请求 */
export interface UndoRequest {
  gameId: string;
}

/** POST /api/game/undo 响应 */
export interface UndoResponse {
  success: boolean;
  board: Board;
  currentPlayer: PieceColor;
  gameStatus: GameStatus;
  lastMove: Move | null;
}

/** POST /api/game/resign 请求 */
export interface ResignRequest {
  gameId: string;
}

/** POST /api/game/resign 响应 */
export interface ResignResponse {
  success: boolean;
  gameStatus: GameStatus;
  winner: PieceColor;
}

// ===== Phase 3: LLM API 契约类型 =====

/** POST /api/llm/test 请求 */
export interface LlmTestRequest {
  apiBaseUrl: string;
  apiKey: string;
  model: string;
}

/** POST /api/llm/test 响应 */
export interface LlmTestResponse {
  success: boolean;
  latencyMs?: number;
  model?: string;
}

/** SSE 事件：LLM 思考流 */
export interface LlmStreamEvent {
  type: 'thinking' | 'move' | 'error' | 'done';
  content?: string;        // thinking 时有内容
  move?: Move;             // move 时有走法
  error?: string;          // error 时有错误描述
}

// ===== Phase 4: 求和协议类型 =====

/** POST /api/game/draw 请求 */
export interface DrawOfferRequest {
  gameId: string;
}

/** POST /api/game/draw 响应 */
export interface DrawOfferResponse {
  success: boolean;
  /** 求和是否被接受 */
  accepted: boolean;
  /** AI 拒绝时的原因描述 */
  reason?: string;
  /** 当前局面评估分数（厘兵） */
  evalScore: number;
  /** 被接受时：新的 gameStatus */
  gameStatus?: GameStatus;
}
