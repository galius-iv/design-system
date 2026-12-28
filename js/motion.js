/* motion.js: what every control does when it is used, as OpenDeadlock's modern UI does it
   (platform/modern_motion.c, modern_toast.c), for any page built on the system. A plain
   script, no dependencies: <script src="js/motion.js"></script>. The looks are in
   css/components.css ("feedback", "toast", "figure and its change"); the timings are the
   --motion-* tokens.

   - A click let go on a control flashes it (.mo-flash).
   - A click on a control that is off (.off, or data-off="why") is refused: the control is
     ringed in red and shaken, and the why shows under it (.mo-deny, .mo-why).
   - DS.countTo(el, value): a figure counts to a new value, lit green or red a moment, its
     change rising beside it (.fig, .delta.fly).
   - DS.toast({ title, text, pic, info, ms, stay, into }): a toast, one at a time; held while
     the pointer is on it, taken down by a click, gone when its time is up.

   html[data-motion] is the level, as the game's uimotion: full (the default), reduced (the
   flash and the refusal's ring alone; nothing slides, shakes or counts), off (nothing). The
   system's reduced-motion setting is reduced. */
(function () {
  const doc = document.documentElement;
  const css = name => getComputedStyle(doc).getPropertyValue(name).trim();
  const ms = (name, dflt) => { const v = css(name); return v ? parseFloat(v) * (/ms$/.test(v) ? 1 : 1000) : dflt; };
  const level = () => doc.dataset.motion ||
    (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'reduced' : 'full');

  const CONTROLS = '.btn, .row, .tab, .seg > *, .chip, .dd, .radio, .check, .mm-item, .res, [data-flash]';

  function over(el, cls) {
    const r = el.getBoundingClientRect(), fx = document.createElement('div');
    fx.className = 'mo-fx ' + cls;
    Object.assign(fx.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px',
      borderRadius: getComputedStyle(el).borderRadius });
    document.body.appendChild(fx);
    fx.addEventListener('animationend', () => fx.remove());
    return { fx, r };
  }

  function flash(el) {
    if (level() === 'off') return;
    over(el, 'mo-flash');
  }

  function deny(el, why) {
    if (level() === 'off') return;
    const { r } = over(el, 'mo-deny');
    if (!why) return;
    const w = document.createElement('div');
    w.className = 'mo-fx mo-why';
    w.textContent = why;
    document.body.appendChild(w);
    // under the control, kept inside the window; above it when there is no room below
    const b = w.getBoundingClientRect(), pad = 4;
    let x = r.left + (r.width - b.width) / 2, y = r.bottom + 6;
    x = Math.max(pad, Math.min(x, innerWidth - pad - b.width));
    if (y + b.height > innerHeight - pad) y = r.top - b.height - 6;
    Object.assign(w.style, { left: x + 'px', top: y + 'px' });
    w.addEventListener('animationend', () => w.remove());
  }

  // a refused click never reaches the page's own handlers
  addEventListener('click', e => {
    const off = e.target.closest && e.target.closest('.off, [data-off]');
    if (off) {
      e.preventDefault(); e.stopImmediatePropagation();
      deny(off, off.dataset.off || '');
      return;
    }
    const el = e.target.closest && e.target.closest(CONTROLS);
    if (el && !el.disabled) flash(el);
  }, true);

  /* a figure counting to value: its text the game's way (a comma every three digits) */
  const fmt = n => Math.round(n).toLocaleString('en-US');
  function countTo(el, value) {
    const from = parseFloat(String(el.dataset.value ?? el.textContent).replace(/,/g, '')) || 0;
    el.dataset.value = value;
    const d = value - from;
    if (!d || level() === 'off') { el.textContent = fmt(value); return; }
    el.classList.remove('lit-up', 'lit-down');
    void el.offsetWidth;
    el.classList.add(d > 0 ? 'lit-up' : 'lit-down');
    setTimeout(() => el.classList.remove('lit-up', 'lit-down'), 30);
    if (level() !== 'full') { el.textContent = fmt(value); return; }
    const t0 = performance.now(), dur = ms('--motion-count', 450);
    const ease = t => 1 - Math.pow(1 - t, 3);
    (function step(now) {
      const t = Math.min((now - t0) / dur, 1);
      el.textContent = fmt(from + d * ease(t));
      if (t < 1) requestAnimationFrame(step);
    })(t0);
    // the change, rising from the figure's right
    const fly = document.createElement('span'), r = el.getBoundingClientRect();
    fly.className = 'delta fly ' + (d > 0 ? 'up' : 'down');
    fly.textContent = (d > 0 ? '+' : '') + fmt(d);
    Object.assign(fly.style, { position: 'fixed', left: r.right + 3 + 'px', top: r.top - 4 + 'px' });
    document.body.appendChild(fly);
    fly.addEventListener('animationend', () => fly.remove());
  }

  /* the toast: one at a time; a new one replaces it; the same again only times it again */
  let cur = null;
  function toast({ title = '', text = '', pic = null, info = false, ms: time, stay = false, into = document.body, cls = '' } = {}) {
    if (cur && !cur.down && cur.title === title && cur.text === text) { cur.restart(); return cur.el; }
    if (cur) cur.remove();
    const el = document.createElement('div');
    el.className = 'toast' + (info ? ' info' : '') + (pic ? '' : ' no-pic') + (cls ? ' ' + cls : '');
    // its time, as the game's (port_toasts.cpp): 2.5 s + 45 ms a character of its text, at most 9 s
    time = time || Math.min(9000, 2500 + 45 * text.length);
    el.style.setProperty('--for', time + 'ms');
    el.innerHTML = (pic ? `<img alt="" src="${pic}">` : '') +
      `<div><div class="ttl"></div><div class="txt"></div></div>` + (stay ? '' : '<i class="time"></i>');
    el.querySelector('.ttl').textContent = title;
    el.querySelector('.txt').textContent = text;
    into.appendChild(el);
    const shown = performance.now(), linger = ms('--motion-toast-linger', 1500);
    let timer = 0, left = time, at = shown;
    const me = cur = { el, title, text, down: false };
    const down = () => {
      if (me.down) return;
      me.down = true; clearTimeout(timer);
      el.classList.add('out');
      el.addEventListener('animationend', () => el.remove(), { once: true });
      if (level() === 'off') el.remove();
      if (cur === me) cur = null;
    };
    const run = t => { clearTimeout(timer); at = performance.now(); left = t; if (!stay) timer = setTimeout(down, t); };
    me.remove = () => { me.down = true; clearTimeout(timer); el.remove(); };
    me.restart = () => { const bar = el.querySelector('.time'); if (bar) { bar.style.animation = 'none'; void bar.offsetWidth; bar.style.animation = ''; } run(time); };
    // held while the pointer rests on it, and linger more after it leaves
    el.addEventListener('pointerenter', () => { clearTimeout(timer); left = Math.max(left - (performance.now() - at), 0); el.classList.add('held'); });
    el.addEventListener('pointerleave', () => { el.classList.remove('held'); run(Math.max(left, linger)); });
    // a click anywhere takes it down, not the one that put it up (0.3 s)
    addEventListener('pointerdown', function press() {
      if (performance.now() - shown < 300) return;
      removeEventListener('pointerdown', press, true); down();
    }, true);
    run(time);
    return el;
  }

  window.DS = Object.assign(window.DS || {}, { flash, deny, countTo, toast, motion: level });
})();
