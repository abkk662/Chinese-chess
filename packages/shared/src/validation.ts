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

export const LlmConfigSchema = z.object({
  apiBaseUrl: z.string().url(),
  apiKey: z.string().min(1),
  model: z.string().min(1),
  temperature: z.number().min(0).max(2).optional(),
});

export const GameConfigSchema = z.object({
  userSide: PieceColorSchema,
  aiMode: z.enum(['engine', 'llm']),
  llmConfig: LlmConfigSchema.optional(),
}).refine(
  (data) => data.aiMode !== 'llm' || !!data.llmConfig,
  { message: 'LLM 模式时 llmConfig 为必填', path: ['llmConfig'] },
);

export const MoveRecordSchema = z.object({
  moveNumber: z.number().int().positive(),
  move: MoveSchema,
  fen: z.string().min(1),
  isCheck: z.boolean(),
});
