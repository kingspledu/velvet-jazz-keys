import React, { useEffect, useRef, useState } from 'react';
import { Volume2, Eye, SkipForward, Play, Square, Trophy } from 'lucide-react';
import { ChordQuality } from '../types';
import { buildChordSpec, generateVoicing, pcName } from '../engine/musicTheory';
import { audioEngine } from '../engine/audioEngine';

interface TrainingViewProps {
  lastPlayedMidi: number | null;
  lastPlayedToken: number;
  externalBpm: number | null;
  tradingPreset?: { tempo: number; meter: '4/4' | '3/4'; chorusBars: number } | null;
  transportSignal?: { type: 'start' | 'stop' | 'toggle'; token: number };
  navSignal?: { dir: 'next' | 'prev'; token: number };
}

type DrillType = 'find_note' | 'intervals' | 'chords' | 'trading';

const INTERVALS_ALL = [
  { semitones: 1, ko: '단2도', en: 'm2', basic: false },
  { semitones: 2, ko: '장2도', en: 'M2', basic: true },
  { semitones: 3, ko: '단3도', en: 'm3', basic: true },
  { semitones: 4, ko: '장3도', en: 'M3', basic: true },
  { semitones: 5, ko: '완전4도', en: 'P4', basic: true },
  { semitones: 6, ko: '증4도/감5도', en: 'TT', basic: false },
  { semitones: 7, ko: '완전5도', en: 'P5', basic: true },
  { semitones: 8, ko: '단6도', en: 'm6', basic: false },
  { semitones: 9, ko: '장6도', en: 'M6', basic: false },
  { semitones: 10, ko: '단7도', en: 'm7', basic: false },
  { semitones: 11, ko: '장7도', en: 'M7', basic: false },
  { semitones: 12, ko: '완전8도', en: 'P8', basic: true },
];

const CHORD_CHOICES_4: ChordQuality[] = ['maj7', '7', 'm7', 'm7b5'];
const CHORD_CHOICES_7: ChordQuality[] = ['maj7', '7', 'm7', 'm7b5', 'dim7', 'mMaj7', '7sus4'];

function randomInt(max: number) {
  return Math.floor(Math.random() * max);
}

export const TrainingView: React.FC<TrainingViewProps> = ({
  lastPlayedMidi,
  lastPlayedToken,
  externalBpm,
  tradingPreset,
  transportSignal,
  navSignal,
}) => {
  const [drill, setDrill] = useState<DrillType>('find_note');

  // 1. Find the Note
  const [askScope, setAskScope] = useState<'tones' | 'tensions' | 'both'>('both');
  const [findStreak, setFindStreak] = useState(0);
  const [findFeedback, setFindFeedback] = useState<string>('');
  const [findQuestion, setFindQuestion] = useState(() => makeFindQuestion('both'));

  function makeFindQuestion(scope: 'tones' | 'tensions' | 'both') {
    const root = randomInt(12);
    const qualities: ChordQuality[] = ['maj7', '7', 'm7', 'm7b5'];
    const quality = qualities[randomInt(qualities.length)];
    const spec = buildChordSpec(root, quality);
    const pool =
      scope === 'tones'
        ? spec.chordTones.filter((t) => t.degree !== 'R')
        : scope === 'tensions'
        ? spec.tensions
        : [...spec.chordTones.filter((t) => t.degree !== 'R'), ...spec.tensions];
    const target = pool[randomInt(pool.length)] ?? spec.chordTones[1];
    return { spec, target };
  }

  useEffect(() => {
    if (drill !== 'find_note' || lastPlayedMidi === null || lastPlayedToken === 0) return;
    const playedPc = lastPlayedMidi % 12;
    if (playedPc === findQuestion.target.pc) {
      setFindStreak((s) => s + 1);
      setFindFeedback(`정답! ${findQuestion.spec.symbol}의 ${findQuestion.target.degree} = ${findQuestion.target.noteName}`);
      window.setTimeout(() => {
        setFindQuestion(makeFindQuestion(askScope));
        setFindFeedback('');
      }, 650);
    } else {
      setFindStreak(0);
      setFindFeedback(`다시 시도해 보세요 (입력: ${pcName(playedPc, true)})`);
    }
  }, [lastPlayedToken]);

  // 2. Hear Intervals
  const [ivPoolMode, setIvPoolMode] = useState<'six' | 'all'>('six');
  const [ivDir, setIvDir] = useState<'rising' | 'falling' | 'together'>('rising');
  const [ivStreak, setIvStreak] = useState(0);
  const [ivAnswerShown, setIvAnswerShown] = useState(false);
  const [ivFeedback, setIvFeedback] = useState('');
  const [ivQuestion, setIvQuestion] = useState(() => makeIvQuestion('six'));

  function makeIvQuestion(mode: 'six' | 'all') {
    const pool = mode === 'six' ? INTERVALS_ALL.filter((i) => i.basic) : INTERVALS_ALL;
    const item = pool[randomInt(pool.length)];
    const baseMidi = 56 + randomInt(13);
    return { baseMidi, item };
  }

  const playInterval = (q = ivQuestion) => {
    const n1 = q.baseMidi;
    const n2 = ivDir === 'falling' ? n1 - q.item.semitones : n1 + q.item.semitones;
    if (ivDir === 'together') {
      audioEngine.playChord([n1, n2], 'block', 1.2);
    } else {
      audioEngine.noteOn(n1, 0.78, 0.65);
      window.setTimeout(() => audioEngine.noteOn(n2, 0.78, 0.9), 480);
    }
  };

  // 3. Hear Chords
  const [chPoolMode, setChPoolMode] = useState<'four' | 'seven'>('four');
  const [chStreak, setChStreak] = useState(0);
  const [chAnswerShown, setChAnswerShown] = useState(false);
  const [chFeedback, setChFeedback] = useState('');
  const [chQuestion, setChQuestion] = useState(() => makeChordQuestion('four'));

  function makeChordQuestion(mode: 'four' | 'seven') {
    const pool = mode === 'four' ? CHORD_CHOICES_4 : CHORD_CHOICES_7;
    const quality = pool[randomInt(pool.length)];
    const root = randomInt(12);
    return { root, quality, spec: buildChordSpec(root, quality) };
  }

  const playChordQ = (q = chQuestion) => {
    audioEngine.playChord(generateVoicing(q.root, q.quality, 'close', 4), 'block', 1.35);
  };

  // 4. Band Trading Metronome
  const [tempo, setTempo] = useState(tradingPreset?.tempo ?? 132);
  const [meter, setMeter] = useState<'4/4' | '3/4'>(tradingPreset?.meter ?? '4/4');
  const [chorusBars, setChorusBars] = useState<number>(tradingPreset?.chorusBars ?? 32);
  const [tradeLen, setTradeLen] = useState<'4' | '8' | 'time'>('4');
  const [whoFirst, setWhoFirst] = useState<'me' | 'band'>('me');
  const [totalChoruses, setTotalChoruses] = useState<number>(0); // 0 = infinite
  const [clickMode, setClickMode] = useState<'always' | 'band' | 'off'>('always');
  const [pattern, setPattern] = useState<'accent24' | 'only24' | 'ride'>('accent24');

  const [isTrading, setIsTrading] = useState(false);
  const [tradeState, setTradeState] = useState({ phase: 'idle' as 'idle' | 'countoff' | 'me' | 'band', bar: 0, beat: 0, chorus: 1 });
  const tradeTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (externalBpm) setTempo(externalBpm);
  }, [externalBpm]);

  useEffect(() => {
    if (tradingPreset) {
      setDrill('trading');
      setTempo(tradingPreset.tempo);
      setMeter(tradingPreset.meter);
      setChorusBars(tradingPreset.chorusBars);
    }
  }, [tradingPreset]);

  useEffect(() => {
    if (!transportSignal || transportSignal.token === 0 || drill !== 'trading') return;
    if (transportSignal.type === 'stop') stopTrading();
    else if (transportSignal.type === 'start') startTrading();
    else if (isTrading) stopTrading();
    else startTrading();
  }, [transportSignal?.token]);

  useEffect(() => {
    if (!navSignal || navSignal.token === 0) return;
    if (drill === 'find_note') {
      setFindQuestion(makeFindQuestion(askScope));
      setFindFeedback('');
    } else if (drill === 'intervals') {
      const next = makeIvQuestion(ivPoolMode);
      setIvQuestion(next);
      setIvAnswerShown(false);
      setIvFeedback('');
      playInterval(next);
    } else if (drill === 'chords') {
      const next = makeChordQuestion(chPoolMode);
      setChQuestion(next);
      setChAnswerShown(false);
      setChFeedback('');
      playChordQ(next);
    }
  }, [navSignal?.token]);

  const stopTrading = () => {
    if (tradeTimerRef.current) {
      window.clearTimeout(tradeTimerRef.current);
      tradeTimerRef.current = null;
    }
    setIsTrading(false);
    setTradeState({ phase: 'idle', bar: 0, beat: 0, chorus: 1 });
  };

  useEffect(() => () => stopTrading(), []);

  const startTrading = () => {
    stopTrading();
    setIsTrading(true);
    const beatsPerBar = meter === '3/4' ? 3 : 4;
    const countoffBeats = beatsPerBar * 2;
    let totalBeat = -countoffBeats;

    const tick = () => {
      const beatMs = 60000 / Math.max(40, tempo);
      if (totalBeat < 0) {
        const cb = (totalBeat + countoffBeats) % beatsPerBar;
        const bar = Math.floor((totalBeat + countoffBeats) / beatsPerBar) + 1;
        setTradeState({ phase: 'countoff', bar, beat: cb + 1, chorus: 1 });
        audioEngine.playClick(cb === 0 ? 'countoff' : 'normal');
      } else {
        const barTotal = Math.floor(totalBeat / beatsPerBar);
        const beatInBar = totalBeat % beatsPerBar;
        const chorus = Math.floor(barTotal / chorusBars) + 1;
        const barInChorus = (barTotal % chorusBars) + 1;

        if (totalChoruses > 0 && chorus > totalChoruses) {
          stopTrading();
          return;
        }

        let phase: 'me' | 'band' = 'me';
        if (tradeLen !== 'time') {
          const block = Math.floor(barTotal / Number(tradeLen));
          const isEven = block % 2 === 0;
          phase = whoFirst === 'me' ? (isEven ? 'me' : 'band') : isEven ? 'band' : 'me';
        }
        setTradeState({ phase, bar: barInChorus, beat: beatInBar + 1, chorus });

        const shouldClick = clickMode === 'always' || (clickMode === 'band' && phase === 'band');
        if (shouldClick) {
          const is24 = meter === '4/4' ? beatInBar === 1 || beatInBar === 3 : beatInBar === 1;
          if (pattern === 'only24') {
            if (is24) audioEngine.playClick('hihat');
          } else if (pattern === 'ride') {
            audioEngine.playClick('ride');
            if (is24) {
              window.setTimeout(() => audioEngine.playClick('ride'), beatMs * 0.66);
            }
          } else {
            audioEngine.playClick(is24 ? 'hihat' : 'normal');
          }
        }
      }

      totalBeat++;
      tradeTimerRef.current = window.setTimeout(tick, beatMs);
    };
    tick();
  };

  const ivChoices = ivPoolMode === 'six' ? INTERVALS_ALL.filter((i) => i.basic) : INTERVALS_ALL;
  const chChoices = chPoolMode === 'four' ? CHORD_CHOICES_4 : CHORD_CHOICES_7;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="panel">
        <div className="segmented">
          <button className={`seg-btn ${drill === 'find_note' ? 'active' : ''}`} onClick={() => setDrill('find_note')}>
            음 찾기 Find the note
          </button>
          <button className={`seg-btn ${drill === 'intervals' ? 'active' : ''}`} onClick={() => setDrill('intervals')}>
            음정 듣기 Hear intervals
          </button>
          <button className={`seg-btn ${drill === 'chords' ? 'active' : ''}`} onClick={() => setDrill('chords')}>
            코드 듣기 Hear chords
          </button>
          <button className={`seg-btn ${drill === 'trading' ? 'active' : ''}`} onClick={() => setDrill('trading')}>
            트레이드 Trading
          </button>
        </div>
      </div>

      {drill === 'find_note' && (
        <div className="panel" style={{ textAlign: 'center', padding: '28px 20px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, flexWrap: 'wrap', gap: 10 }}>
            <div className="segmented">
              <button className={`seg-btn ${askScope === 'tones' ? 'active' : ''}`} onClick={() => { setAskScope('tones'); setFindQuestion(makeFindQuestion('tones')); }}>코드톤만</button>
              <button className={`seg-btn ${askScope === 'tensions' ? 'active' : ''}`} onClick={() => { setAskScope('tensions'); setFindQuestion(makeFindQuestion('tensions')); }}>텐션만</button>
              <button className={`seg-btn ${askScope === 'both' ? 'active' : ''}`} onClick={() => { setAskScope('both'); setFindQuestion(makeFindQuestion('both')); }}>둘 다</button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--gold-bright)', fontWeight: 600 }}>
              <Trophy size={15} /> 연속 정답: {findStreak}
            </div>
          </div>

          <div style={{ fontFamily: 'var(--font-serif)', fontSize: 44, fontWeight: 700, color: 'var(--gold-bright)' }}>
            {findQuestion.spec.symbol}
          </div>
          <div style={{ fontSize: 20, marginTop: 8 }}>
            건반에서 <strong style={{ color: 'var(--coral)' }}>{findQuestion.target.degree}</strong> 음을 눌러 주세요
          </div>
          <div style={{ minHeight: 24, marginTop: 12, color: findFeedback.startsWith('정답') ? 'var(--emerald)' : 'var(--text-secondary)' }}>
            {findFeedback}
          </div>
          <div style={{ marginTop: 14, display: 'flex', justifyContent: 'center', gap: 8 }}>
            <button className="btn sm" onClick={() => audioEngine.playChord(generateVoicing(findQuestion.spec.root, findQuestion.spec.quality, 'close', 4), 'block')}>
              <Volume2 size={14} /> 코드 들어보기
            </button>
            <button className="btn sm" onClick={() => { setFindQuestion(makeFindQuestion(askScope)); setFindFeedback(''); }}>
              <SkipForward size={14} /> 다음 문제
            </button>
          </div>
        </div>
      )}

      {drill === 'intervals' && (
        <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="panel-header">
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <div className="segmented">
                <button className={`seg-btn ${ivPoolMode === 'six' ? 'active' : ''}`} onClick={() => { setIvPoolMode('six'); setIvQuestion(makeIvQuestion('six')); }}>기본 6개</button>
                <button className={`seg-btn ${ivPoolMode === 'all' ? 'active' : ''}`} onClick={() => { setIvPoolMode('all'); setIvQuestion(makeIvQuestion('all')); }}>옥타브까지 전부</button>
              </div>
              <div className="segmented">
                <button className={`seg-btn ${ivDir === 'rising' ? 'active' : ''}`} onClick={() => setIvDir('rising')}>올라가며</button>
                <button className={`seg-btn ${ivDir === 'falling' ? 'active' : ''}`} onClick={() => setIvDir('falling')}>내려가며</button>
                <button className={`seg-btn ${ivDir === 'together' ? 'active' : ''}`} onClick={() => setIvDir('together')}>동시에</button>
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--gold-bright)', fontWeight: 600 }}>
              <Trophy size={15} /> 연속 정답: {ivStreak}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
            <button className="btn primary" onClick={() => playInterval()}>
              <Volume2 size={15} /> 다시 듣기 Play again
            </button>
            <button className="btn" onClick={() => setIvAnswerShown(true)}>
              <Eye size={15} /> 정답 보기
            </button>
            <button
              className="btn"
              onClick={() => {
                const next = makeIvQuestion(ivPoolMode);
                setIvQuestion(next);
                setIvAnswerShown(false);
                setIvFeedback('');
                playInterval(next);
              }}
            >
              <SkipForward size={15} /> 다음 Next
            </button>
          </div>

          {(ivFeedback || ivAnswerShown) && (
            <div style={{ textAlign: 'center', color: ivFeedback.startsWith('정답') ? 'var(--emerald)' : 'var(--gold-bright)', fontWeight: 600 }}>
              {ivAnswerShown ? `정답: ${ivQuestion.item.ko} (${ivQuestion.item.en})` : ivFeedback}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(120px, 1fr))', gap: 8 }}>
            {ivChoices.map((c) => (
              <button
                key={c.semitones}
                className="btn"
                style={{ padding: '12px 8px', flexDirection: 'column', gap: 2 }}
                onClick={() => {
                  if (c.semitones === ivQuestion.item.semitones) {
                    setIvStreak((s) => s + 1);
                    setIvFeedback(`정답! ${c.ko} (${c.en})`);
                    window.setTimeout(() => {
                      const next = makeIvQuestion(ivPoolMode);
                      setIvQuestion(next);
                      setIvAnswerShown(false);
                      setIvFeedback('');
                      playInterval(next);
                    }, 700);
                  } else {
                    setIvStreak(0);
                    setIvFeedback(`오답 (${c.ko}). 다시 들어보세요.`);
                  }
                }}
              >
                <strong>{c.ko}</strong>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{c.en}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {drill === 'chords' && (
        <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="panel-header">
            <div className="segmented">
              <button className={`seg-btn ${chPoolMode === 'four' ? 'active' : ''}`} onClick={() => { setChPoolMode('four'); setChQuestion(makeChordQuestion('four')); }}>
                2-5-1의 네 가지
              </button>
              <button className={`seg-btn ${chPoolMode === 'seven' ? 'active' : ''}`} onClick={() => { setChPoolMode('seven'); setChQuestion(makeChordQuestion('seven')); }}>
                일곱 가지
              </button>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, color: 'var(--gold-bright)', fontWeight: 600 }}>
              <Trophy size={15} /> 연속 정답: {chStreak}
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
            <button className="btn primary" onClick={() => playChordQ()}>
              <Volume2 size={15} /> 다시 듣기 Play again
            </button>
            <button className="btn" onClick={() => setChAnswerShown(true)}>
              <Eye size={15} /> 정답 보기
            </button>
            <button
              className="btn"
              onClick={() => {
                const next = makeChordQuestion(chPoolMode);
                setChQuestion(next);
                setChAnswerShown(false);
                setChFeedback('');
                playChordQ(next);
              }}
            >
              <SkipForward size={15} /> 다음 Next
            </button>
          </div>

          {(chFeedback || chAnswerShown) && (
            <div style={{ textAlign: 'center', color: chFeedback.startsWith('정답') ? 'var(--emerald)' : 'var(--gold-bright)', fontWeight: 600 }}>
              {chAnswerShown ? `정답: ${chQuestion.spec.symbol} (${chQuestion.spec.koreanName})` : chFeedback}
            </div>
          )}

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: 8 }}>
            {chChoices.map((q) => {
              const sp = buildChordSpec(0, q);
              return (
                <button
                  key={q}
                  className="btn"
                  style={{ padding: '12px 8px', flexDirection: 'column', gap: 2 }}
                  onClick={() => {
                    if (q === chQuestion.quality) {
                      setChStreak((s) => s + 1);
                      setChFeedback(`정답! ${chQuestion.spec.symbol} (${sp.koreanName})`);
                      window.setTimeout(() => {
                        const next = makeChordQuestion(chPoolMode);
                        setChQuestion(next);
                        setChAnswerShown(false);
                        setChFeedback('');
                        playChordQ(next);
                      }, 750);
                    } else {
                      setChStreak(0);
                      setChFeedback(`오답 (${sp.koreanName}). 다시 들어보세요.`);
                    }
                  }}
                >
                  <strong>{sp.koreanName}</strong>
                  <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>{sp.englishName}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {drill === 'trading' && (
        <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {/* Visual Turn Display */}
          <div
            style={{
              padding: '24px 18px',
              borderRadius: 12,
              textAlign: 'center',
              border: `1px solid ${
                tradeState.phase === 'me'
                  ? 'var(--gold-bright)'
                  : tradeState.phase === 'band'
                  ? 'var(--blue)'
                  : 'var(--border-subtle)'
              }`,
              background:
                tradeState.phase === 'me'
                  ? 'var(--gold-soft)'
                  : tradeState.phase === 'band'
                  ? 'var(--blue-soft)'
                  : 'var(--bg-surface)',
            }}
          >
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 4 }}>
              {tradeState.phase === 'idle'
                ? '2마디 카운트오프 후 시작됩니다'
                : tradeState.phase === 'countoff'
                ? '카운트오프 Count-off'
                : `코러스 ${tradeState.chorus} · ${tradeState.bar} / ${chorusBars} 마디`}
            </div>
            <div style={{ fontFamily: 'var(--font-serif)', fontSize: 42, fontWeight: 700, color: 'var(--gold-bright)' }}>
              {tradeState.phase === 'idle'
                ? '준비됨 Ready'
                : tradeState.phase === 'countoff'
                ? `Count ${tradeState.beat}`
                : tradeState.phase === 'me'
                ? '내 차례 MY TURN'
                : '밴드 차례 BAND TURN'}
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 10, marginTop: 12 }}>
              {Array.from({ length: meter === '3/4' ? 3 : 4 }, (_, i) => (
                <div
                  key={i}
                  style={{
                    width: 16,
                    height: 16,
                    borderRadius: '50%',
                    background: tradeState.beat === i + 1 ? 'var(--gold-bright)' : 'rgba(255,255,255,0.12)',
                  }}
                />
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
            <button className="btn primary" onClick={isTrading ? stopTrading : startTrading}>
              {isTrading ? <Square size={15} /> : <Play size={15} />}
              <span>{isTrading ? '정지 Stop' : '시작 Start'}</span>
            </button>

            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>템포</span>
              <button className="btn sm" onClick={() => setTempo((t) => Math.max(40, t - 10))}>−10</button>
              <button className="btn sm" onClick={() => setTempo((t) => Math.max(40, t - 2))}>−2</button>
              <span className="mono" style={{ minWidth: 48, textAlign: 'center', fontWeight: 700, color: 'var(--gold-bright)' }}>{tempo}</span>
              <button className="btn sm" onClick={() => setTempo((t) => Math.min(280, t + 2))}>+2</button>
              <button className="btn sm" onClick={() => setTempo((t) => Math.min(280, t + 10))}>+10</button>
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
            <div className="segmented">
              <button className={`seg-btn ${meter === '4/4' ? 'active' : ''}`} onClick={() => setMeter('4/4')}>4/4 Four</button>
              <button className={`seg-btn ${meter === '3/4' ? 'active' : ''}`} onClick={() => setMeter('3/4')}>3/4 Waltz</button>
            </div>
            <div className="segmented">
              {[12, 16, 24, 32].map((b) => (
                <button key={b} className={`seg-btn ${chorusBars === b ? 'active' : ''}`} onClick={() => setChorusBars(b)}>
                  {b}마디{b === 12 ? ' Blues' : b === 32 ? ' AABA' : ''}
                </button>
              ))}
            </div>
            <div className="segmented">
              <button className={`seg-btn ${tradeLen === '4' ? 'active' : ''}`} onClick={() => setTradeLen('4')}>4마디 교대</button>
              <button className={`seg-btn ${tradeLen === '8' ? 'active' : ''}`} onClick={() => setTradeLen('8')}>8마디 교대</button>
              <button className={`seg-btn ${tradeLen === 'time' ? 'active' : ''}`} onClick={() => setTradeLen('time')}>클릭만</button>
            </div>
            <div className="segmented">
              <button className={`seg-btn ${whoFirst === 'me' ? 'active' : ''}`} onClick={() => setWhoFirst('me')}>나 먼저</button>
              <button className={`seg-btn ${whoFirst === 'band' ? 'active' : ''}`} onClick={() => setWhoFirst('band')}>밴드 먼저</button>
            </div>
            <div className="segmented">
              {[1, 2, 4, 0].map((c) => (
                <button key={c} className={`seg-btn ${totalChoruses === c ? 'active' : ''}`} onClick={() => setTotalChoruses(c)}>
                  {c === 0 ? '끝없이' : `${c}코러스`}
                </button>
              ))}
            </div>
            <div className="segmented">
              <button className={`seg-btn ${clickMode === 'always' ? 'active' : ''}`} onClick={() => setClickMode('always')}>클릭 계속</button>
              <button className={`seg-btn ${clickMode === 'band' ? 'active' : ''}`} onClick={() => setClickMode('band')}>밴드 차례만</button>
              <button className={`seg-btn ${clickMode === 'off' ? 'active' : ''}`} onClick={() => setClickMode('off')}>클릭 끔</button>
            </div>
            <div className="segmented">
              <button className={`seg-btn ${pattern === 'accent24' ? 'active' : ''}`} onClick={() => setPattern('accent24')}>2·4 강세</button>
              <button className={`seg-btn ${pattern === 'only24' ? 'active' : ''}`} onClick={() => setPattern('only24')}>2·4만</button>
              <button className={`seg-btn ${pattern === 'ride' ? 'active' : ''}`} onClick={() => setPattern('ride')}>라이드 패턴</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
