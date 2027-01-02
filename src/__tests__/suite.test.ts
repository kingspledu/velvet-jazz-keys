import { describe, it, expect, beforeEach } from 'vitest';
import {
  QUALITY_DEFS,
  buildChordSpec,
  parseChordSymbol,
  transposeChordSymbol,
  generateVoicing,
  analyzeMidiNotes,
  getDiatonicChords,
  JAZZ_STANDARDS,
  computeVoiceLeadingPath,
  parseGigChartToSections,
  PROGRESSION_PRESETS,
} from '../engine/musicTheory';
import { exportProgressionToMidi, exportLastTakeToMidi } from '../engine/midiExport';
import { parseBleMidiPacket } from '../engine/midiEngine';
import { detectPitchHz, freqToMidiAndCents } from '../engine/vocalPitchEngine';
import {
  STORY_CHAPTERS,
  LEVEL_TEST_STEPS,
  parseCustomBalladLyrics,
  extractYoutubeId,
} from '../engine/storyCurriculum';
import { ChordQuality, VoicingType } from '../types';

describe('Toss-Checker Style: Unit & Regression Suite', () => {
  const qualities = Object.keys(QUALITY_DEFS) as ChordQuality[];
  const voicings: VoicingType[] = ['close', 'shell', 'guide', 'rootless', 'drop2', 'sowhat', 'upper'];

  it('generates valid 88-key MIDI notes across all 12 roots x 16 qualities x 7 voicings (1,344 cases)', () => {
    let count = 0;
    for (let r = 0; r < 12; r++) {
      for (const q of qualities) {
        for (const v of voicings) {
          const notes = generateVoicing(r, q, v, 4);
          expect(notes.length).toBeGreaterThanOrEqual(2);
          for (const n of notes) {
            expect(n).toBeGreaterThanOrEqual(21);
            expect(n).toBeLessThanOrEqual(108);
          }
          count++;
        }
      }
    }
    expect(count).toBe(1344);
  });

  it('accurately round-trips all 192 close-voicing chords through real-time analyzer', () => {
    for (let r = 0; r < 12; r++) {
      for (const q of qualities) {
        const notes = generateVoicing(r, q, 'close', 4);
        const res = analyzeMidiNotes(notes);
        expect(res).not.toBeNull();
        expect(res!.spec.root).toBe(r);
        expect(res!.spec.quality).toBe(q);
      }
    }
  });

  it('regression: distinguishes m7 from M7 / maj7 accurately', () => {
    expect(parseChordSymbol('Dm7')?.quality).toBe('m7');
    expect(parseChordSymbol('Gm7')?.quality).toBe('m7');
    expect(parseChordSymbol('Am7')?.quality).toBe('m7');
    expect(parseChordSymbol('CM7')?.quality).toBe('maj7');
    expect(parseChordSymbol('Cmaj7')?.quality).toBe('maj7');
    expect(parseChordSymbol('Bø7')?.quality).toBe('m7b5');
    expect(parseChordSymbol('C°7')?.quality).toBe('dim7');
    expect(parseChordSymbol('G7alt')?.quality).toBe('7alt');
  });

  it('regression: enharmonic spelling for sharp roots (Bm7b5 9th=C#, Am7 13th=F#)', () => {
    const bm7b5 = buildChordSpec(11, 'm7b5');
    expect(bm7b5.tensions.find((t) => t.degree === '9')?.noteName).toBe('C#');
    const am7 = buildChordSpec(9, 'm7');
    expect(am7.tensions.find((t) => t.degree === '13')?.noteName).toBe('F#');
  });

  it('regression: So What (Cmaj7=E-A-D-G-B) and Upper Structure (Dm7 no Ab clash)', () => {
    const swC = generateVoicing(0, 'maj7', 'sowhat', 4).map((m) => m % 12);
    expect(swC).toEqual([4, 9, 2, 7, 11]);
    expect(swC).not.toContain(10);

    const upD = generateVoicing(2, 'm7', 'upper', 4).map((m) => m % 12);
    expect(upD).not.toContain(8);
  });

  it('verifies all 12 keys Major & Minor diatonic sets have 7 distinct chords', () => {
    for (let k = 0; k < 12; k++) {
      expect(getDiatonicChords(k, 'major')).toHaveLength(7);
      expect(getDiatonicChords(k, 'minor')).toHaveLength(7);
    }
    expect(PROGRESSION_PRESETS).toHaveLength(11);
  });

  it('verifies all 7 built-in Jazz Standards parse and compute voice-leading cleanly', () => {
    expect(JAZZ_STANDARDS).toHaveLength(7);
    for (const std of JAZZ_STANDARDS) {
      for (const sec of std.sections) {
        const parsed = sec.bars.map((b) => parseChordSymbol(b.chord)!);
        expect(parsed.every(Boolean)).toBe(true);
        const path = computeVoiceLeadingPath(parsed);
        expect(path).toHaveLength(parsed.length);
      }
    }
  });

  describe('SMF Type-1 Binary MIDI Exporter', () => {
    let capturedBytes: Uint8Array | null = null;

    beforeEach(() => {
      capturedBytes = null;
      (globalThis as unknown as { Blob: unknown }).Blob = class {
        constructor(parts: ArrayBuffer[]) {
          capturedBytes = new Uint8Array(parts[0]);
        }
      };
      (globalThis as unknown as { URL: unknown }).URL = {
        createObjectURL: () => 'blob:mock',
        revokeObjectURL: () => {},
      };
      (globalThis as unknown as { document: unknown }).document = {
        createElement: () => ({ click() {} }),
        body: { appendChild() {}, removeChild() {} },
      };
    });

    it('exports valid 4-track SMF Type-1 progression MIDI', () => {
      exportProgressionToMidi(
        [
          { symbol: 'Dm7', chordMidis: [62, 65, 69, 72], bassMidi: 38, melodyMidi: 65 },
          { symbol: 'G7', chordMidis: [62, 65, 67, 71], bassMidi: 43, melodyMidi: 71 },
          { symbol: 'Cmaj7', chordMidis: [60, 64, 67, 71], bassMidi: 36, melodyMidi: 64 },
        ],
        128
      );
      expect(capturedBytes).not.toBeNull();
      const bytes = capturedBytes!;
      const dv = new DataView(bytes.buffer);
      expect(String.fromCharCode(...bytes.slice(0, 4))).toBe('MThd');
      expect(dv.getUint16(8)).toBe(1); // Type 1
      expect(dv.getUint16(10)).toBe(4); // 4 tracks
    });

    it('exports valid 2-track SMF Type-1 last-take MIDI', () => {
      exportLastTakeToMidi([
        { timeMs: 100, midi: 60, velocity: 90, on: true },
        { timeMs: 500, midi: 60, velocity: 0, on: false },
      ]);
      expect(capturedBytes).not.toBeNull();
      const dv = new DataView(capturedBytes!.buffer);
      expect(dv.getUint16(10)).toBe(2);
    });
  });
});

describe('Chaos / Fuzz / Resilience Suite (카오스 테스트)', () => {
  it('survives 500 random malformed chord symbols without throwing', () => {
    const alphabet = 'ABCDEFGHabcdefgh#b♭♯7913mMø°+-/()% |?@!$';
    for (let i = 0; i < 500; i++) {
      let s = '';
      const len = i % 12;
      for (let j = 0; j < len; j++) {
        s += alphabet[(i * 31 + j * 17) % alphabet.length];
      }
      expect(() => parseChordSymbol(s)).not.toThrow();
      expect(() => transposeChordSymbol(s, (i % 25) - 12)).not.toThrow();
    }
  });

  it('survives extreme & invalid MIDI note arrays in analyzeMidiNotes', () => {
    const edgeCases = [
      [],
      [60],
      [60, 60, 60],
      [0, 127],
      [21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 31, 32],
      [108, 21, 60],
    ];
    for (const notes of edgeCases) {
      expect(() => analyzeMidiNotes(notes)).not.toThrow();
    }
  });

  it('survives corrupted/empty Gig charts without throwing', () => {
    const badCharts = [
      '',
      '   \n\n  ',
      '|||||',
      '[A] | % | % | % |',
      'N.C. | ??? | Z99 |',
      'A: | Cm7 F7 | Bbmaj7 |\n[B] | % |',
    ];
    for (const c of badCharts) {
      expect(() => parseGigChartToSections(c, 5)).not.toThrow();
    }
  });
});

describe('Story Mode, BLE-MIDI & Vocal Pitch Suite', () => {
  it('parses BLE-MIDI GATT packets including Note On, Note Off, CC64, and running status', () => {
    // Standard single Note On C4 vel 100: [0x80 header, 0x80 ts, 0x90 status, 0x3C C4, 0x64 vel]
    const single = parseBleMidiPacket(new Uint8Array([0x80, 0x80, 0x90, 60, 100]));
    expect(single).toEqual([[0x90, 60, 100]]);

    // Running status chord (C4 + E4 in one packet)
    const running = parseBleMidiPacket(new Uint8Array([0x80, 0x81, 0x90, 60, 90, 64, 92]));
    expect(running).toEqual([
      [0x90, 60, 90],
      [0x90, 64, 92],
    ]);

    // Sustain pedal CC64 down
    const sustain = parseBleMidiPacket(new Uint8Array([0x80, 0x82, 0xb0, 64, 127]));
    expect(sustain).toEqual([[0xb0, 64, 127]]);

    // Malformed packets should never throw
    expect(parseBleMidiPacket(new Uint8Array([]))).toEqual([]);
    expect(parseBleMidiPacket(new Uint8Array([0x00, 0x10, 0x20]))).toEqual([]);
  });

  it('detects accurate vocal pitch from synthetic 440Hz (A4) sine wave', () => {
    const sr = 48000;
    const buf = new Float32Array(2048);
    for (let i = 0; i < buf.length; i++) {
      buf[i] = Math.sin((2 * Math.PI * 440 * i) / sr) * 0.5;
    }
    const hz = detectPitchHz(buf, sr);
    expect(hz).not.toBeNull();
    expect(Math.abs(hz! - 440)).toBeLessThan(5);
    const reading = freqToMidiAndCents(hz!);
    expect(reading.midi).toBe(69);
    expect(reading.noteName).toBe('A4');

    // Silence returns null
    expect(detectPitchHz(new Float32Array(2048), sr)).toBeNull();
  });

  it('validates all 5 built-in Story Chapters, Level Test, Custom Ballad parser & YouTube URL parser', () => {
    expect(LEVEL_TEST_STEPS).toHaveLength(3);
    expect(STORY_CHAPTERS).toHaveLength(5);
    for (const ch of STORY_CHAPTERS) {
      expect(ch.stages.length).toBeGreaterThan(0);
      for (const st of ch.stages) {
        expect(st.steps.length).toBeGreaterThan(0);
        for (const step of st.steps) {
          expect(step.targetMidis.length).toBeGreaterThan(0);
        }
      }
    }

    const custom = parseCustomBalladLyrics(
      '[C] 오늘도 하루가 [G/B] 저물어 가네\n[Am7] 너의 이름을 [Fmaj7] 불러 봐',
      '테스트 발라드',
      72,
      'https://youtu.be/dQw4w9WgXcQ'
    );
    expect(custom.steps).toHaveLength(4);
    expect(custom.steps[0].chordSymbol).toBe('C');
    expect(custom.steps[0].lyric).toBe('오늘도 하루가');
    expect(extractYoutubeId('https://www.youtube.com/watch?v=dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYoutubeId('https://youtu.be/dQw4w9WgXcQ')).toBe('dQw4w9WgXcQ');
    expect(extractYoutubeId('invalid-url')).toBeNull();
  });
});
