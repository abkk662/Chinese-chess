import React, { useState, useEffect, useCallback } from 'react';
import type { AiMode, LlmConfig } from '@chess/shared';
import { testLlmConnection } from '../services/api-client';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  llmConfig: LlmConfig | null;
  aiMode: AiMode;
  onSaveConfig: (config: LlmConfig) => void;
  onChangeMode: (mode: AiMode) => void;
}

type TestResult =
  | { type: 'success'; latencyMs: number }
  | { type: 'error'; message: string }
  | null;

/**
 * LLM 配置面板弹窗
 * - 模式切换：纯引擎 / LLM 增强
 * - LLM 配置表单：API Base URL、API Key、Model、Temperature
 * - 测试连接功能
 */
export default function SettingsModal({
  isOpen,
  onClose,
  llmConfig,
  aiMode,
  onSaveConfig,
  onChangeMode,
}: SettingsModalProps) {
  const [localApiBaseUrl, setLocalApiBaseUrl] = useState('');
  const [localApiKey, setLocalApiKey] = useState('');
  const [localModel, setLocalModel] = useState('');
  const [localTemperature, setLocalTemperature] = useState(0.6);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<TestResult>(null);

  // 弹窗打开时从 props 初始化本地状态
  useEffect(() => {
    if (isOpen) {
      setLocalApiBaseUrl(llmConfig?.apiBaseUrl ?? '');
      setLocalApiKey(llmConfig?.apiKey ?? '');
      setLocalModel(llmConfig?.model ?? '');
      setLocalTemperature(llmConfig?.temperature ?? 0.6);
      setTestResult(null);
    }
  }, [isOpen, llmConfig]);

  // 测试结果 5 秒后自动消失
  useEffect(() => {
    if (testResult) {
      const timer = setTimeout(() => setTestResult(null), 5000);
      return () => clearTimeout(timer);
    }
  }, [testResult]);

  // ESC 关闭
  const handleKeyDown = useCallback(
    (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    },
    [onClose],
  );

  useEffect(() => {
    if (isOpen) {
      document.addEventListener('keydown', handleKeyDown);
      return () => document.removeEventListener('keydown', handleKeyDown);
    }
  }, [isOpen, handleKeyDown]);

  const handleTest = async () => {
    setIsTesting(true);
    setTestResult(null);
    try {
      const response = await testLlmConnection({
        apiBaseUrl: localApiBaseUrl,
        apiKey: localApiKey,
        model: localModel,
      });
      if (response.success && response.latencyMs !== undefined) {
        setTestResult({ type: 'success', latencyMs: response.latencyMs });
      } else {
        setTestResult({ type: 'error', message: '测试失败，请检查配置' });
      }
    } catch (err: any) {
      setTestResult({ type: 'error', message: err?.message ?? '未知错误' });
    } finally {
      setIsTesting(false);
    }
  };

  const handleSave = () => {
    onSaveConfig({
      apiBaseUrl: localApiBaseUrl,
      apiKey: localApiKey,
      model: localModel,
      temperature: localTemperature,
    });
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-30 flex items-center justify-center bg-black/60"
      onClick={onClose}
    >
      {/* 白卡片 — 阻止点击穿透到背景 */}
      <div
        className="bg-white rounded-2xl shadow-2xl p-8 w-full max-w-md mx-4"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 标题 */}
        <h2 className="text-2xl font-bold text-amber-900 mb-6">AI 设置</h2>

        {/* 模式切换标签 */}
        <div className="flex gap-1 bg-gray-100 rounded-lg p-1 mb-6">
          <button
            onClick={() => onChangeMode('engine')}
            className={`flex-1 py-2 rounded-md font-medium transition-colors ${
              aiMode === 'engine'
                ? 'bg-amber-700 text-white'
                : 'bg-transparent text-gray-600 hover:bg-gray-200'
            }`}
          >
            纯引擎
          </button>
          <button
            onClick={() => onChangeMode('llm')}
            className={`flex-1 py-2 rounded-md font-medium transition-colors ${
              aiMode === 'llm'
                ? 'bg-amber-700 text-white'
                : 'bg-transparent text-gray-600 hover:bg-gray-200'
            }`}
          >
            LLM 增强
          </button>
        </div>

        {/* LLM 配置表单 — 仅在 LLM 模式可见 */}
        {aiMode === 'llm' && (
          <div className="space-y-4">
            {/* API Base URL */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                API Base URL
              </label>
              <input
                type="text"
                value={localApiBaseUrl}
                onChange={(e) => setLocalApiBaseUrl(e.target.value)}
                placeholder="https://api.deepseek.com/v1"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent"
              />
            </div>

            {/* API Key */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                API Key
              </label>
              <input
                type="password"
                value={localApiKey}
                onChange={(e) => setLocalApiKey(e.target.value)}
                placeholder="sk-..."
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent"
              />
            </div>

            {/* Model */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Model
              </label>
              <input
                type="text"
                value={localModel}
                onChange={(e) => setLocalModel(e.target.value)}
                placeholder="deepseek-chat"
                className="w-full px-3 py-2 border border-gray-300 rounded-lg text-sm focus:outline-none focus:ring-2 focus:ring-amber-500 focus:border-transparent"
              />
            </div>

            {/* Temperature 滑块 */}
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1">
                Temperature: {localTemperature.toFixed(1)}
              </label>
              <input
                type="range"
                min={0}
                max={2}
                step={0.1}
                value={localTemperature}
                onChange={(e) => setLocalTemperature(parseFloat(e.target.value))}
                className="w-full h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-amber-700"
              />
              <div className="flex justify-between text-xs text-gray-400 mt-1">
                <span>0</span>
                <span>2</span>
              </div>
            </div>

            {/* 测试连接按钮 */}
            <div>
              <button
                onClick={handleTest}
                disabled={isTesting}
                className="w-full px-4 py-2 border border-amber-700 text-amber-700 rounded-lg font-medium hover:bg-amber-50 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
              >
                {isTesting ? '测试中...' : '测试连接'}
              </button>

              {/* 测试结果 */}
              {testResult && (
                <div
                  className={`mt-2 text-sm font-medium ${
                    testResult.type === 'success'
                      ? 'text-green-600'
                      : 'text-red-600'
                  }`}
                >
                  {testResult.type === 'success'
                    ? `✓ 连接成功，延迟 ${testResult.latencyMs}ms`
                    : `✗ 连接失败：${testResult.message}`}
                </div>
              )}
            </div>
          </div>
        )}

        {/* 底部按钮 */}
        <div className="flex gap-3 mt-6">
          <button
            onClick={onClose}
            className="flex-1 px-4 py-2 rounded-lg font-medium border border-gray-300 text-gray-700 hover:bg-gray-50 transition-colors"
          >
            取消
          </button>
          <button
            onClick={handleSave}
            className="flex-1 px-4 py-2 rounded-lg font-medium bg-amber-700 text-white hover:bg-amber-800 transition-colors"
          >
            保存
          </button>
        </div>
      </div>
    </div>
  );
}
