# 中国象棋人机对弈 Web 应用 — 设计文档

> 日期：2026-06-21
> 状态：已确认

---

## 1. 项目概述

一个中国象棋人机对弈 Web 应用，核心特性：

1. 用户可选择执红或执黑
2. AI 给出当前最优走法
3. 用户可接入自己的大模型 API 提升 AI 棋力
4. 棋盘画面精致（传统木纹风格）
5. 严格遵守中国象棋规则

---

## 2. 技术栈

| 层 | 技术 | 理由 |
|---|---|---|
| **前端框架** | React 18 + TypeScript 5 | 交互密集，生态丰富 |
| **构建工具** | Vite | 秒级 HMR，TS 原生支持 |
| **棋盘渲染** | HTML5 Canvas（Konva.js） | 高性能 2D 渲染，图层管理方便，声明式 API |
| **状态管理** | Zustand | 轻量，TS 友好，无模板代码 |
| **动画** | Framer Motion + CSS Transitions | 棋子移动、吃子特效 |
| **音效** | Howler.js | 跨浏览器音效管理 |
| **样式** | Tailwind CSS | 快速构建精致 UI |
| **后端框架** | Express + TypeScript 5 | 成熟稳定，TS 原生 |
| **象棋引擎** | xiangqi.js（规则）+ 自研搜索层 | 规则完整，搜索可控 |
| **LLM SDK** | OpenAI SDK（兼容多厂商） | 统一接口调用 OpenAI / DeepSeek 等 |
| **数据校验** | Zod | 前后端共享 schema |
| **包管理** | pnpm monorepo | 类型共享干净 |

---

## 3. 项目结构

```
chess/
├── packages/
│   ├── shared/              # 前后端共享类型 & 常量
│   │   ├── types.ts         # GameState, Move, Piece, Position...
│   │   ├── constants.ts     # 初始棋盘、棋子编码
│   │   └── validation.ts    # Zod schemas
│   │
│   ├── client/              # React 前端
│   │   ├── src/
│   │   │   ├── components/  # Board, Panel, Settings...
│   │   │   ├── stores/      # Zustand stores
│   │   │   ├── hooks/       # 自定义 hooks
│   │   │   ├── audio/       # 音效资源
│   │   │   ├── styles/
│   │   │   └── App.tsx
│   │   └── vite.config.ts
│   │
│   └── server/              # Express 后端
│       ├── src/
│       │   ├── engine/      # 象棋引擎封装（alpha-beta 搜索 + 局面评估 + 走法排序）
│       │   ├── llm/         # LLM 适配器（prompt 构建 + 走法解析 + 重试）
│       │   ├── routes/      # API 路由
│       │   └── middleware/
│       └── tsconfig.json
│
└── pnpm-workspace.yaml
```

---

## 4. 架构设计

### 4.1 整体架构（方案 A：全栈一体化）

```
┌─ 前端 (React + TypeScript) ─┐     ┌─ 后端 (Node.js + TypeScript) ──┐
│                              │     │                                │
│  🎨 Canvas 棋盘渲染          │────▶│  🧠 LLM 适配层                 │
│  📝 走法记录面板             │     │     (OpenAI/DeepSeek/...)      │
│  📊 局面评估展示             │     │                                │
│  ⚙️  API 配置面板            │     │  🔍 规则引擎 (校验+走法生成)   │
│  🔊 音效系统                 │     │  📐 局面评估器                  │
│                              │     │  ⚔️ Alpha-Beta 搜索            │
└──────────────────────────────┘     └────────────────────────────────┘
```

- 引擎放后端，保证性能且便于升级
- LLM 通过后端统一代理调用，前端无需处理密钥
- 前后端通过 REST API + SSE（LLM 流式响应）通信
- 前后端共享 TypeScript 类型定义

### 4.2 引擎架构

```
API 路由层
    ↓ 接收棋盘状态 + 走法历史
引擎编排层 (Orchestrator)
    ↓ 根据模式分发
┌───────────────────────────────────────┐
│  LLM 模式          │  纯引擎模式       │
│  ① 局面→FEN串      │  ① alpha-beta     │
│  ② 调用LLM API     │     搜索走法       │
│  ③ 解析走法        │  ② 评估函数排序    │
│  ④ 合法性校验      │  ③ 返回最优走法    │
│  ⑤ 不合法→重试     │                    │
└─────────┬─────────┴───────────────────┘
          ↓
规则引擎 (MoveValidator)
  - 走法生成（7种棋子）
  - 走法合法性检查（别腿/塞象眼/将帅照面/自将）
  - 将军检测 & 应将检查
  - 长将/长捉检测（中国规则）
  - 困毙判定
          ↓
局面评估器 (Evaluator)
  - 子力价值评估
  - 位置分（子力位置表）
  - 灵活度评估
  - 将帅安全评估
```

**LLM 与引擎协作模式**：LLM 直接决策，引擎负责合法性校验。LLM 返回的走法必须通过规则引擎验证，不合法则返回错误信息给 LLM 重试（最多 3 次）。

### 4.3 前端组件树

```
App
├── GameLayout                    # 整体布局容器
│   ├── InfoBar                   # 顶部信息栏
│   │   ├── GameStatus            # 当前局面状态
│   │   └── EvalBar               # 局面评估条
│   │
│   ├── MainArea                  # 核心区域
│   │   ├── BoardCanvas           # 棋盘 (Canvas/Konva 渲染)
│   │   │   ├── BoardBackground   # 木纹底板 + 网格线
│   │   │   ├── PieceLayer        # 棋子渲染层
│   │   │   ├── MoveMarker        # 上一步走法标记
│   │   │   ├── SelectionGlow     # 选中棋子高亮
│   │   │   └── LegalMoveDots     # 合法落子点提示
│   │   │
│   │   └── SidePanel             # 右侧面板
│   │       ├── MoveHistory       # 走法记录
│   │       ├── ActionButtons     # 新局/悔棋/求和/认输/导出
│   │       └── EngineThinking    # AI 思考中动画
│   │
│   ├── SettingsModal             # AI 设置弹窗
│   │   ├── ModeToggle            # 纯引擎 / LLM增强
│   │   ├── ModelSelect           # 模型选择 + 自定义 endpoint
│   │   ├── ApiKeyInput           # API Key 输入
│   │   └── EngineParams          # 搜索深度 / 温度
│   │
│   └── GameOverDialog            # 对局结果弹窗
│
└── AudioManager                  # 音效管理（非视觉组件）
```

### 4.4 状态管理核心结构

```typescript
interface GameStore {
  // 棋盘状态
  board: Piece[][]              // 10×9 棋盘矩阵
  currentPlayer: 'red' | 'black'
  userSide: 'red' | 'black'
  moveHistory: MoveRecord[]

  // 游戏状态
  gameStatus: 'playing' | 'check' | 'checkmate' | 'stalemate' | 'draw'
  selectedPiece: Position | null
  legalMoves: Position[]

  // AI 状态
  aiMode: 'engine' | 'llm'
  isThinking: boolean
  engineEval: number | null

  // 操作
  selectPiece(pos: Position): void
  makeMove(from: Position, to: Position): void
  newGame(userSide: 'red' | 'black'): void
  undoMove(): void
  resign(): void
}
```

---

## 5. API 设计

### 5.1 端点一览

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/game/new` | 开始新对局 |
| POST | `/api/game/move` | 提交走法 + 获取 AI 回应 |
| POST | `/api/game/legal-moves` | 查询某位置棋子的合法走法 |
| GET | `/api/game/state` | 获取完整游戏状态 |
| POST | `/api/game/resign` | 认输 |
| POST | `/api/game/undo` | 悔棋 |
| POST | `/api/ai/mode` | 切换 AI 模式 |
| POST | `/api/llm/configure` | 配置 LLM |
| GET | `/api/llm/test` | 测试 LLM 连接 |
| GET | `/api/llm/stream/:id` | SSE 流 — LLM 思考过程 |

### 5.2 核心数据类型

```typescript
type PieceColor = 'red' | 'black'
type PieceType = 'king' | 'advisor' | 'elephant' | 'horse'
               | 'rook' | 'cannon' | 'pawn'

interface Position {
  row: number  // 0-9
  col: number  // 0-8
}

interface Move {
  from: Position
  to: Position
  piece: PieceType
  captured?: PieceType
}

interface MoveRequest {
  gameId: string
  move: Move
}

interface MoveResponse {
  success: boolean
  aiMove: Move | null
  gameStatus: GameStatus
  evalScore?: number
  thinking?: string
  fen: string
}

type GameStatus = 'playing' | 'red_check' | 'black_check'
                | 'red_win'  | 'black_win' | 'draw'
```

### 5.3 交互时序

```
    前端                         后端                       LLM
     │                            │                          │
     │── POST /api/game/new ────▶│                          │
     │   {userSide: 'red'}       │ 初始化棋盘               │
     │                            │（如果执黑，AI先走）     │
     │◀── 初始状态 ──────────────│                          │
     │                            │                          │
     │  [用户落子]                │                          │
     │── POST /api/game/move ──▶│                          │
     │   {move: ...}             │ ① 合法性校验             │
     │                            │ ② 同步用户走法          │
     │                            │ ③ AI 计算回应           │
     │                            │   纯引擎: alpha-beta     │
     │                            │   或 LLM:               │
     │                            │ ③'──── POST chat ──────▶│
     │                            │ ④'◀───── 走法+解说 ────│
     │                            │ ⑤' 合法性校验           │
     │◀── AI 走法 ───────────────│                          │
```

---

## 6. 分阶段交付计划

每个阶段结束都是**可运行、可测试**的独立里程碑。

### 阶段 0：项目骨架（1-2 天）

**目标**：monorepo 搭好，前后端能跑起来，共享类型生效。

| 任务 | 说明 |
|---|---|
| pnpm monorepo 初始化 | `packages/shared`, `client`, `server` 目录骨架 |
| Vite + React + Tailwind 搭建 | 空白页面跑起来 |
| Express + TS 后端搭建 | `/api/health` 端点可访问 |
| shared 类型定义 | 全部类型、常量、Zod schema 完成 |
| 前后端类型互通 | client import shared types 验证通过 |

**可测试**：前后端分别启动，浏览器能打开空白页面，API 返回 `{status: "ok"}`。

---

### 阶段 1：棋盘 + 规则引擎（3-4 天）

**目标**：棋盘渲染完整 + 本地双人对弈可玩 + 全部规则校验。

| 任务 | 说明 |
|---|---|
| 棋盘渲染（Canvas/Konva） | 木纹底板、网格线、楚河汉界、九宫格 |
| 棋子渲染 | 红黑双方 32 颗棋子，圆润带阴影 |
| 点击选棋 + 合法走法高亮 | 选棋发光，落子点提示圆点 |
| 走子动画 | 缓动移动 + 吃子消失动画 |
| xiangqi.js 集成 | 全部走法合法性校验 |
| 双人模式可玩 | 两人在同一界面轮流走子 |
| 将军/绝杀/困毙检测 | 弹出相应提示 |
| 走法记录面板 | 实时显示棋谱 |

**可测试**：两人在同一浏览器中对弈一局完整象棋，规则完全正确。

---

### 阶段 2：AI 引擎对战（3-4 天）

**目标**：纯引擎模式上线，AI 能独立对弈。

| 任务 | 说明 |
|---|---|
| Alpha-Beta 搜索实现 | 4-6 层深度搜索，迭代加深 |
| 局面评估函数 | 子力 + 位置 + 灵活度评估 |
| 引擎性能优化 | 走法排序、Zobrist 哈希置换表、剪枝 |
| 后端 API 对接引擎 | 用户走棋后 AI 自动回应 |
| 选边功能 | 开局选择执红/执黑 |
| AI 思考状态 UI | "思考中..."加载动画 |
| 局面评估条 | 实时显示评分 |

**可测试**：选择执红，和 AI 下一盘完整对局。AI 走法合法且每步 < 2 秒。

---

### 阶段 3：LLM 集成（2-3 天）

**目标**：用户可配置大模型，AI 走法可由 LLM 增强。

| 任务 | 说明 |
|---|---|
| LLM 适配器 | OpenAI API 兼容格式 |
| 局面→Prompt 生成 | FEN 串 + 结构化描述 |
| 走法解析器 | UCCI 串解析，容错处理 |
| 不合法重试机制 | 最多 3 次，带纠错提示 |
| LLM 配置面板 | API Key / Model / Endpoint / Temperature |
| 模式切换 | 纯引擎 ↔ LLM 增强 |
| SSE 流式展示 | LLM 思考过程实时推送 |
| API Key 加密存储 | 前端加密 + 后端不落盘 |

**可测试**：填入 DeepSeek API Key，切换 LLM 模式，棋力提升且走法风格有差异。

---

### 阶段 4：体验打磨（2-3 天）

**目标**：画面精致、功能完整、体验流畅。

| 任务 | 说明 |
|---|---|
| 木纹质感优化 | 多层渐变纹理、棋盘边框装饰 |
| 棋子质感 | 3D 光泽效果、选中悬停态 |
| 音效集成 | 落子/吃子/将军/胜利音效 |
| 游戏结束弹窗 | 胜负动画 + 再来一局 |
| 悔棋 | 撤销双方各走一步 |
| 求和/认输 | 协议处理 |
| 导出棋谱 | 文本格式棋谱 |
| 移动端适配 | 响应式布局 |
| 性能优化 | Canvas 渲染优化、懒加载 |

**可测试**：全功能可用，桌面端与手机端均可流畅对弈。

---

### 阶段总览

```
阶段 0 ──▶ 阶段 1 ──▶ 阶段 2 ──▶ 阶段 3 ──▶ 阶段 4
(骨架)     (棋盘+规则)  (AI引擎)   (LLM集成)  (体验打磨)
 1-2天      3-4天       3-4天      2-3天      2-3天

总计: 约 11-16 天
```

---

## 7. 关键决策记录

| 决策 | 选择 | 理由 |
|---|---|---|
| 架构模式 | 前后端分离 | 引擎放后端性能好，便于升级 |
| 前端框架 | React + TypeScript | 生态丰富，交互密集场景首选 |
| 后端框架 | Express + TypeScript | 前后端类型共享 |
| 棋盘渲染 | Canvas (Konva.js) | 高性能，声明式图层管理 |
| 象棋引擎 | xiangqi.js + 自研搜索 | 开源规则引擎成熟，搜索层自主可控 |
| LLM 协作 | LLM 直接决策 + 引擎校验 | 保证走法合法，体现 LLM 风格 |
| 视觉风格 | 传统木纹经典风 | 符合中国象棋文化气质 |
| 包管理 | pnpm monorepo | 类型共享干净 |

---

## 8. 功能范围

### 包含
- 本地双人对弈（阶段 1）
- AI 纯引擎对战（阶段 2）
- LLM 增强模式（阶段 3）
- 走法记录面板
- 局面评估展示
- 音效系统
- AI 设置面板
- 悔棋 / 求和 / 认输 / 导出

### 不包含（当前版本）
- 计时器（后续迭代）
- 残局库
- 开局库
- PvP 联机对战
- 用户系统 / 战绩记录

---

## 9. 风险与缓解

| 风险 | 缓解措施 |
|---|---|
| LLM 输出走法格式不稳定 | 多做 few-shot 示例，不合法自动重试 3 次，最终降级到纯引擎 |
| Alpha-Beta 搜索性能不足 | 迭代加深 + 走法排序 + 置换表，6 层以内可控 |
| xiangqi.js 覆盖度不足 | 评估阶段充分测试，必要时 fork 补充长将/长捉规则 |
| Canvas 渲染移动端性能 | Konva.js 已优化图层缓存，按需重绘 |
