// The game's on-screen interface (game-ui-ux): needs bars with a warning state, the flask,
// the current objective with a direction arrow and distance, the interaction prompt, the
// dialogue box with choices, a backpack, short notices and the end-of-act card.
// Pure DOM; the game calls these functions, the player's clicks and keys call back into it.
import { ITEMS, FLASK, NEEDS } from './campaign_data.js';
import { abilityIcon } from './icons.js';

export function createHud(root) {
  root.innerHTML = `
    <div class="hud-needs" aria-label="Estado do explorador">
      <div class="bar" data-k="health"><span>Vida</span><i><b></b><em></em></i></div>
      <div class="bar" data-k="mana"><span>Mana</span><i><b></b></i></div>
      <div class="flask" id="hudFlask"></div>
      <div class="lvl"><span id="hudLevel">Nível 1</span><i><b id="hudXp"></b></i></div>
    </div>
    <div class="hud-quest" aria-live="polite">
      <small id="hudAct">Andar 1 de 5 · Floresta das Raízes</small>
      <strong id="hudObjective"></strong>
      <div class="qbar" id="hudQBar" hidden><i id="hudQFill"></i><span id="hudQText"></span></div>
      <div class="guide" id="hudGuide"><span class="arrow" id="hudArrow">▲</span><span id="hudDist"></span><em id="hudHint"></em></div>
    </div>
    <div class="hud-marker" id="hudMarker" hidden><i id="hudMarkerArrow"></i><span id="hudMarkerText"></span></div>
    <div class="hud-prompt" id="hudPrompt" hidden><kbd>E</kbd><span></span></div>
    <div class="hud-actions">
      <button type="button" id="hudUse" hidden>Interagir</button>
      <button type="button" id="hudAttack">Atacar</button>
      <button type="button" id="hudDodge">Esquivar (C)</button>
      <div class="hud-skills" id="hudSkills" hidden></div>
      <button type="button" id="hudDrink">Poção (Q)</button>
      <button type="button" id="hudBag" aria-expanded="false">Mochila (I)</button>
    </div>
    <div class="hud-bag" id="hudBagPanel" hidden></div>
    <div class="hud-bench" id="hudBench" hidden></div>
    <div class="hud-dialogue" id="hudDialogue" hidden>
      <b id="hudSpeaker"></b>
      <p id="hudLine"></p>
      <div class="choices" id="hudChoices"></div>
    </div>
    <div class="hud-toasts" id="hudToasts" aria-live="polite"></div>
    <div class="hud-banner" id="hudBanner" hidden><small></small><b></b><span></span></div>
    <div class="hud-reveal" id="hudReveal" hidden></div>
    <div class="hud-combo" id="hudCombo" hidden><b></b><small>combo</small></div>
    <div class="hud-boss" id="hudBoss" hidden><b id="hudBossName"></b><i><span id="hudBossBar"></span></i></div>
    <div class="hud-hurt" id="hudHurt"></div>
    <div class="hud-aim" id="hudAim" aria-hidden="true"><i></i><i></i><i></i><i></i><b></b><span id="hudAimLabel"></span></div>
    <div class="hud-end" id="hudEnd" hidden><div><h2 id="hudEndTitle">Fim do Ato I</h2><p id="hudEndText"></p><div class="row"><button type="button" id="hudEndNext" hidden></button><button type="button" id="hudEndOk">Continuar explorando</button></div></div></div>
  `;
  const $ = (id) => root.querySelector(`#${id}`);
  let handlers = { interact() {}, drink() {}, useItem() {}, attack() {}, dodge() {}, skill() {}, craft() {}, equip() {} };
  let choices = [];
  let lastState = null;

  $('hudUse').onclick = () => handlers.interact();
  $('hudAttack').onclick = () => handlers.attack();
  $('hudDodge').onclick = () => handlers.dodge();
  $('hudDrink').onclick = () => handlers.drink();
  $('hudBag').onclick = () => toggleBag();
  $('hudEndOk').onclick = () => { $('hudEnd').hidden = true; };
  function toggleBag(force) {
    const open = force ?? $('hudBagPanel').hidden;
    $('hudBagPanel').hidden = !open;
    $('hudBag').setAttribute('aria-expanded', String(open));
    document.body.classList.toggle('bag-open', open);
    if (open && lastState) renderBag(lastState);
  }

  function renderBag(state) {
    const eq = state.equip ?? {};
    const rows = Object.entries(state.inv).filter(([, n]) => n > 0).map(([id, n]) => {
      const it = ITEMS[id];
      const worn = eq.weapon === id || eq.outfit === id;
      const verb = it.weapon ? 'Empunhar' : it.outfit ? 'Vestir' : it.verb;
      const btn = (it.use || it.weapon || it.outfit) && !worn ? `<button type="button" data-use="${id}">${verb}</button>` : worn ? '<em>em uso</em>' : '';
      const tag = it.fragment ? `<small>fragmento · ${it.fragment}${state.flags[`intacto_${id}`] ? '' : ' · rachado'}</small>` : it.note ? `<small>${it.note}</small>` : it.material ? '<small>material</small>' : '';
      return `<li><span>${it.name}${tag}</span><b>× ${n}</b>${btn}</li>`;
    });
    const gear = `<p class="gear">Arma: <b>${eq.weapon ? ITEMS[eq.weapon].name : 'Galho do explorador'}</b> · Roupa: <b>${eq.outfit ? ITEMS[eq.outfit].name : 'roupa de viagem'}</b></p>`;
    const flask = `<li><span>Poções de cura</span><b>${state.flask}/${FLASK.capacity}</b><button type="button" data-drink>Beber</button></li>`;
    $('hudBagPanel').innerHTML = `<h3>Mochila</h3>${gear}<ul>${flask}${rows.join('')}</ul>`;
    $('hudBagPanel').querySelectorAll('[data-use]').forEach((b) => { b.onclick = () => handlers.useItem(b.dataset.use); });
    $('hudBagPanel').querySelector('[data-drink]')?.addEventListener('click', () => handlers.drink());
  }

  // the camp's workbench: every recipe it offers, what it needs and what you carry
  function renderBench(title, rows) {
    const el = $('hudBench');
    if (!title) { el.hidden = true; return; }
    const KIND = { arma: 'Arma', roupa: 'Roupa', consumivel: 'Poção' };
    el.innerHTML = `<h3>${title}</h3><button type="button" class="x" data-close aria-label="Fechar">×</button><ul>${rows.map((r) => `
      <li class="${r.can ? 'can' : ''}">
        <div><b>${r.name}</b> <small>${KIND[r.kind] ?? ''}${r.note ? ` · ${r.note}` : ''}</small></div>
        <div class="req">${r.inputs.map((i) => `<span class="${i.have >= i.need ? 'ok' : ''}">${i.name} ${Math.min(i.have, i.need)}/${i.need}</span>`).join('')}</div>
        <div class="act">${r.owned ? (r.equipped ? '<em>em uso</em>' : `<button type="button" data-equip="${r.id}">${r.kind === 'arma' ? 'Empunhar' : 'Vestir'}</button>`) : `<button type="button" data-craft="${r.id}" ${r.can ? '' : 'disabled'}>Criar</button>`}</div>
      </li>`).join('')}</ul>`;
    el.hidden = false;
    el.querySelectorAll('[data-craft]').forEach((b) => { b.onclick = () => handlers.craft(b.dataset.craft); });
    el.querySelectorAll('[data-equip]').forEach((b) => { b.onclick = () => handlers.equip(b.dataset.equip); });
    el.querySelector('[data-close]').onclick = () => { el.hidden = true; };
  }

  const bannerQ = [];
  let bannerBusy = false, revealT = 0;
  function nextBanner() {
    const b = bannerQ.shift();
    const el = $('hudBanner');
    if (!b) { bannerBusy = false; el.hidden = true; return; }
    bannerBusy = true;
    el.className = `hud-banner ${b.tone}`;
    el.querySelector('small').textContent = b.kicker;
    el.querySelector('b').textContent = b.title;
    el.querySelector('span').textContent = b.sub;
    el.hidden = false;
    void el.offsetWidth; el.classList.add('on');
    setTimeout(() => el.classList.add('out'), 2600);
    setTimeout(nextBanner, 3100);
  }
  function close() { $('hudDialogue').hidden = true; choices = []; }

  const hud = {
    bind(h) { handlers = h; },
    objective(text, act = 1, floor = 1, place = '') {
      $('hudObjective').textContent = text;
      $('hudAct').textContent = floor === 0 ? 'Prólogo · Fora da árvore · Níveis 1-5' : `Ato ${['I', 'II', 'III'][act - 1] ?? 'I'} · Andar ${floor} de 5 · Níveis ${(floor - 1) * 10 || 5}-${floor * 10}`;
    },
    workbench: renderBench,
    // quest progress under the objective (3/3 springs...)
    // the class ability button: its name and the seconds left on its cooldown
    // the five skill buttons of the class (1-4 and R): name and seconds left on each cooldown
    skills(cls, cds, mana = Infinity) {
      const box = $('hudSkills');
      if (!cls) { box.hidden = true; return; }
      const list = [...cls.abilities.map((a, i) => [i, a]), [4, cls.ultimate]];
      if (!box.dataset.cls || box.dataset.cls !== cls.name) {
        box.dataset.cls = cls.name;
        const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
        box.innerHTML = list.map(([i, a]) => `<button type="button" data-k="${i}" aria-label="${esc(a.name)}" style="--c:${cls.color ?? '#9a8aff'}">${abilityIcon(a.id)}<kbd>${i === 4 ? 'R' : i + 1}</kbd><i class="cd"></i><span class="cdn"></span></button>`).join('')
          + '<div class="skill-tip" id="hudSkillTip" hidden></div>';
        const tip = box.querySelector('.skill-tip');
        box.querySelectorAll('button').forEach((b) => {
          const i = Number(b.dataset.k), a = i === 4 ? cls.ultimate : cls.abilities[i];
          let longPressed = false;
          b.onclick = () => { if (longPressed) { longPressed = false; return; } handlers.skill(i); };
          // hover (or long-press on a phone) shows what the ability does
          const show = () => {
            tip.innerHTML = `<b>${esc(a.name)}</b> <small>${i === 4 ? 'R' : i + 1} · ${a.mana ?? (i === 4 ? 50 : 20)} mana · ${a.cd}s</small><p>${esc(a.text)}</p>`;
            tip.hidden = false;
          };
          b.onmouseenter = (e) => { if (e.sourceCapabilities?.firesTouchEvents) return; show(); };
          b.onfocus = () => { if (!matchMedia('(pointer: coarse)').matches) show(); };
          b.onmouseleave = b.onblur = () => { tip.hidden = true; };
          let press = 0;
          // a long press only reads the tip: it does not cast the ability
          b.ontouchstart = () => { longPressed = false; press = setTimeout(() => { longPressed = true; show(); }, 450); };
          b.ontouchend = (e) => { clearTimeout(press); if (longPressed) { e.preventDefault(); setTimeout(() => { longPressed = false; }, 400); } setTimeout(() => { tip.hidden = true; }, 1600); };
        });
      }
      box.hidden = false;
      box.querySelectorAll('button').forEach((b) => {
        const i = Number(b.dataset.k), a = i === 4 ? cls.ultimate : cls.abilities[i];
        const left = cds[i] ?? 0;
        const cost = a.mana ?? (i === 4 ? 50 : 20);
        const txt = left > 0 ? String(Math.ceil(left)) : '';
        const sp = b.querySelector('.cdn');
        if (sp.textContent !== txt) sp.textContent = txt;
        // the dark sweep shrinks clockwise as the cooldown runs out
        const frac = left > 0 ? Math.min(1, left / a.cd) : 0;
        b.querySelector('.cd').style.setProperty('--f', `${Math.round(frac * 360)}deg`);
        b.classList.toggle('cooling', left > 0);   // not `disabled`: a disabled button gets no hover, so no tooltip
        b.classList.toggle('nomana', mana < cost && !(left > 0));
      });
    },
    progress(done, total, label) {
      $('hudQBar').hidden = !total || total < 2;
      if (!total) return;
      $('hudQFill').style.width = `${Math.round((done / total) * 100)}%`;
      $('hudQText').textContent = label ?? `${done}/${total}`;
    },
    // big centred title for moments: a new floor, a guardian waking, a level up. Queued.
    banner(kicker, title, sub = '', tone = '') {
      bannerQ.push({ kicker, title, sub, tone });
      if (!bannerBusy) nextBanner();
    },
    // a new weapon or outfit: name, what it does, and how it compares with what you had
    reveal(kind, name, lines, color = '#ffd76a') {
      const el = $('hudReveal');
      el.style.setProperty('--glow', color);
      el.innerHTML = `<small>${kind}</small><b>${name}</b>${lines.map((l) => `<span>${l}</span>`).join('')}`;
      el.hidden = false;
      el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
      clearTimeout(revealT);
      revealT = setTimeout(() => { el.hidden = true; }, 4200);
    },
    combo(n) {
      const el = $('hudCombo');
      el.hidden = n < 3;
      if (n < 3) return;
      el.querySelector('b').textContent = `×${n}`;
      el.classList.remove('pop'); void el.offsetWidth; el.classList.add('pop');
    },
    get benchOpen() { return !$('hudBench').hidden; },
    needs(state, { maxHealth = 100, maxMana = 100, xpFrac = 0 } = {}) {
      for (const k of ['health', 'mana']) {
        const el = root.querySelector(`.bar[data-k="${k}"]`);
        const v = Math.round((state[k] / (k === 'health' ? maxHealth : maxMana)) * 100);
        el.querySelector('b').style.width = `${v}%`;
        el.classList.toggle('low', v <= NEEDS.warnAt);
      }
      // the shield sits on top of the life bar, as a bright layer that breaks first
      const sh = root.querySelector('.bar[data-k="health"] em');
      sh.style.width = `${Math.round(Math.min(1, (state.barrier ?? 0) / maxHealth) * 100)}%`;
      $('hudLevel').textContent = `Nível ${state.level ?? 1} · vida ${Math.round(state.health)}/${maxHealth}${state.barrier > 0 ? ` +${Math.round(state.barrier)} escudo` : ''}`;
      $('hudXp').style.width = `${Math.round(Math.min(1, xpFrac) * 100)}%`;
      $('hudFlask').textContent = `Poções ${state.flask}/${FLASK.capacity}`;
    },
    inventory(state) { lastState = state; if (!$('hudBagPanel').hidden) renderBag(state); },
    prompt(label) {
      $('hudPrompt').hidden = !label;
      $('hudUse').hidden = !label;
      if (label) $('hudPrompt').querySelector('span').textContent = label;
    },
    guide(dist, bearing, hint) {
      const g = $('hudGuide');
      if (dist === null || dist === undefined) { g.hidden = true; return; }
      g.hidden = false;
      $('hudArrow').style.transform = `rotate(${(-bearing * 180) / Math.PI}deg)`;
      $('hudDist').textContent = dist < 1000 ? `${Math.round(dist)} m` : `${(dist / 1000).toFixed(1).replace('.', ',')} km`;
      $('hudHint').textContent = hint ?? '';
    },
    // a small ping on the ground that fades (a friend marked this spot)
    ping(text) { hud.toast(text, 'xp'); },
    // the objective's marker: over the target when it is on screen, else an arrow on the edge
    marker(x, y, onScreen, angle, dist) {
      const m = $('hudMarker');
      m.hidden = x === null || x === undefined;
      if (m.hidden) return;
      m.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%)`;
      m.classList.toggle('edge', !onScreen);
      $('hudMarkerArrow').style.transform = onScreen ? '' : `rotate(${angle}rad)`;
      $('hudMarkerText').textContent = dist < 1000 ? `${Math.round(dist)} m` : `${(dist / 1000).toFixed(1).replace('.', ',')} km`;
    },
    toast(msg, kind = '') {
      const t = document.createElement('div');
      t.textContent = msg;
      if (kind) t.className = kind;
      $('hudToasts').append(t);
      setTimeout(() => t.remove(), 3500);
    },
    // a description that does not block movement: shown in the dialogue box with one button
    message(text) {
      hud.dialogue('', text, [{ text: 'Continuar', pick: close }]);
    },
    dialogue(speaker, line, list) {
      $('hudDialogue').hidden = false;
      $('hudSpeaker').textContent = speaker;
      $('hudSpeaker').hidden = !speaker;
      $('hudLine').textContent = line;
      choices = list;
      const box = $('hudChoices');
      box.innerHTML = '';
      list.forEach((c, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = list.length > 1 ? `${i + 1}. ${c.text}` : c.text;
        b.onclick = () => c.pick();
        box.append(b);
      });
      box.querySelector('button')?.focus({ preventScroll: true });
    },
    closeDialogue: close,
    get dialogueOpen() { return !$('hudDialogue').hidden; },
    pick(i) { if (choices[i]) choices[i].pick(); },
    toggleBag,
    // crosshair: neutral, or red with the target's name and health when something is aimed
    aim(target, ranged) {
      const a = $('hudAim');
      a.classList.toggle('on', !!target);
      a.classList.toggle('ranged', ranged);
      $('hudAimLabel').textContent = target ? `${target.name} · ${Math.round(Math.min(1, target.frac) * 100)}%` : '';
    },
    boss(name, frac) {
      $('hudBoss').hidden = !name;
      if (!name) return;
      $('hudBossName').textContent = name;
      $('hudBossBar').style.width = `${Math.round(frac * 100)}%`;
    },
    hurt() {
      const h = $('hudHurt');
      h.classList.remove('on');
      void h.offsetWidth; // restart the fade
      h.classList.add('on');
    },
    // end of an act: a title, the summary and, when there is a next act, a button to begin it
    ending(title, text, next) {
      $('hudEndTitle').textContent = title;
      $('hudEndText').textContent = text;
      const b = $('hudEndNext');
      b.hidden = !next;
      if (next) { b.textContent = next.label; b.onclick = () => { $('hudEnd').hidden = true; next.run(); }; }
      $('hudEnd').hidden = false;
    },
    // a story card: the place's history, read once before stepping into it
    story(kicker, title, lines, done) {
      const at = (id) => document.getElementById(id);
      at('storyKicker').textContent = kicker;
      at('storyTitle').textContent = title;
      const body = at('storyBody');
      body.innerHTML = '';
      for (const l of lines) { const p = document.createElement('p'); p.textContent = l; body.append(p); }
      const b = at('storyGo');
      b.onclick = () => { at('story').hidden = true; done?.(); };
      at('story').hidden = false;
      b.focus({ preventScroll: true });
    },
    reset() { $('hudMarker').hidden = true; close(); $('hudEnd').hidden = true; $('hudBench').hidden = true; toggleBag(false); $('hudToasts').innerHTML = ''; $('hudReveal').hidden = true; $('hudCombo').hidden = true; document.getElementById('story').hidden = true; bannerQ.length = 0; },
  };
  return hud;
}
