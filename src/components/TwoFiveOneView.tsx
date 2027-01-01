import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Square, Download, SkipForward, Volume2, CheckCircle2 } from 'lucide-react';
import { ChordQuality, VoicingType } from '../types';
import {
  buildChordSpec,
  CIRCLE_OF_FOURTHS,
  generateVoicing,
  midiToName,
  pcName,
} from '../engine/musicTheory';
import { audioEngine } from '../engine/audioEngine';
import { exportProgressionToMidi } from '../engine/midiExport';

interface TwoFiveOneViewProps {
  activeNotes: number[];
  onPlayNotes: (notes: number[], mode?: 'block' | 'arpeggio') => void;
  onHighlightNotes: (notes: number[]) => void;
  externalBpm: number | null;
  transportSignal?: { type: 'start' | 'stop' | 'toggle'; token: number };
  navSignal?: { dir: 'next' | 'prev'; token: number };
}

type ProgType = 'major' | 'minor' | 'tensions' | 'tritone' | 'loop';

export const TwoFiveOneView: React.FC<TwoFiveOneViewProps> = ({
  activeNotes,
  onPlayNotes,
  onHighlightNotes,
  externalBpm,
  transportSignal,
  navSignal,
}) => {
  const [progType, setProgType] = useState<ProgType>('major');
  const [keyOrder, setKeyOrder] = useState<'fourths' | 'random'>('fourths');
  const [voicing, setVoicing] = useState<'any' | 'shell' | 'rootless'>('rootless');
  const [showTones, setShowTones] = useState(true);
  const [keyIndex, setKeyIndex] = useState(0);
  const [activeStepIdx, setActiveStepIdx] = useState(0);
  const [stepMatched, setStepMatched] = useState(false);

  // Loop-specific settings
  const [loopKey, setLoopKey] = useState(0);
  const [nextRound, setNextRound] = useState<'same' | 'up4'>('up4');
  const [tempo, setTempo] = useState(108);
  const [rhStyle, setRhStyle] = useState<'close' | 'rootless'>('rootless');
  const [rhythm, setRhythm] = useState<'held' | 'restruck' | 'charleston'>('charleston');
  const [pagePlays, setPagePlays] = useState<'both' | 'left' | 'right' | 'neither'>('both');
  const [clickOn, setClickOn] = useState(true);
  const [showOnKeys, setShowOnKeys] = useState(true);
  const [showFingers, setShowFingers] = useState(true);

  const [isPlayingLoop, setIsPlayingLoop] = useState(false);
  const [activeBar, setActiveBar] = useState<number | null>(null);
  const timerRef = useRef<number | null>(null);

  useEffect(() => {
    if (externalBpm) setTempo(externalBpm);
  }, [externalBpm]);

  useEffect(() => {
    if (!transportSignal || transportSignal.token === 0 || progType !== 'loop') return;
    if (transportSignal.type === 'stop') stopLoop();
    else if (transportSignal.type === 'start') startLoop();
    else if (isPlayingLoop) stopLoop();
    else startLoop();
  }, [transportSignal?.token]);

  useEffect(() => {
    if (!navSignal || navSignal.token === 0 || progType === 'loop') return;
    if (navSignal.dir === 'next') {
      setKeyIndex((i) => (keyOrder === 'fourths' ? (i + 1) % 12 : Math.floor(Math.random() * 12)));
      setActiveStepIdx(0);
    } else {
      setKeyIndex((i) => (i + 11) % 12);
      setActiveStepIdx(0);
    }
  }, [navSignal?.token]);

  const currentKey = progType === 'loop' ? loopKey : CIRCLE_OF_FOURTHS[keyIndex % 12];

  const standardChords = useMemo(() => {
    const k = currentKey;
    const v: VoicingType = voicing === 'any' ? 'close' : voicing;
    const list: { root: number; quality: ChordQuality; label: string }[] =
      progType === 'major'
        ? [
            { root: (k + 2) % 12, quality: 'm7', label: 'ii7' },
            { root: (k + 7) % 12, quality: '7', label: 'V7' },
            { root: k, quality: 'maj7', label: 'Imaj7' },
          ]
        : progType === 'minor'
        ? [
            { root: (k + 2) % 12, quality: 'm7b5', label: 'iiø7' },
            { root: (k + 7) % 12, quality: '7alt', label: 'V7alt' },
            { root: k, quality: 'm7', label: 'im7' },
          ]
        : progType === 'tensions'
        ? [
            { root: (k + 2) % 12, quality: 'm7', label: 'ii9' },
            { root: (k + 7) % 12, quality: '7alt', label: 'V13/♭9' },
            { root: k, quality: 'maj7', label: 'Imaj9' },
          ]
        : [
            { root: (k + 2) % 12, quality: 'm7', label: 'ii7' },
            { root: (k + 1) % 12, quality: '7', label: '♭II7 (Tritone)' },
            { root: k, quality: 'maj7', label: 'Imaj7' },
          ];

    return list.map((c) => ({
      ...c,
      symbol: buildChordSpec(c.root, c.quality).symbol,
      notes: generateVoicing(c.root, c.quality, v, 4),
    }));
  }, [currentKey, progType, voicing]);

  // Live keyboard/MIDI verification for standard 2-5-1 steps
  useEffect(() => {
    if (progType === 'loop' || activeNotes.length < 3 || stepMatched) return;
    const target = standardChords[activeStepIdx % standardChords.length];
    if (!target) return;
    const playedPcs = new Set(activeNotes.map((m) => m % 12));
    const targetPcs = [...new Set(target.notes.map((m) => m % 12))];
    if (targetPcs.every((pc) => playedPcs.has(pc))) {
      setStepMatched(true);
      const t = window.setTimeout(() => {
        setStepMatched(false);
        if (activeStepIdx + 1 < standardChords.length) {
          setActiveStepIdx((s) => s + 1);
        } else {
          setActiveStepIdx(0);
          setKeyIndex((i) => (keyOrder === 'fourths' ? (i + 1) % 12 : Math.floor(Math.random() * 12)));
        }
      }, 500);
      return () => window.clearTimeout(t);
    }
  }, [activeNotes, progType, standardChords, activeStepIdx, stepMatched, keyOrder]);

  // 8-bar Major-Minor Loop: ii7 - V7 - Imaj7 - IVmaj7 - viiø7(minor ii) - III7(minor V) - vi7(minor i) - VI7
  const loopBars = useMemo(() => {
    const k = loopKey;
    const raw: { root: number; quality: ChordQuality; roman: string; fingers: string }[] = [
      { root: (k + 2) % 12, quality: 'm7', roman: 'ii7', fingers: '1-2-3-5' },
      { root: (k + 7) % 12, quality: '7', roman: 'V7', fingers: '1-2-4-5' },
      { root: k, quality: 'maj7', roman: 'Imaj7', fingers: '1-2-3-5' },
      { root: (k + 5) % 12, quality: 'maj7', roman: 'IVmaj7', fingers: '1-2-3-5' },
      { root: (k + 11) % 12, quality: 'm7b5', roman: 'iiø (rel. min)', fingers: '1-2-4-5' },
      { root: (k + 4) % 12, quality: '7alt', roman: 'V7alt (rel. min)', fingers: '1-2-3-5' },
      { root: (k + 9) % 12, quality: 'm7', roman: 'im7 (rel. min)', fingers: '1-2-3-5' },
      { root: (k + 9) % 12, quality: '7', roman: 'V7/ii', fingers: '1-2-4-5' },
    ];
    return raw.map((c) => ({
      ...c,
      symbol: buildChordSpec(c.root, c.quality).symbol,
      rhNotes: generateVoicing(c.root, c.quality, rhStyle, 4),
      lhRoot: 36 + c.root,
    }));
  }, [loopKey, rhStyle]);

  const stopLoop = () => {
    if (timerRef.current) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setIsPlayingLoop(false);
    setActiveBar(null);
  };

  useEffect(() => () => stopLoop(), []);

  const startLoop = () => {
    stopLoop();
    setIsPlayingLoop(true);
    let step = 0; // 0..31 (8 bars * 4 beats)
    let curKey = loopKey;

    const getBarsForKey = (k: number) => {
      const raw: { root: number; quality: ChordQuality }[] = [
        { root: (k + 2) % 12, quality: 'm7' },
        { root: (k + 7) % 12, quality: '7' },
        { root: k, quality: 'maj7' },
        { root: (k + 5) % 12, quality: 'maj7' },
        { root: (k + 11) % 12, quality: 'm7b5' },
        { root: (k + 4) % 12, quality: '7alt' },
        { root: (k + 9) % 12, quality: 'm7' },
        { root: (k + 9) % 12, quality: '7' },
      ];
      return raw.map((c) => ({
        rh: generateVoicing(c.root, c.quality, rhStyle, 4),
        lh: 36 + c.root,
      }));
    };

    const tick = () => {
      const beatMs = 60000 / Math.max(40, tempo);
      const barIdx = Math.floor(step / 4) % 8;
      const beat = step % 4;
      setActiveBar(barIdx);

      const bars = getBarsForKey(curKey);
      const current = bars[barIdx];

      if (clickOn) {
        audioEngine.playClick(beat === 1 || beat === 3 ? 'hihat' : 'normal');
      }

      const playHands = (notes: number[]) => {
        if (notes.length > 0) audioEngine.playChord(notes, 'block', (beatMs / 1000) * 1.4, 0.7);
      };

      const handNotes: number[] = [];
      if (pagePlays === 'both' || pagePlays === 'left') handNotes.push(current.lh);
      if (pagePlays === 'both' || pagePlays === 'right') handNotes.push(...current.rh);

      if (beat === 0) {
        if (showOnKeys) onHighlightNotes([current.lh, ...current.rh]);
        playHands(handNotes);
      } else if (rhythm === 'restruck') {
        playHands(handNotes);
      } else if (rhythm === 'charleston' && beat === 2) {
        // Charleston hit on the "and of 2" (approx 50% into beat 2)
        window.setTimeout(() => playHands(handNotes), beatMs * 0.55);
      }

      step++;
      if (step >= 32) {
        step = 0;
        if (nextRound === 'up4') {
          curKey = (curKey + 5) % 12;
          setLoopKey(curKey);
        }
      }
      timerRef.current = window.setTimeout(tick, beatMs);
    };

    tick();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Top Mode Switcher */}
      <div className="panel">
        <div className="panel-header">
          <div className="segmented">
            <button className={`seg-btn ${progType === 'major' ? 'active' : ''}`} onClick={() => { stopLoop(); setProgType('major'); }}>
              메이저 Major
            </button>
            <button className={`seg-btn ${progType === 'minor' ? 'active' : ''}`} onClick={() => { stopLoop(); setProgType('minor'); }}>
              마이너 Minor
            </button>
            <button className={`seg-btn ${progType === 'tensions' ? 'active' : ''}`} onClick={() => { stopLoop(); setProgType('tensions'); }}>
              텐션 Tensions
            </button>
            <button className={`seg-btn ${progType === 'tritone' ? 'active' : ''}`} onClick={() => { stopLoop(); setProgType('tritone'); }}>
              트라이톤 대리 Tritone sub
            </button>
            <button className={`seg-btn ${progType === 'loop' ? 'active' : ''}`} onClick={() => setProgType('loop')}>
              순환 루프 Major–minor loop
            </button>
          </div>

          {progType !== 'loop' && (
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                className="btn sm primary"
                onClick={() => {
                  standardChords.forEach((c, i) => {
                    window.setTimeout(() => {
                      onPlayNotes(c.notes, 'block');
                      if (showTones) onHighlightNotes(c.notes);
                    }, i * 950);
                  });
                }}
              >
                <Volume2 size={14} /> 2-5-1 듣기
              </button>
              <button
                className="btn sm"
                onClick={() => {
                  if (keyOrder === 'fourths') setKeyIndex((i) => (i + 1) % 12);
                  else setKeyIndex(Math.floor(Math.random() * 12));
                }}
              >
                <SkipForward size={14} /> 다음 키
              </button>
            </div>
          )}
        </div>

        {progType !== 'loop' ? (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 12, marginBottom: 14 }}>
              {standardChords.map((c, i) => {
                const isCur = i === activeStepIdx % standardChords.length;
                return (
                <div
                  key={i}
                  onClick={() => {
                    setActiveStepIdx(i);
                    onPlayNotes(c.notes, 'block');
                    if (showTones) onHighlightNotes(c.notes);
                  }}
                  style={{
                    padding: '18px 16px',
                    borderRadius: 12,
                    border: `1px solid ${isCur ? (stepMatched ? 'var(--emerald)' : 'var(--gold)') : 'var(--border-subtle)'}`,
                    background: isCur ? (stepMatched ? 'var(--emerald-soft)' : 'var(--gold-soft)') : 'var(--bg-surface)',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--text-muted)' }}>
                    <span>{c.label}</span>
                    {isCur && stepMatched && <CheckCircle2 size={14} color="var(--emerald)" />}
                  </div>
                  <div style={{ fontFamily: 'var(--font-serif)', fontSize: 34, fontWeight: 700, color: 'var(--gold-bright)' }}>
                    {c.symbol}
                  </div>
                  <div className="mono" style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6 }}>
                    {showTones ? c.notes.map((m) => midiToName(m)).join(' · ') : '구성음 숨김'}
                  </div>
                </div>
                );
              })}
            </div>

            <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
              <div className="segmented">
                <button className={`seg-btn ${keyOrder === 'fourths' ? 'active' : ''}`} onClick={() => setKeyOrder('fourths')}>
                  4도권 Circle of 4ths
                </button>
                <button className={`seg-btn ${keyOrder === 'random' ? 'active' : ''}`} onClick={() => setKeyOrder('random')}>
                  무작위 Random
                </button>
              </div>
              <div className="segmented">
                <button className={`seg-btn ${voicing === 'any' ? 'active' : ''}`} onClick={() => setVoicing('any')}>자유 Any</button>
                <button className={`seg-btn ${voicing === 'shell' ? 'active' : ''}`} onClick={() => setVoicing('shell')}>셸 Shell</button>
                <button className={`seg-btn ${voicing === 'rootless' ? 'active' : ''}`} onClick={() => setVoicing('rootless')}>루트리스 Rootless</button>
              </div>
              <button className={`btn sm ${showTones ? 'active' : ''}`} onClick={() => setShowTones((s) => !s)}>
                구성음 표시 {showTones ? 'ON' : 'OFF'}
              </button>
            </div>
          </>
        ) : (
          /* MAJOR-MINOR 8-BAR LOOP */
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <button className="btn primary" onClick={isPlayingLoop ? stopLoop : startLoop}>
                  {isPlayingLoop ? <Square size={14} /> : <Play size={14} />}
                  <span>{isPlayingLoop ? '정지 Stop' : '재생 Play'}</span>
                </button>
                <button
                  className="btn"
                  onClick={() =>
                    exportProgressionToMidi(
                      loopBars.map((b) => ({
                        symbol: b.symbol,
                        chordMidis: b.rhNotes,
                        bassMidi: b.lhRoot,
                      })),
                      tempo,
                      `major-minor-loop-${pcName(loopKey, true)}.mid`
                    )
                  }
                >
                  <Download size={14} /> MIDI 파일
                </button>
              </div>

              <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>템포</span>
                <button className="btn sm" onClick={() => setTempo((t) => Math.max(40, t - 10))}>−10</button>
                <button className="btn sm" onClick={() => setTempo((t) => Math.max(40, t - 2))}>−2</button>
                <span className="mono" style={{ minWidth: 46, textAlign: 'center', fontWeight: 700, color: 'var(--gold-bright)' }}>{tempo}</span>
                <button className="btn sm" onClick={() => setTempo((t) => Math.min(240, t + 2))}>+2</button>
                <button className="btn sm" onClick={() => setTempo((t) => Math.min(240, t + 10))}>+10</button>
              </div>
            </div>

            <div className="key-grid">
              {Array.from({ length: 12 }, (_, k) => (
                <button key={k} className={`key-pill ${loopKey === k ? 'active' : ''}`} onClick={() => setLoopKey(k)}>
                  {pcName(k, true)}
                </button>
              ))}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8 }}>
              {loopBars.map((b, i) => (
                <div
                  key={i}
                  onClick={() => onPlayNotes([b.lhRoot, ...b.rhNotes], 'block')}
                  style={{
                    padding: '12px 10px',
                    borderRadius: 10,
                    border: `1px solid ${activeBar === i ? 'var(--gold-bright)' : 'var(--border-subtle)'}`,
                    background: activeBar === i ? 'var(--gold-soft)' : 'var(--bg-surface)',
                    cursor: 'pointer',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)' }}>
                    <span>{b.roman}</span>
                    {showFingers && <span className="mono">{b.fingers}</span>}
                  </div>
                  <div className="mono" style={{ fontSize: 19, fontWeight: 700, color: 'var(--gold-bright)', marginTop: 2 }}>
                    {b.symbol}
                  </div>
                  <div className="mono" style={{ fontSize: 11, color: 'var(--text-secondary)', marginTop: 4 }}>
                    {b.rhNotes.map((m) => midiToName(m)).join(' ')}
                  </div>
                </div>
              ))}
            </div>

            <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
              <div className="segmented">
                <button className={`seg-btn ${nextRound === 'same' ? 'active' : ''}`} onClick={() => setNextRound('same')}>같은 키 Same key</button>
                <button className={`seg-btn ${nextRound === 'up4' ? 'active' : ''}`} onClick={() => setNextRound('up4')}>4도 위 키로 Up a 4th</button>
              </div>
              <div className="segmented">
                <button className={`seg-btn ${rhStyle === 'close' ? 'active' : ''}`} onClick={() => setRhStyle('close')}>오른손 밀집</button>
                <button className={`seg-btn ${rhStyle === 'rootless' ? 'active' : ''}`} onClick={() => setRhStyle('rootless')}>오른손 루트리스</button>
              </div>
              <div className="segmented">
                <button className={`seg-btn ${rhythm === 'held' ? 'active' : ''}`} onClick={() => setRhythm('held')}>길게 Held</button>
                <button className={`seg-btn ${rhythm === 'restruck' ? 'active' : ''}`} onClick={() => setRhythm('restruck')}>한 음씩 다시</button>
                <button className={`seg-btn ${rhythm === 'charleston' ? 'active' : ''}`} onClick={() => setRhythm('charleston')}>찰스턴 Charleston</button>
              </div>
              <div className="segmented">
                <button className={`seg-btn ${pagePlays === 'both' ? 'active' : ''}`} onClick={() => setPagePlays('both')}>두 손</button>
                <button className={`seg-btn ${pagePlays === 'left' ? 'active' : ''}`} onClick={() => setPagePlays('left')}>왼손만</button>
                <button className={`seg-btn ${pagePlays === 'right' ? 'active' : ''}`} onClick={() => setPagePlays('right')}>오른손만</button>
                <button className={`seg-btn ${pagePlays === 'neither' ? 'active' : ''}`} onClick={() => setPagePlays('neither')}>없음</button>
              </div>
              <button className={`btn sm ${clickOn ? 'active' : ''}`} onClick={() => setClickOn((c) => !c)}>클릭</button>
              <button className={`btn sm ${showOnKeys ? 'active' : ''}`} onClick={() => setShowOnKeys((c) => !c)}>건반 표시</button>
              <button className={`btn sm ${showFingers ? 'active' : ''}`} onClick={() => setShowFingers((c) => !c)}>손가락 번호</button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
