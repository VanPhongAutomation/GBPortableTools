// Pure Node.js generator for 1024x1024 anti-aliased Soroban app icon PNG
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const SIZE = 1024;
const rgba = new Uint8Array(SIZE * SIZE * 4);

function blendPixel(x, y, r, g, b, a) {
  if (x < 0 || x >= SIZE || y < 0 || y >= SIZE || a <= 0) return;
  const idx = (y * SIZE + x) * 4;
  const srcA = Math.min(1, Math.max(0, a));
  const dstA = rgba[idx + 3] / 255;
  const outA = srcA + dstA * (1 - srcA);
  if (outA <= 0) return;
  rgba[idx] = Math.round((r * srcA + rgba[idx] * dstA * (1 - srcA)) / outA);
  rgba[idx + 1] = Math.round((g * srcA + rgba[idx + 1] * dstA * (1 - srcA)) / outA);
  rgba[idx + 2] = Math.round((b * srcA + rgba[idx + 2] * dstA * (1 - srcA)) / outA);
  rgba[idx + 3] = Math.round(outA * 255);
}

function sdRoundedBox(px, py, cx, cy, hw, hh, rad) {
  const qx = Math.abs(px - cx) - hw + rad;
  const qy = Math.abs(py - cy) - hh + rad;
  return Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rad;
}

function drawRoundedRectFill(cx, cy, w, h, rad, color) {
  const hw = w / 2;
  const hh = h / 2;
  const x0 = Math.max(0, Math.floor(cx - hw - 2));
  const x1 = Math.min(SIZE - 1, Math.ceil(cx + hw + 2));
  const y0 = Math.max(0, Math.floor(cy - hh - 2));
  const y1 = Math.min(SIZE - 1, Math.ceil(cy + hh + 2));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = sdRoundedBox(x + 0.5, y + 0.5, cx, cy, hw, hh, rad);
      const cov = Math.min(1, Math.max(0, 0.5 - d));
      if (cov > 0) blendPixel(x, y, color[0], color[1], color[2], cov * (color[3] ?? 1));
    }
  }
}

function drawRoundedRectStroke(cx, cy, w, h, rad, thickness, color) {
  const hw = w / 2;
  const hh = h / 2;
  const halfT = thickness / 2;
  const x0 = Math.max(0, Math.floor(cx - hw - halfT - 2));
  const x1 = Math.min(SIZE - 1, Math.ceil(cx + hw + halfT + 2));
  const y0 = Math.max(0, Math.floor(cy - hh - halfT - 2));
  const y1 = Math.min(SIZE - 1, Math.ceil(cy + hh + halfT + 2));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const d = Math.abs(sdRoundedBox(x + 0.5, y + 0.5, cx, cy, hw, hh, rad)) - halfT;
      const cov = Math.min(1, Math.max(0, 0.5 - d));
      if (cov > 0) blendPixel(x, y, color[0], color[1], color[2], cov * (color[3] ?? 1));
    }
  }
}

function drawBead(cx, cy, rx, ry, color, highlight) {
  const x0 = Math.max(0, Math.floor(cx - rx - 3));
  const x1 = Math.min(SIZE - 1, Math.ceil(cx + rx + 3));
  const y0 = Math.max(0, Math.floor(cy - ry - 3));
  const y1 = Math.min(SIZE - 1, Math.ceil(cy + ry + 3));
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      const nx = (x + 0.5 - cx) / rx;
      const ny = (y + 0.5 - cy) / ry;
      // Diamond-rounded Soroban oblate bead shape
      const dist = Math.pow(Math.abs(nx), 1.8) + Math.pow(Math.abs(ny), 1.8);
      const pxDist = (Math.pow(dist, 1 / 1.8) - 1) * Math.min(rx, ry);
      const cov = Math.min(1, Math.max(0, 0.5 - pxDist));
      if (cov > 0) {
        const shade = Math.max(0, Math.min(1, 0.55 - ny * 0.45));
        const r = Math.round(color[0] * (1 - shade * 0.15) + highlight[0] * (shade * 0.15));
        const g = Math.round(color[1] * (1 - shade * 0.15) + highlight[1] * (shade * 0.15));
        const b = Math.round(color[2] * (1 - shade * 0.15) + highlight[2] * (shade * 0.15));
        blendPixel(x, y, r, g, b, cov);
      }
    }
  }
}

// 1. Background rounded tile (warm dark slate)
drawRoundedRectFill(512, 512, 920, 920, 210, [24, 27, 33, 1]);
// Subtle inner border
drawRoundedRectStroke(512, 512, 888, 888, 194, 8, [245, 158, 11, 0.25]);

// 2. Soroban vertical rods (3 columns)
const cols = [312, 512, 712];
for (const cx of cols) {
  drawRoundedRectFill(cx, 512, 24, 540, 10, [148, 163, 184, 0.65]);
}

// 3. Soroban outer frame & reckoning beam (amber gold)
drawRoundedRectStroke(512, 512, 680, 560, 68, 44, [245, 158, 11, 1]);
drawRoundedRectFill(512, 408, 656, 38, 8, [245, 158, 11, 1]);

// Unit dot on center beam
drawBead(512, 408, 14, 14, [24, 27, 33], [24, 27, 33]);

// 4. Soroban beads (crisp white oblate beads)
const whiteBead = [243, 244, 246];
const whiteHi = [255, 255, 255];
// Heaven beads (col 1 & 3 active near beam, col 2 resting at top)
drawBead(312, 344, 70, 42, whiteBead, whiteHi);
drawBead(512, 304, 70, 42, [195, 203, 216], whiteHi);
drawBead(712, 344, 70, 42, whiteBead, whiteHi);

// Earth beads
drawBead(312, 680, 70, 42, [195, 203, 216], whiteHi);
drawBead(312, 594, 70, 42, [195, 203, 216], whiteHi);

drawBead(512, 476, 70, 42, whiteBead, whiteHi);
drawBead(512, 680, 70, 42, [195, 203, 216], whiteHi);

drawBead(712, 476, 70, 42, whiteBead, whiteHi);
drawBead(712, 562, 70, 42, whiteBead, whiteHi);

// Encode PNG
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(SIZE, 0);
ihdr.writeUInt32BE(SIZE, 4);
ihdr[8] = 8; // bit depth
ihdr[9] = 6; // RGBA
ihdr[10] = 0;
ihdr[11] = 0;
ihdr[12] = 0;

const raw = Buffer.alloc(SIZE * (SIZE * 4 + 1));
for (let y = 0; y < SIZE; y++) {
  const rowStart = y * (SIZE * 4 + 1);
  raw[rowStart] = 0;
  Buffer.from(rgba.buffer, y * SIZE * 4, SIZE * 4).copy(raw, rowStart + 1);
}

const idat = zlib.deflateSync(raw, { level: 9 });
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk('IHDR', ihdr),
  chunk('IDAT', idat),
  chunk('IEND', Buffer.alloc(0)),
]);

const outPath = path.resolve('src-tauri', 'app-icon.png');
fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, png);
console.log(`Generated icon: ${outPath} (${(png.length / 1024).toFixed(1)} KB)`);
