import { BufferProfile, InstrumentId } from '../types';
import { midiToFreq } from './musicTheory';

export interface InstrumentMeta {
  id: InstrumentId;
  ko: string;
  en: string;
  desc: string;
  hasMotor?: boolean;
  hasLeslie?: boolean;
}

export const INSTRUMENTS: InstrumentMeta[] = [
  { id: 'ep', ko: '일렉트릭 피아노', en: 'Electric piano', desc: '따뜻한 FM 일렉트릭 피아노 신스 (즉시 재생)' },
  { id: 'rhodes', ko: '로즈', en: 'Rhodes', desc: '1977 빈티지 타인·벨 감성의 웜 로즈 모델링' },
  { id: 'grand', ko: '그랜드 피아노', en: 'Grand piano', desc: '풍부한 배음과 긴 서스테인의 콘서트 그랜드 모델링' },
  { id: 'upright', ko: '업라이트 피아노', en: 'Upright piano', desc: '재즈 클럽 감성의 펠트·우디 업라이트 모델링' },
  { id: 'vibraphone', ko: '비브라폰', en: 'Vibraphone', desc: '맑은 말렛 어택과 모터 비브라토 (F3–F6 추천)', hasMotor: true },
  { id: 'organ_jazz', ko: '오르간 재즈', en: 'Organ, jazz', desc: 'B-3 드로바 888000000 + 3rd 퍼커션 + 레슬리', hasLeslie: true },
  { id: 'organ_ballad', ko: '오르간 발라드', en: 'Organ, ballad', desc: 'B-3 드로바 838000000 + C3 코러스 + 레슬리', hasLeslie: true },
  { id: 'organ_gospel', ko: '오르간 가스펠', en: 'Organ, gospel', desc: 'B-3 드로바 888800000 + 2nd 퍼커션 + 레슬리', hasLeslie: true },
];

interface ActiveVoice {
  stop: (immediate?: boolean) => void;
  midi: number;
  sustained?: boolean;
}

class JazzAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private compressor: DynamicsCompressorNode | null = null;
  private activeVoices = new Map<number, ActiveVoice>();
  private instrument: InstrumentId = 'ep';
  private muted = false;
  private volume = 0.8;
  private motorOn = false;
  private leslieFast = false;
  private sustainPedal = false;
  private bufferProfile: BufferProfile = 'quickest';
  private lastScheduleLatencyMs = 0;
  private underrunCount = 0;
  private lastTickTime = 0;

  public ensureContext(): AudioContext {
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioCtx({
        latencyHint: this.bufferProfile === 'quickest' ? 'interactive' : 'playback',
      });
      this.compressor = this.ctx.createDynamicsCompressor();
      this.compressor.threshold.value = -14;
      this.compressor.knee.value = 18;
      this.compressor.ratio.value = 4;
      this.compressor.attack.value = 0.005;
      this.compressor.release.value = 0.15;

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.muted ? 0 : this.volume;

      this.compressor.connect(this.masterGain);
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public async setBufferProfile(profile: BufferProfile) {
    if (this.bufferProfile === profile) return;
    this.bufferProfile = profile;
    if (this.ctx) {
      this.stopAll();
      await this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
      this.compressor = null;
      this.ensureContext();
    }
  }

  public getBufferProfile(): BufferProfile {
    return this.bufferProfile;
  }

  public getLatencyInfo() {
    const sampleRate = this.ctx?.sampleRate ?? 48000;
    const baseMs = ((this.ctx?.baseLatency ?? 0.01) * 1000);
    const outputMs = ((this.ctx?.outputLatency ?? 0.03) * 1000);
    const totalMs = Math.round(baseMs + outputMs) || (this.bufferProfile === 'quickest' ? 24 : 48);
    return {
      sampleRate,
      bufferMs: Number(baseMs.toFixed(1)) || 10.0,
      outputMs: totalMs,
      scheduleMs: Number(this.lastScheduleLatencyMs.toFixed(1)),
      underruns: this.underrunCount,
      initialized: !!this.ctx && this.ctx.state === 'running',
    };
  }

  public setInstrument(id: InstrumentId) {
    this.instrument = id;
  }

  public getInstrument(): InstrumentId {
    return this.instrument;
  }

  public setMuted(m: boolean) {
    this.muted = m;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(m ? 0 : this.volume, this.ctx.currentTime, 0.015);
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx && !this.muted) {
      this.masterGain.gain.setTargetAtTime(this.volume, this.ctx.currentTime, 0.015);
    }
  }

  public getVolume(): number {
    return this.volume;
  }

  public setMotor(on: boolean) {
    this.motorOn = on;
  }

  public getMotor(): boolean {
    return this.motorOn;
  }

  public setLeslieFast(fast: boolean) {
    this.leslieFast = fast;
  }

  public getLeslieFast(): boolean {
    return this.leslieFast;
  }

  public setSustainPedal(down: boolean) {
    this.sustainPedal = down;
    if (!down) {
      for (const [midi, voice] of this.activeVoices.entries()) {
        if (voice.sustained) {
          voice.stop();
          this.activeVoices.delete(midi);
        }
      }
    }
  }

  public noteOn(midi: number, velocity = 0.78, durationSec?: number) {
    const t0 = performance.now();
    const ctx = this.ensureContext();
    if (!this.compressor) return;

    // Retrigger cleanly if already sounding
    const existing = this.activeVoices.get(midi);
    if (existing) {
      existing.stop(true);
      this.activeVoices.delete(midi);
    }

    const now = ctx.currentTime;
    const freq = midiToFreq(midi);
    const vel = Math.max(0.1, Math.min(1, velocity));
    const voiceOut = ctx.createGain();
    voiceOut.connect(this.compressor);

    const nodesToStop: AudioScheduledSourceNode[] = [];
    let releaseTime = 0.28;

    if (this.instrument === 'ep' || this.instrument === 'rhodes') {
      const isRhodes = this.instrument === 'rhodes';
      const carrier = ctx.createOscillator();
      const mod = ctx.createOscillator();
      const modGain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      carrier.type = 'sine';
      carrier.frequency.setValueAtTime(freq, now);

      mod.type = 'sine';
      mod.frequency.setValueAtTime(freq * (isRhodes ? 7 : 3), now);
      modGain.gain.setValueAtTime(freq * (isRhodes ? 0.65 : 0.45) * vel, now);
      modGain.gain.exponentialRampToValueAtTime(0.01, now + (isRhodes ? 0.22 : 0.35));

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(isRhodes ? 3200 : 2600, now);

      // Subtle second body oscillator for Rhodes warmth
      const body = ctx.createOscillator();
      const bodyGain = ctx.createGain();
      body.type = 'triangle';
      body.frequency.setValueAtTime(freq * 2, now);
      bodyGain.gain.setValueAtTime(vel * (isRhodes ? 0.14 : 0.08), now);
      bodyGain.gain.exponentialRampToValueAtTime(0.001, now + 0.9);

      mod.connect(modGain);
      modGain.connect(carrier.frequency);
      carrier.connect(filter);
      body.connect(bodyGain);
      bodyGain.connect(filter);
      filter.connect(voiceOut);

      voiceOut.gain.setValueAtTime(0.001, now);
      voiceOut.gain.linearRampToValueAtTime(vel * 0.38, now + 0.008);
      voiceOut.gain.exponentialRampToValueAtTime(vel * 0.14, now + 1.4);
      voiceOut.gain.exponentialRampToValueAtTime(0.0008, now + 4.2);

      carrier.start(now);
      mod.start(now);
      body.start(now);
      nodesToStop.push(carrier, mod, body);
      releaseTime = 0.35;
    } else if (this.instrument === 'grand' || this.instrument === 'upright') {
      const isUpright = this.instrument === 'upright';
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime((isUpright ? 1900 : 4200) * (0.6 + vel * 0.6), now);
      filter.frequency.exponentialRampToValueAtTime(isUpright ? 650 : 950, now + 1.8);
      filter.connect(voiceOut);

      const partials = isUpright
        ? [
            { mult: 1, gain: 0.42, type: 'triangle' as OscillatorType },
            { mult: 2, gain: 0.18, type: 'sine' as OscillatorType },
            { mult: 3, gain: 0.06, type: 'sine' as OscillatorType },
          ]
        : [
            { mult: 1, gain: 0.36, type: 'triangle' as OscillatorType },
            { mult: 2, gain: 0.2, type: 'sine' as OscillatorType },
            { mult: 3, gain: 0.11, type: 'sine' as OscillatorType },
            { mult: 4, gain: 0.05, type: 'sine' as OscillatorType },
          ];

      for (const p of partials) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = p.type;
        osc.frequency.setValueAtTime(freq * p.mult, now);
        g.gain.setValueAtTime(p.gain * vel, now);
        osc.connect(g);
        g.connect(filter);
        osc.start(now);
        nodesToStop.push(osc);
      }

      voiceOut.gain.setValueAtTime(0.001, now);
      voiceOut.gain.linearRampToValueAtTime(vel * 0.45, now + 0.006);
      voiceOut.gain.exponentialRampToValueAtTime(vel * 0.12, now + (isUpright ? 1.1 : 1.9));
      voiceOut.gain.exponentialRampToValueAtTime(0.0008, now + (isUpright ? 2.8 : 4.5));
      releaseTime = isUpright ? 0.24 : 0.36;
    } else if (this.instrument === 'vibraphone') {
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const g2 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(freq, now);
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(freq * 4, now);
      g2.gain.setValueAtTime(vel * 0.18, now);
      g2.gain.exponentialRampToValueAtTime(0.001, now + 0.18);

      const tremoloGain = ctx.createGain();
      tremoloGain.gain.setValueAtTime(1, now);

      if (this.motorOn) {
        const lfo = ctx.createOscillator();
        const lfoDepth = ctx.createGain();
        lfo.frequency.setValueAtTime(5.6, now);
        lfoDepth.gain.setValueAtTime(0.28, now);
        lfo.connect(lfoDepth);
        lfoDepth.connect(tremoloGain.gain);
        lfo.start(now);
        nodesToStop.push(lfo);
      }

      osc1.connect(tremoloGain);
      osc2.connect(g2);
      g2.connect(tremoloGain);
      tremoloGain.connect(voiceOut);

      voiceOut.gain.setValueAtTime(0.001, now);
      voiceOut.gain.linearRampToValueAtTime(vel * 0.36, now + 0.004);
      voiceOut.gain.exponentialRampToValueAtTime(0.0008, now + 3.6);

      osc1.start(now);
      osc2.start(now);
      nodesToStop.push(osc1, osc2);
      releaseTime = 0.45;
    } else {
      // Hammond B-3 Organ (jazz / ballad / gospel)
      const drawbars =
        this.instrument === 'organ_jazz'
          ? [
              { mult: 0.5, gain: 0.28 },
              { mult: 1.5, gain: 0.24 },
              { mult: 1, gain: 0.3 },
            ]
          : this.instrument === 'organ_ballad'
          ? [
              { mult: 0.5, gain: 0.28 },
              { mult: 1.5, gain: 0.1 },
              { mult: 1, gain: 0.3 },
            ]
          : [
              { mult: 0.5, gain: 0.26 },
              { mult: 1.5, gain: 0.22 },
              { mult: 1, gain: 0.28 },
              { mult: 2, gain: 0.22 },
            ];

      const leslieGain = ctx.createGain();
      leslieGain.gain.setValueAtTime(1, now);
      const lfo = ctx.createOscillator();
      const lfoDepth = ctx.createGain();
      lfo.frequency.setValueAtTime(this.leslieFast ? 6.4 : 0.85, now);
      lfoDepth.gain.setValueAtTime(this.leslieFast ? 0.24 : 0.08, now);
      lfo.connect(lfoDepth);
      lfoDepth.connect(leslieGain.gain);
      lfo.start(now);
      nodesToStop.push(lfo);

      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(3400, now);

      for (const d of drawbars) {
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq * d.mult, now);
        g.gain.setValueAtTime(d.gain * vel * 0.6, now);
        osc.connect(g);
        g.connect(filter);
        osc.start(now);
        nodesToStop.push(osc);
      }

      // Harmonic percussion for Jazz (3rd) & Gospel (2nd)
      if (this.instrument === 'organ_jazz' || this.instrument === 'organ_gospel') {
        const perc = ctx.createOscillator();
        const percGain = ctx.createGain();
        perc.type = 'sine';
        perc.frequency.setValueAtTime(freq * (this.instrument === 'organ_jazz' ? 3 : 2), now);
        percGain.gain.setValueAtTime(vel * 0.22, now);
        percGain.gain.exponentialRampToValueAtTime(0.001, now + 0.14);
        perc.connect(percGain);
        percGain.connect(filter);
        perc.start(now);
        nodesToStop.push(perc);
      }

      filter.connect(leslieGain);
      leslieGain.connect(voiceOut);

      voiceOut.gain.setValueAtTime(0.001, now);
      voiceOut.gain.linearRampToValueAtTime(vel * 0.34, now + 0.012);
      releaseTime = 0.08;
    }

    let stopped = false;
    const stop = (immediate = false) => {
      if (stopped) return;
      stopped = true;
      const t = ctx.currentTime;
      const rel = immediate ? 0.03 : releaseTime;
      try {
        voiceOut.gain.cancelScheduledValues(t);
        voiceOut.gain.setValueAtTime(Math.max(0.0001, voiceOut.gain.value), t);
        voiceOut.gain.exponentialRampToValueAtTime(0.0001, t + rel);
        for (const n of nodesToStop) {
          n.stop(t + rel + 0.02);
        }
      } catch {
        // already stopped
      }
    };

    const voice: ActiveVoice = { stop, midi };
    this.activeVoices.set(midi, voice);

    if (durationSec && durationSec > 0) {
      window.setTimeout(() => {
        if (this.activeVoices.get(midi) === voice) {
          voice.stop();
          this.activeVoices.delete(midi);
        }
      }, durationSec * 1000);
    }

    const dt = performance.now() - t0;
    this.lastScheduleLatencyMs = dt;
    if (this.lastTickTime && performance.now() - this.lastTickTime > 250 && dt > 30) {
      this.underrunCount++;
    }
    this.lastTickTime = performance.now();
  }

  public noteOff(midi: number) {
    const voice = this.activeVoices.get(midi);
    if (!voice) return;
    if (this.sustainPedal) {
      voice.sustained = true;
      return;
    }
    voice.stop();
    this.activeVoices.delete(midi);
  }

  public stopAll() {
    for (const voice of this.activeVoices.values()) {
      voice.stop(true);
    }
    this.activeVoices.clear();
  }

  public playChord(notes: number[], mode: 'block' | 'arpeggio' = 'block', durationSec = 1.2, velocity = 0.72) {
    if (mode === 'block') {
      for (const n of notes) {
        this.noteOn(n, velocity, durationSec);
      }
    } else {
      notes.forEach((n, idx) => {
        window.setTimeout(() => {
          this.noteOn(n, velocity, durationSec);
        }, idx * 85);
      });
    }
  }

  /** Metronome click / jazz hi-hat / ride cymbal synthesis */
  public playClick(type: 'accent' | 'normal' | 'hihat' | 'ride' | 'countoff' = 'normal') {
    const ctx = this.ensureContext();
    if (!this.compressor) return;
    const now = ctx.currentTime;

    if (type === 'hihat' || type === 'ride') {
      // Filtered noise burst for crisp jazz cymbal/hi-hat
      const bufferSize = Math.floor(ctx.sampleRate * (type === 'ride' ? 0.14 : 0.06));
      const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < bufferSize; i++) {
        data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
      }
      const noise = ctx.createBufferSource();
      noise.buffer = buffer;

      const hp = ctx.createBiquadFilter();
      hp.type = type === 'ride' ? 'bandpass' : 'highpass';
      hp.frequency.setValueAtTime(type === 'ride' ? 7200 : 8500, now);
      hp.Q.value = type === 'ride' ? 1.8 : 0.8;

      const g = ctx.createGain();
      g.gain.setValueAtTime(type === 'ride' ? 0.22 : 0.28, now);
      g.gain.exponentialRampToValueAtTime(0.001, now + (type === 'ride' ? 0.14 : 0.06));

      noise.connect(hp);
      hp.connect(g);
      g.connect(this.compressor);
      noise.start(now);
      return;
    }

    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'triangle';
    const freq = type === 'accent' ? 1320 : type === 'countoff' ? 1560 : 880;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(type === 'accent' ? 0.28 : 0.18, now);
    g.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(g);
    g.connect(this.compressor);
    osc.start(now);
    osc.stop(now + 0.05);
  }
}

export const audioEngine = new JazzAudioEngine();
