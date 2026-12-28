import { crc32 } from './zipBuilder.ts';

function adler32(data: Uint8Array): number {
  let a = 1;
  let b = 0;
  const MOD = 65521;
  for (let i = 0; i < data.length; i++) {
    a = (a + data[i]) % MOD;
    b = (b + a) % MOD;
  }
  return ((b << 16) | a) >>> 0;
}

/**
 * Wraps raw scanline bytes in a valid zlib stream using uncompressed DEFLATE stored blocks.
 * Zero external dependencies and 100% compliant with Chrome/Brave PNG decoders.
 */
function zlibStore(raw: Uint8Array): Uint8Array {
  const maxBlock = 65535;
  const blockCount = Math.max(1, Math.ceil(raw.length / maxBlock));
  const out = new Uint8Array(2 + raw.length + blockCount * 5 + 4);
  let pos = 0;

  // Zlib header: CMF=0x78 (DEFLATE, 32K window), FLG=0x01 (no dict, FCHECK valid)
  out[pos++] = 0x78;
  out[pos++] = 0x01;

  let offset = 0;
  for (let i = 0; i < blockCount; i++) {
    const remaining = raw.length - offset;
    const len = Math.min(maxBlock, remaining);
    const isFinal = i === blockCount - 1 ? 1 : 0;
    const nlen = (~len) & 0xffff;

    out[pos++] = isFinal;
    out[pos++] = len & 0xff;
    out[pos++] = (len >>> 8) & 0xff;
    out[pos++] = nlen & 0xff;
    out[pos++] = (nlen >>> 8) & 0xff;

    out.set(raw.subarray(offset, offset + len), pos);
    pos += len;
    offset += len;
  }

  const checksum = adler32(raw);
  out[pos++] = (checksum >>> 24) & 0xff;
  out[pos++] = (checksum >>> 16) & 0xff;
  out[pos++] = (checksum >>> 8) & 0xff;
  out[pos++] = checksum & 0xff;

  return out;
}

function makePngChunk(type: string, payload: Uint8Array): Uint8Array {
  const chunk = new Uint8Array(4 + 4 + payload.length + 4);
  const view = new DataView(chunk.buffer);
  view.setUint32(0, payload.length, false);
  for (let i = 0; i < 4; i++) {
    chunk[4 + i] = type.charCodeAt(i);
  }
  chunk.set(payload, 8);
  const crc = crc32(chunk.subarray(4, 8 + payload.length));
  view.setUint32(8 + payload.length, crc, false);
  return chunk;
}

function sdCircle(px: number, py: number, cx: number, cy: number, r: number): number {
  return Math.hypot(px - cx, py - cy) - r;
}

function sdEllipse(px: number, py: number, cx: number, cy: number, rx: number, ry: number): number {
  const nx = (px - cx) / rx;
  const ny = (py - cy) / ry;
  return (Math.hypot(nx, ny) - 1) * Math.min(rx, ry);
}

function sdCapsule(
  px: number,
  py: number,
  ax: number,
  ay: number,
  bx: number,
  by: number,
  r: number
): number {
  const pax = px - ax;
  const pay = py - ay;
  const bax = bx - ax;
  const bay = by - ay;
  const h = Math.max(0, Math.min(1, (pax * bax + pay * bay) / (bax * bax + bay * bay || 1)));
  return Math.hypot(pax - bax * h, pay - bay * h) - r;
}

function smin(a: number, b: number, k: number): number {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

function sampleSquirrelIcon(
  sx: number,
  sy: number,
  size: number,
  cornerRadius: number,
  borderWidth: number
): [number, number, number, number] {
  const center = (size - 1) / 2;
  const dx = Math.abs(sx - center) - (size / 2 - cornerRadius);
  const dy = Math.abs(sy - center) - (size / 2 - cornerRadius);
  const outsideDist =
    Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) + Math.min(Math.max(dx, dy), 0) - cornerRadius;

  if (outsideDist > 0) {
    return [0, 0, 0, 0];
  }

  const t = Math.max(0, Math.min(1, (sx + sy) / (2 * Math.max(1, size - 1))));
  // Instagram-inspired amber -> magenta -> violet ring gradient
  const ringR = t < 0.5 ? 252 - t * 54 : 225 - (t - 0.5) * 145;
  const ringG = t < 0.5 ? 168 - t * 238 : 49 + (t - 0.5) * 32;
  const ringB = t < 0.5 ? 64 + t * 88 : 108 + (t - 0.5) * 212;

  if (outsideDist > -borderWidth) {
    return [ringR, ringG, ringB, 255];
  }

  // Normalized coordinates [-1, 1] inside the obsidian glass badge
  const nx = (sx - center) / (size * 0.5);
  const ny = (sy - center) / (size * 0.5);

  // Tail (big fluffy curled S-curve on the left, cleanly separated from head/ear)
  const tailBase = sdCircle(nx, ny, -0.22, 0.30, 0.21);
  const tailMid = sdCircle(nx, ny, -0.41, 0.03, 0.23);
  const tailUpper = sdCircle(nx, ny, -0.35, -0.24, 0.20);
  const tailTip = sdCircle(nx, ny, -0.22, -0.35, 0.125);
  const tail = smin(smin(tailBase, tailMid, 0.12), smin(tailUpper, tailTip, 0.10), 0.12);

  // Sitting body & haunch (center-right)
  const body = sdEllipse(nx, ny, 0.11, 0.24, 0.23, 0.26);
  const foot = sdCapsule(nx, ny, 0.10, 0.48, 0.36, 0.48, 0.072);

  // Head, snout, and compact pointed squirrel ear
  const head = sdCircle(nx, ny, 0.25, -0.14, 0.18);
  const snout = sdCircle(nx, ny, 0.42, -0.10, 0.092);
  const ear = sdCapsule(nx, ny, 0.20, -0.27, 0.15, -0.40, 0.056);

  // Little front paw reaching for an acorn
  const paw = sdCapsule(nx, ny, 0.25, 0.13, 0.41, 0.11, 0.058);

  // Smoothly merge body + head + ear + paw, then join tail at lower back only
  let torso = smin(body, foot, 0.07);
  torso = smin(torso, head, 0.09);
  torso = smin(torso, snout, 0.055);
  torso = smin(torso, ear, 0.035);
  torso = smin(torso, paw, 0.055);

  // Soft negative-space gap between tail and back/head without slicing the tail tip flat
  const gapCutout = sdCapsule(nx, ny, -0.02, -0.26, -0.09, -0.02, 0.088);
  const cleanTail = Math.max(tail, -gapCutout);
  const squirrel = smin(torso, cleanTail, 0.06);

  // Eye cutout
  const eye = sdCircle(nx, ny, 0.31, -0.17, 0.043);

  // Golden acorn held by the squirrel
  const acornBody = sdCircle(nx, ny, 0.49, 0.16, 0.086);
  const acornCap = sdCapsule(nx, ny, 0.44, 0.08, 0.54, 0.08, 0.035);

  // Subtle ambient glass glow inside the dark squircle
  const glow = Math.max(0, 1 - Math.hypot(nx + 0.15, ny + 0.2) * 0.9);
  const bgR = 13 + glow * 16;
  const bgG = 15 + glow * 12;
  const bgB = 22 + glow * 20;

  if (acornCap <= 0) {
    return [180, 83, 9, 255]; // Deep copper-brown acorn cap
  }
  if (acornBody <= 0) {
    return [253, 224, 71, 255]; // Warm luminous gold acorn
  }
  if (squirrel <= 0) {
    if (eye <= 0) {
      return [13, 15, 22, 255];
    }
    // Warm rusty-copper -> sunset-orange -> rose gradient across the squirrel
    const st = Math.max(0, Math.min(1, (nx + 0.65) * 0.85 + (0.5 - ny) * 0.25));
    const r = 234 + st * 20;
    const g = 88 + st * 78;
    const b = 36 + (1 - st) * 58;
    return [r, g, b, 255];
  }

  return [bgR, bgG, bgB, 255];
}

/**
 * Generates a crisp 4x4 supersampled RGBA PNG icon for Rusty Squirrel Chrome & Brave MV3
 * featuring a warm rust-copper squirrel holding an acorn inside an obsidian Liquid Glass squircle.
 */
export function generateExtensionPngIcon(size: number): Uint8Array {
  const rowBytes = 1 + size * 4;
  const raw = new Uint8Array(rowBytes * size);

  const cornerRadius = size * 0.24;
  const borderWidth = Math.max(1.4, size * 0.08);
  const samples = 4; // 4x4 supersampling for smooth anti-aliased edges
  const invTotal = 1 / (samples * samples);

  for (let y = 0; y < size; y++) {
    const rowStart = y * rowBytes;
    raw[rowStart] = 0;

    for (let x = 0; x < size; x++) {
      let accR = 0;
      let accG = 0;
      let accB = 0;
      let accA = 0;

      for (let sy = 0; sy < samples; sy++) {
        const py = y + (sy + 0.5) / samples - 0.5;
        for (let sx = 0; sx < samples; sx++) {
          const px = x + (sx + 0.5) / samples - 0.5;
          const [r, g, b, a] = sampleSquirrelIcon(px, py, size, cornerRadius, borderWidth);
          const af = a / 255;
          accR += r * af;
          accG += g * af;
          accB += b * af;
          accA += a;
        }
      }

      const avgA = accA * invTotal;
      const pxIdx = rowStart + 1 + x * 4;
      if (avgA < 0.5) {
        raw[pxIdx] = 0;
        raw[pxIdx + 1] = 0;
        raw[pxIdx + 2] = 0;
        raw[pxIdx + 3] = 0;
      } else {
        const invAlpha = 255 / avgA;
        raw[pxIdx] = Math.min(255, Math.round(accR * invTotal * invAlpha));
        raw[pxIdx + 1] = Math.min(255, Math.round(accG * invTotal * invAlpha));
        raw[pxIdx + 2] = Math.min(255, Math.round(accB * invTotal * invAlpha));
        raw[pxIdx + 3] = Math.min(255, Math.round(avgA));
      }
    }
  }

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, size, false);
  ihdrView.setUint32(4, size, false);
  ihdr[8] = 8;
  ihdr[9] = 6;
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const signature = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdrChunk = makePngChunk('IHDR', ihdr);
  const idatChunk = makePngChunk('IDAT', zlibStore(raw));
  const iendChunk = makePngChunk('IEND', new Uint8Array(0));

  const png = new Uint8Array(
    signature.length + ihdrChunk.length + idatChunk.length + iendChunk.length
  );
  let cursor = 0;
  png.set(signature, cursor);
  cursor += signature.length;
  png.set(ihdrChunk, cursor);
  cursor += ihdrChunk.length;
  png.set(idatChunk, cursor);
  cursor += idatChunk.length;
  png.set(iendChunk, cursor);

  return png;
}

/**
 * Encodes a PNG byte array into a data URL for live previewing the exact extension icon in the UI.
 */
export function pngBytesToDataUrl(pngBytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < pngBytes.length; i++) {
    binary += String.fromCharCode(pngBytes[i]);
  }
  return `data:image/png;base64,${btoa(binary)}`;
}
