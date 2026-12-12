/*
 * In-browser UI audit used for the responsive / accessibility passes (not shipped with the app).
 * Load it into a signed-in page of a LOCAL test build:
 *     await import('/ui-audit.js')            // after copying this file next to dist/hms/browser/index.html
 * then:
 *     await uiAudit.layout(['/patients', '/laboratory'])        // sideways scroll, overflowing elements, text < 12px, unlabeled fields, broken images
 *     await uiAudit.contrast(['/patients'], ['light','dark'])   // WCAG 1.4.3 text contrast across the app's own themes
 * Each call must finish in under ~40s in the browser tool: pass a handful of routes at a time.
 */
const wait = ms => new Promise(r => setTimeout(r, ms));
const go = async (route, ms = 900) => { history.pushState(null, '', route); window.dispatchEvent(new PopStateEvent('popstate')); await wait(ms); };

function layoutOne() {
  const vw = document.documentElement.clientWidth, d = document.documentElement;
  const over = [...document.querySelectorAll('main *')].filter(e => { const b = e.getBoundingClientRect(); return b.width > 0 && b.right > vw + 1 && getComputedStyle(e).position !== 'fixed' && !e.closest('.sr-only') && !e.closest('.p-datatable-table-container,[class*=scroll],.dx-tabs,.table-wrap'); }).length;
  const small = [...document.querySelectorAll('main *')].filter(e => [...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim()) && parseFloat(getComputedStyle(e).fontSize) < 12 && !e.closest('.sr-only')).length;
  const unlabeled = [...document.querySelectorAll('main input:not([type=hidden]), main select, main textarea')].filter(e => !e.labels?.length && !e.getAttribute('aria-label') && !e.getAttribute('aria-labelledby')).length;
  const broken = [...document.images].filter(i => i.complete && i.naturalWidth === 0 && !i.src.endsWith('.svg')).length;
  const tap = [...document.querySelectorAll('main button, main a[href], main [role=button], main [role=tab]')].filter(e => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0 && (b.height < 24 || b.width < 24); }).length;
  return { hScroll: d.scrollWidth > vw + 1 ? d.scrollWidth - vw : 0, over, small, unlabeled, broken, tapUnder24: tap };
}

async function layout(routes) {
  const out = [];
  for (const r of routes) { await go(r); out.push({ route: r, at: location.pathname, width: innerWidth, ...layoutOne() }); }
  return out;
}

const parse = c => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return null; const p = m[1].split(/[ ,\/]+/).filter(Boolean).map(Number); return { r: p[0], g: p[1], b: p[2], a: p[3] ?? 1 }; };
const blend = (t, b) => ({ r: t.r * t.a + b.r * (1 - t.a), g: t.g * t.a + b.g * (1 - t.a), b: t.b * t.a + b.b * (1 - t.a), a: 1 });
const lum = c => { const f = v => { v /= 255; return v <= 0.03928 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }; return 0.2126 * f(c.r) + 0.7152 * f(c.g) + 0.0722 * f(c.b); };
const ratio = (a, b) => { const l1 = lum(a), l2 = lum(b); return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05); };
function bgOf(el) { const st = []; for (let e = el; e; e = e.parentElement) { const c = parse(getComputedStyle(e).backgroundColor); if (c && c.a > 0) { st.push(c); if (c.a === 1) break; } } let base = { r: 255, g: 255, b: 255, a: 1 }; for (let i = st.length - 1; i >= 0; i--) base = blend(st[i], base); return base; }

function contrastOne() {
  const bad = {}; let n = 0;
  for (const e of document.querySelectorAll('body *')) {
    if (![...e.childNodes].some(x => x.nodeType === 3 && x.textContent.trim())) continue;
    const b = e.getBoundingClientRect(); if (!b.width || !b.height) continue;
    const cs = getComputedStyle(e); if (cs.visibility === 'hidden' || cs.opacity === '0') continue;
    if (e.closest(':disabled, [disabled], .p-disabled, .slash')) continue;        // disabled controls and decorative separators are exempt (WCAG 1.4.3)
    const fg = parse(cs.color); if (!fg) continue; const bg = bgOf(e); const f = blend(fg, bg);
    const size = parseFloat(cs.fontSize), bold = parseInt(cs.fontWeight) >= 700, large = size >= 24 || (size >= 18.66 && bold);
    const r = ratio(f, bg); n++;
    if (r < (large ? 3 : 4.5)) { const k = `${e.tagName}.${String(e.className).slice(0, 28)} ${cs.color} on rgb(${Math.round(bg.r)},${Math.round(bg.g)},${Math.round(bg.b)})`; bad[k] = bad[k] || { r: +r.toFixed(2), n: 0, t: e.textContent.trim().slice(0, 18) }; bad[k].n++; }
  }
  return { checked: n, failing: Object.entries(bad).sort((a, b) => b[1].n - a[1].n).slice(0, 6).map(([k, v]) => `${v.n}× ${v.r}:1 ${k} “${v.t}”`) };
}

async function contrast(routes, themes = ['light', 'dark', 'midnight', 'rose-gold']) {
  const st = document.createElement('style'); st.textContent = '*,*::before,*::after{transition:none!important;animation:none!important}'; document.head.appendChild(st);
  const labels = { light: 'Light', dark: 'Dark', midnight: 'Midnight', 'rose-gold': 'Rose' };
  const out = {};
  for (const t of themes) {
    document.querySelector('button[aria-label="Theme selection"]').click(); await wait(250);
    [...document.querySelectorAll('.theme-option')].find(o => o.textContent.includes(labels[t])).click(); await wait(400);
    let total = 0; const fails = [];
    for (const r of routes) { await go(r); const c = contrastOne(); total += c.checked; c.failing.forEach(f => fails.push(r + ' ' + f)); }
    out[t] = { checked: total, failing: fails.slice(0, 8) };
  }
  st.remove();
  return out;
}

/** Laboratory screens at the current width: worklist, ward requests, outside lab, an open order, a read-only order and the new-order dialog. */
async function labScreens(orderId) {
  const out = [];
  const click = t => { const b = [...document.querySelectorAll('.lw-tab')].find(x => x.textContent.includes(t)); b?.click(); return wait(900); };
  const row = (name, m) => out.push([name, m.hScroll, m.over, m.small, m.unlabeled, m.tapUnder24].join(' '));
  await go('/laboratory', 1400); row('worklist', layoutOne());
  await click('Ward requests'); row('ward requests', layoutOne());
  await click('Outside'); row('outside lab', layoutOne());
  await click('Worklist');
  await go('/laboratory?order=' + orderId, 1600); row('order (work)', layoutOne());
  await go('/laboratory?order=' + orderId + '&view=1', 1600); row('order (view)', layoutOne());
  await go('/laboratory?new=1', 1400); row('new order dialog', layoutOne());
  document.querySelector('.p-dialog-close-button')?.click(); await wait(300);
  return out;
}

/** Every element inside main that scrolls on its own (content wider/taller than its box and overflow auto/scroll). Reports width scrollers only. */
function scrollers() {
  return [...document.querySelectorAll('main *')].filter(e => {
    const s = getComputedStyle(e);
    return /auto|scroll/.test(s.overflowX) && e.scrollWidth > e.clientWidth + 1 && e.clientWidth > 0;
  }).map(e => e.tagName.toLowerCase() + '.' + String(e.className).split(' ').filter(Boolean).slice(0, 2).join('.') + ' ' + e.scrollWidth + '>' + e.clientWidth);
}
/** labScreens plus the scrollers on each screen, so a layout that merely hides its overflow in a scroll box is still reported. */
async function labScroll(orderId) {
  const out = [];
  const click = t => { const b = [...document.querySelectorAll('.lw-tab')].find(x => x.textContent.includes(t)); b?.click(); return wait(900); };
  await go('/laboratory', 1400); out.push('worklist: ' + scrollers().join(' | '));
  await click('Ward requests'); out.push('ward: ' + scrollers().join(' | '));
  await click('Outside'); out.push('outside: ' + scrollers().join(' | '));
  await click('Worklist');
  await go('/laboratory?order=' + orderId, 1600); out.push('order: ' + scrollers().join(' | '));
  return out;
}

/** Opens each Laboratory dialog and the order screen's reason box in turn, in every theme, and checks contrast on what is on screen. */
async function labDialogs(orderId, themes = ['light', 'dark', 'midnight', 'rose-gold']) {
  const labels = { light: 'Light', dark: 'Dark', midnight: 'Midnight', 'rose-gold': 'Rose' };
  const tab = t => { [...document.querySelectorAll('.lw-tab')].find(x => x.textContent.includes(t))?.click(); return wait(1200); };
  const q = s => document.querySelector(s);
  const closeAll = async () => { for (let i = 0; i < 3; i++) { q('.p-dialog-close-button')?.click(); document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await wait(250); } };
  const steps = [
    ['worklist', async () => { await go('/laboratory', 1500); }],
    ['send outside dialog', async () => { await go('/laboratory', 1500); await tab('Worklist'); q('button[aria-label$="outside"]')?.click(); await wait(1100); }],
    ['outside lab (row)', async () => { await go('/laboratory', 1500); await tab('Outside'); }],
    ['outside: mark received dialog', async () => { await go('/laboratory', 1500); await tab('Outside'); q('button[aria-label="Mark report received"]')?.click(); await wait(1100); }],
    ['outside: recall dialog', async () => { await go('/laboratory', 1500); await tab('Outside'); q('button[aria-label="Recall test"]')?.click(); await wait(1100); }],
    ['outside: order history dialog', async () => { await go('/laboratory', 1500); await tab('Outside'); q('button[aria-label="Order history"]')?.click(); await wait(1100); }],
    ['ward requests', async () => { await go('/laboratory', 1500); await tab('Ward requests'); }],
    ['ward accept dialog', async () => { await go('/laboratory', 1500); await tab('Ward requests'); q('button[aria-label="Accept request"]')?.click(); await wait(1100); }],
    ['ward reject dialog', async () => { await go('/laboratory', 1500); await tab('Ward requests'); q('button[aria-label="Reject request"]')?.click(); await wait(1100); }],
    ['ward history dialog', async () => { await go('/laboratory', 1500); await tab('Ward requests'); q('button[aria-label="Request history"]')?.click(); await wait(1100); }],
    ['catalogue dialog', async () => { await go('/laboratory', 1500); [...document.querySelectorAll('button')].find(b => b.textContent.includes('Add Test'))?.click(); await wait(1100); }],
    ['new order, validation shown', async () => { await go('/laboratory?new=1', 1500); [...document.querySelectorAll('.p-dialog button')].find(b => /create|place|save|submit/i.test(b.textContent))?.click(); await wait(1100); }],
    ['order screen, reason box', async () => { await go('/laboratory?order=' + orderId, 1800); [...document.querySelectorAll('.od-link-danger')][0]?.click(); await wait(400); }],
  ];
  const st = document.createElement('style'); st.textContent = '*,*::before,*::after{transition:none!important;animation:none!important}'; document.head.appendChild(st);
  const out = {};
  for (const t of themes) {
    document.querySelector('button[aria-label="Theme selection"]').click(); await wait(250);
    [...document.querySelectorAll('.theme-option')].find(o => o.textContent.includes(labels[t])).click(); await wait(400);
    for (const [name, fn] of steps) {
      await closeAll(); await fn();
      const dlg = !!q('.p-dialog'); const c = contrastOne();
      out[t + ' / ' + name] = (dlg ? 'dialog ' : '') + c.checked + (c.failing.length ? ' FAIL ' + c.failing.join(' ; ') : ' ok');
    }
    await closeAll();
  }
  st.remove();
  return out;
}

window.uiAudit = { layout, contrast, measure: layoutOne, go, contrastNow: contrastOne, labScreens, scrollers, labScroll, labDialogs };
export default window.uiAudit;
