// The controls of a recorded screen, working: a check box is ticked, one of several chosen, a slider
// dragged, a figure stepped, a field typed into, a list opened. No rule of the game runs behind them.
// tools/extract/controls.json says which control does what (data-do); the looks are the page's own:
// what the game drew on the chosen one of several moves to the one clicked.
(() => {
  const SVG = 'http://www.w3.org/2000/svg', px = v => parseFloat(v) || 0;
  const make = (tag, cls, css) => { const e = document.createElement(tag); if (cls) e.className = cls; Object.assign(e.style, css); return e; };

  // everything is placed by left and top in what holds it
  function at(e) {
    let x = px(e.style.left), y = px(e.style.top);
    for (let p = e.parentElement; p && !p.classList.contains('stage'); p = p.parentElement) x += px(p.style.left), y += px(p.style.top);
    const w = e.style.width ? px(e.style.width) : e.tagName === 'svg' ? px(e.getAttribute('width')) : e.offsetWidth;
    const h = e.style.height ? px(e.style.height) : e.tagName === 'svg' ? px(e.getAttribute('height')) : e.offsetHeight;
    return { x, y, w, h };
  }
  const put = (e, x, y) => { const now = at(e); e.style.left = px(e.style.left) + x - now.x + 'px'; e.style.top = px(e.style.top) + y - now.y + 'px'; };
  const near = (a, b, by = 1.6) => Math.abs(a - b) <= by;
  const stageOf = hit => hit.closest('.stage');
  const all = stage => [...stage.querySelectorAll('div > i, div > b, div > svg, div > img')];
  const within = (b, c, by) => b.x >= c.x - by && b.y >= c.y - by && b.x + b.w <= c.x + c.w + by && b.y + b.h <= c.y + c.h + by;
  const parts = hit => { const c = at(hit); return all(stageOf(hit)).map(e => ({ e, ...at(e) })).filter(b => within(b, c, 3)); };

  // a text set anew: at the same left, middle or right of its place
  function say(b, text, middle) {
    const x = at(b).x + b.offsetWidth / 2;
    b.textContent = text;
    if (middle) b.style.left = px(b.style.left) + x - (at(b).x + b.offsetWidth / 2) + 'px';
  }

  // one of several: what marks the chosen one goes to the one clicked
  // how a thing looks: its style but for its place (a border of a token has no parts to read)
  const PLACE = ['left', 'top', 'width', 'height', 'clipPath'];
  function look(e, to) {
    const put = make('i', '', {}); put.style.cssText = e.style.cssText;
    for (const k of PLACE) put.style[k] = '';
    if (to === undefined) return put.style.cssText;
    const at = PLACE.map(k => e.style[k]);
    e.style.cssText = to;
    PLACE.forEach((k, i) => { e.style[k] = at[i]; });
  }
  function choose(hit) {
    const cells = [...stageOf(hit).querySelectorAll(`a.hit[data-g="${hit.dataset.g}"]`)];
    const has = new Map(cells.map(c => [c, parts(c)]));
    const marks = c => has.get(c).filter(p => p.e.tagName !== 'B' && p.e.tagName !== 'IMG' && !p.e.querySelector('img')).length;
    let on = cells.find(c => 'now' in c.dataset);
    if (!on) {
      const most = Math.max(...cells.map(marks)), top = cells.filter(c => marks(c) === most);
      if (top.length === 1 && cells.length > 1) on = top[0];
    }
    if (!on && cells.length > 2) {      // all marked alike: the one whose name has a colour of its own
      const colour = c => has.get(c).find(p => p.e.tagName === 'B')?.e.style.color, all = cells.map(colour);
      const odd = cells.filter((c, i) => all.filter(k => k === all[i]).length === 1);
      if (odd.length === 1) on = odd[0];
    }
    if (!on) return false;
    if (on === hit) return true;
    const A = at(on), B = at(hit), a = has.get(on), b = has.get(hit), rest = cells.filter(c => c !== on && c !== hit);
    const rel = (p, c) => ({ x: p.x - c.x, y: p.y - c.y, r: c.x + c.w - p.x - p.w });
    const twins = (p, c, list, C) => list.filter(q => {
      if (q.e.tagName !== p.e.tagName || q.used) return false;
      const m = rel(p, c), n = rel(q, C);
      return near(m.y, n.y) && near(p.h, q.h) && near(m.x, n.x) && (near(p.w, q.w) || near(m.r, n.r));
    });
    const edge = e => e.style.cssText.includes('border:');      // a fill and an edge are often of one size
    const twin = (p, c, list, C) => twins(p, c, list, C).find(q => edge(q.e) === edge(p.e));
    const texts = [a, b].map(l => l.filter(p => p.e.tagName === 'B'));
    texts[0].forEach((p, i) => {
      const q = texts[1][i]; if (!q) return;
      // a colour all the others have is the state's; one of its own (a value in red) stays
      const others = rest.map(c => has.get(c).filter(r => r.e.tagName === 'B')[i]?.e.style.color).filter(Boolean);
      if (others.some(c => c !== q.e.style.color)) return;
      [p.e.style.color, q.e.style.color] = [q.e.style.color, p.e.style.color];
      [p.e.className, q.e.className] = [q.e.className, p.e.className];
    });
    for (const p of a) {
      const e = p.e;
      if (e.tagName === 'B' || e.tagName === 'IMG' || e.querySelector('img')) continue;
      const q = twin(p, A, b, B);
      if (q) {
        q.used = true;
        const same = rest.flatMap(c => twins(p, A, has.get(c), at(c)));
        if (same.length && !same.some(r => look(r.e) === look(q.e))) continue;   // its own: a swatch
        { const l = look(e); look(e, look(q.e)); look(q.e, l); }
        continue;
      }
      if (p.w <= 1.5 || rest.some(c => twin(p, A, has.get(c), at(c)))) continue;      // a line between two of them
      const m = rel(p, A), wide = near(m.r, m.x, 4) && p.w > A.w * .8;
      const first = b.find(r => r.e.tagName === 'B')?.e;
      if (first) first.parentElement.insertBefore(e, first); else b.at(-1)?.e.after(e);
      if (wide) e.style.width = B.w - (A.w - p.w) + 'px';
      put(e, B.x + m.x, B.y + m.y);
    }
    delete on.dataset.now; hit.dataset.now = '';
    return true;
  }

  // a check box: the edge in the accent and the tick (check_row, check_box, draw_control)
  function tick(hit) {
    const c = at(hit), list = all(stageOf(hit)).map(e => ({ e, ...at(e) })).filter(b => within(b, c, 14));
    const ring = list.find(b => b.e.style.cssText.includes('border:') && near(b.w, b.h) && b.w > 12 && b.w < 27);
    if (!ring) return false;
    const mark = list.find(b => b.e.tagName === 'svg' && within(b, ring, 1)), s = ring.w, fill = list.find(b => b.e !== ring.e && near(b.w, s) && near(b.x, ring.x) && near(b.y, ring.y));
    const plain = 'color-mix(in srgb,var(--cyan) 35%,#0000)', settings = !!ring.e.closest('.draw_control');
    if (mark) mark.e.remove();
    else {
      const e = document.createElementNS(SVG, 'svg'), path = document.createElementNS(SVG, 'path');
      e.setAttribute('width', s); e.setAttribute('height', s);
      path.setAttribute('d', `M${s * .24} ${s * .53}L${s * .43} ${s * .72}L${s * .78} ${s * .3}`);
      path.style.cssText = `stroke:var(--cyan);stroke-width:${s * .1}`;
      e.style.left = ring.e.style.left; e.style.top = ring.e.style.top;
      e.append(path); ring.e.after(e);
    }
    ring.e.style.border = `1px solid ${mark ? plain : 'var(--cyan)'}`;
    if (settings && fill) fill.e.style.background = mark ? 'var(--tactical-field)' : 'color-mix(in srgb,var(--cyan) 15%,#0000)';
    return true;
  }

  const row = (hit, test) => { const c = at(hit); return all(stageOf(hit)).filter(e => e.tagName === 'B').map(e => ({ e, ...at(e) })).filter(b => near(b.y + b.h / 2, c.y + c.h / 2, 8) && test(b, c)); };

  // a slider with ticks (draw_control's): its parts, the tick it is at, how to put it at another
  function ticked(hit) {
    const own = hit.closest('.stage'), c = at(hit), box = [...own.querySelectorAll('.draw_control')].find(d => within(c, at(d), 20));
    if (!box) return null;
    const p = [...box.querySelectorAll(':scope > i')].map(e => ({ e, ...at(e) })), bars = p.filter(b => near(b.h, 4, .5) && b.w > 2).sort((a, b) => b.w - a.w);
    const ticks = p.filter(b => b.w <= 1.5 && near(b.h, 5, .5)), knob = p.filter(b => near(b.w, b.h, .5) && b.w > 15 && b.w < 24), num = box.querySelector(':scope > b');
    if (!bars.length || ticks.length < 2 || !knob.length || !num) return null;
    const mid = knob[0].x + knob[0].w / 2, now = ticks.reduce((k, t, i) => Math.abs(t.x - mid) < Math.abs(ticks[k].x - mid) ? i : k, 0);
    box.dataset.unit ??= parseFloat(num.textContent) / (now || 1);
    return { ticks, now, go(i) {
      i = Math.max(0, Math.min(ticks.length - 1, i));
      const x = ticks[i].x + .5, on = look(ticks[0].e), off = 'background: color-mix(in srgb,var(--cyan) 35%,#0000)';
      for (const k of knob) put(k.e, x - k.w / 2, k.y);
      if (bars[1]) bars[1].e.style.width = x - bars[0].x + 'px';
      ticks.forEach((t, k) => look(t.e, k <= i ? on : off));
      say(num, num.textContent.replace(/[\d.]+/, Math.round(i * box.dataset.unit)), true);
    } };
  }

  // a figure one down or up: the number between the two
  function step(hit) {
    const up = /^(\+|More|Raise.*)$/.test(hit.title), c = at(hit), s = ticked(hit);
    if (s) { s.go(s.now + (up ? 1 : -1)); return true; }
    const num = row(hit, b => /\d/.test(b.e.textContent) && (up ? b.x + b.w <= c.x + 2 : b.x >= c.x + c.w - 2))
      .sort((a, b) => Math.abs(a.x - c.x) - Math.abs(b.x - c.x))[0];
    if (!num) return false;
    say(num.e, num.e.textContent.replace(/[\d,]+/, n => Math.max(0, +n.replaceAll(',', '') + (up ? 1 : -1))), true);
    return true;
  }

  // a slider: the track, what is done of it, the knob, the percent beside it (volume)
  function slide(hit, clientX) {
    const s = ticked(hit);
    if (s) {
      const r = hit.getBoundingClientRect(), c = at(hit), x = c.x + (clientX - r.left) / r.width * c.w;
      s.go(s.ticks.reduce((k, t, i) => Math.abs(t.x - x) < Math.abs(s.ticks[k].x - x) ? i : k, 0));
      return;
    }
    const p = parts(hit).filter(b => b.e.tagName === 'I'), bars = p.filter(b => b.h < 6).sort((a, b) => b.w - a.w), knob = p.find(b => b.h > 6 && near(b.w, b.h));
    if (bars.length < 2 || !knob) return;
    const box = hit.getBoundingClientRect(), t = Math.max(0, Math.min(1, (clientX - box.left) / box.width)), track = bars[0], c = at(hit);
    // the shorter bar over the longer; full, both are as long: the later drawn is on top
    const done = bars.find(b => b !== track && track.e.compareDocumentPosition(b.e) & 4) || bars[1], ground = done === track ? bars[1] : track;
    done.e.style.width = ground.w * t + 'px';
    put(knob.e, ground.x + ground.w * t - knob.w / 2, knob.y);
    const pct = row(hit, b => b.x >= c.x + c.w && b.x < c.x + c.w + 40 && /%/.test(b.e.textContent))[0];
    if (pct) pct.e.textContent = Math.round(t * 100) + '%';
  }

  // a field: a real one over it while it is typed into; Enter keeps, Esc does not
  function type(hit) {
    const c = at(hit), text = parts(hit).filter(b => b.e.tagName === 'B').sort((a, b) => b.w - a.w)[0];
    const css = text ? getComputedStyle(text.e) : null, middle = text && text.x - c.x > 12 && near(text.x - c.x, c.x + c.w - text.x - text.w, 3);
    const grey = text && /faint/.test(text.e.style.color);
    const f = make('input', 'typing', { left: c.x + 'px', top: c.y + 'px', width: c.w + 'px', height: c.h + 'px', textAlign: middle ? 'center' : 'left',
      paddingLeft: middle ? 0 : (text ? text.x - c.x - 1 : 8) + 'px', fontSize: css?.fontSize || '14px', fontWeight: css?.fontWeight || 400, color: grey || !css ? 'var(--text)' : css.color });
    f.value = text && !grey ? text.e.textContent : '';
    f.setAttribute('aria-label', hit.title);
    const was = f.value;
    if (text) text.e.style.visibility = 'hidden';
    let over = false;
    const end = keep => {
      if (over) return; over = true;
      f.remove();
      if (text) text.e.style.visibility = '';
      if (!keep || f.value === was || !f.value) return;
      let b = text?.e;
      if (!b) { b = make('b', '', { left: c.x + 8 + 'px', top: c.y + c.h / 2 - 9 + 'px', fontSize: '14px' }); stageOf(hit).append(b); }
      if (grey) b.style.color = 'var(--text)';
      say(b, f.value, middle);
    };
    f.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter') end(true); if (e.key === 'Escape') end(false); });
    f.addEventListener('blur', () => end(true));
    stageOf(hit).append(f); f.focus(); f.select();
  }

  // a list (dd_draw in the game's modern_lobby.c: rows of 40, the chosen one blue)
  const TEAMS = ['', '#e9955a', '#a991f2', '#5fd0c0', '#e979ad'];
  let menu = null;
  const shut = () => { menu?.remove(); menu = null; };
  function list(hit) {
    const name = hit.title.replace(/ \d+$/, ''), rows = window.DS_MENUS[name], c = at(hit), stage = stageOf(hit), team = name === 'Team';
    const chip = team && [...stage.querySelectorAll('.team_chip')].find(e => within(at(e), c, 2));
    const text = parts(hit).find(b => b.e.tagName === 'B' && !b.e.closest('.team_chip'))?.e;
    const now = team ? (chip ? +chip.textContent.trim() || 0 : 0) : rows.findIndex(r => r[0] === text?.textContent);
    const w = Math.max(c.w, team ? 130 : 250), h = rows.length * 40 + 8, high = px(stage.style.height), wide = px(stage.style.width);
    menu = make('div', 'menu', { left: Math.max(8, Math.min(wide - w - 8, c.x)) + 'px', width: w + 'px', height: h + 'px',
      top: (c.y + c.h + h + 8 > high ? Math.max(8, c.y - h - 4) : c.y + c.h + 4) + 'px' });
    rows.forEach((r, k) => {
      const b = make('button', k === now ? 'on' : '', { top: 4 + k * 40 + 'px' });
      if (team) { const s = make('span', 'chip', { background: TEAMS[k] || 'none', color: k ? '#10161e' : 'var(--text-faint)' }); s.textContent = k || '-'; b.append(s); }
      const t = document.createElement('span'); t.textContent = r[0];
      if (r[1]) { const s = document.createElement('small'); s.textContent = r[1]; t.append(s); }
      b.append(t);
      b.onclick = () => {
        if (chip) {
          const p = at(chip), x = c.x + (k ? 9 : 17), y = c.y + (c.h - 20) / 2;
          chip.replaceChildren(); chip.style.width = chip.style.height = '20px'; put(chip, x, y);
          if (k) chip.append(make('i', '', { left: 0, top: 0, width: '20px', height: '20px', background: TEAMS[k] }));
          const n = make('b', k ? 'f1' : '', { left: k ? '6.9px' : 0, top: '1.5px', fontSize: k ? '12px' : '13px', color: k ? '#10161e' : 'var(--text-faint)' });
          n.textContent = k || '-'; chip.append(n);
        } else if (text) text.textContent = r[0];
        shut();
      };
      menu.append(b);
    });
    stage.append(menu); menu.querySelector('.on, button').focus();
  }

  const flash = a => { a.classList.remove('flash'); void a.offsetWidth; a.classList.add('flash'); };
  const does = { one: choose, box: tick, step, text: type, menu: list, slide: () => {} };
  addEventListener('click', e => {
    if (menu && !menu.contains(e.target)) { shut(); return; }
    const a = e.target.closest?.('a.hit:not([href])');
    if (!a) return;
    if (!a.dataset.do || does[a.dataset.do](a) === false) flash(a);
  });
  addEventListener('pointerdown', e => {
    const a = e.target.closest?.('a.hit[data-do="slide"]');
    if (!a) return;
    a.setPointerCapture(e.pointerId); slide(a, e.clientX);
    a.onpointermove = m => slide(a, m.clientX);
    a.onpointerup = a.onpointercancel = () => { a.onpointermove = null; };
  });
  // Esc shuts a list before it closes the screen (js/screen.js, after this file)
  addEventListener('keydown', e => {
    if (e.key === 'Escape' && menu) { shut(); e.stopImmediatePropagation(); }
    else if ((e.key === 'Enter' || e.key === ' ') && e.target.matches?.('a.hit:not([href])')) { e.preventDefault(); e.target.click(); }
  });
  for (const a of document.querySelectorAll('a.hit:not([href])')) a.tabIndex = 0;
})();
