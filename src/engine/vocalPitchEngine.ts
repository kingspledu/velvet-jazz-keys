import { midiToName } from './musicTheory';

export interface PitchReading {
  hz: number;
  midi: number;
  cents: number;
  noteName: string;
}

/**
 * Pure autocorrelation pitch detector (80Hz – 1100Hz, human vocal range).
 * Returns detected fundamental frequency in Hz, or null if silent/unvoiced.
 */
export function detectPitchHz(buffer: Float32Array, sampleRate: number): number | null {
  const size = buffer.length;
  let rms = 0;
  for (let i = 0; i < size; i++) {
    rms += buffer[i] * buffer[i];
  }
  rms = Math.sqrt(rms / size);
  if (rms < 0.015) return null; // silence gate

  const minLag = Math.floor(sampleRate / 1100);
  const maxLag = Math.min(size - 1, Math.floor(sampleRate / 75));

  let bestLag = -1;
  let bestCorr = 0;

  for (let lag = minLag; lag <= maxLag; lag++) {
    let corr = 0;
    let norm1 = 0;
    let norm2 = 0;
    const limit = size - lag;
    for (let i = 0; i < limit; i++) {
      const a = buffer[i];
      const b = buffer[i + lag];
      corr += a * b;
      norm1 += a * a;
      norm2 += b * b;
    }
    const denom = Math.sqrt(norm1 * norm2);
    const normalized = denom > 0 ? corr / denom : 0;
    if (normalized > bestCorr) {
      bestCorr = normalized;
      bestLag = lag;
    }
  }

  if (bestCorr < 0.72 || bestLag <= 0) return null;
  return sampleRate / bestLag;
}

export function freqToMidiAndCents(hz: number): PitchReading {
  const exactMidi = 69 + 12 * Math.log2(hz / 440);
  const midi = Math.round(exactMidi);
  const cents = Math.round((exactMidi - midi) * 100);
  return {
    hz: Number(hz.toFixed(1)),
    midi,
    cents,
    noteName: midiToName(midi),
  };
}

class VocalPitchEngine {
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private analyser: AnalyserNode | null = null;
  private rafId: number | null = null;
  private buffer: Float32Array<ArrayBuffer> | null = null;
  private running = false;

  public async start(onPitch: (reading: PitchReading | null) => void): Promise<void> {
    if (this.running) return;
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('이 브라우저는 마이크 입력을 지원하지 않습니다.');
    }
    this.stream = await navigator.mediaDevices.getUserMedia({
      audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: false },
    });
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new AudioCtx();
    const source = this.ctx.createMediaStreamSource(this.stream);
    this.analyser = this.ctx.createAnalyser();
    this.analyser.fftSize = 2048;
    source.connect(this.analyser);
    this.buffer = new Float32Array(new ArrayBuffer(this.analyser.fftSize * 4));
    this.running = true;

    const loop = () => {
      if (!this.running || !this.analyser || !this.buffer || !this.ctx) return;
      this.analyser.getFloatTimeDomainData(this.buffer);
      const hz = detectPitchHz(this.buffer, this.ctx.sampleRate);
      onPitch(hz ? freqToMidiAndCents(hz) : null);
      this.rafId = window.requestAnimationFrame(loop);
    };
    loop();
  }

  public stop() {
    this.running = false;
    if (this.rafId !== null) {
      window.cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    if (this.stream) {
      this.stream.getTracks().forEach((t) => t.stop());
      this.stream = null;
    }
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
    }
    this.analyser = null;
    this.buffer = null;
  }

  public isRunning(): boolean {
    return this.running;
  }
}

export const vocalPitchEngine = new VocalPitchEngine();
