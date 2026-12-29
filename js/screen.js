// A screen's page: the layout for the window's shape, scaled to fit it. ?size=wide|compact|portrait
// holds one; Esc is the screen's Close.
(() => {
  const held = new URLSearchParams(location.search).get('size');
  const stages = [...document.querySelectorAll('.stage')];
  function fit() {
    const w = innerWidth, h = innerHeight, shape = s => Math.abs(Math.log(w / h / (s.offsetWidth0 / s.offsetHeight0)));
    for (const s of stages) { s.offsetWidth0 = parseFloat(s.style.width); s.offsetHeight0 = parseFloat(s.style.height); }
    const on = stages.find(s => s.dataset.size === held) || stages.reduce((a, b) => shape(b) < shape(a) ? b : a);
    document.body.dataset.size = on.dataset.size;
    const k = Math.min(w / on.offsetWidth0, h / on.offsetHeight0);
    on.style.transform = `scale(${k}) translate(-50%, -50%)`;
  }
  addEventListener('resize', fit); fit();
  if (held) for (const a of document.querySelectorAll('a.hit[href]')) a.href += '?size=' + held;
  addEventListener('click', e => {
    const a = e.target.closest('a.hit:not([href])');
    if (!a) return;
    a.classList.remove('flash'); void a.offsetWidth; a.classList.add('flash');
  });
  addEventListener('keydown', e => {
    if (e.key !== 'Escape') return;
    const shown = document.querySelector(`.stage[data-size="${document.body.dataset.size}"]`);
    const a = [...shown.querySelectorAll('a.hit[href]')].find(a => ['Close', 'Cancel', 'Back'].includes(a.title));
    if (a) a.click();
  });
})();
