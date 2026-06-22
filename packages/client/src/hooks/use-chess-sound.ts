import { useEffect, useRef } from 'react';
import { Howl } from 'howler';
import { useGameStore } from '../stores/game-store';

/** 音效事件类型 */
export type SoundEvent = 'move' | 'capture' | 'check' | 'checkmate' | 'draw';

/** Howl 实例缓存，避免重复合成 */
const howlCache = new Map<SoundEvent, Howl>();

/** 已创建的 Blob URL 集合，用于卸载时统一吊销 */
const blobUrls = new Set<string>();

/** 模块级 OfflineAudioContext（懒初始化），用于所有音效合成。
 *  OfflineAudioContext 不占用真实音频设备，天然适合离线 Buffer 合成，
 *  且只创建一次，避免了普通 AudioContext 的重复创建/销毁开销。
 *  length=44100 即 1 秒，足够覆盖所有音效（最长 0.4s）。 */
let _offlineCtx: OfflineAudioContext | null = null;
function getOfflineCtx(sampleRate = 44100): OfflineAudioContext {
  if (!_offlineCtx) {
    _offlineCtx = new OfflineAudioContext(1, sampleRate, sampleRate);
  }
  return _offlineCtx;
}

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
 * 合成音效，直接返回可播放的 Howl 实例。
 * 使用 OfflineAudioContext 进行离线合成（不消耗真实音频设备），
 * 合成后转为 WAV Blob URL 供 Howler.js 使用。
 * 每种音效仅合成一次，结果缓存于 howlCache。
 */
function synthesizeAndCacheHowl(event: SoundEvent): Howl | null {
  const cached = howlCache.get(event);
  if (cached) return cached;

  try {
    const sampleRate = 44100;
    const ctx = getOfflineCtx(sampleRate);

    let buffer: AudioBuffer;

    switch (event) {
      case 'move': {
        // 低沉短促的"嗒"声 — 300Hz 正弦波，持续 80ms，快速衰减
        const duration = 0.08;
        const length = Math.ceil(sampleRate * duration);
        buffer = ctx.createBuffer(1, length, sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
          const t = i / sampleRate;
          const envelope = Math.exp(-t * 40);
          data[i] = Math.sin(2 * Math.PI * 300 * t) * envelope * 0.3;
        }
        break;
      }

      case 'capture': {
        // 吃子声 — 600Hz→200Hz 降频扫频 + 白噪声脉冲，持续 150ms
        const duration = 0.15;
        const length = Math.ceil(sampleRate * duration);
        buffer = ctx.createBuffer(1, length, sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
          const t = i / sampleRate;
          const progress = t / duration;
          const freq = 600 - 400 * progress;
          const envelope = Math.exp(-t * 25);
          let sample = Math.sin(2 * Math.PI * freq * t) * envelope * 0.25;
          if (t < 0.03) {
            const noiseEnvelope = 1 - t / 0.03;
            sample += (Math.random() * 2 - 1) * noiseEnvelope * 0.2;
          }
          data[i] = sample;
        }
        break;
      }

      case 'check': {
        // 将军警告 — 800Hz + 1200Hz 双音叠加，两声短促
        const totalDuration = 0.4;
        const length = Math.ceil(sampleRate * totalDuration);
        buffer = ctx.createBuffer(1, length, sampleRate);
        const data = buffer.getChannelData(0);
        const beepDuration = 0.08;
        const gapBetween = 0.06;
        const beepLength = Math.ceil(sampleRate * beepDuration);
        const secondStart = Math.ceil(sampleRate * (beepDuration + gapBetween));

        for (let i = 0; i < length; i++) {
          const t = i / sampleRate;
          let sample = 0;
          if (i < beepLength) {
            const envelope = Math.exp(-t * 35);
            sample += (Math.sin(2 * Math.PI * 800 * t) * 0.18 +
                       Math.sin(2 * Math.PI * 1200 * t) * 0.12) * envelope;
          }
          if (i >= secondStart && i < secondStart + beepLength) {
            const localT = t - (beepDuration + gapBetween);
            const envelope = Math.exp(-localT * 35);
            sample += (Math.sin(2 * Math.PI * 800 * localT) * 0.18 +
                       Math.sin(2 * Math.PI * 1200 * localT) * 0.12) * envelope;
          }
          data[i] = sample;
        }
        break;
      }

      case 'checkmate': {
        // 胜利号角 — C-E-G 大三和弦琶音（523/659/784Hz），每音 120ms，共 360ms
        const noteDuration = 0.12;
        const totalDuration = 0.36;
        const length = Math.ceil(sampleRate * totalDuration);
        buffer = ctx.createBuffer(1, length, sampleRate);
        const data = buffer.getChannelData(0);
        const freqs = [523, 659, 784]; // C5, E5, G5

        for (let i = 0; i < length; i++) {
          const t = i / sampleRate;
          const noteIndex = Math.min(Math.floor(t / noteDuration), 2);
          // noteStart 已经是秒（0, 0.12, 0.24），直接用作偏移
          const noteStart = noteIndex * noteDuration;
          const localT = t - noteStart;
          const envelope = Math.exp(-localT * 8);
          data[i] = Math.sin(2 * Math.PI * freqs[noteIndex] * localT) * envelope * 0.25;
        }
        break;
      }

      case 'draw': {
        // 和棋 — 440Hz 纯音，持续 300ms，渐弱
        const duration = 0.3;
        const length = Math.ceil(sampleRate * duration);
        buffer = ctx.createBuffer(1, length, sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < length; i++) {
          const t = i / sampleRate;
          const envelope = 1 - t / duration;
          data[i] = Math.sin(2 * Math.PI * 440 * t) * envelope * 0.2;
        }
        break;
      }
    }

    // 将 AudioBuffer 转为 WAV Blob → Blob URL
    const blobUrl = audioBufferToBlobUrl(buffer);
    blobUrls.add(blobUrl);

    const howl = new Howl({
      src: [blobUrl],
      format: ['wav'],
      volume: 0.7,
      html5: true,
      // Blob URL 在 Howl 内部加载完成后即可吊销 ——
      // html5 模式下 Howler 会立即 fetch 数据，
      // onload 回调意味着解码也已完成，Blob URL 已不再需要。
      onload: () => {
        URL.revokeObjectURL(blobUrl);
        blobUrls.delete(blobUrl);
      },
    });

    howlCache.set(event, howl);
    return howl;
  } catch {
    console.warn('[useChessSound] 音效合成失败，静默降级');
    return null;
  }
}

/**
 * 获取音效 Howl 实例。首次调用时合成并缓存，后续直接复用缓存。
 */
function getSoundHowl(event: SoundEvent): Howl | null {
  return synthesizeAndCacheHowl(event);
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

  // 卸载时清理：释放所有缓存的 Howl 实例并吊销残留的 Blob URL
  useEffect(() => {
    return () => {
      howlCache.forEach((howl) => {
        howl.unload();
      });
      howlCache.clear();
      blobUrls.forEach((url) => {
        URL.revokeObjectURL(url);
      });
      blobUrls.clear();
    };
  }, []);
}
