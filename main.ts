// Deny Everything — an editorial cartoon drawn pixel by pixel.
// A golden retriever sits proudly in the middle of a sofa cushion
// that has plainly exploded, wearing the calm of a dog who saw nothing.
// Pure Node, no dependencies: shapes are rasterised by hand and the
// PNG container is encoded from scratch below.
import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";

const W = 1024, H = 1024;
const buf = new Uint8Array(W * H * 4);

type Col = [number, number, number];
const LINE: Col = [46, 27, 16];        // dark brown ink
const WALL: Col = [250, 232, 196];     // warm cream
const WALL_SH: Col = [242, 216, 172];
const FLOOR: Col = [196, 138, 90];
const FLOOR_D: Col = [170, 112, 68];
const TEAL: Col = [17, 98, 99];        // sofa
const TEAL_L: Col = [27, 128, 126];
const TEAL_D: Col = [11, 72, 76];
const RUST: Col = [199, 81, 70];       // torn cushion lining
const RUST_D: Col = [158, 52, 48];
const GOLD: Col = [238, 170, 62];      // retriever coat
const GOLD_D: Col = [201, 126, 42];    // ears / shading
const GOLD_L: Col = [250, 199, 110];
const CREAM: Col = [255, 241, 214];    // chest and muzzle
const FLUFF: Col = [255, 255, 255];
const FLUFF_SH: Col = [232, 220, 205];
const FLUFF_LINE: Col = [176, 158, 140];
const PINK: Col = [232, 130, 130];

// Deterministic PRNG so the fluff lands in the same place every run.
let seed = 20261215;
function rnd(): number {
  seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

function px(x: number, y: number, c: Col): void {
  x = Math.round(x); y = Math.round(y);
  if (x < 0 || x >= W || y < 0 || y >= H) return;
  const i = (y * W + x) * 4;
  buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2]; buf[i + 3] = 255;
}
function rect(x: number, y: number, w: number, h: number, c: Col): void {
  for (let j = Math.max(0, y); j < Math.min(H, y + h); j++)
    for (let i = Math.max(0, x); i < Math.min(W, x + w); i++) px(i, j, c);
}
function ellipse(cx: number, cy: number, rx: number, ry: number, c: Col, rot = 0): void {
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const R = Math.max(rx, ry) + 2;
  for (let y = Math.floor(cy - R); y <= cy + R; y++)
    for (let x = Math.floor(cx - R); x <= cx + R; x++) {
      const dx = x - cx, dy = y - cy;
      const u = (dx * cos + dy * sin) / rx, v = (-dx * sin + dy * cos) / ry;
      if (u * u + v * v <= 1) px(x, y, c);
    }
}
// Filled ellipse with a bold ink outline: ink first, slightly larger.
function ellO(cx: number, cy: number, rx: number, ry: number, c: Col, lw = 7, rot = 0, ink: Col = LINE): void {
  ellipse(cx, cy, rx + lw, ry + lw, ink, rot);
  ellipse(cx, cy, rx, ry, c, rot);
}
function circle(cx: number, cy: number, r: number, c: Col): void { ellipse(cx, cy, r, r, c); }

type Pt = [number, number];
function poly(pts: Pt[], c: Col): void {
  let minY = H, maxY = 0;
  for (const p of pts) { minY = Math.min(minY, p[1]); maxY = Math.max(maxY, p[1]); }
  for (let y = Math.max(0, Math.floor(minY)); y <= Math.min(H - 1, maxY); y++) {
    const xs: number[] = [];
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i], [xj, yj] = pts[j];
      if ((yi > y) !== (yj > y)) xs.push(xi + ((y - yi) / (yj - yi)) * (xj - xi));
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2)
      for (let x = Math.ceil(xs[k]); x <= xs[k + 1]; x++) px(x, y, c);
  }
}
function line(x1: number, y1: number, x2: number, y2: number, w: number, c: Col): void {
  const n = Math.max(2, Math.ceil(Math.hypot(x2 - x1, y2 - y1)));
  for (let i = 0; i <= n; i++) circle(x1 + ((x2 - x1) * i) / n, y1 + ((y2 - y1) * i) / n, w / 2, c);
}
function polyO(pts: Pt[], c: Col, lw = 7, ink: Col = LINE): void {
  poly(pts, c);
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    line(a[0], a[1], b[0], b[1], lw, ink);
  }
  poly(pts, c); // refill so the ink sits on the edge, not over the fill
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    line(a[0], a[1], b[0], b[1], lw * 0.72, ink);
  }
}
// Quadratic bezier stroke — smiles, brows, seams, tail curves.
function curve(p0: Pt, p1: Pt, p2: Pt, w: number, c: Col): void {
  let prev = p0;
  for (let i = 1; i <= 40; i++) {
    const t = i / 40, s = 1 - t;
    const p: Pt = [s * s * p0[0] + 2 * s * t * p1[0] + t * t * p2[0],
                   s * s * p0[1] + 2 * s * t * p1[1] + t * t * p2[1]];
    line(prev[0], prev[1], p[0], p[1], w, c);
    prev = p;
  }
}
function rrect(x: number, y: number, w: number, h: number, r: number, c: Col): void {
  rect(x + r, y, w - 2 * r, h, c);
  rect(x, y + r, w, h - 2 * r, c);
  circle(x + r, y + r, r, c); circle(x + w - r, y + r, r, c);
  circle(x + r, y + h - r, r, c); circle(x + w - r, y + h - r, r, c);
}
function rrectO(x: number, y: number, w: number, h: number, r: number, c: Col, lw = 7): void {
  rrect(x - lw, y - lw, w + 2 * lw, h + 2 * lw, r + lw, LINE);
  rrect(x, y, w, h, r, c);
}

// One cloud of stuffing: overlapping circles, soft grey-brown edge,
// a pale shadow tucked underneath so it reads as volume, not a blob.
function puff(cx: number, cy: number, s: number): void {
  const lobes: Pt[] = [[0, 0], [-0.62, 0.18], [0.62, 0.15], [-0.34, -0.34], [0.36, -0.36], [0, 0.3]];
  for (const [dx, dy] of lobes) circle(cx + dx * s, cy + dy * s + s * 0.14, s * 0.52, FLUFF_SH);
  for (const [dx, dy] of lobes) circle(cx + dx * s, cy + dy * s, s * 0.56, FLUFF_LINE);
  for (const [dx, dy] of lobes) circle(cx + dx * s, cy + dy * s, s * 0.5, FLUFF);
  circle(cx - s * 0.2, cy - s * 0.22, s * 0.2, FLUFF);
}
function fluffScatter(n: number, x0: number, x1: number, y0: number, y1: number, s0: number, s1: number): void {
  for (let i = 0; i < n; i++)
    puff(x0 + rnd() * (x1 - x0), y0 + rnd() * (y1 - y0), s0 + rnd() * (s1 - s0));
}

// ---------- room ----------
rect(0, 0, W, 768, WALL);
rect(0, 700, W, 68, WALL_SH);                 // skirting shadow band
rect(0, 768, W, H - 768, FLOOR);
for (let i = 0; i < 6; i++) line(0, 806 + i * 42, W, 806 + i * 42, 4, FLOOR_D);
line(0, 768, W, 768, 8, LINE);

// Crooked picture frame, knocked askew by the blast — silent witness.
polyO([[118, 96], [300, 70], [322, 232], [140, 258]], [146, 96, 58], 8);
poly([[142, 116], [282, 94], [298, 216], [158, 238]], [214, 232, 220]);
ellipse(222, 150, 44, 30, [250, 199, 110]);   // little sun in the picture
poly([[150, 236], [214, 168], [262, 236]], TEAL_L);
poly([[206, 236], [262, 182], [296, 236]], TEAL);
// Small round clock on the other side, hands at a guilty hour.
ellO(856, 158, 66, 66, CREAM, 8);
line(856, 158, 856, 112, 8, LINE);
line(856, 158, 892, 176, 8, LINE);
circle(856, 158, 9, RUST);

// ---------- sofa ----------
rrectO(104, 392, 816, 330, 56, TEAL, 8);              // backrest
rrect(128, 416, 768, 120, 44, TEAL_L);                // backrest sheen
line(512, 410, 512, 700, 6, TEAL_D);                  // centre seam (behind dog)
for (const bx of [300, 724]) for (const by of [470, 560]) circle(bx, by, 10, TEAL_D); // buttons

// Eruption halo of fluff behind the dog, bursting over the backrest.
fluffScatter(16, 250, 774, 300, 560, 30, 58);
puff(512, 330, 62); puff(372, 400, 54); puff(652, 400, 54);
puff(288, 520, 50); puff(736, 520, 50);

// Seat base and the two surviving side cushions.
rrectO(120, 676, 784, 178, 40, TEAL_D, 8);
rrectO(196, 612, 238, 140, 34, TEAL_L, 7);            // left cushion, intact
rrectO(590, 612, 238, 140, 34, TEAL_L, 7);            // right cushion, intact
curve([222, 648], [314, 628], [408, 648], 5, TEAL_D);
curve([616, 648], [708, 628], [802, 648], 5, TEAL_D);

// The crime scene: burst centre cushion, rust lining gaping open.
ellO(512, 700, 178, 92, RUST_D, 8);
ellipse(512, 692, 150, 72, RUST);
// Torn fabric flaps curling outward, jagged as torn cloth.
polyO([[356, 652], [300, 560], [352, 596], [330, 512], [404, 600], [430, 660]], TEAL_L, 7);
polyO([[668, 652], [724, 560], [672, 596], [694, 512], [620, 600], [594, 660]], TEAL_L, 7);
polyO([[420, 758], [380, 838], [452, 796], [470, 862], [520, 776]], TEAL, 7);
polyO([[604, 758], [644, 838], [572, 796], [554, 862], [504, 776]], TEAL, 7);
// Loose threads springing from the seam.
curve([386, 640], [340, 600], [318, 540], 5, RUST);
curve([638, 640], [684, 600], [706, 540], 5, RUST);
curve([452, 770], [430, 820], [396, 848], 5, RUST);

// Sofa arms, plump and unbothered.
rrectO(62, 520, 168, 330, 62, TEAL, 8);
rrectO(794, 520, 168, 330, 62, TEAL, 8);
ellipse(146, 566, 62, 34, TEAL_L);
ellipse(878, 566, 62, 34, TEAL_L);
rect(120, 852, 34, 52, LINE); rect(870, 852, 34, 52, LINE); // stubby legs

// Fluff piled where it landed: arms, seat edges, floor drifts.
puff(146, 528, 46); puff(878, 528, 46);
puff(250, 640, 42); puff(774, 640, 42);
fluffScatter(7, 90, 934, 880, 960, 26, 48);
puff(512, 946, 54); puff(196, 928, 48); puff(828, 928, 48);

// ---------- the defendant ----------
// Tail curled round the side, tip thumping with innocence.
curve([676, 760], [800, 800], [806, 700], 52, LINE);
curve([676, 760], [800, 800], [806, 700], 38, GOLD_D);
curve([790, 742], [806, 716], [806, 700], 38, CREAM);

// Haunches planted squarely in the wreckage.
ellO(512, 668, 208, 196, GOLD, 8);
ellipse(512, 640, 168, 158, GOLD_L);                  // sunlit back
ellO(512, 672, 118, 150, CREAM, 0);                   // cream chest bib
curve([452, 560], [512, 596], [572, 560], 6, GOLD_D); // chest ruff line
curve([446, 612], [512, 648], [578, 612], 6, GOLD_D);

// Burst lining splayed out around his base — the cushion he is
// definitely not sitting in, jagged rust ring with teal flaps thrown
// wide to either side so the explosion reads past his silhouette.
polyO([[308, 800], [368, 748], [424, 788], [478, 744], [512, 784], [546, 744],
       [600, 788], [656, 748], [716, 800], [664, 848], [580, 822], [512, 858],
       [444, 822], [360, 848]], RUST, 7);
polyO([[344, 736], [232, 688], [276, 744], [224, 762], [322, 812], [372, 802]], TEAL_L, 7);
poly([[326, 742], [262, 712], [292, 752], [326, 780]], RUST);
polyO([[680, 736], [792, 688], [748, 744], [800, 762], [702, 812], [652, 802]], TEAL_L, 7);
poly([[698, 742], [762, 712], [732, 752], [698, 780]], RUST);
puff(268, 812, 34); puff(756, 812, 34);

// Hind paws splayed either side, front legs ramrod straight.
ellO(322, 812, 78, 42, GOLD, 7, -0.25);
ellO(702, 812, 78, 42, GOLD, 7, 0.25);
for (const tx of [282, 318, 354]) line(tx, 788, tx - 6, 820, 6, LINE);
for (const tx of [670, 706, 742]) line(tx, 788, tx + 6, 820, 6, LINE);
rrectO(424, 636, 62, 196, 28, GOLD, 7);               // front leg L
rrectO(538, 636, 62, 196, 28, GOLD, 7);               // front leg R
ellO(455, 842, 52, 34, GOLD_L, 7);                    // front paw L
ellO(569, 842, 52, 34, GOLD_L, 7);                    // front paw R
for (const tx of [432, 455, 478]) line(tx, 824, tx, 852, 6, LINE);
for (const tx of [546, 569, 592]) line(tx, 824, tx, 852, 6, LINE);
// One incriminating tuft clutched under the left paw. He has never seen it.
puff(392, 856, 30);

// Floppy ears first, so the head overlaps their tops.
ellO(356, 402, 62, 142, GOLD_D, 8, 0.22);
ellO(668, 402, 62, 142, GOLD_D, 8, -0.22);
ellipse(362, 430, 34, 104, [176, 104, 34], 0.22);
ellipse(662, 430, 34, 104, [176, 104, 34], -0.22);

// Head held high. This dog has nothing to hide.
ellO(512, 366, 178, 160, GOLD, 8);
ellipse(512, 330, 140, 112, GOLD_L);                  // forehead sheen
ellO(512, 452, 102, 76, CREAM, 6);                    // muzzle
ellipse(512, 424, 40, 28, LINE);                      // nose
ellipse(498, 414, 14, 8, [120, 96, 84]);              // nose shine
line(512, 450, 512, 478, 7, LINE);                    // philtrum
// The smug little smile, tipped up harder on one side.
curve([512, 478], [470, 500], [436, 486], 8, LINE);
curve([512, 478], [556, 504], [592, 480], 8, LINE);
ellipse(402, 452, 30, 18, PINK);                      // unbothered blush
ellipse(622, 452, 30, 18, PINK);

// Eyes: half-lidded, sliding sideways toward the exit. Denial in action.
for (const ex of [440, 584]) {
  ellO(ex, 362, 34, 30, FLUFF, 6);
  circle(ex - 15, 366, 15, LINE);                     // pupil parked far left
  circle(ex - 20, 360, 5, FLUFF);                     // glint
  // Heavy lid coming down over the top half — maximum nonchalance.
  poly([[ex - 38, 330], [ex + 38, 330], [ex + 38, 356], [ex - 38, 362]], GOLD_L);
  curve([ex - 38, 360], [ex, 348], [ex + 38, 354], 8, LINE); // lid line
}
// Brows: one raised in polite surprise. "Cushion? What cushion?"
curve([402, 308], [440, 288], [478, 306], 10, GOLD_D);
curve([546, 296], [584, 272], [622, 292], 10, GOLD_D);

// Fluff wig perched on his head, and one speck stuck to his nose.
// He is unaware of both. He is unaware of everything.
puff(512, 206, 52);
puff(438, 228, 34); puff(586, 228, 34);
puff(548, 410, 17);

// Airborne fluff still drifting down — kept clear of the face, so
// both half-lidded eyes can do their denying undisturbed.
for (const [fx, fy, fs] of [[120, 330, 24], [196, 420, 20], [96, 470, 26], [300, 150, 18],
  [724, 130, 18], [904, 330, 24], [828, 420, 20], [928, 470, 26], [660, 84, 16], [364, 84, 16]] as const)
  puff(fx, fy, fs);
puff(150, 700, 30); puff(874, 700, 30);
// One last tuft settling on the clock rim.
puff(806, 104, 18);

// ---------- PNG encoder (hand-rolled, RGBA, filter-none rows) ----------
const crcTable = new Int32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  crcTable[n] = c;
}
function crc32(data: Uint8Array): number {
  let c = -1;
  for (let i = 0; i < data.length; i++) c = (c >>> 8) ^ crcTable[(c ^ data[i]) & 0xff];
  return (c ^ -1) >>> 0;
}
function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length);
  const dv = new DataView(out.buffer);
  dv.setUint32(0, data.length);
  for (let i = 0; i < 4; i++) out[4 + i] = type.charCodeAt(i);
  out.set(data, 8);
  dv.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
  return out;
}
const ihdr = new Uint8Array(13);
{
  const dv = new DataView(ihdr.buffer);
  dv.setUint32(0, W); dv.setUint32(4, H);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
}
const raw = new Uint8Array(H * (1 + W * 4));
for (let y = 0; y < H; y++) raw.set(buf.subarray(y * W * 4, (y + 1) * W * 4), y * (1 + W * 4) + 1);
const parts = [
  new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", new Uint8Array(0)),
];
mkdirSync("/output", { recursive: true });
writeFileSync("/output/entry.png", Buffer.concat(parts));
console.log("wrote /output/entry.png");
// A quiet kiln cools while the first light touches the studio shelves.
