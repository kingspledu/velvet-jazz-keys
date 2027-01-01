import React, { useEffect, useMemo, useState } from 'react';
import { Volume2, Play, SkipForward, Eye, EyeOff, CheckCircle2 } from 'lucide-react';
import { ChordQuality, VoicingType } from '../types';
import {
  buildChordSpec,
  CIRCLE_OF_FOURTHS,
  generateVoicing,
  midiToName,
  pcName,
} from '../engine/musicTheory';

interface VoicingsViewProps {
  activeSongBars: { root: number; quality: ChordQuality; symbol: string }[];
  activeNotes: number[];
  onPlayNotes: (notes: number[], mode?: 'block' | 'arpeggio') => void;
  onHighlightNotes: (notes: number[]) => void;
  presetLaunch?: { voicing: VoicingType; practice: PracticeMode; token: number } | null;
  navSignal?: { dir: 'next' | 'prev'; token: number };
}

type PracticeMode = '251_major' | '251_minor' | 'blues' | 'one_chord' | 'my_song';

const VOICING_LIST: { id: VoicingType; ko: string; en: string }[] = [
  { id: 'close', ko: '클로즈', en: 'Close position' },
  { id: 'shell', ko: '셸', en: 'Shell' },
  { id: 'guide', ko: '가이드 톤', en: 'Guide tones' },
  { id: 'rootless', ko: '루트리스', en: 'Rootless' },
  { id: 'drop2', ko: '드롭 2', en: 'Drop 2' },
  { id: 'sowhat', ko: '소왓', en: 'So What' },
  { id: 'upper', ko: '어퍼 스트럭처', en: 'Upper structure' },
];

export const VoicingsView: React.FC<VoicingsViewProps> = ({
  activeSongBars,
  activeNotes,
  onPlayNotes,
  onHighlightNotes,
  presetLaunch,
  navSignal,
}) => {
  const [voicing, setVoicing] = useState<VoicingType>('rootless');
  const [practice, setPractice] = useState<PracticeMode>('251_major');
  const [keyOrder, setKeyOrder] = useState<'fourths' | 'random'>('fourths');
  const [keyIndex, setKeyIndex] = useState(0);
  const [chordIdx, setChordIdx] = useState(0);
  const [showNotes, setShowNotes] = useState(true);
  const [matchedFeedback, setMatchedFeedback] = useState(false);

  useEffect(() => {
    if (presetLaunch && presetLaunch.token > 0) {
      setVoicing(presetLaunch.voicing);
      setPractice(presetLaunch.practice);
      setChordIdx(0);
    }
  }, [presetLaunch?.token]);

  const currentKey = CIRCLE_OF_FOURTHS[keyIndex % 12];

  const progression = useMemo(() => {
    if (practice === 'my_song' && activeSongBars.length > 0) {
      return activeSongBars.map((b) => ({
        root: b.root,
        quality: b.quality,
        symbol: b.symbol,
        notes: generateVoicing(b.root, b.quality, voicing, 4),
      }));
    }
    const k = currentKey;
    const raw: { root: number; quality: ChordQuality }[] =
      practice === '251_major'
        ? [
            { root: (k + 2) % 12, quality: 'm7' },
            { root: (k + 7) % 12, quality: '7' },
            { root: k, quality: 'maj7' },
          ]
        : practice === '251_minor'
        ? [
            { root: (k + 2) % 12, quality: 'm7b5' },
            { root: (k + 7) % 12, quality: '7alt' },
            { root: k, quality: 'm7' },
          ]
        : practice === 'blues'
        ? [
            { root: k, quality: '7' },
            { root: (k + 5) % 12, quality: '7' },
            { root: k, quality: '7' },
            { root: (k + 5) % 12, quality: '7' },
            { root: (k + 2) % 12, quality: 'm7' },
            { root: (k + 7) % 12, quality: '7' },
            { root: k, quality: '7' },
          ]
        : [{ root: k, quality: 'maj7' }];

    return raw.map((c) => ({
      ...c,
      symbol: buildChordSpec(c.root, c.quality).symbol,
      notes: generateVoicing(c.root, c.quality, voicing, 4),
    }));
  }, [practice, currentKey, voicing, activeSongBars]);

  const activeChord = progression[chordIdx % progression.length] ?? progression[0];
  const nextChord = progression[(chordIdx + 1) % progression.length];

  // Auto-detect when the user plays the target voicing pitch classes on the keyboard/MIDI
  useEffect(() => {
    if (!activeChord || activeNotes.length < Math.min(2, activeChord.notes.length)) return;
    const playedPcs = new Set(activeNotes.map((m) => m % 12));
    const targetPcs = [...new Set(activeChord.notes.map((m) => m % 12))];
    const allMatched = targetPcs.every((pc) => playedPcs.has(pc));
    if (allMatched && !matchedFeedback) {
      setMatchedFeedback(true);
      const t = window.setTimeout(() => {
        setMatchedFeedback(false);
        handleNext();
      }, 550);
      return () => window.clearTimeout(t);
    }
  }, [activeNotes, activeChord]);

  useEffect(() => {
    if (!navSignal || navSignal.token === 0) return;
    if (navSignal.dir === 'next') handleNext();
    else setChordIdx((i) => Math.max(0, i - 1));
  }, [navSignal?.token]);

  const handleListen = () => {
    onPlayNotes(activeChord.notes, 'block');
    if (showNotes) onHighlightNotes(activeChord.notes);
  };

  const handleHearProgression = () => {
    progression.forEach((ch, idx) => {
      window.setTimeout(() => {
        setChordIdx(idx);
        onPlayNotes(ch.notes, 'block');
        if (showNotes) onHighlightNotes(ch.notes);
      }, idx * 1000);
    });
  };

  const handleNext = () => {
    if (chordIdx + 1 < progression.length) {
      const nextI = chordIdx + 1;
      setChordIdx(nextI);
      if (showNotes) onHighlightNotes(progression[nextI].notes);
    } else {
      setChordIdx(0);
      if (keyOrder === 'fourths') {
        setKeyIndex((i) => (i + 1) % 12);
      } else {
        setKeyIndex(Math.floor(Math.random() * 12));
      }
    }
  };

  // Compute voice-leading hint between activeChord and nextChord
  const voiceLeadHint = useMemo(() => {
    if (!activeChord || !nextChord || progression.length < 2) return null;
    const moves: string[] = [];
    for (const n1 of activeChord.notes) {
      let best = nextChord.notes[0];
      let bestD = 99;
      for (const n2 of nextChord.notes) {
        if (Math.abs(n2 - n1) < bestD) {
          bestD = Math.abs(n2 - n1);
          best = n2;
        }
      }
      if (bestD === 1) {
        moves.push(`${midiToName(n1)} → ${midiToName(best)} (${best < n1 ? '반음 하행' : '반음 상행'})`);
      } else if (bestD === 0) {
        moves.push(`${midiToName(n1)} 유지 (공통음)`);
      }
    }
    return moves.slice(0, 2).join(' · ');
  }, [activeChord, nextChord, progression.length]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Progression Display */}
      <div className="panel">
        <div className="panel-header">
          <div>
            <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
              현재 키: <strong className="mono" style={{ color: 'var(--gold-bright)' }}>{pcName(currentKey, true)}</strong> ·{' '}
              {VOICING_LIST.find((v) => v.id === voicing)?.ko} 보이싱
            </div>
            {voiceLeadHint && (
              <div style={{ fontSize: 12.5, color: 'var(--blue)', marginTop: 4 }}>
                보이스 리딩: {voiceLeadHint}
              </div>
            )}
            {matchedFeedback && (
              <div style={{ fontSize: 12.5, color: 'var(--emerald)', marginTop: 4, display: 'flex', alignItems: 'center', gap: 5 }}>
                <CheckCircle2 size={14} /> 정확합니다! 다음 코드로 넘어갑니다...
              </div>
            )}
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button className="btn sm primary" onClick={handleListen}>
              <Volume2 size={14} /> 들어보기 Listen
            </button>
            <button className="btn sm" onClick={handleHearProgression}>
              <Play size={14} /> 진행 듣기 Hear progression
            </button>
            <button className="btn sm" onClick={handleNext}>
              <SkipForward size={14} /> 넘어가기 Skip
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.min(progression.length, 4)}, minmax(0, 1fr))`, gap: 10 }}>
          {progression.map((ch, idx) => {
            const isCurrent = idx === chordIdx % progression.length;
            return (
              <div
                key={idx}
                onClick={() => {
                  setChordIdx(idx);
                  onPlayNotes(ch.notes, 'block');
                  if (showNotes) onHighlightNotes(ch.notes);
                }}
                style={{
                  padding: '16px 14px',
                  borderRadius: 12,
                  border: `1px solid ${isCurrent ? 'var(--gold)' : 'var(--border-subtle)'}`,
                  background: isCurrent ? 'var(--gold-soft)' : 'var(--bg-surface)',
                  cursor: 'pointer',
                  transition: 'all 0.14s ease',
                }}
              >
                <div style={{ fontFamily: 'var(--font-serif)', fontSize: 30, fontWeight: 700, color: isCurrent ? 'var(--gold-bright)' : 'var(--text-primary)' }}>
                  {ch.symbol}
                </div>
                <div className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6 }}>
                  {showNotes ? ch.notes.map((m) => midiToName(m)).join(' · ') : '음 이름 숨김'}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Options Panel */}
      <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div>
          <div className="panel-title" style={{ marginBottom: 8 }}>보이싱 <span className="en">Voicing (7 types)</span></div>
          <div className="segmented">
            {VOICING_LIST.map((v) => (
              <button
                key={v.id}
                className={`seg-btn ${voicing === v.id ? 'active' : ''}`}
                onClick={() => setVoicing(v.id)}
              >
                {v.ko} <span style={{ opacity: 0.65 }}>{v.en}</span>
              </button>
            ))}
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 14 }}>
          <div>
            <div className="panel-title" style={{ marginBottom: 8 }}>연습 <span className="en">Practice</span></div>
            <div className="segmented">
              <button className={`seg-btn ${practice === '251_major' ? 'active' : ''}`} onClick={() => { setPractice('251_major'); setChordIdx(0); }}>
                2-5-1 메이저
              </button>
              <button className={`seg-btn ${practice === '251_minor' ? 'active' : ''}`} onClick={() => { setPractice('251_minor'); setChordIdx(0); }}>
                2-5-1 마이너
              </button>
              <button className={`seg-btn ${practice === 'blues' ? 'active' : ''}`} onClick={() => { setPractice('blues'); setChordIdx(0); }}>
                재즈 블루스
              </button>
              <button className={`seg-btn ${practice === 'one_chord' ? 'active' : ''}`} onClick={() => { setPractice('one_chord'); setChordIdx(0); }}>
                코드 하나
              </button>
              <button className={`seg-btn ${practice === 'my_song' ? 'active' : ''}`} onClick={() => { setPractice('my_song'); setChordIdx(0); }}>
                내 곡 ({activeSongBars.length}마디)
              </button>
            </div>
          </div>

          <div>
            <div className="panel-title" style={{ marginBottom: 8 }}>키 순서 & 건반 표시</div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              <div className="segmented">
                <button className={`seg-btn ${keyOrder === 'fourths' ? 'active' : ''}`} onClick={() => setKeyOrder('fourths')}>
                  4도권 Circle of 4ths
                </button>
                <button className={`seg-btn ${keyOrder === 'random' ? 'active' : ''}`} onClick={() => setKeyOrder('random')}>
                  무작위 Random
                </button>
              </div>
              <button
                className={`btn sm ${showNotes ? 'active' : ''}`}
                onClick={() => {
                  setShowNotes((s) => !s);
                  if (showNotes) onHighlightNotes([]);
                }}
              >
                {showNotes ? <Eye size={13} /> : <EyeOff size={13} />}
                <span>음 이름과 건반 표시</span>
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
