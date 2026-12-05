// Procedural textures painted on canvases. Colour maps are tagged sRGB; normal maps are
// derived from a height field and stay linear (threejs-materials-lighting, step 5).
import * as THREE from 'three';
import { mulberry32 } from './noise.js';

const TAU = Math.PI * 2;

function makeCanvas(w, h) {
  const c = document.createElement('canvas');
  c.width = w; c.height = h;
  return c;
}

function toTexture(canvas, { srgb, repeat, aniso }) {
  const t = new THREE.CanvasTexture(canvas);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.repeat.set(repeat[0], repeat[1]);
  return t;
}

// Sobel over the luminance of `src` -> tangent-space normal map (wraps at the edges).
function normalFromHeight(src, strength) {
  const w = src.width, h = src.height;
  const data = src.getContext('2d').getImageData(0, 0, w, h).data;
  const lum = new Float32Array(w * h);
  for (let i = 0; i < w * h; i++) lum[i] = (data[i * 4] * 0.3 + data[i * 4 + 1] * 0.59 + data[i * 4 + 2] * 0.11) / 255;
  const out = makeCanvas(w, h);
  const ctx = out.getContext('2d');
  const img = ctx.createImageData(w, h);
  const at = (x, y) => lum[((y + h) % h) * w + ((x + w) % w)];
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (at(x + 1, y - 1) + 2 * at(x + 1, y) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x - 1, y) + at(x - 1, y + 1));
      const dy = (at(x - 1, y + 1) + 2 * at(x, y + 1) + at(x + 1, y + 1)) - (at(x - 1, y - 1) + 2 * at(x, y - 1) + at(x + 1, y - 1));
      let nx = -dx * strength, ny = dy * strength, nz = 1;
      const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
      const o = (y * w + x) * 4;
      img.data[o] = (nx * 0.5 + 0.5) * 255;
      img.data[o + 1] = (ny * 0.5 + 0.5) * 255;
      img.data[o + 2] = (nz * 0.5 + 0.5) * 255;
      img.data[o + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  return out;
}

// Olive bark: grey-brown base, long twisting fissures with pale ridges, silvery plates, lichen.
function paintBark(rand) {
  const W = 1024, H = 1024;
  const c = makeCanvas(W, H), g = c.getContext('2d');
  g.fillStyle = '#7a7364'; g.fillRect(0, 0, W, H);
  const tones = ['#8d8673', '#655e50', '#9c9582', '#585145', '#867d68', '#a7a18f'];
  for (let i = 0; i < 6000; i++) {
    g.globalAlpha = 0.1 + rand() * 0.15;
    g.fillStyle = tones[(rand() * tones.length) | 0];
    const x = rand() * W, y = rand() * H, rx = 4 + rand() * 24, ry = 10 + rand() * 70;
    for (const ox of [-W, 0, W]) for (const oy of [-H, 0, H]) {
      g.beginPath(); g.ellipse(x + ox, y + oy, rx, ry, 0, 0, TAU); g.fill();
    }
  }
  for (let i = 0; i < 190; i++) {
    const x0 = rand() * W, k1 = 1 + ((rand() * 3) | 0), k2 = 2 + ((rand() * 4) | 0);
    const A = 8 + rand() * 40, B = 3 + rand() * 14, p1 = rand() * TAU, p2 = rand() * TAU;
    const width = 1.5 + Math.pow(rand(), 2) * 10;
    const y0 = rand() * H, len = H * (0.25 + rand() * 0.75);
    for (const pass of [0, 1]) {
      g.globalAlpha = pass ? 0.4 : 0.9;
      g.strokeStyle = pass ? '#b8b09b' : '#231e18';
      g.lineWidth = pass ? width * 0.5 : width;
      for (const ox of [-W, 0, W]) {
        g.beginPath();
        let prevY = -1;
        for (let y = 0; y <= len; y += 5) {
          const yy = y0 + y;
          const x = x0 + ox + A * Math.sin((TAU * yy / H) * k1 + p1) + B * Math.sin((TAU * yy / H) * k2 + p2) + (pass ? width * 0.9 : 0);
          const py = ((yy % H) + H) % H;
          if (y === 0 || py < prevY) g.moveTo(x, py); else g.lineTo(x, py);
          prevY = py;
        }
        g.stroke();
      }
    }
  }
  for (let i = 0; i < 320; i++) {
    g.globalAlpha = 0.15 + rand() * 0.3;
    g.fillStyle = rand() < 0.6 ? '#bcbf9f' : '#9aa07a';
    const x = rand() * W, y = rand() * H, r = 2 + Math.pow(rand(), 2) * 16;
    g.beginPath(); g.arc(x, y, r, 0, TAU); g.fill();
  }
  g.globalAlpha = 1;
  return c;
}

function paintPlanks(rand) {
  const W = 512, H = 512, n = 4, ph = H / n;
  const c = makeCanvas(W, H), g = c.getContext('2d');
  const bases = ['#7d5a3a', '#86603e', '#6f4f33', '#8f6845'];
  for (let i = 0; i < n; i++) {
    g.fillStyle = bases[i]; g.fillRect(0, i * ph, W, ph);
    for (let k = 0; k < 70; k++) {
      g.globalAlpha = 0.13;
      g.strokeStyle = rand() < 0.5 ? '#4e3622' : '#a37d55';
      g.lineWidth = 1 + rand() * 2;
      const y = i * ph + 6 + rand() * (ph - 12);
      g.beginPath(); g.moveTo(0, y);
      g.bezierCurveTo(W * 0.3, y + (rand() - 0.5) * 8, W * 0.7, y + (rand() - 0.5) * 8, W, y);
      g.stroke();
    }
    g.globalAlpha = 1;
    g.fillStyle = '#21160d'; g.fillRect(0, i * ph, W, 5);
    g.fillStyle = '#3a2818';
    g.beginPath(); g.arc(30, i * ph + ph / 2, 4, 0, TAU); g.arc(W - 30, i * ph + ph / 2, 4, 0, TAU); g.fill();
  }
  return c;
}

function paintDirt(rand) {
  const W = 512, H = 512;
  const c = makeCanvas(W, H), g = c.getContext('2d');
  g.fillStyle = '#9c8461'; g.fillRect(0, 0, W, H);
  const tones = ['#b39a72', '#857053', '#a58c66', '#6f5d45', '#c2ad86'];
  for (let i = 0; i < 12000; i++) {
    g.globalAlpha = 0.25 + rand() * 0.4;
    g.fillStyle = tones[(rand() * tones.length) | 0];
    const s = 1 + rand() * 4;
    g.fillRect(rand() * W, rand() * H, s, s);
  }
  g.globalAlpha = 1;
  return c;
}

function paintGroundDetail(rand) {
  const W = 256, H = 256;
  const c = makeCanvas(W, H), g = c.getContext('2d');
  g.fillStyle = '#c8c8c8'; g.fillRect(0, 0, W, H);
  for (let i = 0; i < 6000; i++) {
    const v = (150 + rand() * 105) | 0;
    g.globalAlpha = 0.5;
    g.fillStyle = `rgb(${v},${v},${(v * 0.92) | 0})`;
    g.fillRect(rand() * W, rand() * H, 1 + rand() * 3, 2 + rand() * 5);
  }
  g.globalAlpha = 1;
  return c;
}

export function createTextures(renderer) {
  const rand = mulberry32(99);
  const aniso = renderer.capabilities.getMaxAnisotropy();
  const bark = paintBark(rand);
  const planks = paintPlanks(rand);
  const dirt = paintDirt(rand);
  return {
    bark: toTexture(bark, { srgb: true, aniso }),
    barkNormal: toTexture(normalFromHeight(bark, 2.2), { srgb: false, aniso }),
    planks: toTexture(planks, { srgb: true, aniso }),
    planksNormal: toTexture(normalFromHeight(planks, 1.2), { srgb: false, aniso }),
    dirt: toTexture(dirt, { srgb: true, aniso, repeat: [3, 3] }),
    trail: toTexture(dirt, { srgb: true, aniso }),
    groundDetail: toTexture(paintGroundDetail(rand), { srgb: true, aniso, repeat: [220, 220] }),
    terrainDetail: toTexture(paintGroundDetail(rand), { srgb: true, aniso }),
  };
}

// ---------------------------------------------------------------------------
// Small tileable detail maps for props, quest objects and creatures. They are near-white
// (about 0.75-1.0) so the material's own colour still sets the hue: one wood map serves a pale
// crate and a dark wagon alike. Painted once on first use, shared by every material after.
const detailCache = new Map();
function detail(name, paint, size = 256) {
  if (detailCache.has(name)) return detailCache.get(name);
  const c = makeCanvas(size, size), g = c.getContext('2d');
  paint(g, size, mulberry32(name.length * 977 + name.charCodeAt(0)));
  const t = toTexture(c, { srgb: true, aniso: 4 });
  detailCache.set(name, t);
  return t;
}
const grey = (v, a = 1) => `rgba(${v | 0},${v | 0},${v | 0},${a})`;
// wrap-around blot: draws at (x, y) and at the copies across the edges
function blot(g, S, x, y, draw) { for (const ox of [-S, 0, S]) for (const oy of [-S, 0, S]) draw(x + ox, y + oy); }

const PAINT = {
  // long grain running along v (staves, posts, planks): fine streaks, a few knots
  wood(g, S, rand) {
    g.fillStyle = grey(232); g.fillRect(0, 0, S, S);
    for (let i = 0; i < 260; i++) {
      const x0 = rand() * S, w = 0.6 + rand() * 2.4, amp = 2 + rand() * 6, ph = rand() * TAU;
      g.strokeStyle = grey(rand() < 0.7 ? 150 + rand() * 50 : 250, 0.18 + rand() * 0.25);
      g.lineWidth = w;
      for (const ox of [-S, 0, S]) {
        g.beginPath();
        for (let y = 0; y <= S; y += 8) g.lineTo(x0 + ox + Math.sin((y / S) * TAU * 2 + ph) * amp, y);
        g.stroke();
      }
    }
    for (let i = 0; i < 4; i++) {
      const x = rand() * S, y = rand() * S;
      blot(g, S, x, y, (px, py) => {
        for (let k = 4; k > 0; k--) { g.strokeStyle = grey(120 + k * 18, 0.5); g.lineWidth = 1.2; g.beginPath(); g.ellipse(px, py, k * 2.2, k * 5, 0, 0, TAU); g.stroke(); }
      });
    }
  },
  // three boards across the face with dark gaps and nail heads (crates, chests, walls)
  planks(g, S, rand) {
    PAINT.wood(g, S, rand);
    const n = 3, w = S / n;
    for (let i = 0; i < n; i++) {
      g.fillStyle = grey(200 + rand() * 50, 0.35); g.fillRect(i * w, 0, w, S);
      g.fillStyle = grey(70, 0.9); g.fillRect(i * w, 0, 3, S);
      g.fillStyle = grey(255, 0.35); g.fillRect(i * w + 3, 0, 2, S);
      g.fillStyle = grey(80, 0.9);
      for (const y of [S * 0.1, S * 0.9]) { g.beginPath(); g.arc(i * w + w / 2, y, 3, 0, TAU); g.fill(); }
    }
  },
  // woven cloth with faint seams between panels (tents, sails, wagon covers)
  canvas(g, S, rand) {
    g.fillStyle = grey(238); g.fillRect(0, 0, S, S);
    for (let y = 0; y < S; y += 2) { g.fillStyle = grey(200 + rand() * 40, 0.35); g.fillRect(0, y, S, 1); }
    for (let x = 0; x < S; x += 2) { g.fillStyle = grey(205 + rand() * 40, 0.3); g.fillRect(x, 0, 1, S); }
    for (let i = 0; i < 40; i++) {                         // dirt and weathering
      const x = rand() * S, y = rand() * S, r = 8 + rand() * 30;
      blot(g, S, x, y, (px, py) => { const gr = g.createRadialGradient(px, py, 0, px, py, r); gr.addColorStop(0, grey(160, 0.18)); gr.addColorStop(1, grey(160, 0)); g.fillStyle = gr; g.fillRect(px - r, py - r, r * 2, r * 2); });
    }
    for (const x of [0, S / 2]) { g.fillStyle = grey(150, 0.6); g.fillRect(x, 0, 2, S); g.fillStyle = grey(255, 0.4); g.fillRect(x + 3, 0, 1, S); }
  },
  // straw: dense streaks running down the roof, darker toward the tips of each layer
  thatch(g, S, rand) {
    g.fillStyle = grey(225); g.fillRect(0, 0, S, S);
    for (let i = 0; i < 1400; i++) {
      const x = rand() * S, y = rand() * S, len = 10 + rand() * 30;
      g.strokeStyle = grey(rand() < 0.5 ? 150 + rand() * 60 : 245, 0.5);
      g.lineWidth = 0.8 + rand() * 1.4;
      blot(g, S, x, y, (px, py) => { g.beginPath(); g.moveTo(px, py); g.lineTo(px + (rand() - 0.5) * 3, py + len); g.stroke(); });
    }
    for (let k = 0; k < 4; k++) {                          // layer edges
      const y = (k + 1) * (S / 4) - 6;
      const gr = g.createLinearGradient(0, y - 18, 0, y + 4);
      gr.addColorStop(0, grey(120, 0)); gr.addColorStop(1, grey(110, 0.45));
      g.fillStyle = gr; g.fillRect(0, y - 18, S, 22);
    }
  },
  // mottled stone with small pits and pale flecks (masonry, chimneys, pots)
  stone(g, S, rand) {
    g.fillStyle = grey(222); g.fillRect(0, 0, S, S);
    for (let i = 0; i < 260; i++) {
      const x = rand() * S, y = rand() * S, r = 6 + rand() * 26, v = 170 + rand() * 85;
      blot(g, S, x, y, (px, py) => { const gr = g.createRadialGradient(px, py, 0, px, py, r); gr.addColorStop(0, grey(v, 0.35)); gr.addColorStop(1, grey(v, 0)); g.fillStyle = gr; g.fillRect(px - r, py - r, r * 2, r * 2); });
    }
    for (let i = 0; i < 900; i++) { g.fillStyle = grey(rand() < 0.5 ? 120 : 255, 0.35); g.fillRect(rand() * S, rand() * S, 1 + rand() * 2, 1 + rand() * 2); }
  },
  // soft fur or skin: short strokes along v and a gentle blotchy shading
  fur(g, S, rand) {
    g.fillStyle = grey(236); g.fillRect(0, 0, S, S);
    for (let i = 0; i < 60; i++) {
      const x = rand() * S, y = rand() * S, r = 10 + rand() * 30, v = 195 + rand() * 60;
      blot(g, S, x, y, (px, py) => { const gr = g.createRadialGradient(px, py, 0, px, py, r); gr.addColorStop(0, grey(v, 0.3)); gr.addColorStop(1, grey(v, 0)); g.fillStyle = gr; g.fillRect(px - r, py - r, r * 2, r * 2); });
    }
    for (let i = 0; i < 2600; i++) {
      const x = rand() * S, y = rand() * S, len = 3 + rand() * 6;
      g.strokeStyle = grey(rand() < 0.6 ? 170 + rand() * 40 : 255, 0.35); g.lineWidth = 1;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (rand() - 0.5) * 2, y + len); g.stroke();
    }
  },
  // scales or chitin: a soft cell pattern
  scales(g, S, rand) {
    g.fillStyle = grey(225); g.fillRect(0, 0, S, S);
    const n = 12, cw = S / n;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
      const x = (i + (j % 2) * 0.5) * cw, y = j * cw;
      blot(g, S, x, y, (px, py) => { const gr = g.createRadialGradient(px, py - cw * 0.15, 0, px, py, cw * 0.62); gr.addColorStop(0, grey(255, 0.55)); gr.addColorStop(0.75, grey(215, 0.2)); gr.addColorStop(1, grey(150, 0.55)); g.fillStyle = gr; g.beginPath(); g.arc(px, py, cw * 0.6, 0, TAU); g.fill(); });
    }
    void rand;
  },
};
// one of: wood, planks, canvas, thatch, stone, fur, scales; `rx`, `ry` tile it (the copies share
// the painted image, so a different tiling costs no extra canvas)
export function detailMap(name, rx = 1, ry = 1) {
  const base = detail(name, PAINT[name]);
  if (rx === 1 && ry === 1) return base;
  const key = `${name}@${rx},${ry}`;
  if (!detailCache.has(key)) { const t = base.clone(); t.repeat.set(rx, ry); detailCache.set(key, t); }
  return detailCache.get(key);
}
