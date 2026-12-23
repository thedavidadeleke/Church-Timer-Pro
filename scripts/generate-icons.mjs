import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

// Precompute CRC32 table for PNG chunk checksums
const CRC_TABLE = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  CRC_TABLE[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcBuf = Buffer.alloc(4);
  const combined = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([lenBuf, combined, crcBuf]);
}

function paethPredictor(a, b, c) {
  const p = a + b - c;
  const pa = Math.abs(p - a);
  const pb = Math.abs(p - b);
  const pc = Math.abs(p - c);
  if (pa <= pb && pa <= pc) return a;
  if (pb <= pc) return b;
  return c;
}

function decodePng(buffer) {
  if (!buffer.subarray(0, 8).equals(PNG_SIGNATURE)) {
    throw new Error('Source icon is not a valid PNG file.');
  }

  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let interlace = 0;
  const idatChunks = [];

  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    offset += 12 + length;

    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'IDAT') {
      idatChunks.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }

  if (bitDepth !== 8 || interlace !== 0 || (colorType !== 6 && colorType !== 2)) {
    throw new Error(
      `Unsupported PNG format (bitDepth=${bitDepth}, colorType=${colorType}, interlace=${interlace}). Expected 8-bit non-interlaced RGB/RGBA.`,
    );
  }

  const bpp = colorType === 6 ? 4 : 3;
  const stride = width * bpp;
  const inflated = zlib.inflateSync(Buffer.concat(idatChunks));
  const raw = new Uint8Array(width * height * bpp);

  for (let y = 0; y < height; y++) {
    const filter = inflated[y * (stride + 1)];
    const rowStart = y * (stride + 1) + 1;
    const dstStart = y * stride;

    for (let x = 0; x < stride; x++) {
      const val = inflated[rowStart + x];
      const left = x >= bpp ? raw[dstStart + x - bpp] : 0;
      const up = y > 0 ? raw[dstStart - stride + x] : 0;
      const upLeft = y > 0 && x >= bpp ? raw[dstStart - stride + x - bpp] : 0;

      let recon = val;
      if (filter === 1) recon = (val + left) & 0xff;
      else if (filter === 2) recon = (val + up) & 0xff;
      else if (filter === 3) recon = (val + ((left + up) >> 1)) & 0xff;
      else if (filter === 4) recon = (val + paethPredictor(left, up, upLeft)) & 0xff;

      raw[dstStart + x] = recon;
    }
  }

  if (colorType === 6) {
    return { width, height, data: raw };
  }

  // Expand RGB to RGBA
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0, j = 0; i < raw.length; i += 3, j += 4) {
    rgba[j] = raw[i];
    rgba[j + 1] = raw[i + 1];
    rgba[j + 2] = raw[i + 2];
    rgba[j + 3] = 255;
  }
  return { width, height, data: rgba };
}

function encodePng(width, height, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0; // compression
  ihdr[11] = 0; // filter
  ihdr[12] = 0; // no interlace

  const stride = width * 4;
  const scanlines = Buffer.alloc((stride + 1) * height);
  for (let y = 0; y < height; y++) {
    const outRow = y * (stride + 1);
    scanlines[outRow] = 0; // filter type None
    scanlines.set(rgba.subarray(y * stride, y * stride + stride), outRow + 1);
  }

  const compressed = zlib.deflateSync(scanlines, { level: 9 });
  return Buffer.concat([
    PNG_SIGNATURE,
    makeChunk('IHDR', ihdr),
    makeChunk('IDAT', compressed),
    makeChunk('IEND', Buffer.alloc(0)),
  ]);
}

function resizeRgba(src, targetW, targetH) {
  const { width: srcW, height: srcH, data } = src;
  if (srcW === targetW && srcH === targetH) {
    return data;
  }

  const out = new Uint8Array(targetW * targetH * 4);
  const scaleX = srcW / targetW;
  const scaleY = srcH / targetH;

  if (scaleX > 1 || scaleY > 1) {
    // Area-averaged downsampling with premultiplied alpha for crisp small icons
    for (let y = 0; y < targetH; y++) {
      const y0 = y * scaleY;
      const y1 = Math.min(srcH, (y + 1) * scaleY);
      const iy0 = Math.floor(y0);
      const iy1 = Math.min(srcH - 1, Math.floor(y1 - 1e-6));

      for (let x = 0; x < targetW; x++) {
        const x0 = x * scaleX;
        const x1 = Math.min(srcW, (x + 1) * scaleX);
        const ix0 = Math.floor(x0);
        const ix1 = Math.min(srcW - 1, Math.floor(x1 - 1e-6));

        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let aSum = 0;
        let wSum = 0;

        for (let sy = iy0; sy <= iy1; sy++) {
          const wy = Math.min(y1, sy + 1) - Math.max(y0, sy);
          for (let sx = ix0; sx <= ix1; sx++) {
            const wx = Math.min(x1, sx + 1) - Math.max(x0, sx);
            const w = wx * wy;
            const idx = (sy * srcW + sx) * 4;
            const a = data[idx + 3] / 255;
            rSum += data[idx] * a * w;
            gSum += data[idx + 1] * a * w;
            bSum += data[idx + 2] * a * w;
            aSum += a * w;
            wSum += w;
          }
        }

        const outIdx = (y * targetW + x) * 4;
        const outA = wSum > 0 ? aSum / wSum : 0;
        if (aSum > 1e-6) {
          out[outIdx] = Math.min(255, Math.round(rSum / aSum));
          out[outIdx + 1] = Math.min(255, Math.round(gSum / aSum));
          out[outIdx + 2] = Math.min(255, Math.round(bSum / aSum));
        }
        out[outIdx + 3] = Math.min(255, Math.round(outA * 255));
      }
    }
    return out;
  }

  // Bilinear upsampling with premultiplied alpha so transparent edges stay clean
  for (let y = 0; y < targetH; y++) {
    const fy = (y + 0.5) * scaleY - 0.5;
    const cy = Math.max(0, Math.min(srcH - 1, fy));
    const y0 = Math.floor(cy);
    const y1 = Math.min(srcH - 1, y0 + 1);
    const dy = cy - y0;

    for (let x = 0; x < targetW; x++) {
      const fx = (x + 0.5) * scaleX - 0.5;
      const cx = Math.max(0, Math.min(srcW - 1, fx));
      const x0 = Math.floor(cx);
      const x1 = Math.min(srcW - 1, x0 + 1);
      const dx = cx - x0;

      const i00 = (y0 * srcW + x0) * 4;
      const i10 = (y0 * srcW + x1) * 4;
      const i01 = (y1 * srcW + x0) * 4;
      const i11 = (y1 * srcW + x1) * 4;

      const w00 = (1 - dx) * (1 - dy);
      const w10 = dx * (1 - dy);
      const w01 = (1 - dx) * dy;
      const w11 = dx * dy;

      const a00 = data[i00 + 3] / 255;
      const a10 = data[i10 + 3] / 255;
      const a01 = data[i01 + 3] / 255;
      const a11 = data[i11 + 3] / 255;

      const outA = a00 * w00 + a10 * w10 + a01 * w01 + a11 * w11;
      const outIdx = (y * targetW + x) * 4;

      if (outA > 1e-6) {
        const r =
          (data[i00] * a00 * w00 +
            data[i10] * a10 * w10 +
            data[i01] * a01 * w01 +
            data[i11] * a11 * w11) /
          outA;
        const g =
          (data[i00 + 1] * a00 * w00 +
            data[i10 + 1] * a10 * w10 +
            data[i01 + 1] * a01 * w01 +
            data[i11 + 1] * a11 * w11) /
          outA;
        const b =
          (data[i00 + 2] * a00 * w00 +
            data[i10 + 2] * a10 * w10 +
            data[i01 + 2] * a01 * w01 +
            data[i11 + 2] * a11 * w11) /
          outA;
        out[outIdx] = Math.min(255, Math.round(r));
        out[outIdx + 1] = Math.min(255, Math.round(g));
        out[outIdx + 2] = Math.min(255, Math.round(b));
      }
      out[outIdx + 3] = Math.min(255, Math.round(outA * 255));
    }
  }
  return out;
}

function encodeIco(frames) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // image type = ICO
  header.writeUInt16LE(frames.length, 4);

  const dirEntries = [];
  let dataOffset = 6 + frames.length * 16;

  for (const frame of frames) {
    const entry = Buffer.alloc(16);
    entry[0] = frame.size >= 256 ? 0 : frame.size;
    entry[1] = frame.size >= 256 ? 0 : frame.size;
    entry[2] = 0; // palette count
    entry[3] = 0; // reserved
    entry.writeUInt16LE(1, 4); // color planes
    entry.writeUInt16LE(32, 6); // bits per pixel
    entry.writeUInt32LE(frame.png.length, 8);
    entry.writeUInt32LE(dataOffset, 12);
    dirEntries.push(entry);
    dataOffset += frame.png.length;
  }

  return Buffer.concat([header, ...dirEntries, ...frames.map((f) => f.png)]);
}

function findSourceLogo(rootDir) {
  const candidates = [
    path.join(rootDir, 'public', 'assets', 'aistudio', 'Church_Timer_Pro_22bec7f4.png'),
    path.join(rootDir, 'public', 'favicon.ico'),
    path.join(rootDir, 'favicon.ico'),
  ];

  for (const candidate of candidates) {
    if (!fs.existsSync(candidate)) continue;
    const buf = fs.readFileSync(candidate);
    if (buf.length >= 8 && buf.subarray(0, 8).equals(PNG_SIGNATURE)) {
      return { filePath: candidate, buffer: buf };
    }
  }

  throw new Error(
    'Could not find a PNG source logo. Checked public/assets/aistudio/Church_Timer_Pro_22bec7f4.png, public/favicon.ico, and favicon.ico.',
  );
}

const rootDir = process.cwd();
const outDir = path.join(rootDir, 'build');
const outPngPath = path.join(outDir, 'icon.png');
const outIcoPath = path.join(outDir, 'icon.ico');
const force = process.argv.includes('--force');

if (!force && fs.existsSync(outPngPath) && fs.existsSync(outIcoPath)) {
  console.log('Desktop icons already present in build/.');
  process.exit(0);
}

const { filePath, buffer } = findSourceLogo(rootDir);
const decoded = decodePng(buffer);
fs.mkdirSync(outDir, { recursive: true });

// 1024x1024 PNG for macOS DMG/App bundle
const png1024 = encodePng(1024, 1024, resizeRgba(decoded, 1024, 1024));
fs.writeFileSync(outPngPath, png1024);

// Multi-resolution ICO (256..16) for Windows EXE & NSIS installer
const icoSizes = [256, 128, 64, 48, 32, 24, 16];
const frames = icoSizes.map((size) => ({
  size,
  png: encodePng(size, size, resizeRgba(decoded, size, size)),
}));
const icoBuf = encodeIco(frames);
fs.writeFileSync(outIcoPath, icoBuf);

console.log(
  `Generated desktop icons from ${path.relative(rootDir, filePath)}: build/icon.png (${png1024.length} bytes), build/icon.ico (${icoBuf.length} bytes)`,
);
