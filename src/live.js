// Live data, read only, from files Jack's other apps already publish on this same site.
// Nothing here is private: the Portfolio paper scan, the Operations HQ public page data, and Sports Hub's NFL file.
// Account data (Portfolio's encrypted data.json) is never requested.
const BASE = 'https://mcdermottj639.github.io';
const SRC = {
  paper: `${BASE}/portfolio-dashboard/data/apex-paper-v29.json`,
  agentic: `${BASE}/portfolio-dashboard/producer/agentic-target.json`,
  nfl: `${BASE}/Sports-Hub/data/nfl-football-live.json`,
  hqData: `${BASE}/Operations-HQ/data.js`,
  hqLedger: `${BASE}/Operations-HQ/ledger.js`,
  hqChecks: `${BASE}/Operations-HQ/checks.js`,
};

export const live = {
  paper: { state: 'loading' },   // { state: 'ok'|'loading'|'error', data, error }
  agentic: { state: 'loading' },
  ops: { state: 'loading' },
  nfl: { state: 'loading' },
  loadedAt: null,
};

const listeners = [];
export function onLive(fn) { listeners.push(fn); }
const emit = () => listeners.forEach(fn => fn());

async function getJSON(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}

// The Operations HQ files are scripts that assign to window.*. Run each against a private stand-in
// object so they can't touch this page.
async function getAssigned(url) {
  const r = await fetch(url, { cache: 'no-cache' });
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  const box = {};
  new Function('window', await r.text())(box);
  return box;
}

async function loadPaper() {
  try {
    const d = await getJSON(SRC.paper);
    const q = d.ranked?.qualified ?? [];
    const bySector = {};
    for (const p of q) bySector[p.sector] = (bySector[p.sector] || 0) + 1;
    const setups = d.funnel?.setupMatches ?? {};
    // today's scanner price for any name the scan ranked (qualified, near or emerging)
    const lastBy = {};
    for (const list of [d.ranked?.emerging, d.ranked?.near, q]) for (const r of list ?? []) if (r.last != null) lastBy[r.sym] = r.last;
    // paper positions: every pick the weekly paper batches entered, with the daily bars the file stores for it
    const marks = d.marks ?? [];
    const positions = [];
    for (const c of d.cohorts ?? []) for (const k of c.picks ?? []) {
      if (k.status !== 'entered') continue;
      const bars = (d.paths?.[c.asOf]?.[k.sym] ?? []).map(([date, open, low, close]) => ({ date, open, low, close }));
      const scan = lastBy[k.sym] ?? null, bar = bars.length ? bars[bars.length - 1] : null;
      const m = marks.find(x => x.asOf === c.asOf && x.sym === k.sym) ?? null;
      positions.push({
        sym: k.sym, cohort: c.asOf, weightPct: k.w, setup: k.setup, theme: k.theme, entry: k.entryPx, entryDate: k.entryDate, stop: k.stop, tp1: k.tp1, bars,
        last: scan ?? bar?.close ?? null, lastFrom: scan != null ? 'scan' : bar ? bar.date : null,
        mark: m && { horizon: m.horizon, ret: m.ret, spyRet: m.spyRet, alpha: m.alpha },
      });
    }
    const m5 = d.metrics?.['5'] ?? null;
    const sim = d.evaluation?.simulated?.arms?.paper?.perCohort ?? [];
    live.paper = {
      state: 'ok',
      data: {
        asOf: d.asOf, rulesVersion: d.rulesVersion, status: d.status,
        scanned: d.universe?.scanned ?? null,
        setups: (setups.A || 0) + (setups.B || 0) + (setups.C || 0),
        qualified: q,
        qualifiedCount: d.funnel?.qualified ?? q.length,
        nearCount: d.funnel?.near ?? null,
        batch: d.batch ?? null,
        bySector: Object.entries(bySector).sort((a, b) => b[1] - a[1]),
        positions, cohortCount: (d.cohorts ?? []).length,
        graded: m5 && { n: m5.n, hit: m5.hit, avgAlpha: m5.avgAlpha, horizon: 5 },
        techBatchPct: d.concentration?.techBatchPct ?? d.batch?.techBatchPct ?? null,
        worstNameDrawdownPct: sim.length ? Math.min(...sim.map(x => x.worstNameDrawdownPct ?? 0)) : null,
      },
    };
  } catch (e) { live.paper = { state: 'error', error: String(e.message || e) }; }
}

// Agentic target weights for the real account. The file's dollar "book" figure is deliberately not kept.
// entryLo/entryHi and spot are read out of the published entry text ("465-480 (spot 475.46; …)"); spot is the price when the target was set.
function entryParts(entry) {
  const s = String(entry ?? '').replace(/,/g, '');
  const r = s.match(/\$?(\d+(?:\.\d+)?)\s*-\s*\$?(\d+(?:\.\d+)?)/);
  const sp = s.match(/\$(\d+(?:\.\d+)?) spot/) || s.match(/spot ~?\$?(\d+(?:\.\d+)?)/);
  return { entryLo: r ? Number(r[1]) : null, entryHi: r ? Number(r[2]) : null, spot: sp ? Number(sp[1]) : null };
}
async function loadAgentic() {
  try {
    const d = await getJSON(SRC.agentic);
    const names = (d.names ?? []).map(n => ({ ticker: n.ticker, sector: n.sector, weightPct: n.weightPct, entry: n.entry, stop: n.stop, target: n.target, thesis: n.thesis,
      phaseOut: !!n.phaseOut, capPct: n.singleNameCapPct ?? null, ...entryParts(n.entry) }))
      .sort((a, b) => (b.weightPct || 0) - (a.weightPct || 0));
    const c = d.construction ?? {};
    live.agentic = { state: 'ok', data: { asOf: d.asOf, names, active: c.active ?? null, phaseOut: c.phaseOut ?? null } };
  } catch (e) { live.agentic = { state: 'error', error: String(e.message || e) }; }
}

async function loadOps() {
  try {
    const [a, b, c] = await Promise.all([getAssigned(SRC.hqData), getAssigned(SRC.hqLedger), getAssigned(SRC.hqChecks).catch(() => ({}))]);
    const D = a.HQ_DATA, L = b.HQ_LEDGER, K = c.HQ_CHECKS?.items ?? {};
    if (!D || !L) throw new Error('Operations HQ data missing');
    const ledgerAt = Date.parse(L.asOfISO);
    const open = (D.needs ?? []).filter(n => {
      if (n.hideWhenLedgerAfter && ledgerAt > Date.parse(n.hideWhenLedgerAfter)) return false;
      if (n.key && K[n.key] && K[n.key].state && K[n.key].state !== 'open') return false;
      return true;
    });
    const blockers = L.blockers ?? [];
    const needs = [
      ...open.filter(n => n.who === 'jack').map(n => ({ title: n.title, note: (n.chip || '').replace(/^Waiting on you\s*·\s*/i, '') })),
      ...blockers.filter(x => x.who === 'jack').map(x => ({ title: x.text, note: '' })),
    ];
    const blocked = [
      ...open.filter(n => n.who !== 'jack').map(n => ({ title: n.title, who: n.who })),
      ...blockers.filter(x => x.who !== 'jack').map(x => ({ title: x.text, who: x.who })),
    ];
    const areas = (L.areas ?? []).map(ar => {
      const c = { ok: 0, norec: 0, fail: 0, other: 0 };
      for (const t of ar.tasks) c[t.s in c ? t.s : 'other']++;
      return { name: ar.name, total: ar.tasks.length, ...c };
    });
    live.ops = { state: 'ok', data: { asOf: L.asOfISO, needs, blocked, areas, paused: (L.paused ?? []).length } };
  } catch (e) { live.ops = { state: 'error', error: String(e.message || e) }; }
}

async function loadNfl() {
  try {
    const d = await getJSON(SRC.nfl);
    const season = d.currentSeason;
    const games = (d.games ?? []).filter(g => g.season === season && g.homeScore != null);
    const week = Math.max(...games.map(g => g.week));
    const slim = games.filter(g => g.week === week).map(g => ({
      id: g.id, date: g.date, home: g.home, away: g.away, homeScore: Math.round(g.homeScore), awayScore: Math.round(g.awayScore),
      sides: Object.fromEntries([g.home, g.away].map(t => {
        const s = g.sides?.[t] ?? {};
        return [t, { passEPA: s.passEPA ?? null, rushEPA: s.rushEPA ?? null, plays: s.plays ?? null, success: s.success ?? null, qb: s.qbs?.[0]?.name ?? null }];
      })),
    })).sort((x, y) => Date.parse(x.date) - Date.parse(y.date));
    live.nfl = { state: 'ok', data: { asOf: d.generatedAt, season, week, games: slim } };
  } catch (e) { live.nfl = { state: 'error', error: String(e.message || e) }; }
}

let loading = false;
export async function loadLive() {
  if (loading) return;
  loading = true;
  for (const k of ['paper', 'agentic', 'ops', 'nfl']) if (live[k].state !== 'ok') live[k] = { state: 'loading' };
  emit();
  await Promise.all([loadPaper().then(emit), loadAgentic().then(emit), loadOps().then(emit), loadNfl().then(emit)]);
  live.loadedAt = Date.now();
  loading = false;
  emit();
}

// How old each source may get before its screen is flagged stale, in hours.
// Paper scan runs each weekday morning; Agentic refreshes weekly; the ledger twice a day; NFL weekly.
const MAX_AGE_H = { paper: 30, agentic: 8 * 24, ops: 16, nfl: 8 * 24 };
export function isStale(key) {
  const s = live[key];
  if (s.state !== 'ok') return false;
  const t = Date.parse(s.data.asOf);
  if (!Number.isFinite(t)) return true;
  let limit = MAX_AGE_H[key];
  // the paper scan doesn't run on weekends: allow Friday's scan through Monday morning
  if (key === 'paper') { const day = new Date().getDay(); if (day === 6) limit += 24; if (day === 0) limit += 48; if (day === 1) limit += 72; }
  return (Date.now() - t) / 36e5 > limit;
}

// "Dec 3, 7:57 AM" in the viewer's own time zone. Date-only stamps show just the date.
export function stamp(iso) {
  const t = Date.parse(iso);
  if (!Number.isFinite(t)) return '';
  if (/^\d{4}-\d{2}-\d{2}$/.test(iso)) return new Date(iso + 'T12:00:00').toLocaleDateString([], { month: 'short', day: 'numeric' });
  return new Date(t).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
}
