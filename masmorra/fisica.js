import { C } from './planta.js';
const RAIO = .32, DEGRAU = .45, ALTURA = 1.75, FOLGA_PAREDE = .5;

// altura do chão sob o ponto, considerando só o que dá para subir a partir de y
export function chao(m, x, z, y) {
  let h = 0; for (const b of m.caixas) if (b.y0 < .5 && b.y1 <= y + DEGRAU && b.y1 > h && x > b.x0 - .05 && x < b.x1 + .05 && z > b.z0 - .05 && z < b.z1 + .05) h = b.y1;
  return h;
}
const solido = (m, x, z) => !m.solo.has(Math.floor(x / C) + ',' + Math.floor(z / C));

export function mover(m, p, dx, dz) {
  const n = Math.max(1, Math.ceil(Math.hypot(dx, dz) / .12)); dx /= n; dz /= n;
  for (let k = 0; k < n; k++) {
    let x = p.x + dx, z = p.z + dz;
    for (let q = 0; q < 3; q++) {
      for (const c of m.circulos) { const a = x - c.x, b = z - c.z, d = Math.hypot(a, b), r = c.r + RAIO; if (d < r && d > 1e-5) { x = c.x + a / d * r; z = c.z + b / d * r; } }
      for (const b of m.caixas) {
        if (b.y1 <= p.y + DEGRAU || b.y0 >= p.y + ALTURA) continue;
        const nx = Math.min(b.x1, Math.max(b.x0, x)), nz = Math.min(b.z1, Math.max(b.z0, z)), a = x - nx, c = z - nz, d = Math.hypot(a, c);
        if (d >= RAIO) continue;
        if (d > 1e-5) { x = nx + a / d * RAIO; z = nz + c / d * RAIO; }
        else { const s = [x - b.x0, b.x1 - x, z - b.z0, b.z1 - z], i = s.indexOf(Math.min(...s)); if (i === 0) x = b.x0 - RAIO; else if (i === 1) x = b.x1 + RAIO; else if (i === 2) z = b.z0 - RAIO; else z = b.z1 + RAIO; }
      }
      const f = FOLGA_PAREDE, cx = Math.floor(x / C), cz = Math.floor(z / C);
      if (solido(m, x + f, z)) x = Math.min(x, (Math.floor((x + f) / C)) * C - f);
      if (solido(m, x - f, z)) x = Math.max(x, (Math.floor((x - f) / C) + 1) * C + f);
      if (solido(m, x, z + f)) z = Math.min(z, (Math.floor((z + f) / C)) * C - f);
      if (solido(m, x, z - f)) z = Math.max(z, (Math.floor((z - f) / C) + 1) * C + f);
    }
    if (!solido(m, x, z)) { p.x = x; p.z = z; }
    const h = chao(m, p.x, p.z, p.y); if (h > p.y) p.y = h; // sobe degrau
  }
  return p;
}
