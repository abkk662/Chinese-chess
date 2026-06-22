import { useEffect, useRef } from 'react';
import { Howl } from 'howler';
import { useGameStore } from '../stores/game-store';

/** 音效事件类型 */
export type SoundEvent = 'move' | 'capture' | 'check' | 'checkmate' | 'draw';

/** Howl 实例缓存，避免重复合成 */
const howlCache = new Map<SoundEvent, Howl>();

/**
 * 将 AudioBuffer 转换为 WAV Blob，再生成 Blob URL。
 * Howler.js 需要 URL 作为音源，因此需要做一步转换。
 */
function audioBufferToBlobUrl(buffer: AudioBuffer): string {
  const numChannels = buffer.numberOfChannels;
  const sampleRate = buffer.sampleRate;
  const length = buffer.length;
  const bytesPerSample = 2; // 16-bit PCM
  const blockAlign = numChannels * bytesPerSample;
  const dataSize = length * blockAlign;
  const headerSize = 44;
  const arrayBuffer = new ArrayBuffer(headerSize + dataSize);
  const view = new DataView(arrayBuffer);

  // RIFF header
  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataSize, true); // file size - 8
  writeString(view, 8, 'WAVE');

  // fmt subchunk
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true); // PCM
  view.setUint16(20, 1, true); // PCM format
  view.setUint16(22, numChannels, true);
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * blockAlign, true); // byte rate
  view.setUint16(32, blockAlign, true);
  view.setUint16(34, bytesPerSample * 8, true); // bits per sample

  // data subchunk
  writeString(view, 36, 'data');
  view.setUint32(40, dataSize, true);

  // Write interleaved samples
  let offset = 44;
  for (let i = 0; i < length; i++) {
    for (let ch = 0; ch < numChannels; ch++) {
      const sample = buffer.getChannelData(ch)[i];
      // Clamp to [-1, 1]
      const clamped = Math.max(-1, Math.min(1, sample));
      const int16 = clamped < 0 ? clamped * 0x8000 : clamped * 0x7fff;
      view.setInt16(offset, int16, true);
      offset += 2;
    }
  }

  const blob = new Blob([arrayBuffer], { type: 'audio/wav' });
  return URL.createObjectURL(blob);
}

function writeString(view: DataView, offset: number, str: string): void {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

/**
 * 使用 Web Audio API 合成音效并返回 Howl 实例。
 * 每种音效合成后缓存，避免重复创建 AudioContext / AudioBuffer。
 */
function synthesizeSound(
  ctx: AudioContext,
  event: SoundEvent,
): AudioBuffer {
  const sampleRate = ctx.sampleRate;

  switch (event) {
    case 'move': {
      // 低沉短促的"嗒"声 — 300Hz 正弦波，持续 80ms，快速衰减
      const duration = 0.08;
      const length = Math.ceil(sampleRate * duration);
      const buffer = ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        const t = i / sampleRate;
        const envelope = Math.exp(-t * 40); // 快速衰减
        data[i] = Math.sin(2 * Math.PI * 300 * t) * envelope * 0.3;
      }
      return buffer;
    }

    case 'capture': {
      // 吃子声 — 600Hz→200Hz 降频扫频 + 白噪声脉冲，持续 150ms
      const duration = 0.15;
      const length = Math.ceil(sampleRate * duration);
      const buffer = ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        const t = i / sampleRate;
        const progress = t / duration;
        // 扫频：600Hz 降到 200Hz
        const freq = 600 - 400 * progress;
        const envelope = Math.exp(-t * 25);

        // 正弦波主体
        let sample = Math.sin(2 * Math.PI * freq * t) * envelope * 0.25;

        // 白噪声脉冲（前 30ms）模拟木质撞击
        if (t < 0.03) {
          const noiseEnvelope = 1 - t / 0.03;
          sample += (Math.random() * 2 - 1) * noiseEnvelope * 0.2;
        }

        data[i] = sample;
      }
      return buffer;
    }

    case 'check': {
      // 将军警告 — 800Hz + 1200Hz 双音叠加，200ms，两声短促
      const totalDuration = 0.4; // 两声 + 间隙
      const length = Math.ceil(sampleRate * totalDuration);
      const buffer = ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);

      const beepDuration = 0.08;
      const gapBetween = 0.06;
      const beepLength = Math.ceil(sampleRate * beepDuration);
      const secondStart = Math.ceil(sampleRate * (beepDuration + gapBetween));

      for (let i = 0; i < length; i++) {
        const t = i / sampleRate;
        let sample = 0;

        // First beep
        if (i < beepLength) {
          const localT = t;
          const envelope = Math.exp(-localT * 35);
          sample += (Math.sin(2 * Math.PI * 800 * localT) * 0.18 +
                     Math.sin(2 * Math.PI * 1200 * localT) * 0.12) * envelope;
        }

        // Second beep
        if (i >= secondStart && i < secondStart + beepLength) {
          const localT = t - (beepDuration + gapBetween);
          const envelope = Math.exp(-localT * 35);
          sample += (Math.sin(2 * Math.PI * 800 * localT) * 0.18 +
                     Math.sin(2 * Math.PI * 1200 * localT) * 0.12) * envelope;
        }

        data[i] = sample;
      }
      return buffer;
    }

    case 'checkmate': {
      // 胜利号角 — C-E-G 大三和弦琶音（523/659/784Hz），每音 120ms，共 360ms
      const noteDuration = 0.12;
      const totalDuration = 0.36;
      const length = Math.ceil(sampleRate * totalDuration);
      const buffer = ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);

      const freqs = [523, 659, 784]; // C5, E5, G5
      const noteLength = Math.ceil(sampleRate * noteDuration);

      for (let i = 0; i < length; i++) {
        const t = i / sampleRate;
        const noteIndex = Math.min(Math.floor(t / noteDuration), 2);
        const noteStart = noteIndex * noteDuration;
        const localT = t - noteStart / sampleRate;
        const envelope = Math.exp(-localT * 8); // 缓慢衰减
        data[i] = Math.sin(2 * Math.PI * freqs[noteIndex] * localT) * envelope * 0.25;
      }
      return buffer;
    }

    case 'draw': {
      // 和棋 — 440Hz 纯音，持续 300ms，渐弱
      const duration = 0.3;
      const length = Math.ceil(sampleRate * duration);
      const buffer = ctx.createBuffer(1, length, sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i++) {
        const t = i / sampleRate;
        const envelope = 1 - t / duration; // 线性渐弱
        data[i] = Math.sin(2 * Math.PI * 440 * t) * envelope * 0.2;
      }
      return buffer;
    }
  }
}

/**
 * 获取或创建音效 Howl 实例。
 * 首次调用时合成音效 → 缓存 Howl，后续直接复用缓存。
 */
function getSoundHowl(event: SoundEvent): Howl | null {
  const cached = howlCache.get(event);
  if (cached) return cached;

  try {
    // 每次合成创建一个短生命周期的 AudioContext
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const buffer = synthesizeSound(ctx, event);
    const blobUrl = audioBufferToBlobUrl(buffer);

    const howl = new Howl({
      src: [blobUrl],
      format: ['wav'],
      volume: 0.7,
      html5: true, // 使用 HTML5 Audio 避免一些 Web Audio 兼容问题
    });

    howlCache.set(event, howl);

    // 清理 AudioContext（Howl 已经拿到 Blob URL，不再需要 ctx）
    ctx.close().catch(() => {});

    return howl;
  } catch {
    // Web Audio API 不可用时静默降级
    console.warn('[useChessSound] Web Audio API 不可用，音效静默降级');
    return null;
  }
}

/**
 * 棋盘音效 Hook。
 * - 监听 store.soundEvent 播放走子/吃子/绝杀/和棋音效
 * - 监听 store.gameStatus 变化播放将军音效
 * 使用 Web Audio API 合成音效，通过 Howler.js 管理播放生命周期。
 */
export function useChessSound(): void {
  const soundEvent = useGameStore((s) => s.soundEvent);
  const gameStatus = useGameStore((s) => s.gameStatus);
  const prevIdRef = useRef<number | null>(null);
  const prevStatusRef = useRef<typeof gameStatus>('playing');

  // 监听 soundEvent：走子/吃子/绝杀/和棋（不包含 check，check 由 gameStatus 单独处理）
  useEffect(() => {
    if (!soundEvent) return;

    // 防止同一事件重复触发（通过 id 判断）
    if (prevIdRef.current === soundEvent.id) return;
    prevIdRef.current = soundEvent.id;

    const howl = getSoundHowl(soundEvent.type);
    if (howl) {
      howl.play();
    }
  }, [soundEvent]);

  // 监听将军状态变化：从非将军 → 将军 时触发 check 音效
  useEffect(() => {
    const prev = prevStatusRef.current;
    prevStatusRef.current = gameStatus;

    const wasCheck = prev === 'red_check' || prev === 'black_check';
    const isCheck = gameStatus === 'red_check' || gameStatus === 'black_check';

    // 仅在状态从"非将军"变为"将军"时触发
    // 注意：绝杀/和棋状态下不触发 check
    if (!wasCheck && isCheck) {
      const howl = getSoundHowl('check');
      if (howl) {
        howl.play();
      }
    }
  }, [gameStatus]);
}
