// Awesome Free AI: search and filters for the catalog. Every entry is already
// in the HTML (crawlers and no-JS readers see everything); this script only
// hides and shows rows, and keeps the state in the URL so filtered views can
// be shared.
(() => {
  const d = document;
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const q = d.getElementById('q');

  // "/" jumps to search, as on GitHub.
  d.addEventListener('keydown', (e) => {
    const tag = (d.activeElement && d.activeElement.tagName) || '';
    if (e.key === '/' && q && !/^(INPUT|TEXTAREA|SELECT)$/.test(tag) && !e.metaKey && !e.ctrlKey) {
      e.preventDefault();
      q.focus();
    }
  });

  const catalog = d.querySelector('[data-catalog]');
  if (!catalog) return;
  const rows = [...catalog.querySelectorAll('.row')];
  // Word-by-word matching that ignores case, hyphens and punctuation, so
  // "openai compatible" finds "OpenAI-compatible" and "llama free" needs both words.
  const norm = (s) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, ' ');
  const STOP = new Set(['free', 'gratis', 'ai', 'the', 'a', 'an', 'and', 'or', 'for', 'with', 'best', 'top']);
  const haystack = new Map(rows.map((r) => [r, ` ${norm(r.dataset.text || '')} `]));
  const groups = [...catalog.querySelectorAll('.group')];
  const groupOrder = groups.slice();
  const groupTitle = new Map(groups.map((g) => [g, ` ${norm(g.querySelector('h3')?.textContent || g.id)} `]));
  const chips = [...d.querySelectorAll('.chip[data-f]')];
  const tabs = [...d.querySelectorAll('.tab[data-cat]')];
  const count = d.getElementById('count');
  const empty = d.getElementById('empty');
  const reset = d.getElementById('reset');
  const scope = catalog.dataset.scope || '';
  let active = '';

  const params = new URLSearchParams(location.search);
  if (q && params.get('q')) q.value = params.get('q');
  if (!scope && params.get('cat')) active = params.get('cat');
  chips.forEach((c) => {
    if (params.get(c.dataset.f) === '1') c.setAttribute('aria-pressed', 'true');
  });

  function apply(write = true) {
    const text = q ? q.value.trim().toLowerCase() : '';
    // Everything here is free AI, so those words would only hide results.
    const words = norm(text).split(' ').filter((w) => w && !STOP.has(w));
    const on = chips.filter((c) => c.getAttribute('aria-pressed') === 'true').map((c) => c.dataset.f);
    let shown = 0;
    for (const r of rows) {
      const ok = (!active || r.dataset.cat === active)
        && words.every((w) => haystack.get(r).includes(w))
        && on.every((f) => r.dataset[f] === '1');
      r.hidden = !ok;
      if (ok) shown++;
    }
    for (const g of groups) g.hidden = !g.querySelector('.row:not([hidden])');
    // A search that names a category ("video", "coding") lists that category first.
    if (groups.length > 1) {
      const rank = (g) => (words.length && words.every((w) => groupTitle.get(g).includes(w)) ? 0 : 1);
      const sorted = [...groupOrder].sort((a, b) => rank(a) - rank(b));
      const current = [...catalog.querySelectorAll('.group')];
      if (sorted.some((g, i) => g !== current[i])) sorted.forEach((g) => g.parentNode.insertBefore(g, empty));
    }
    tabs.forEach((t) => t.setAttribute('aria-current', String(t.dataset.cat === active)));
    if (count) {
      // The search box can be scrolled away, so the count repeats the query.
      const base = shown === rows.length ? `${shown} services` : `${shown} of ${rows.length} services`;
      count.textContent = text ? `${base} for \u201C${q.value.trim()}\u201D` : base;
    }
    if (empty) empty.hidden = shown !== 0;
    if (reset) reset.hidden = !(text || active || on.length);
    if (write) {
      const p = new URLSearchParams();
      if (text) p.set('q', text);
      if (active) p.set('cat', active);
      on.forEach((f) => p.set(f, '1'));
      const qs = p.toString();
      // Embedded or sandboxed copies of the page may refuse URL changes; filtering still works.
      try { history.replaceState(null, '', qs ? `?${qs}` : location.pathname); } catch { /* ignore */ }
    }
  }

  // Changes the user asked for get a short cross-fade so it is clear what moved.
  const animate = (fn) => {
    if (reduce || !d.startViewTransition) return fn();
    const t = d.startViewTransition(fn);
    // A second click can abort the running transition; the callback still runs,
    // but the rejected promises would surface as unhandled errors.
    t.ready.catch(() => {});
    t.finished.catch(() => {});
  };

  // Filters in the hero act on the catalog below: bring it into view if it is far down.
  function reveal() {
    const top = catalog.getBoundingClientRect().top;
    if (top > innerHeight * 0.85) catalog.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' });
  }

  if (q) {
    q.addEventListener('input', () => apply());
    q.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); reveal(); }
      if (e.key === 'Escape') { q.value = ''; apply(); }
    });
  }
  chips.forEach((c) => c.addEventListener('click', () => {
    c.setAttribute('aria-pressed', String(c.getAttribute('aria-pressed') !== 'true'));
    animate(() => apply());
    if (c.closest('.hero')) reveal();
  }));
  tabs.forEach((t) => t.addEventListener('click', (e) => {
    e.preventDefault();
    active = t.dataset.cat === active ? '' : t.dataset.cat;
    animate(() => apply());
  }));
  if (reset) reset.addEventListener('click', () => {
    if (q) q.value = '';
    active = '';
    chips.forEach((c) => c.setAttribute('aria-pressed', 'false'));
    animate(() => apply());
  });

  apply(false);
})();
