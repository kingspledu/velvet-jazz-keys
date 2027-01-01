import React from 'react';
import { AnalyzedChord, ChordQuality } from '../types';
import { generateVoicing, midiToName } from '../engine/musicTheory';

interface PlayViewProps {
  activeNotes: number[];
  analysis: AnalyzedChord | null;
  onPlayNotes: (notes: number[], mode?: 'block' | 'arpeggio', highlightOnly?: boolean) => void;
  onPreviewChord: (root: number, quality: ChordQuality) => void;
}

export const PlayView: React.FC<PlayViewProps> = ({
  activeNotes,
  analysis,
  onPlayNotes,
  onPreviewChord,
}) => {
  const sortedNotes = [...activeNotes].sort((a, b) => a - b);

  if (!analysis) {
    return (
      <div className="panel" style={{ textAlign: 'center', padding: '42px 24px' }}>
        <div style={{ fontFamily: 'var(--font-serif)', fontSize: 32, color: 'var(--gold-bright)', marginBottom: 8 }}>
          건반을 눌러 코드를 연주해 보세요
        </div>
        <p style={{ color: 'var(--text-secondary)', maxWidth: 520, margin: '0 auto 18px', lineHeight: 1.6 }}>
          마우스, 컴퓨터 키보드(<span className="mono">A–' / W–P</span>, 옥타브 <span className="mono">Z / X</span>),
          또는 USB/블루투스 MIDI 건반으로 2~4음 이상을 누르면 코드명·보이싱·루트리스 해석·텐션·대리코드·스케일이 실시간으로 분석됩니다.
        </p>
        <div className="chip-row" style={{ justifyContent: 'center' }}>
          <button className="btn" onClick={() => onPreviewChord(0, 'maj7')}>
            Cmaj7 들어보기
          </button>
          <button className="btn" onClick={() => onPreviewChord(2, 'm7')}>
            Dm7 들어보기
          </button>
          <button className="btn" onClick={() => onPreviewChord(7, '7')}>
            G7 들어보기
          </button>
          <button className="btn" onClick={() => onPreviewChord(11, 'm7b5')}>
            Bm7♭5 들어보기
          </button>
        </div>
      </div>
    );
  }

  const { spec } = analysis;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div className="panel">
        <div className="chord-hero">
          <div>
            <div className="chord-symbol-xl">{spec.symbol}</div>
            <div style={{ color: 'var(--text-secondary)', marginTop: 6, fontSize: 14 }}>
              {spec.koreanName} <span style={{ color: 'var(--text-muted)' }}>· {spec.englishName}</span>
            </div>
            <div className="mono" style={{ color: 'var(--gold)', marginTop: 6, fontSize: 13 }}>
              {sortedNotes.map((m) => midiToName(m)).join('  ')}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8 }}>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>보이싱 Voicing</div>
              <div style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                {analysis.voicingLabelKo}{' '}
                <span style={{ color: 'var(--text-muted)', fontWeight: 400 }}>{analysis.voicingLabelEn}</span>
              </div>
              <div className="mono" style={{ fontSize: 12, color: 'var(--gold)', marginTop: 2 }}>
                {analysis.voicingDegrees}
              </div>
            </div>

            {analysis.rootlessAlt && (
              <button
                className="btn sm active"
                onClick={() => {
                  const r = analysis.rootlessAlt!.root;
                  const q = analysis.rootlessAlt!.quality;
                  const rootless9 = generateVoicing(r, q, 'rootless', 4);
                  onPlayNotes([48 + r, ...rootless9], 'block');
                }}
              >
                루트 없이 읽으면: <strong>{analysis.rootlessAlt.symbol}</strong> ({analysis.rootlessAlt.labelKo})
              </button>
            )}
          </div>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
        <div className="panel">
          <div className="panel-title" style={{ marginBottom: 10 }}>
            코드톤 <span className="en">Chord tones</span>
          </div>
          <div className="chip-row">
            {spec.chordTones.map((ct) => (
              <button
                key={ct.degree}
                className={`chip ${ct.degree === 'R' ? 'root' : 'chord'}`}
                onClick={() => onPlayNotes([60 + ct.pc], 'block')}
              >
                <strong>{ct.degree}</strong>
                <span className="mono">{ct.noteName}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="panel">
          <div className="panel-title" style={{ marginBottom: 10 }}>
            텐션 <span className="en">Tensions</span>
          </div>
          <div className="chip-row">
            {spec.tensions.map((t) => (
              <button
                key={t.degree}
                className="chip tension"
                onClick={() => onPlayNotes([...sortedNotes, 72 + t.pc], 'block')}
              >
                <strong>{t.degree}</strong>
                <span className="mono">{t.noteName}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="panel">
          <div className="panel-title" style={{ marginBottom: 10 }}>
            대리코드 <span className="en">Substitutes</span>
          </div>
          <div className="chip-row">
            {spec.substitutes.map((sub) => (
              <button
                key={sub.symbol}
                className="chip"
                onClick={() => onPlayNotes(generateVoicing(sub.root, sub.quality, 'close', 4), 'block')}
              >
                <strong className="mono">{sub.symbol}</strong>
                <span className="sub">{sub.reason}</span>
              </button>
            ))}
          </div>
        </div>

        <div className="panel">
          <div className="panel-title" style={{ marginBottom: 10 }}>
            어울리는 스케일 <span className="en">Scales</span>
          </div>
          <div className="chip-row">
            {spec.scales.map((sc) => (
              <button
                key={sc.name}
                className="chip"
                onClick={() => {
                  const base = 60 + spec.root;
                  let prev = base - 1;
                  const scaleMidis = sc.pcs.map((pc) => {
                    let m = 60 + pc;
                    while (m <= prev) m += 12;
                    prev = m;
                    return m;
                  });
                  onPlayNotes(scaleMidis, 'arpeggio');
                }}
              >
                <strong>{sc.koreanName}</strong>
                <span className="sub">{sc.name}</span>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
