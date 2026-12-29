/* The playable screens: shell.js loads this when a page is opened on its own, and the pages
   become one game to click through. The HUD's buttons open their screens, Done / Cancel / OK
   go back, End Turn advances the turn. Inside a screen, tabs, lists, radio buttons, check
   boxes and sliders respond; the figures are sample state, no rule of the game runs here.

   Which button goes where is the table R below, matched against a button's tooltip (its
   title, the original's) or its text. A screen that is not in screens.js answers with a toast.
   The turn, credits, research and the way back are in sessionStorage. */
(function () {
  const { S, BASE } = window.SHELL;
  const page = location.pathname.split('/').pop().replace(/\.html$/, '');
  const body = document.body;
  const HERE = new Set(window.SCREENS.map(x => x.file));
  const FRONT = ['main-menu'];

  /* ------------------------------------------------------------ state */
  const store = (() => { try { return JSON.parse(sessionStorage.getItem('dl2demo') || '{}'); } catch (e) { return {}; } })();
  store.stack = store.stack || [];
  store.state = store.state || {};
  const save = () => sessionStorage.setItem('dl2demo', JSON.stringify(store));
  const setState = o => { Object.assign(store.state, o); save(); };

  /* ------------------------------------------------------------ navigation */
  const baseView = () => body.dataset.hud === 'settlement' ? 'settlement' : 'world';
  function go(to, opts = {}) {
    const [pg, at] = to.split('#');   // 'settings#game': a page, at a section
    to = pg;
    if (to === page && !opts.force) return;
    if (!HERE.has(to)) return toast(`${to.replace(/-/g, ' ').replace(/^./, c => c.toUpperCase())}: <span class="dim">this screen is not playable yet</span>`);
    let st = store.stack;
    if (opts.reset) st = [];
    else if (opts.rail) st = (page === 'world' || page === 'settlement') ? [page] : [baseView()];
    else {
      const i = st.lastIndexOf(to);
      st = i >= 0 ? st.slice(0, i) : st.concat(page);   // going back to a page already on the way
    }
    store.stack = st.filter(p => p !== to);
    if (opts.say) store.say = opts.say;
    save();
    location.href = to + '.html' + (at ? '#' + at : '');
  }
  function back(say) {
    const st = store.stack;
    const to = st.length ? st[st.length - 1] : (FRONT.includes(page) ? 'main-menu' : baseView());
    store.stack = st.slice(0, -1);
    if (say) store.say = say;
    save();
    if (to === page) return say && toast(say);
    location.href = to + '.html';
  }
  // the advisor's film after landing goes on to the game, not back to the landing site
  // (D035's briefing goes on to the starting bonus; campaign selection's, asked for, back to it)
  const leaveFilm = () => { const from = store.stack[store.stack.length - 1];
    return from === 'campaign' ? go('mission-bonus') : from === 'campaign-select' ? back() : FRONT.includes(from) ? go('world', { reset: true }) : back(); };
  // settlement.html#place: a building in hand. A click builds it, Esc or a right click puts it back
  const placing = () => page === 'settlement' && body.classList.contains('placing');
  const leavePlace = say => { history.replaceState(null, '', location.pathname); body.classList.remove('placing'); toast(say); };
  const placeBuilding = () => leavePlace('Construction ordered.');
  const putBack = () => leavePlace('The building is put back: nothing built or paid.');
  addEventListener('contextmenu', e => { if (placing()) { e.preventDefault(); putBack(); } });
  // research.html: a right click (a held finger) on a tech opens its details (D906)
  addEventListener('contextmenu', e => { if (page === 'research' && e.target.closest('.card')) { e.preventDefault(); go('tech-details'); } });

  /* ------------------------------------------------------------ end of turn */
  // the screens a turn can bring, by the turn that begins
  const EVENTS = { 13: 'video-message' };
  /* with colonies needing attention (as Ctrl+Tab
     finds them) End Turn asks first; No goes back to the turn. In the demo two colonies
     need attention on turn 12 (the demo's ? panel turns the question off). */
  function confirmEndTurn() {
    const n = S.turn === 12 && !store.noConfirm ? 2 : 0;
    if (!n) return endTurn();
    if (document.querySelector('.demo-confirm')) return;
    const box = document.createElement('div');
    box.className = 'demo-confirm demo-ui';
    box.innerHTML = `<div class="panel solid riveted msgbox">
      <div class="panel-head">End Turn<span class="grow"></span></div>
      <div class="mb-body"><img src="${BASE}../art/pictures/ME01_9004_0_0.png" alt="?">
        <div class="txt">${n} colonies need attention (idle workers, an empty unit queue or a shortage; Ctrl+Tab goes to them). End the turn anyway?</div></div>
      <div class="panel-foot"><button class="btn" data-no>No</button><button class="btn primary" data-yes>Yes</button></div></div>`;
    body.append(box);
    const close = yes => { box.remove(); removeEventListener('keydown', key, true); if (yes) endTurn(); };
    const key = e => { if (e.key === 'Enter') { e.stopPropagation(); close(true); } else if (e.key === 'Escape') { e.stopPropagation(); close(false); } };
    addEventListener('keydown', key, true);
    box.onclick = e => { if (e.target.closest('[data-yes]')) close(true); else if (e.target.closest('[data-no]')) close(false); };
  }
  function endTurn() {
    const turn = S.turn + 1, credits = S.credits + S.creditsDelta;
    let r = Object.assign({}, S.research), done = '';
    r.pct += 13; r.turns = Math.max(0, r.turns - 1);
    if (r.pct >= 100) { done = r.name; r = { name: 'Ion Cannon', icon: 'research', pct: 4, turns: 8 }; }
    setState({ turn, credits, research: r, sad: Math.max(0, S.sad + (turn % 2 ? 3 : -5)) });
    const veil = document.createElement('div');
    veil.className = 'demo-veil';
    // the AI-turn box, naming the computer player it is working on
    veil.innerHTML = `<div class="panel solid"><div class="t">Turn ${turn}</div><div class="dim">Your silicon-based opponents are considering their strategies</div>
      <div class="ai" style="margin-top:calc(8*var(--u))">The Uva Mosk: 1 of 2.</div><div class="bar violet"><i></i></div></div>`;
    body.append(veil);
    setTimeout(() => { const a = veil.querySelector('.ai'); if (a) a.textContent = "The ChCh't: 2 of 2."; }, 450);
    setTimeout(() => {
      const say = done ? `Research complete: <b>${done}</b>. Turn ${turn} begins.` : `Turn ${turn} begins · <span class="gold">+${S.creditsDelta} Cr.</span>`;
      if (EVENTS[turn]) go(EVENTS[turn], { say, reset: false });
      else { store.say = say; save(); location.reload(); }
    }, 900);
  }

  /* ------------------------------------------------------------ routes */
  // [tooltip or text it starts with (lower case), what it does]; a page's own first,
  // then the HUD's, then the buttons that close any screen
  const say = (t) => () => toast(t);
  const R = {
    'main-menu': [
      ['continue', () => go('world', { reset: true })], ['shrine wars campaign', 'campaign-select'],
      ['custom scenario', 'scenario-file'], ['random scenario', 'lobby'],
      ['new/join multi-player game', 'multiplayer'], ['single player quick start', () => go('world', { reset: true })],
      ['load game', 'load'], ['tutorial', 'tutorial-start'], ['high scores', 'high-scores'], ['settings', 'settings'],
      ['new single player game', el => { el.classList.toggle('open'); const s = el.nextElementSibling; if (s && s.classList.contains('mm-sub')) s.style.display = el.classList.contains('open') ? '' : 'none'; }],
      ['credits', 'credits'], ['editor', 'editor-start'],
      ['quit', 'quit'],
    ],
    'video-message': [['*', leaveFilm]],
    'game-menu': [['load', 'load'], ['save', 'save'], ['play settings', 'play-settings'], ['settings', 'settings#game'], ['exit scenario', 'message']],
    'message': [['save', 'save'], ["don't save", () => go('main-menu', { reset: true })]],
    'world': [['.map-spot', () => go('settlement', { rail: true })]],
    'settlement': [['.map-spot', 'building'], ['.backdrop', () => placing() ? placeBuilding() : body.classList.add('demo-flash')], ['put back', putBack],
      ['rename territory', 'rename'], ['change resource view', 'survey']],
    'building': [['select port', 'select-port'], ['add a unit', 'unit-queue']],
    'colony-assistant': [['open the building panel', 'building'], ['add unit', 'unit-queue'], ['optimize', say('Every worker sent back to housing, then shared out again.')]],
    'construction': [['accept', () => go('settlement#place', { say: 'Pick a site for the building. Esc or a right click puts it back.' })]],
    'unit-queue': [['select', say('Added to the queue.')], ['delete a unit', say('Removed from the queue.')]],
    'armies': [['accept', () => back('Orders given.')], ['disband unit', say('Disband the unit? (not in the demo)')]],
    'research': [['technology details', 'tech-details'], ['accept changes', () => back('Research order saved.')], ['clear', say('Research queue cleared.')]],
    'event-log': [['view battle', 'combat'], ['view all battles', 'combat'], ['go to jumble highlands', () => go('world', { rail: true })]],
    'market': [['submit', say('The Skirineen take your credits.')]],
    'alliances': [['submit offer', say('Offer sent to the Uva Mosk.')], ['accept', say('Accepted.')], ['reject', say('Rejected.')], ['reset selections', say('Selections reset.')]],
    'chat': [['send message', say('Message sent.')]],
    'trade': [['ok', () => back('Trade offered.')]],
    'taxes': [['ok', () => back('Tax rates set.')]],
    'settings': [['ok', () => back('Settings saved.')], ['reset to defaults', say('Every setting back to its default.')]],
  };
  const HUD = [
    ['settlement / colony', () => go('settlement', { rail: true })], ['world map', () => go('world', { rail: true })],
    ['build', () => go('construction', { rail: true })],
    ['view armies', () => go('armies', { rail: true })], ['colony assistant', () => go('colony-assistant', { rail: true })],
    ['research', () => go('research', { rail: true })], ['taxes', () => go('taxes', { rail: true })], ['credits', () => go('taxes', { rail: true })], ['treasury', () => go('taxes', { rail: true })],
    ['black market', () => go('market', { rail: true })], ['alliances', () => go('alliances', { rail: true })],
    ['chat', () => go('chat', { rail: true })], ['event log', () => go('event-log', { rail: true })],
    ['scenario status', () => go('status', { rail: true })], ['options (f2)', 'game-menu'],
    ['morale change', () => go('morale', { rail: true })], ['change resource view', say('The map shows where the resources are.')],
    ['end turn', confirmEndTurn], ['help', 'help'], ['satellite view', say('Click the satellite view to move the map there.')],
  ];
  const CLOSE = ['done', 'cancel', 'cancel (esc)', 'ok', 'exit', 'accept', 'cancel changes', 'back', 'close', 'exit combat', 'offer'];

  const label = el => [(el.getAttribute('title') || el.dataset.tip || '').toLowerCase().trim(),
    (el.tagName === 'BUTTON' || el.matches('.toast, .mm-item, .c, .tile, .row, .mm-cont') ? el.textContent : '').toLowerCase().replace(/\s+/g, ' ').trim()];
  const hit = (el, key) => {
    if (key === '*') return true;
    if (key[0] === '.') return el.matches(key);
    const [t, x] = label(el);
    return t === key || (t && t.startsWith(key)) || (x && x.startsWith(key));
  };
  // what a click on el does, or null
  function action(el) {
    if (el.dataset.go) return () => go(el.dataset.go, { rail: true });
    // a new-game step's x leaves the new game (DESIGN.md, Windows); its Back goes a step back
    if (el.classList.contains('win-close') && ['game-setup', 'world-size', 'home-select', 'campaign', 'campaign-select', 'multiplayer'].includes(page)) return () => go('main-menu', { reset: true });
    for (const [k, a] of R[page] || []) if (hit(el, k)) return typeof a === 'string' ? () => go(a) : () => a(el);
    // the HUD's names only for the HUD and for buttons: a list row named Research is not the rail's
    if (el.closest('.hud') || el.tagName === 'BUTTON') for (const [k, a] of HUD) if (hit(el, k)) return typeof a === 'string' ? () => go(a) : () => a(el);
    if (el.tagName === 'BUTTON') { const [t, x] = label(el), t0 = t.replace(/ \(esc\)$/, ''); if (el.classList.contains('win-close') || CLOSE.includes(t0) || CLOSE.includes(x)) return () => back(); }
    return null;
  }
  function actionFor(target) {
    for (let el = target; el && el !== document.documentElement; el = el.parentElement) {
      const a = action(el); if (a) return a;
    }
    return null;
  }

  /* ------------------------------------------------------------ controls inside a screen */
  // move .on / .sel to the clicked item from the sibling that has it
  function select(target) {
    for (let el = target, n = 0; el && el !== body && n < 7; el = el.parentElement, n++) {
      const p = el.parentElement; if (!p) break;
      const cls = [...el.classList].find(c => c !== 'on' && c !== 'sel');
      const sibs = [...p.children].filter(c => c !== el && (cls ? c.classList.contains(cls) : c.tagName === el.tagName));
      const mark = ['on', 'sel'].find(m => sibs.some(s => s.classList.contains(m)));
      if (!mark) continue;
      if (el.classList.contains(mark)) return true;
      sibs.forEach(s => { s.classList.remove(mark); s.querySelectorAll(':scope .radio.on').forEach(r => r.classList.remove('on')); });
      el.classList.add(mark);
      const r = el.matches('.radio') ? null : el.querySelector('.radio'); if (r) r.classList.add('on');
      return true;
    }
    return false;
  }
  function slide(track, x) {
    const r = track.getBoundingClientRect(), v = Math.max(0, Math.min(100, (x - r.left) / r.width * 100));
    const fill = track.querySelector(':scope > i'), knob = track.querySelector(':scope > b');
    if (fill) fill.style.width = v + '%';
    if (knob) knob.style.left = v + '%';
    const out = track.closest('.slider') && track.closest('.slider').nextElementSibling;
    if (out && out.classList.contains('v')) out.textContent = Math.round(v) + '%';
  }
  let dragging = null;
  addEventListener('pointerdown', e => {
    const tr = e.target.closest('.track'); if (!tr) return;
    dragging = tr; slide(tr, e.clientX); e.preventDefault();
  });
  addEventListener('pointermove', e => dragging && slide(dragging, e.clientX));
  addEventListener('pointerup', () => { dragging = null; });

  addEventListener('click', e => {
    if (e.target.closest('.demo-ui') || e.target.closest('.track') || e.target.closest('input, textarea, select')) return;
    const a = actionFor(e.target);
    if (a) { e.preventDefault(); a(); return; }
    // a box, or a setting's row with nothing but a box (settings.html: the row is the target)
    const row = e.target.closest('.st-row'), chk = e.target.closest('.check') || (row && !e.target.closest('.ctl > :not(.check)') && row.querySelector('.ctl > .check:only-child'));
    if (chk) { chk.classList.toggle('on'); return; }
    if (select(e.target)) return;
    const btn = e.target.closest('button');
    if (btn && !btn.closest('.demo-ui')) {
      const [t, x] = label(btn);
      // − / +: step the number beside it
      if (['−', '+'].includes(x) || t === 'less' || t === 'more') {
        const box = btn.parentElement.querySelector('.input'), up = x === '+' || t === 'more';
        if (box) {
          const v = Math.max(0, (parseInt(box.value ?? box.textContent, 10) || 0) + (up ? 1 : -1));
          if ('value' in box && box.tagName === 'INPUT') box.value = v; else box.textContent = v;
        }
        return;
      }
      // switches: Lock the task, Toggle ..., Circular
      if (/^(lock|toggle|circular)/.test(t) || btn.classList.contains('lock')) {
        btn.classList.toggle('on'); const task = btn.closest('.task'); if (task) task.classList.toggle('locked', btn.classList.contains('on'));
        return;
      }
      return toast(`${btn.getAttribute('title') || btn.dataset.tip || x}: <span class="dim">not simulated in the demo</span>`);
    }
    // nothing here: show what can be clicked
    body.classList.add('demo-flash'); clearTimeout(window.__flash);
    window.__flash = setTimeout(() => body.classList.remove('demo-flash'), 700);
  }, true);

  /* ------------------------------------------------------------ keys */
  // the game's own keys (main interface D000, accelerator table 400; README "Keys")
  const KEYS = { f3: 'status', f4: 'construction', f5: 'alliances', f6: 'event-log', f7: 'research', f8: 'chat',
    f9: 'taxes', f10: 'morale', f11: 'market', f12: 'colony-assistant', s: 'armies' };
  addEventListener('keydown', e => {
    if (e.target.closest && e.target.closest('input, textarea, select')) return;
    const k = e.key.toLowerCase(), hud = body.dataset.hud === 'world' || body.dataset.hud === 'settlement';
    if (k === '?' || (k === '/' && e.shiftKey)) return help();
    if (document.querySelector('.demo-help')) { if (k === 'escape') closeHelp(); return; }
    if (placing() && k === 'escape') return putBack();
    if (k === 'escape') return page === 'world' || page === 'settlement' ? go('game-menu') : page === 'main-menu' ? null : page === 'video-message' ? leaveFilm() : back();
    if (k === 'f1') { e.preventDefault(); return go('help'); }
    if (k === 'g' && e.shiftKey) return (location.href = BASE + '../index.html#play');
    if (!hud) {
      if (k === 'enter') { const p = document.querySelector('.stage .btn.primary'); if (p) p.click(); }
      return;
    }
    if (k === 'home') { e.preventDefault(); return go(page === 'settlement' ? 'world' : 'settlement', { rail: true }); }
    if (k === 'tab' && e.ctrlKey) { e.preventDefault(); return toast(`Next colony needing attention <span class="dim">(Ctrl+Tab; one territory in the demo)</span>`); }
    if (k === 'tab') { e.preventDefault(); return toast(`${e.shiftKey ? 'Previous' : 'Next'} territory <span class="dim">(one territory in the demo)</span>`); }
    if (k === 'f2') { e.preventDefault(); return go('game-menu'); }
    if (k === 'enter') return confirmEndTurn();
    if (KEYS[k] && !e.metaKey && !e.ctrlKey && !e.altKey) { e.preventDefault(); go(KEYS[k], { rail: true }); }
  });

  /* ------------------------------------------------------------ the demo's own UI */
  const css = document.createElement('style');
  css.textContent = `
    .demo-ui { font-family: var(--font, inherit); }
    /* a small tab at the bottom edge's middle (under the top bar in portrait, where the dock is) */
    .demo-pill { position: fixed; left: 50%; bottom: 0; transform: translateX(-50%); z-index: 60; padding: calc(2 * var(--u)) calc(12 * var(--u));
      border-radius: calc(6 * var(--u)) calc(6 * var(--u)) 0 0; border: 1px solid var(--edge-hi); border-bottom: 0; background: var(--panel-solid);
      color: var(--text-dim); font: inherit; font-size: var(--fs-xs); cursor: pointer; opacity: .75; }
    .demo-pill:hover { color: var(--text); border-color: var(--blue); opacity: 1; }
    body[data-layout="portrait"] .demo-pill { bottom: auto; top: calc(var(--bar-h) + var(--gap) * 1.2); border-radius: calc(6 * var(--u)); border: 1px solid var(--edge-hi); }
    body[data-layout="portrait"][data-hud="none"] .demo-pill { top: auto; bottom: 0; border-radius: calc(6 * var(--u)) calc(6 * var(--u)) 0 0; border-bottom: 0; }
    .demo-toast { position: fixed; left: 50%; top: calc(var(--bar-h) + var(--gap) * 3); transform: translateX(-50%); z-index: 70;
      padding: calc(8 * var(--u)) calc(14 * var(--u)); font-size: var(--fs-m); animation: demo-in .25s ease-out; pointer-events: none; }
    @keyframes demo-in { from { opacity: 0; transform: translate(-50%, calc(-8 * var(--u))); } }
    .demo-veil { position: fixed; inset: 0; z-index: 80; display: grid; place-items: center; background: rgba(4,6,10,.55); }
    .demo-veil .panel { padding: calc(18 * var(--u)) calc(28 * var(--u)); text-align: center; min-width: calc(260 * var(--u)); }
    .demo-veil .t { font-size: var(--fs-xl); font-weight: 600; }
    .demo-veil .bar { margin-top: calc(10 * var(--u)); } .demo-veil .bar i { width: 0; animation: demo-bar .85s linear forwards; }
    @keyframes demo-bar { to { width: 100%; } }
    .demo-confirm { position: fixed; inset: 0; z-index: 80; display: grid; place-items: center; background: var(--scrim); }
    body.demo-flash [data-demo-hot] { outline: 2px solid var(--blue); outline-offset: 2px; box-shadow: 0 0 calc(14 * var(--u)) rgba(79,182,255,.55); }
    .demo-help { position: fixed; inset: 0; z-index: 90; background: rgba(4,6,10,.7); display: grid; place-items: center; }
    .demo-help .panel { width: min(calc(860 * var(--u)), calc(100vw - 2 * var(--gap))); max-height: calc(100vh - 2 * var(--gap)); display: flex; flex-direction: column; }
    .demo-help .panel-body { overflow: auto; display: grid; grid-template-columns: 1fr 1.6fr; gap: calc(18 * var(--u)); }
    body[data-layout="portrait"] .demo-help .panel-body { grid-template-columns: 1fr; }
    .demo-help dl { display: grid; grid-template-columns: auto 1fr; gap: calc(5 * var(--u)) calc(10 * var(--u)); margin: 0; font-size: var(--fs-s); }
    .demo-help dt { text-align: right; } .demo-help dd { margin: 0; color: var(--text-dim); }
    .demo-help .jump { columns: 2; column-gap: calc(16 * var(--u)); font-size: var(--fs-s); }
    .demo-help .jump h4 { margin: calc(8 * var(--u)) 0 calc(3 * var(--u)); font-size: var(--fs-xs); text-transform: uppercase; letter-spacing: .1em; color: var(--text-faint); break-after: avoid; }
    .demo-help .jump a { display: block; color: var(--green); text-decoration: none; padding: calc(1 * var(--u)) 0; break-inside: avoid; }
    .demo-help .jump a:hover { text-decoration: underline; } .demo-help .jump a.here { color: var(--text); }
    .demo-help p { font-size: var(--fs-s); color: var(--text-dim); margin: 0 0 calc(10 * var(--u)); line-height: 1.45; }
  `;
  document.head.append(css);

  function toast(html) {
    document.querySelectorAll('.demo-toast').forEach(t => t.remove());
    const t = document.createElement('div');
    t.className = 'panel solid demo-toast demo-ui'; t.innerHTML = html;
    body.append(t); setTimeout(() => t.remove(), 3200);
  }
  if (store.say) { toast(store.say); delete store.say; save(); }
  window.DEMO = { go, back, toast };   // for a page's own controls (game-setup's players)

  const pill = document.createElement('button');
  pill.className = 'demo-pill demo-ui'; pill.title = 'Demo: keys and every screen (?)'; pill.innerHTML = 'demo · <b>?</b> keys &amp; screens';
  pill.onclick = help; body.append(pill);

  function closeHelp() { document.querySelectorAll('.demo-help').forEach(h => h.remove()); }
  function help() {
    if (document.querySelector('.demo-help')) return closeHelp();
    const show = list => {
      const groups = {};
      list.forEach(s => (groups[s.group] = groups[s.group] || []).push(s));
      return Object.entries(groups).map(([g, l]) => `<h4>${g}</h4>` + l.map(s =>
        `<a href="${s.file}.html" data-jump="${s.file}" class="${s.file === page ? 'here' : ''}">${s.title}</a>`).join('')).join('');
    };
    const k = (a, b) => `<dt><span class="kbd">${a}</span></dt><dd>${b}</dd>`;
    const h = document.createElement('div');
    h.className = 'demo-help demo-ui';
    h.innerHTML = `<div class="panel solid riveted">
      <div class="panel-head"><div>Interactive demo<div class="sub">OpenDeadlock's modern UI over in-game screenshots</div></div><span class="grow"></span>
        <button class="btn icon ghost" data-x>✕</button></div>
      <div class="panel-body">
        <div>
          <p>Every button goes where it would in the game: the left rail opens its screens, Done / Cancel / OK go back,
             End Turn plays the turn (turn 13 brings the advisor).
             Lists, tabs, radio buttons, check boxes and sliders respond. Click an empty spot to light up what can be clicked.
             Resize the window to see the layout change.</p>
          <dl>${k('Enter', 'End turn (or a screen\'s main button)')}${k('Esc', 'back, or the game menu')}${k('Home', 'settlement ⇄ world')}
            ${k('Tab', 'next territory')}${k('Ctrl Tab', 'next colony needing attention')}
            ${k('F2 F3', 'options, scenario status')}${k('F4 F5 F6', 'build, alliances, event log')}${k('F7 F8 F9', 'research, chat, taxes')}
            ${k('F10 F11 F12', 'morale, black market, colony assistant')}${k('S', 'view armies')}
            ${k('F1', 'help')}${k('?', 'this panel')}${k('Shift G', 'the design system')}</dl>
          <div class="hstack" style="margin-top:calc(14*var(--u));gap:var(--gap);flex-wrap:wrap">
            <button class="btn" data-a="new">Start from the main menu</button>
            <button class="btn" data-a="game">Jump into a game</button>
            <button class="btn ghost" data-a="reset">Reset turn & credits</button>
            <button class="btn ghost" data-a="confirm">End Turn asks first: ${store.noConfirm ? 'off' : 'on'}</button>
          </div>
        </div>
        <div class="jump" id="demo-jump">…</div>
      </div></div>`;
    body.append(h);
    h.onclick = e => {
      if (e.target === h || e.target.closest('[data-x]')) return closeHelp();
      const a = e.target.closest('[data-a]');
      if (a) {
        if (a.dataset.a === 'confirm') { store.noConfirm = !store.noConfirm; save(); a.textContent = `End Turn asks first: ${store.noConfirm ? 'off' : 'on'}`; }
        if (a.dataset.a === 'reset') { store.state = {}; store.say = 'Back to turn 12.'; save(); location.reload(); }
        if (a.dataset.a === 'new') go('main-menu', { reset: true, force: true });
        if (a.dataset.a === 'game') go('world', { reset: true, force: true });
      }
      const j = e.target.closest('[data-jump]');
      if (j) { e.preventDefault(); go(j.dataset.jump, { force: true }); }
    };
    document.getElementById('demo-jump').innerHTML = show(window.SCREENS);
  }

  // mark what can be clicked (for the flash on an empty click)
  document.querySelectorAll('button, [title], .toast, .row, .tile, .mm-item, .c, .mm-cont, .map-spot, .check, .tab, .radio, [data-go]').forEach(el => {
    if (el.closest('.demo-ui')) return;
    if (action(el) || el.matches('.check, .tab, .radio')) el.dataset.demoHot = '';
  });
  if (page === 'video-message') body.style.cursor = 'pointer';
  // #audit: list the buttons that do nothing (for checking the routes)
  if (location.hash === '#audit') {
    const dead = [...document.querySelectorAll('button')].filter(b => !b.closest('.demo-ui') && !actionFor(b))
      .map(b => (b.getAttribute('title') || b.textContent).trim().replace(/\s+/g, ' ').slice(0, 30));
    const pre = document.createElement('pre'); pre.id = 'audit'; pre.textContent = JSON.stringify(dead); body.append(pre);
  }
})();
