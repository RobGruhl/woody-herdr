// Renders pixel-perfect Minecraft block background textures to PNGs for the
// minecraft-options Herdr layout (Node, no dependencies).
//
// Each block is a 16x16 pixel-art tile upscaled 4x (nearest-neighbor, 64x64 px
// per block) so every texel is a crisp 4x4 pixel square. Dark pane variants
// add the subtle top/bottom shadow gradient from Minecraft's Options scroll list.
//
// Usage: node backgrounds/render-mc.mjs

import { writeFileSync } from "node:fs";
import { deflateSync, crc32 } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const DIR = dirname(fileURLToPath(import.meta.url));
const SCALE = 4; // 16x16 tile -> 64x64 px block
const W_FRAME = 2560, H_FRAME = 1440;
const W_PANE = 1920, H_PANE = 1200;

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const hex = (s) => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
const clamp = (v) => Math.max(0, Math.min(255, Math.round(v)));

function writePng(path, w, h, rgbAt) {
  const rows = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    const base = y * (w * 3 + 1);
    rows[base] = 0;
    for (let x = 0; x < w; x++) {
      const [r, g, b] = rgbAt(x, y);
      const o = base + 1 + x * 3;
      rows[o] = clamp(r);
      rows[o + 1] = clamp(g);
      rows[o + 2] = clamp(b);
    }
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
    const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 2;
  writeFileSync(path, Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr), chunk("IDAT", deflateSync(rows, { level: 9 })), chunk("IEND", Buffer.alloc(0)),
  ]));
}

// 16x16 Dirt tile: classic Minecraft earthy browns + tiny stone pebble flecks.
function dirtTile() {
  const rng = mulberry32(4217);
  const browns = ["#866043", "#79553a", "#966c4a", "#6e4d34", "#5c3f2a", "#8e6647", "#745238"].map(hex);
  const pebbles = ["#949494", "#7a7a7a", "#a39c93"].map(hex);
  const tile = Array.from({ length: 16 }, () => new Array(16));
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const r = rng();
      if (r < 0.065) {
        tile[y][x] = pebbles[Math.floor(rng() * pebbles.length)];
      } else {
        // Gentle horizontal/clod bias by blending occasional neighbor picks
        let c = browns[Math.floor(rng() * browns.length)];
        if (x > 0 && rng() < 0.24) c = tile[y][x - 1];
        tile[y][x] = c;
      }
    }
  }
  return tile;
}

// 16x16 Deepslate Bricks tile: crisp staggered dark slate courses with mortar.
function deepslateTile() {
  const rng = mulberry32(9001);
  const mortar = hex("#26272c");
  const hi = hex("#61636e");
  const mid = [hex("#494b54"), hex("#4e5059"), hex("#43454e"), hex("#545660")];
  const lo = hex("#35373f");
  const tile = Array.from({ length: 16 }, () => new Array(16));
  for (let y = 0; y < 16; y++) {
    const row = y % 8;
    const shift = y < 8 ? 0 : 8;
    for (let x = 0; x < 16; x++) {
      const bx = (x + shift) % 16;
      const isMortar = row === 0 || (bx === 0 && row !== 0);
      if (isMortar) {
        tile[y][x] = mortar;
      } else if (row === 1 || bx === 1) {
        tile[y][x] = rng() < 0.72 ? hi : mid[0];
      } else if (row === 7 || bx === 15) {
        tile[y][x] = rng() < 0.72 ? lo : mid[2];
      } else {
        tile[y][x] = mid[Math.floor(rng() * mid.length)];
      }
    }
  }
  return tile;
}

// 16x16 Cobblestone tile: interlocking blocky stones with top-left bevels.
function stoneTile() {
  const rng = mulberry32(1337);
  // 0 = mortar, 1 = shadow, 2 = mid, 3 = light
  const map = [
    "0000011000000110",
    "0333221033322210",
    "0322221032222110",
    "0222111022111100",
    "0000000000000000",
    "3210033332210033",
    "2110332222210332",
    "1100322221110322",
    "0000221111000211",
    "0333000000033000",
    "0322332210332210",
    "0222222110322110",
    "0111111100211100",
    "0000000000000000",
    "2210333222103322",
    "1100322211002211",
  ];
  const pal = [hex("#454545"), hex("#636363"), hex("#7f7f7f"), hex("#9d9d9d")];
  return map.map((line) => [...line].map((ch) => {
    const base = pal[Number(ch)];
    const d = (rng() - 0.5) * 10;
    return [base[0] + d, base[1] + d, base[2] + d];
  }));
}

// 16x16 Oak / Birch Planks tile: 4 horizontal planks with staggered end joints.
function planksTile(palette) {
  const rng = mulberry32(7731);
  const [seam, dark, mid, light] = palette.map(hex);
  const joints = [3, 11, 6, 14];
  const tile = Array.from({ length: 16 }, () => new Array(16));
  for (let y = 0; y < 16; y++) {
    const plank = Math.floor(y / 4);
    const py = y % 4;
    const jx = joints[plank];
    for (let x = 0; x < 16; x++) {
      let c;
      if (py === 3 || x === jx) {
        c = seam;
      } else if (py === 0) {
        c = rng() < 0.78 ? light : mid;
      } else if (py === 2) {
        c = rng() < 0.45 ? dark : mid;
      } else {
        c = rng() < 0.25 ? light : rng() < 0.45 ? dark : mid;
      }
      const n = (rng() - 0.5) * 8;
      tile[y][x] = [c[0] + n, c[1] + n, c[2] + n];
    }
  }
  return tile;
}

// 16x16 Obsidian tile: deep volcanic violet-black with sparse crystalline veins.
function obsidianTile() {
  const rng = mulberry32(5519);
  const dark = [hex("#110c1c"), hex("#161024"), hex("#1c142e"), hex("#221938")];
  const vein = [hex("#38285c"), hex("#4c357a")];
  const tile = Array.from({ length: 16 }, () => new Array(16));
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      const r = rng();
      if (r < 0.08) tile[y][x] = vein[0];
      else if (r < 0.115) tile[y][x] = vein[1];
      else tile[y][x] = dark[Math.floor(rng() * dark.length)];
    }
  }
  // Small diagonal crystal clusters
  for (const [cx, cy] of [[3, 4], [11, 9], [6, 13], [13, 2]]) {
    tile[cy][cx] = vein[1];
    tile[(cy + 1) % 16][(cx + 1) % 16] = vein[0];
  }
  return tile;
}

// 16x16 subtle pixel-dithered surface (for light GUI stone & Book & Quill paper).
function ditherTile(baseHex, spread, seed) {
  const rng = mulberry32(seed);
  const b = hex(baseHex);
  return Array.from({ length: 16 }, () =>
    Array.from({ length: 16 }, () => {
      const d = (rng() - 0.5) * spread * 2;
      return [b[0] + d, b[1] + d, b[2] + d];
    }));
}

function renderTiled(outName, tile, w, h, mul, opts = {}) {
  const { listShadow = false, vignette = 0 } = opts;
  writePng(join(DIR, outName), w, h, (x, y) => {
    const tx = Math.floor(x / SCALE) % 16;
    const ty = Math.floor(y / SCALE) % 16;
    let [r, g, b] = tile[ty][tx];
    let k = mul;
    if (listShadow) {
      // Minecraft Options scrolling-list top/bottom drop shadow lip.
      const edge = Math.min(y, h - 1 - y);
      if (edge < 28) k *= 0.62 + 0.38 * (edge / 28);
    }
    if (vignette > 0) {
      const nx = (x / w - 0.5) * 2, ny = (y / h - 0.5) * 2;
      const d = Math.min(1, Math.hypot(nx, ny));
      k *= 1 - vignette * d * d;
    }
    return [r * k, g * k, b * k];
  });
  console.log(`wrote backgrounds/${outName}`);
}

const dirt = dirtTile();
const deepslate = deepslateTile();
const stone = stoneTile();
const oak = planksTile(["#634a28", "#8b6c3e", "#a2824e", "#bc9860"]);
const birch = planksTile(["#a99d7c", "#cbbd99", "#d9cca9", "#e5dab9"]);
const obsidian = obsidianTile();
const guiStone = ditherTile("#c6c6c6", 3.5, 101);
const bookPage = ditherTile("#ece2c8", 4.0, 202);
const andesite = ditherTile("#c8cac6", 5.0, 303);
const quartz = ditherTile("#e2ded7", 3.0, 404);

// 1. Dirt (classic Minecraft Options dark dirt / light GUI stone + Book & Quill)
renderTiled("mc-frame-dirt-dark.png", dirt, W_FRAME, H_FRAME, 0.30);
renderTiled("mc-pane-dirt-dark.png", dirt, W_PANE, H_PANE, 0.165, { listShadow: true });
renderTiled("mc-frame-dirt-light.png", guiStone, W_FRAME, H_FRAME, 1.0);
renderTiled("mc-pane-dirt-light.png", bookPage, W_PANE, H_PANE, 1.0, { vignette: 0.04 });

// 2. Deepslate (Minecraft 1.20+ modern dark slate / light smooth stone)
renderTiled("mc-frame-deepslate-dark.png", deepslate, W_FRAME, H_FRAME, 0.52);
renderTiled("mc-pane-deepslate-dark.png", deepslate, W_PANE, H_PANE, 0.27, { listShadow: true });
renderTiled("mc-frame-deepslate-light.png", deepslate, W_FRAME, H_FRAME, 2.55);
renderTiled("mc-pane-deepslate-light.png", ditherTile("#e6e8ec", 3.5, 505), W_PANE, H_PANE, 1.0, { vignette: 0.04 });

// 3. Cobblestone (classic stone / light andesite)
renderTiled("mc-frame-stone-dark.png", stone, W_FRAME, H_FRAME, 0.34);
renderTiled("mc-pane-stone-dark.png", stone, W_PANE, H_PANE, 0.175, { listShadow: true });
renderTiled("mc-frame-stone-light.png", andesite, W_FRAME, H_FRAME, 1.0);
renderTiled("mc-pane-stone-light.png", ditherTile("#e9ebe6", 3.5, 606), W_PANE, H_PANE, 1.0, { vignette: 0.04 });

// 4. Oak Planks (warm planks / birch planks)
renderTiled("mc-frame-planks-dark.png", oak, W_FRAME, H_FRAME, 0.33);
renderTiled("mc-pane-planks-dark.png", oak, W_PANE, H_PANE, 0.165, { listShadow: true });
renderTiled("mc-frame-planks-light.png", birch, W_FRAME, H_FRAME, 0.96);
renderTiled("mc-pane-planks-light.png", ditherTile("#f1ebda", 3.5, 707), W_PANE, H_PANE, 1.0, { vignette: 0.04 });

// 5. Obsidian (deep volcanic purple-black / quartz block)
renderTiled("mc-frame-obsidian-dark.png", obsidian, W_FRAME, H_FRAME, 0.95);
renderTiled("mc-pane-obsidian-dark.png", obsidian, W_PANE, H_PANE, 0.55, { listShadow: true });
renderTiled("mc-frame-obsidian-light.png", quartz, W_FRAME, H_FRAME, 0.96);
renderTiled("mc-pane-obsidian-light.png", ditherTile("#f3f0ea", 3.0, 808), W_PANE, H_PANE, 1.0, { vignette: 0.03 });
