// The screens' list (screens.html): one group of them, or all; and the window's shape they show.
(() => {
  const groups = [...document.querySelectorAll('section.group')], shape = document.getElementById('shape'), pick = document.getElementById('group');
  const mark = (row, on) => { for (const a of row.children) a.toggleAttribute('aria-current', false), a === on && a.setAttribute('aria-current', 'true'); };
  function show() {
    const id = location.hash.slice(1), one = groups.some(g => g.id === id);
    for (const g of groups) g.hidden = one && g.id !== id;
    mark(pick, [...pick.children].find(a => a.hash === (one ? '#' + id : '')) || pick.firstElementChild);
  }
  pick.firstElementChild.addEventListener('click', e => { e.preventDefault(); history.replaceState(null, '', location.pathname + location.search); show(); });
  pick.addEventListener('click', e => { if (e.target.hash) { e.preventDefault(); history.replaceState(null, '', e.target.hash); show(); } });
  shape.addEventListener('click', e => {
    const a = e.target.closest('a'); if (!a) return;
    e.preventDefault(); mark(shape, a);
    const s = a.dataset.shape;
    document.body.dataset.shape = s;
    for (const t of document.querySelectorAll('.shot')) {
      const id = t.getAttribute('href').replace(/\.html.*/, '');
      t.setAttribute('href', id + '.html' + (s === 'wide' ? '' : '?size=' + s));
      t.firstElementChild.src = id + (s === 'wide' ? '' : '.' + s) + '.webp';
    }
  });
  show();
})();
