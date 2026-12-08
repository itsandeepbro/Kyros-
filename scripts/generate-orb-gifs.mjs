#!/usr/bin/env node
/**
 * Generates smooth, looping animated hologram GIF89a assets for KyrosCoreOrb:
 * - public/assets/orb/kyros-idle.gif      (Electric blue & light cyan slow rotation)
 * - public/assets/orb/kyros-listening.gif (Electric cyan acoustic harmonic ring)
 * - public/assets/orb/kyros-speaking.gif  (Emerald & mint green calm rhythmic pulse)
 *
 * Pure #000000 black background so `mix-blend-mode: screen` blends seamlessly
 * into #03060c deep obsidian UI. Zero external npm/python dependencies.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const OUT_DIR = path.resolve(__dirname, '../public/assets/orb');

function lzwEncode(indices, minCodeSize = 8) {
  const clearCode = 1 << minCodeSize;
  const eoiCode = clearCode + 1;
  let codeSize = minCodeSize + 1;
  let nextCode = eoiCode + 1;
  let dict = new Map();

  const outBytes = [];
  let bitBuf = 0;
  let bitCount = 0;

  const emitCode = (code) => {
    bitBuf |= code << bitCount;
    bitCount += codeSize;
    while (bitCount >= 8) {
      outBytes.push(bitBuf & 0xff);
      bitBuf >>= 8;
      bitCount -= 8;
    }
  };

  const resetDict = () => {
    dict = new Map();
    codeSize = minCodeSize + 1;
    nextCode = eoiCode + 1;
  };

  emitCode(clearCode);
  let prefix = indices[0];

  for (let i = 1; i < indices.length; i++) {
    const k = indices[i];
    const key = (prefix << 8) | k;
    const found = dict.get(key);
    if (found !== undefined) {
      prefix = found;
    } else {
      emitCode(prefix);
      if (nextCode < 4096) {
        dict.set(key, nextCode++);
        if (nextCode > (1 << codeSize) && codeSize < 12) {
          codeSize++;
        }
      } else {
        emitCode(clearCode);
        resetDict();
      }
      prefix = k;
    }
  }

  emitCode(prefix);
  emitCode(eoiCode);
  if (bitCount > 0) {
    outBytes.push(bitBuf & 0xff);
  }

  // Pack into GIF sub-blocks (max 255 bytes each)
  const blocks = [minCodeSize];
  for (let i = 0; i < outBytes.length; i += 255) {
    const chunk = outBytes.slice(i, i + 255);
    blocks.push(chunk.length, ...chunk);
  }
  blocks.push(0); // block terminator
  return Buffer.from(blocks);
}

function buildPalette(stops) {
  // 256-entry RGB palette: index 0 = pure black (#000000), 1..255 = smooth ramp across stops
  const pal = Buffer.alloc(256 * 3);
  pal[0] = 0;
  pal[1] = 0;
  pal[2] = 0;

  for (let i = 1; i < 256; i++) {
    const t = i / 255;
    let s0 = stops[0];
    let s1 = stops[stops.length - 1];
    for (let j = 0; j < stops.length - 1; j++) {
      if (t >= stops[j].t && t <= stops[j + 1].t) {
        s0 = stops[j];
        s1 = stops[j + 1];
        break;
      }
    }
    const span = Math.max(0.0001, s1.t - s0.t);
    const localT = Math.max(0, Math.min(1, (t - s0.t) / span));
    const r = Math.round(s0.r + (s1.r - s0.r) * localT);
    const g = Math.round(s0.g + (s1.g - s0.g) * localT);
    const b = Math.round(s0.b + (s1.b - s0.b) * localT);
    pal[i * 3] = r;
    pal[i * 3 + 1] = g;
    pal[i * 3 + 2] = b;
  }
  return pal;
}

function encodeGif({ width, height, delayCs, palette, frames }) {
  const chunks = [];

  // Header: GIF89a
  chunks.push(Buffer.from('GIF89a', 'ascii'));

  // Logical Screen Descriptor
  const lsd = Buffer.alloc(7);
  lsd.writeUInt16LE(width, 0);
  lsd.writeUInt16LE(height, 2);
  lsd[4] = 0xf7; // Global Color Table flag (1), color res (7), sort (0), size (7 -> 256 colors)
  lsd[5] = 0;    // Background color index
  lsd[6] = 0;    // Pixel aspect ratio
  chunks.push(lsd);

  // Global Color Table (768 bytes)
  chunks.push(palette);

  // NETSCAPE2.0 Application Extension for infinite looping
  chunks.push(
    Buffer.from([
      0x21, 0xff, 0x0b,
      0x4e, 0x45, 0x54, 0x53, 0x43, 0x41, 0x50, 0x45, 0x32, 0x2e, 0x30,
      0x03, 0x01, 0x00, 0x00, 0x00,
    ]),
  );

  for (const frame of frames) {
    // Graphic Control Extension
    const gce = Buffer.alloc(8);
    gce[0] = 0x21;
    gce[1] = 0xf9;
    gce[2] = 0x04;
    gce[3] = 0x04; // disposal: do not dispose
    gce.writeUInt16LE(delayCs, 4);
    gce[6] = 0x00;
    gce[7] = 0x00;
    chunks.push(gce);

    // Image Descriptor
    const imgDesc = Buffer.alloc(10);
    imgDesc[0] = 0x2c;
    imgDesc.writeUInt16LE(0, 1);
    imgDesc.writeUInt16LE(0, 3);
    imgDesc.writeUInt16LE(width, 5);
    imgDesc.writeUInt16LE(height, 7);
    imgDesc[9] = 0x00; // no local color table
    chunks.push(imgDesc);

    // LZW compressed pixel indices
    chunks.push(lzwEncode(frame, 8));
  }

  // Trailer
  chunks.push(Buffer.from([0x3b]));
  return Buffer.concat(chunks);
}

function renderHologramFrames({ size, numFrames, mode }) {
  const frames = [];
  const half = size / 2;

  for (let f = 0; f < numFrames; f++) {
    const phase = (f / numFrames) * Math.PI * 2;
    const pixels = new Uint8Array(size * size);

    for (let y = 0; y < size; y++) {
      const dy = (y - half + 0.5) / half;
      for (let x = 0; x < size; x++) {
        const dx = (x - half + 0.5) / half;
        const r = Math.hypot(dx, dy);
        if (r > 0.98) {
          pixels[y * size + x] = 0;
          continue;
        }

        const theta = Math.atan2(dy, dx);
        let energy = 0;

        if (mode === 'idle') {
          // Calm rotating fluid electric-blue & light-cyan plasma rings
          const wave1 = 0.032 * Math.sin(3 * theta - phase) + 0.018 * Math.cos(5 * theta + phase * 2);
          const wave2 = 0.026 * Math.cos(2 * theta + phase) - 0.015 * Math.sin(4 * theta - phase);
          const ring1 = Math.exp(-Math.pow((r - (0.64 + wave1)) / 0.055, 2));
          const ring2 = Math.exp(-Math.pow((r - (0.50 + wave2)) / 0.042, 2)) * 0.78;
          const halo = Math.exp(-Math.pow((r - 0.58) / 0.22, 2)) * 0.28;
          const core = Math.exp(-Math.pow(r / 0.26, 2)) * (0.24 + 0.06 * Math.sin(phase));
          const arcSweep = 0.65 + 0.35 * Math.sin(theta * 2 - phase);
          const outerTick = Math.exp(-Math.pow((r - 0.80) / 0.014, 2)) * (0.45 + 0.45 * Math.cos(12 * theta + phase));
          energy = ring1 * arcSweep + ring2 * (0.72 + 0.28 * Math.cos(theta * 3 + phase)) + halo + core + outerTick * 0.45;
        } else if (mode === 'listening') {
          // Active harmonic cyan acoustic ring with smooth concentric ripples
          const ripple = 0.042 * Math.sin(4 * theta - phase * 2) + 0.022 * Math.cos(7 * theta + phase);
          const mainRing = Math.exp(-Math.pow((r - (0.62 + ripple)) / 0.052, 2));
          const innerPulseR = 0.42 + 0.04 * Math.sin(phase * 2);
          const innerRing = Math.exp(-Math.pow((r - innerPulseR) / 0.036, 2)) * 0.85;
          const expandR = 0.64 + ((f / numFrames) * 0.28);
          const expandFade = 1 - (f / numFrames);
          const echoRing = Math.exp(-Math.pow((r - expandR) / 0.024, 2)) * expandFade * 0.62;
          const halo = Math.exp(-Math.pow((r - 0.56) / 0.24, 2)) * 0.34;
          const core = Math.exp(-Math.pow(r / 0.24, 2)) * (0.35 + 0.1 * Math.sin(phase * 2));
          energy = mainRing + innerRing + echoRing + halo + core;
        } else {
          // Speaking: calm emerald & mint rhythmic pulse — smooth, fluid, zero harsh bursts
          const breathe = 0.045 * Math.sin(phase);
          const wave = 0.024 * Math.sin(3 * theta + phase) + 0.014 * Math.cos(6 * theta - phase);
          const rPrimary = 0.60 + breathe + wave;
          const rSecondary = 0.46 - breathe * 0.6 - wave * 0.7;
          const ring1 = Math.exp(-Math.pow((r - rPrimary) / 0.06, 2));
          const ring2 = Math.exp(-Math.pow((r - rSecondary) / 0.048, 2)) * 0.82;
          const innerGlow = Math.exp(-Math.pow(r / (0.30 + breathe * 0.5), 2)) * (0.36 + 0.12 * Math.sin(phase));
          const halo = Math.exp(-Math.pow((r - 0.55) / 0.24, 2)) * 0.3;
          energy = ring1 * (0.82 + 0.18 * Math.cos(theta * 2 + phase)) + ring2 + innerGlow + halo;
        }

        // Smooth edge vignette to guarantee pure black (#000000) border for mix-blend-mode: screen
        const edgeFade = r > 0.84 ? Math.max(0, 1 - (r - 0.84) / 0.14) : 1;
        const clamped = Math.max(0, Math.min(1, energy * edgeFade));
        const idx = clamped < 0.025 ? 0 : Math.min(255, Math.max(1, Math.round(Math.pow(clamped, 0.92) * 255)));
        pixels[y * size + x] = idx;
      }
    }

    frames.push(pixels);
  }
  return frames;
}

fs.mkdirSync(OUT_DIR, { recursive: true });

const configs = [
  {
    file: 'kyros-idle.gif',
    mode: 'idle',
    delayCs: 6,
    palette: buildPalette([
      { t: 0.0, r: 0, g: 0, b: 0 },
      { t: 0.25, r: 4, g: 30, b: 92 },
      { t: 0.55, r: 0, g: 132, b: 255 },
      { t: 0.82, r: 0, g: 240, b: 255 },
      { t: 1.0, r: 210, g: 252, b: 255 },
    ]),
  },
  {
    file: 'kyros-listening.gif',
    mode: 'listening',
    delayCs: 5,
    palette: buildPalette([
      { t: 0.0, r: 0, g: 0, b: 0 },
      { t: 0.25, r: 0, g: 52, b: 112 },
      { t: 0.58, r: 0, g: 205, b: 255 },
      { t: 0.85, r: 72, g: 248, b: 255 },
      { t: 1.0, r: 235, g: 255, b: 255 },
    ]),
  },
  {
    file: 'kyros-speaking.gif',
    mode: 'speaking',
    delayCs: 6,
    palette: buildPalette([
      { t: 0.0, r: 0, g: 0, b: 0 },
      { t: 0.28, r: 4, g: 64, b: 52 },
      { t: 0.58, r: 16, g: 185, b: 129 },
      { t: 0.84, r: 110, g: 231, b: 183 },
      { t: 1.0, r: 220, g: 255, b: 242 },
    ]),
  },
];

for (const cfg of configs) {
  const frames = renderHologramFrames({ size: 180, numFrames: 24, mode: cfg.mode });
  const buf = encodeGif({
    width: 180,
    height: 180,
    delayCs: cfg.delayCs,
    palette: cfg.palette,
    frames,
  });
  const target = path.join(OUT_DIR, cfg.file);
  fs.writeFileSync(target, buf);
  console.log(`Generated ${cfg.file} (${(buf.length / 1024).toFixed(1)} KB)`);
}
