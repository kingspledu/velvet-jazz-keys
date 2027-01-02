import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AppMode,
  BufferProfile,
  ChordQuality,
  DegreeRole,
  GigSet,
  GigSong,
  InstrumentId,
  MidiActionId,
} from './types';
import { audioEngine, INSTRUMENTS } from './engine/audioEngine';
import { midiEngine } from './engine/midiEngine';
import { analyzeMidiNotes, generateVoicing, getDiatonicChords } from './engine/musicTheory';
import { TopBar } from './components/TopBar';
import { KEYBOARD_SHORTCUT_MAP, PianoFooter } from './components/PianoFooter';
import { PlayView } from './components/PlayView';
import { StoryView } from './components/StoryView';
import { HarmonyView } from './components/HarmonyView';
import { VoicingsView } from './components/VoicingsView';
import { TwoFiveOneView } from './components/TwoFiveOneView';
import { TrainingView } from './components/TrainingView';
import { createBlankSong, GigView } from './components/GigView';
import { ActiveModal, Modals } from './components/Modals';

const STORAGE_SONGS_KEY = 'velvet_jazz_gig_songs_v1';
const STORAGE_SETS_KEY = 'velvet_jazz_gig_sets_v1';

const DEFAULT_SONGS: GigSong[] = [
  {
    ...createBlankSong(),
    id: 'song-autumn-sample',
    title: 'Autumn Leaves (My Gig Chart)',
    mode: 'minor',
    sungKey: 7,
    writtenKey: 7,
    feel: 'Medium Swing',
    tempo: 136,
    meter: '4/4',
    chorusBars: 32,
    firstNoteMidi: 67,
    chordChart:
      '[A] | Cm7 | F7 | B♭maj7 | E♭maj7 | Am7♭5 | D7 | Gm7 | % |\n[B] | Am7♭5 | D7 | Gm7 | % | Cm7 | F7 | B♭maj7 | E♭maj7 |\n[C] | Am7♭5 | D7 | Gm7 | C7 | Fm7 | B♭7 | E♭maj7 | D7alt |',
  },
];

export default function App() {
  const [mode, setMode] = useState<AppMode>('story');
  const [muted, setMuted] = useState(false);
  const [audioReady, setAudioReady] = useState(false);
  const [latencyMs, setLatencyMs] = useState(24);
  const [bufferProfile, setBufferProfile] = useState<BufferProfile>('quickest');

  const [instrument, setInstrument] = useState<InstrumentId>('ep');
  const [motorOn, setMotorOn] = useState(false);
  const [leslieFast, setLeslieFast] = useState(false);

  const [holdMode, setHoldMode] = useState(false);
  const [activeNotes, setActiveNotes] = useState<Set<number>>(new Set());
  const [highlightNotes, setHighlightNotes] = useState<Set<number>>(new Set());
  const [startMidi, setStartMidi] = useState(48); // C3
  const [keyboardBaseMidi, setKeyboardBaseMidi] = useState(60); // C4

  const [lastPlayedMidi, setLastPlayedMidi] = useState<number | null>(null);
  const [lastPlayedToken, setLastPlayedToken] = useState(0);

  const [activeModal, setActiveModal] = useState<ActiveModal>('none');
  const [midiVersion, setMidiVersion] = useState(0);
  const [externalBpm, setExternalBpm] = useState<number | null>(null);

  // Shared cross-view state
  const [harmonyKey, setHarmonyKey] = useState(0);
  const [activeSongBars, setActiveSongBars] = useState<
    { root: number; quality: ChordQuality; symbol: string }[]
  >([]);
  const [tradingPreset, setTradingPreset] = useState<{
    tempo: number;
    meter: '4/4' | '3/4';
    chorusBars: number;
  } | null>(null);
  const [focusGigSongId, setFocusGigSongId] = useState<string | null>(null);
  const [voicingPresetLaunch, setVoicingPresetLaunch] = useState<{
    voicing: 'guide';
    practice: 'my_song';
    token: number;
  } | null>(null);
  const [navSignal, setNavSignal] = useState<{ dir: 'next' | 'prev'; token: number }>({ dir: 'next', token: 0 });
  const [transportSignal, setTransportSignal] = useState<{ type: 'start' | 'stop' | 'toggle'; token: number }>({
    type: 'toggle',
    token: 0,
  });

  // Gig local storage
  const [gigSongs, setGigSongs] = useState<GigSong[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_SONGS_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    return DEFAULT_SONGS;
  });

  const [gigSets, setGigSets] = useState<GigSet[]>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_SETS_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    return [{ id: 'set-1', name: 'Set 1 · Club Night', items: [{ id: 'si-1', songId: 'song-autumn-sample' }] }];
  });

  const [stageMode, setStageMode] = useState(false);
  const [stageShowPiano, setStageShowPiano] = useState(false);

  const holdModeRef = useRef(holdMode);
  holdModeRef.current = holdMode;
  const activeNotesRef = useRef(activeNotes);
  activeNotesRef.current = activeNotes;
  const harmonyKeyRef = useRef(harmonyKey);
  harmonyKeyRef.current = harmonyKey;
  const instrumentRef = useRef(instrument);
  instrumentRef.current = instrument;

  const saveGigSongs = useCallback((next: GigSong[]) => {
    setGigSongs(next);
    try {
      localStorage.setItem(STORAGE_SONGS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const saveGigSets = useCallback((next: GigSet[]) => {
    setGigSets(next);
    try {
      localStorage.setItem(STORAGE_SETS_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const syncAudioInfo = useCallback(() => {
    const info = audioEngine.getLatencyInfo();
    setAudioReady(info.initialized);
    setLatencyMs(info.outputMs);
  }, []);

  const triggerNoteOn = useCallback(
    (midi: number, velocity = 0.78, fromExternal = false) => {
      if (holdModeRef.current && !fromExternal && activeNotesRef.current.has(midi)) {
        audioEngine.noteOff(midi);
        midiEngine.sendNoteOut(midi, false, 0);
        setActiveNotes((prev) => {
          const next = new Set(prev);
          next.delete(midi);
          return next;
        });
        setLastPlayedMidi(midi);
        setLastPlayedToken((t) => t + 1);
        return;
      }

      audioEngine.noteOn(midi, velocity);
      if (!fromExternal) {
        midiEngine.recordNoteEvent(midi, velocity, true);
        midiEngine.sendNoteOut(midi, true, velocity);
      }
      setActiveNotes((prev) => {
        const next = new Set(prev);
        next.add(midi);
        return next;
      });
      setLastPlayedMidi(midi);
      setLastPlayedToken((t) => t + 1);
      syncAudioInfo();
    },
    [syncAudioInfo]
  );

  const triggerNoteOff = useCallback((midi: number, fromExternal = false) => {
    if (holdModeRef.current && !fromExternal) return;
    audioEngine.noteOff(midi);
    if (!fromExternal) {
      midiEngine.recordNoteEvent(midi, 0, false);
      midiEngine.sendNoteOut(midi, false, 0);
    }
    setActiveNotes((prev) => {
      if (!prev.has(midi)) return prev;
      const next = new Set(prev);
      next.delete(midi);
      return next;
    });
  }, []);

  const handleReleaseAll = useCallback(() => {
    audioEngine.stopAll();
    for (const m of activeNotesRef.current) {
      midiEngine.sendNoteOut(m, false, 0);
    }
    setActiveNotes(new Set());
    setHighlightNotes(new Set());
  }, []);

  const handleReplay = useCallback(() => {
    const notes = Array.from(activeNotesRef.current);
    if (notes.length === 0) return;
    audioEngine.playChord(notes, 'block', 1.2);
  }, []);

  const handlePlayNotes = useCallback(
    (notes: number[], playMode: 'block' | 'arpeggio' = 'block') => {
      audioEngine.playChord(notes, playMode, 1.25);
      setHighlightNotes(new Set(notes));
      syncAudioInfo();
    },
    [syncAudioInfo]
  );

  const handlePreviewChord = useCallback(
    (root: number, quality: ChordQuality) => {
      const notes = generateVoicing(root, quality, 'close', 4);
      audioEngine.stopAll();
      audioEngine.playChord(notes, 'block', 1.5);
      setHoldMode(true);
      setActiveNotes(new Set(notes));
      syncAudioInfo();
    },
    [syncAudioInfo]
  );

  const handleShiftOctave = useCallback((delta: number) => {
    setStartMidi((s) => Math.max(21, Math.min(84, s + delta * 12)));
    setKeyboardBaseMidi((b) => Math.max(24, Math.min(84, b + delta * 12)));
  }, []);

  // Handle 21 MIDI Learn actions
  const handleMidiAction = useCallback(
    (action: MidiActionId, ccVal?: number) => {
      if (action === 'replay') handleReplay();
      else if (action === 'releaseAll') handleReleaseAll();
      else if (action === 'toggleHold') setHoldMode((h) => !h);
      else if (action === 'octaveDown') handleShiftOctave(-1);
      else if (action === 'octaveUp') handleShiftOctave(1);
      else if (action === 'nextView') {
        const order: AppMode[] = ['story', 'play', 'harmony', 'voicings', '251', 'training', 'gig'];
        setMode((m) => order[(order.indexOf(m) + 1) % order.length]);
      } else if (action === 'nextItem') {
        setNavSignal((s) => ({ dir: 'next', token: s.token + 1 }));
      } else if (action === 'prevItem') {
        setNavSignal((s) => ({ dir: 'prev', token: s.token + 1 }));
      } else if (action === 'startStop') {
        setTransportSignal((s) => ({ type: 'toggle', token: s.token + 1 }));
      } else if (action === 'nextInstrument') {
        const idx = INSTRUMENTS.findIndex((i) => i.id === instrumentRef.current);
        const nextInst = INSTRUMENTS[(idx + 1) % INSTRUMENTS.length].id;
        setInstrument(nextInst);
        audioEngine.setInstrument(nextInst);
      } else if (action === 'toggleMotorLeslie') {
        setMotorOn((m) => {
          audioEngine.setMotor(!m);
          return !m;
        });
        setLeslieFast((l) => {
          audioEngine.setLeslieFast(!l);
          return !l;
        });
      } else if (action === 'volumeCC' && ccVal !== undefined) {
        audioEngine.setVolume(ccVal);
      } else if (action === 'harmonyKeyCC' && ccVal !== undefined) {
        setHarmonyKey(Math.min(11, Math.floor(ccVal * 12)));
      } else if (action === 'scrollKeysCC' && ccVal !== undefined) {
        setStartMidi(Math.round(21 + ccVal * 60));
      } else if (action.startsWith('keyChord')) {
        const num = Number(action.replace('keyChord', '')) - 1;
        const dia = getDiatonicChords(harmonyKeyRef.current, 'major')[num];
        if (dia) handlePreviewChord(dia.root, dia.q);
      }
    },
    [handleReplay, handleReleaseAll, handleShiftOctave, handlePreviewChord]
  );

  // Initialize Web MIDI
  useEffect(() => {
    midiEngine.init({
      onNoteOn: (midi, vel, ext) => triggerNoteOn(midi, vel, ext),
      onNoteOff: (midi, ext) => triggerNoteOff(midi, ext),
      onSustain: (down) => audioEngine.setSustainPedal(down),
      onVolumeCC: (v) => audioEngine.setVolume(v),
      onModWheelCC: (v) => {
        const on = v >= 0.5;
        setMotorOn(on);
        audioEngine.setMotor(on);
        setLeslieFast(on);
        audioEngine.setLeslieFast(on);
      },
      onAction: handleMidiAction,
      onClockPulse: (bpm) => {
        if (bpm) setExternalBpm(bpm);
      },
      onTransport: (state) => {
        setTransportSignal((s) => ({ type: state, token: s.token + 1 }));
      },
      onStatusChange: () => setMidiVersion((v) => v + 1),
    });
  }, [triggerNoteOn, triggerNoteOff, handleMidiAction]);

  // Computer keyboard piano input
  useEffect(() => {
    const pressedKeys = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const k = e.key.toLowerCase();
      if (k === 'z') {
        handleShiftOctave(-1);
        return;
      }
      if (k === 'x') {
        handleShiftOctave(1);
        return;
      }
      if (k in KEYBOARD_SHORTCUT_MAP && !pressedKeys.has(k)) {
        pressedKeys.add(k);
        triggerNoteOn(keyboardBaseMidi + KEYBOARD_SHORTCUT_MAP[k], 0.78);
      }
    };
    const onKeyUp = (e: KeyboardEvent) => {
      const k = e.key.toLowerCase();
      if (k in KEYBOARD_SHORTCUT_MAP && pressedKeys.has(k)) {
        pressedKeys.delete(k);
        triggerNoteOff(keyboardBaseMidi + KEYBOARD_SHORTCUT_MAP[k]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [keyboardBaseMidi, triggerNoteOn, triggerNoteOff, handleShiftOctave]);

  // Real-time chord analysis & key badges
  const activeNotesArr = useMemo(() => Array.from(activeNotes), [activeNotes]);
  const analysis = useMemo(() => analyzeMidiNotes(activeNotesArr), [activeNotesArr]);
  const badges = useMemo(() => {
    if (analysis) return analysis.badges;
    return new Map<number, { label: string; role: DegreeRole }>();
  }, [analysis]);

  const showPiano = !(mode === 'gig' && stageMode && !stageShowPiano);

  return (
    <div className="app-shell">
      <TopBar
        mode={mode}
        onModeChange={setMode}
        muted={muted}
        audioReady={audioReady}
        latencyMs={latencyMs}
        midiConnectedCount={midiEngine.inputs.length}
        bluetoothName={midiEngine.bluetoothDeviceName}
        dawActive={!!midiEngine.selectedOutputId || midiEngine.followDawClock}
        onToggleMute={() => {
          audioEngine.ensureContext();
          const next = !muted;
          setMuted(next);
          audioEngine.setMuted(next);
          syncAudioInfo();
        }}
        onOpenLatency={() => setActiveModal('info')}
        onOpenMidi={() => setActiveModal('midi')}
        onOpenDaw={() => setActiveModal('daw')}
      />

      <main className="main-workspace">
        <div className="workspace-inner">
          {mode === 'story' && (
            <StoryView
              activeNotes={activeNotesArr}
              onPlayNotes={handlePlayNotes}
              onHighlightNotes={(n) => setHighlightNotes(new Set(n))}
              onOpenMidiModal={() => setActiveModal('midi')}
              midiConnected={midiEngine.inputs.length > 0 || !!midiEngine.bluetoothDeviceName}
            />
          )}

          {mode === 'play' && (
            <PlayView
              activeNotes={activeNotesArr}
              analysis={analysis}
              onPlayNotes={handlePlayNotes}
              onPreviewChord={handlePreviewChord}
            />
          )}

          {mode === 'harmony' && (
            <HarmonyView
              harmonyKey={harmonyKey}
              onHarmonyKeyChange={setHarmonyKey}
              gigSongs={gigSongs}
              onPlayNotes={handlePlayNotes}
              onSelectActiveSong={setActiveSongBars}
              onCreateGigCardFromSong={(info) => {
                const newSong: GigSong = {
                  ...createBlankSong(),
                  title: info.title,
                  sungKey: info.key,
                  writtenKey: info.key,
                  mode: info.mode,
                  tempo: info.tempo,
                  chordChart: info.chart,
                };
                saveGigSongs([newSong, ...gigSongs]);
                setMode('gig');
              }}
              onOpenVoicingsForSong={() => {
                setVoicingPresetLaunch((p) => ({ voicing: 'guide', practice: 'my_song', token: (p?.token ?? 0) + 1 }));
                setMode('voicings');
              }}
              externalBpm={externalBpm}
              focusGigSongId={focusGigSongId}
              transportSignal={transportSignal}
            />
          )}

          {mode === 'voicings' && (
            <VoicingsView
              activeSongBars={activeSongBars}
              activeNotes={activeNotesArr}
              onPlayNotes={handlePlayNotes}
              onHighlightNotes={(n) => setHighlightNotes(new Set(n))}
              presetLaunch={voicingPresetLaunch}
              navSignal={navSignal}
            />
          )}

          {mode === '251' && (
            <TwoFiveOneView
              activeNotes={activeNotesArr}
              onPlayNotes={handlePlayNotes}
              onHighlightNotes={(n) => setHighlightNotes(new Set(n))}
              externalBpm={externalBpm}
              transportSignal={transportSignal}
              navSignal={navSignal}
            />
          )}

          {mode === 'training' && (
            <TrainingView
              lastPlayedMidi={lastPlayedMidi}
              lastPlayedToken={lastPlayedToken}
              externalBpm={externalBpm}
              tradingPreset={tradingPreset}
              transportSignal={transportSignal}
              navSignal={navSignal}
            />
          )}

          {mode === 'gig' && (
            <GigView
              songs={gigSongs}
              sets={gigSets}
              onSaveSongs={saveGigSongs}
              onSaveSets={saveGigSets}
              lastPlayedMidi={lastPlayedMidi}
              lastPlayedToken={lastPlayedToken}
              onStudySong={(id) => {
                setFocusGigSongId(id);
                setMode('harmony');
              }}
              onPracticeGuideTones={(bars) => {
                setActiveSongBars(bars);
                setVoicingPresetLaunch((p) => ({ voicing: 'guide', practice: 'my_song', token: (p?.token ?? 0) + 1 }));
                setMode('voicings');
              }}
              onLaunchTrading={(preset) => {
                setTradingPreset(preset);
                setMode('training');
              }}
              stageMode={stageMode}
              onStageModeChange={setStageMode}
              stageShowPiano={stageShowPiano}
              onToggleStagePiano={() => setStageShowPiano((s) => !s)}
              navSignal={navSignal}
              transportSignal={transportSignal}
            />
          )}
        </div>
      </main>

      {showPiano && (
        <PianoFooter
          activeNotes={activeNotes}
          highlightNotes={highlightNotes}
          badges={badges}
          holdMode={holdMode}
          onToggleHold={() => setHoldMode((h) => !h)}
          onReleaseAll={handleReleaseAll}
          onReplay={handleReplay}
          instrument={instrument}
          onInstrumentChange={(id) => {
            setInstrument(id);
            audioEngine.setInstrument(id);
          }}
          motorOn={motorOn}
          onToggleMotor={() => {
            const next = !motorOn;
            setMotorOn(next);
            audioEngine.setMotor(next);
          }}
          leslieFast={leslieFast}
          onToggleLeslie={() => {
            const next = !leslieFast;
            setLeslieFast(next);
            audioEngine.setLeslieFast(next);
          }}
          onOpenInfo={() => setActiveModal('info')}
          startMidi={startMidi}
          visibleWhiteCount={21}
          onShiftOctave={handleShiftOctave}
          onSetStartMidi={setStartMidi}
          keyboardBaseMidi={keyboardBaseMidi}
          onKeyDown={(m) => triggerNoteOn(m, 0.78)}
          onKeyUp={(m) => triggerNoteOff(m)}
        />
      )}

      <Modals
        activeModal={activeModal}
        onClose={() => setActiveModal('none')}
        muted={muted}
        onToggleMute={() => {
          const next = !muted;
          setMuted(next);
          audioEngine.setMuted(next);
        }}
        bufferProfile={bufferProfile}
        onBufferProfileChange={async (p) => {
          setBufferProfile(p);
          await audioEngine.setBufferProfile(p);
          syncAudioInfo();
        }}
        midiVersion={midiVersion}
        onMidiStateRefresh={() => setMidiVersion((v) => v + 1)}
      />
    </div>
  );
}
