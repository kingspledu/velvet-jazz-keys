import React, { useState } from 'react';
import { X, Bluetooth, Download, Volume2, Trash2 } from 'lucide-react';
import { BufferProfile, MidiActionId } from '../types';
import { audioEngine, INSTRUMENTS } from '../engine/audioEngine';
import { MIDI_ACTIONS, midiEngine } from '../engine/midiEngine';
import { exportLastTakeToMidi } from '../engine/midiExport';

export type ActiveModal = 'none' | 'midi' | 'daw' | 'info';

interface ModalsProps {
  activeModal: ActiveModal;
  onClose: () => void;
  muted: boolean;
  onToggleMute: () => void;
  bufferProfile: BufferProfile;
  onBufferProfileChange: (p: BufferProfile) => void;
  midiVersion: number;
  onMidiStateRefresh: () => void;
}

export const Modals: React.FC<ModalsProps> = ({
  activeModal,
  onClose,
  muted,
  onToggleMute,
  bufferProfile,
  onBufferProfileChange,
  onMidiStateRefresh,
}) => {
  const [btStatus, setBtStatus] = useState<string>('');
  const [showLoopMidiGuide, setShowLoopMidiGuide] = useState(false);

  if (activeModal === 'none') return null;

  const lat = audioEngine.getLatencyInfo();

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3>
            {activeModal === 'midi'
              ? 'MIDI 건반 & 컨트롤러 설정'
              : activeModal === 'daw'
              ? 'DAW 연결 & MIDI 파일 저장'
              : '소리와 지연 정보 · Audio & Latency'}
          </h3>
          <button className="btn sm" onClick={onClose} aria-label="모달 닫기">
            <X size={15} />
          </button>
        </div>

        <div className="modal-body">
          {/* MIDI MODAL */}
          {activeModal === 'midi' && (
            <>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <div style={{ fontSize: 13, color: 'var(--text-secondary)' }}>
                  USB MIDI 건반은 꽂으면 자동 인식됩니다. (현재 입력: <strong>{midiEngine.inputs.length}개</strong>)
                </div>
                <button
                  className="btn sm active"
                  onClick={async () => {
                    try {
                      setBtStatus('연결 중...');
                      const name = await midiEngine.connectBluetoothMidi();
                      setBtStatus(`연결됨: ${name}`);
                      onMidiStateRefresh();
                    } catch (err) {
                      setBtStatus(err instanceof Error ? err.message : '블루투스 연결 실패');
                    }
                  }}
                >
                  <Bluetooth size={14} /> 블루투스 건반 연결
                </button>
              </div>
              {btStatus && <div style={{ fontSize: 12, color: 'var(--gold-bright)' }}>{btStatus}</div>}

              <div style={{ padding: '10px 12px', borderRadius: 8, background: 'var(--bg-surface)', fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                <strong style={{ color: 'var(--text-primary)' }}>기기별 블루투스 피아노(BLE-MIDI) 연결 안내</strong><br />
                • <strong>Windows / Mac / Android</strong>: Chrome 또는 Edge에서 위 <code>블루투스 건반 연결</code> 버튼을 누르면 실시간 건반·페달 신호가 바로 연결됩니다.<br />
                • <strong>iPad / iPhone</strong>: Safari는 Web Bluetooth를 지원하지 않으므로, <strong>USB-C 케이블 직결</strong> 또는 <strong>WebBLE 앱</strong> 사용을 권장합니다.
              </div>

              {midiEngine.inputs.length > 0 && (
                <div className="chip-row">
                  {midiEngine.inputs.map((inp) => (
                    <span key={inp.id} className="chip root">{inp.name || 'USB MIDI Input'}</span>
                  ))}
                </div>
              )}

              <div style={{ paddingTop: 10, borderTop: '1px solid var(--border-subtle)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                  <div>
                    <strong>건반 컨트롤 · 고급 모드 Advanced mode</strong>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      끄면 건반과 서스테인 페달(CC 64)만 읽습니다. 켜면 모듈레이션(CC 1), 볼륨(CC 7), Start/Stop 및 21개 MIDI Learn 매핑이 활성화됩니다.
                    </div>
                  </div>
                  <button
                    className={`btn sm ${midiEngine.advancedMode ? 'active' : ''}`}
                    onClick={() => {
                      midiEngine.advancedMode = !midiEngine.advancedMode;
                      onMidiStateRefresh();
                    }}
                  >
                    {midiEngine.advancedMode ? '고급 모드 ON' : '고급 모드 OFF'}
                  </button>
                </div>

                {midiEngine.advancedMode && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 280, overflowY: 'auto', paddingRight: 4 }}>
                    {MIDI_ACTIONS.map((act) => {
                      const mapped = midiEngine.mappings[act.id as MidiActionId];
                      const isLearning = midiEngine.learningAction === act.id;
                      return (
                        <div
                          key={act.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            padding: '6px 10px',
                            borderRadius: 7,
                            background: 'var(--bg-surface)',
                            border: '1px solid var(--border-subtle)',
                            fontSize: 12.5,
                          }}
                        >
                          <div>
                            <strong>{act.ko}</strong> <span style={{ color: 'var(--text-muted)' }}>{act.en}</span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            {mapped && (
                              <span className="mono" style={{ fontSize: 11, color: 'var(--gold-bright)' }}>
                                {mapped.type.toUpperCase()} #{mapped.number}
                              </span>
                            )}
                            <button
                              className={`btn sm ${isLearning ? 'primary' : ''}`}
                              onClick={() => {
                                midiEngine.learningAction = isLearning ? null : act.id;
                                onMidiStateRefresh();
                              }}
                            >
                              {isLearning ? '신호 대기 중...' : '배우기'}
                            </button>
                            {mapped && (
                              <button className="btn sm" onClick={() => midiEngine.clearMapping(act.id)}>
                                <Trash2 size={12} />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </>
          )}

          {/* DAW MODAL */}
          {activeModal === 'daw' && (
            <>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <strong>1. 음 보내기 Send notes</strong>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
                  <select
                    className="select"
                    style={{ flex: 1 }}
                    value={midiEngine.selectedOutputId}
                    onChange={(e) => {
                      midiEngine.selectedOutputId = e.target.value;
                      onMidiStateRefresh();
                    }}
                  >
                    <option value="">보내지 않음 Off</option>
                    {midiEngine.outputs.map((out) => (
                      <option key={out.id} value={out.id}>{out.name || out.id}</option>
                    ))}
                  </select>
                  <button className="btn sm" onClick={() => midiEngine.sendTestNote()} disabled={!midiEngine.selectedOutputId}>
                    <Volume2 size={13} /> 시험음 Test
                  </button>
                </div>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button className={`btn sm ${muted ? 'active' : ''}`} onClick={onToggleMute}>
                    이 페이지 소리 끄기 {muted ? 'ON' : 'OFF'}
                  </button>
                  <button
                    className={`btn sm ${midiEngine.relayUsbKeys ? 'active' : ''}`}
                    onClick={() => {
                      midiEngine.relayUsbKeys = !midiEngine.relayUsbKeys;
                      onMidiStateRefresh();
                    }}
                  >
                    USB 건반 음도 보내기 {midiEngine.relayUsbKeys ? 'ON' : 'OFF'}
                  </button>
                </div>
              </div>

              <div style={{ paddingTop: 10, borderTop: '1px solid var(--border-subtle)', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <strong>2. DAW 재생 따라가기 Follow playback</strong>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    DAW의 MIDI Clock을 받아 트레이드, 곡으로 공부, 2-5-1 순환 루프의 템포를 동기화합니다.
                  </div>
                </div>
                <button
                  className={`btn sm ${midiEngine.followDawClock ? 'active' : ''}`}
                  onClick={() => {
                    midiEngine.followDawClock = !midiEngine.followDawClock;
                    onMidiStateRefresh();
                  }}
                >
                  따라가기 {midiEngine.followDawClock ? 'ON' : 'OFF'}
                </button>
              </div>

              <div style={{ paddingTop: 10, borderTop: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: 8 }}>
                <strong>3. MIDI 파일로 저장 MIDI files</strong>
                <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  녹음 버튼을 누르지 않아도 방금 건반으로 친 연주가 자동 버퍼링됩니다. (현재 기록된 이벤트: {midiEngine.lastTake.length}개)
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    className="btn sm primary"
                    disabled={midiEngine.lastTake.length === 0}
                    onClick={() => exportLastTakeToMidi(midiEngine.lastTake)}
                  >
                    <Download size={13} /> 방금 친 연주 저장 Save last take
                  </button>
                  <button className="btn sm" onClick={() => { midiEngine.clearLastTake(); onMidiStateRefresh(); }}>
                    버퍼 비우기
                  </button>
                </div>
              </div>

              <div style={{ paddingTop: 10, borderTop: '1px solid var(--border-subtle)' }}>
                <button className="btn sm" onClick={() => setShowLoopMidiGuide((s) => !s)}>
                  처음 연결하는 방법 Setup (Windows loopMIDI 안내) {showLoopMidiGuide ? '▲' : '▼'}
                </button>
                {showLoopMidiGuide && (
                  <div style={{ marginTop: 8, padding: 12, borderRadius: 8, background: 'var(--bg-surface)', fontSize: 12.5, lineHeight: 1.6, color: 'var(--text-secondary)' }}>
                    1. Windows에서는 무료 가상 MIDI 드라이버 <strong>loopMIDI</strong>를 설치하고 포트(예: <code>VelvetJazz</code>)를 생성합니다.<br />
                    2. 브라우저를 새로고침하면 위 <strong>음 보내기</strong> 목록에 해당 포트가 나타납니다.<br />
                    3. Ableton Live / Cubase / FL Studio / Studio One에서 해당 포트를 MIDI Input으로 활성화하면 실시간으로 악기를 연주할 수 있습니다.
                  </div>
                )}
              </div>
            </>
          )}

          {/* INFO & LATENCY MODAL */}
          {activeModal === 'info' && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 8 }}>
                <div style={{ padding: 10, borderRadius: 8, background: 'var(--bg-surface)' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>샘플레이트</div>
                  <div className="mono" style={{ fontWeight: 700 }}>{lat.sampleRate} Hz</div>
                </div>
                <div style={{ padding: 10, borderRadius: 8, background: 'var(--bg-surface)' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>출력 지연</div>
                  <div className="mono" style={{ fontWeight: 700, color: 'var(--gold-bright)' }}>{lat.outputMs} ms</div>
                </div>
                <div style={{ padding: 10, borderRadius: 8, background: 'var(--bg-surface)' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>스케줄 지연</div>
                  <div className="mono" style={{ fontWeight: 700 }}>{lat.scheduleMs} ms</div>
                </div>
                <div style={{ padding: 10, borderRadius: 8, background: 'var(--bg-surface)' }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>오디오 끊김</div>
                  <div className="mono" style={{ fontWeight: 700 }}>{lat.underruns}</div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <strong>출력 버퍼 Output buffer</strong>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    블루투스 이어폰은 100ms 이상 지연될 수 있습니다. 유선 연결을 권장합니다.
                  </div>
                </div>
                <div className="segmented">
                  <button className={`seg-btn ${bufferProfile === 'quickest' ? 'active' : ''}`} onClick={() => onBufferProfileChange('quickest')}>
                    빠르게 Quickest
                  </button>
                  <button className={`seg-btn ${bufferProfile === 'safer' ? 'active' : ''}`} onClick={() => onBufferProfileChange('safer')}>
                    안정 Safer
                  </button>
                </div>
              </div>

              <div style={{ paddingTop: 10, borderTop: '1px solid var(--border-subtle)' }}>
                <strong style={{ display: 'block', marginBottom: 8 }}>내장 악기 8종 (100% Web Audio 합성 · 무설치 즉시 재생)</strong>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {INSTRUMENTS.map((inst) => (
                    <div key={inst.id} style={{ fontSize: 12.5, display: 'flex', justifyContent: 'space-between', gap: 10 }}>
                      <span><strong>{inst.ko}</strong> <span style={{ color: 'var(--text-muted)' }}>({inst.en})</span></span>
                      <span style={{ color: 'var(--text-secondary)', textAlign: 'right' }}>{inst.desc}</span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
