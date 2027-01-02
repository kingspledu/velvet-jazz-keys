import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Star,
  Lock,
  Unlock,
  Play,
  Square,
  Volume2,
  Mic,
  MicOff,
  Bluetooth,
  Flame,
  ArrowLeft,
  CheckCircle2,
  Plus,
  Trash2,
  Youtube,
  Download,
  Upload,
  Sparkles,
  RotateCcw,
} from 'lucide-react';
import {
  extractYoutubeId,
  LEVEL_TEST_STEPS,
  parseCustomBalladLyrics,
  STORY_CHAPTERS,
  StoryProgress,
  StoryStage,
} from '../engine/storyCurriculum';
import { midiToName, transposeChordSymbol } from '../engine/musicTheory';
import { audioEngine } from '../engine/audioEngine';
import { PitchReading, vocalPitchEngine } from '../engine/vocalPitchEngine';

const PROGRESS_STORAGE_KEY = 'velvet_jazz_story_progress_v1';
const CUSTOM_STAGES_KEY = 'velvet_jazz_story_custom_stages_v1';

const DEFAULT_PROGRESS: StoryProgress = {
  placementDone: false,
  recommendedChapter: 1,
  stars: {},
  streakDays: 0,
  lastStudyDate: null,
  unlockAll: false,
};

const SAMPLE_CUSTOM_LYRICS = `[C] 오늘도 하루가 [G/B] 천천히 저물어 가네
[Am7] 창밖을 바라보며 [Em7] 네 이름을 불러 봐
[Fmaj7] 조금 서툴러도 [C/E] 괜찮다고 말해 주던
[Dm7] 그 따뜻한 미소가 [G7] 아직 선명해`;

interface StoryViewProps {
  activeNotes: number[];
  onPlayNotes: (notes: number[], mode?: 'block' | 'arpeggio') => void;
  onHighlightNotes: (notes: number[]) => void;
  onOpenMidiModal: () => void;
  midiConnected: boolean;
}

export const StoryView: React.FC<StoryViewProps> = ({
  activeNotes,
  onPlayNotes,
  onHighlightNotes,
  onOpenMidiModal,
  midiConnected,
}) => {
  const [progress, setProgress] = useState<StoryProgress>(() => {
    try {
      const raw = localStorage.getItem(PROGRESS_STORAGE_KEY);
      if (raw) return { ...DEFAULT_PROGRESS, ...JSON.parse(raw) };
    } catch {
      // ignore
    }
    return DEFAULT_PROGRESS;
  });

  const [customStages, setCustomStages] = useState<StoryStage[]>(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_STAGES_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    return [];
  });

  const [screen, setScreen] = useState<'map' | 'level_test' | 'stage' | 'builder'>(
    progress.placementDone ? 'map' : 'map'
  );

  // Level Test state
  const [ltIdx, setLtIdx] = useState(0);
  const [ltScore, setLtScore] = useState(0);
  const [ltMatched, setLtMatched] = useState(false);

  // Active Stage state
  const [activeStage, setActiveStage] = useState<StoryStage | null>(null);
  const [stepIdx, setStepIdx] = useState(0);
  const [playMode, setPlayMode] = useState<'wait' | 'play'>('wait');
  const [isRunningPlay, setIsRunningPlay] = useState(false);
  const [transpose, setTranspose] = useState(0);
  const [tempo, setTempo] = useState(72);
  const [melodyGuideOn, setMelodyGuideOn] = useState(true);
  const [stepMatched, setStepMatched] = useState(false);
  const [hitCount, setHitCount] = useState(0);
  const [stageCleared, setStageCleared] = useState<{ stars: number; accuracy: number } | null>(null);

  // Vocal Pitch Coach (optional mic toggle)
  const [micOn, setMicOn] = useState(false);
  const [micError, setMicError] = useState('');
  const [pitch, setPitch] = useState<PitchReading | null>(null);

  // Custom Ballad Builder state
  const [customTitle, setCustomTitle] = useState('나만의 인기 발라드 연습');
  const [customTempo, setCustomTempo] = useState(74);
  const [customYoutube, setCustomYoutube] = useState('');
  const [customText, setCustomText] = useState(SAMPLE_CUSTOM_LYRICS);

  const playTimerRef = useRef<number | null>(null);

  const saveProgress = (next: StoryProgress) => {
    setProgress(next);
    try {
      localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const saveCustomStages = (next: StoryStage[]) => {
    setCustomStages(next);
    try {
      localStorage.setItem(CUSTOM_STAGES_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  };

  const stopPlayTimer = () => {
    if (playTimerRef.current) {
      window.clearTimeout(playTimerRef.current);
      playTimerRef.current = null;
    }
    setIsRunningPlay(false);
  };

  useEffect(() => {
    return () => {
      stopPlayTimer();
      vocalPitchEngine.stop();
    };
  }, []);

  const allBuiltInStages = useMemo(
    () => STORY_CHAPTERS.flatMap((c) => c.stages),
    []
  );

  const totalStars = useMemo(
    () => Object.values(progress.stars).reduce((a, b) => a + b, 0),
    [progress.stars]
  );

  const isStageUnlocked = (stage: StoryStage): boolean => {
    if (progress.unlockAll || stage.isCustom) return true;
    if (stage.chapterId <= progress.recommendedChapter && stage.order === 1) return true;
    if (stage.id === 'ch1-s1') return true;
    const idx = allBuiltInStages.findIndex((s) => s.id === stage.id);
    if (idx <= 0) return true;
    const prev = allBuiltInStages[idx - 1];
    return (progress.stars[prev.id] ?? 0) > 0;
  };

  const recordStageClear = (stageId: string, starsEarned: number) => {
    const today = new Date().toISOString().slice(0, 10);
    let streak = progress.streakDays;
    if (progress.lastStudyDate !== today) {
      streak = progress.lastStudyDate ? progress.streakDays + 1 : 1;
    }
    const prevBest = progress.stars[stageId] ?? 0;
    saveProgress({
      ...progress,
      stars: { ...progress.stars, [stageId]: Math.max(prevBest, starsEarned) },
      streakDays: streak,
      lastStudyDate: today,
    });
  };

  const openStage = (stage: StoryStage) => {
    stopPlayTimer();
    setActiveStage(stage);
    setStepIdx(0);
    setTempo(stage.tempo);
    setTranspose(0);
    setHitCount(0);
    setStageCleared(null);
    setStepMatched(false);
    setScreen('stage');
    if (stage.steps[0]) {
      onHighlightNotes(stage.steps[0].targetMidis);
    }
  };

  // Highlight current target notes on bottom 88-key piano
  const currentStep = activeStage?.steps[stepIdx];
  const transposedTargets = useMemo(
    () => (currentStep ? currentStep.targetMidis.map((m) => m + transpose) : []),
    [currentStep, transpose]
  );
  const transposedMelody = currentStep?.melodyMidi !== undefined ? currentStep.melodyMidi + transpose : undefined;

  useEffect(() => {
    if (screen === 'stage' && currentStep && !stageCleared) {
      onHighlightNotes(transposedTargets);
    } else if (screen === 'level_test') {
      const lt = LEVEL_TEST_STEPS[ltIdx];
      if (lt) onHighlightNotes(lt.targetMidis);
    }
  }, [screen, stepIdx, transpose, ltIdx, stageCleared]);

  // Live MIDI / Keyboard matching for Level Test
  useEffect(() => {
    if (screen !== 'level_test' || ltMatched) return;
    const lt = LEVEL_TEST_STEPS[ltIdx];
    if (!lt || activeNotes.length < lt.targetMidis.length) return;
    const playedPcs = new Set(activeNotes.map((m) => m % 12));
    const ok = lt.targetMidis.every((m) => playedPcs.has(m % 12));
    if (ok) {
      setLtMatched(true);
      const nextScore = ltScore + 1;
      setLtScore(nextScore);
      window.setTimeout(() => {
        setLtMatched(false);
        if (ltIdx + 1 < LEVEL_TEST_STEPS.length) {
          setLtIdx((i) => i + 1);
        } else {
          finishLevelTest(nextScore);
        }
      }, 600);
    }
  }, [activeNotes, screen, ltIdx, ltMatched, ltScore]);

  const finishLevelTest = (score: number) => {
    const rec = score >= 3 ? 3 : score >= 2 ? 2 : 1;
    saveProgress({ ...progress, placementDone: true, recommendedChapter: rec });
    setScreen('map');
    onHighlightNotes([]);
  };

  // Live MIDI / Keyboard matching for Active Stage (Wait Mode & Play Mode)
  useEffect(() => {
    if (screen !== 'stage' || !activeStage || !currentStep || stageCleared || stepMatched) return;
    if (activeNotes.length === 0) return;

    const playedPcs = new Set(activeNotes.map((m) => m % 12));
    const targetPcs = [...new Set(transposedTargets.map((m) => m % 12))];
    const matched = targetPcs.every((pc) => playedPcs.has(pc));

    if (matched) {
      setStepMatched(true);
      const nextHits = hitCount + 1;
      setHitCount(nextHits);
      if (melodyGuideOn && transposedMelody !== undefined) {
        audioEngine.noteOn(transposedMelody, 0.72, 0.9);
      }

      if (playMode === 'wait') {
        window.setTimeout(() => {
          setStepMatched(false);
          if (stepIdx + 1 < activeStage.steps.length) {
            setStepIdx((i) => i + 1);
          } else {
            const acc = Math.round((nextHits / activeStage.steps.length) * 100);
            const stars = acc >= 90 ? 3 : acc >= 70 ? 2 : 1;
            setStageCleared({ stars, accuracy: Math.min(100, acc) });
            recordStageClear(activeStage.id, stars);
          }
        }, 480);
      }
    }
  }, [activeNotes, screen, activeStage, currentStep, transposedTargets, stageCleared, stepMatched, playMode]);

  // Real-time Play Mode (metronome + auto-advancing bar progression)
  const startPlayMode = () => {
    if (!activeStage) return;
    stopPlayTimer();
    setStageCleared(null);
    setStepIdx(0);
    setHitCount(0);
    setIsRunningPlay(true);

    let idx = 0;
    const runStep = () => {
      const st = activeStage.steps[idx];
      if (!st) {
        stopPlayTimer();
        setStageCleared({ stars: 3, accuracy: 100 });
        recordStageClear(activeStage.id, 3);
        return;
      }
      setStepIdx(idx);
      setStepMatched(false);
      const targets = st.targetMidis.map((m) => m + transpose);
      const mel = st.melodyMidi !== undefined ? st.melodyMidi + transpose : undefined;
      onPlayNotes(mel && melodyGuideOn ? [...targets, mel] : targets, 'block');

      const stepMs = (60000 / Math.max(40, tempo)) * (st.beats || 4);
      idx++;
      playTimerRef.current = window.setTimeout(runStep, stepMs);
    };
    runStep();
  };

  const toggleMic = async () => {
    if (micOn) {
      vocalPitchEngine.stop();
      setMicOn(false);
      setPitch(null);
      setMicError('');
      return;
    }
    try {
      setMicError('');
      await vocalPitchEngine.start((reading) => setPitch(reading));
      setMicOn(true);
    } catch (err) {
      setMicError(err instanceof Error ? err.message : '마이크 권한이 필요합니다.');
      setMicOn(false);
    }
  };

  const handleExportProgress = () => {
    const blob = new Blob([JSON.stringify({ progress, customStages }, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'velvet-jazz-story-progress.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportProgress = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result));
        if (parsed.progress) saveProgress({ ...DEFAULT_PROGRESS, ...parsed.progress });
        if (Array.isArray(parsed.customStages)) saveCustomStages(parsed.customStages);
      } catch {
        alert('올바른 스토리 진도 JSON 파일이 아닙니다.');
      }
    };
    reader.readAsText(file);
  };

  // ==================== LEVEL TEST SCREEN ====================
  if (screen === 'level_test') {
    const lt = LEVEL_TEST_STEPS[ltIdx];
    return (
      <div className="panel" style={{ textAlign: 'center', padding: '32px 24px', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <button className="btn sm" onClick={() => { setScreen('map'); onHighlightNotes([]); }}>
            <ArrowLeft size={14} /> 맵으로 돌아가기
          </button>
          <span className="mono" style={{ fontSize: 12, color: 'var(--gold-bright)' }}>
            입문 레벨 테스트 {ltIdx + 1} / {LEVEL_TEST_STEPS.length}
          </span>
        </div>

        <div style={{ fontFamily: 'var(--font-serif)', fontSize: 30, fontWeight: 700, color: 'var(--gold-bright)' }}>
          {lt.prompt}
        </div>
        <div style={{ color: 'var(--text-secondary)', fontSize: 14 }}>{lt.hint}</div>
        <div className="mono" style={{ fontSize: 14, color: 'var(--blue)' }}>
          목표 음: {lt.targetMidis.map((m) => midiToName(m)).join(' · ')}
        </div>

        {ltMatched && (
          <div style={{ color: 'var(--emerald)', fontWeight: 600, display: 'flex', justifyContent: 'center', alignItems: 'center', gap: 6 }}>
            <CheckCircle2 size={18} /> 정확합니다! 다음 단계로 넘어갑니다...
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 8 }}>
          <button className="btn sm" onClick={() => onPlayNotes(lt.targetMidis, 'block')}>
            <Volume2 size={14} /> 소리 들어보기
          </button>
          <button
            className="btn sm"
            onClick={() => {
              if (ltIdx + 1 < LEVEL_TEST_STEPS.length) setLtIdx((i) => i + 1);
              else finishLevelTest(ltScore);
            }}
          >
            모르겠어요 (건너뛰기)
          </button>
        </div>
      </div>
    );
  }

  // ==================== CUSTOM BALLAD BUILDER ====================
  if (screen === 'builder') {
    const ytId = extractYoutubeId(customYoutube);
    return (
      <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        <div className="panel-header">
          <div className="panel-title">
            <Sparkles size={15} color="var(--gold)" /> 나만의 인기 발라드 스테이지 만들기
          </div>
          <button className="btn sm" onClick={() => setScreen('map')}>
            <ArrowLeft size={14} /> 맵으로 돌아가기
          </button>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: 10 }}>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
            곡 제목 Title
            <input className="input" value={customTitle} onChange={(e) => setCustomTitle(e.target.value)} />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
            템포 Tempo (BPM)
            <input
              type="number"
              className="input mono"
              value={customTempo}
              onChange={(e) => setCustomTempo(Number(e.target.value) || 74)}
            />
          </label>
          <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
            YouTube 원곡 / MR 링크 (선택)
            <input
              className="input"
              placeholder="https://www.youtube.com/watch?v=..."
              value={customYoutube}
              onChange={(e) => setCustomYoutube(e.target.value)}
            />
          </label>
        </div>

        {ytId && (
          <div style={{ fontSize: 12, color: 'var(--emerald)' }}>
            ✓ YouTube 영상 인식됨 (ID: <span className="mono">{ytId}</span>) — 스테이지에서 영상과 함께 연습할 수 있습니다.
          </div>
        )}

        <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
          코드 + 가사 입력 (대괄호 <code>[코드]</code> 뒤에 가사를 적어 주세요)
          <textarea
            className="textarea mono"
            rows={6}
            value={customText}
            onChange={(e) => setCustomText(e.target.value)}
          />
        </label>

        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <button
            className="btn primary"
            onClick={() => {
              const stage = parseCustomBalladLyrics(customText, customTitle, customTempo, customYoutube);
              if (stage.steps.length === 0) {
                alert('최소 1개 이상의 [코드]를 입력해 주세요.');
                return;
              }
              saveCustomStages([stage, ...customStages]);
              openStage(stage);
            }}
          >
            <Play size={14} /> 저장하고 바로 연습 시작
          </button>
        </div>
      </div>
    );
  }

  // ==================== ACTIVE STAGE PLAYER ====================
  if (screen === 'stage' && activeStage && currentStep) {
    const ytId = activeStage.youtubeUrl ? extractYoutubeId(activeStage.youtubeUrl) : null;
    const pitchDiff =
      pitch && transposedMelody !== undefined
        ? (pitch.midi - transposedMelody) * 100 + pitch.cents
        : null;
    const pitchInTune = pitchDiff !== null && Math.abs(pitchDiff) <= 45;

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
        {/* Stage Top Bar */}
        <div className="panel">
          <div className="panel-header" style={{ marginBottom: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <button
                className="btn sm"
                onClick={() => {
                  stopPlayTimer();
                  vocalPitchEngine.stop();
                  setMicOn(false);
                  onHighlightNotes([]);
                  setScreen('map');
                }}
              >
                <ArrowLeft size={14} /> 챕터 맵
              </button>
              <div>
                <div style={{ fontWeight: 700, fontSize: 16, color: 'var(--gold-bright)' }}>{activeStage.title}</div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{activeStage.subtitle}</div>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
              <div className="segmented">
                <button
                  className={`seg-btn ${playMode === 'wait' ? 'active' : ''}`}
                  onClick={() => {
                    stopPlayTimer();
                    setPlayMode('wait');
                  }}
                >
                  연습 모드 (대기)
                </button>
                <button
                  className={`seg-btn ${playMode === 'play' ? 'active' : ''}`}
                  onClick={() => setPlayMode('play')}
                >
                  실전 모드 (템포)
                </button>
              </div>

              {playMode === 'play' && (
                <button className="btn sm primary" onClick={isRunningPlay ? stopPlayTimer : startPlayMode}>
                  {isRunningPlay ? <Square size={13} /> : <Play size={13} />}
                  <span>{isRunningPlay ? '정지' : '시작'}</span>
                </button>
              )}

              <button
                className="btn sm"
                onClick={() => {
                  onPlayNotes(
                    melodyGuideOn && transposedMelody !== undefined
                      ? [...transposedTargets, transposedMelody]
                      : transposedTargets,
                    'block'
                  );
                }}
              >
                <Volume2 size={13} /> 시범 듣기
              </button>
            </div>
          </div>

          {/* Vocal, Transpose, Tempo, Mic Controls */}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', paddingTop: 10, borderTop: '1px solid var(--border-subtle)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>키 이조</span>
              <button className="btn sm" onClick={() => setTranspose((t) => Math.max(-6, t - 1))}>−</button>
              <span className="mono" style={{ minWidth: 32, textAlign: 'center', fontSize: 12 }}>
                {transpose > 0 ? `+${transpose}` : transpose}
              </span>
              <button className="btn sm" onClick={() => setTranspose((t) => Math.min(6, t + 1))}>+</button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>템포</span>
              <button className="btn sm" onClick={() => setTempo((t) => Math.max(40, t - 5))}>−</button>
              <span className="mono" style={{ minWidth: 36, textAlign: 'center', fontSize: 12 }}>{tempo}</span>
              <button className="btn sm" onClick={() => setTempo((t) => Math.min(180, t + 5))}>+</button>
            </div>

            {activeStage.hasVocals && (
              <>
                <button
                  className={`btn sm ${melodyGuideOn ? 'active' : ''}`}
                  onClick={() => setMelodyGuideOn((m) => !m)}
                >
                  멜로디 가이드 {melodyGuideOn ? 'ON' : 'OFF'}
                </button>
                <button className={`btn sm ${micOn ? 'active' : ''}`} onClick={toggleMic}>
                  {micOn ? <Mic size={13} /> : <MicOff size={13} />}
                  <span>마이크 음정 체크 {micOn ? 'ON' : 'OFF'}</span>
                </button>
              </>
            )}

            <span style={{ fontSize: 12, color: 'var(--text-secondary)', marginLeft: 'auto' }}>
              💡 {activeStage.tip}
            </span>
          </div>
        </div>

        {/* Optional Live Vocal Pitch Coach Meter */}
        {(micOn || micError) && (
          <div className="panel" style={{ padding: '12px 16px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            {micError ? (
              <span style={{ color: 'var(--coral)', fontSize: 13 }}>{micError}</span>
            ) : (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>마이크 보컬 음정</span>
                  <strong className="mono" style={{ fontSize: 18, color: pitchInTune ? 'var(--emerald)' : 'var(--gold-bright)' }}>
                    {pitch ? `${pitch.noteName} (${pitch.hz}Hz)` : '노래를 불러 보세요...'}
                  </strong>
                </div>
                {transposedMelody !== undefined && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                    <span style={{ color: 'var(--text-muted)' }}>목표 멜로디:</span>
                    <strong className="mono">{midiToName(transposedMelody)}</strong>
                    {pitchDiff !== null && (
                      <span style={{ color: pitchInTune ? 'var(--emerald)' : 'var(--coral)', fontWeight: 600 }}>
                        {pitchInTune ? '✓ 음정 정확!' : pitchDiff > 0 ? '▲ 조금 높음' : '▼ 조금 낮음'}
                      </span>
                    )}
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* Stage Clear Celebration */}
        {stageCleared && (
          <div
            className="panel"
            style={{
              textAlign: 'center',
              background: 'linear-gradient(135deg, rgba(230,179,90,0.22), rgba(82,201,151,0.16))',
              borderColor: 'var(--gold-bright)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'center', gap: 6, marginBottom: 8 }}>
              {[1, 2, 3].map((n) => (
                <Star
                  key={n}
                  size={28}
                  fill={n <= stageCleared.stars ? '#f7ce7e' : 'none'}
                  color={n <= stageCleared.stars ? '#f7ce7e' : '#6e6c67'}
                />
              ))}
            </div>
            <div style={{ fontFamily: 'var(--font-serif)', fontSize: 30, fontWeight: 700, color: 'var(--gold-bright)' }}>
              스테이지 클리어! (정확도 {stageCleared.accuracy}%)
            </div>
            <div style={{ display: 'flex', justifyContent: 'center', gap: 8, marginTop: 12 }}>
              <button className="btn" onClick={() => openStage(activeStage)}>
                <RotateCcw size={14} /> 다시 연습
              </button>
              <button
                className="btn primary"
                onClick={() => {
                  const idx = allBuiltInStages.findIndex((s) => s.id === activeStage.id);
                  if (idx >= 0 && idx + 1 < allBuiltInStages.length) {
                    openStage(allBuiltInStages[idx + 1]);
                  } else {
                    setScreen('map');
                  }
                }}
              >
                다음 스테이지 →
              </button>
            </div>
          </div>
        )}

        {/* Main Karaoke + Chord Step Display (+ optional YouTube MR panel) */}
        <div style={{ display: 'grid', gridTemplateColumns: ytId ? '1.35fr 1fr' : '1fr', gap: 14 }}>
          <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {/* Current Active Step Hero */}
            <div
              style={{
                padding: '22px 18px',
                borderRadius: 12,
                textAlign: 'center',
                border: `1px solid ${stepMatched ? 'var(--emerald)' : 'var(--gold)'}`,
                background: stepMatched ? 'var(--emerald-soft)' : 'var(--bg-surface)',
              }}
            >
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                단계 {stepIdx + 1} / {activeStage.steps.length}
              </div>
              <div style={{ fontFamily: 'var(--font-serif)', fontSize: 40, fontWeight: 700, color: 'var(--gold-bright)', marginTop: 4 }}>
                {currentStep.chordSymbol
                  ? transposeChordSymbol(currentStep.chordSymbol, transpose)
                  : currentStep.label}
              </div>
              {currentStep.lyric && (
                <div style={{ fontSize: 22, fontWeight: 600, color: 'var(--text-primary)', marginTop: 8 }}>
                  “{currentStep.lyric}”
                </div>
              )}
              <div className="mono" style={{ fontSize: 13, color: 'var(--blue)', marginTop: 8 }}>
                건반 목표 음: {transposedTargets.map((m) => midiToName(m)).join(' · ')}
              </div>
              {currentStep.hint && (
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 6 }}>
                  {currentStep.hint}
                </div>
              )}
            </div>

            {/* All Steps Timeline Strip */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(125px, 1fr))', gap: 8 }}>
              {activeStage.steps.map((st, idx) => {
                const isCur = idx === stepIdx;
                const isDone = idx < stepIdx || !!stageCleared;
                return (
                  <div
                    key={st.id}
                    onClick={() => {
                      setStepIdx(idx);
                      setStageCleared(null);
                      const targets = st.targetMidis.map((m) => m + transpose);
                      onPlayNotes(targets, 'block');
                    }}
                    style={{
                      padding: '10px 8px',
                      borderRadius: 9,
                      border: `1px solid ${isCur ? 'var(--gold-bright)' : isDone ? 'rgba(82,201,151,0.4)' : 'var(--border-subtle)'}`,
                      background: isCur ? 'var(--gold-soft)' : 'var(--bg-surface)',
                      cursor: 'pointer',
                    }}
                  >
                    <div className="mono" style={{ fontWeight: 700, fontSize: 14, color: isCur ? 'var(--gold-bright)' : 'var(--text-primary)' }}>
                      {st.chordSymbol ? transposeChordSymbol(st.chordSymbol, transpose) : st.label}
                    </div>
                    {st.lyric && (
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 3, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {st.lyric}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {ytId && (
            <div className="panel" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div className="panel-title">
                <Youtube size={15} color="var(--coral)" /> YouTube 원곡 / MR 싱크
              </div>
              <div style={{ position: 'relative', width: '100%', paddingBottom: '56.25%', borderRadius: 10, overflow: 'hidden', background: '#000' }}>
                <iframe
                  title="YouTube Ballad MR"
                  src={`https://www.youtube.com/embed/${ytId}`}
                  style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }}
                  allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                  allowFullScreen
                />
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                YouTube 플레이어 톱니바퀴에서 재생 속도를 <strong>0.75x</strong>로 낮추면 발라드 반주와 노래를 훨씬 쉽게 맞출 수 있습니다.
              </div>
            </div>
          )}
        </div>
      </div>
    );
  }

  // ==================== STORY CHAPTER MAP (DEFAULT) ====================
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Dashboard Banner */}
      <div className="panel" style={{ background: 'linear-gradient(135deg, rgba(230,179,90,0.12), rgba(24,27,38,0.96))' }}>
        <div className="panel-header" style={{ marginBottom: 8 }}>
          <div>
            <div style={{ fontFamily: 'var(--font-serif)', fontSize: 28, fontWeight: 700, color: 'var(--gold-bright)' }}>
              스토리 모드 · 피아노 기초부터 발라드 보컬까지
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>
              블루투스 피아노 또는 건반으로 챕터를 하나씩 클리어하며 코드 반주와 인기 발라드 노래를 완성해 보세요.
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <div className="chip root">
              <Star size={13} fill="#f7ce7e" /> <strong>{totalStars}</strong> 별
            </div>
            <div className="chip chord">
              <Flame size={13} /> <strong>{progress.streakDays}일</strong> 연속
            </div>
            <button
              className={`btn sm ${midiConnected ? 'active' : ''}`}
              onClick={onOpenMidiModal}
            >
              <Bluetooth size={13} /> {midiConnected ? 'MIDI 건반 연결됨' : '블루투스 피아노 연결'}
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center', paddingTop: 10, borderTop: '1px solid var(--border-subtle)' }}>
          <button
            className="btn sm primary"
            onClick={() => {
              setLtIdx(0);
              setLtScore(0);
              setLtMatched(false);
              setScreen('level_test');
            }}
          >
            <Sparkles size={13} /> {progress.placementDone ? '레벨 테스트 다시 하기' : '입문 레벨 테스트 시작'}
          </button>
          <button
            className={`btn sm ${progress.unlockAll ? 'active' : ''}`}
            onClick={() => saveProgress({ ...progress, unlockAll: !progress.unlockAll })}
          >
            {progress.unlockAll ? <Unlock size={13} /> : <Lock size={13} />}
            <span>전체 스테이지 해금 {progress.unlockAll ? 'ON' : 'OFF'}</span>
          </button>
          <button className="btn sm" onClick={() => setScreen('builder')}>
            <Plus size={13} /> 나만의 인기 발라드 만들기
          </button>
          <button className="btn sm" onClick={handleExportProgress}>
            <Download size={13} /> 진도 백업
          </button>
          <label className="btn sm" style={{ cursor: 'pointer' }}>
            <Upload size={13} /> 진도 불러오기
            <input type="file" accept=".json" style={{ display: 'none' }} onChange={handleImportProgress} />
          </label>
        </div>
      </div>

      {/* Chapters 1..5 */}
      {STORY_CHAPTERS.map((ch) => (
        <div key={ch.id} className="panel">
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
            <span className="chip root mono" style={{ padding: '2px 8px' }}>{ch.badge}</span>
            <strong style={{ fontSize: 16, color: 'var(--text-primary)' }}>{ch.title}</strong>
            {progress.placementDone && progress.recommendedChapter === ch.id && (
              <span className="chip chord" style={{ padding: '2px 8px', fontSize: 11 }}>★ 추천 시작 챕터</span>
            )}
            <span style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>{ch.description}</span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 10 }}>
            {ch.stages.map((st) => {
              const unlocked = isStageUnlocked(st);
              const earned = progress.stars[st.id] ?? 0;
              return (
                <div
                  key={st.id}
                  onClick={() => {
                    if (unlocked) openStage(st);
                  }}
                  style={{
                    padding: '14px 16px',
                    borderRadius: 11,
                    border: `1px solid ${earned > 0 ? 'rgba(82,201,151,0.45)' : unlocked ? 'var(--border-strong)' : 'var(--border-subtle)'}`,
                    background: unlocked ? 'var(--bg-surface)' : 'rgba(18,20,28,0.45)',
                    opacity: unlocked ? 1 : 0.55,
                    cursor: unlocked ? 'pointer' : 'not-allowed',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: 14, color: unlocked ? 'var(--gold-bright)' : 'var(--text-muted)' }}>
                      {st.title}
                    </strong>
                    {!unlocked ? (
                      <Lock size={14} color="var(--text-muted)" />
                    ) : (
                      <div style={{ display: 'flex', gap: 2 }}>
                        {[1, 2, 3].map((n) => (
                          <Star key={n} size={13} fill={n <= earned ? '#f7ce7e' : 'none'} color={n <= earned ? '#f7ce7e' : '#555'} />
                        ))}
                      </div>
                    )}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>{st.subtitle}</div>
                  <div style={{ display: 'flex', gap: 6, marginTop: 2 }}>
                    <span className="mono" style={{ fontSize: 11, color: 'var(--text-muted)' }}>{st.steps.length}마디 · {st.tempo} BPM</span>
                    {st.hasVocals && <span style={{ fontSize: 11, color: 'var(--blue)' }}>🎤 보컬 가사 싱크</span>}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ))}

      {/* Chapter 6: Custom Popular Ballads + YouTube MR */}
      <div className="panel">
        <div className="panel-header">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
            <span className="chip root mono" style={{ padding: '2px 8px' }}>CH. 6</span>
            <strong style={{ fontSize: 16 }}>나만의 인기 발라드 & YouTube MR 스테이지</strong>
          </div>
          <button className="btn sm primary" onClick={() => setScreen('builder')}>
            <Plus size={13} /> 새 발라드 스테이지 만들기
          </button>
        </div>

        {customStages.length === 0 ? (
          <div style={{ fontSize: 13, color: 'var(--text-muted)', padding: '12px 4px' }}>
            좋아하는 최신 발라드의 코드와 가사를 붙여넣고 YouTube 원곡/MR 링크를 연결해 나만의 연습 스테이지를 만들어 보세요.
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 10 }}>
            {customStages.map((st) => (
              <div
                key={st.id}
                onClick={() => openStage(st)}
                style={{
                  padding: '14px 16px',
                  borderRadius: 11,
                  border: '1px solid var(--border-strong)',
                  background: 'var(--bg-surface)',
                  cursor: 'pointer',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: 10,
                }}
              >
                <div>
                  <strong style={{ color: 'var(--gold-bright)' }}>{st.title}</strong>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2 }}>
                    {st.steps.length}마디 · {st.tempo} BPM {st.youtubeUrl ? '· 🎬 YouTube 연동' : ''}
                  </div>
                </div>
                <button
                  className="btn sm"
                  aria-label="커스텀 발라드 삭제"
                  onClick={(e) => {
                    e.stopPropagation();
                    saveCustomStages(customStages.filter((c) => c.id !== st.id));
                  }}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
