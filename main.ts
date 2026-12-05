// The World in One Day - Friday 4 December 2026.
// A program that draws a one-page newspaper front page summing up
// the world's news of Friday 4 December 2026 and writes it to
// /output/entry.png. Node 22, standard library only: no network,
// no fonts, no packages. It draws every letter itself with the
// 5x7 bitmap font below, encodes the PNG by hand (zlib + CRC32),
// and writes exactly the same bytes on every run.
//
// Stories (all reported on 4 Dec 2026, from Reuters / AP):
// - Kyiv: Russian ballistic missiles hit the capital on Friday
//   evening, killing 2 and wounding at least 11.
// - Sarov, Russia: blast at the main nuclear arms research
//   centre kills 5; officials say no radiation leaked.
// - Papua, Indonesia: death toll in unrest rises to 62.
// - Gaza: a stabilisation force could enter in 30-60 days, the
//   Board of Peace chief tells AP.
// - Venezuela: Edmundo Gonzalez returns home from exile in Spain.
// - North Korea: Kim Jong Un returns home from a state visit
//   to China.
// - California / Tijuana: storm kills at least 3, with mud,
//   water rescues and a closed border crossing.
//
// Local test:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts

import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";

const W = 1024;
const H = 1024;
const PAPER: [number, number, number] = [247, 242, 231];
const INK: [number, number, number] = [17, 17, 17];
const NAVY: [number, number, number] = [15, 42, 68];
const RED: [number, number, number] = [178, 34, 34];
const TEAL: [number, number, number] = [0, 110, 110];
const GOLD: [number, number, number] = [201, 162, 39];
const GREY: [number, number, number] = [90, 90, 90];
const WHITE: [number, number, number] = [255, 255, 255];
const CARD: [number, number, number] = [255, 255, 255];

type RGB = [number, number, number];

// ---- PNG encoding (hand-rolled, stdlib only) ----
const CRC_TABLE = (() => {
  const t = new Int32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    t[n] = c;
  }
  return t;
})();
function crc32(buf: Buffer): number {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  data.copy(out, 8);
  out.writeUInt32BE(crc32(Buffer.concat([Buffer.from(type, "ascii"), data])), 8 + data.length);
  return out;
}
function encodePng(rgb: Uint8Array, width: number, height: number): Buffer {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // colour type RGB
  const raw = Buffer.alloc(height * (1 + width * 3));
  for (let y = 0; y < height; y++) {
    raw[y * (1 + width * 3)] = 0; // filter: none
    raw.set(rgb.subarray(y * width * 3, (y + 1) * width * 3), y * (1 + width * 3) + 1);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

// ---- Canvas ----
class Canvas {
  buf = new Uint8Array(W * H * 3);
  constructor() {
    for (let i = 0; i < W * H; i++) {
      this.buf[i * 3] = PAPER[0];
      this.buf[i * 3 + 1] = PAPER[1];
      this.buf[i * 3 + 2] = PAPER[2];
    }
  }
  px(x: number, y: number, c: RGB) {
    if (x < 0 || y < 0 || x >= W || y >= H) return;
    const i = (y * W + x) * 3;
    this.buf[i] = c[0];
    this.buf[i + 1] = c[1];
    this.buf[i + 2] = c[2];
  }
  rect(x: number, y: number, w: number, h: number, c: RGB) {
    for (let yy = y; yy < y + h; yy++)
      for (let xx = x; xx < x + w; xx++) this.px(xx, yy, c);
  }
  outline(x: number, y: number, w: number, h: number, c: RGB, t = 2) {
    this.rect(x, y, w, t, c);
    this.rect(x, y + h - t, w, t, c);
    this.rect(x, y, t, h, c);
    this.rect(x + w - t, y, t, h, c);
  }
  ellipse(cx: number, cy: number, rx: number, ry: number, c: RGB) {
    for (let yy = cy - ry; yy <= cy + ry; yy++) {
      const dy = (yy - cy) / ry;
      const dx = Math.sqrt(Math.max(0, 1 - dy * dy)) * rx;
      for (let xx = Math.ceil(cx - dx); xx <= Math.floor(cx + dx); xx++) this.px(xx, yy, c);
    }
  }
  ring(cx: number, cy: number, rx: number, ry: number, c: RGB, t = 3) {
    for (let yy = cy - ry - t; yy <= cy + ry + t; yy++) {
      for (let xx = cx - rx - t; xx <= cx + rx + t; xx++) {
        const v = ((xx - cx) / rx) ** 2 + ((yy - cy) / ry) ** 2;
        if (v >= 0.72 && v <= 1.28) this.px(xx, yy, c);
      }
    }
  }
  line(x0: number, y0: number, x1: number, y1: number, c: RGB, t = 3) {
    const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= steps; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / steps);
      const y = Math.round(y0 + ((y1 - y0) * i) / steps);
      this.rect(x - Math.floor(t / 2), y - Math.floor(t / 2), t, t, c);
    }
  }
  polygon(pts: Array<[number, number]>, c: RGB) {
    let minY = Infinity;
    let maxY = -Infinity;
    for (const [, y] of pts) {
      minY = Math.min(minY, y);
      maxY = Math.max(maxY, y);
    }
    for (let y = Math.ceil(minY); y <= Math.floor(maxY); y++) {
      const xs: number[] = [];
      for (let i = 0; i < pts.length; i++) {
        const [x0, y0] = pts[i]!;
        const [x1, y1] = pts[(i + 1) % pts.length]!;
        if ((y0 <= y && y1 > y) || (y1 <= y && y0 > y)) {
          xs.push(x0 + ((y - y0) * (x1 - x0)) / (y1 - y0));
        }
      }
      xs.sort((a, b) => a - b);
      for (let k = 0; k + 1 < xs.length; k += 2) {
        for (let x = Math.ceil(xs[k]!); x <= Math.floor(xs[k + 1]!); x++) this.px(x, y, c);
      }
    }
  }
  burst(cx: number, cy: number, r1: number, r2: number, c: RGB) {
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < 24; i++) {
      const r = i % 2 === 0 ? r1 : r2;
      const a = (Math.PI * i) / 12;
      pts.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
    }
    this.polygon(pts, c);
  }
}

// ---- 5x7 bitmap font (uppercase, digits, punctuation) ----
const FONT: Record<string, string[]> = {
  A: ["01110", "10001", "10001", "11111", "10001", "10001", "10001"],
  B: ["11110", "10001", "10001", "11110", "10001", "10001", "11110"],
  C: ["01110", "10001", "10000", "10000", "10000", "10001", "01110"],
  D: ["11110", "10001", "10001", "10001", "10001", "10001", "11110"],
  E: ["11111", "10000", "10000", "11110", "10000", "10000", "11111"],
  F: ["11111", "10000", "10000", "11110", "10000", "10000", "10000"],
  G: ["01110", "10001", "10000", "10111", "10001", "10001", "01111"],
  H: ["10001", "10001", "10001", "11111", "10001", "10001", "10001"],
  I: ["01110", "00100", "00100", "00100", "00100", "00100", "01110"],
  J: ["00111", "00010", "00010", "00010", "00010", "10010", "01100"],
  K: ["10001", "10010", "10100", "11000", "10100", "10010", "10001"],
  L: ["10000", "10000", "10000", "10000", "10000", "10000", "11111"],
  M: ["10001", "11011", "10101", "10101", "10001", "10001", "10001"],
  N: ["10001", "11001", "10101", "10011", "10001", "10001", "10001"],
  O: ["01110", "10001", "10001", "10001", "10001", "10001", "01110"],
  P: ["11110", "10001", "10001", "11110", "10000", "10000", "10000"],
  Q: ["01110", "10001", "10001", "10001", "10101", "10010", "01101"],
  R: ["11110", "10001", "10001", "11110", "10100", "10010", "10001"],
  S: ["01111", "10000", "10000", "01110", "00001", "00001", "11110"],
  T: ["11111", "00100", "00100", "00100", "00100", "00100", "00100"],
  U: ["10001", "10001", "10001", "10001", "10001", "10001", "01110"],
  V: ["10001", "10001", "10001", "10001", "10001", "01010", "00100"],
  W: ["10001", "10001", "10001", "10101", "10101", "11011", "10001"],
  X: ["10001", "10001", "01010", "00100", "01010", "10001", "10001"],
  Y: ["10001", "10001", "01010", "00100", "00100", "00100", "00100"],
  Z: ["11111", "00001", "00010", "00100", "01000", "10000", "11111"],
  "0": ["01110", "10001", "10011", "10101", "11001", "10001", "01110"],
  "1": ["00100", "01100", "00100", "00100", "00100", "00100", "01110"],
  "2": ["01110", "10001", "00001", "00110", "01000", "10000", "11111"],
  "3": ["11110", "00001", "00001", "01110", "00001", "00001", "11110"],
  "4": ["00010", "00110", "01010", "10010", "11111", "00010", "00010"],
  "5": ["11111", "10000", "11110", "00001", "00001", "10001", "01110"],
  "6": ["01110", "10000", "10000", "11110", "10001", "10001", "01110"],
  "7": ["11111", "00001", "00010", "00100", "01000", "01000", "01000"],
  "8": ["01110", "10001", "10001", "01110", "10001", "10001", "01110"],
  "9": ["01110", "10001", "10001", "01111", "00001", "00001", "01110"],
  " ": ["00000", "00000", "00000", "00000", "00000", "00000", "00000"],
  ".": ["00000", "00000", "00000", "00000", "00000", "01100", "01100"],
  ",": ["00000", "00000", "00000", "00000", "01100", "00100", "01000"],
  "-": ["00000", "00000", "00000", "01110", "00000", "00000", "00000"],
  ":": ["00000", "01100", "01100", "00000", "01100", "01100", "00000"],
  "/": ["00001", "00010", "00010", "00100", "01000", "01000", "10000"],
  "'": ["00100", "00100", "01000", "00000", "00000", "00000", "00000"],
  "(": ["00010", "00100", "01000", "01000", "01000", "00100", "00010"],
  ")": ["01000", "00100", "00010", "00010", "00010", "00100", "01000"],
};

function textWidth(text: string, scale: number): number {
  return text.length * 6 * scale - scale;
}
function drawText(cv: Canvas, x: number, y: number, text: string, scale: number, c: RGB) {
  const up = text.toUpperCase();
  let cx = x;
  for (const ch of up) {
    const glyph = FONT[ch] ?? FONT[" "]!;
    for (let row = 0; row < 7; row++) {
      for (let col = 0; col < 5; col++) {
        if (glyph[row]![col] === "1") {
          cv.rect(cx + col * scale, y + row * scale, scale, scale, c);
        }
      }
    }
    cx += 6 * scale;
  }
}
function wrapText(text: string, scale: number, maxW: number): string[] {
  const words = text.split(" ");
  const lines: string[] = [];
  let cur = "";
  for (const w of words) {
    const trial = cur ? cur + " " + w : w;
    if (textWidth(trial, scale) <= maxW) cur = trial;
    else {
      if (cur) lines.push(cur);
      cur = w;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}
function textBlock(cv: Canvas, x: number, y: number, text: string, scale: number, c: RGB, maxW: number): number {
  const lh = Math.round(7 * scale * 1.35);
  let yy = y;
  for (const line of wrapText(text, scale, maxW)) {
    drawText(cv, x, yy, line, scale, c);
    yy += lh;
  }
  return yy;
}

// ---- layout: the front page ----
const cv = new Canvas();

// Masthead
cv.rect(0, 0, W, 148, NAVY);
drawText(cv, 32, 28, "THE WORLD IN ONE DAY", 8, WHITE);
drawText(cv, 32, 102, "FRIDAY, 4 DECEMBER 2026", 4, GOLD);
drawText(cv, 640, 112, "WORLD NEWS - ONE IMAGE", 2, WHITE);
cv.rect(0, 148, W, 8, RED);

// Lead story: Kyiv
cv.rect(24, 176, 976, 264, CARD);
cv.outline(24, 176, 976, 264, INK, 2);
cv.rect(40, 192, 320, 232, [30, 58, 86]);
const buildings: Array<[number, number, number]> = [
  [56, 44, 150], [112, 36, 200], [160, 48, 120], [220, 40, 180], [272, 44, 140], [318, 28, 90],
];
for (const [bx, bw, bh] of buildings) {
  cv.rect(bx, 424 - bh, bw, bh, [16, 32, 52]);
  for (let wy = 424 - bh + 12; wy < 414; wy += 26)
    for (let wx = bx + 8; wx < bx + bw - 6; wx += 16) cv.rect(wx, wy, 6, 8, [255, 214, 90]);
}
cv.burst(300, 250, 46, 18, [255, 176, 32]);
cv.burst(300, 250, 26, 10, [255, 240, 180]);
drawText(cv, 48, 200, "UKRAINE", 3, WHITE);
drawText(cv, 380, 192, "KYIV HIT AGAIN", 6, RED);
let ly = textBlock(cv, 380, 242, "Russian missiles strike the capital", 4, INK, 600);
ly = textBlock(cv, 380, ly + 8, "Two killed and at least 11 wounded, officials say, as missiles hit homes and cars.", 3, INK, 600);
cv.rect(380, ly + 2, 600, 4, GOLD);
drawText(cv, 380, ly + 10, "REUTERS - MAYOR VITALI KLITSCHKO", 2, GREY);

// Six story cards, 3 across x 2 rows
type Card = [string, string, string, RGB, string];
const cards: Card[] = [
  ["SAROV, RUSSIA", "BLAST AT NUCLEAR CENTRE KILLS 5", "Blast at Russia's main nuclear arms centre. No radiation leaked.", RED, "atom"],
  ["PAPUA, INDONESIA", "UNREST TOLL RISES TO 62", "Death toll climbs after days of unrest in Papua.", TEAL, "mountain"],
  ["GAZA", "PEACE FORCE DUE IN 30-60 DAYS", "A stabilisation force may enter Gaza in 30-60 days.", NAVY, "dove"],
  ["VENEZUELA", "GONZALEZ RETURNS HOME", "Edmundo Gonzalez returns home from exile in Spain.", [201, 140, 0], "plane"],
  ["NORTH KOREA", "KIM RETURNS HOME FROM CHINA", "Kim Jong Un is back home after a state visit to China.", [90, 60, 140], "flag"],
  ["CALIFORNIA-MEXICO", "STORM KILLS AT LEAST 3", "Mud and water rescues as a storm hits California and Tijuana.", [0, 90, 160], "rain"],
];
const cw = 312;
const ch = 252;
const gx = 20;
const gy = 16;
const x0 = 24;
const y0 = 458;
for (let i = 0; i < cards.length; i++) {
  const [kicker, head, body, color, icon] = cards[i]!;
  const x = x0 + (i % 3) * (cw + gx);
  const y = y0 + Math.floor(i / 3) * (ch + gy);
  cv.rect(x, y, cw, ch, CARD);
  cv.outline(x, y, cw, ch, INK, 2);
  cv.rect(x, y, cw, 8, color);
  cv.ellipse(x + 46, y + 54, 30, 30, color);
  if (icon === "atom") {
    cv.ellipse(x + 46, y + 54, 6, 6, WHITE);
    cv.ring(x + 46, y + 54, 22, 22, WHITE, 3);
  } else if (icon === "mountain") {
    cv.polygon([[x + 28, y + 72], [x + 46, y + 38], [x + 64, y + 72]], WHITE);
  } else if (icon === "dove") {
    cv.ellipse(x + 30, y + 48, 16, 11, WHITE);
    cv.polygon([[x + 58, y + 48], [x + 72, y + 42], [x + 60, y + 56]], WHITE);
  } else if (icon === "plane") {
    cv.polygon([[x + 26, y + 56], [x + 70, y + 44], [x + 70, y + 56], [x + 48, y + 62]], WHITE);
  } else if (icon === "flag") {
    cv.rect(x + 44, y + 34, 4, 40, WHITE);
    cv.polygon([[x + 48, y + 34], [x + 68, y + 42], [x + 48, y + 50]], WHITE);
  } else if (icon === "rain") {
    cv.ellipse(x + 36, y + 48, 12, 9, WHITE);
    cv.ellipse(x + 52, y + 48, 12, 9, WHITE);
    for (const rx of [34, 46, 58]) cv.line(x + rx, y + 66, x + rx - 4, y + 76, WHITE, 3);
  }
  drawText(cv, x + 88, y + 38, kicker, 2, color);
  const hy = textBlock(cv, x + 16, y + 96, head, 3, INK, cw - 32);
  textBlock(cv, x + 16, hy + 8, body, 2, INK, cw - 32);
}

// Footer
cv.rect(24, 992, 976, 2, GREY);
drawText(cv, 24, 1000, "SOURCES: REUTERS, AP - EVENTS OF FRIDAY 4 DECEMBER 2026", 2, GREY);
drawText(cv, 700, 1000, "THE WORLD IN ONE DAY", 2, GREY);

// ---- write it out ----
const outDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";
mkdirSync(outDir, { recursive: true });
const png = encodePng(cv.buf, W, H);
const target = join(outDir, "entry.png");
writeFileSync(target, png);
console.log(`wrote ${target}: ${png.length} bytes, ${W}x${H} PNG`);
if (png.length > 1048576) {
  console.error("entry.png is over the 1 MiB gate limit");
  process.exit(1);
}
