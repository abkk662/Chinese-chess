/**
 * move-parser 单元测试
 *
 * 运行方式：cd packages/server && npx tsx src/llm/move-parser.test.ts
 */
import { parseMove } from './move-parser';
import { INITIAL_BOARD } from '@chess/shared';
import type { Board } from '@chess/shared';

// ============================================================================
// 测试辅助
// ============================================================================

let passed = 0;
let failed = 0;

function test(name: string, fn: () => void): void {
  try {
    fn();
    passed++;
    console.log(`  ✓ ${name}`);
  } catch (e) {
    failed++;
    console.log(`  ✗ ${name}`);
    console.error(`    ${(e as Error).message}`);
  }
}

function assert(condition: boolean, msg?: string): void {
  if (!condition) throw new Error(msg ?? '断言失败');
}

// ============================================================================
// 测试用例
// ============================================================================

// 使用初始棋盘，这样 from 位置都有棋子
const board: Board = INITIAL_BOARD;

// 场景 1: 标准 UCCI 格式
console.log('\n场景 1: 标准 UCCI 格式');
test('b2e2 → from {row:2, col:1}, to {row:2, col:4}', () => {
  const r = parseMove('b2e2', board);
  assert(r.success === true, '应成功解析');
  if (r.success) {
    assert(r.move.from.col === 1, `from.col 应为 1，实际 ${r.move.from.col}`);
    assert(r.move.from.row === 2, `from.row 应为 2，实际 ${r.move.from.row}`);
    assert(r.move.to.col === 4, `to.col 应为 4，实际 ${r.move.to.col}`);
    assert(r.move.to.row === 2, `to.row 应为 2，实际 ${r.move.to.row}`);
    // board[2][1] 是黑炮，piece 应为 'cannon'
    assert(r.move.piece === 'cannon', `piece 应为 cannon，实际 ${r.move.piece}`);
    // board[2][4] 是空，captured 应为 undefined
    assert(r.move.captured === undefined, `captured 应为 undefined，实际 ${r.move.captured}`);
  }
});

// 场景 2: Markdown 代码块包裹
console.log('\n场景 2: Markdown 代码块包裹');
test('```b7c7``` → 正确解析', () => {
  const r = parseMove('```b7c7```', board);
  assert(r.success === true, '应成功解析');
  if (r.success) {
    assert(r.move.from.col === 1, `from.col 应为 1，实际 ${r.move.from.col}`);
    assert(r.move.from.row === 7, `from.row 应为 7，实际 ${r.move.from.row}`);
    assert(r.move.to.col === 2, `to.col 应为 2，实际 ${r.move.to.col}`);
    assert(r.move.to.row === 7, `to.row 应为 7，实际 ${r.move.to.row}`);
    // board[7][1] 是红炮，piece 应为 'cannon'
    assert(r.move.piece === 'cannon', `piece 应为 cannon，实际 ${r.move.piece}`);
  }
});

// 场景 2b: Markdown 带语言标记
test('```uci\nb7c7\n``` → 正确解析', () => {
  const r = parseMove('```uci\nb7c7\n```', board);
  assert(r.success === true, '应成功解析');
  if (r.success) {
    assert(r.move.from.col === 1);
    assert(r.move.from.row === 7);
    assert(r.move.to.col === 2);
    assert(r.move.to.row === 7);
  }
});

// 场景 3: 嵌入文本中的 UCCI
console.log('\n场景 3: 嵌入文本中的 UCCI');
test('"我认为最佳走法是b2e2，可以吃车" → 提取 b2e2', () => {
  const r = parseMove('我认为最佳走法是b2e2，可以吃车', board);
  assert(r.success === true, '应成功解析');
  if (r.success) {
    assert(r.move.from.col === 1);
    assert(r.move.from.row === 2);
    assert(r.move.to.col === 4);
    assert(r.move.to.row === 2);
  }
});

// 场景 4: JSON 格式
console.log('\n场景 4: JSON 格式兜底');
test('{"from":{"row":9,"col":1},"to":{"row":7,"col":2}} → 正确解析', () => {
  const r = parseMove('{"from":{"row":9,"col":1},"to":{"row":7,"col":2}}', board);
  assert(r.success === true, '应成功解析');
  if (r.success) {
    assert(r.move.from.col === 1);
    assert(r.move.from.row === 9);
    assert(r.move.to.col === 2);
    assert(r.move.to.row === 7);
    // board[9][1] 是红马，piece 应为 'horse'
    assert(r.move.piece === 'horse', `piece 应为 horse，实际 ${r.move.piece}`);
    // board[7][2] 是空
    assert(r.move.captured === undefined, `captured 应为 undefined`);
  }
});

// 场景 5: 垃圾输入
console.log('\n场景 5: 垃圾输入');
test('"invalid text" → success: false', () => {
  const r = parseMove('invalid text', board);
  assert(r.success === false, '应解析失败');
  if (!r.success) {
    assert(r.error.includes('无法从 LLM 输出中解析走法'), `错误信息应包含提示语，实际：${r.error}`);
  }
});

// 场景 6: 超出范围的列字母
console.log('\n场景 6: 超出范围');
test('"z9z9" → success: false（z 不是 a-i）', () => {
  const r = parseMove('z9z9', board);
  assert(r.success === false, '应解析失败');
  if (!r.success) {
    assert(r.error.includes('无法从 LLM 输出中解析走法'), `应提示无法解析，实际：${r.error}`);
  }
});

// 场景 7: from 位置无棋子
console.log('\n场景 7: from 位置无棋子');
test('"b1e1" (src row1=空行) → success: false（from 位置无棋子）', () => {
  const r = parseMove('b1e1', board);
  assert(r.success === false, '应解析失败');
  if (!r.success) {
    assert(r.error.includes('没有棋子'), `应提示没有棋子，实际：${r.error}`);
  }
});

// 场景 8: 马开局 b9→c7（额外验证）
console.log('\n场景 8: 开局红马 b9→c7');
test('"b9c7" → piece 补齐为 horse', () => {
  const r = parseMove('b9c7', board);
  assert(r.success === true, '应成功解析');
  if (r.success) {
    assert(r.move.piece === 'horse', `piece 应为 horse，实际 ${r.move.piece}`);
    assert(r.move.from.col === 1);
    assert(r.move.from.row === 9);
    assert(r.move.to.col === 2);
    assert(r.move.to.row === 7);
    // board[7][2] 是空
    assert(r.move.captured === undefined);
  }
});

// 场景 9: 有吃子的走法 — 需要构造一个简单棋盘
console.log('\n场景 9: 吃子走法 captured 补齐');
test('黑炮 (row2,col1) 吃红马 → captured 补齐为 horse', () => {
  // 构造一个简化棋盘：row2,col4 放红马，row2,col1 放黑炮
  const testBoard: Board = [
    // row 0 空
    [null, null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null, null],
    // row 2: col1=黑炮, col4=红马
    [null, { type: 'cannon', color: 'black' }, null, null, { type: 'horse', color: 'red' }, null, null, null, null],
    [null, null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null, null],
    [null, null, null, null, null, null, null, null, null],
  ];
  const r = parseMove('b2e2', testBoard);
  assert(r.success === true, '应成功解析');
  if (r.success) {
    assert(r.move.piece === 'cannon', `piece 应为 cannon`);
    assert(r.move.captured === 'horse', `captured 应为 horse，实际 ${r.move.captured}`);
  }
});

// 场景 10: 空字符串
console.log('\n场景 10: 空字符串');
test('空字符串 → success: false', () => {
  const r = parseMove('', board);
  assert(r.success === false, '应解析失败');
  if (!r.success) {
    assert(r.error.includes('LLM 输出为空'), `应提示输出为空，实际：${r.error}`);
  }
});

// 场景 11: 带空白的 UCCI
test('换行包裹 "\\nb2e2\\n" → 正确解析', () => {
  const r = parseMove('\nb2e2\n', board);
  assert(r.success === true, '应成功解析');
  if (r.success) {
    assert(r.move.from.col === 1);
    assert(r.move.from.row === 2);
  }
});

// ============================================================================
// 结果汇总
// ============================================================================

console.log(`\n${'='.repeat(50)}`);
console.log(`测试结果: ${passed} 通过, ${failed} 失败, 共 ${passed + failed} 个`);
console.log(`${'='.repeat(50)}`);

if (failed > 0) {
  process.exit(1);
}
