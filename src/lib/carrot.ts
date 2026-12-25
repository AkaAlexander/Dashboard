// Draws the talking carrot on a canvas: it hops, opens its mouth and shakes its leaves with the voice.
// Ported from the "Carrot Voice" design. `level` is the voice from 0 (silence) to 1 (loud).

export type CarrotMemory = { vol?: number; prev?: number; phase?: number };

const { sin, cos, PI } = Math;

export function drawCarrot(g: CanvasRenderingContext2D, w: number, h: number, t: number, level: number, mem: CarrotMemory, dark: boolean) {
  g.clearRect(0, 0, w, h);
  const v = level;
  const u = (mem.vol = (mem.vol ?? v) * 0.76 + v * 0.24);
  const dt = Math.min(0.05, Math.max(0, t - (mem.prev ?? t)));
  mem.prev = t;
  const phase = (mem.phase = (mem.phase ?? 0) + dt * (0.15 + u * 2.7));

  const orange = "#ff995e";
  const hot = "#f36924";
  const brown = "#60170e";
  const mouth = "#630d13";
  const green = "#98ed84";

  const oval = (a: number, b: number, rx: number, ry: number, c: string, angle = 0) => {
    g.beginPath();
    g.ellipse(a, b, Math.max(0, rx), Math.max(0, ry), angle, 0, PI * 2);
    g.fillStyle = c;
    g.fill();
  };
  const dot = (a: number, b: number, r: number, c: string) => {
    g.fillStyle = c;
    g.beginPath();
    g.arc(a, b, Math.max(0, r), 0, 2 * PI);
    g.fill();
  };
  const shape = (c: string, ...p: number[]) => {
    g.beginPath();
    for (let j = 0; j < p.length; j += 2) g.lineTo(p[j], p[j + 1]);
    g.closePath();
    g.fillStyle = c;
    g.fill();
  };
  const shine = (a: number, b: number, r: number, c: string) => {
    g.save();
    g.translate(a, b);
    shape(c, 0, -r, r * 0.22, -r * 0.22, r, 0, r * 0.22, r * 0.22, 0, r, -r * 0.22, r * 0.22, -r, 0, -r * 0.22, -r * 0.22);
    g.restore();
  };
  const art = (d: string, c: string | null, l = 0, b = brown) => {
    const p = new Path2D(d);
    if (c) {
      g.fillStyle = c;
      g.fill(p);
    }
    if (l) {
      g.strokeStyle = b;
      g.lineWidth = l;
      g.stroke(p);
    }
    return p;
  };

  g.save();
  g.translate(w / 2, h / 2);
  const scale = Math.min(h / 478, w / 305);
  const breathe = sin(t * 3);
  const hop = u * (20 + 9 * sin(phase * 4));
  const blink = Math.pow(Math.max(0, cos(2.03 * t)), 140);
  g.scale(scale, scale);
  g.lineCap = "round";
  g.lineJoin = "round";

  // Shadow on the ground, smaller while it hops.
  oval(0, 191, 56 - hop * 0.6, 7 - hop * 0.09, dark ? "#ffffff25" : "#72311632");
  g.translate(0, 8 - hop + breathe * 3);
  g.rotate(0.042 * sin(phase * 2) + u * 0.06 * sin(t * 5));
  g.scale(1.02 - 0.055 * u, 0.98 + 0.04 * u);

  // Leaves.
  g.save();
  g.translate(0, -83);
  g.rotate(0.1 * sin(phase * 3) + 0.15 * u * sin(t * 9));
  for (const k of [-1, 1]) {
    g.save();
    g.scale(k, 1);
    g.rotate(u * 0.19 * sin(t * 8 + k));
    art("M 0 8 C 24 -64 63 -74 79 -53 C 97 -31 46 -20 16 11 Z", green, 7);
    art("M 6 6 Q 25 -25 60 -43 Q 34 -20 26 6 Z", "#59b764");
    art("M 17 2 Q 32 -21 54 -38", null, 3);
    g.restore();
  }
  art("M -12 7 C -17 -20 -45 -68 -12 -56 C -49 -114 8 -134 15 -82 C 37 -118 59 -79 39 -44 L 15 9 Z", "#a2f392", 7);
  art("M -9 1 L -20 -45 Q 0 -18 13 -24 L 36 -46 L 13 4 Z", "#62be63");
  art("M 4 -1 Q 12 -23 5 -61", null, 4);
  g.restore();

  // Body, with its light and dark sides and little grooves.
  const body = "M 0 -96 C 78 -96 99 -47 82 45 C 71 112 36 160 4 168 C -33 175 -69 110 -81 38 C -96 -51 -78 -96 0 -96 Z";
  g.save();
  g.clip(art(body, "#ff904e"));
  art("M 19 -103 C 95 -50 62 110 0 171 L 99 180 L 107 -100 Z", "#e16936");
  art("M -17 -97 C -111 -64 -58 131 -10 167 L -110 165 L -110 -100 Z", "#ffbe82");
  for (const [a, b, l] of [
    [-80, -63, 63],
    [85, -44, -50],
    [-90, -23, 34],
    [89, 1, -29],
    [-87, 52, 40],
    [82, 71, -67],
    [-72, 96, 46],
    [70, 116, -58],
    [-52, 136, 46],
  ])
    shape("#af411657", a, b - 3, a + l, b, a, b + 3);
  art("M -62 -53 Q -71 -37 -70 -13", null, 6, "#ffd3a0");
  g.restore();
  art(body, null, 8);

  // Eyes, brows and cheeks.
  for (const k of [-1, 1]) {
    g.save();
    g.scale(k, 1);
    art("M 17 -27 Q 31 " + (-42 - 7 * u) + " 45 -27", null, 3.8);
    g.save();
    g.translate(31, 1);
    g.scale(1, 1 - 0.94 * blink);
    oval(0, 0, 15, 21, mouth);
    oval(-4, -6, 3.8, 6, "white");
    dot(5, 6, 2.1, "#ffb498");
    g.restore();
    oval(48, 34, 14, 5.5, "#ff4061");
    oval(44, 32, 5, 1.3, "#ff8492");
    g.restore();
  }

  // Mouth: a smile in silence, open with the voice.
  const open = Math.min(1, 0.17 * u + 0.88 * v);
  const r = 24 - 6 * open;
  const m = 31 + 36 * open;
  if (open < 0.105) art("M -17 32 Q 0 50 17 32", null, 4, mouth);
  else {
    g.save();
    const p = art("M " + -r + " 31 Q 0 33 " + r + " 31 C " + r + " " + m + " " + -r + " " + m + " " + -r + " 31Z", mouth, 3, mouth);
    g.clip(p);
    oval(0, 32 + 26 * open, 12, 10 * open, "#ff5368");
    g.restore();
  }

  // Sparkles when the voice is loud.
  if (u > 0.32) {
    for (const k of [-1, 1]) {
      shine(k * 116, -35 + k * 22, 13 * (u - 0.32), orange);
      shine(k * 101, 48 + k * 12, 8 * (u - 0.32), hot);
    }
  }
  g.restore();
}
