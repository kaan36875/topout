/**
 * MediaRecorder streams WebM without a duration, so many players show no
 * length and cannot seek. This adds the Duration element to the file header.
 */
const EBML_HEADER = 0x1a45dfa3;
const SEGMENT = 0x18538067;
const INFO = 0x1549a966;
const CLUSTER = 0x1f43b675;
const DURATION = 0x4489;
const TIMECODE_SCALE = 0x2ad7b1;
const DEFAULT_SCALE_NS = 1_000_000;

interface Element {
  id: number;
  /** Null for the "unknown size" used by live streams. */
  size: number | null;
  sizeAt: number;
  dataAt: number;
}

function readElement(bytes: Uint8Array, at: number): Element | null {
  if (at >= bytes.length) return null;
  const idLength = Math.clz32(bytes[at]) - 23;
  const sizeAt = at + idLength;
  if (idLength > 4 || sizeAt >= bytes.length) return null;
  let id = 0;
  for (let i = at; i < sizeAt; i++) id = id * 256 + bytes[i];

  const sizeLength = Math.clz32(bytes[sizeAt]) - 23;
  const dataAt = sizeAt + sizeLength;
  if (sizeLength > 8 || dataAt > bytes.length) return null;
  const mask = 0xff >> sizeLength;
  let size = bytes[sizeAt] & mask;
  let unknown = size === mask;
  for (let i = sizeAt + 1; i < dataAt; i++) {
    size = size * 256 + bytes[i];
    unknown &&= bytes[i] === 0xff;
  }
  return { id, size: unknown ? null : size, sizeAt, dataAt };
}

/**
 * Returns the header with a duration, or null if there is nothing to patch
 * or the layout is not the streaming one, in which case the file is fine.
 */
export function withDuration(
  bytes: Uint8Array,
  milliseconds: number,
): Uint8Array<ArrayBuffer> | null {
  const header = readElement(bytes, 0);
  if (header?.id !== EBML_HEADER || header.size === null) return null;
  const segment = readElement(bytes, header.dataAt + header.size);
  if (segment?.id !== SEGMENT || segment.size !== null) return null;

  let info = readElement(bytes, segment.dataAt);
  while (info && info.id !== INFO) {
    if (info.size === null || info.id === CLUSTER) return null;
    info = readElement(bytes, info.dataAt + info.size);
  }
  if (!info || info.size === null) return null;

  const end = info.dataAt + info.size;
  let scale = DEFAULT_SCALE_NS;
  let child = readElement(bytes, info.dataAt);
  while (child && child.size !== null && child.dataAt < end) {
    if (child.id === DURATION) return null;
    if (child.id === TIMECODE_SCALE) {
      scale = 0;
      for (let i = 0; i < child.size; i++) {
        scale = scale * 256 + bytes[child.dataAt + i];
      }
    }
    child = readElement(bytes, child.dataAt + child.size);
  }

  const duration = new Uint8Array(11);
  duration.set([0x44, 0x89, 0x88]);
  new DataView(duration.buffer).setFloat64(3, (milliseconds * 1e6) / scale);

  // Eight-byte size field: marker 0x01 followed by a 56-bit length.
  const size = new Uint8Array(8);
  new DataView(size.buffer).setUint32(4, info.size + duration.length);
  size[0] = 0x01;

  const parts = [
    bytes.subarray(0, info.sizeAt),
    size,
    bytes.subarray(info.dataAt, end),
    duration,
    bytes.subarray(end),
  ];
  const result = new Uint8Array(parts.reduce((sum, p) => sum + p.length, 0));
  let at = 0;
  for (const part of parts) {
    result.set(part, at);
    at += part.length;
  }
  return result;
}
