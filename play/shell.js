/* The shell of a playable screen: what is around the panel under design.

   A page is its own panel(s) inside <main class="stage">; this script adds the in-game
   screenshot behind it (body data-backdrop), the main interface's HUD (data-hud), the layout
   for the window's shape (data-layout), and the game's icons for every <i data-gi="NAME">
   (the file of that name in art/icons/). The numbers in the HUD are sample state; a page may set window.STATE
   before this script to change them.

   body attributes:
     data-hud       world | settlement | none
     data-backdrop  world | settlement | black | a picture under art/
     data-dim       1: darken the map (for sheets)
     data-active    the rail button that is lit: view_armies, build, alliances, ...
     data-nosel     1: no army box (the settlement view)
   A mark on the screenshot carries its place in the picture's own pixels (1920 x 1080):
   data-mx, data-my the middle, data-mw the width; .map-spot is one that can be clicked.
   ?layout=wide|compact|portrait in the URL forces a layout and leaves out demo.js, which
   makes the pages one game to click through. */
(function () {
  const me = document.currentScript.src;
  const BASE = me.slice(0, me.lastIndexOf('/') + 1);   // play/
  // ?theme=NAME: the look over the same screens (css/themes/NAME.css, loaded after the page's sheets).
  // Tactical by default; ?theme=steel is the plain look. The demo keeps it while clicking through.
  let theme = new URLSearchParams(location.search).get('theme');
  if (window === window.top) {
    if (theme) sessionStorage.setItem('dl2theme', theme); else theme = sessionStorage.getItem('dl2theme');
  }
  if (!theme) theme = 'tactical';
  if (theme !== 'none' && theme !== 'steel' && /^[a-z]+$/.test(theme)) {
    document.write(`<link rel="stylesheet" href="${BASE}../css/themes/${theme}.css">`);
    document.documentElement.dataset.theme = theme;
    // no fades from the plain look to the theme's while it loads
    document.documentElement.classList.add('theme-loading');
    addEventListener('load', () => requestAnimationFrame(() => document.documentElement.classList.remove('theme-loading')));
  }

  // ?dock=bottom: the command rail as a row along the bottom, as the original's console;
  // ?motion=full|reduced|off: the game's uimotion (html[data-motion], css/base.css); kept while
  // clicking through. The feedback every control gives (the flash, a refusal, toasts) is the
  // system's js/motion.js.
  let motion = new URLSearchParams(location.search).get('motion');
  if (window === window.top) {
    if (motion) sessionStorage.setItem('dl2motion', motion); else motion = sessionStorage.getItem('dl2motion');
  }
  if (/^(full|reduced|off)$/.test(motion || '')) document.documentElement.dataset.motion = motion;
  document.write(`<script src="${BASE}../js/motion.js"><\/script><script src="${BASE}screens.js"><\/script>`);

  // ?dock=left (the default) back. Kept while clicking through, like the theme. Portrait
  // has the row at the bottom either way.
  let dock = new URLSearchParams(location.search).get('dock');
  if (window === window.top) {
    if (dock) sessionStorage.setItem('dl2dock', dock); else dock = sessionStorage.getItem('dl2dock');
  }
  if (dock === 'bottom') document.documentElement.dataset.dock = 'bottom';

  // touch (a tablet): html[data-touch], for a finger rather than a mouse (css/game.css, "touch").
  // On by itself where the main pointer is coarse; ?touch=1 forces it on, ?touch=0 off,
  // kept while clicking through like the theme.
  let touch = new URLSearchParams(location.search).get('touch');
  if (window === window.top) {
    if (touch) sessionStorage.setItem('dl2touch', touch); else touch = sessionStorage.getItem('dl2touch');
  }
  if (touch === '1' || (touch !== '0' && matchMedia('(pointer: coarse)').matches)) document.documentElement.dataset.touch = '1';

  const S = Object.assign({
    turn: 12, year: '', player: 'Human', colony: 'Human Landing',
    credits: 1246, creditsDelta: +38,
    research: { name: 'Advanced Medicine', icon: 'tech_advanced_medicine', pct: 62, turns: 3 },
    res: [
      ['food', 'Food', 412, +18], ['wood', 'Wood', 175, +6], ['energy', 'Energy', 96, -4],
      ['iron', 'Iron', 150, +10], ['endurium', 'Endurium', 12, +1, 1], ['antimatter', 'Anti-Matter Pods', 0, 0, 1],
      ['steel', 'Steel', 40, +4], ['triidium', 'Triidium', 6, 0, 1], ['electronics', 'Electronic Parts', 22, +2, 1],
      ['art', 'Art Objects', 3, 0, 1],
    ],
    happy: 380, sad: 52,
    selection: { kind: 'army', icon: 'unit_infantry', name: 'Infantry ×4' },
    /* the port's tooltips (opendeadlock.ini): incomedetail on the credits, the
       turn's own parts (taxes + trade + upkeep = the next turn's change); moraledetail
       on the citizens, CalcTerritoryMorale's non-zero parts (62 - 2 = 60);
       richtooltips on the satellite map over one of our own territories */
    income: { taxes: +74, trade: +12, upkeep: -48 },
    morale: { now: 62, next: 60, parts: [['Taxes', -4], ['Crowding', -1], ['Culture', +2], ['Art', +1]], riots: 20 },
    territoryTip: 'Plains\nOwned by: Human\nPop 432/500, morale 62, food 412 (colonists eat 22 a turn)',
    /* hotseat (several humans at one computer): the main panel's player items, the race of
       each player, checked when that player's turn is done (DrawWhosDone); shown when the
       page sets body data-hotseat="1". `you`: the human at the computer now */
    seats: [['tarth', 'Tarth', 1], ['human', 'Human', 0, 1], ['uva_mosk', 'Uva Mosk', 1], ['chcht', "ChCh't", 1]],
  }, window.STATE || {});
  const DEMO = window === window.top && !location.search.includes('layout=');
  if (DEMO) {
    try { Object.assign(S, JSON.parse(sessionStorage.getItem('dl2demo') || '{}').state || {}); } catch (e) {}
    S.research = Object.assign({}, S.research);
  }

  /* ------------------------------------------------------------ icons */
  // art/icons.js lists what is in art/icons/; a name that is not shows as a box with the name
  const ICONS = new Set(window.DS_ICONS || []);
  function gi(name, cls, title) {
    // the game draws money as the letter, in gold (platform/modern_hud.c mh_button)
    if (name === 'taxes' || name === 'credits') return `<span class="gi cash ${cls || ''}" title="${title || ''}">$</span>`;
    if (ICONS.has(name)) return `<img class="gi gi-${name} ${cls || ''}" src="${BASE}../art/icons/${name}.png" alt="${title || name}" title="${title || ''}">`;
    return `<span class="gi missing ${cls || ''}" title="${title || name}">${name.replace(/_/g, ' ').slice(0, 14)}</span>`;
  }
  window.gi = gi;
  function fillIcons(root) {
    root.querySelectorAll('i[data-gi]').forEach(el => {
      const t = document.createElement('template');
      t.innerHTML = gi(el.dataset.gi, el.className, el.title);
      el.replaceWith(t.content.firstChild);
    });
  }

  /* ------------------------------------------------------------ layout */
  const q = new URLSearchParams(location.search);
  const body = document.body;
  function layout() {
    const forced = q.get('layout');
    const w = innerWidth, h = innerHeight;
    // the game's rule (modern.c): taller than wide portrait; narrower than 16:10, or under 1100 points, compact
    body.dataset.layout = forced || (h > w ? 'portrait' : w / h < 1.6 || w < 1100 ? 'compact' : 'wide');
  }
  layout(); addEventListener('resize', layout);

  /* ------------------------------------------------------------ backdrop */
  const BACKDROPS = { world: 'backdrops/world.webp', settlement: 'backdrops/settlement.webp', black: '' };
  const bdName = body.dataset.backdrop || 'world';
  const bd = document.createElement('div');
  bd.className = 'backdrop' + (body.dataset.dim ? ' dim' : '');
  const bdFile = bdName in BACKDROPS ? BACKDROPS[bdName] : bdName;
  if (bdFile) bd.style.backgroundImage = `url("${BASE}../art/${bdFile}")`;
  body.prepend(bd);

  // the marks on the screenshot follow it: laid as background-size: cover does
  function placeMarks() {
    const W = innerWidth, H = innerHeight, k = Math.max(W / 1920, H / 1080);
    document.querySelectorAll('[data-mx]').forEach(e => {
      e.style.left = (W - 1920 * k) / 2 + e.dataset.mx * k + 'px'; e.style.top = (H - 1080 * k) / 2 + e.dataset.my * k + 'px';
      if (e.dataset.mw) { e.style.width = e.dataset.mw * k + 'px'; e.style.height = e.dataset.mw * k / 2 + 'px'; }
    });
  }
  placeMarks(); addEventListener('resize', placeMarks);

  /* ------------------------------------------------------------ HUD */
  const hudKind = body.dataset.hud || 'world';
  const fmt = n => (n > 0 ? '+' : '') + n;
  const hud = document.createElement('div');
  hud.className = 'hud';
  let h = '';
  if (hudKind !== 'none') {
    /* what the original's bottom panel shows, no more: every stock, always, and of the
       changes per turn only a falling one (the rest are in each tooltip); the citizens
       are the Morale Change button */
    const tip = (t, v, d) => `${t}: ${v}${d ? ' (' + fmt(d) + ' a turn)' : ''}`;
    const res = S.res.map(([k, t, v, d]) =>
      `<div class="res${v || d ? '' : ' zero'}" title="${tip(t, v, d)}">${gi(k, '', t)}<span class="res-n"><b class="fig">${v}</b><small class="delta${d > 0 ? ' up' : d < 0 ? ' down' : ''}">${(d || 0) >= 0 ? "+" : ""}${d || 0}</small></span></div>`).join('');
    // incomedetail: the credits' tooltip adds up the next turn (the original had none)
    const I = S.income, credTip = I ? `Treasury ${S.credits}, next turn ${fmt(S.creditsDelta)}\nTaxes ${fmt(I.taxes)}, trade ${fmt(I.trade)}, upkeep ${fmt(I.upkeep)}\nNot counted: purchases, shipping, the production queues`
      : tip('Credits', S.credits.toLocaleString('en'), S.creditsDelta);
    // moraledetail: the button's own name, then the parts (a tooltip's first line keeps its key cap)
    const M = S.morale, moraleTip = 'Morale Change (F10)' + (M ? `\nMorale ${M.now}, next turn ${M.next}\n` + M.parts.map(([n, v]) => `${n} ${fmt(v)}`).join('\n')
      + `\nRiots possible below ${M.riots}` + (M.defect ? `\nColonists may defect: ${M.defect}% a turn` : '') : '');
    // hotseat: which human is at the computer, a check on each player whose turn is done
    const seats = body.dataset.hotseat && S.seats ? `<div class="panel hud-seats">${S.seats.map(([k, n, done, you], i) =>
        `<span class="seat${you ? ' you' : ''}${done ? ' done' : ''}" title="Player ${i + 1}, the ${n}">${gi('race_' + k + '_mini', '', n)}${you ? `<b>Player ${i + 1}</b>` : ''}${done ? '<i class="ok">✓</i>' : ''}</span>`).join('')}</div>` : '';
    h += `<div class="hud-top">
      <div class="panel res-bar grow">${res}
        <span class="res-sep"></span><button class="res res-morale" title="${moraleTip}">${gi('happy', '', 'Happy Citizens')}<b>${S.happy}</b>${gi('sad', '', 'Sad Citizens')}<b class="down">${S.sad}</b></button>
      </div>
      <div class="panel credits" title="${credTip}">${gi('credits', 's dollar', 'Credits')}${S.credits.toLocaleString('en')}</div>
      <div class="panel hud-research" title="Research Bar">${gi(S.research.icon || 'research')}<div class="grow"><div class="t">${S.research.name}</div><div class="bar violet"><i style="width:${S.research.pct}%"></i></div></div></div>
      <div class="panel turn-chip">Turn <b>${S.turn}</b></div>${seats}
      <button class="panel btn icon" title="Options (F2)">${gi('options')}</button>
    </div>`;
  }
  if (hudKind === 'world' || hudKind === 'settlement') {
    const act = body.dataset.active || '';
    // the rail is sorted by what a button opens (DESIGN.md, "The rail"): a side panel or a
    // full screen; the tooltip's second line says which (data-opens)
    const OPENS = { side: 'Opens a side panel', full: 'Opens full screen' };
    const b = (k, t, key, opens, badge) => `<button class="btn icon${act === k ? ' on' : ''}"${opens ? ` data-opens="${opens}"` : ''} title="${t}${key ? ' (' + key + ')' : ''}${opens ? '\n' + OPENS[opens] : ''}">${gi(k, '', t)}${badge ? `<span class="badge">${badge}</span>` : ''}</button>`;
    h += `<div class="panel hud-rail">
      ${b(hudKind === 'world' ? 'settlement_view' : 'world_view', hudKind === 'world' ? 'Settlement / Colony' : 'World map', 'Home')}
      <div class="sep"></div>
      ${b('build', 'Build', 'F4', 'side')}${b('taxes', 'Taxes', 'F9', 'side')}
      ${b('chat', 'Chat', 'F8', 'side')}${b('event_log', 'Event Log', 'F6', 'side')}${b('scenario_status', 'Scenario Status', 'F3', 'side')}
      <div class="sep"></div>
      ${b('colony_assistant', 'Colony Assistant', 'F12', 'full')}${b('research', 'Research', 'F7', 'full')}
      ${b('black_market', 'Black Market', 'F11', 'full')}${b('alliances', 'Alliances', 'F5', 'full')}
      <div class="sep"></div>
      ${b('help', 'Help', 'F1', 'side')}
    </div>`;
    h += `<div class="panel hud-mini" title="Satellite View"><div class="map" title="${S.territoryTip || ''}" style="background-image:url('${BASE}../art/backdrops/minimap.webp')"></div>
      <div class="tools"><button class="btn icon" title="Change Resource View">${gi('change_resource_view', 's')}</button><span class="grow"></span>
        <button class="btn icon" title="Colony/Global Resources">${gi('colony_global_resources', 's')}</button>
        <button class="btn icon" title="Unit / Resources">${gi('unit_resources', 's')}</button>
</div></div>`;
    h += `<button class="btn primary end-turn" title="End Turn (Enter)">End turn</button>`;
    const sel = S.selection;
    if (sel && !body.dataset.nosel)
      // the original's army box: the army's picture and the two buttons beside it
      h += `<div class="panel hud-sel">${gi(sel.icon, 'l', sel.name)}
        <button class="btn icon" title="View Armies">${gi('view_armies', 's')}</button>
        <button class="btn icon" title="Destroy">${gi('destroy', 's')}</button></div>`;
  }
  hud.innerHTML = h;
  body.insertBefore(hud, bd.nextSibling);
  // a new turn (world.html#turn): the banner sweeps across under the resource bar
  if (location.hash === '#turn' && hudKind !== 'none') {
    const t = document.createElement('div');
    t.className = 'turn-banner'; t.textContent = 'Turn ' + (S.turn || 14);
    hud.append(t); t.addEventListener('animationend', () => t.remove());
  }

  /* ------------------------------------------------------------ window corners */
  // Help then close, the last things in a window's head (css/components.css, "every window's corner")
  document.querySelectorAll('.panel-head[data-help], .panel-head[data-close]').forEach(h => {
    if (h.dataset.help) h.insertAdjacentHTML('beforeend', `<button class="btn icon win-help" title="${h.dataset.help}">${gi('help', '', h.dataset.help)}</button>`);
    if (h.dataset.close) h.insertAdjacentHTML('beforeend', `<button class="btn icon win-close" title="${h.dataset.close} (Esc)">${gi('cancel', '', h.dataset.close)}</button>`);
  });

  /* ------------------------------------------------------------ a tooltip shown in the picture */
  // body data-showtip="credits|morale|mini": shows that tooltip as if the
  // pointer were on it (the satellite map's over the player's own territory)
  const SHOWN = { credits: '.hud .credits', morale: '.hud .res-morale', mini: '.hud-mini .map' };
  function showTip() {
    document.querySelectorAll('.tip.shown').forEach(t => t.remove());
    const host = SHOWN[body.dataset.showtip] && document.querySelector(SHOWN[body.dataset.showtip]);
    if (!host) return;
    const text = host.getAttribute('title') || host.dataset.tip || '';
    const t = document.createElement('div'); t.className = 'tip live shown';
    const [first, ...rest] = text.split('\n'), m = first.match(/^(.*) \((F\d+|Esc|Enter|Home|End|PgUp|PgDn|Tab|[A-Z])\)$/);
    t.textContent = (m ? m[1] : first);
    if (m) { const k = document.createElement('span'); k.className = 'kbd'; k.textContent = m[2]; t.append(k); }
    if (rest.length) t.append('\n' + rest.join('\n'));
    body.append(t);
    const r = host.getBoundingClientRect(), w = t.getBoundingClientRect(), g = 8;
    let x = r.left + r.width / 2 - w.width / 2, y = r.bottom + g;
    if (body.dataset.showtip === 'mini') { x = r.left + r.width * .3 - w.width; y = r.top + r.height * .55 - w.height; }   // at the pointer, over Human Landing
    t.style.left = Math.max(g, Math.min(x, innerWidth - w.width - g)) + 'px';
    t.style.top = Math.max(g, y) + 'px';
  }
  if (body.dataset.showtip) { addEventListener('load', showTip); addEventListener('resize', showTip); }

  fillIcons(document);
  // a page can ask to be told when the shell is done (to draw icons into its own HTML)
  if (window.onShell) window.onShell({ gi, S, BASE });
  window.SHELL = { gi, S, BASE };
  /* ------------------------------------------------------------ the tooltip */
  // the original's Balloon Help: at once, unlike the browser's. A title moves to data-tip
  // while the pointer is on it, or the browser would show its own as well.
  if (DEMO) {
    body.dataset.demo = '1';
    const KEY = /^(.*) \((F\d+|Esc|Enter|Home|End|PgUp|PgDn|Tab|[A-Z])\)$/;
    const tip = document.createElement('div'); tip.className = 'tip live demo-ui'; tip.hidden = true; body.append(tip);
    let held = [], timer, touched = 0;
    const release = () => { held.forEach(e => { e.title = e.dataset.tip; delete e.dataset.tip; }); held = []; clearTimeout(timer); tip.hidden = true; };
    const hover = (e, wait) => {
      const chain = [];
      for (let el = e.target; el && el.getAttribute; el = el.parentElement) if (el.getAttribute('title') || el.dataset.tip) chain.push(el);
      // a button speaks for its picture, and a block for the icon in it
      const host = chain.find(el => el.tagName === 'BUTTON') || chain.find(el => el.tagName !== 'IMG') || chain[0];
      if (host && host === held.host) return;
      release();
      if (!host) return;
      const text = host.title;
      chain.forEach(el => { el.dataset.tip = el.title; el.removeAttribute('title'); });
      held = chain; held.host = host;
      // a tooltip of several lines (the port's incomedetail, moraledetail, richtooltips): the key cap on the first
      const [first, ...rest] = text.split('\n'), m = first.match(KEY);
      tip.textContent = m ? m[1] : first;
      if (m) { const k = document.createElement('span'); k.className = 'kbd'; k.textContent = m[2]; tip.append(k); }
      if (rest.length) tip.append('\n' + rest.join('\n'));
      document.querySelectorAll('.tip.shown').forEach(t => t.remove());
      timer = setTimeout(() => {
        tip.hidden = false;
        const r = host.getBoundingClientRect(), t = tip.getBoundingClientRect(), g = 8;
        let x = r.left + r.width / 2 - t.width / 2, y = r.bottom + g;
        if (host.closest('.hud-rail') && body.dataset.layout !== 'portrait' && document.documentElement.dataset.dock !== 'bottom') { x = r.right + g * 1.5; y = r.top + r.height / 2 - t.height / 2; }
        else if (y + t.height > innerHeight - g) y = r.top - t.height - g;
        tip.style.left = Math.max(g, Math.min(x, innerWidth - t.width - g)) + 'px';
        tip.style.top = Math.max(g, y) + 'px';
      }, wait);
    };
    // a tap sends a mouseover too: no tooltip for it, a finger asks by holding
    document.addEventListener('mouseover', e => { if (Date.now() - touched > 800) hover(e, 90); });
    document.addEventListener('mouseleave', release);
    addEventListener('pagehide', release);
    document.addEventListener('mousedown', () => { if (Date.now() - touched > 800) { clearTimeout(timer); tip.hidden = true; } }, true);

    /* hold (touch): a finger held still for half a second shows the tooltip and does
       what a right click does (the page's contextmenu: a tech's details, a building put
       back); the tap that would follow is dropped. The tooltip stays until the next touch. */
    let hold, eaten = false, down = false, x0, y0;
    document.addEventListener('pointerdown', e => {
      if (e.pointerType !== 'touch') return;
      touched = Date.now(); down = true; eaten = false; release(); clearTimeout(hold);
      x0 = e.clientX; y0 = e.clientY;
      const at = e.target;
      hold = setTimeout(() => {
        eaten = true;
        hover({ target: at }, 0);
        at.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, clientX: x0, clientY: y0 }));
      }, 500);
    }, true);
    document.addEventListener('pointermove', e => { if (e.pointerType === 'touch' && Math.hypot(e.clientX - x0, e.clientY - y0) > 10) clearTimeout(hold); }, true);
    document.addEventListener('pointerup', e => { if (e.pointerType === 'touch') { clearTimeout(hold); down = false; touched = Date.now(); } }, true);
    document.addEventListener('pointercancel', () => { clearTimeout(hold); down = false; }, true);
    // (on window, so as to come before demo.js's own click handler)
    addEventListener('click', e => { if (eaten) { eaten = false; e.preventDefault(); e.stopImmediatePropagation(); } }, true);
    // the browser's own menu for a held finger (Android) is the hold's: not shown, not passed on
    document.addEventListener('contextmenu', e => { if (e.isTrusted && down) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  }

  /* the game's toast (toasts, on by default; the system's .toast, js/motion.js, placed by
     game.css's .game-toast): one at a time, timed as the port times it, held under the
     pointer, the next click takes it down (not the click that put it up). body
     data-toast="title|text|pic|info" draws one that stays, for the gallery. */
  window.gameToast = ({ title, text, pic = 1, info = false, stay = false }) =>
    DS.toast({ title, text, info, stay, cls: 'game-toast', pic: `${BASE}../art/pictures/ME01_${9000 + pic}_0_0.png` });
  if (document.body.dataset.toast) addEventListener('DOMContentLoaded', () => {
    const [title, text, pic, info] = document.body.dataset.toast.split('|');
    gameToast({ title, text, pic: +pic || 1, info: info === 'info', stay: true });
  });

  if (DEMO) addEventListener('DOMContentLoaded', () => { const d = document.createElement('script'); d.src = BASE + 'demo.js'; document.body.append(d); });
})();
