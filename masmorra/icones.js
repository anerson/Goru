// Ícones do painel (desenhados aqui, 24 × 24) e o balão que explica cada um: passar o mouse, focar pelo teclado ou segurar o dedo.
const c = (x, y, r, f) => `<circle cx="${x}" cy="${y}" r="${r}"${f ? ' fill="currentColor"' : ''}/>`, e = (x, y, a, b, g = 0) => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" transform="rotate(${g} ${x} ${y})"/>`, p = d => `<path d="${d}"/>`;
const D = {
  explosao: p('M12 2l2.2 5.6L20 5l-2.6 5.6L23 13l-5.7 1.6L19 20l-5-3-2 5-2-5-5 3 1.7-5.4L1 13l5.6-2.4L4 5l5.8 2.6z'), cruz: p('M4 3c6 4 12 10 16 18M20 3C14 7 8 13 4 21M3 7l3-1M21 7l-3-1'),
  meteoro: c(8, 16, 5) + p('M12 11l9-9M7 8l5-5M16 17l5-5'), muralha: p('M3 19c-1-5 2-6 2-10 3 2 3 6 2 10zM10 19c-1.5-7 2-9 2-15 3.5 4 4 9 2 15zM17 19c-1-4 0-6 2-9 3 3 3 6 1 9zM2 22h20'),
  fenix: p('M12 13C9 13 5 11 2 4c5 1 8 3 10 6 2-3 5-5 10-6-3 7-7 9-10 9zM12 13c-3 3-3 6-2 9M12 13c3 3 3 6 2 9M12 10V5l2-1'),
  geiser: p('M12 22V11M8 22c0-5-1-7-4-9M16 22c0-5 1-7 4-9M12 2c2 3 2.5 4 2.5 5a2.5 2.5 0 01-5 0c0-1 .5-2 2.5-5z'), mare: p('M3 13C4 6 11 2 18 6c-4 0-5 3-3 6M2 17c3 0 3-2 5-2s3 2 5 2 3-2 5-2 3 2 5 2M2 21c3 0 3-2 5-2s3 2 5 2 3-2 5-2 3 2 5 2'),
  lancas: p('M5 2v13M3 12l2 4 2-4M12 4v16M9.5 17l2.5 5 2.5-5M19 2v13M17 12l2 4 2-4'), redemoinho: p('M12 12a2 2 0 112 2 4 4 0 01-4-4 5 5 0 0110-1 7 7 0 01-7 8A9 9 0 013 9M5 20c2 1 5 2 8 1'),
  bolha: c(11, 13, 8) + c(20, 4, 2) + p('M6.5 12a5 5 0 013.5-4'), trovao: p('M13 2L5 13h6l-2 9 9-12h-6z'), gaiola: p('M5 21V10a7 7 0 0114 0v11M3 21h18M9.5 21V4M14.5 21V4M5 13h14'),
  plasma: c(8, 12, 5) + c(8, 12, 1.6, 1) + p('M15 12h7M14.5 7.5L20 4M14.5 16.5L20 20'), passo: p('M2 7h7M2 12h5M2 17h7M17 2l-5 9h5l-3 11 8-13h-5z'), tempestade: p('M6 12a4 4 0 010-8 6 6 0 0111 1 3.5 3.5 0 010 7zM8 14l-2 4h3l-2 4M16 14l-2 4h3l-2 4'),
  fenda: p('M12 2c5 5 5 15 0 20-5-5-5-15 0-20zM12 7v10M4 7l2 2M20 7l-2 2M4 17l2-2M20 17l-2-2'), buraco: c(12, 12, 4, 1) + e(12, 12, 10.5, 4, -20), estrelas: p('M8 3l1.4 4.6L14 9l-4.6 1.4L8 15l-1.4-4.6L2 9l4.6-1.4zM18 13l.9 3.1L22 17l-3.1.9L18 21l-.9-3.1L14 17l3.1-.9z'),
  portais: e(5.5, 12, 3.2, 9) + e(18.5, 12, 3.2, 9) + p('M9.5 12h4.5M12.5 10l2 2-2 2'), supernova: c(12, 12, 3.2, 1) + p('M12 1v5M12 18v5M1 12h5M18 12h5M4.2 4.2l3.5 3.5M16.3 16.3l3.5 3.5M19.8 4.2l-3.5 3.5M7.7 16.3l-3.5 3.5'),
  fogo: p('M12 2c1 4 6 6 6 12a6 6 0 01-12 0c0-3 2-4 2-7 2 1 3 2 3 4 1-2 2-5 1-9z'), agua: p('M12 2c4 6 7 9 7 13a7 7 0 01-14 0c0-4 3-7 7-13zM9 15a3 3 0 003 3'), raio: p('M13 2L5 13h6l-2 9 9-12h-6z'), espaco: c(12, 12, 5) + e(12, 12, 11, 3.5, -25),
  camera: p('M2 8h4l2-3h8l2 3h4v11H2z') + c(12, 13, 3.6), menu: p('M4 6h16M4 12h16M4 18h16'), escudo: p('M12 2l8 3v6c0 6-4 9-8 11-4-2-8-5-8-11V5z'), vida: p('M12 21C5 15 2 12 2 8a5 5 0 0110-1 5 5 0 0110 1c0 4-3 7-10 13z'),
  bau: p('M3 11h18v9H3zM3 11c0-5 2-7 5-7h8c3 0 5 2 5 7M10 11v3h4v-3'), alvo: c(12, 12, 9) + c(12, 12, 4) + p('M12 1v4M12 19v4M1 12h4M19 12h4'), heroi: c(12, 7, 4.5) + p('M3 22c0-6 4-9 9-9s9 3 9 9'), salas: p('M5 22V10a7 7 0 0114 0v12M3 22h18M12 3v19'),
  controles: p('M2 6h20v12H2zM6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10'), elmo: p('M4 21V11a8 8 0 0116 0v10h-6v-7h-4v7zM12 3v7'), trava: p('M5 11h14v10H5zM8 11V7a4 4 0 018 0v4'), voltar: p('M4 4v6h6M4.5 10a8 8 0 11-.5 5'), ilha: p('M12 9c-1 5-1 8-2 12M12 9c-3-3-6-2-8 1M12 9c3-3 6-2 8 1M12 9c-1-4-4-5-6-5M12 9c1-4 4-5 6-5M3 21h18'),
};
export const icone = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${D[n]}</svg>`;
// troca o conteúdo de um botão pelo ícone; o nome vira rótulo para leitor de tela e o balão traz o resto. linhas: [texto, ...]
export function explicar(b, nome, linhas = [], tecla = '') { b.dataset.dica = JSON.stringify([nome, linhas, tecla]); b.setAttribute('aria-label', nome); return b; }

export function criarDicas(caixa) {
  let dono = null, espera = 0; const T = 420;
  function mostrar(b) { if (dono === b) return; dono = b; const [nome, linhas, tecla] = JSON.parse(b.dataset.dica); caixa.replaceChildren(...[[nome, 'b'], ...linhas.map(l => [l, 'span'])].map(([t, k]) => Object.assign(document.createElement(k), { textContent: t })), ...(tecla ? [Object.assign(document.createElement('kbd'), { textContent: tecla })] : []));
    caixa.hidden = false; const r = b.getBoundingClientRect(), q = caixa.getBoundingClientRect(), x = Math.max(8, Math.min(innerWidth - q.width - 8, r.left + r.width / 2 - q.width / 2)), cima = r.top - q.height - 8; caixa.style.left = x + 'px'; caixa.style.top = Math.min(innerHeight - q.height - 8, cima > 8 ? cima : r.bottom + 8) + 'px'; b.setAttribute('aria-describedby', caixa.id); }
  function esconder() { clearTimeout(espera); if (!dono) return; dono.removeAttribute('aria-describedby'); dono = null; caixa.hidden = true; }
  const de = ev => ev.target.closest?.('[data-dica]');
  addEventListener('pointerover', ev => { if (ev.pointerType !== 'mouse') return; const b = de(ev); if (b) mostrar(b); else esconder(); });
  addEventListener('focusin', ev => { const b = de(ev); if (b?.matches(':focus-visible')) mostrar(b); else esconder(); }); addEventListener('focusout', esconder); addEventListener('keydown', ev => { if (ev.key === 'Escape') esconder(); });
  addEventListener('pointerdown', ev => { if (ev.pointerType === 'mouse') return; esconder(); const b = de(ev); if (b) espera = setTimeout(() => mostrar(b), T); }, true);
  for (const n of ['pointerup', 'pointercancel']) addEventListener(n, ev => { if (ev.pointerType !== 'mouse') { clearTimeout(espera); if (dono) setTimeout(esconder, 1600); } }); addEventListener('blur', esconder);
  return { esconder, T, get aberta() { return dono; } };
}
