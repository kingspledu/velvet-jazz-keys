import React, { useEffect, useState } from 'react';
import {
  Plus,
  Download,
  Upload,
  Trash2,
  Copy,
  Volume2,
  ChevronLeft,
  ChevronRight,
  Music,
  Play,
  Piano,
  ArrowUp,
  ArrowDown,
} from 'lucide-react';
import { GigSet, GigSong } from '../types';
import {
  generateVoicing,
  midiToName,
  parseChordSymbol,
  parseGigChartToSections,
  pcName,
} from '../engine/musicTheory';
import { audioEngine } from '../engine/audioEngine';
import { exportProgressionToMidi } from '../engine/midiExport';

interface GigViewProps {
  songs: GigSong[];
  sets: GigSet[];
  onSaveSongs: (songs: GigSong[]) => void;
  onSaveSets: (sets: GigSet[]) => void;
  lastPlayedMidi: number | null;
  lastPlayedToken: number;
  onStudySong: (songId: string) => void;
  onPracticeGuideTones: (bars: { root: number; quality: ReturnType<typeof parseChordSymbol> extends infer R ? R extends { quality: infer Q } ? Q : never : never; symbol: string }[]) => void;
  onLaunchTrading: (preset: { tempo: number; meter: '4/4' | '3/4'; chorusBars: number }) => void;
  stageMode: boolean;
  onStageModeChange: (active: boolean) => void;
  stageShowPiano: boolean;
  onToggleStagePiano: () => void;
  navSignal?: { dir: 'next' | 'prev'; token: number };
  transportSignal?: { type: 'start' | 'stop' | 'toggle'; token: number };
}

const FEELS = [
  'Medium Swing',
  'Up-Tempo Swing',
  'Ballad',
  'Bossa Nova',
  'Samba',
  'Jazz Waltz',
  'Even 8ths / ECM',
  'Funk / Groove',
  'Afro-Cuban 6/8',
  'Rubato',
];

export function createBlankSong(): GigSong {
  return {
    id: `song-${Date.now()}`,
    title: 'New Jazz Tune',
    mode: 'major',
    sungKey: 0,
    writtenKey: 0,
    feel: 'Medium Swing',
    tempo: 132,
    meter: '4/4',
    chorusBars: 32,
    firstNoteMidi: 64,
    arrangement: [
      { id: 'p1', name: 'Intro', bars: '4 bars', cue: 'Piano solo vamp' },
      { id: 'p2', name: 'Head In', bars: '1 chorus', cue: 'Unison melody' },
      { id: 'p3', name: 'Piano Solo', bars: '2 choruses', cue: 'Build on 2nd' },
      { id: 'p4', name: 'Trading 4s', bars: '1 chorus', cue: 'With drums' },
      { id: 'p5', name: 'Head Out & Ending', bars: '1 chorus', cue: '3x tag ritard.' },
    ],
    ending: '3x Tag + Imaj9 hold',
    notes: '',
    chordChart: '[A] | Dm7 | G7 | Cmaj7 | Am7 | Dm7 | G7 | Cmaj7 | A7 |\n[B] | Fm7 | B♭7 | E♭maj7 | % | Dm7♭5 | G7alt | Cm7 | G7 |',
  };
}

export const GigView: React.FC<GigViewProps> = ({
  songs,
  sets,
  onSaveSongs,
  onSaveSets,
  lastPlayedMidi,
  lastPlayedToken,
  onStudySong,
  onPracticeGuideTones,
  onLaunchTrading,
  stageMode,
  onStageModeChange,
  stageShowPiano,
  onToggleStagePiano,
  navSignal,
  transportSignal,
}) => {
  const [subPage, setSubPage] = useState<'songs' | 'sets' | 'stage'>('songs');
  const [selectedSongId, setSelectedSongId] = useState<string>(songs[0]?.id ?? '');
  const [selectedSetId, setSelectedSetId] = useState<string>(sets[0]?.id ?? '');
  const [capturingFirstNote, setCapturingFirstNote] = useState(false);

  const [stagePartIdx, setStagePartIdx] = useState(0);
  const [stageSongIdx, setStageSongIdx] = useState(0);
  const [stageSource, setStageSource] = useState<'song' | 'set'>('song');

  const selectedSong = songs.find((s) => s.id === selectedSongId) ?? songs[0];
  const selectedSet = sets.find((s) => s.id === selectedSetId) ?? sets[0];

  useEffect(() => {
    onStageModeChange(subPage === 'stage');
  }, [subPage, onStageModeChange]);

  useEffect(() => {
    if (capturingFirstNote && lastPlayedMidi !== null && selectedSong && lastPlayedToken > 0) {
      updateSong({ ...selectedSong, firstNoteMidi: lastPlayedMidi });
      setCapturingFirstNote(false);
    }
  }, [lastPlayedToken]);

  // Stage keyboard/pedal shortcuts
  const activeStageSetItem =
    stageSource === 'set' && selectedSet && selectedSet.items.length > 0
      ? selectedSet.items[stageSongIdx % selectedSet.items.length]
      : undefined;

  const activeStageSong =
    activeStageSetItem
      ? songs.find((s) => s.id === activeStageSetItem.songId) ?? selectedSong
      : selectedSong;

  const stageEffectiveKey = activeStageSetItem?.overrideKey ?? activeStageSong?.sungKey ?? 0;
  const stageFirstNoteMidi = activeStageSong
    ? activeStageSong.firstNoteMidi + ((stageEffectiveKey - activeStageSong.sungKey + 18) % 12 - 6)
    : 64;

  useEffect(() => {
    if (subPage !== 'stage' || !activeStageSong) return;
    const onKey = (e: KeyboardEvent) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName)) return;
      if (e.key === 'ArrowRight' || e.key === 'PageDown' || e.key === ' ') {
        e.preventDefault();
        setStagePartIdx((idx) => Math.min(activeStageSong.arrangement.length - 1, idx + 1));
      } else if (e.key === 'ArrowLeft' || e.key === 'PageUp') {
        e.preventDefault();
        setStagePartIdx((idx) => Math.max(0, idx - 1));
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [subPage, activeStageSong]);

  useEffect(() => {
    if (!navSignal || navSignal.token === 0 || subPage !== 'stage' || !activeStageSong) return;
    if (navSignal.dir === 'next') {
      setStagePartIdx((idx) => Math.min(activeStageSong.arrangement.length - 1, idx + 1));
    } else {
      setStagePartIdx((idx) => Math.max(0, idx - 1));
    }
  }, [navSignal?.token]);

  useEffect(() => {
    if (!transportSignal || transportSignal.token === 0 || subPage !== 'stage' || !activeStageSong) return;
    if (transportSignal.type !== 'stop') {
      playCountOff(activeStageSong.tempo, activeStageSong.meter);
    }
  }, [transportSignal?.token]);

  const updateSong = (updated: GigSong) => {
    onSaveSongs(songs.map((s) => (s.id === updated.id ? updated : s)));
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify({ songs, sets }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'velvet-jazz-gig-backup.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (Array.isArray(parsed.songs)) onSaveSongs(parsed.songs);
        if (Array.isArray(parsed.sets)) onSaveSets(parsed.sets);
      } catch {
        alert('올바른 JSON 백업 파일이 아닙니다.');
      }
    };
    reader.readAsText(file);
  };

  const playCountOff = (tempo: number, meter: '4/4' | '3/4') => {
    const beats = meter === '3/4' ? 3 : 4;
    const beatMs = 60000 / Math.max(40, tempo);
    for (let i = 0; i < beats * 2; i++) {
      window.setTimeout(() => {
        audioEngine.playClick(i % beats === 0 ? 'countoff' : 'normal');
      }, i * beatMs);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="panel">
        <div className="panel-header" style={{ marginBottom: 0 }}>
          <div className="segmented">
            <button className={`seg-btn ${subPage === 'songs' ? 'active' : ''}`} onClick={() => setSubPage('songs')}>
              곡 Songs ({songs.length})
            </button>
            <button className={`seg-btn ${subPage === 'sets' ? 'active' : ''}`} onClick={() => setSubPage('sets')}>
              세트 Sets ({sets.length})
            </button>
            <button className={`seg-btn ${subPage === 'stage' ? 'active' : ''}`} onClick={() => { setSubPage('stage'); setStagePartIdx(0); }}>
              무대 Stage
            </button>
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {subPage === 'stage' && (
              <button className={`btn sm ${stageShowPiano ? 'active' : ''}`} onClick={onToggleStagePiano}>
                <Piano size={13} /> 건반 {stageShowPiano ? '숨기기' : '보이기'}
              </button>
            )}
            <button className="btn sm" onClick={handleExportJson}>
              <Download size={13} /> 내보내기 Export
            </button>
            <label className="btn sm" style={{ cursor: 'pointer' }}>
              <Upload size={13} /> 가져오기 Import
              <input type="file" accept=".json" style={{ display: 'none' }} onChange={handleImportJson} />
            </label>
          </div>
        </div>
      </div>

      {/* SONGS PAGE */}
      {subPage === 'songs' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(220px, 270px) 1fr', gap: 14 }}>
          <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button
              className="btn primary"
              onClick={() => {
                const s = createBlankSong();
                onSaveSongs([s, ...songs]);
                setSelectedSongId(s.id);
              }}
            >
              <Plus size={14} /> 새 곡 New song
            </button>
            {songs.map((s) => (
              <div
                key={s.id}
                onClick={() => setSelectedSongId(s.id)}
                style={{
                  padding: '10px 12px',
                  borderRadius: 8,
                  border: `1px solid ${selectedSong?.id === s.id ? 'var(--gold)' : 'var(--border-subtle)'}`,
                  background: selectedSong?.id === s.id ? 'var(--gold-soft)' : 'var(--bg-surface)',
                  cursor: 'pointer',
                }}
              >
                <div style={{ fontWeight: 600 }}>{s.title}</div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 2 }}>
                  {pcName(s.sungKey, true)} {s.mode} · {s.feel} · {s.tempo} BPM
                </div>
              </div>
            ))}
          </div>

          {selectedSong && (
            <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {/* Quick Launchers */}
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', paddingBottom: 10, borderBottom: '1px solid var(--border-subtle)' }}>
                <button
                  className="btn sm primary"
                  onClick={() => {
                    setStageSource('song');
                    setStagePartIdx(0);
                    setSubPage('stage');
                  }}
                >
                  <Play size={13} /> 무대에서 보기 Stage
                </button>
                <button className="btn sm" onClick={() => onStudySong(selectedSong.id)}>곡으로 공부 Study</button>
                <button
                  className="btn sm"
                  onClick={() => {
                    const secs = parseGigChartToSections(selectedSong.chordChart, selectedSong.sungKey - selectedSong.writtenKey);
                    const bars = (secs[0]?.bars ?? []).map((b) => {
                      const p = parseChordSymbol(b.chord) ?? { root: 0, quality: 'maj7' as const };
                      return { root: p.root, quality: p.quality, symbol: b.chord };
                    });
                    onPracticeGuideTones(bars);
                  }}
                >
                  가이드 톤 연습
                </button>
                <button
                  className="btn sm"
                  onClick={() =>
                    onLaunchTrading({ tempo: selectedSong.tempo, meter: selectedSong.meter, chorusBars: selectedSong.chorusBars })
                  }
                >
                  트레이드 연습
                </button>
                <button
                  className="btn sm"
                  onClick={() => {
                    const secs = parseGigChartToSections(selectedSong.chordChart, selectedSong.sungKey - selectedSong.writtenKey);
                    const allBars = secs.flatMap((s) => s.bars);
                    exportProgressionToMidi(
                      allBars.map((b) => {
                        const p = parseChordSymbol(b.chord) ?? { root: 0, quality: 'maj7' as const };
                        return {
                          symbol: b.chord,
                          chordMidis: generateVoicing(p.root, p.quality, 'rootless', 4),
                          bassMidi: 36 + p.root,
                        };
                      }),
                      selectedSong.tempo,
                      `${selectedSong.title.toLowerCase().replace(/\s+/g, '-')}.mid`
                    );
                  }}
                >
                  <Download size={13} /> MIDI 파일
                </button>
                <button
                  className="btn sm"
                  onClick={() => {
                    const dup = { ...selectedSong, id: `song-${Date.now()}`, title: `${selectedSong.title} (복사)` };
                    onSaveSongs([dup, ...songs]);
                    setSelectedSongId(dup.id);
                  }}
                >
                  <Copy size={13} /> 복제
                </button>
                <button
                  className="btn sm"
                  onClick={() => {
                    const next = songs.filter((s) => s.id !== selectedSong.id);
                    onSaveSongs(next);
                    setSelectedSongId(next[0]?.id ?? '');
                  }}
                >
                  <Trash2 size={13} /> 지우기
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 10 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                  제목 Title
                  <input className="input" value={selectedSong.title} onChange={(e) => updateSong({ ...selectedSong, title: e.target.value })} />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                  조성 Mode
                  <select className="select" value={selectedSong.mode} onChange={(e) => updateSong({ ...selectedSong, mode: e.target.value as 'major' | 'minor' })}>
                    <option value="major">Major</option>
                    <option value="minor">Minor</option>
                  </select>
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                  부르는 키 Sung in
                  <select className="select" value={selectedSong.sungKey} onChange={(e) => updateSong({ ...selectedSong, sungKey: Number(e.target.value) })}>
                    {Array.from({ length: 12 }, (_, k) => <option key={k} value={k}>{pcName(k, true)}</option>)}
                  </select>
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                  코드를 적은 키 Written in
                  <select className="select" value={selectedSong.writtenKey} onChange={(e) => updateSong({ ...selectedSong, writtenKey: Number(e.target.value) })}>
                    {Array.from({ length: 12 }, (_, k) => <option key={k} value={k}>{pcName(k, true)}</option>)}
                  </select>
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                  필 Feel
                  <select className="select" value={selectedSong.feel} onChange={(e) => updateSong({ ...selectedSong, feel: e.target.value })}>
                    {FEELS.map((f) => <option key={f} value={f}>{f}</option>)}
                  </select>
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                  템포 Tempo (BPM)
                  <input type="number" className="input mono" value={selectedSong.tempo} onChange={(e) => updateSong({ ...selectedSong, tempo: Number(e.target.value) || 120 })} />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                  박자 Meter
                  <select className="select" value={selectedSong.meter} onChange={(e) => updateSong({ ...selectedSong, meter: e.target.value as '4/4' | '3/4' })}>
                    <option value="4/4">4/4</option>
                    <option value="3/4">3/4</option>
                  </select>
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                  코러스 길이 Chorus bars
                  <input type="number" className="input mono" value={selectedSong.chorusBars} onChange={(e) => updateSong({ ...selectedSong, chorusBars: Number(e.target.value) || 32 })} />
                </label>
              </div>

              {/* First Note to Sing */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                  시작음 First note: <strong className="mono" style={{ color: 'var(--gold-bright)' }}>{midiToName(selectedSong.firstNoteMidi)}</strong>
                </span>
                <button className="btn sm" onClick={() => audioEngine.noteOn(selectedSong.firstNoteMidi, 0.8, 1.0)}>
                  <Volume2 size={13} /> 들어보기
                </button>
                <button className={`btn sm ${capturingFirstNote ? 'active' : ''}`} onClick={() => setCapturingFirstNote((c) => !c)}>
                  {capturingFirstNote ? '건반에서 음을 누르세요...' : '건반으로 정하기'}
                </button>
              </div>

              {/* Arrangement */}
              <div>
                <div className="panel-header" style={{ marginBottom: 8 }}>
                  <span className="panel-title">편곡 순서 Arrangement</span>
                  <button
                    className="btn sm"
                    onClick={() =>
                      updateSong({
                        ...selectedSong,
                        arrangement: [...selectedSong.arrangement, { id: `p-${Date.now()}`, name: 'Solo', bars: '1 chorus', cue: '' }],
                      })
                    }
                  >
                    <Plus size={13} /> 구간 추가
                  </button>
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {selectedSong.arrangement.map((part, idx) => (
                    <div key={part.id} style={{ display: 'grid', gridTemplateColumns: '1fr 110px 1.4fr auto auto auto', gap: 6 }}>
                      <input
                        className="input"
                        value={part.name}
                        onChange={(e) => {
                          const next = [...selectedSong.arrangement];
                          next[idx] = { ...part, name: e.target.value };
                          updateSong({ ...selectedSong, arrangement: next });
                        }}
                      />
                      <input
                        className="input"
                        value={part.bars}
                        onChange={(e) => {
                          const next = [...selectedSong.arrangement];
                          next[idx] = { ...part, bars: e.target.value };
                          updateSong({ ...selectedSong, arrangement: next });
                        }}
                      />
                      <input
                        className="input"
                        placeholder="큐/메모"
                        value={part.cue}
                        onChange={(e) => {
                          const next = [...selectedSong.arrangement];
                          next[idx] = { ...part, cue: e.target.value };
                          updateSong({ ...selectedSong, arrangement: next });
                        }}
                      />
                      <button
                        className="btn sm"
                        disabled={idx === 0}
                        title="위로 이동"
                        aria-label="구간 위로 이동"
                        onClick={() => {
                          const next = [...selectedSong.arrangement];
                          [next[idx - 1], next[idx]] = [next[idx], next[idx - 1]];
                          updateSong({ ...selectedSong, arrangement: next });
                        }}
                      >
                        <ArrowUp size={12} />
                      </button>
                      <button
                        className="btn sm"
                        disabled={idx === selectedSong.arrangement.length - 1}
                        title="아래로 이동"
                        aria-label="구간 아래로 이동"
                        onClick={() => {
                          const next = [...selectedSong.arrangement];
                          [next[idx], next[idx + 1]] = [next[idx + 1], next[idx]];
                          updateSong({ ...selectedSong, arrangement: next });
                        }}
                      >
                        <ArrowDown size={12} />
                      </button>
                      <button
                        className="btn sm"
                        aria-label="구간 삭제"
                        onClick={() =>
                          updateSong({
                            ...selectedSong,
                            arrangement: selectedSong.arrangement.filter((_, i) => i !== idx),
                          })
                        }
                      >
                        <Trash2 size={12} />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                  엔딩 Ending
                  <input className="input" value={selectedSong.ending} onChange={(e) => updateSong({ ...selectedSong, ending: e.target.value })} />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                  메모 Notes
                  <input className="input" value={selectedSong.notes} onChange={(e) => updateSong({ ...selectedSong, notes: e.target.value })} />
                </label>
              </div>

              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                코드 진행 Chord changes (`|` 구분, `[A]` 구간, `%` 반복, `N.C.` 지원 — 부르는 키로 자동 이조됨)
                <textarea
                  className="textarea mono"
                  rows={4}
                  value={selectedSong.chordChart}
                  onChange={(e) => updateSong({ ...selectedSong, chordChart: e.target.value })}
                />
              </label>
            </div>
          )}
        </div>
      )}

      {/* SETS PAGE */}
      {subPage === 'sets' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(220px, 260px) 1fr', gap: 14 }}>
          <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button
              className="btn primary"
              onClick={() => {
                const ns: GigSet = { id: `set-${Date.now()}`, name: `Set ${sets.length + 1}`, items: [] };
                onSaveSets([...sets, ns]);
                setSelectedSetId(ns.id);
              }}
            >
              <Plus size={14} /> 새 세트 New set
            </button>
            {sets.map((st) => (
              <div
                key={st.id}
                onClick={() => setSelectedSetId(st.id)}
                style={{
                  padding: '10px 12px',
                  borderRadius: 8,
                  border: `1px solid ${selectedSet?.id === st.id ? 'var(--gold)' : 'var(--border-subtle)'}`,
                  background: selectedSet?.id === st.id ? 'var(--gold-soft)' : 'var(--bg-surface)',
                  cursor: 'pointer',
                }}
              >
                <div style={{ fontWeight: 600 }}>{st.name}</div>
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{st.items.length}곡</div>
              </div>
            ))}
          </div>

          {selectedSet && (
            <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input
                  className="input"
                  style={{ flex: 1, fontWeight: 600 }}
                  value={selectedSet.name}
                  onChange={(e) => onSaveSets(sets.map((s) => (s.id === selectedSet.id ? { ...s, name: e.target.value } : s)))}
                />
                <button
                  className="btn sm primary"
                  disabled={selectedSet.items.length === 0}
                  onClick={() => {
                    setStageSource('set');
                    setStageSongIdx(0);
                    setStagePartIdx(0);
                    setSubPage('stage');
                  }}
                >
                  <Play size={13} /> 이 세트로 무대 보기
                </button>
                <button
                  className="btn sm"
                  onClick={() => {
                    const next = sets.filter((s) => s.id !== selectedSet.id);
                    onSaveSets(next);
                    setSelectedSetId(next[0]?.id ?? '');
                  }}
                >
                  <Trash2 size={13} /> 삭제
                </button>
              </div>

              <div className="panel-title">세트에 곡 추가</div>
              <div className="chip-row">
                {songs.map((s) => (
                  <button
                    key={s.id}
                    className="chip"
                    onClick={() =>
                      onSaveSets(
                        sets.map((st) =>
                          st.id === selectedSet.id
                            ? { ...st, items: [...st.items, { id: `si-${Date.now()}-${Math.random()}`, songId: s.id }] }
                            : st
                        )
                      )
                    }
                  >
                    <Plus size={12} /> {s.title}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 6 }}>
                {selectedSet.items.map((item, idx) => {
                  const song = songs.find((s) => s.id === item.songId);
                  if (!song) return null;
                  return (
                    <div
                      key={item.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 10,
                        padding: '10px 12px',
                        borderRadius: 8,
                        background: 'var(--bg-surface)',
                        border: '1px solid var(--border-subtle)',
                      }}
                    >
                      <div>
                        <strong>{idx + 1}. {song.title}</strong>
                        <span style={{ fontSize: 12, color: 'var(--text-muted)', marginLeft: 8 }}>
                          {song.feel} · {song.tempo} BPM
                        </span>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>오늘 키:</span>
                        <select
                          className="select"
                          value={item.overrideKey ?? song.sungKey}
                          onChange={(e) => {
                            const val = Number(e.target.value);
                            onSaveSets(
                              sets.map((st) =>
                                st.id === selectedSet.id
                                  ? {
                                      ...st,
                                      items: st.items.map((it) => (it.id === item.id ? { ...it, overrideKey: val } : it)),
                                    }
                                  : st
                              )
                            );
                          }}
                        >
                          {Array.from({ length: 12 }, (_, k) => <option key={k} value={k}>{pcName(k, true)}</option>)}
                        </select>
                        <button
                          className="btn sm"
                          disabled={idx === 0}
                          aria-label="세트 곡 위로 이동"
                          onClick={() => {
                            const items = [...selectedSet.items];
                            [items[idx - 1], items[idx]] = [items[idx], items[idx - 1]];
                            onSaveSets(sets.map((st) => (st.id === selectedSet.id ? { ...st, items } : st)));
                          }}
                        >
                          <ArrowUp size={12} />
                        </button>
                        <button
                          className="btn sm"
                          disabled={idx === selectedSet.items.length - 1}
                          aria-label="세트 곡 아래로 이동"
                          onClick={() => {
                            const items = [...selectedSet.items];
                            [items[idx], items[idx + 1]] = [items[idx + 1], items[idx]];
                            onSaveSets(sets.map((st) => (st.id === selectedSet.id ? { ...st, items } : st)));
                          }}
                        >
                          <ArrowDown size={12} />
                        </button>
                        <button
                          className="btn sm"
                          aria-label="세트에서 곡 제거"
                          onClick={() =>
                            onSaveSets(
                              sets.map((st) =>
                                st.id === selectedSet.id
                                  ? { ...st, items: st.items.filter((it) => it.id !== item.id) }
                                  : st
                              )
                            )
                          }
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}

      {/* STAGE VIEW */}
      {subPage === 'stage' && activeStageSong && (
        <div className="panel stage-view">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <div className="segmented">
              <button className={`seg-btn ${stageSource === 'song' ? 'active' : ''}`} onClick={() => { setStageSource('song'); setStagePartIdx(0); }}>
                선택한 곡 ({selectedSong?.title})
              </button>
              {selectedSet && selectedSet.items.length > 0 && (
                <button className={`seg-btn ${stageSource === 'set' ? 'active' : ''}`} onClick={() => { setStageSource('set'); setStagePartIdx(0); }}>
                  세트 진행 ({selectedSet.name})
                </button>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <h2 className="stage-title">{activeStageSong.title}</h2>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 6, fontSize: 15, color: 'var(--text-secondary)' }}>
                <strong className="mono" style={{ color: 'var(--gold-bright)' }}>
                  Key: {pcName(stageEffectiveKey, true)} {activeStageSong.mode}
                </strong>
                <span>· {activeStageSong.feel}</span>
                <span className="mono">· {activeStageSong.tempo} BPM</span>
                <span>· {activeStageSong.meter} ({activeStageSong.chorusBars} bars)</span>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button className="btn" onClick={() => audioEngine.noteOn(stageFirstNoteMidi, 0.85, 1.2)}>
                <Music size={14} /> 첫 음 ({midiToName(stageFirstNoteMidi)})
              </button>
              <button className="btn primary" onClick={() => playCountOff(activeStageSong.tempo, activeStageSong.meter)}>
                <Volume2 size={14} /> 카운트오프 Count-off
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {activeStageSong.arrangement.map((part, idx) => (
              <div
                key={part.id}
                className={`stage-part ${stagePartIdx === idx ? 'active' : ''}`}
                onClick={() => setStagePartIdx(idx)}
              >
                <div>
                  <strong style={{ fontSize: 18, color: stagePartIdx === idx ? 'var(--gold-bright)' : 'var(--text-primary)' }}>
                    {part.name}
                  </strong>
                  {part.cue && <span style={{ marginLeft: 12, color: 'var(--text-secondary)' }}>{part.cue}</span>}
                </div>
                <span className="mono" style={{ color: 'var(--text-muted)' }}>{part.bars}</span>
              </div>
            ))}
          </div>

          {activeStageSong.ending && (
            <div style={{ padding: '10px 14px', borderRadius: 8, background: 'var(--bg-surface)', fontSize: 13.5, color: 'var(--coral)' }}>
              <strong>Ending:</strong> {activeStageSong.ending}
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6 }}>
            <button className="btn" onClick={() => setStagePartIdx((i) => Math.max(0, i - 1))}>
              <ChevronLeft size={16} /> 이전 Back (← / PageUp)
            </button>
            {stageSource === 'set' && selectedSet && selectedSet.items.length > 1 && (
              <div style={{ display: 'flex', gap: 6 }}>
                <button className="btn sm" onClick={() => { setStageSongIdx((i) => (i - 1 + selectedSet.items.length) % selectedSet.items.length); setStagePartIdx(0); }}>
                  이전 곡
                </button>
                <button className="btn sm" onClick={() => { setStageSongIdx((i) => (i + 1) % selectedSet.items.length); setStagePartIdx(0); }}>
                  다음 곡
                </button>
              </div>
            )}
            <button className="btn primary" onClick={() => setStagePartIdx((i) => Math.min(activeStageSong.arrangement.length - 1, i + 1))}>
              다음 구간 Next (→ / Space) <ChevronRight size={16} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
