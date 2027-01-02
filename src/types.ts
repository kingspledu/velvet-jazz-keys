export type AppMode = 'story' | 'play' | 'harmony' | 'voicings' | '251' | 'training' | 'gig';

export type InstrumentId =
  | 'ep'
  | 'rhodes'
  | 'grand'
  | 'upright'
  | 'vibraphone'
  | 'organ_jazz'
  | 'organ_ballad'
  | 'organ_gospel';

export type BufferProfile = 'quickest' | 'safer';

export type ChordQuality =
  | 'maj7'
  | '7'
  | 'm7'
  | 'm7b5'
  | 'dim7'
  | 'mMaj7'
  | 'maj6'
  | 'm6'
  | '7alt'
  | '7sus4'
  | 'maj'
  | 'min'
  | 'dim'
  | 'aug'
  | 'sus4'
  | 'sus2';

export type VoicingType =
  | 'close'
  | 'shell'
  | 'guide'
  | 'rootless'
  | 'drop2'
  | 'sowhat'
  | 'upper';

export type DegreeRole = 'root' | 'chord' | 'tension';

export interface NoteBadge {
  midi: number;
  label: string;
  role: DegreeRole;
}

export interface ChordSpec {
  root: number; // 0..11
  quality: ChordQuality;
  symbol: string;
  koreanName: string;
  englishName: string;
  intervals: number[]; // semitones from root
  chordTones: { degree: string; pc: number; noteName: string }[];
  tensions: { degree: string; pc: number; noteName: string }[];
  substitutes: { symbol: string; reason: string; root: number; quality: ChordQuality }[];
  scales: { name: string; koreanName: string; pcs: number[]; degrees: string[] }[];
}

export interface AnalyzedChord {
  spec: ChordSpec;
  voicingLabelKo: string;
  voicingLabelEn: string;
  voicingDegrees: string;
  rootlessAlt?: {
    symbol: string;
    labelKo: string;
    labelEn: string;
    root: number;
    quality: ChordQuality;
  };
  badges: Map<number, { label: string; role: DegreeRole }>;
}

export interface SongSection {
  id: string;
  label: string;
  bars: { chord: string; beats?: number }[];
}

export interface JazzStandard {
  id: string;
  title: string;
  key: number; // 0..11
  mode: 'major' | 'minor';
  tempo: number;
  meter: '4/4' | '3/4';
  sections: SongSection[];
  isUserGig?: boolean;
}

export interface ArrangementPart {
  id: string;
  name: string;
  bars: string;
  cue: string;
}

export interface GigSong {
  id: string;
  title: string;
  mode: 'major' | 'minor';
  sungKey: number;
  writtenKey: number;
  feel: string;
  tempo: number;
  meter: '4/4' | '3/4';
  chorusBars: number;
  firstNoteMidi: number;
  arrangement: ArrangementPart[];
  ending: string;
  notes: string;
  chordChart: string;
}

export interface GigSetItem {
  id: string;
  songId: string;
  overrideKey?: number;
}

export interface GigSet {
  id: string;
  name: string;
  items: GigSetItem[];
}

export type MidiActionId =
  | 'replay'
  | 'releaseAll'
  | 'toggleHold'
  | 'octaveDown'
  | 'octaveUp'
  | 'nextView'
  | 'nextItem'
  | 'prevItem'
  | 'startStop'
  | 'keyChord1'
  | 'keyChord2'
  | 'keyChord3'
  | 'keyChord4'
  | 'keyChord5'
  | 'keyChord6'
  | 'keyChord7'
  | 'nextInstrument'
  | 'toggleMotorLeslie'
  | 'volumeCC'
  | 'harmonyKeyCC'
  | 'scrollKeysCC';

export interface MidiMapping {
  type: 'note' | 'cc';
  number: number;
  channel?: number;
}

export interface RecordedMidiEvent {
  timeMs: number;
  midi: number;
  velocity: number;
  on: boolean;
}
