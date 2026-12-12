const DESKTOP = '(min-width: 1024px)';
const NEVER = /^$|^#$|\b(id|uhid|code|token|no\.?|number|sr|date|time|status|state|action|actions|amount|total|paid|balance|fee|fees|price|rate|age|gender|qty|quantity|stock|mrp|discount|tax|due|joined|created|registered|phone|mobile|bed|room|floor)\b/i;
const DESCRIPTIVE = /\b(name|address|description|notes?|features?|remarks?|reason|diagnosis|complaint|test|service|item|product|vendor|supplier|doctor|department|city|town|email|contact|referr\w*|organi[sz]ation|hospital|details?|title|comment|plan|owner|patient)\b/i;

export function isTruncatable(label: string): boolean {
  const l = label.replace(/\s+/g, ' ').trim();
  return !!l && !NEVER.test(l) && DESCRIPTIVE.test(l);
}

const labelOf = (th: Element) => (th.querySelector('.p-datatable-column-title')?.textContent ?? th.textContent ?? '').replace(/\s+/g, ' ').trim();
const boxOf = (t: HTMLTableElement) => (t.closest('.p-datatable-table-container') ?? t.closest('.table-wrap') ?? t.parentElement) as HTMLElement | null;

function clear(t: HTMLTableElement): void {
  t.querySelectorAll('[data-hms-trunc]').forEach(c => { c.removeAttribute('data-hms-trunc'); if (c.hasAttribute('data-hms-title')) { c.removeAttribute('title'); c.removeAttribute('data-hms-title'); } });
  t.style.removeProperty('--hms-trunc-w');
}

export function fitTable(t: HTMLTableElement, desktop: boolean): number {
  clear(t);
  const box = boxOf(t);
  const head = t.tHead?.rows;
  if (!desktop || !box || !head?.length || !t.tBodies[0]?.rows.length) return 0;
  if (t.scrollWidth <= box.clientWidth + 1) return 0;
  const ths = [...head[head.length - 1].cells];
  if (head.length > 1 || ths.some(c => c.colSpan > 1)) return 0;
  const cols = ths.map((th, i) => (isTruncatable(labelOf(th)) ? i : -1)).filter(i => i >= 0);
  if (!cols.length) return 0;
  t.style.setProperty('--hms-trunc-w', Math.floor(60 / cols.length) + '%');
  const rows = [...t.tBodies[0].rows].filter(r => r.cells.length === ths.length);
  for (const i of cols) {
    ths[i].setAttribute('data-hms-trunc', '');
    for (const r of rows) {
      const c = r.cells[i];
      c.setAttribute('data-hms-trunc', '');
      const text = (c.textContent ?? '').replace(/\s+/g, ' ').trim();
      if (text && !c.hasAttribute('title')) { c.setAttribute('title', text); c.setAttribute('data-hms-title', ''); }
    }
  }
  return cols.length;
}

export function startTableFit(doc: Document = document): () => void {
  const win = doc.defaultView;
  if (!win?.matchMedia || typeof MutationObserver === 'undefined') return () => {};
  const mq = win.matchMedia(DESKTOP);
  const pending = new Set<HTMLTableElement>();
  let frame = 0;
  let observer: MutationObserver;
  const flush = () => { frame = 0; for (const t of pending) if (t.isConnected) fitTable(t, mq.matches); pending.clear(); observer.takeRecords(); };
  const queue = (t: HTMLTableElement | null) => { if (t) { pending.add(t); if (!frame) frame = win.requestAnimationFrame(flush); } };
  const tableOf = (n: Node) => (n instanceof Element ? n : n.parentElement)?.closest('table') ?? null;
  observer = new MutationObserver(records => {
    for (const r of records) {
      if (r.type === 'attributes') continue;
      queue(tableOf(r.target));
      r.addedNodes.forEach(n => { if (n instanceof Element) n.querySelectorAll('table').forEach(t => queue(t)); });
    }
  });
  observer.observe(doc.body, { childList: true, subtree: true, characterData: true });
  const all = () => doc.querySelectorAll('table').forEach(t => queue(t));
  mq.addEventListener('change', all);
  win.addEventListener('resize', all);
  all();
  return () => { observer.disconnect(); mq.removeEventListener('change', all); win.removeEventListener('resize', all); if (frame) win.cancelAnimationFrame(frame); };
}
