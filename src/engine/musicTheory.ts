import {
  AnalyzedChord,
  ChordQuality,
  ChordSpec,
  DegreeRole,
  JazzStandard,
  VoicingType,
} from '../types';

export const NOTE_NAMES_SHARP = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
export const NOTE_NAMES_FLAT = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'G♭', 'G', 'A♭', 'A', 'B♭', 'B'];

export const FLAT_KEYS = new Set([1, 3, 5, 6, 8, 10]); // Db, Eb, F, Gb, Ab, Bb

export function pcName(pc: number, preferFlat = true): string {
  const n = ((pc % 12) + 12) % 12;
  return preferFlat ? NOTE_NAMES_FLAT[n] : NOTE_NAMES_SHARP[n];
}

export function midiToName(midi: number, preferFlat = true): string {
  const oct = Math.floor(midi / 12) - 1;
  return `${pcName(midi % 12, preferFlat)}${oct}`;
}

export function midiToFreq(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export function isBlackKey(midi: number): boolean {
  const pc = ((midi % 12) + 12) % 12;
  return pc === 1 || pc === 3 || pc === 6 || pc === 8 || pc === 10;
}

export const CIRCLE_OF_FOURTHS = [0, 5, 10, 3, 8, 1, 6, 11, 4, 9, 2, 7];

interface QualityDef {
  symbol: string;
  ko: string;
  en: string;
  intervals: number[];
  degrees: string[];
  tensions: { semitone: number; degree: string }[];
  scales: { name: string; ko: string; intervals: number[]; degrees: string[] }[];
}

export const QUALITY_DEFS: Record<ChordQuality, QualityDef> = {
  maj7: {
    symbol: 'maj7',
    ko: '메이저 세븐',
    en: 'Major 7th',
    intervals: [0, 4, 7, 11],
    degrees: ['R', '3', '5', '7'],
    tensions: [
      { semitone: 2, degree: '9' },
      { semitone: 6, degree: '#11' },
      { semitone: 9, degree: '13' },
    ],
    scales: [
      { name: 'Ionian', ko: '아이오니안', intervals: [0, 2, 4, 5, 7, 9, 11], degrees: ['1', '2', '3', '4', '5', '6', '7'] },
      { name: 'Lydian', ko: '리디안', intervals: [0, 2, 4, 6, 7, 9, 11], degrees: ['1', '2', '3', '#4', '5', '6', '7'] },
      { name: 'Major Pentatonic', ko: '메이저 펜타토닉', intervals: [0, 2, 4, 7, 9], degrees: ['1', '2', '3', '5', '6'] },
    ],
  },
  '7': {
    symbol: '7',
    ko: '도미넌트 세븐',
    en: 'Dominant 7th',
    intervals: [0, 4, 7, 10],
    degrees: ['R', '3', '5', '♭7'],
    tensions: [
      { semitone: 2, degree: '9' },
      { semitone: 1, degree: '♭9' },
      { semitone: 3, degree: '#9' },
      { semitone: 6, degree: '#11' },
      { semitone: 9, degree: '13' },
      { semitone: 8, degree: '♭13' },
    ],
    scales: [
      { name: 'Mixolydian', ko: '믹솔리디안', intervals: [0, 2, 4, 5, 7, 9, 10], degrees: ['1', '2', '3', '4', '5', '6', '♭7'] },
      { name: 'Lydian Dominant', ko: '리디안 도미넌트', intervals: [0, 2, 4, 6, 7, 9, 10], degrees: ['1', '2', '3', '#4', '5', '6', '♭7'] },
      { name: 'Altered', ko: '얼터드', intervals: [0, 1, 3, 4, 6, 8, 10], degrees: ['1', '♭9', '#9', '3', '#11', '♭13', '♭7'] },
      { name: 'Half-Whole Dim', ko: '하프-홀 디미니쉬', intervals: [0, 1, 3, 4, 6, 7, 9, 10], degrees: ['1', '♭9', '#9', '3', '#11', '5', '13', '♭7'] },
    ],
  },
  m7: {
    symbol: 'm7',
    ko: '마이너 세븐',
    en: 'Minor 7th',
    intervals: [0, 3, 7, 10],
    degrees: ['R', '♭3', '5', '♭7'],
    tensions: [
      { semitone: 2, degree: '9' },
      { semitone: 5, degree: '11' },
      { semitone: 9, degree: '13' },
    ],
    scales: [
      { name: 'Dorian', ko: '도리안', intervals: [0, 2, 3, 5, 7, 9, 10], degrees: ['1', '2', '♭3', '4', '5', '6', '♭7'] },
      { name: 'Aeolian', ko: '에올리안', intervals: [0, 2, 3, 5, 7, 8, 10], degrees: ['1', '2', '♭3', '4', '5', '♭6', '♭7'] },
      { name: 'Minor Pentatonic', ko: '마이너 펜타토닉', intervals: [0, 3, 5, 7, 10], degrees: ['1', '♭3', '4', '5', '♭7'] },
    ],
  },
  m7b5: {
    symbol: 'm7♭5',
    ko: '하프 디미니쉬',
    en: 'Half-diminished',
    intervals: [0, 3, 6, 10],
    degrees: ['R', '♭3', '♭5', '♭7'],
    tensions: [
      { semitone: 2, degree: '9' },
      { semitone: 5, degree: '11' },
      { semitone: 8, degree: '♭13' },
    ],
    scales: [
      { name: 'Locrian ♮2', ko: '로크리안 ♮2', intervals: [0, 2, 3, 5, 6, 8, 10], degrees: ['1', '9', '♭3', '11', '♭5', '♭13', '♭7'] },
      { name: 'Locrian', ko: '로크리안', intervals: [0, 1, 3, 5, 6, 8, 10], degrees: ['1', '♭2', '♭3', '4', '♭5', '♭6', '♭7'] },
    ],
  },
  dim7: {
    symbol: 'dim7',
    ko: '디미니쉬 세븐',
    en: 'Diminished 7th',
    intervals: [0, 3, 6, 9],
    degrees: ['R', '♭3', '♭5', '𝄫7'],
    tensions: [
      { semitone: 2, degree: '9' },
      { semitone: 5, degree: '11' },
      { semitone: 8, degree: '♭13' },
      { semitone: 11, degree: 'maj7' },
    ],
    scales: [
      { name: 'Whole-Half Dim', ko: '홀-하프 디미니쉬', intervals: [0, 2, 3, 5, 6, 8, 9, 11], degrees: ['1', '2', '♭3', '4', '♭5', '♭6', '6', '7'] },
    ],
  },
  mMaj7: {
    symbol: 'm(maj7)',
    ko: '마이너 메이저 세븐',
    en: 'Minor Major 7th',
    intervals: [0, 3, 7, 11],
    degrees: ['R', '♭3', '5', '7'],
    tensions: [
      { semitone: 2, degree: '9' },
      { semitone: 5, degree: '11' },
      { semitone: 9, degree: '13' },
    ],
    scales: [
      { name: 'Melodic Minor', ko: '멜로딕 마이너', intervals: [0, 2, 3, 5, 7, 9, 11], degrees: ['1', '2', '♭3', '4', '5', '6', '7'] },
      { name: 'Harmonic Minor', ko: '하모닉 마이너', intervals: [0, 2, 3, 5, 7, 8, 11], degrees: ['1', '2', '♭3', '4', '5', '♭6', '7'] },
    ],
  },
  maj6: {
    symbol: '6',
    ko: '메이저 식스',
    en: 'Major 6th',
    intervals: [0, 4, 7, 9],
    degrees: ['R', '3', '5', '6'],
    tensions: [
      { semitone: 2, degree: '9' },
      { semitone: 6, degree: '#11' },
    ],
    scales: [
      { name: 'Ionian', ko: '아이오니안', intervals: [0, 2, 4, 5, 7, 9, 11], degrees: ['1', '2', '3', '4', '5', '6', '7'] },
      { name: 'Major Bebop', ko: '메이저 비밥', intervals: [0, 2, 4, 5, 7, 8, 9, 11], degrees: ['1', '2', '3', '4', '5', '#5', '6', '7'] },
    ],
  },
  m6: {
    symbol: 'm6',
    ko: '마이너 식스',
    en: 'Minor 6th',
    intervals: [0, 3, 7, 9],
    degrees: ['R', '♭3', '5', '6'],
    tensions: [
      { semitone: 2, degree: '9' },
      { semitone: 5, degree: '11' },
    ],
    scales: [
      { name: 'Melodic Minor', ko: '멜로딕 마이너', intervals: [0, 2, 3, 5, 7, 9, 11], degrees: ['1', '2', '♭3', '4', '5', '6', '7'] },
      { name: 'Dorian', ko: '도리안', intervals: [0, 2, 3, 5, 7, 9, 10], degrees: ['1', '2', '♭3', '4', '5', '6', '♭7'] },
    ],
  },
  '7alt': {
    symbol: '7alt',
    ko: '얼터드 도미넌트',
    en: 'Altered Dominant',
    intervals: [0, 4, 8, 10],
    degrees: ['R', '3', '♭13', '♭7'],
    tensions: [
      { semitone: 1, degree: '♭9' },
      { semitone: 3, degree: '#9' },
      { semitone: 6, degree: '#11' },
      { semitone: 8, degree: '♭13' },
    ],
    scales: [
      { name: 'Altered', ko: '얼터드', intervals: [0, 1, 3, 4, 6, 8, 10], degrees: ['1', '♭9', '#9', '3', '#11', '♭13', '♭7'] },
    ],
  },
  '7sus4': {
    symbol: '7sus4',
    ko: '세븐 서스 포',
    en: 'Dominant 7th sus4',
    intervals: [0, 5, 7, 10],
    degrees: ['R', '4', '5', '♭7'],
    tensions: [
      { semitone: 2, degree: '9' },
      { semitone: 9, degree: '13' },
    ],
    scales: [
      { name: 'Mixolydian', ko: '믹솔리디안', intervals: [0, 2, 4, 5, 7, 9, 10], degrees: ['1', '2', '3', '4', '5', '6', '♭7'] },
    ],
  },
  maj: {
    symbol: '',
    ko: '메이저 트라이어드',
    en: 'Major Triad',
    intervals: [0, 4, 7],
    degrees: ['R', '3', '5'],
    tensions: [{ semitone: 2, degree: '9' }, { semitone: 9, degree: '13' }],
    scales: [
      { name: 'Ionian', ko: '아이오니안', intervals: [0, 2, 4, 5, 7, 9, 11], degrees: ['1', '2', '3', '4', '5', '6', '7'] },
    ],
  },
  min: {
    symbol: 'm',
    ko: '마이너 트라이어드',
    en: 'Minor Triad',
    intervals: [0, 3, 7],
    degrees: ['R', '♭3', '5'],
    tensions: [{ semitone: 2, degree: '9' }, { semitone: 5, degree: '11' }],
    scales: [
      { name: 'Dorian', ko: '도리안', intervals: [0, 2, 3, 5, 7, 9, 10], degrees: ['1', '2', '♭3', '4', '5', '6', '♭7'] },
    ],
  },
  dim: {
    symbol: 'dim',
    ko: '디미니쉬 트라이어드',
    en: 'Diminished Triad',
    intervals: [0, 3, 6],
    degrees: ['R', '♭3', '♭5'],
    tensions: [{ semitone: 9, degree: '𝄫7' }],
    scales: [
      { name: 'Locrian', ko: '로크리안', intervals: [0, 1, 3, 5, 6, 8, 10], degrees: ['1', '♭2', '♭3', '4', '♭5', '♭6', '♭7'] },
    ],
  },
  aug: {
    symbol: 'aug',
    ko: '어그멘티드 트라이어드',
    en: 'Augmented Triad',
    intervals: [0, 4, 8],
    degrees: ['R', '3', '#5'],
    tensions: [{ semitone: 2, degree: '9' }],
    scales: [
      { name: 'Whole Tone', ko: '홀톤', intervals: [0, 2, 4, 6, 8, 10], degrees: ['1', '2', '3', '#4', '#5', '♭7'] },
    ],
  },
  sus4: {
    symbol: 'sus4',
    ko: '서스 포',
    en: 'Suspended 4th',
    intervals: [0, 5, 7],
    degrees: ['R', '4', '5'],
    tensions: [{ semitone: 2, degree: '9' }, { semitone: 10, degree: '♭7' }],
    scales: [
      { name: 'Mixolydian', ko: '믹솔리디안', intervals: [0, 2, 4, 5, 7, 9, 10], degrees: ['1', '2', '3', '4', '5', '6', '♭7'] },
    ],
  },
  sus2: {
    symbol: 'sus2',
    ko: '서스 투',
    en: 'Suspended 2nd',
    intervals: [0, 2, 7],
    degrees: ['R', '2', '5'],
    tensions: [{ semitone: 9, degree: '6' }],
    scales: [
      { name: 'Ionian', ko: '아이오니안', intervals: [0, 2, 4, 5, 7, 9, 11], degrees: ['1', '2', '3', '4', '5', '6', '7'] },
    ],
  },
};

export function buildChordSpec(root: number, quality: ChordQuality): ChordSpec {
  const r = ((root % 12) + 12) % 12;
  const def = QUALITY_DEFS[quality];
  const SHARP_ROOTS = new Set([2, 4, 7, 9, 11]); // D, E, G, A, B
  const flat =
    FLAT_KEYS.has(r) ||
    (!SHARP_ROOTS.has(r) && (quality === 'm7' || quality === 'm7b5' || quality === 'dim7' || quality === '7alt'));
  const rootStr = pcName(r, flat);

  const chordTones = def.intervals.map((iv, i) => {
    const pc = (r + iv) % 12;
    const toneFlat = def.degrees[i].includes('♭') || def.degrees[i].includes('𝄫') ? true : def.degrees[i].includes('#') ? false : flat;
    return { degree: def.degrees[i], pc, noteName: pcName(pc, toneFlat) };
  });

  const tensions = def.tensions.map((t) => {
    const pc = (r + t.semitone) % 12;
    const tenFlat = t.degree.includes('#') ? false : t.degree.includes('♭') ? true : !SHARP_ROOTS.has(r) && flat;
    return { degree: t.degree, pc, noteName: pcName(pc, tenFlat) };
  });

  const substitutes: ChordSpec['substitutes'] = [];
  if (quality === 'maj7' || quality === 'maj6') {
    substitutes.push(
      { symbol: `${pcName((r + 9) % 12, flat)}m7`, reason: '나란한조 vi7', root: (r + 9) % 12, quality: 'm7' },
      { symbol: `${pcName((r + 4) % 12, flat)}m7`, reason: '메디언트 iii7', root: (r + 4) % 12, quality: 'm7' }
    );
  } else if (quality === '7' || quality === '7alt') {
    substitutes.push(
      { symbol: `${pcName((r + 6) % 12, true)}7`, reason: '트라이톤 대리 ♭II7', root: (r + 6) % 12, quality: '7' },
      { symbol: `${pcName((r + 4) % 12, flat)}m7♭5`, reason: '3음 기준 반감7', root: (r + 4) % 12, quality: 'm7b5' },
      { symbol: `${pcName((r + 1) % 12, true)}dim7`, reason: '♭9 디미니쉬', root: (r + 1) % 12, quality: 'dim7' }
    );
  } else if (quality === 'm7') {
    substitutes.push(
      { symbol: `${pcName((r + 3) % 12, flat)}maj7`, reason: '상대 장조 ♭IIImaj7', root: (r + 3) % 12, quality: 'maj7' },
      { symbol: `${pcName((r + 5) % 12, flat)}6`, reason: 'IV6 / 9 사운드', root: (r + 5) % 12, quality: 'maj6' }
    );
  } else if (quality === 'm7b5') {
    substitutes.push(
      { symbol: `${pcName((r + 3) % 12, flat)}m6`, reason: '♭3음 기준 m6', root: (r + 3) % 12, quality: 'm6' },
      { symbol: `${pcName((r + 8) % 12, true)}7`, reason: '♭VI9 루트리스', root: (r + 8) % 12, quality: '7' }
    );
  }

  const scales = def.scales.map((s) => ({
    name: s.name,
    koreanName: s.ko,
    pcs: s.intervals.map((iv) => (r + iv) % 12),
    degrees: s.degrees,
  }));

  return {
    root: r,
    quality,
    symbol: `${rootStr}${def.symbol}`,
    koreanName: def.ko,
    englishName: def.en,
    intervals: def.intervals,
    chordTones,
    tensions,
    substitutes,
    scales,
  };
}

/** Parse chord symbols like "Cmaj7", "Dm7", "G7", "Bm7b5", "F#7alt", "Ebmaj7", "Bø7", "C°7" */
export function parseChordSymbol(raw: string): { root: number; quality: ChordQuality } | null {
  const s = raw.trim().replace(/♭/g, 'b').replace(/♯/g, '#').replace(/Δ/g, 'maj7');
  if (!s || s === '%' || s.toUpperCase() === 'N.C.') return null;
  const m = s.match(/^([A-Ga-g])([b#]?)(.*)$/);
  if (!m) return null;
  const letterMap: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
  let root = letterMap[m[1].toUpperCase()];
  if (m[2] === '#') root = (root + 1) % 12;
  if (m[2] === 'b') root = (root + 11) % 12;

  // Strip slash bass for base quality parsing
  const rest = m[3].split('/')[0].trim();
  let quality: ChordQuality = 'maj7';
  if (/^(m7b5|ø7?|min7b5|-7b5)/i.test(rest)) quality = 'm7b5';
  else if (/^(dim7|°7?|o7)/i.test(rest)) quality = 'dim7';
  else if (/^(m\(maj7\)|mmaj7|minmaj7|-maj7)/i.test(rest)) quality = 'mMaj7';
  else if (/^(maj7|maj9|maj13)/i.test(rest) || /^M7/.test(rest)) quality = 'maj7';
  else if (/^(m6|min6|-6)/i.test(rest)) quality = 'm6';
  else if (/^(6|6\/9)/i.test(rest)) quality = 'maj6';
  else if (/^(m7|min7|-7|m9|m11)/i.test(rest)) quality = 'm7';
  else if (/^(7alt|7b9|7#9|7#5|7b13)/i.test(rest)) quality = '7alt';
  else if (/^(7sus4|9sus4|13sus4|sus7)/i.test(rest)) quality = '7sus4';
  else if (/^(7|9|13|7#11)/i.test(rest)) quality = '7';
  else if (/^(m|min|-)$/i.test(rest)) quality = 'min';
  else if (/^(dim|°|o)$/i.test(rest)) quality = 'dim';
  else if (/^(aug|\+)$/i.test(rest)) quality = 'aug';
  else if (/^(sus4|sus)$/i.test(rest)) quality = 'sus4';
  else if (/^(sus2)$/i.test(rest)) quality = 'sus2';
  else if (rest === '') quality = 'maj';

  return { root, quality };
}

export function transposeChordSymbol(raw: string, semitones: number): string {
  const s = raw.trim();
  if (!s || s === '%' || s.toUpperCase() === 'N.C.') return s;
  const parts = s.split('/');
  const parsed = parseChordSymbol(parts[0]);
  if (!parsed) return s;
  const newRoot = ((parsed.root + semitones) % 12 + 12) % 12;
  const rest = parts[0].replace(/^[A-Ga-g][b#♭♯]?/, '');
  let out = `${pcName(newRoot, FLAT_KEYS.has(newRoot))}${rest}`;
  if (parts[1]) {
    const bass = parseChordSymbol(parts[1]);
    if (bass) {
      const nb = ((bass.root + semitones) % 12 + 12) % 12;
      out += `/${pcName(nb, FLAT_KEYS.has(nb))}`;
    }
  }
  return out;
}

/** Generate MIDI notes for a given chord and voicing style */
export function generateVoicing(
  root: number,
  quality: ChordQuality,
  voicing: VoicingType,
  baseOctave = 4
): number[] {
  const def = QUALITY_DEFS[quality];
  const baseC = (baseOctave + 1) * 12; // e.g., octave 4 -> 60 (C4)
  let rootMidi = baseC + (((root % 12) + 12) % 12);
  if (rootMidi > baseC + 7) rootMidi -= 12; // keep centered near C4/F3

  const third = def.intervals[1] ?? 4;
  const fifth = def.intervals[2] ?? 7;
  const seventh = def.intervals[3] ?? 11;
  const ninth = quality === '7alt' ? 1 : 2;
  const thirteenth = quality === '7alt' ? 8 : 9;

  switch (voicing) {
    case 'close':
      return def.intervals.map((iv) => rootMidi + iv);

    case 'shell': {
      // R - 3 - 7 (or R - 7 - 3)
      const bass = rootMidi - 12;
      return [bass, bass + third, bass + seventh].map((n) => (n < 48 ? n + 12 : n));
    }

    case 'guide': {
      // Just 3rd & 7th in middle register
      let n3 = 60 + ((root + third) % 12);
      let n7 = 60 + ((root + seventh) % 12);
      if (n7 < n3) n7 += 12;
      if (n7 - n3 > 9) n3 += 12;
      return [n3, n7].sort((a, b) => a - b);
    }

    case 'rootless': {
      // Bill Evans A-form: 3 - 5 - 7 - 9 (for dom7: 3 - 13 - b7 - 9)
      const notes =
        quality === '7' || quality === '7alt'
          ? [rootMidi + third, rootMidi + thirteenth, rootMidi + seventh, rootMidi + 12 + ninth]
          : [rootMidi + third, rootMidi + fifth, rootMidi + seventh, rootMidi + 12 + ninth];
      return notes.map((n) => (n > 74 ? n - 12 : n)).sort((a, b) => a - b);
    }

    case 'drop2': {
      const close = def.intervals.map((iv) => rootMidi + iv);
      if (close.length < 4) return close;
      const dropped = [close[2] - 12, close[0], close[1], close[3]];
      return dropped.sort((a, b) => a - b);
    }

    case 'sowhat': {
      // Bill Evans "So What" quartal voicing: 3 stacked 4ths + major 3rd on top
      // Minor7: R - 11 - b7 - b3 - 5; Major7: 3 - 13 - 9 - 5 - 7 (E-A-D-G-B on Cmaj7)
      const start =
        quality === 'maj7' || quality === 'maj6' || quality === 'maj'
          ? rootMidi - 8 // starts on 3rd (e.g., E3 on Cmaj7 -> E3 A3 D4 G4 B4)
          : rootMidi - 12; // starts on Root (e.g., D3 on Dm7 -> D3 G3 C4 F4 A4)
      const base = start < 48 ? start + 12 : start;
      return [base, base + 5, base + 10, base + 15, base + 19];
    }

    case 'upper': {
      // LH guide tones (3 + 7) + RH musically consonant upper triad
      const lh3 = rootMidi - 12 + third;
      const lh7 = rootMidi - 12 + seventh;
      let uRoot = rootMidi + 2; // II major triad for dominant (9, #11, 13)
      if (quality === 'maj7' || quality === 'maj6') uRoot = rootMidi + 7; // V major triad (5, 7, 9)
      else if (quality === 'm7') uRoot = rootMidi + 5; // IV major triad (11, 13, R — Dorian upper structure)
      else if (quality === '7alt') uRoot = rootMidi + 8; // bVI major triad (b13, R, #9)
      else if (quality === 'm7b5') uRoot = rootMidi + 10; // bVII major triad (b7, 9, 11)
      return [lh3, lh7, uRoot, uRoot + 4, uRoot + 7].sort((a, b) => a - b);
    }

    default:
      return def.intervals.map((iv) => rootMidi + iv);
  }
}

/** Real-time chord & voicing analyzer from active MIDI notes */
export function analyzeMidiNotes(notes: number[]): AnalyzedChord | null {
  if (notes.length < 2) return null;
  const sorted = [...new Set(notes)].sort((a, b) => a - b);
  const bassPc = sorted[0] % 12;
  const pcs = [...new Set(sorted.map((n) => n % 12))];

  const candidateQualities: ChordQuality[] = [
    'maj7', '7', 'm7', 'm7b5', 'dim7', 'mMaj7', 'maj6', 'm6', '7sus4', '7alt',
    'maj', 'min', 'dim', 'aug', 'sus4', 'sus2',
  ];

  let best: { root: number; quality: ChordQuality; score: number } | null = null;

  for (let r = 0; r < 12; r++) {
    const relSet = new Set(pcs.map((p) => (p - r + 12) % 12));
    for (const q of candidateQualities) {
      const def = QUALITY_DEFS[q];
      const req = def.intervals;
      let matched = 0;
      for (const iv of req) {
        if (relSet.has(iv)) matched++;
      }
      if (matched < Math.min(3, req.length) && !(pcs.length === 2 && matched === 2)) continue;
      const extra = pcs.length - matched;
      let score = matched * 12 - extra * 4;
      if (r === bassPc) score += 8; // prefer root in bass
      if (matched === req.length && extra === 0) score += 10;
      // Bonus for valid extensions/tensions
      for (const iv of relSet) {
        if (!req.includes(iv) && def.tensions.some((t) => t.semitone === iv)) {
          score += 3;
        }
      }
      if (!best || score > best.score) {
        best = { root: r, quality: q, score };
      }
    }
  }

  if (!best) return null;
  const spec = buildChordSpec(best.root, best.quality);
  const def = QUALITY_DEFS[best.quality];

  // Determine voicing label & degree badges
  const badges = new Map<number, { label: string; role: DegreeRole }>();
  const degreeOrder: string[] = [];

  for (const midi of sorted) {
    const iv = ((midi % 12) - best.root + 12) % 12;
    const ctIdx = def.intervals.indexOf(iv);
    if (ctIdx >= 0) {
      const deg = def.degrees[ctIdx];
      badges.set(midi, { label: deg, role: iv === 0 ? 'root' : 'chord' });
      degreeOrder.push(deg);
    } else {
      const ten = def.tensions.find((t) => t.semitone === iv);
      const deg = ten ? ten.degree : `+${iv}`;
      badges.set(midi, { label: deg, role: 'tension' });
      degreeOrder.push(deg);
    }
  }

  const span = sorted[sorted.length - 1] - sorted[0];
  let voicingLabelKo = '오픈 보이싱';
  let voicingLabelEn = 'Open voicing';
  if (span <= 12) {
    voicingLabelKo = bassPc === best.root ? '클로즈 보이싱 기본형' : '클로즈 보이싱 전위형';
    voicingLabelEn = bassPc === best.root ? 'Close position, root position' : 'Close position, inversion';
  } else if (sorted.length === 3 && degreeOrder.includes('R') && (degreeOrder.includes('7') || degreeOrder.includes('♭7'))) {
    voicingLabelKo = '셸 보이싱';
    voicingLabelEn = 'Shell voicing';
  } else if (sorted.length === 4 && span > 12 && span <= 18) {
    voicingLabelKo = '드롭 2 보이싱';
    voicingLabelEn = 'Drop 2 voicing';
  }

  // Rootless alternative (e.g., Cmaj7 -> Am9 rootless A form, Em7 -> Cmaj9 rootless)
  let rootlessAlt: AnalyzedChord['rootlessAlt'];
  if (best.quality === 'maj7') {
    const altRoot = (best.root + 9) % 12;
    rootlessAlt = {
      symbol: `${pcName(altRoot, FLAT_KEYS.has(altRoot))}m9`,
      labelKo: '루트리스 A형',
      labelEn: 'Rootless, A form',
      root: altRoot,
      quality: 'm7',
    };
  } else if (best.quality === 'm7') {
    const altRoot = (best.root + 8) % 12;
    rootlessAlt = {
      symbol: `${pcName(altRoot, FLAT_KEYS.has(altRoot))}maj9`,
      labelKo: '루트리스 A형',
      labelEn: 'Rootless, A form',
      root: altRoot,
      quality: 'maj7',
    };
  } else if (best.quality === 'm7b5') {
    const altRoot = (best.root + 8) % 12;
    rootlessAlt = {
      symbol: `${pcName(altRoot, true)}9`,
      labelKo: '도미넌트 루트리스',
      labelEn: 'Dominant rootless',
      root: altRoot,
      quality: '7',
    };
  }

  return {
    spec,
    voicingLabelKo,
    voicingLabelEn,
    voicingDegrees: degreeOrder.join(' · '),
    rootlessAlt,
    badges,
  };
}

/** Diatonic chords for a key */
export function getDiatonicChords(key: number, mode: 'major' | 'minor') {
  const majorSteps: { iv: number; q: ChordQuality; roman: string }[] = [
    { iv: 0, q: 'maj7', roman: 'Imaj7' },
    { iv: 2, q: 'm7', roman: 'ii7' },
    { iv: 4, q: 'm7', roman: 'iii7' },
    { iv: 5, q: 'maj7', roman: 'IVmaj7' },
    { iv: 7, q: '7', roman: 'V7' },
    { iv: 9, q: 'm7', roman: 'vi7' },
    { iv: 11, q: 'm7b5', roman: 'viiø7' },
  ];
  const minorSteps: { iv: number; q: ChordQuality; roman: string }[] = [
    { iv: 0, q: 'm7', roman: 'im7' },
    { iv: 2, q: 'm7b5', roman: 'iiø7' },
    { iv: 3, q: 'maj7', roman: '♭IIImaj7' },
    { iv: 5, q: 'm7', roman: 'iv7' },
    { iv: 7, q: '7', roman: 'V7' },
    { iv: 8, q: 'maj7', roman: '♭VImaj7' },
    { iv: 10, q: '7', roman: '♭VII7' },
  ];
  const steps = mode === 'major' ? majorSteps : minorSteps;
  return steps.map((s) => {
    const r = (key + s.iv) % 12;
    return { ...s, root: r, spec: buildChordSpec(r, s.q) };
  });
}

export interface ProgressionPreset {
  id: string;
  nameKo: string;
  nameEn: string;
  steps: { iv: number; q: ChordQuality }[];
}

export const PROGRESSION_PRESETS: ProgressionPreset[] = [
  { id: '251', nameKo: '투-파이브-원 (ii–V–I)', nameEn: 'ii–V–I', steps: [{ iv: 2, q: 'm7' }, { iv: 7, q: '7' }, { iv: 0, q: 'maj7' }] },
  { id: '1625', nameKo: '턴어라운드 (I–vi–ii–V)', nameEn: 'I–vi–ii–V turnaround', steps: [{ iv: 0, q: 'maj7' }, { iv: 9, q: 'm7' }, { iv: 2, q: 'm7' }, { iv: 7, q: '7' }] },
  { id: '1625_dom', nameKo: 'VI7 턴어라운드 (I–VI7–ii–V)', nameEn: 'Turnaround with VI7', steps: [{ iv: 0, q: 'maj7' }, { iv: 9, q: '7' }, { iv: 2, q: 'm7' }, { iv: 7, q: '7' }] },
  { id: '36251', nameKo: 'iii–vi–ii–V–I', nameEn: 'iii–vi–ii–V–I', steps: [{ iv: 4, q: 'm7' }, { iv: 9, q: 'm7' }, { iv: 2, q: 'm7' }, { iv: 7, q: '7' }, { iv: 0, q: 'maj7' }] },
  { id: 'dom_chain', nameKo: '도미넌트 체인 (III7–VI7–II7–V7)', nameEn: 'Dominant chain', steps: [{ iv: 4, q: '7' }, { iv: 9, q: '7' }, { iv: 2, q: '7' }, { iv: 7, q: '7' }] },
  { id: 'rhythm_a', nameKo: '리듬 체인지 A (1–4마디)', nameEn: 'Rhythm changes A bars 1–4', steps: [{ iv: 0, q: 'maj6' }, { iv: 9, q: '7' }, { iv: 2, q: 'm7' }, { iv: 7, q: '7' }, { iv: 4, q: 'm7' }, { iv: 9, q: '7' }, { iv: 2, q: 'm7' }, { iv: 7, q: '7' }] },
  { id: 'min25_to_ii', nameKo: 'ii로 가는 마이너 2-5', nameEn: 'Minor ii–V into ii', steps: [{ iv: 4, q: 'm7b5' }, { iv: 9, q: '7alt' }, { iv: 2, q: 'm7' }, { iv: 7, q: '7' }] },
  { id: 'tritone', nameKo: '트라이톤 대리 (ii–♭II7–I)', nameEn: 'Tritone sub ii–♭II7–I', steps: [{ iv: 2, q: 'm7' }, { iv: 1, q: '7' }, { iv: 0, q: 'maj7' }] },
  { id: 'backdoor', nameKo: '백도어 진행 (iv–♭VII7–I)', nameEn: 'Backdoor iv–♭VII7–I', steps: [{ iv: 5, q: 'm7' }, { iv: 10, q: '7' }, { iv: 0, q: 'maj7' }] },
  { id: 'sdm', nameKo: '서브도미넌트 마이너 (IV–iv–I)', nameEn: 'Subdominant minor IV–iv–I', steps: [{ iv: 5, q: 'maj7' }, { iv: 5, q: 'm6' }, { iv: 0, q: 'maj7' }] },
  { id: 'out_iv_backdoor', nameKo: 'IV로 나갔다 백도어로 귀환', nameEn: 'Out to IV, home by backdoor', steps: [{ iv: 0, q: 'maj7' }, { iv: 0, q: '7' }, { iv: 5, q: 'maj7' }, { iv: 5, q: 'm7' }, { iv: 10, q: '7' }, { iv: 0, q: 'maj7' }] },
];

export const JAZZ_STANDARDS: JazzStandard[] = [
  {
    id: 'autumn-leaves',
    title: 'Autumn Leaves',
    key: 7, // G minor / Bb major
    mode: 'minor',
    tempo: 132,
    meter: '4/4',
    sections: [
      { id: 'A', label: 'A', bars: [{ chord: 'Cm7' }, { chord: 'F7' }, { chord: 'B♭maj7' }, { chord: 'E♭maj7' }, { chord: 'Am7♭5' }, { chord: 'D7' }, { chord: 'Gm7' }, { chord: 'Gm7' }] },
      { id: 'B', label: 'B', bars: [{ chord: 'Am7♭5' }, { chord: 'D7' }, { chord: 'Gm7' }, { chord: 'Gm7' }, { chord: 'Cm7' }, { chord: 'F7' }, { chord: 'B♭maj7' }, { chord: 'E♭maj7' }] },
      { id: 'C', label: 'C', bars: [{ chord: 'Am7♭5' }, { chord: 'D7' }, { chord: 'Gm7' }, { chord: 'C7' }, { chord: 'Fm7' }, { chord: 'B♭7' }, { chord: 'E♭maj7' }, { chord: 'D7alt' }] },
    ],
  },
  {
    id: 'blue-bossa',
    title: 'Blue Bossa',
    key: 0,
    mode: 'minor',
    tempo: 140,
    meter: '4/4',
    sections: [
      { id: 'A', label: 'A', bars: [{ chord: 'Cm7' }, { chord: 'Cm7' }, { chord: 'Fm7' }, { chord: 'Fm7' }, { chord: 'Dm7♭5' }, { chord: 'G7alt' }, { chord: 'Cm7' }, { chord: 'Cm7' }] },
      { id: 'B', label: 'B', bars: [{ chord: 'E♭m7' }, { chord: 'A♭7' }, { chord: 'D♭maj7' }, { chord: 'D♭maj7' }, { chord: 'Dm7♭5' }, { chord: 'G7alt' }, { chord: 'Cm7' }, { chord: 'G7alt' }] },
    ],
  },
  {
    id: 'all-of-me',
    title: 'All Of Me',
    key: 0,
    mode: 'major',
    tempo: 128,
    meter: '4/4',
    sections: [
      { id: 'A', label: 'A', bars: [{ chord: 'Cmaj7' }, { chord: 'Cmaj7' }, { chord: 'E7' }, { chord: 'E7' }, { chord: 'A7' }, { chord: 'A7' }, { chord: 'Dm7' }, { chord: 'Dm7' }] },
      { id: 'B', label: 'B', bars: [{ chord: 'E7' }, { chord: 'E7' }, { chord: 'Am7' }, { chord: 'Am7' }, { chord: 'D7' }, { chord: 'D7' }, { chord: 'Dm7' }, { chord: 'G7' }] },
      { id: 'C', label: 'C', bars: [{ chord: 'Fmaj7' }, { chord: 'Fm6' }, { chord: 'Em7' }, { chord: 'A7' }, { chord: 'Dm7' }, { chord: 'G7' }, { chord: 'Cmaj7' }, { chord: 'G7' }] },
    ],
  },
  {
    id: 'fly-me',
    title: 'Fly Me To The Moon',
    key: 0,
    mode: 'major',
    tempo: 124,
    meter: '4/4',
    sections: [
      { id: 'A', label: 'A', bars: [{ chord: 'Am7' }, { chord: 'Dm7' }, { chord: 'G7' }, { chord: 'Cmaj7' }, { chord: 'Fmaj7' }, { chord: 'Bm7♭5' }, { chord: 'E7' }, { chord: 'Am7' }] },
      { id: 'B', label: 'B', bars: [{ chord: 'Dm7' }, { chord: 'G7' }, { chord: 'Cmaj7' }, { chord: 'A7' }, { chord: 'Dm7' }, { chord: 'G7' }, { chord: 'Cmaj7' }, { chord: 'E7' }] },
    ],
  },
  {
    id: 'there-will-never',
    title: 'There Will Never Be Another You',
    key: 3, // Eb
    mode: 'major',
    tempo: 150,
    meter: '4/4',
    sections: [
      { id: 'A', label: 'A', bars: [{ chord: 'E♭maj7' }, { chord: 'E♭maj7' }, { chord: 'Dm7♭5' }, { chord: 'G7alt' }, { chord: 'Cm7' }, { chord: 'Cm7' }, { chord: 'B♭m7' }, { chord: 'E♭7' }] },
      { id: 'B', label: 'B', bars: [{ chord: 'A♭maj7' }, { chord: 'D♭7' }, { chord: 'E♭maj7' }, { chord: 'Cm7' }, { chord: 'F7' }, { chord: 'F7' }, { chord: 'Fm7' }, { chord: 'B♭7' }] },
    ],
  },
  {
    id: 'honeysuckle-rose',
    title: 'Honeysuckle Rose',
    key: 5, // F
    mode: 'major',
    tempo: 144,
    meter: '4/4',
    sections: [
      { id: 'A', label: 'A', bars: [{ chord: 'Gm7' }, { chord: 'C7' }, { chord: 'Gm7' }, { chord: 'C7' }, { chord: 'Fmaj7' }, { chord: 'B♭7' }, { chord: 'Fmaj7' }, { chord: 'C7' }] },
      { id: 'B', label: 'B', bars: [{ chord: 'F7' }, { chord: 'F7' }, { chord: 'B♭maj7' }, { chord: 'B♭maj7' }, { chord: 'G7' }, { chord: 'G7' }, { chord: 'Gm7' }, { chord: 'C7' }] },
    ],
  },
  {
    id: 'cherokee',
    title: 'Cherokee',
    key: 10, // Bb
    mode: 'major',
    tempo: 180,
    meter: '4/4',
    sections: [
      { id: 'A', label: 'A', bars: [{ chord: 'B♭maj7' }, { chord: 'Fm7' }, { chord: 'B♭7' }, { chord: 'E♭maj7' }, { chord: 'A♭7' }, { chord: 'B♭maj7' }, { chord: 'C7' }, { chord: 'Cm7' }] },
      { id: 'B', label: 'B', bars: [{ chord: 'C#m7' }, { chord: 'F#7' }, { chord: 'Bmaj7' }, { chord: 'Bm7' }, { chord: 'E7' }, { chord: 'Amaj7' }, { chord: 'Am7' }, { chord: 'D7' }] },
    ],
  },
];

/** Compute smooth single-voice melody / guide-tone path across a sequence of chords */
export function computeVoiceLeadingPath(
  chords: { root: number; quality: ChordQuality }[],
  startMidi?: number
): number[] {
  if (chords.length === 0) return [];
  const path: number[] = [];
  const firstDef = QUALITY_DEFS[chords[0].quality];
  let current =
    startMidi ??
    60 + ((chords[0].root + (firstDef.intervals[1] ?? 4)) % 12); // default start on 3rd near C4-B4
  path.push(current);

  for (let i = 1; i < chords.length; i++) {
    const c = chords[i];
    const def = QUALITY_DEFS[c.quality];
    // Prefer chord tones (especially 3rd and 7th) closest to current pitch
    const candidates: number[] = [];
    for (const iv of def.intervals) {
      const pc = (c.root + iv) % 12;
      for (let oct = 4; oct <= 6; oct++) {
        const m = oct * 12 + pc;
        if (m >= 55 && m <= 79) candidates.push(m);
      }
    }
    let best = candidates[0] ?? current;
    let bestDist = Infinity;
    for (const cand of candidates) {
      const d = Math.abs(cand - current);
      if (d < bestDist) {
        bestDist = d;
        best = cand;
      }
    }
    current = best;
    path.push(current);
  }
  return path;
}

/** Parse user Gig chordChart text (e.g. "[A] | Cm7 | F7 | Bbmaj7 | % |") into SongSections */
export function parseGigChartToSections(chart: string, transposeSemitones = 0): { id: string; label: string; bars: { chord: string }[] }[] {
  const lines = chart.split('\n').map((l) => l.trim()).filter(Boolean);
  const sections: { id: string; label: string; bars: { chord: string }[] }[] = [];
  let currentLabel = 'A';
  let currentBars: { chord: string }[] = [];

  const flush = () => {
    if (currentBars.length > 0) {
      sections.push({ id: `${currentLabel}-${sections.length}`, label: currentLabel, bars: currentBars });
      currentBars = [];
    }
  };

  for (const line of lines) {
    const secMatch = line.match(/^\[([^\]]+)\]\s*(.*)$/) || line.match(/^([A-Za-z0-9]+):\s*(.*)$/);
    let content = line;
    if (secMatch) {
      flush();
      currentLabel = secMatch[1];
      content = secMatch[2];
    }
    const tokens = content.split('|').map((t) => t.trim()).filter(Boolean);
    for (const tok of tokens) {
      const chordsInBar = tok.split(/\s+/).filter(Boolean);
      for (const ch of chordsInBar) {
        const resolved = ch === '%' && currentBars.length > 0
          ? currentBars[currentBars.length - 1].chord
          : transposeSemitones !== 0
          ? transposeChordSymbol(ch, transposeSemitones)
          : ch;
        currentBars.push({ chord: resolved });
      }
    }
  }
  flush();
  return sections;
}
