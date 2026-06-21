import type { PieceColor, MoveRecord } from '@chess/shared';
import { PIECE_NAMES } from '@chess/shared';

// ============================================================================
// UCCI 坐标工具（内部使用）
// ============================================================================

/** 列字母映射（col 0..8 → a..i） */
const COL_LETTERS = 'abcdefghi';

/**
 * 将 (col, row) 转为 UCCI 坐标字符串，如 col=1,row=7 → "b7"。
 * 约定：row 0=黑方底线，row 9=红方底线。
 */
function toUcciPos(col: number, row: number): string {
  return COL_LETTERS[col] + String(row);
}

/**
 * 将走法记录转为 UCCI 坐标串，如 "b0e2"。
 */
function moveToUcci(mr: MoveRecord): string {
  return toUcciPos(mr.move.from.col, mr.move.from.row) + toUcciPos(mr.move.to.col, mr.move.to.row);
}

// ============================================================================
// 系统提示词
// ============================================================================

/**
 * 构建发送给 LLM 的系统提示词。
 * 包含中国象棋规则要点、UCCI 输出格式要求、few-shot 示例。
 */
export function buildSystemPrompt(): string {
  return `你是一位中国象棋大师，精通开局、中局和残局策略。

## 中国象棋规则要点

棋盘红方在下（row 9），黑方在上（row 0）。你执指定颜色的一方。

### 七种棋子走法规则

1. **車（车/Rook）**：直线行走，横竖不限步数，无子阻挡。
2. **馬（马/Horse）**：走"日"字形，先直走一格再斜走一格。注意**蹩脚**：前进方向第一格有子则不能走。
3. **相/象（Elephant）**：走"田"字形，斜走两格。不能过河。注意**塞眼**：田字中心有子则不能走。
4. **仕/士（Advisor）**：斜走一格，限定在九宫格内（col 3-5，己方半场）。
5. **帅/将（King）**：直走一格，限定在九宫格内。**帅将不能对面**（同列无遮挡）。
6. **炮（Cannon）**：不吃子时直走（同车）；吃子时必须隔一个棋子（炮架）跳过。
7. **兵/卒（Pawn）**：未过河只能向前一步；过河后可向前、左、右各一步，不能后退。

### 特殊规则

- 将军时**必须应将**（解将），不能走出导致己方被将的走法。
- 困毙（无子可走）判负。

## 输出格式

你必须**只输出** UCCI 坐标串，格式：{fromCol}{fromRow}{toCol}{toRow}，共 4 个字符。

- 列字母：a=第0列, b=第1列, ..., i=第8列
- 行数字：0-9，0=黑方底线，9=红方底线
- 示例：b0e2 表示从 (col=1, row=0) 走到 (col=4, row=2)

禁止输出任何额外文字、解释或标点。只输出 4 个字符的 UCCI 串。

## Few-shot 示例

开局第一步（红方），常见的合理走法：
- 馬二进三（红马从 b9 到 c7）：b9c7
- 炮二平五（红炮从 b7 到 e7）：b7e7
- 車一进一（红车从 a9 到 b9）：a9b9
- 兵三进一（红兵从 e6 到 e5）：e6e5

中局走法示例：
- 車吃对方马（从 h4 到 h1）：h4h1
- 炮翻山打車（从 a6 到 a3）：a6a3
- 马跳卧槽（从 d5 到 c7）：d5c7`;
}

// ============================================================================
// 用户提示词（局面描述）
// ============================================================================

/**
 * 构建用户消息（局面描述）。
 * 接受当前棋盘 FEN、走棋方、走法历史，返回中文局面描述。
 *
 * @param fen           当前局面 FEN 串
 * @param currentPlayer 当前走棋方
 * @param moveHistory   走法历史（最多取最近 10 步）
 * @returns 中文局面描述字符串
 */
export function buildUserPrompt(
  fen: string,
  currentPlayer: PieceColor,
  moveHistory: MoveRecord[],
): string {
  const colorLabel = currentPlayer === 'red' ? '红' : '黑';
  const recentHistory = moveHistory.slice(-10); // 最多 10 步

  let prompt = `当前局面 (FEN): ${fen}\n\n`;
  prompt += `你执${colorLabel}方，请给出你的最佳走法。\n`;

  // 走法历史（非空时输出）
  if (recentHistory.length > 0) {
    prompt += `\n最近走法记录：\n`;
    for (let i = 0; i < recentHistory.length; i++) {
      const mr = recentHistory[i];
      // 走法历史中，第 0 条必为红方先行，之后红黑交替
      // 全局索引 = (moveHistory.length - recentHistory.length + i)，用于判定颜色
      const globalIndex = moveHistory.length - recentHistory.length + i;
      const side: PieceColor = globalIndex % 2 === 0 ? 'red' : 'black';
      const sideLabel = side === 'red' ? '红' : '黑';
      const pieceName = PIECE_NAMES[side][mr.move.piece];
      const ucci = moveToUcci(mr);
      const desc =
        `${pieceName}从(col${mr.move.from.col},row${mr.move.from.row})` +
        `到(col${mr.move.to.col},row${mr.move.to.row})`;
      prompt += `${mr.moveNumber}. ${sideLabel}: ${desc} (${ucci})\n`;
    }
  }

  prompt += `\n请输出 UCCI 格式走法：`;
  return prompt;
}

// ============================================================================
// 纠错提示词
// ============================================================================

/**
 * 构建纠错提示（LLM 返回非法走法后使用）。
 *
 * @param invalidMoveText LLM 原始输出
 * @param errorMessage    规则引擎拒绝原因（中文描述）
 * @returns 纠错提示字符串
 */
export function buildCorrectionPrompt(
  invalidMoveText: string,
  errorMessage: string,
): string {
  return (
    `你刚才的输出 "${invalidMoveText}" 不合法：${errorMessage}。` +
    `请重新给出合法走法，只输出 UCCI 坐标串（格式：列字母行数字列字母行数字，如 b2e2）。`
  );
}
