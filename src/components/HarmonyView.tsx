import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Play, Square, Repeat, Download, Plus, Trash2, RotateCcw, Sparkles } from 'lucide-react';
import { ChordQuality, GigSong, JazzStandard, VoicingType } from '../types';
import {
  buildChordSpec,
  computeVoiceLeadingPath,
  generateVoicing,
  getDiatonicChords,
  JAZZ_STANDARDS,
  midiToName,
  parseChordSymbol,
  parseGigChartToSections,
  pcName,
  PROGRESSION_PRESETS,
  QUALITY_DEFS,
  transposeChordSymbol,
} from '../engine/musicTheory';
import { exportProgressionToMidi } from '../engine/midiExport';

interface HarmonyViewProps {
  harmonyKey: number;
  onHarmonyKeyChange: (k: number) => void;
  gigSongs: GigSong[];
  onPlayNotes: (notes: number[], mode?: 'block' | 'arpeggio') => void;
  onSelectActiveSong: (bars: { root: number; quality: ChordQuality; symbol: string }[]) => void;
  onCreateGigCardFromSong: (song: { title: string; key: number; mode: 'major' | 'minor'; tempo: number; chart: string }) => void;
  onOpenVoicingsForSong: () => void;
  externalBpm: number | null;
  focusGigSongId?: string | null;
  transportSignal?: { type: 'start' | 'stop' | 'toggle'; token: number };
}

const KEYS_12 = Array.from({ length: 12 }, (_, i) => i);

export const HarmonyView: React.FC<HarmonyViewProps> = ({
  harmonyKey,
  onHarmonyKeyChange,
  gigSongs,
  onPlayNotes,
  onSelectActiveSong,
  onCreateGigCardFromSong,
  onOpenVoicingsForSong,
  externalBpm,
  focusGigSongId,
  transportSignal,
}) => {
  const [subMode, setSubMode] = useState<'key' | 'song'>('key');
  const [scaleMode, setScaleMode] = useState<'major' | 'minor'>('major');
  const [voicing, setVoicing] = useState<VoicingType>('close');
  const [playStyle, setPlayStyle] = useState<'block' | 'arpeggio'>('block');

  // Selected chord for top inspector
  const [selectedChord, setSelectedChord] = useState<{ root: number; quality: ChordQuality }>({
    root: harmonyKey,
    quality: 'maj7',
  });

  // 8-slot My Progression
  const [slots, setSlots] = useState<({ root: number; quality: ChordQuality } | null)[]>(
    Array(8).fill(null)
  );
  const [selectedSlot, setSelectedSlot] = useState(0);
  const [recordTaps, setRecordTaps] = useState(false);
  const [isLoopingSeq, setIsLoopingSeq] = useState(false);
  const [isPlayingSeq, setIsPlayingSeq] = useState(false);
  const [playingSlotIdx, setPlayingSlotIdx] = useState<number | null>(null);
  const seqTimerRef = useRef<number | null>(null);

  // Song mode state
  const allSongs: JazzStandard[] = useMemo(() => {
    const userConverted: JazzStandard[] = gigSongs.map((g) => ({
      id: `gig-${g.id}`,
      title: `★ ${g.title}`,
      key: g.sungKey,
      mode: g.mode,
      tempo: g.tempo,
      meter: g.meter,
      sections: parseGigChartToSections(g.chordChart, g.sungKey - g.writtenKey),
      isUserGig: true,
    }));
    return [...JAZZ_STANDARDS, ...userConverted];
  }, [gigSongs]);

  const [songId, setSongId] = useState<string>(JAZZ_STANDARDS[0].id);
  const currentSong = useMemo(
    () => allSongs.find((s) => s.id === songId) ?? JAZZ_STANDARDS[0],
    [allSongs, songId]
  );
  const [sectionIdx, setSectionIdx] = useState(0);
  const [transpose, setTranspose] = useState(0);
  const [tempo, setTempo] = useState(currentSong.tempo);
  const [hearMode, setHearMode] = useState<'both' | 'chords' | 'path' | 'listen_sing'>('both');
  const [customStartMidi, setCustomStartMidi] = useState<number | undefined>(undefined);
  const [customAnchorBar, setCustomAnchorBar] = useState<number>(0);
  const [isPlayingSong, setIsPlayingSong] = useState(false);
  const [playingBarIdx, setPlayingBarIdx] = useState<number | null>(null);
  const songTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (externalBpm) setTempo(externalBpm);
  }, [externalBpm]);

  useEffect(() => {
    if (focusGigSongId) {
      setSubMode('song');
      setSongId(`gig-${focusGigSongId}`);
    }
  }, [focusGigSongId]);

  useEffect(() => {
    if (!transportSignal || transportSignal.token === 0) return;
    if (subMode === 'song') {
      if (transportSignal.type === 'stop') stopSongPlayback();
      else if (transportSignal.type === 'start') startSongPlayback();
      else if (isPlayingSong) stopSongPlayback();
      else startSongPlayback();
    } else {
      if (transportSignal.type === 'stop') stopSeqPlayback();
      else if (transportSignal.type === 'start') startSeqPlayback();
      else if (isPlayingSeq) stopSeqPlayback();
      else startSeqPlayback();
    }
  }, [transportSignal?.token]);

  useEffect(() => {
    setSectionIdx(0);
    setTranspose(0);
    setTempo(currentSong.tempo);
    setCustomStartMidi(undefined);
    stopSongPlayback();
  }, [currentSong.id]);

  const diatonic = useMemo(() => getDiatonicChords(harmonyKey, scaleMode), [harmonyKey, scaleMode]);
  const spec = useMemo(
    () => buildChordSpec(selectedChord.root, selectedChord.quality),
    [selectedChord]
  );

  const inspectAndPlay = (root: number, quality: ChordQuality) => {
    setSelectedChord({ root, quality });
    const notes = generateVoicing(root, quality, voicing, 4);
    onPlayNotes(notes, playStyle);
    if (recordTaps) {
      setSlots((prev) => {
        const next = [...prev];
        next[selectedSlot] = { root, quality };
        return next;
      });
      setSelectedSlot((s) => (s + 1) % 8);
    }
  };

  const stopSeqPlayback = () => {
    if (seqTimerRef.current) {
      window.clearTimeout(seqTimerRef.current);
      seqTimerRef.current = null;
    }
    setIsPlayingSeq(false);
    setPlayingSlotIdx(null);
  };

  const startSeqPlayback = () => {
    const filledIndices = slots.map((s, i) => (s ? i : -1)).filter((i) => i >= 0);
    if (filledIndices.length === 0) return;
    stopSeqPlayback();
    setIsPlayingSeq(true);

    let step = 0;
    const tick = () => {
      const idx = filledIndices[step];
      const item = slots[idx];
      if (item) {
        setPlayingSlotIdx(idx);
        setSelectedChord(item);
        onPlayNotes(generateVoicing(item.root, item.quality, voicing, 4), playStyle);
      }
      step++;
      if (step < filledIndices.length) {
        seqTimerRef.current = window.setTimeout(tick, 1100);
      } else if (isLoopingSeq) {
        step = 0;
        seqTimerRef.current = window.setTimeout(tick, 1100);
      } else {
        seqTimerRef.current = window.setTimeout(() => stopSeqPlayback(), 1100);
      }
    };
    tick();
  };

  // Current song section parsed chords
  const currentSection = currentSong.sections[sectionIdx] ?? currentSong.sections[0];
  const parsedSongBars = useMemo(() => {
    if (!currentSection) return [];
    return currentSection.bars.map((b) => {
      const transposed = transpose !== 0 ? transposeChordSymbol(b.chord, transpose) : b.chord;
      const parsed = parseChordSymbol(transposed) ?? { root: 0, quality: 'maj7' as ChordQuality };
      return { symbol: transposed, root: parsed.root, quality: parsed.quality };
    });
  }, [currentSection, transpose]);

  useEffect(() => {
    if (parsedSongBars.length > 0) {
      onSelectActiveSong(parsedSongBars);
    }
  }, [parsedSongBars, onSelectActiveSong]);

  const voiceLeadingPath = useMemo(() => {
    if (parsedSongBars.length === 0) return [];
    if (customStartMidi === undefined || customAnchorBar === 0) {
      return computeVoiceLeadingPath(parsedSongBars, customStartMidi);
    }
    // Re-route forward and backward from customAnchorBar
    const forward = computeVoiceLeadingPath(parsedSongBars.slice(customAnchorBar), customStartMidi);
    const backwardRev = computeVoiceLeadingPath(
      [...parsedSongBars.slice(0, customAnchorBar + 1)].reverse(),
      customStartMidi
    ).reverse();
    return [...backwardRev.slice(0, customAnchorBar), ...forward];
  }, [parsedSongBars, customStartMidi, customAnchorBar]);

  const stopSongPlayback = () => {
    if (songTimerRef.current) {
      window.clearTimeout(songTimerRef.current);
      songTimerRef.current = null;
    }
    setIsPlayingSong(false);
    setPlayingBarIdx(null);
  };

  useEffect(() => {
    return () => {
      stopSeqPlayback();
      stopSongPlayback();
    };
  }, []);

  const startSongPlayback = () => {
    if (parsedSongBars.length === 0) return;
    stopSongPlayback();
    setIsPlayingSong(true);
    const barMs = (60000 / Math.max(40, tempo)) * (currentSong.meter === '3/4' ? 3 : 4);

    let bar = 0;
    let phase: 'melody' | 'chords' = hearMode === 'listen_sing' ? 'melody' : 'chords';

    const tick = () => {
      const item = parsedSongBars[bar];
      const pathMidi = voiceLeadingPath[bar];
      setPlayingBarIdx(bar);
      setSelectedChord({ root: item.root, quality: item.quality });

      const chordNotes = generateVoicing(item.root, item.quality, voicing, 4);
      if (hearMode === 'both') {
        onPlayNotes([...chordNotes, pathMidi], playStyle);
      } else if (hearMode === 'chords') {
        onPlayNotes(chordNotes, playStyle);
      } else if (hearMode === 'path') {
        onPlayNotes([pathMidi], 'block');
      } else if (hearMode === 'listen_sing') {
        onPlayNotes(phase === 'melody' ? [pathMidi] : chordNotes, 'block');
      }

      bar++;
      if (bar < parsedSongBars.length) {
        songTimerRef.current = window.setTimeout(tick, barMs);
      } else if (hearMode === 'listen_sing' && phase === 'melody') {
        bar = 0;
        phase = 'chords';
        songTimerRef.current = window.setTimeout(tick, barMs);
      } else {
        songTimerRef.current = window.setTimeout(() => stopSongPlayback(), barMs);
      }
    };
    tick();
  };

  const outsideChords: { roman: string; iv: number; q: ChordQuality }[] =
    scaleMode === 'major'
      ? [
          { roman: '♭II7', iv: 1, q: '7' },
          { roman: '♭VImaj7', iv: 8, q: 'maj7' },
          { roman: '♭VII7', iv: 10, q: '7' },
        ]
      : [
          { roman: '♭II7', iv: 1, q: '7' },
          { roman: 'IV7 (도리안)', iv: 5, q: '7' },
          { roman: 'VIm7♭5 (멜로딕)', iv: 9, q: 'm7b5' },
        ];

  const matrixQualities: ChordQuality[] = ['maj7', '7', 'm7', 'm7b5'];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Top Controls & Inspector */}
      <div className="panel">
        <div className="panel-header">
          <div className="segmented">
            <button className={`seg-btn ${subMode === 'key' ? 'active' : ''}`} onClick={() => setSubMode('key')}>
              키로 공부 By key
            </button>
            <button className={`seg-btn ${subMode === 'song' ? 'active' : ''}`} onClick={() => setSubMode('song')}>
              곡으로 공부 By song
            </button>
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
            <div className="segmented">
              {(['close', 'shell', 'rootless'] as VoicingType[]).map((v) => (
                <button key={v} className={`seg-btn ${voicing === v ? 'active' : ''}`} onClick={() => setVoicing(v)}>
                  {v === 'close' ? '밀집 Close' : v === 'shell' ? '셸 Shell' : '루트리스 Rootless'}
                </button>
              ))}
            </div>
            <div className="segmented">
              <button className={`seg-btn ${playStyle === 'block' ? 'active' : ''}`} onClick={() => setPlayStyle('block')}>
                한 번에 Block
              </button>
              <button className={`seg-btn ${playStyle === 'arpeggio' ? 'active' : ''}`} onClick={() => setPlayStyle('arpeggio')}>
                아르페지오 Arpeggio
              </button>
            </div>
          </div>
        </div>

        {/* Selected Chord Quick Inspector */}
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12, paddingTop: 6, borderTop: '1px solid var(--border-subtle)' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 12 }}>
            <span style={{ fontFamily: 'var(--font-serif)', fontSize: 32, fontWeight: 700, color: 'var(--gold-bright)' }}>
              {spec.symbol}
            </span>
            <span style={{ color: 'var(--text-secondary)', fontSize: 13 }}>{spec.koreanName}</span>
            <div style={{ display: 'flex', gap: 5 }}>
              <button className="btn sm" onClick={() => onPlayNotes([48 + spec.root], 'block')}>루트 Root</button>
              <button className="btn sm" onClick={() => onPlayNotes(generateVoicing(spec.root, spec.quality, voicing, 4), 'arpeggio')}>아르페지오</button>
              <button className="btn sm active" onClick={() => onPlayNotes(generateVoicing(spec.root, spec.quality, voicing, 4), 'block')}>코드 Chord</button>
            </div>
          </div>

          <div className="chip-row">
            {spec.chordTones.map((ct) => (
              <button key={ct.degree} className={`chip ${ct.degree === 'R' ? 'root' : 'chord'}`} onClick={() => onPlayNotes([60 + ct.pc], 'block')}>
                <strong>{ct.degree}</strong> {ct.noteName}
              </button>
            ))}
            {spec.tensions.slice(0, 3).map((t) => (
              <button key={t.degree} className="chip tension" onClick={() => onPlayNotes([...generateVoicing(spec.root, spec.quality, voicing, 4), 72 + t.pc], 'block')}>
                <strong>{t.degree}</strong> {t.noteName}
              </button>
            ))}
            {spec.substitutes.slice(0, 2).map((sub) => (
              <button key={sub.symbol} className="chip" onClick={() => inspectAndPlay(sub.root, sub.quality)}>
                <span className="sub">대리</span> <strong className="mono">{sub.symbol}</strong>
              </button>
            ))}
            {spec.scales.slice(0, 2).map((sc) => (
              <button
                key={sc.name}
                className="chip"
                onClick={() => {
                  let prev = 59 + spec.root;
                  const scaleMidis = sc.pcs.map((pc) => {
                    let m = 60 + pc;
                    while (m <= prev) m += 12;
                    prev = m;
                    return m;
                  });
                  onPlayNotes(scaleMidis, 'arpeggio');
                }}
              >
                <span className="sub">스케일</span> <strong>{sc.koreanName}</strong>
              </button>
            ))}
          </div>
        </div>
      </div>

      {subMode === 'key' ? (
        <>
          {/* Key & Diatonic Selector */}
          <div className="panel">
            <div className="panel-header">
              <div className="panel-title">키와 조성 <span className="en">Key & Major/Minor</span></div>
              <div className="segmented">
                <button className={`seg-btn ${scaleMode === 'major' ? 'active' : ''}`} onClick={() => setScaleMode('major')}>
                  메이저 Major
                </button>
                <button className={`seg-btn ${scaleMode === 'minor' ? 'active' : ''}`} onClick={() => setScaleMode('minor')}>
                  마이너 Minor
                </button>
              </div>
            </div>

            <div className="key-grid" style={{ marginBottom: 14 }}>
              {KEYS_12.map((k) => (
                <button
                  key={k}
                  className={`key-pill ${harmonyKey === k ? 'active' : ''}`}
                  onClick={() => onHarmonyKeyChange(k)}
                >
                  {pcName(k, true)}
                </button>
              ))}
            </div>

            <div className="panel-title" style={{ marginBottom: 8 }}>
              키 안의 코드 <span className="en">Diatonic chords</span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, minmax(0, 1fr))', gap: 6, marginBottom: 14 }}>
              {diatonic.map((d) => (
                <button
                  key={d.roman}
                  className={`btn ${selectedChord.root === d.root && selectedChord.quality === d.q ? 'active' : ''}`}
                  style={{ flexDirection: 'column', padding: '10px 6px', gap: 2 }}
                  onClick={() => inspectAndPlay(d.root, d.q)}
                >
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{d.roman}</span>
                  <strong className="mono" style={{ fontSize: 14 }}>{d.spec.symbol}</strong>
                </button>
              ))}
            </div>

            <div className="panel-title" style={{ marginBottom: 8 }}>
              근음이 키 밖에 있는 코드 <span className="en">Chords on roots outside the key</span>
            </div>
            <div className="chip-row">
              {outsideChords.map((oc) => {
                const r = (harmonyKey + oc.iv) % 12;
                const sp = buildChordSpec(r, oc.q);
                return (
                  <button key={oc.roman} className="btn sm" onClick={() => inspectAndPlay(r, oc.q)}>
                    <span style={{ color: 'var(--text-muted)' }}>{oc.roman}</span>
                    <strong className="mono">{sp.symbol}</strong>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 7x4 Same root, another quality matrix */}
          <div className="panel">
            <div className="panel-title" style={{ marginBottom: 10 }}>
              근음은 그대로, 코드만 바꿔 보기 <span className="en">Same root, another quality</span>
            </div>
            <div style={{ overflowX: 'auto' }}>
              <table className="matrix-table">
                <thead>
                  <tr>
                    <th>성질</th>
                    {diatonic.map((d, idx) => (
                      <th key={idx}>{['I', 'ii', 'iii', 'IV', 'V', 'vi', 'vii'][idx]} ({pcName(d.root, true)})</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {matrixQualities.map((q) => (
                    <tr key={q}>
                      <td className="mono" style={{ color: 'var(--text-secondary)', fontWeight: 600 }}>{QUALITY_DEFS[q].symbol}</td>
                      {diatonic.map((d, idx) => {
                        const isDiatonic = d.q === q;
                        const isCommonSwap = !isDiatonic && (q === '7' || (idx === 3 && q === 'm7'));
                        const sp = buildChordSpec(d.root, q);
                        return (
                          <td key={idx}>
                            <button
                              className={`matrix-cell-btn mono ${isDiatonic ? 'diatonic' : isCommonSwap ? 'swap' : ''}`}
                              onClick={() => inspectAndPlay(d.root, q)}
                            >
                              {sp.symbol}
                            </button>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 11 Progression Presets */}
          <div className="panel">
            <div className="panel-title" style={{ marginBottom: 10 }}>
              진행 프리셋 <span className="en">11 Jazz progression presets (클릭 시 내 진행에 담기)</span>
            </div>
            <div className="chip-row">
              {PROGRESSION_PRESETS.map((p) => (
                <button
                  key={p.id}
                  className="chip"
                  onClick={() => {
                    const next: ({ root: number; quality: ChordQuality } | null)[] = Array(8).fill(null);
                    p.steps.slice(0, 8).forEach((st, i) => {
                      next[i] = { root: (harmonyKey + st.iv) % 12, quality: st.q };
                    });
                    setSlots(next);
                  }}
                >
                  <strong>{p.nameKo}</strong>
                </button>
              ))}
            </div>
          </div>

          {/* 8-slot My Progression Sequencer */}
          <div className="panel">
            <div className="panel-header">
              <div className="panel-title">내 진행 <span className="en">My progression (8 slots)</span></div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button className={`btn sm ${recordTaps ? 'active' : ''}`} onClick={() => setRecordTaps((r) => !r)}>
                  누르는 코드 담기 {recordTaps ? 'ON' : 'OFF'}
                </button>
                <button
                  className="btn sm"
                  onClick={() => {
                    setSlots((prev) => {
                      const next = [...prev];
                      next[selectedSlot] = { ...selectedChord };
                      return next;
                    });
                    setSelectedSlot((s) => (s + 1) % 8);
                  }}
                >
                  <Plus size={13} /> 화면의 코드 넣기
                </button>
                <button className="btn sm primary" onClick={isPlayingSeq ? stopSeqPlayback : startSeqPlayback}>
                  {isPlayingSeq ? <Square size={13} /> : <Play size={13} />}
                  <span>{isPlayingSeq ? '정지' : '재생'}</span>
                </button>
                <button className={`btn sm ${isLoopingSeq ? 'active' : ''}`} onClick={() => setIsLoopingSeq((l) => !l)}>
                  <Repeat size={13} /> 반복
                </button>
                <button
                  className="btn sm"
                  onClick={() => {
                    const filled = slots.filter(Boolean) as { root: number; quality: ChordQuality }[];
                    if (filled.length === 0) return;
                    exportProgressionToMidi(
                      filled.map((f) => ({
                        symbol: buildChordSpec(f.root, f.quality).symbol,
                        chordMidis: generateVoicing(f.root, f.quality, voicing, 4),
                        bassMidi: 36 + f.root,
                      })),
                      120,
                      'my-progression.mid'
                    );
                  }}
                >
                  <Download size={13} /> MIDI 파일
                </button>
                <button
                  className="btn sm"
                  onClick={() =>
                    setSlots((prev) => {
                      const n = [...prev];
                      n[selectedSlot] = null;
                      return n;
                    })
                  }
                >
                  이 칸 비우기
                </button>
                <button className="btn sm" onClick={() => { stopSeqPlayback(); setSlots(Array(8).fill(null)); }}>
                  <Trash2 size={13} /> 모두 비우기
                </button>
              </div>
            </div>

            <div className="slot-grid">
              {slots.map((sl, i) => {
                const sp = sl ? buildChordSpec(sl.root, sl.quality) : null;
                return (
                  <div
                    key={i}
                    className={`slot-card ${sl ? 'filled' : ''} ${selectedSlot === i ? 'selected' : ''} ${
                      playingSlotIdx === i ? 'playing' : ''
                    }`}
                    onClick={() => {
                      setSelectedSlot(i);
                      if (sl) inspectAndPlay(sl.root, sl.quality);
                    }}
                  >
                    <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>{i + 1}</span>
                    <strong className="mono" style={{ fontSize: 14, color: sp ? 'var(--gold-bright)' : 'var(--text-muted)' }}>
                      {sp ? sp.symbol : '—'}
                    </strong>
                  </div>
                );
              })}
            </div>
          </div>
        </>
      ) : (
        /* BY SONG MODE */
        <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="panel-header">
            <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <select className="select" value={currentSong.id} onChange={(e) => setSongId(e.target.value)}>
                {allSongs.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.title} ({pcName(s.key, true)} {s.mode === 'minor' ? 'minor' : 'major'})
                  </option>
                ))}
              </select>

              <div className="segmented">
                {currentSong.sections.map((sec, idx) => (
                  <button
                    key={sec.id}
                    className={`seg-btn ${sectionIdx === idx ? 'active' : ''}`}
                    onClick={() => {
                      setSectionIdx(idx);
                      setCustomStartMidi(undefined);
                    }}
                  >
                    구간 {sec.label}
                  </button>
                ))}
              </div>
            </div>

            <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>키 옮기기</span>
              <button className="btn sm" onClick={() => setTranspose((t) => t - 1)}>−</button>
              <span className="mono" style={{ minWidth: 36, textAlign: 'center', fontSize: 12 }}>
                {transpose > 0 ? `+${transpose}` : transpose}
              </span>
              <button className="btn sm" onClick={() => setTranspose((t) => t + 1)}>+</button>

              <span style={{ fontSize: 12, color: 'var(--text-muted)', marginLeft: 8 }}>빠르기</span>
              <button className="btn sm" onClick={() => setTempo((t) => Math.max(40, t - 5))}>−</button>
              <input
                type="number"
                className="input mono"
                style={{ width: 62, textAlign: 'center', padding: '4px 6px' }}
                value={tempo}
                onChange={(e) => setTempo(Math.max(40, Math.min(260, Number(e.target.value) || 120)))}
              />
              <button className="btn sm" onClick={() => setTempo((t) => Math.min(260, t + 5))}>+</button>
              {[80, 120, 160].map((preset) => (
                <button key={preset} className={`btn sm ${tempo === preset ? 'active' : ''}`} onClick={() => setTempo(preset)}>
                  {preset}
                </button>
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
            <div className="segmented">
              <button className={`seg-btn ${hearMode === 'both' ? 'active' : ''}`} onClick={() => setHearMode('both')}>
                코드와 경로 Chords + path
              </button>
              <button className={`seg-btn ${hearMode === 'chords' ? 'active' : ''}`} onClick={() => setHearMode('chords')}>
                코드만 Chords only
              </button>
              <button className={`seg-btn ${hearMode === 'path' ? 'active' : ''}`} onClick={() => setHearMode('path')}>
                경로만 Path only
              </button>
              <button className={`seg-btn ${hearMode === 'listen_sing' ? 'active' : ''}`} onClick={() => setHearMode('listen_sing')}>
                듣고 부르기 Listen → sing
              </button>
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              <button className="btn sm primary" onClick={isPlayingSong ? stopSongPlayback : startSongPlayback}>
                {isPlayingSong ? <Square size={13} /> : <Play size={13} />}
                <span>{isPlayingSong ? '정지' : '재생 Play'}</span>
              </button>
              <button className="btn sm" onClick={onOpenVoicingsForSong}>
                <Sparkles size={13} /> 구간 가이드 톤
              </button>
              <button
                className="btn sm"
                onClick={() =>
                  exportProgressionToMidi(
                    parsedSongBars.map((b, i) => ({
                      symbol: b.symbol,
                      chordMidis: generateVoicing(b.root, b.quality, voicing, 4),
                      bassMidi: 36 + b.root,
                      melodyMidi: voiceLeadingPath[i],
                    })),
                    tempo,
                    `${currentSong.title.toLowerCase().replace(/\s+/g, '-')}.mid`
                  )
                }
              >
                <Download size={13} /> MIDI 파일
              </button>
              <button
                className="btn sm"
                onClick={() =>
                  onCreateGigCardFromSong({
                    title: currentSong.title.replace(/^★\s*/, ''),
                    key: (currentSong.key + transpose + 12) % 12,
                    mode: currentSong.mode,
                    tempo,
                    chart: currentSong.sections
                      .map((s) => `[${s.label}] | ${s.bars.map((b) => transposeChordSymbol(b.chord, transpose)).join(' | ')} |`)
                      .join('\n'),
                  })
                }
              >
                새 곡 카드 만들기
              </button>
              <button
                className="btn sm"
                onClick={() => {
                  const next: ({ root: number; quality: ChordQuality } | null)[] = Array(8).fill(null);
                  parsedSongBars.slice(0, 8).forEach((b, i) => {
                    next[i] = { root: b.root, quality: b.quality };
                  });
                  setSlots(next);
                  setSubMode('key');
                }}
              >
                내 진행에 담기
              </button>
              <button className="btn sm" onClick={() => { setCustomStartMidi(undefined); setCustomAnchorBar(0); }}>
                <RotateCcw size={13} /> 경로 처음으로
              </button>
            </div>
          </div>

          {/* Interactive Voice-Leading Diagram */}
          <div style={{ background: 'var(--bg-surface)', borderRadius: 10, padding: 14, border: '1px solid var(--border-subtle)', overflowX: 'auto' }}>
            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
              보이스 리딩 경로 (어느 마디의 구성음 원이든 클릭하면 그 음을 기준으로 전체 경로가 재계산됩니다)
            </div>
            <svg width={Math.max(680, parsedSongBars.length * 105)} height={210} style={{ display: 'block' }}>
              {/* Connecting lines */}
              {voiceLeadingPath.map((midi, i) => {
                if (i === voiceLeadingPath.length - 1) return null;
                const x1 = 55 + i * 105;
                const y1 = 175 - ((midi - 55) / 24) * 135;
                const x2 = 55 + (i + 1) * 105;
                const y2 = 175 - ((voiceLeadingPath[i + 1] - 55) / 24) * 135;
                return (
                  <line
                    key={i}
                    x1={x1}
                    y1={y1}
                    x2={x2}
                    y2={y2}
                    stroke="#e6b35a"
                    strokeWidth={2.5}
                    strokeDasharray={Math.abs(voiceLeadingPath[i + 1] - midi) === 0 ? '4 3' : undefined}
                  />
                );
              })}

              {parsedSongBars.map((bar, i) => {
                const x = 55 + i * 105;
                const pathMidi = voiceLeadingPath[i] ?? 64;
                const y = 175 - ((pathMidi - 55) / 24) * 135;
                const def = QUALITY_DEFS[bar.quality];
                const isPlaying = playingBarIdx === i;

                return (
                  <g key={i}>
                    <text
                      x={x}
                      y={20}
                      textAnchor="middle"
                      fill={isPlaying ? '#f7ce7e' : '#f3efe6'}
                      fontSize={14}
                      fontWeight={700}
                      fontFamily="JetBrains Mono, monospace"
                      style={{ cursor: 'pointer' }}
                      onClick={() => {
                        setSelectedChord({ root: bar.root, quality: bar.quality });
                        onPlayNotes([...generateVoicing(bar.root, bar.quality, voicing, 4), pathMidi], playStyle);
                      }}
                    >
                      {bar.symbol}
                    </text>

                    {/* Non-active clickable chord tones offset slightly so active node never occludes them */}
                    {def.intervals.map((iv) => {
                      const m = 60 + ((bar.root + iv) % 12);
                      const cy = 175 - ((m - 55) / 24) * 135;
                      const active = m % 12 === pathMidi % 12 && Math.abs(m - pathMidi) <= 12;
                      if (active) return null;
                      const nearActive = Math.abs(cy - y) < 16;
                      return (
                        <circle
                          key={iv}
                          cx={nearActive ? x - 18 : x}
                          cy={cy}
                          r={6}
                          fill="#212535"
                          stroke="#e6b35a"
                          strokeWidth={1.3}
                          opacity={0.78}
                          style={{ cursor: 'pointer' }}
                          onClick={() => {
                            setCustomAnchorBar(i);
                            setCustomStartMidi(m);
                            onPlayNotes([m], 'block');
                          }}
                        />
                      );
                    })}

                    <circle
                      cx={x}
                      cy={y}
                      r={isPlaying ? 12 : 9.5}
                      fill={isPlaying ? '#f7ce7e' : '#e6b35a'}
                      stroke="#12141c"
                      strokeWidth={2}
                      style={{ cursor: 'pointer' }}
                      onClick={() => {
                        setCustomAnchorBar(i);
                        setCustomStartMidi(pathMidi);
                        onPlayNotes([pathMidi], 'block');
                      }}
                    />

                    <text x={x} y={198} textAnchor="middle" fill="#a8a49c" fontSize={11} fontFamily="JetBrains Mono, monospace">
                      {midiToName(pathMidi)}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>
      )}
    </div>
  );
};
