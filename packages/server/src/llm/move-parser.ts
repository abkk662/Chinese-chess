import type { Move, Board } from '@chess/shared';

// ============================================================================
// UCCI 列字母常量（a=0, b=1, ..., i=8）
// ============================================================================

const COL_LETTERS = 'abcdefghi';

/** UCCI 列字母 → 列索引 */
function colLetterToIndex(ch: string): number {
  return COL_LETTERS.indexOf(ch);
}

// ============================================================================
// 解析结果类型
// ============================================================================

export type ParseResult =
  | { success: true; move: Move }
  | { success: false; error: string };

// ============================================================================
// 预处理
// ============================================================================

/**
 * 预处理 LLM 原始输出：
 * 1. 去除首尾空白
 * 2. 去除 Markdown 代码块标记（``` 和 可选的 ```语言标记）
 * 3. 压缩多余空白为单个空格
 */
function preprocess(rawText: string): string {
  let text = rawText.trim();

  // 去除 Markdown 代码块标记
  // 情况 1：多行代码块 ```\n...\n```
  // 匹配开头的 ```（不可有字母数字紧跟其后）或 ```语言名（如 ```uci）
  text = text.replace(/^```\s*\n?/, '');
  // 匹配结尾的 ```
  text = text.replace(/\n?```\s*$/, '');

  // 情况 2：行内代码块 ```UCCI```（LLM 也可能这样输出）
  // 此时开头和结尾的 ``` 包裹着内容（没有换行）
  text = text.replace(/^```\s*/, '');
  text = text.replace(/\s*```$/, '');

  // 压缩多余空白为单个空格
  text = text.replace(/\s+/g, ' ');

  return text.trim();
}

// ============================================================================
// 各解析策略
// ============================================================================

/**
 * 策略 1：精确 UCCI 格式 — 整个文本就是 4 字符坐标串
 * 正则：/^([a-i])(\d)([a-i])(\d)$/
 */
function tryExactUcci(text: string): { fromCol: number; fromRow: number; toCol: number; toRow: number } | null {
  const match = text.match(/^([a-i])(\d)([a-i])(\d)$/);
  if (!match) return null;

  const fromCol = colLetterToIndex(match[1]);
  const fromRow = parseInt(match[2], 10);
  const toCol = colLetterToIndex(match[3]);
  const toRow = parseInt(match[4], 10);

  return { fromCol, fromRow, toCol, toRow };
}

/**
 * 策略 2：嵌入文本中的 UCCI — 从任意文本中提取第一个 [a-i][0-9][a-i][0-9] 模式
 */
function tryEmbeddedUcci(text: string): { fromCol: number; fromRow: number; toCol: number; toRow: number } | null {
  const match = text.match(/([a-i])(\d)([a-i])(\d)/);
  if (!match) return null;

  const fromCol = colLetterToIndex(match[1]);
  const fromRow = parseInt(match[2], 10);
  const toCol = colLetterToIndex(match[3]);
  const toRow = parseInt(match[4], 10);

  return { fromCol, fromRow, toCol, toRow };
}

/**
 * 策略 3：JSON 格式兜底 — 尝试 JSON.parse 提取 {from, to} 对象
 * 例：{"from":{"col":1,"row":9},"to":{"col":2,"row":7}}
 */
function tryJsonFormat(
  text: string,
): { fromCol: number; fromRow: number; toCol: number; toRow: number } | null {
  try {
    const obj = JSON.parse(text);

    if (obj && typeof obj === 'object' && obj.from && obj.to) {
      const fromCol = typeof obj.from.col === 'number' ? obj.from.col : NaN;
      const fromRow = typeof obj.from.row === 'number' ? obj.from.row : NaN;
      const toCol = typeof obj.to.col === 'number' ? obj.to.col : NaN;
      const toRow = typeof obj.to.row === 'number' ? obj.to.row : NaN;

      if (
        !isNaN(fromCol) && !isNaN(fromRow) &&
        !isNaN(toCol) && !isNaN(toRow)
      ) {
        return { fromCol, fromRow, toCol, toRow };
      }
    }
  } catch {
    // JSON 解析失败，忽略
  }

  return null;
}

// ============================================================================
// 坐标校验
// ============================================================================

/**
 * 校验坐标是否在棋盘范围内。
 * row: 0-9, col: 0-8
 */
function isValidCoord(col: number, row: number): boolean {
  return col >= 0 && col <= 8 && row >= 0 && row <= 9;
}

/**
 * 校验解析出的坐标并对齐到行列。
 * 任务说明要求："UCCI 行数字 → row 数字: 0-9 直接映射（0=黑方底线）"
 *
 * 注意：如果 LLM 返回的数字需要翻转（例如从红方视角 0=红方底线），
 * 这里不做翻转，保持直接映射。
 */
function validateCoords(
  fromCol: number,
  fromRow: number,
  toCol: number,
  toRow: number,
): string | null {
  if (!isValidCoord(fromCol, fromRow)) {
    return `from 坐标越界：(col=${fromCol}, row=${fromRow})`;
  }
  if (!isValidCoord(toCol, toRow)) {
    return `to 坐标越界：(col=${toCol}, row=${toRow})`;
  }
  return null;
}

// ============================================================================
// 主解析函数
// ============================================================================

/**
 * 从 LLM 原始文本中解析出走法。
 *
 * 支持三种输入格式（按优先级尝试）：
 * 1. 精确 UCCI 坐标串：如 "b2e2"（4 个字符，列+行+列+行）
 * 2. 嵌入文本中的 UCCI：从任意文本中提取第一个 [a-i][0-9][a-i][0-9] 模式
 * 3. JSON 格式兜底：{"from":{"row":9,"col":1},"to":{"row":7,"col":2}}
 *
 * 容错处理：
 * - 去除首尾空白和 Markdown 代码块标记（``` 包裹）
 * - 压缩多余空白
 *
 * @param rawText   LLM 返回的原始文本
 * @param board     当前棋盘（用于补充 piece 和 captured 信息）
 * @returns 解析结果，成功时 move.piece 和 move.captured 已从 board 补齐
 */
export function parseMove(rawText: string, board: Board): ParseResult {
  const text = preprocess(rawText);

  if (!text) {
    return { success: false, error: 'LLM 输出为空' };
  }

  // 按优先级依次尝试三种策略
  let coords = tryExactUcci(text) ?? tryEmbeddedUcci(text) ?? tryJsonFormat(text);

  if (!coords) {
    const snippet = rawText.length > 100 ? rawText.slice(0, 100) + '…' : rawText;
    return { success: false, error: `无法从 LLM 输出中解析走法：${snippet}` };
  }

  const { fromCol, fromRow, toCol, toRow } = coords;

  // 边界检查
  const coordError = validateCoords(fromCol, fromRow, toCol, toRow);
  if (coordError) {
    return { success: false, error: coordError };
  }

  // 检查 board 是否合法（防御性）
  if (!board || !Array.isArray(board) || board.length !== 10) {
    return { success: false, error: '棋盘数据无效' };
  }

  // 检查 from 位置是否有棋子
  const fromPiece = board[fromRow]?.[fromCol];
  if (!fromPiece) {
    return {
      success: false,
      error: `from 位置 (col=${fromCol}, row=${fromRow}) 没有棋子`,
    };
  }

  // 检查 to 位置是否有被吃棋子
  const toPiece = board[toRow]?.[toCol];

  return {
    success: true,
    move: {
      from: { col: fromCol, row: fromRow },
      to: { col: toCol, row: toRow },
      piece: fromPiece.type,
      ...(toPiece ? { captured: toPiece.type } : {}),
    },
  };
}
