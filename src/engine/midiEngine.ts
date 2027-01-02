import { MidiActionId, MidiMapping, RecordedMidiEvent } from '../types';

export interface MidiActionMeta {
  id: MidiActionId;
  ko: string;
  en: string;
}

export const MIDI_ACTIONS: MidiActionMeta[] = [
  { id: 'replay', ko: '다시 듣기', en: 'Play again' },
  { id: 'releaseAll', ko: '모두 놓기', en: 'Release all' },
  { id: 'toggleHold', ko: '잡아두기 전환', en: 'Hold toggle' },
  { id: 'octaveDown', ko: '옥타브 내리기', en: 'Octave down' },
  { id: 'octaveUp', ko: '옥타브 올리기', en: 'Octave up' },
  { id: 'nextView', ko: '다음 연습 탭', en: 'Next view' },
  { id: 'nextItem', ko: '다음 코드 / 문제 / 무대 구간', en: 'Next chord / question / stage part' },
  { id: 'prevItem', ko: '이전 코드 / 문제 / 무대 구간', en: 'Prev chord / question / stage part' },
  { id: 'startStop', ko: '카운트오프 / 시작·정지', en: 'Count-off / Start–Stop' },
  { id: 'keyChord1', ko: '키 코드 I', en: 'Key chord I' },
  { id: 'keyChord2', ko: '키 코드 ii', en: 'Key chord ii' },
  { id: 'keyChord3', ko: '키 코드 iii', en: 'Key chord iii' },
  { id: 'keyChord4', ko: '키 코드 IV', en: 'Key chord IV' },
  { id: 'keyChord5', ko: '키 코드 V', en: 'Key chord V' },
  { id: 'keyChord6', ko: '키 코드 vi', en: 'Key chord vi' },
  { id: 'keyChord7', ko: '키 코드 viiø', en: 'Key chord viiø' },
  { id: 'nextInstrument', ko: '다음 악기 소리', en: 'Next instrument' },
  { id: 'toggleMotorLeslie', ko: '레슬리 / 비브라폰 모터', en: 'Leslie / Vibraphone motor' },
  { id: 'volumeCC', ko: '볼륨 (CC)', en: 'Volume (CC)' },
  { id: 'harmonyKeyCC', ko: '화성 키 선택 (CC)', en: 'Harmony key (CC)' },
  { id: 'scrollKeysCC', ko: '건반 스크롤 위치 (CC)', en: 'Keyboard scroll position (CC)' },
];

export const BLE_MIDI_SERVICE_UUID = '03b80e5a-ede8-4b33-a751-6ce34ec4c700';
export const BLE_MIDI_CHAR_UUID = '7772e5db-3868-4112-a1a9-f2669d106bf3';

/**
 * Parse a standard BLE-MIDI GATT notification packet into raw MIDI messages.
 * BLE-MIDI format: [Header(bit7=1)] [Timestamp(bit7=1)] [Status(bit7=1)] [Data1] [Data2?] ...
 * Supports running status and multiple messages per packet.
 */
export function parseBleMidiPacket(bytes: Uint8Array): number[][] {
  const messages: number[][] = [];
  if (!bytes || bytes.length < 3) return messages;
  // Byte 0 is BLE header (must have bit 7 set)
  if ((bytes[0] & 0x80) === 0) return messages;

  let i = 1;
  let runningStatus = 0;

  while (i < bytes.length) {
    // Skip timestamp byte if high bit is set and followed by status or data
    if ((bytes[i] & 0x80) !== 0) {
      i++;
      if (i >= bytes.length) break;
    }

    let status = runningStatus;
    if ((bytes[i] & 0x80) !== 0) {
      status = bytes[i];
      // System realtime (0xF8..0xFF) are 1-byte messages and don't affect running status
      if (status >= 0xf8) {
        messages.push([status]);
        i++;
        continue;
      }
      runningStatus = status;
      i++;
    }

    if (status === 0) {
      i++;
      continue;
    }

    const cmd = status & 0xf0;
    // Program change (0xC0) & Channel pressure (0xD0) take 1 data byte; Note/CC/Pitch take 2
    const dataLen = cmd === 0xc0 || cmd === 0xd0 ? 1 : 2;
    if (i + dataLen <= bytes.length) {
      const msg = [status];
      for (let d = 0; d < dataLen; d++) {
        if ((bytes[i] & 0x80) !== 0) break;
        msg.push(bytes[i]);
        i++;
      }
      if (msg.length === dataLen + 1) {
        messages.push(msg);
      }
    } else {
      break;
    }
  }

  return messages;
}

export interface MidiCallbacks {
  onNoteOn: (midi: number, velocity: number, fromExternal?: boolean) => void;
  onNoteOff: (midi: number, fromExternal?: boolean) => void;
  onSustain: (down: boolean) => void;
  onVolumeCC: (val01: number) => void;
  onModWheelCC: (val01: number) => void;
  onAction: (action: MidiActionId, ccVal01?: number) => void;
  onClockPulse: (bpm: number | null) => void;
  onTransport: (state: 'start' | 'stop') => void;
  onStatusChange: () => void;
}

class MidiEngine {
  private access: MIDIAccess | null = null;
  private callbacks: MidiCallbacks | null = null;
  public inputs: MIDIInput[] = [];
  public outputs: MIDIOutput[] = [];
  public selectedOutputId = '';
  public relayUsbKeys = false;
  public followDawClock = false;
  public advancedMode = false;
  public learningAction: MidiActionId | null = null;
  public mappings: Partial<Record<MidiActionId, MidiMapping>> = {};
  public bluetoothDeviceName: string | null = null;
  public lastTake: RecordedMidiEvent[] = [];
  private lastTakeStartMs = 0;
  private lastClockTime = 0;
  private clockIntervals: number[] = [];

  constructor() {
    try {
      const saved = localStorage.getItem('velvet_jazz_midi_mappings');
      if (saved) this.mappings = JSON.parse(saved);
    } catch {
      // ignore
    }
  }

  public async init(callbacks: MidiCallbacks) {
    this.callbacks = callbacks;
    if (!('requestMIDIAccess' in navigator)) return;
    try {
      this.access = await navigator.requestMIDIAccess({ sysex: false });
      this.refreshPorts();
      this.access.onstatechange = () => {
        this.refreshPorts();
      };
    } catch {
      // MIDI permission denied or unavailable
    }
  }

  private refreshPorts() {
    if (!this.access) return;
    this.inputs = Array.from(this.access.inputs.values());
    this.outputs = Array.from(this.access.outputs.values());
    for (const input of this.inputs) {
      input.onmidimessage = (e) => this.handleMidiMessage(e);
    }
    this.callbacks?.onStatusChange();
  }

  public recordNoteEvent(midi: number, velocity: number, on: boolean) {
    const now = performance.now();
    if (this.lastTake.length === 0 || now - this.lastTakeStartMs > 60000) {
      this.lastTake = [];
      this.lastTakeStartMs = now;
    }
    this.lastTake.push({
      timeMs: now - this.lastTakeStartMs,
      midi,
      velocity: Math.round(velocity * 127),
      on,
    });
    if (this.lastTake.length > 500) {
      this.lastTake.shift();
    }
  }

  public clearLastTake() {
    this.lastTake = [];
    this.lastTakeStartMs = 0;
  }

  public sendNoteOut(midi: number, on: boolean, velocity = 0.78) {
    if (!this.selectedOutputId) return;
    const out = this.outputs.find((o) => o.id === this.selectedOutputId);
    if (!out) return;
    try {
      const status = on ? 0x90 : 0x80;
      const vel = on ? Math.max(1, Math.min(127, Math.round(velocity * 127))) : 0;
      out.send([status, midi & 0x7f, vel]);
    } catch {
      // ignore
    }
  }

  public sendTestNote() {
    this.sendNoteOut(60, true, 0.75);
    window.setTimeout(() => this.sendNoteOut(60, false, 0), 350);
  }

  public saveMappings() {
    try {
      localStorage.setItem('velvet_jazz_midi_mappings', JSON.stringify(this.mappings));
    } catch {
      // ignore
    }
  }

  public clearMapping(action: MidiActionId) {
    delete this.mappings[action];
    this.saveMappings();
    this.callbacks?.onStatusChange();
  }

  public async connectBluetoothMidi(): Promise<string> {
    const nav = navigator as unknown as {
      bluetooth?: {
        requestDevice: (opts: unknown) => Promise<{
          name?: string;
          gatt?: {
            connect: () => Promise<{
              getPrimaryService: (uuid: string) => Promise<{
                getCharacteristic: (uuid: string) => Promise<{
                  startNotifications: () => Promise<void>;
                  addEventListener: (
                    ev: string,
                    cb: (e: { target: { value?: DataView } }) => void
                  ) => void;
                }>;
              }>;
            }>;
          };
        }>;
      };
    };
    if (!nav.bluetooth) {
      throw new Error(
        '이 브라우저는 Web Bluetooth MIDI를 지원하지 않습니다. Windows/Mac/Android에서는 Chrome 또는 Edge를 사용해 주세요. (iPad/iPhone은 WebBLE 앱 또는 USB-C 케이블 연결을 권장합니다.)'
      );
    }
    const device = await nav.bluetooth.requestDevice({
      filters: [{ services: [BLE_MIDI_SERVICE_UUID] }],
    });
    if (device.gatt) {
      const server = await device.gatt.connect();
      const service = await server.getPrimaryService(BLE_MIDI_SERVICE_UUID);
      const characteristic = await service.getCharacteristic(BLE_MIDI_CHAR_UUID);
      await characteristic.startNotifications();
      characteristic.addEventListener('characteristicvaluechanged', (ev) => {
        const dv = ev.target.value;
        if (!dv) return;
        const bytes = new Uint8Array(dv.buffer, dv.byteOffset, dv.byteLength);
        const msgs = parseBleMidiPacket(bytes);
        for (const msg of msgs) {
          this.processMidiBytes(msg);
        }
      });
    }
    this.bluetoothDeviceName = device.name || 'Bluetooth MIDI';
    this.callbacks?.onStatusChange();
    return this.bluetoothDeviceName;
  }

  private handleMidiMessage(event: MIDIMessageEvent) {
    const data = event.data;
    if (!data || data.length === 0) return;
    this.processMidiBytes(Array.from(data));
  }

  private processMidiBytes(data: number[]) {
    if (!data || data.length === 0) return;
    const status = data[0];

    // System realtime messages (MIDI Clock / Transport)
    if (status === 0xf8 && this.followDawClock) {
      const now = performance.now();
      if (this.lastClockTime > 0) {
        const dt = now - this.lastClockTime;
        this.clockIntervals.push(dt);
        if (this.clockIntervals.length > 24) this.clockIntervals.shift();
        const avg = this.clockIntervals.reduce((a, b) => a + b, 0) / this.clockIntervals.length;
        const bpm = Math.round(60000 / (avg * 24));
        this.callbacks?.onClockPulse(bpm >= 30 && bpm <= 300 ? bpm : null);
      }
      this.lastClockTime = now;
      return;
    }
    if (status === 0xfa && (this.followDawClock || this.advancedMode)) {
      this.callbacks?.onTransport('start');
      return;
    }
    if (status === 0xfc && (this.followDawClock || this.advancedMode)) {
      this.callbacks?.onTransport('stop');
      return;
    }

    const cmd = status & 0xf0;
    const d1 = data[1] ?? 0;
    const d2 = data[2] ?? 0;

    // MIDI Learn capture
    if (this.learningAction && (cmd === 0x90 || cmd === 0xb0)) {
      if (cmd === 0x90 && d2 === 0) return;
      this.mappings[this.learningAction] = {
        type: cmd === 0xb0 ? 'cc' : 'note',
        number: d1,
      };
      this.learningAction = null;
      this.saveMappings();
      this.callbacks?.onStatusChange();
      return;
    }

    // Check mapped actions when advanced mode is active
    if (this.advancedMode) {
      for (const [act, map] of Object.entries(this.mappings) as [MidiActionId, MidiMapping][]) {
        if (!map) continue;
        if (map.type === 'cc' && cmd === 0xb0 && map.number === d1) {
          this.callbacks?.onAction(act, d2 / 127);
          return;
        }
        if (map.type === 'note' && cmd === 0x90 && d2 > 0 && map.number === d1) {
          this.callbacks?.onAction(act);
          return;
        }
      }
    }

    if (cmd === 0x90 && d2 > 0) {
      const vel = d2 / 127;
      this.recordNoteEvent(d1, vel, true);
      if (this.relayUsbKeys) this.sendNoteOut(d1, true, vel);
      this.callbacks?.onNoteOn(d1, vel, true);
    } else if (cmd === 0x80 || (cmd === 0x90 && d2 === 0)) {
      this.recordNoteEvent(d1, 0, false);
      if (this.relayUsbKeys) this.sendNoteOut(d1, false, 0);
      this.callbacks?.onNoteOff(d1, true);
    } else if (cmd === 0xb0) {
      if (d1 === 64) {
        this.callbacks?.onSustain(d2 >= 64);
      } else if (this.advancedMode && d1 === 7) {
        this.callbacks?.onVolumeCC(d2 / 127);
      } else if (this.advancedMode && d1 === 1) {
        this.callbacks?.onModWheelCC(d2 / 127);
      }
    }
  }
}

export const midiEngine = new MidiEngine();
