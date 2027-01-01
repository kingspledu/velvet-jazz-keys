import { RecordedMidiEvent } from '../types';

function writeVarLen(val: number): number[] {
  let buffer = val & 0x7f;
  const out: number[] = [];
  let v = val >> 7;
  while (v > 0) {
    buffer <<= 8;
    buffer |= (v & 0x7f) | 0x80;
    v >>= 7;
  }
  while (true) {
    out.push(buffer & 0xff);
    if (buffer & 0x80) buffer >>= 8;
    else break;
  }
  return out;
}

function strBytes(s: string): number[] {
  return Array.from(new TextEncoder().encode(s));
}

function uint32BE(n: number): number[] {
  return [(n >> 24) & 0xff, (n >> 16) & 0xff, (n >> 8) & 0xff, n & 0xff];
}

function uint16BE(n: number): number[] {
  return [(n >> 8) & 0xff, n & 0xff];
}

function makeTrack(events: { tick: number; bytes: number[] }[], name?: string): number[] {
  const sorted = [...events].sort((a, b) => a.tick - b.tick);
  const body: number[] = [];

  if (name) {
    const nb = strBytes(name);
    body.push(0x00, 0xff, 0x03, ...writeVarLen(nb.length), ...nb);
  }

  let lastTick = 0;
  for (const ev of sorted) {
    const delta = Math.max(0, Math.round(ev.tick - lastTick));
    lastTick = ev.tick;
    body.push(...writeVarLen(delta), ...ev.bytes);
  }
  // End of track
  body.push(0x00, 0xff, 0x2f, 0x00);
  return [...strBytes('MTrk'), ...uint32BE(body.length), ...body];
}

export interface ProgressionExportBar {
  symbol: string;
  chordMidis: number[];
  bassMidi: number;
  melodyMidi?: number;
  beats?: number;
}

/** Export multi-track MIDI: Track 0 tempo/markers, Track 1 Chords, Track 2 Bass, Track 3 Melody Path */
export function exportProgressionToMidi(
  bars: ProgressionExportBar[],
  tempoBpm = 120,
  filename = 'velvet-jazz-progression.mid'
) {
  const ppq = 480;
  const usPerBeat = Math.round(60000000 / Math.max(30, tempoBpm));

  const metaEvents: { tick: number; bytes: number[] }[] = [
    { tick: 0, bytes: [0xff, 0x51, 0x03, (usPerBeat >> 16) & 0xff, (usPerBeat >> 8) & 0xff, usPerBeat & 0xff] },
  ];
  const chordEvents: { tick: number; bytes: number[] }[] = [];
  const bassEvents: { tick: number; bytes: number[] }[] = [];
  const melodyEvents: { tick: number; bytes: number[] }[] = [];

  let cursor = 0;
  for (const bar of bars) {
    const dur = Math.round((bar.beats ?? 4) * ppq);
    const mb = strBytes(bar.symbol);
    metaEvents.push({ tick: cursor, bytes: [0xff, 0x06, ...writeVarLen(mb.length), ...mb] });

    for (const m of bar.chordMidis) {
      chordEvents.push({ tick: cursor, bytes: [0x90, m & 0x7f, 78] });
      chordEvents.push({ tick: cursor + dur - 20, bytes: [0x80, m & 0x7f, 0] });
    }

    bassEvents.push({ tick: cursor, bytes: [0x91, bar.bassMidi & 0x7f, 88] });
    bassEvents.push({ tick: cursor + dur - 20, bytes: [0x81, bar.bassMidi & 0x7f, 0] });

    if (bar.melodyMidi !== undefined) {
      melodyEvents.push({ tick: cursor, bytes: [0x92, bar.melodyMidi & 0x7f, 84] });
      melodyEvents.push({ tick: cursor + dur - 20, bytes: [0x82, bar.melodyMidi & 0x7f, 0] });
    }
    cursor += dur;
  }

  const tracks = [
    makeTrack(metaEvents, 'Markers & Tempo'),
    makeTrack(chordEvents, 'Jazz Chords'),
    makeTrack(bassEvents, 'Bass Roots'),
  ];
  if (melodyEvents.length > 0) {
    tracks.push(makeTrack(melodyEvents, 'Voice-Leading Path'));
  }

  const header = [
    ...strBytes('MThd'),
    ...uint32BE(6),
    ...uint16BE(1),
    ...uint16BE(tracks.length),
    ...uint16BE(ppq),
  ];

  const all = new Uint8Array([...header, ...tracks.flat()]);
  triggerDownload(all, filename);
}

/** Export last played take buffer to .mid */
export function exportLastTakeToMidi(events: RecordedMidiEvent[], filename = 'velvet-jazz-last-take.mid') {
  if (events.length === 0) return;
  const ppq = 480;
  const bpm = 120;
  const msPerTick = 60000 / (bpm * ppq);
  const startOffset = events[0].timeMs;

  const trackEvents = events.map((ev) => ({
    tick: Math.round((ev.timeMs - startOffset) / msPerTick),
    bytes: [ev.on ? 0x90 : 0x80, ev.midi & 0x7f, ev.on ? Math.max(1, ev.velocity) : 0],
  }));

  const t0 = makeTrack(
    [{ tick: 0, bytes: [0xff, 0x51, 0x03, 0x07, 0xa1, 0x20] }],
    'Tempo'
  );
  const t1 = makeTrack(trackEvents, 'Last Take');
  const header = [...strBytes('MThd'), ...uint32BE(6), ...uint16BE(1), ...uint16BE(2), ...uint16BE(ppq)];
  triggerDownload(new Uint8Array([...header, ...t0, ...t1]), filename);
}

function triggerDownload(bytes: Uint8Array, filename: string) {
  const blob = new Blob([bytes.buffer as ArrayBuffer], { type: 'audio/midi' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
