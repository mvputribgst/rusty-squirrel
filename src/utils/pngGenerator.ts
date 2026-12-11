import { crc32 } from './zipBuilder';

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

    out[pos++] = isFinal; // BFINAL + BTYPE=00 (stored)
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

/**
 * Generates a crisp RGBA PNG icon for Manifest V3 Chrome & Brave extensions
 * featuring a rounded dark squircle with Instagram-inspired gradient border and download arrow.
 */
export function generateExtensionPngIcon(size: number): Uint8Array {
  const rowBytes = 1 + size * 4;
  const raw = new Uint8Array(rowBytes * size);

  const cornerRadius = size * 0.24;
  const borderWidth = Math.max(1.5, size * 0.085);
  const center = (size - 1) / 2;

  for (let y = 0; y < size; y++) {
    const rowStart = y * rowBytes;
    raw[rowStart] = 0; // PNG filter type 0 (None)

    for (let x = 0; x < size; x++) {
      const px = rowStart + 1 + x * 4;

      // Signed distance to rounded square
      const dx = Math.abs(x - center) - (size / 2 - cornerRadius);
      const dy = Math.abs(y - center) - (size / 2 - cornerRadius);
      const outsideDist =
        Math.hypot(Math.max(dx, 0), Math.max(dy, 0)) +
        Math.min(Math.max(dx, dy), 0) -
        cornerRadius;

      if (outsideDist > 0.5) {
        // Transparent outside squircle
        raw[px] = 0;
        raw[px + 1] = 0;
        raw[px + 2] = 0;
        raw[px + 3] = 0;
        continue;
      }

      const t = (x + y) / (2 * Math.max(1, size - 1));
      // Warm amber -> magenta -> violet Instagram ring gradient
      const gradR = Math.round(t < 0.5 ? 250 - t * 50 : 225 - (t - 0.5) * 145);
      const gradG = Math.round(t < 0.5 ? 160 - t * 224 : 48 + (t - 0.5) * 35);
      const gradB = Math.round(t < 0.5 ? 64 + t * 88 : 108 + (t - 0.5) * 210);

      // Border ring
      if (outsideDist > -borderWidth) {
        raw[px] = gradR;
        raw[px + 1] = gradG;
        raw[px + 2] = gradB;
        raw[px + 3] = 255;
        continue;
      }

      // Normalized coordinates [-1, 1] inside icon for clean download glyph
      const nx = (x - center) / (size * 0.5);
      const ny = (y - center) / (size * 0.5);

      const stroke = Math.max(0.11, 2.2 / size);
      const inShaft = Math.abs(nx) <= stroke * 0.65 && ny >= -0.42 && ny <= 0.22;
      const inLeftHead =
        ny >= -0.04 &&
        ny <= 0.25 &&
        nx <= 0 &&
        Math.abs(ny - (0.22 + nx)) <= stroke * 0.85;
      const inRightHead =
        ny >= -0.04 &&
        ny <= 0.25 &&
        nx >= 0 &&
        Math.abs(ny - (0.22 - nx)) <= stroke * 0.85;
      const inTray = Math.abs(ny - 0.44) <= stroke * 0.65 && Math.abs(nx) <= 0.42;

      if (inTray) {
        raw[px] = 225;
        raw[px + 1] = 48;
        raw[px + 2] = 108;
        raw[px + 3] = 255;
      } else if (inShaft || inLeftHead || inRightHead) {
        raw[px] = 248;
        raw[px + 1] = 250;
        raw[px + 2] = 252;
        raw[px + 3] = 255;
      } else {
        // Obsidian glass interior
        raw[px] = 13;
        raw[px + 1] = 15;
        raw[px + 2] = 22;
        raw[px + 3] = 255;
      }
    }
  }

  const ihdr = new Uint8Array(13);
  const ihdrView = new DataView(ihdr.buffer);
  ihdrView.setUint32(0, size, false);
  ihdrView.setUint32(4, size, false);
  ihdr[8] = 8; // Bit depth: 8
  ihdr[9] = 6; // Color type: RGBA
  ihdr[10] = 0; // Compression
  ihdr[11] = 0; // Filter
  ihdr[12] = 0; // Interlace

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
