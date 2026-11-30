// Procedurally renders 3D-shaded, FDM-layer-lined isometric 3D-printed PLA
// assets for the `print-factory` Herdr aesthetic (Node, zero dependencies):
//   - mods/pf-factory/sprites/crate-<color>.png   (144x144 transparent 3D isometric crates)
//   - mods/pf-factory/sprites/crate-shadow.png    (144x64 soft detached drop shadow)
//   - backgrounds/pf-crt-screen.png               (1920x1200 matte dark CRT phosphor glass)
//   - backgrounds/pf-pla-bezel.png                (1280x256 warm bone matte FDM-lined PLA)
//
// Every crate face is shaded in 3D space with directional studio lighting,
// subtle chamfered corner ribs, recessed panel bevels, ambient occlusion, and
// authentic horizontal 3D-printer FDM filament layer lines!
//
// Usage: node art/make-pf-sprites.mjs

import { writeFileSync, mkdirSync } from "node:fs";
import { deflateSync, crc32 } from "node:zlib";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const SPRITES = join(ROOT, "mods", "pf-factory", "sprites");
const BG = join(ROOT, "backgrounds");
mkdirSync(SPRITES, { recursive: true });
mkdirSync(BG, { recursive: true });

const clamp = (v, lo = 0, hi = 255) => Math.max(lo, Math.min(hi, Math.round(v)));
const hex = (s) => [parseInt(s.slice(1, 3), 16), parseInt(s.slice(3, 5), 16), parseInt(s.slice(5, 7), 16)];
const fract = (x) => x - Math.floor(x);
function hash(x, y) {
  let n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453123;
  return fract(n);
}

function writePng(path, w, h, rgbaAt, hasAlpha = true) {
  const bpp = hasAlpha ? 4 : 3;
  const rows = Buffer.alloc((w * bpp + 1) * h);
  for (let y = 0; y < h; y++) {
    const base = y * (w * bpp + 1);
    rows[base] = 0;
    for (let x = 0; x < w; x++) {
      const c = rgbaAt(x, y);
      const o = base + 1 + x * bpp;
      rows[o] = clamp(c[0]);
      rows[o + 1] = clamp(c[1]);
      rows[o + 2] = clamp(c[2]);
      if (hasAlpha) rows[o + 3] = clamp(c[3]);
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
  ihdr[8] = 8; ihdr[9] = hasAlpha ? 6 : 2;
  writeFileSync(path, Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr), chunk("IDAT", deflateSync(rows, { level: 9 })), chunk("IEND", Buffer.alloc(0)),
  ]));
}

// Isometric 3D-printed PLA crate ray-caster on a 144x144 canvas.
// Box in 3D space: x in [-1, 1], y in [-1, 1], z in [0, 1.35] (vertical up).
// Orthographic isometric projection:
//   sx = cx + (x - y) * S * cos30
//   sy = cy + (x + y) * S * sin30 - z * S
function renderCrate(outName, baseHex, accentHex) {
  const W = 144, H = 144;
  const base = hex(baseHex);
  const accent = hex(accentHex);
  const cx = W * 0.5, cy = H * 0.62;
  const S = 38;
  const cos30 = 0.8660254, sin30 = 0.5;
  const HZ = 1.32; // crate height

  // Inverse solve for each of the 3 visible faces:
  // Top face (z = HZ):
  //   u = (sx - cx) / (S * cos30) = x - y
  //   v = (sy - cy + HZ * S) / (S * sin30) = x + y
  //   => x = (u + v) / 2, y = (v - u) / 2
  // Right-front face (x = 1):
  //   y = 1 - (sx - cx) / (S * cos30)
  //   z = (cy + (1 + y) * S * sin30 - sy) / S
  // Left-front face (y = 1):
  //   x = 1 + (sx - cx) / (S * cos30)
  //   z = (cy + (x + 1) * S * sin30 - sy) / S

  function sample(sx, sy) {
    // 1. Check Top face (z = HZ)
    const uT = (sx - cx) / (S * cos30);
    const vT = (sy - cy + HZ * S) / (S * sin30);
    const xT = 0.5 * (uT + vT);
    const yT = 0.5 * (vT - uT);
    if (xT >= -1 && xT <= 1 && yT >= -1 && yT <= 1) {
      // Chamfered rim + recessed lid pocket + subtle concentric top-layer print lines
      const edge = Math.min(1 - Math.abs(xT), 1 - Math.abs(yT));
      const inPocket = edge > 0.16 && edge < 0.88;
      // 45-degree rectilinear top infill print lines!
      const infill = Math.sin((xT + yT) * 28.0) * 0.032;
      // Molded corner latch ribs
      const corner = Math.abs(xT) > 0.72 && Math.abs(yT) > 0.72;
      let shade = 1.14 + infill;
      if (edge < 0.08) shade += 0.12; // crisp top bevel catch light
      else if (edge >= 0.14 && edge < 0.21) shade -= 0.16; // recessed lid groove
      else if (inPocket) shade -= 0.04;
      if (corner) shade += 0.06;
      // Subtle center tape/rib accent stripe across top
      const onStripe = Math.abs(xT) < 0.18 && Math.abs(yT) < 0.78;
      const col = onStripe ? accent : base;
      const grain = (hash(sx, sy) - 0.5) * 6;
      return [col[0] * shade + grain, col[1] * shade + grain, col[2] * shade + grain, 255];
    }

    // 2. Check Left-front face (y = 1, facing camera-left, lit by warm key light)
    const xL = 1 + (sx - cx) / (S * cos30);
    const zL = (cy + (xL + 1) * S * sin30 - sy) / S;
    if (xL >= -1 && xL <= 1 && zL >= 0 && zL <= HZ) {
      // Horizontal FDM 3D-printer layer lines along Z!
      const layerWave = Math.sin(zL * 48.0);
      const fdm = layerWave * 0.045;
      // Recessed industrial side panel + diagonal bracing rib + corner pillar
      const borderX = 1 - Math.abs(xL);
      const borderZ = Math.min(zL, HZ - zL);
      const recessed = borderX > 0.19 && borderZ > 0.18;
      const handleSlot = Math.abs(xL) < 0.34 && zL > HZ - 0.34 && zL < HZ - 0.21;
      const rib = Math.abs(xL) < 0.08 && recessed;
      let shade = 0.88 + fdm;
      if (borderZ < 0.07 && zL > HZ * 0.5) shade += 0.10; // top edge specular
      if (borderX < 0.06 && xL > 0.5) shade += 0.08;      // center vertical ridge
      if (zL < 0.10) shade *= 0.82;                       // floor ambient occlusion
      if (recessed && !rib) shade -= 0.09;
      if (handleSlot) shade -= 0.34;                      // dark molded finger grip slot
      const col = handleSlot ? [28, 28, 32] : base;
      const grain = (hash(sx, sy) - 0.5) * 6;
      return [col[0] * shade + grain, col[1] * shade + grain, col[2] * shade + grain, 255];
    }

    // 3. Check Right-front face (x = 1, shadow side with cool rim fill)
    const yR = 1 - (sx - cx) / (S * cos30);
    const zR = (cy + (1 + yR) * S * sin30 - sy) / S;
    if (yR >= -1 && yR <= 1 && zR >= 0 && zR <= HZ) {
      const layerWave = Math.sin(zR * 48.0);
      const fdm = layerWave * 0.042;
      const borderY = 1 - Math.abs(yR);
      const borderZ = Math.min(zR, HZ - zR);
      const recessed = borderY > 0.19 && borderZ > 0.18;
      // Molded white/cream 3D-printed badge pocket on right side
      const labelBox = Math.abs(yR) < 0.45 && zR > 0.42 && zR < 0.92;
      let shade = 0.64 + fdm;
      if (borderZ < 0.07 && zR > HZ * 0.5) shade += 0.08;
      if (borderY < 0.06 && yR > 0.5) shade -= 0.06;
      if (zR < 0.10) shade *= 0.78;
      if (recessed) shade -= 0.07;
      const col = labelBox ? accent : base;
      const mult = labelBox ? 0.84 + fdm * 0.6 : shade;
      const grain = (hash(sx, sy) - 0.5) * 5;
      return [col[0] * mult + grain, col[1] * mult + grain, col[2] * mult + grain, 255];
    }

    return [0, 0, 0, 0];
  }

  // 2x2 supersampling for razor-clean anti-aliased isometric edges!
  writePng(join(SPRITES, outName), W, H, (x, y) => {
    let r = 0, g = 0, b = 0, a = 0;
    for (const dy of [0.25, 0.75]) {
      for (const dx of [0.25, 0.75]) {
        const s = sample(x + dx, y + dy);
        r += s[0] * (s[3] / 255);
        g += s[1] * (s[3] / 255);
        b += s[2] * (s[3] / 255);
        a += s[3];
      }
    }
    const alpha = a / 4;
    if (alpha < 1) return [0, 0, 0, 0];
    const k = 255 / a;
    return [r * k, g * k, b * k, alpha];
  });
  console.log(`wrote mods/pf-factory/sprites/${outName}`);
}

// Soft isometric contact/lifted shadow sprite
function renderShadow() {
  const W = 144, H = 72;
  const cx = W * 0.5, cy = H * 0.5;
  writePng(join(SPRITES, "crate-shadow.png"), W, H, (x, y) => {
    const nx = (x - cx) / 56;
    const ny = (y - cy) / 26;
    const d = Math.hypot(nx, ny);
    const a = Math.max(0, 1 - d) ** 1.75 * 145;
    return [8, 10, 14, a];
  });
  console.log("wrote mods/pf-factory/sprites/crate-shadow.png");
}

// Matte dark CRT/industrial terminal screen glass with subtle vignette + whisper scanlines
function renderCrtScreen() {
  const W = 1920, H = 1200;
  const base = [16, 21, 20]; // deep phosphor-charcoal #101514
  writePng(join(BG, "pf-crt-screen.png"), W, H, (x, y) => {
    const ux = x / W, uy = y / H;
    const dx = (ux - 0.5) * 2, dy = (uy - 0.5) * 2;
    const r2 = dx * dx * 0.85 + dy * dy;
    // Soft curved-glass CRT corner vignette
    const vig = 1 - Math.min(0.42, r2 * 0.24);
    // Whisper-subtle horizontal phosphor scanlines (every 3px)
    const scan = (y % 3 === 0) ? -2.2 : 0.7;
    // Faint warm overhead studio glass sheen from upper-left
    const sheen = Math.max(0, 1 - Math.hypot((ux - 0.18) * 1.4, (uy - 0.12) * 1.8)) ** 2 * 10;
    const n = (hash(x, y) - 0.5) * 2.2;
    return [
      base[0] * vig + scan + sheen * 0.85 + n,
      base[1] * vig + scan + sheen * 1.0 + n,
      base[2] * vig + scan + sheen * 0.92 + n,
    ];
  }, false);
  console.log("wrote backgrounds/pf-crt-screen.png");
}

// Warm matte bone/cream 3D-printed PLA texture with fine horizontal FDM layer lines
function renderPlaBezel() {
  const W = 1280, H = 256;
  const base = [212, 204, 188]; // warm retro-industrial PLA #d4ccbc
  writePng(join(BG, "pf-pla-bezel.png"), W, H, (x, y) => {
    const ux = x / W, uy = y / H;
    // Authentic horizontal FDM layer ridges every 3px
    const layer = Math.sin(y * 2.094) * 3.8;
    // Gentle top-to-bottom curvature shading
    const curve = (0.5 - uy) * 10 + (0.5 - ux) * 4;
    const grain = (hash(x, y) - 0.5) * 4.5;
    return [base[0] + layer + curve + grain, base[1] + layer + curve + grain, base[2] + layer + curve + grain];
  }, false);
  console.log("wrote backgrounds/pf-pla-bezel.png");
}

// Six distinct 3D-printed PLA filament crate colors
renderCrate("crate-orange.png", "#e36c2d", "#f4dfc4"); // Prusa Orange PLA
renderCrate("crate-teal.png", "#2d9c96", "#d8f0ee");   // Matte Teal PLA
renderCrate("crate-sage.png", "#5e9952", "#e2f2dc");   // Sage / Mint PLA
renderCrate("crate-cobalt.png", "#3b76c4", "#dce8f8"); // Cobalt Blue PLA
renderCrate("crate-amber.png", "#d99b26", "#faf0d2");  // Silk Amber PLA
renderCrate("crate-crimson.png", "#cc3535", "#f8dddd");// Hazard Red PLA
renderCrate("crate-slate.png", "#68707a", "#dfe4ea");  // Matte Charcoal PLA
renderShadow();
renderCrtScreen();
renderPlaBezel();
