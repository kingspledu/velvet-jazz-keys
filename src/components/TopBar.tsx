import React from 'react';
import { Volume2, VolumeX, Cable, Radio, Gauge } from 'lucide-react';
import { AppMode } from '../types';

interface TopBarProps {
  mode: AppMode;
  onModeChange: (m: AppMode) => void;
  muted: boolean;
  audioReady: boolean;
  latencyMs: number;
  midiConnectedCount: number;
  bluetoothName: string | null;
  dawActive: boolean;
  onToggleMute: () => void;
  onOpenLatency: () => void;
  onOpenMidi: () => void;
  onOpenDaw: () => void;
}

const TABS: { id: AppMode; ko: string; en: string }[] = [
  { id: 'story', ko: '스토리', en: 'Story' },
  { id: 'play', ko: '연주', en: 'Play' },
  { id: 'harmony', ko: '화성', en: 'Harmony' },
  { id: 'voicings', ko: '보이싱', en: 'Voicings' },
  { id: '251', ko: '2-5-1', en: 'ii–V–I' },
  { id: 'training', ko: '훈련', en: 'Training' },
  { id: 'gig', ko: '긱', en: 'Gig' },
];

export const TopBar: React.FC<TopBarProps> = ({
  mode,
  onModeChange,
  muted,
  audioReady,
  latencyMs,
  midiConnectedCount,
  bluetoothName,
  dawActive,
  onToggleMute,
  onOpenLatency,
  onOpenMidi,
  onOpenDaw,
}) => {
  const midiConnected = midiConnectedCount > 0 || !!bluetoothName;

  return (
    <header className="topbar" role="banner">
      <div className="brand-group">
        <h1 className="brand-title">Velvet Jazz Keys</h1>
        <span className="brand-sub">Midnight Harmony Lab</span>
      </div>

      <nav className="mode-nav" aria-label="연습 방식">
        {TABS.map((t) => (
          <button
            key={t.id}
            className={`mode-tab ${mode === t.id ? 'active' : ''}`}
            onClick={() => onModeChange(t.id)}
          >
            <span>{t.ko}</span>
            <span className="en">{t.en}</span>
          </button>
        ))}
      </nav>

      <div className="utility-group">
        {audioReady && (
          <button className="util-btn mono" onClick={onOpenLatency} title="출력 지연 및 버퍼 설정">
            <Gauge size={14} />
            <span>{latencyMs}ms</span>
          </button>
        )}

        <button
          className={`util-btn ${midiConnected ? 'connected' : ''}`}
          onClick={onOpenMidi}
          title="USB / 블루투스 MIDI 건반 및 컨트롤러 매핑"
        >
          <Radio size={14} />
          <span>
            {bluetoothName
              ? bluetoothName
              : midiConnectedCount > 0
              ? `MIDI 건반 (${midiConnectedCount})`
              : '건반 기다리는 중'}
          </span>
        </button>

        <button
          className={`util-btn ${dawActive ? 'accent' : ''}`}
          onClick={onOpenDaw}
          title="DAW MIDI 입출력 및 파일 저장"
        >
          <Cable size={14} />
          <span>DAW</span>
        </button>

        <button
          className={`util-btn ${muted ? 'danger' : 'accent'}`}
          onClick={onToggleMute}
          title="마스터 소리 켜기/끄기"
        >
          {muted ? <VolumeX size={14} /> : <Volume2 size={14} />}
          <span>{muted ? '소리 켜기' : '소리 끄기'}</span>
        </button>
      </div>
    </header>
  );
};
