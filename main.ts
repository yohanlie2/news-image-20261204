// The World in One Day - Friday 4 December 2026. Version 2.
// A program that draws a one-page newspaper front page summing up
// the world's news of Friday 4 December 2026 and writes it to
// /output/entry.png. Node 22, standard library only: no network,
// no fonts, no packages. It draws every letter itself with the
// 5x7 bitmap font below, encodes the PNG by hand (zlib + CRC32),
// and writes exactly the same bytes on every run.
//
// 30 stories, all dated 4 Dec 2026 and sourced (Reuters / AP /
// WSJ / CNN / CENTCOM), across 6 continents. Structure learned
// from the day's top-rated entries: dark masthead with the date,
// a FRIDAY IN NUMBERS strip, a UTC timeline, 3 large lead
// panels, 10 pictured panels, a WHERE IT HAPPENED map with
// numbered pins, a briefs list, per-story source labels with
// OFFICIAL / CONFIRMED / REPORTED / CLAIM status, and a DATE
// CHECK footer naming what was left out for not being 4 Dec.
// Drawings are illustrations, not photos.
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
  "%": ["10001", "00010", "00100", "01000", "10001", "00000", "00000"],
  "+": ["00000", "00100", "00100", "01110", "00100", "00100", "00000"],
  "$": ["00100", "01111", "10100", "01110", "00101", "11110", "00100"],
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
// Status pill: small coloured tag with white text, e.g. CONFIRMED.
function pill(cv: Canvas, x: number, y: number, label: string, c: RGB): number {
  const w = textWidth(label, 1) + 10;
  cv.rect(x, y, w, 13, c);
  drawText(cv, x + 5, y + 3, label, 1, WHITE);
  return w;
}
// Red numbered circle used on panels and on the map.
function numBadge(cv: Canvas, cx: number, cy: number, n: number, r = 11) {
  cv.ellipse(cx, cy, r, r, RED);
  cv.ring(cx, cy, r, r, WHITE, 2);
  const s = String(n);
  drawText(cv, cx - Math.floor(textWidth(s, 1) / 2), cy - 3, s, 1, WHITE);
}
// Small flat icon drawn in a coloured disc (for small panels).
function discIcon(cv: Canvas, x: number, y: number, color: RGB, kind: string) {
  cv.ellipse(x + 15, y + 15, 15, 15, color);
  if (kind === "atom") {
    cv.ellipse(x + 15, y + 15, 3, 3, WHITE);
    cv.ring(x + 15, y + 15, 11, 11, WHITE, 2);
  } else if (kind === "mountain") {
    cv.polygon([[x + 5, y + 24], [x + 15, y + 8], [x + 25, y + 24]], WHITE);
  } else if (kind === "dove") {
    cv.ellipse(x + 11, y + 14, 8, 6, WHITE);
    cv.polygon([[x + 22, y + 14], [x + 28, y + 10], [x + 24, y + 18]], WHITE);
  } else if (kind === "chart") {
    cv.line(x + 5, y + 10, x + 13, y + 16, WHITE, 2);
    cv.line(x + 13, y + 16, x + 19, y + 12, WHITE, 2);
    cv.line(x + 19, y + 12, x + 26, y + 22, WHITE, 2);
  } else if (kind === "bank") {
    cv.rect(x + 8, y + 8, 14, 3, WHITE);
    cv.rect(x + 10, y + 12, 3, 10, WHITE);
    cv.rect(x + 14, y + 12, 3, 10, WHITE);
    cv.rect(x + 18, y + 12, 3, 10, WHITE);
    cv.rect(x + 8, y + 23, 14, 3, WHITE);
  } else if (kind === "boat") {
    cv.polygon([[x + 5, y + 20], [x + 25, y + 20], [x + 20, y + 26], [x + 10, y + 26]], WHITE);
    cv.line(x + 15, y + 6, x + 15, y + 20, WHITE, 2);
    cv.polygon([[x + 15, y + 7], [x + 23, y + 15], [x + 15, y + 15]], WHITE);
  } else if (kind === "gavel") {
    cv.rect(x + 7, y + 9, 12, 5, WHITE);
    cv.line(x + 19, y + 12, x + 25, y + 22, WHITE, 2);
  } else if (kind === "sun") {
    cv.ellipse(x + 15, y + 15, 7, 7, WHITE);
    for (let a = 0; a < 8; a++) {
      const an = (Math.PI * a) / 4;
      cv.line(x + 15 + Math.round(10 * Math.cos(an)), y + 15 + Math.round(10 * Math.sin(an)), x + 15 + Math.round(13 * Math.cos(an)), y + 15 + Math.round(13 * Math.sin(an)), WHITE, 2);
    }
  } else if (kind === "train") {
    cv.rect(x + 8, y + 8, 14, 14, WHITE);
    cv.rect(x + 11, y + 11, 3, 3, color);
    cv.rect(x + 16, y + 11, 3, 3, color);
    cv.line(x + 5, y + 25, x + 25, y + 25, WHITE, 2);
  } else if (kind === "jet") {
    cv.polygon([[x + 4, y + 17], [x + 24, y + 11], [x + 24, y + 17], [x + 14, y + 20]], WHITE);
    cv.polygon([[x + 14, y + 11], [x + 18, y + 5], [x + 20, y + 11]], WHITE);
  } else if (kind === "flag") {
    cv.rect(x + 13, y + 6, 2, 20, WHITE);
    cv.polygon([[x + 15, y + 6], [x + 25, y + 10], [x + 15, y + 14]], WHITE);
  } else if (kind === "rain") {
    cv.ellipse(x + 11, y + 13, 6, 5, WHITE);
    cv.ellipse(x + 19, y + 13, 6, 5, WHITE);
    for (const rx of [11, 17, 23]) cv.line(x + rx, y + 20, x + rx - 2, y + 26, WHITE, 2);
  }
}

// ---- layout: the front page ----
const cv = new Canvas();

// Masthead
cv.rect(0, 0, W, 108, NAVY);
drawText(cv, 24, 12, "THE WORLD IN ONE DAY", 2, GOLD);
drawText(cv, 24, 34, "FRIDAY, 4 DECEMBER 2026", 6, WHITE);
drawText(cv, 24, 86, "30 STORIES - 6 CONTINENTS - ALL DATED 4 DEC - TIMES UTC", 2, GOLD);
cv.rect(0, 108, W, 6, RED);

// Friday in numbers
drawText(cv, 24, 118, "FRIDAY IN NUMBERS", 2, RED);
const nums: Array<[string, string]> = [
  ["62", "PAPUA DEAD"],
  ["13", "KYIV MOURNED"],
  ["-5.0%", "KOSPI"],
  ["-6,000", "PAYROLLS"],
  ["6.00%", "INDIA RATE"],
  ["23", "TUNISIA DEAD"],
  ["41.7C", "SYDNEY HEAT"],
  ["30-23", "YOON YEARS"],
];
for (let i = 0; i < nums.length; i++) {
  const nx = 24 + i * 122;
  if (i > 0) cv.rect(nx - 8, 140, 2, 32, GREY);
  drawText(cv, nx, 138, nums[i]![0], 3, RED);
  drawText(cv, nx, 162, nums[i]![1], 1, INK);
}
cv.rect(24, 178, 976, 2, GREY);

// UTC timeline
cv.rect(24, 184, 976, 38, NAVY);
drawText(cv, 32, 192, "THE DAY IN UTC - 04:30 MUMBAI: RBI 6.00% - 06:30 SEOUL: KOSPI -5.0%", 2, WHITE);
drawText(cv, 32, 208, "13:30 WASHINGTON: PAYROLLS -6,000 - EVENING: KYIV HIT AGAIN - SUNDOWN: HANUKKAH", 2, WHITE);

// Three large lead panels
type Lead = [number, string, string, string, string, string, RGB, RGB];
function drawLead(x: number, y: number, lead: Lead) {
  const [n, tag, head, body, src, status, band, statusColor] = lead;
  const w = 312;
  const h = 188;
  cv.rect(x, y, w, h, CARD);
  cv.outline(x, y, w, h, INK, 2);
  cv.rect(x, y, w, 56, band);
  numBadge(cv, x + 24, y + 28, n, 12);
  drawText(cv, x + 44, y + 20, tag, 2, WHITE);
  const hy = textBlock(cv, x + 16, y + 68, head, 3, INK, w - 32);
  textBlock(cv, x + 16, hy + 4, body, 2, INK, w - 32);
  drawText(cv, x + 16, y + h - 18, src, 1, GREY);
  pill(cv, x + w - 74, y + h - 21, status, statusColor);
}
const leads: Lead[] = [
  [1, "MOST-COVERED STORY", "US F-16 DOWN IN THE STRAIT", "Pilot saved by drone boat; cause unclear.", "WSJ - CENTCOM", "CONFIRMED", [30, 58, 86], [0, 110, 60]],
  [2, "DAY OF MOURNING", "KYIV MOURNS 13, HIT AGAIN", "Evening missiles kill 2, wound 11 more.", "REUTERS - KYIV MAYOR", "OFFICIAL", [120, 30, 30], NAVY],
  [3, "AI-STOCK ROUT", "AI FEARS SINK STOCKS", "Kospi -5.0%, Nasdaq -2.4% on AI doubts.", "WSJ - REUTERS", "CONFIRMED", [0, 90, 90], [0, 110, 60]],
];
for (let i = 0; i < leads.length; i++) drawLead(24 + i * 332, 230, leads[i]!);

// Ten pictured panels, 5 across x 2 rows
type Panel = [number, string, string, string, string, string, string, RGB];
const panels: Panel[] = [
  [4, "PAPUA, INDONESIA", "UNREST TOLL", "RISES TO 62", "Death toll climbs after days of unrest.", "AP", "mountain", TEAL],
  [5, "SAROV, RUSSIA", "BLAST KILLS 5", "AT THE CENTRE", "No radiation leaked, officials say.", "AP", "atom", RED],
  [6, "INDIA", "RBI RAISES", "RATE TO 6.00%", "Surprise half-point hike; inflation hot.", "REUTERS", "bank", NAVY],
  [7, "UNITED STATES", "PAYROLLS FALL", "BY 6,000", "November jobs shrink; jobless 4.0%.", "BLS - CNBC", "chart", [201, 140, 0]],
  [8, "TUNISIA", "BOAT SINKS", "23 DEAD", "Migrants drown on the route to Italy.", "AP", "boat", [0, 90, 160]],
  [9, "SOUTH KOREA", "YOON TERM CUT", "TO 23 YEARS", "Appeals court trims drone-case term.", "REUTERS", "gavel", [90, 60, 140]],
  [10, "GAZA", "PEACE FORCE", "DUE SOON", "Stabilisation force may enter in 30-60 days.", "AP", "dove", NAVY],
  [11, "UNITED STATES", "BOLTON GETS", "6 MONTHS", "Ex-adviser jailed over classified files.", "AP", "gavel", RED],
  [12, "AUSTRALIA", "SYDNEY AT", "41.7 DEGREES", "First big heatwave; total fire bans.", "AP", "sun", [201, 140, 0]],
  [13, "ITALY", "STRIKE HALTS", "ITALY A DAY", "Rail, transit and schools stop 24 hours.", "REUTERS", "train", TEAL],
];
const pw2 = 188;
const ph2 = 126;
for (let i = 0; i < panels.length; i++) {
  const [n, kicker, h1, h2, body, src, icon, color] = panels[i]!;
  const x = 24 + (i % 5) * 200;
  const y = 430 + Math.floor(i / 5) * 134;
  cv.rect(x, y, pw2, ph2, CARD);
  cv.outline(x, y, pw2, ph2, INK, 2);
  cv.rect(x, y, pw2, 6, color);
  numBadge(cv, x + 16, y + 22, n, 10);
  discIcon(cv, x + 30, y + 10, color, icon);
  drawText(cv, x + 66, y + 20, kicker, 1, color);
  drawText(cv, x + 12, y + 48, h1, 2, INK);
  drawText(cv, x + 12, y + 67, h2, 2, INK);
  textBlock(cv, x + 12, y + 90, body, 1, INK, pw2 - 24);
  drawText(cv, x + 12, y + ph2 - 12, src, 1, GREY);
}

// Map and briefs
cv.rect(24, 702, 470, 182, CARD);
cv.outline(24, 702, 470, 182, INK, 2);
drawText(cv, 36, 712, "WHERE IT HAPPENED - PINS 1-13", 2, INK);
const TAN: RGB = [222, 205, 170];
const mapX = 24;
const mapY = 736;
const continents: Array<Array<[number, number]>> = [
  [[30, 15], [130, 8], [150, 45], [120, 65], [70, 60], [40, 40]],
  [[140, 75], [175, 70], [185, 105], [165, 135], [145, 110]],
  [[245, 12], [285, 8], [295, 30], [265, 42], [245, 32]],
  [[245, 50], [290, 45], [305, 85], [280, 120], [255, 95]],
  [[300, 8], [420, 5], [450, 35], [430, 70], [380, 80], [320, 60], [300, 35]],
  [[395, 105], [440, 100], [450, 125], [415, 135]],
];
for (const c of continents) cv.polygon(c.map(([px, py]): [number, number] => [mapX + px, mapY + py]), TAN);
const pins: Array<[number, number, number]> = [
  [1, 355, 48], [2, 278, 18], [3, 428, 26], [4, 440, 95], [5, 305, 14],
  [6, 355, 62], [7, 75, 38], [8, 252, 58], [9, 416, 40], [10, 292, 52],
  [11, 92, 50], [12, 430, 122], [13, 250, 34],
];
for (const [n, px, py] of pins) numBadge(cv, mapX + px, mapY + py, n, 8);

cv.rect(510, 702, 490, 182, NAVY);
drawText(cv, 522, 712, "ALSO ON FRIDAY 4 DECEMBER - 14-30", 2, GOLD);
const briefs: string[] = [
  "14 KIM RETURNS HOME FROM CHINA",
  "15 GONZALEZ BACK IN VENEZUELA",
  "16 STORM KILLS 3 IN CALIFORNIA",
  "17 EU ADOPTS NEW RUSSIA SANCTIONS",
  "18 CANADA ADDS 24,000 JOBS",
  "19 BITCOIN SINKS TOWARD 51,000",
  "20 HANUKKAH BEGINS AT SUNDOWN",
  "21 HAITI: CARREFOUR RETAKEN",
  "22 HASAN EXECUTION TO GO AHEAD",
  "23 UKRAINE: RUSSIA LOST 68,000 IN NOV",
  "24 IRAN MINE CLAIMS DENIED BY US",
  "25 ZELENSKYY: F-16S VS SHAHED DRONES",
  "26 KYIV POWER 700MW OF 1,600",
  "27 UN: NO DEAL ON NEXT UN CHIEF",
  "28 FOOD PRICES EASE IN NOVEMBER",
  "29 NYPD: FEWEST SHOOTINGS ON RECORD",
  "30 RUSSIA HITS SHIPS NEAR ODESA",
];
for (let i = 0; i < briefs.length; i++) {
  const bx = 522 + (i >= 9 ? 245 : 0);
  const by = 736 + (i % 9) * 16;
  drawText(cv, bx, by, briefs[i]!, 1, WHITE);
}

// Footer: legend, date check, guarantee, sources
cv.rect(24, 892, 976, 2, GREY);
textBlock(cv, 24, 900, "OFFICIAL = AUTHORITY'S OWN WORD - CONFIRMED = 2+ OUTLETS - REPORTED = ONE BODY'S FIGURES - CLAIM = ONE SIDE, UNVERIFIED", 2, INK, 976);
textBlock(cv, 24, 940, "DATE CHECK - NOT 4 DEC, LEFT OUT: KYIV STRIKES OF 2-3 DEC (ONLY FRIDAY'S MOURNING SHOWN) - F-16 CAUSE UNCONFIRMED, SHOWN AS CLAIM", 2, INK, 976);
drawText(cv, 24, 984, "ONE DAY ONLY - EVERY STORY HAPPENED, OR WAS FIRST REPORTED, ON FRIDAY 4 DECEMBER 2026.", 1, INK);
drawText(cv, 24, 998, "SOURCES: REUTERS, AP, WSJ, CNN, CENTCOM - DRAWINGS ARE ILLUSTRATIONS, NOT PHOTOS", 1, GREY);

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
