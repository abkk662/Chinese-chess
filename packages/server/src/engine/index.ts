/**
 * 象棋引擎模块 — 桶导出
 *
 * 导出搜索引擎、评估器、走法排序器和规则引擎的全部公共接口。
 */

// 搜索引擎
export { searchBestMove } from './search';
export type { SearchResult } from './search';

// 评估器
export { evaluate, PIECE_VALUES } from './evaluator';

// 走法排序器
export { orderMoves } from './move-orderer';

// 规则引擎（重新导出，方便外部调用方统一从这个桶导入）
export {
  generateAllMoves,
  getLegalMoves,
  isMoveLegal,
  isCheck,
  isCheckmate,
  isStalemate,
  getGameStatus,
  makeMove,
  boardToFen,
} from './rule-engine';
