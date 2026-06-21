// 阶段 0 占位组件 — 展示项目骨架已就绪
// 从 @chess/shared 导入 PIECE_NAMES 做简单展示（验证类型互通）
// 调用 /api/health/validate 验证前后端类型互通

import { useEffect, useState } from 'react';
import { PIECE_NAMES } from '@chess/shared';

interface ValidationResult {
  status: string;
  validation: {
    positionValid: boolean;
    positionInvalid: boolean;
    boardRows: number;
    boardCols: number;
    redKing: string;
    boardRowsConst: number;
    boardColsConst: number;
  };
}

export default function App() {
  const [validation, setValidation] = useState<ValidationResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch('/api/health/validate')
      .then((res) => res.json())
      .then((data) => setValidation(data))
      .catch((err) => setError(err.message));
  }, []);

  return (
    <div className="min-h-screen bg-amber-50 flex flex-col items-center justify-center p-8">
      <h1 className="text-4xl font-bold text-amber-900 mb-4">中国象棋</h1>
      <p className="text-lg text-amber-700 mb-8">项目骨架已就绪</p>

      <div className="bg-white rounded-lg shadow p-6 mb-6">
        <h2 className="text-xl font-semibold text-amber-800 mb-4">红方棋子（client 直引 shared）</h2>
        <div className="grid grid-cols-7 gap-3 text-center">
          {Object.entries(PIECE_NAMES.red).map(([type, name]) => (
            <div key={type} className="text-amber-900">
              <div className="text-2xl">{name}</div>
              <div className="text-xs text-amber-500">{type}</div>
            </div>
          ))}
        </div>
      </div>

      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-xl font-semibold text-amber-800 mb-4">前后端类型互通验证</h2>
        {error && (
          <p className="text-red-600">错误：{error}（后端是否已启动？）</p>
        )}
        {!validation && !error && (
          <p className="text-amber-600">正在请求 /api/health/validate ...</p>
        )}
        {validation && (
          <div className="space-y-2 text-sm font-mono">
            <div className="flex justify-between">
              <span className="text-amber-700">status:</span>
              <span>{validation.status}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-amber-700">positionValid (0,0):</span>
              <span className={validation.validation.positionValid ? 'text-green-600' : 'text-red-600'}>
                {String(validation.validation.positionValid)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-amber-700">positionInvalid (10,-1):</span>
              <span className={!validation.validation.positionInvalid ? 'text-green-600' : 'text-red-600'}>
                {String(validation.validation.positionInvalid)}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-amber-700">boardRows:</span>
              <span>{validation.validation.boardRows}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-amber-700">boardCols:</span>
              <span>{validation.validation.boardCols}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-amber-700">redKing:</span>
              <span>{validation.validation.redKing}</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
