import React, { useMemo } from 'react';
import { ChevronLeft, ChevronRight, Info, RotateCcw, Lock, Unlock, Trash2 } from 'lucide-react';
import { DegreeRole, InstrumentId } from '../types';
import { INSTRUMENTS } from '../engine/audioEngine';
import { isBlackKey, midiToName } from '../engine/musicTheory';

export const KEYBOARD_SHORTCUT_MAP: Record<string, number> = {
  a: 0,
  w: 1,
  s: 2,
  e: 3,
  d: 4,
  f: 5,
  t: 6,
  g: 7,
  y: 8,
  h: 9,
  u: 10,
  j: 11,
  k: 12,
  o: 13,
  l: 14,
  p: 15,
  ';': 16,
  "'": 17,
};

interface PianoFooterProps {
  activeNotes: Set<number>;
  highlightNotes: Set<number>;
  badges: Map<number, { label: string; role: DegreeRole }>;
  holdMode: boolean;
  onToggleHold: () => void;
  onReleaseAll: () => void;
  onReplay: () => void;
  instrument: InstrumentId;
  onInstrumentChange: (id: InstrumentId) => void;
  motorOn: boolean;
  onToggleMotor: () => void;
  leslieFast: boolean;
  onToggleLeslie: () => void;
  onOpenInfo: () => void;
  startMidi: number; // visible start white key (default 48 = C3)
  visibleWhiteCount: number;
  onShiftOctave: (delta: number) => void;
  onSetStartMidi: (midi: number) => void;
  keyboardBaseMidi: number;
  onKeyDown: (midi: number) => void;
  onKeyUp: (midi: number) => void;
}

export const PianoFooter: React.FC<PianoFooterProps> = ({
  activeNotes,
  highlightNotes,
  badges,
  holdMode,
  onToggleHold,
  onReleaseAll,
  onReplay,
  instrument,
  onInstrumentChange,
  motorOn,
  onToggleMotor,
  leslieFast,
  onToggleLeslie,
  onOpenInfo,
  startMidi,
  visibleWhiteCount,
  onShiftOctave,
  onSetStartMidi,
  keyboardBaseMidi,
  onKeyDown,
  onKeyUp,
}) => {
  const instMeta = INSTRUMENTS.find((i) => i.id === instrument) ?? INSTRUMENTS[0];

  // Build visible white & black keys from startMidi
  const { whites, blacks, endMidi } = useMemo(() => {
    const w: number[] = [];
    let m = Math.max(21, Math.min(96, startMidi));
    while (isBlackKey(m)) m--;
    while (w.length < visibleWhiteCount && m <= 108) {
      if (!isBlackKey(m)) w.push(m);
      m++;
    }
    const last = w[w.length - 1] ?? 108;
    const b: { midi: number; leftPct: number }[] = [];
    const whiteWidthPct = 100 / Math.max(1, w.length);
    for (let i = 0; i < w.length; i++) {
      const candidate = w[i] + 1;
      if (candidate <= last && isBlackKey(candidate)) {
        b.push({ midi: candidate, leftPct: (i + 1) * whiteWidthPct - whiteWidthPct * 0.32 });
      }
    }
    return { whites: w, blacks: b, endMidi: last };
  }, [startMidi, visibleWhiteCount]);

  // Reverse map from midi -> computer shortcut label
  const shortcutByMidi = useMemo(() => {
    const map = new Map<number, string>();
    for (const [k, offset] of Object.entries(KEYBOARD_SHORTCUT_MAP)) {
      map.set(keyboardBaseMidi + offset, k.toUpperCase());
    }
    return map;
  }, [keyboardBaseMidi]);

  const handleMinimapClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const targetMidi = Math.round(21 + pct * (108 - 21) - 14);
    onSetStartMidi(Math.max(21, Math.min(84, targetMidi)));
  };

  const viewLeftPct = ((whites[0] - 21) / (108 - 21)) * 100;
  const viewWidthPct = ((endMidi - whites[0]) / (108 - 21)) * 100;

  return (
    <footer className="piano-footer" role="contentinfo">
      <div className="piano-toolbar">
        <div className="piano-toolbar-group">
          <button className={`btn sm ${holdMode ? 'active' : ''}`} onClick={onToggleHold}>
            {holdMode ? <Lock size={13} /> : <Unlock size={13} />}
            <span>잡아두기</span>
          </button>
          <button className="btn sm" onClick={onReleaseAll} disabled={activeNotes.size === 0}>
            <Trash2 size={13} />
            <span>모두 놓기</span>
          </button>
          <button className="btn sm" onClick={onReplay} disabled={activeNotes.size === 0}>
            <RotateCcw size={13} />
            <span>다시 듣기</span>
          </button>
        </div>

        <div className="piano-toolbar-group">
          <select
            className="select"
            aria-label="악기 소리"
            value={instrument}
            onChange={(e) => onInstrumentChange(e.target.value as InstrumentId)}
          >
            {INSTRUMENTS.map((inst) => (
              <option key={inst.id} value={inst.id}>
                {inst.ko} · {inst.en}
              </option>
            ))}
          </select>

          {instMeta.hasMotor && (
            <button className={`btn sm ${motorOn ? 'active' : ''}`} onClick={onToggleMotor}>
              모터 {motorOn ? 'ON' : 'OFF'}
            </button>
          )}

          {instMeta.hasLeslie && (
            <button className={`btn sm ${leslieFast ? 'active' : ''}`} onClick={onToggleLeslie}>
              레슬리 {leslieFast ? '빠르게' : '느리게'}
            </button>
          )}

          <button className="btn sm" onClick={onOpenInfo} title="소리와 지연 정보" aria-label="소리와 지연 정보">
            <Info size={13} />
          </button>
        </div>
      </div>

      <div className="minimap-bar">
        <button className="btn sm" onClick={() => onShiftOctave(-1)} title="한 옥타브 아래로 이동 (Z)">
          <ChevronLeft size={14} />
        </button>

        <div className="minimap-track" onClick={handleMinimapClick} title="88건반 미니맵 (클릭하여 이동)">
          <div
            className="minimap-viewport"
            style={{ left: `${Math.max(0, viewLeftPct)}%`, width: `${Math.min(100, viewWidthPct)}%` }}
          />
          {Array.from(activeNotes).map((m) => (
            <div
              key={m}
              className="minimap-dot"
              style={{ left: `${((m - 21) / (108 - 21)) * 100}%` }}
            />
          ))}
        </div>

        <button className="btn sm" onClick={() => onShiftOctave(1)} title="한 옥타브 위로 이동 (X)">
          <ChevronRight size={14} />
        </button>

        <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)', minWidth: 72, textAlign: 'right' }}>
          {midiToName(whites[0])}–{midiToName(endMidi)}
        </span>
      </div>

      <div className="piano-keys-wrapper">
        {whites.map((midi) => {
          const isActive = activeNotes.has(midi);
          const isHigh = highlightNotes.has(midi);
          const badge = badges.get(midi);
          const sc = shortcutByMidi.get(midi);
          return (
            <div
              key={midi}
              className={`white-key ${isActive ? 'active' : ''} ${isHigh ? 'highlight' : ''} ${
                badge ? `role-${badge.role}` : ''
              }`}
              onPointerDown={(e) => {
                e.preventDefault();
                onKeyDown(midi);
              }}
              onPointerUp={() => onKeyUp(midi)}
              onPointerLeave={(e) => {
                if (e.buttons === 1) onKeyUp(midi);
              }}
            >
              {badge && <span className={`degree-badge ${badge.role}`}>{badge.label}</span>}
              {sc && <span className="key-shortcut-hint">{sc}</span>}
              <span className="key-note-label">{midi % 12 === 0 ? midiToName(midi) : ''}</span>
            </div>
          );
        })}

        {blacks.map(({ midi, leftPct }) => {
          const isActive = activeNotes.has(midi);
          const isHigh = highlightNotes.has(midi);
          const badge = badges.get(midi);
          const sc = shortcutByMidi.get(midi);
          const widthPct = (100 / Math.max(1, whites.length)) * 0.64;
          return (
            <div
              key={midi}
              className={`black-key ${isActive ? 'active' : ''} ${isHigh ? 'highlight' : ''} ${
                badge ? `role-${badge.role}` : ''
              }`}
              style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
              onPointerDown={(e) => {
                e.preventDefault();
                e.stopPropagation();
                onKeyDown(midi);
              }}
              onPointerUp={(e) => {
                e.stopPropagation();
                onKeyUp(midi);
              }}
              onPointerLeave={(e) => {
                if (e.buttons === 1) onKeyUp(midi);
              }}
            >
              {badge && <span className={`degree-badge ${badge.role}`}>{badge.label}</span>}
              {sc && <span className="key-shortcut-hint">{sc}</span>}
            </div>
          );
        })}
      </div>
    </footer>
  );
};
