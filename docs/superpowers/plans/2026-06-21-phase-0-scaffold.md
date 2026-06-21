# 阶段 0：项目骨架 — 实现计划

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 搭建 pnpm monorepo 骨架：前后端能独立启动，共享类型定义完成且编译通过，`/api/health` 可访问。

**Architecture:** pnpm workspace 管理三个包 — `shared`（类型/常量/校验）、`server`（Express + TS）、`client`（Vite + React + Tailwind）。shared 作为 workspace 依赖被 client 和 server 引用，保证类型唯一真相源。

**Tech Stack:** pnpm (latest), TypeScript 5.x, React 18.x, Vite (latest), Express (latest), Tailwind CSS (latest), Zod (latest)

**Data Flow:** client 通过 `@chess/shared` 引用类型定义 → 编译时 TypeScript 校验类型一致性 → server 同样引用 `@chess/shared` → 前后端共享同一套类型契约。

---

## 文件结构总览

```
chess/
├── pnpm-workspace.yaml              # workspace 包声明
├── package.json                     # 根 package.json（scripts + devDeps）
├── tsconfig.base.json               # 共享 TS 编译配置
├── .gitignore                       # Git 忽略规则
├── .env.example                     # 环境变量模板
├── packages/
│   ├── shared/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   └── src/
│   │       ├── index.ts             # barrel export（re-export 所有类型）
│   │       ├── types.ts             # 核心类型定义
│   │       ├── constants.ts         # 棋盘常量、棋子编码
│   │       └── validation.ts        # Zod schema
│   ├── client/
│   │   ├── package.json
│   │   ├── tsconfig.json
│   │   ├── vite.config.ts
│   │   ├── tailwind.config.js
│   │   ├── postcss.config.js
│   │   ├── index.html
│   │   └── src/
│   │       ├── main.tsx             # React 入口
│   │       ├── App.tsx              # 根组件（阶段 0 仅占位）
│   │       └── index.css            # Tailwind 指令 + 全局样式
│   └── server/
│       ├── package.json
│       ├── tsconfig.json
│       └── src/
│           ├── index.ts             # Express 入口
│           └── routes/
│               └── health.ts        # GET /api/health
```

---

## 任务依赖图

```
Task 1: Monorepo 脚手架              ← 无依赖
Task 2: shared 类型定义              ← 依赖 Task 1
Task 3: Server — Express + TS 后端   ← 依赖 Task 1, Task 2
Task 4: Client — Vite + React 前端   ← 依赖 Task 1, Task 2
Task 5: 前后端类型互通验证            ← 依赖 Task 3, Task 4
```

Task 3 和 Task 4 无相互依赖，可并行执行。

---

### Task 1: Monorepo 脚手架

**Files:**
- Create: `pnpm-workspace.yaml`
- Create: `package.json`
- Create: `tsconfig.base.json`
- Create: `.gitignore`
- Create: `.env.example`

**Interfaces:**

`pnpm-workspace.yaml` 的内容结构：
```yaml
packages:
  - 'packages/*'
```

`package.json` 的脚本接口：
```json
{
  "name": "chinese-chess",
  "private": true,
  "scripts": {
    "dev:client": "pnpm --filter @chess/client dev",
    "dev:server": "pnpm --filter @chess/server dev",
    "build": "pnpm -r build",
    "typecheck": "pnpm -r typecheck"
  }
}
```

`tsconfig.base.json` 的配置结构：
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "bundler",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "forceConsistentCasingInFileNames": true,
    "resolveJsonModule": true,
    "declaration": true,
    "declarationMap": true,
    "sourceMap": true
  }
}
```

**Implementation Notes:**

- 根 `package.json` 的 `devDependencies` 仅包含 `typescript`（>=5.0），其他依赖在各子包中声明
- `pnpm-workspace.yaml` 声明 `packages/*` 为 workspace 成员
- `.gitignore` 需包含：`node_modules/`、`dist/`、`.env`（各子包和根目录）、`*.tsbuildinfo`、IDE 文件（`.vscode/`、`.idea/` 等）
- `.env.example` 按 CLAUDE.md 第 8 节格式填写，四个变量：`PORT=3001`、`LLM_API_BASE_URL=https://api.deepseek.com/v1`、`LLM_DEFAULT_MODEL=deepseek-chat`、`ENGINE_SEARCH_DEPTH=4`
- 子包 package.json 的 `name` 字段遵循 `@chess/<name>` 命名，`version` 统一为 `0.0.1`

**Test Scenarios:**

- `pnpm install` 在根目录执行不报错
- 根目录 `node_modules` 包含 `typescript`

- [ ] **Step 1: 创建 `pnpm-workspace.yaml`** — 声明 `packages/*` 为 workspace
- [ ] **Step 2: 创建根 `package.json`** — 包含 `name: "chinese-chess"`, `private: true`, 以及 dev/build/typecheck 脚本
- [ ] **Step 3: 创建 `tsconfig.base.json`** — 按 Interfaces 中的配置结构编写
- [ ] **Step 4: 创建 `.gitignore`** — 覆盖 `node_modules/`, `dist/`, `.env`, `*.tsbuildinfo`, IDE 文件
- [ ] **Step 5: 创建 `.env.example`** — 四个环境变量及说明
- [ ] **Step 6: 运行 `pnpm install`** — 确认无错误
- [ ] **Step 7: Commit** (`git init && git add -A && git commit -m "chore: 初始化 monorepo 脚手架"`)

---

### Task 2: shared 类型定义

**Files:**
- Create: `packages/shared/package.json`
- Create: `packages/shared/tsconfig.json`
- Create: `packages/shared/src/index.ts`
- Create: `packages/shared/src/types.ts`
- Create: `packages/shared/src/constants.ts`
- Create: `packages/shared/src/validation.ts`

**Interfaces (Tier-Contract — 直接 copy-paste):**

```typescript
// packages/shared/src/types.ts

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
```

```typescript
// packages/shared/src/constants.ts

import type { Piece, PieceColor, PieceType } from './types';

/** 棋盘行数 */
export const BOARD_ROWS = 10;

/** 棋盘列数 */
export const BOARD_COLS = 9;

/** 棋子中文显示名映射 */
export const PIECE_NAMES: Record<PieceColor, Record<PieceType, string>> = {
  red: {
    king: '帅',
    advisor: '仕',
    elephant: '相',
    horse: '馬',
    rook: '車',
    cannon: '炮',
    pawn: '兵',
  },
  black: {
    king: '将',
    advisor: '士',
    elephant: '象',
    horse: '馬',
    rook: '車',
    cannon: '砲',
    pawn: '卒',
  },
};

/** 棋子 FEN 字符映射（大写=红，小写=黑） */
export const PIECE_FEN_CHARS: Record<PieceColor, Record<PieceType, string>> = {
  red: {
    king: 'K',
    advisor: 'A',
    elephant: 'B', // 使用 B 避免与 Advisor 冲突
    horse: 'N',
    rook: 'R',
    cannon: 'C',
    pawn: 'P',
  },
  black: {
    king: 'k',
    advisor: 'a',
    elephant: 'b',
    horse: 'n',
    rook: 'r',
    cannon: 'c',
    pawn: 'p',
  },
};

/** 初始棋盘 FEN 串（标准开局） */
export const INITIAL_FEN = 'rnbakabnr/9/1c5c1/p1p1p1p1p/9/9/P1P1P1P1P/1C5C1/9/RNBAKABNR';

/** 初始棋盘矩阵：10×9，null 表示空位 */
export const INITIAL_BOARD: (Piece | null)[][] = [
  // Row 0: 黑方底线
  [
    { type: 'rook', color: 'black' },
    { type: 'horse', color: 'black' },
    { type: 'elephant', color: 'black' },
    { type: 'advisor', color: 'black' },
    { type: 'king', color: 'black' },
    { type: 'advisor', color: 'black' },
    { type: 'elephant', color: 'black' },
    { type: 'horse', color: 'black' },
    { type: 'rook', color: 'black' },
  ],
  // Row 1: 空行
  [null, null, null, null, null, null, null, null, null],
  // Row 2: 黑炮
  [
    null,
    { type: 'cannon', color: 'black' },
    null,
    null,
    null,
    null,
    null,
    { type: 'cannon', color: 'black' },
    null,
  ],
  // Row 3: 黑卒
  [
    { type: 'pawn', color: 'black' },
    null,
    { type: 'pawn', color: 'black' },
    null,
    { type: 'pawn', color: 'black' },
    null,
    { type: 'pawn', color: 'black' },
    null,
    { type: 'pawn', color: 'black' },
  ],
  // Row 4: 空行
  [null, null, null, null, null, null, null, null, null],
  // Row 5: 空行（楚河汉界）
  [null, null, null, null, null, null, null, null, null],
  // Row 6: 红兵
  [
    { type: 'pawn', color: 'red' },
    null,
    { type: 'pawn', color: 'red' },
    null,
    { type: 'pawn', color: 'red' },
    null,
    { type: 'pawn', color: 'red' },
    null,
    { type: 'pawn', color: 'red' },
  ],
  // Row 7: 红炮
  [
    null,
    { type: 'cannon', color: 'red' },
    null,
    null,
    null,
    null,
    null,
    { type: 'cannon', color: 'red' },
    null,
  ],
  // Row 8: 空行
  [null, null, null, null, null, null, null, null, null],
  // Row 9: 红方底线
  [
    { type: 'rook', color: 'red' },
    { type: 'horse', color: 'red' },
    { type: 'elephant', color: 'red' },
    { type: 'advisor', color: 'red' },
    { type: 'king', color: 'red' },
    { type: 'advisor', color: 'red' },
    { type: 'elephant', color: 'red' },
    { type: 'horse', color: 'red' },
    { type: 'rook', color: 'red' },
  ],
];
```

```typescript
// packages/shared/src/validation.ts

import { z } from 'zod';

// Position: row 0-9, col 0-8
export const PositionSchema = z.object({
  row: z.number().int().min(0).max(9),
  col: z.number().int().min(0).max(8),
});

export const PieceColorSchema = z.enum(['red', 'black']);

export const PieceTypeSchema = z.enum([
  'king',
  'advisor',
  'elephant',
  'horse',
  'rook',
  'cannon',
  'pawn',
]);

export const PieceSchema = z.object({
  type: PieceTypeSchema,
  color: PieceColorSchema,
});

export const MoveSchema = z.object({
  from: PositionSchema,
  to: PositionSchema,
  piece: PieceTypeSchema,
  captured: PieceTypeSchema.optional(),
});

export const MoveRequestSchema = z.object({
  gameId: z.string().min(1),
  move: MoveSchema,
});

export const GameConfigSchema = z.object({
  userSide: PieceColorSchema,
  aiMode: z.enum(['engine', 'llm']),
});

export const LlmConfigSchema = z.object({
  apiBaseUrl: z.string().url(),
  apiKey: z.string().min(1),
  model: z.string().min(1),
  temperature: z.number().min(0).max(2).optional(),
});
```

```typescript
// packages/shared/src/index.ts — barrel export
export * from './types';
export * from './constants';
export * from './validation';
```

```json
// packages/shared/package.json
{
  "name": "@chess/shared",
  "version": "0.0.1",
  "private": true,
  "main": "./src/index.ts",
  "types": "./src/index.ts",
  "scripts": {
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "zod": "^3.23.0"
  }
}
```

```json
// packages/shared/tsconfig.json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "./dist",
    "rootDir": "./src"
  },
  "include": ["src"]
}
```

**Implementation Notes:**

- `@chess/shared` 的 `main` 和 `types` 字段指向 `./src/index.ts`，使其他 workspace 包可以直接 `import { ... } from '@chess/shared'` 而无需先构建
- `INITIAL_BOARD` 的行列顺序：`board[row][col]`，row 0 是黑方底线（棋盘顶部），row 9 是红方底线（棋盘底部）
- FEN 字符映射中 elephant 使用 `B`（Bishop-like），因为 `E` 容易误解且 `A` 已被 advisor 占用
- 所有 Zod schema 导出为命名常量（非 default export），方便按需引入
- `PieceSchema` 在阶段 0 定义但暂未被 consume — 阶段 1 的规则引擎会使用它

**Test Scenarios:**

- `pnpm typecheck` 在 `packages/shared` 目录下执行无错误
- 从 `@chess/shared` import 任何类型/常量/schema 不报 TS 错误
- `PositionSchema.parse({ row: 0, col: 0 })` 成功
- `PositionSchema.parse({ row: 10, col: 0 })` 抛出 ZodError
- `INITIAL_BOARD.length === 10` 且每行 `length === 9`

- [ ] **Step 1: 创建 `packages/shared/` 目录结构**
- [ ] **Step 2: 写入 `package.json` 和 `tsconfig.json`**
- [ ] **Step 3: 写入 `types.ts`** — 按 Interfaces 中定义的完整类型复制
- [ ] **Step 4: 写入 `constants.ts`** — 按 Interfaces 中定义的完整常量复制
- [ ] **Step 5: 写入 `validation.ts`** — 按 Interfaces 中定义的完整 schema 复制
- [ ] **Step 6: 写入 `index.ts`** — barrel export 三个模块
- [ ] **Step 7: 运行 `pnpm install` 确认 shared 包的 zod 依赖安装成功**
- [ ] **Step 8: 运行 `pnpm --filter @chess/shared typecheck` 确认编译通过**
- [ ] **Step 9: Commit** (`git add -A && git commit -m "feat: 添加 shared 类型定义、常量和 Zod 校验"`)

---

### Task 3: Server — Express + TS 后端

**Files:**
- Create: `packages/server/package.json`
- Create: `packages/server/tsconfig.json`
- Create: `packages/server/src/index.ts`
- Create: `packages/server/src/routes/health.ts`

**Interfaces (Tier-Contract):**

```typescript
// packages/server/src/routes/health.ts — 导出 Express Router

// GET /api/health
// Response shape:
// { status: "ok", timestamp: string }
// 无请求参数，无请求体

import { Router } from 'express';
export const healthRouter: Router;
```

**Interfaces (Tier-Glue):**

`packages/server/src/index.ts` 的结构说明：
- 创建 Express app，监听 `process.env.PORT || 3001`
- 注册 JSON body parser 中间件（`express.json()`）
- 注册 CORS 中间件（允许所有来源，阶段 1 会收紧）
- 挂载 `healthRouter` 到 `/api/health`
- 启动时 `console.log` 端口号

```json
// packages/server/package.json
{
  "name": "@chess/server",
  "version": "0.0.1",
  "private": true,
  "type": "module",
  "scripts": {
    "dev": "tsx watch src/index.ts",
    "build": "tsc",
    "start": "node dist/index.js",
    "typecheck": "tsc --noEmit"
  },
  "dependencies": {
    "@chess/shared": "workspace:*",
    "cors": "^2.8.5",
    "express": "^4.21.0",
    "zod": "^3.23.0"
  },
  "devDependencies": {
    "@types/cors": "^2.8.17",
    "@types/express": "^4.17.21",
    "tsx": "^4.19.0",
    "typescript": "^5.5.0"
  }
}
```

```json
// packages/server/tsconfig.json
{
  "extends": "../../tsconfig.base.json",
  "compilerOptions": {
    "outDir": "./dist",
    "rootDir": "./src",
    "module": "ESNext",
    "moduleResolution": "bundler"
  },
  "include": ["src"]
}
```

**Implementation Notes:**

- 使用 `tsx watch` 而非 `ts-node` 实现开发热重载 — tsx 对 ESM 支持更好且零配置
- Express 的 `type: "module"` 与 tsconfig 的 `"module": "ESNext"` + `"moduleResolution": "bundler"` 配合，使顶层 await 和 import 语法正常工作
- `/api/health` 返回 `{ "status": "ok", "timestamp": new Date().toISOString() }`
- CORS 在阶段 0 配置为 `origin: *`，阶段 1 会收紧到前端地址
- `@chess/shared` 通过 `workspace:*` 协议引用，pnpm 自动链接到本地包
- 环境变量 `PORT` 从 `process.env.PORT` 读取，默认 3001，不做文件读取（阶段 3 才需要 dotenv）

**Test Scenarios:**

- `pnpm --filter @chess/server dev` 启动后 `curl http://localhost:3001/api/health` 返回 `{"status":"ok","timestamp":"..."}` 
- HTTP 状态码为 200
- 响应头 `Content-Type: application/json`
- `pnpm --filter @chess/server typecheck` 编译无错误
- 在 server 源码中 `import { INITIAL_BOARD } from '@chess/shared'` 类型推断正确

- [ ] **Step 1: 创建 `packages/server/` 目录结构**
- [ ] **Step 2: 写入 `package.json`** — 按 Interfaces 中的内容
- [ ] **Step 3: 写入 `tsconfig.json`** — 按 Interfaces 中的内容
- [ ] **Step 4: 写入 `src/routes/health.ts`** — 创建 Express Router，GET `/` 返回 `{ status: "ok", timestamp: new Date().toISOString() }`
- [ ] **Step 5: 写入 `src/index.ts`** — 创建 Express app，注册 JSON/CORS 中间件，挂载 healthRouter 到 `/api/health`，监听 PORT
- [ ] **Step 6: 运行 `pnpm install`** — 确认 server 依赖安装成功
- [ ] **Step 7: 运行 `pnpm --filter @chess/server typecheck`** — 确认编译通过
- [ ] **Step 8: 启动 `pnpm --filter @chess/server dev`** — 后台运行，用 curl 验证 `/api/health` 返回正确
- [ ] **Step 9: Commit** (`git add -A && git commit -m "feat: 添加 Express + TS 后端，实现 /api/health 端点"`)

---

### Task 4: Client — Vite + React + Tailwind 前端

**Files:**
- Create: `packages/client/package.json`
- Create: `packages/client/tsconfig.json`
- Create: `packages/client/vite.config.ts`
- Create: `packages/client/tailwind.config.js`
- Create: `packages/client/postcss.config.js`
- Create: `packages/client/index.html`
- Create: `packages/client/src/main.tsx`
- Create: `packages/client/src/App.tsx`
- Create: `packages/client/src/index.css`

**Interfaces (Tier-Glue):**

`packages/client/src/App.tsx`：
```typescript
// 阶段 0 唯一的 React 组件 — 占位页面
// 渲染一个居中 div，显示 "中国象棋 — 项目骨架已就绪"
// 从 @chess/shared 导入 PIECE_NAMES 做简单展示（验证类型互通）

export default function App(): JSX.Element;
```

**Interfaces (Tier-Contract):**

`vite.config.ts` 的结构：
```typescript
// plugins: [react()]
// server.port: 5173
// server.proxy: { '/api': 'http://localhost:3001' }
// — 开发时将 /api 请求代理到后端，避免 CORS 问题
```

**Implementation Notes:**

各配置文件内容（Tier-Glue，自然语言描述）：

- **`package.json`**: name `@chess/client`, 依赖 `react`, `react-dom`, `@chess/shared: workspace:*`; devDeps `@types/react`, `@types/react-dom`, `@vitejs/plugin-react`, `autoprefixer`, `postcss`, `tailwindcss`, `typescript`, `vite`; scripts: `dev` (vite), `build` (tsc && vite build), `preview` (vite preview), `typecheck` (tsc --noEmit)
- **`tsconfig.json`**: extends `../../tsconfig.base.json`, 添加 `"jsx": "react-jsx"`, `"outDir": "./dist"`, include `src`
- **`vite.config.ts`**: 引入 `@vitejs/plugin-react`，配置 `server.proxy` 将 `/api` 转发到 `http://localhost:3001`
- **`tailwind.config.js`**: `content: ['./index.html', './src/**/*.{ts,tsx}']`
- **`postcss.config.js`**: plugins 包含 `tailwindcss` 和 `autoprefixer`
- **`index.html`**: 标准 Vite HTML 入口，`<div id="root">`，script 引入 `/src/main.tsx`
- **`src/main.tsx`**: `ReactDOM.createRoot(document.getElementById('root')!).render(<App />)`
- **`src/index.css`**: 包含 Tailwind 三个指令 `@tailwind base; @tailwind components; @tailwind utilities;`，以及 body 的 margin/padding 重置和背景色
- **`src/App.tsx`**: 返回一个全屏居中 flex 容器，标题文字 "中国象棋"，副标题 "项目骨架已就绪"，下方展示 `PIECE_NAMES.red` 中的部分棋子名称作为类型互通验证

**Test Scenarios:**

- `pnpm --filter @chess/client dev` 启动后浏览器打开 `http://localhost:5173` 能看到占位页面
- 页面显示棋子中文名称，证明 `@chess/shared` 的 import 成功
- `pnpm --filter @chess/client typecheck` 编译无错误
- Vite proxy 生效：浏览器访问 `http://localhost:5173/api/health` 返回与后端相同的 JSON（前提是后端同时运行）
- Tailwind CSS 样式生效（例如文字居中、背景色正常）

- [ ] **Step 1: 创建 `packages/client/` 目录结构**
- [ ] **Step 2: 写入 `package.json`** — 按 Implementation Notes 中的依赖和脚本描述
- [ ] **Step 3: 写入 `tsconfig.json`** — extends base + jsx react-jsx
- [ ] **Step 4: 写入 `vite.config.ts`** — React plugin + proxy `/api` → `localhost:3001`
- [ ] **Step 5: 写入 Tailwind 配置** — `tailwind.config.js` + `postcss.config.js`
- [ ] **Step 6: 写入 `index.html`** — 标准 Vite 入口 HTML
- [ ] **Step 7: 写入 `src/main.tsx`** — ReactDOM 渲染入口
- [ ] **Step 8: 写入 `src/index.css`** — Tailwind 指令 + body 重置
- [ ] **Step 9: 写入 `src/App.tsx`** — 占位组件，import PIECE_NAMES 并展示
- [ ] **Step 10: 运行 `pnpm install`** — 确认 client 依赖安装成功
- [ ] **Step 11: 运行 `pnpm --filter @chess/client typecheck`** — 确认编译通过
- [ ] **Step 12: 启动 `pnpm --filter @chess/client dev`** — 浏览器访问 localhost:5173 验证页面渲染和 proxy
- [ ] **Step 13: Commit** (`git add -A && git commit -m "feat: 添加 Vite + React + Tailwind 前端"`)

---

### Task 5: 前后端类型互通验证 + 收尾

**Files:**
- Create: `packages/server/src/routes/health.ts` — 增强：新增校验示例端点
- Create: `packages/client/src/App.tsx` — 增强：调用后端 health 接口并展示结果

**Interfaces (Tier-Contract):**

新增端点：
```
GET /api/health/validate
Query: 无
Response: 
{
  status: "ok",
  validation: {
    positionValid: boolean,    // PositionSchema 校验测试
    boardRows: number,         // INITIAL_BOARD.length
    boardCols: number,         // INITIAL_BOARD[0].length
    redKing: string,           // PIECE_NAMES.red.king → "帅"
  }
}
```

**Implementation Notes:**

- **server 端**：在 `health.ts` 中新增 `GET /validate` 路由，返回一个 JSON 对象，其中各字段来自 `@chess/shared` 的常量/schema 的运行时验证结果：
  - 用 `PositionSchema.safeParse({ row: 0, col: 0 })` 得到 `positionValid: true`
  - 用 `PositionSchema.safeParse({ row: 10, col: -1 })` 得到（另一个字段）`positionInvalid: false`
  - 读取 `INITIAL_BOARD.length` 和 `INITIAL_BOARD[0].length`
  - 读取 `PIECE_NAMES.red.king`
- **client 端**：在 `App.tsx` 中 `useEffect` fetch `/api/health/validate`，将返回的 JSON 展示在页面上，作为前端 import shared types + 调用后端 + 类型映射的三重验证
- 在根目录运行 `pnpm typecheck` 验证所有三个包编译通过

**Test Scenarios:**

- 根目录 `pnpm typecheck` 全部通过
- 同时启动 server 和 client，client 页面展示来自 `/api/health/validate` 的数据
- 数据中各字段的值与 `@chess/shared` 中定义的一致（`boardRows: 10`, `redKing: "帅"`）
- `positionValid: true` 证明 Zod schema 运行时也正常工作

- [ ] **Step 1: 增强 `packages/server/src/routes/health.ts`** — 添加 GET `/validate` 路由
- [ ] **Step 2: 增强 `packages/client/src/App.tsx`** — 添加 fetch 调用和结果展示
- [ ] **Step 3: 同时启动 server 和 client** — 验证页面正确展示校验结果
- [ ] **Step 4: 根目录运行 `pnpm typecheck`** — 确认三包全部编译通过
- [ ] **Step 5: 更新 CLAUDE.md 阶段 0 进度** — 将所有子任务标记为 `[x]`，表格状态改为 ✅ 已完成
- [ ] **Step 6: Commit** (`git add -A && git commit -m "feat: 前后端类型互通验证，阶段 0 完成"`)

---

## 自审

### 1. Spec 覆盖

| 设计文档要求 | 对应任务 |
|-------------|---------|
| pnpm monorepo 初始化 | Task 1 |
| Vite + React + Tailwind 搭建 | Task 4 |
| Express + TS 后端搭建 | Task 3 |
| shared 类型定义 | Task 2 |
| 前后端类型互通验证 | Task 5 |

所有 5 个 Phase 0 子任务均有覆盖，无遗漏。

### 2. Placeholder 检查

无 "TBD"、"TODO"、"implement later"、"add appropriate error handling"。所有错误场景有具体错误码（来自 CLAUDE.md 第 7 节）。所有测试场景描述了具体输入输出。

### 3. 接口一致性

- Task 2 定义的类型名（`PieceColor`, `PieceType`, `Position`, `Move`, `Piece` 等）在 Task 3 和 Task 4 中引用一致
- Task 2 定义的常量名（`INITIAL_BOARD`, `PIECE_NAMES`, `BOARD_ROWS`）在 Task 5 中使用一致
- Task 2 定义的 schema 名（`PositionSchema`）在 Task 5 中使用一致
- `@chess/shared` 包名在三个 package.json 中统一使用 `workspace:*` 引用

### 4. Code creep 检查

- **Tier-Contract 代码块**：`types.ts`、`constants.ts`、`validation.ts` 中的完整类型/常量/schema 定义是真正的跨包契约，多个任务消费，保留完整代码块是正确的
- **Tier-Glue 代码块**：各 package.json、tsconfig.json、vite.config.ts 等配置文件用自然语言描述了必要内容，没有不必要的完整代码
- **无 Tier-Algorithm**：阶段 0 为纯脚手架，不涉及算法逻辑
- `/api/health/validate` 的实现使用了自然语言描述每个字段的来源，没有写出完整函数体
