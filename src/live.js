import { footballArchive } from './football.js?v=7e63041';
// Published read-only feeds. Never fetch Portfolio's private account file.
// Agentic publishes more than this view requires. Retain only the target fields below.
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
  paper: { state: 'loading' },
  agentic: { state: 'loading' },
  ops: { state: 'loading' },
  nfl: { state: 'loading' },
  loadedAt: null,
};
const listeners = new Set();
export function onLive(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function emit() {
  for (const fn of listeners) fn();
}

async function read(url, parse = JSON.parse) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 18000);
  try {
    const r = await fetch(url, { cache: 'no-store', credentials: 'omit', signal: controller.signal });
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    return parse(await r.text());
  } finally {
    clearTimeout(timeout);
  }
}

// Operations publishes a single window.NAME = object assignment per file.
// The generated files contain JSON. The hand-written file also uses comments,
// bare keys, single-quoted strings and trailing commas. Normalize only these
// literal tokens and let JSON.parse validate the result. Never execute scripts.
export function parseAssignment(source, name) {
  const m = /^\s*(?:\/\*[\s\S]*?\*\/\s*)?window\.(HQ_DATA|HQ_LEDGER|HQ_CHECKS)\s*=\s*([\s\S]+?)\s*;?\s*$/.exec(
    source,
  );
  if (!m || m[1] !== name) throw new Error('Unexpected Operations format');
  if (name !== 'HQ_DATA') return JSON.parse(m[2]);
  const token =
    /\s+|\/\/[^\n]*|\/\*[\s\S]*?\*\/|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|[a-zA-Z_$][\w$]*|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[{}\[\],:]/gy;
  const parts = [];
  while (token.lastIndex < m[2].length) {
    const found = token.exec(m[2]);
    if (!found) throw new Error('Unsupported Operations literal');
    let s = found[0];
    if (/^\s|^\//.test(s)) continue;
    if (s[0] === "'")
      s = '"' + s.slice(1, -1).replace(/\\.|"/g, (ch) => (ch === "\\'" ? "'" : ch === '"' ? '\\"' : ch)) + '"';
    if (s === ':' && /^[a-zA-Z_$]/.test(parts.at(-1) || ''))
      parts[parts.length - 1] = JSON.stringify(parts.at(-1));
    if ((s === '}' || s === ']') && parts.at(-1) === ',') parts.pop();
    parts.push(s);
  }
  return JSON.parse(parts.join(' '));
}

const positive = (n) => (Number.isFinite(n) && n > 0 ? n : null);
const validDay = (d) =>
  typeof d === 'string' &&
  /^\d{4}-\d\d-\d\d$/.test(d) &&
  Number.isFinite(Date.parse(d)) &&
  new Date(d).toISOString().slice(0, 10) === d;
const ordered = (rows) => [...rows.values()].sort((a, b) => a.date.localeCompare(b.date));

function paperBars(rows) {
  const byDay = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!Array.isArray(row)) continue;
    const [date, open, low, close] = row;
    if (validDay(date) && positive(close))
      byDay.set(date, { date, open: positive(open), low: positive(low), close, source: 'Paper' });
  }
  return ordered(byDay);
}

// Keep actual dated closes separate from scanner observations and plan prices.
// SPY appears in multiple weekly batches. Later batches supersede shared dates.
export function historyFor(sym) {
  return live.paper.state === 'ok' ? (live.paper.data.history.get(sym) ?? []) : [];
}

async function loadPaper() {
  const d = await read(SRC.paper);
  if (!Array.isArray(d.ranked?.qualified)) throw new Error('Missing paper ranking');
  const q = d.ranked.qualified;
  const bySector = Object.create(null);
  for (const p of q) bySector[p.sector] = (bySector[p.sector] || 0) + 1;
  const setups = d.funnel?.setupMatches ?? {};
  const lastBy = new Map();
  for (const list of [d.ranked.emerging, d.ranked.near, q])
    for (const r of list ?? []) if (positive(r.last)) lastBy.set(r.sym, r.last);
  const history = new Map();
  for (const batch of Object.keys(d.paths || {}).sort()) {
    for (const [sym, rows] of Object.entries(d.paths[batch] ?? {})) {
      const byDay = new Map((history.get(sym) || []).map((b) => [b.date, b]));
      for (const b of paperBars(rows)) byDay.set(b.date, b);
      history.set(sym, ordered(byDay));
    }
  }
  const positions = [];
  for (const c of d.cohorts ?? [])
    for (const k of c.picks ?? []) {
      if (k.status !== 'entered') continue;
      const bars = paperBars(d.paths?.[c.asOf]?.[k.sym]);
      const scan = lastBy.get(k.sym),
        bar = bars.at(-1);
      const m = (d.marks ?? []).find(
        (x) =>
          x.asOf === c.asOf &&
          x.sym === k.sym &&
          Number(x.horizon) === 5 &&
          [x.ret, x.spyRet, x.alpha].every(Number.isFinite),
      );
      positions.push({
        sym: k.sym,
        cohort: c.asOf,
        weightPct: k.w,
        setup: k.setup,
        theme: k.theme,
        entry: k.entryPx,
        entryDate: k.entryDate,
        stop: k.stop,
        tp1: k.tp1,
        bars,
        last: scan ?? bar?.close ?? null,
        lastFrom: scan != null ? 'scan' : (bar?.date ?? null),
        mark: m ? { horizon: 5, ret: m.ret, spyRet: m.spyRet, alpha: m.alpha } : null,
      });
    }
  const m5 = d.metrics?.['5'];
  const drops = (d.evaluation?.simulated?.arms?.paper?.perCohort ?? [])
    .map((x) => x.worstNameDrawdownPct)
    .filter(Number.isFinite);
  return {
    asOf: d.status && d.status !== 'ok' ? (d.lastSuccessAsOf ?? null) : d.asOf,
    rulesVersion: d.rulesVersion,
    status: d.status,
    scanned: d.universe?.scanned ?? null,
    setups: (setups.A || 0) + (setups.B || 0) + (setups.C || 0),
    qualified: q,
    qualifiedCount: d.funnel?.qualified ?? q.length,
    nearCount: d.funnel?.near ?? null,
    batch: d.batch ?? null,
    bySector: Object.entries(bySector).sort((a, b) => b[1] - a[1]),
    positions,
    history,
    cohortCount: (d.cohorts ?? []).length,
    graded:
      m5 && [m5.n, m5.hit, m5.avgAlpha].every(Number.isFinite)
        ? { n: m5.n, hit: m5.hit, avgAlpha: m5.avgAlpha, horizon: 5 }
        : null,
    techBatchPct: d.concentration?.techBatchPct ?? d.batch?.techBatchPct ?? null,
    worstNameDrawdownPct: drops.length ? Math.min(...drops) : null,
  };
}

// Prefer typed fields. Legacy target files embed the range and plan price in text.
// Anchor the range at the beginning so a historical range in commentary cannot replace it.
function entryParts(n) {
  const s = String(n.entry ?? '').replace(/,/g, '');
  const r = s.match(/^\s*\$?(\d+(?:\.\d+)?)\s*[-–—]\s*\$?(\d+(?:\.\d+)?)/);
  const sp = s.match(/\$(\d+(?:\.\d+)?)\s+spot\b/i) || s.match(/\bspot\s*~?\$?(\d+(?:\.\d+)?)/i);
  const lo = positive(n.entryLo) ?? positive(Number(r?.[1])),
    hi = positive(n.entryHi) ?? positive(Number(r?.[2]));
  const validRange = lo != null && hi != null && lo <= hi;
  return {
    entryLo: validRange ? lo : null,
    entryHi: validRange ? hi : null,
    spot: positive(n.spot) ?? positive(Number(sp?.[1])),
  };
}
// These are measured trailing returns, in percentage points. They do not
// establish intermediate prices. Accept only complete, dated claim formats.
const returnClaim =
  /^3m\s+([+-]?\d{1,5}(?:\.\d{1,6})?)%\s*,\s*6m\s+([+-]?\d{1,5}(?:\.\d{1,6})?)%(?:\s+vs\.?\s+SPY\s+([+-]?\d{1,5}(?:\.\d{1,6})?)%\s*\/\s*([+-]?\d{1,5}(?:\.\d{1,6})?)%)?\.?$/i;
function observed(record, sym) {
  return record?.ticker === sym && record.status === 'observed' && Array.isArray(record.evidence) ? record : null;
}
function measuredReturns(record, sym) {
  const samples = [];
  for (const row of observed(record, sym)?.evidence ?? []) {
    if (!validDay(row?.asOf) || typeof row.claim !== 'string' || row.claim.length > 160) continue;
    const match = returnClaim.exec(row.claim.trim().replace(/−/g, '-'));
    if (!match) continue;
    const [m3, m6, spy3, spy6] = match.slice(1).map((v) => (v === undefined ? null : Number(v)));
    if (m3 < -100 || m6 < -100) continue;
    const validBenchmark = spy3 != null && spy6 != null && spy3 >= -100 && spy6 >= -100;
    samples.push({
      asOf: row.asOf,
      m3,
      m6,
      spy3: validBenchmark ? spy3 : null,
      spy6: validBenchmark ? spy6 : null,
    });
  }
  if (!samples.length) return null;
  const latest = samples.sort((a, b) => b.asOf.localeCompare(a.asOf))[0];
  if (samples.some((r) => r.asOf === latest.asOf && (r.m3 !== latest.m3 || r.m6 !== latest.m6))) return null;
  if (samples.some((r) => r.asOf === latest.asOf && (r.spy3 !== latest.spy3 || r.spy6 !== latest.spy6))) {
    return { ...latest, spy3: null, spy6: null, ambiguousBenchmark: true };
  }
  return latest;
}
export function researchFor(evidence, sym) {
  const records = evidence?.[sym];
  const factors = {};
  for (const key of ['quality', 'growth', 'momentum']) {
    const r = observed(records?.[key], sym);
    const dates = new Set(r?.evidence.map((e) => e?.asOf));
    const date = dates.size === 1 ? [...dates][0] : null;
    factors[key] =
      r && Number.isFinite(r.score) && r.score >= 0 && r.score <= 10
        ? {
            score: r.score,
            note: typeof r.note === 'string' ? r.note.slice(0, 500) : '',
            asOf: validDay(date) ? date : null,
          }
        : null;
  }
  const returns = measuredReturns(records?.momentum, sym);
  if (returns) {
    const spy = measuredReturns(evidence?.SPY?.momentum, 'SPY');
    if (sym === 'SPY' || returns.ambiguousBenchmark) returns.spy3 = returns.spy6 = null;
    else if (spy?.asOf === returns.asOf) {
      // Only share benchmark values across names for the same observation date.
      const agrees = returns.spy3 == null || (returns.spy3 === spy.m3 && returns.spy6 === spy.m6);
      returns.spy3 = agrees ? spy.m3 : null;
      returns.spy6 = agrees ? spy.m6 : null;
    }
    delete returns.ambiguousBenchmark;
  }
  return { returns, factors };
}

async function loadAgentic() {
  const d = await read(SRC.agentic);
  if (!Array.isArray(d.names)) throw new Error('Missing targets');
  const names = d.names
    .filter((n) => typeof n?.ticker === 'string')
    .map((n) => ({
      ticker: n.ticker,
      sector: n.sector,
      weightPct: n.weightPct,
      entry: n.entry,
      stop: positive(n.stop),
      target: positive(n.target),
      thesis: n.thesis,
      phaseOut: !!n.phaseOut,
      capPct: n.singleNameCapPct ?? null,
      ...entryParts(n),
      ...researchFor(d.research?.evidence, n.ticker),
    }))
    .sort((a, b) => (b.weightPct || 0) - (a.weightPct || 0));
  const c = d.construction ?? {};
  return { asOf: d.asOf, names, active: c.active ?? null, phaseOut: c.phaseOut ?? null };
}

async function loadOps() {
  const file = (url, name) => read(url, (text) => parseAssignment(text, name));
  const [D, L, checks] = await Promise.all([
    file(SRC.hqData, 'HQ_DATA').catch(() => null),
    file(SRC.hqLedger, 'HQ_LEDGER'),
    file(SRC.hqChecks, 'HQ_CHECKS').catch(() => null),
  ]);
  if (!Array.isArray(L.areas)) throw new Error('Missing ledger');
  const ledgerAt = Date.parse(L.asOfISO);
  const open = (Array.isArray(D?.needs) ? D.needs : [])
    .filter((n) => {
      if (n.hideWhenLedgerAfter && ledgerAt > Date.parse(n.hideWhenLedgerAfter)) return false;
      const state = checks?.items?.[n.key]?.state;
      return !state || state === 'open';
    })
    .map((n) => ({
      key: typeof n.key === 'string' ? n.key : null,
      checkedAt: typeof checks?.items?.[n.key]?.atISO === 'string' ? checks.items[n.key].atISO : null,
      title: n.title,
      note: (n.chip || '').replace(/^Waiting on you\s*·\s*/i, ''),
      who: n.who,
      checkNote: typeof checks?.items?.[n.key]?.note === 'string' ? checks.items[n.key].note : '',
      desc: n.desc || '',
      steps: Array.isArray(n.steps) ? n.steps.filter((x) => typeof x === 'string') : [],
    }));
  const items = [
    ...open,
    ...(L.blockers ?? [])
      .filter((x) => !(Array.isArray(D?.resolvedBlockers) && D.resolvedBlockers.includes(x.text)))
      .map((x) => {
        const guide = Array.isArray(D?.howto) && D.howto.find((g) =>
          typeof g?.match === 'string' && g.match && String(x.text).toLowerCase().includes(g.match.toLowerCase()));
        return {
          title: x.text,
          note: x.hint || '',
          who: x.who,
          desc: typeof guide?.desc === 'string' ? guide.desc : '',
          steps: Array.isArray(guide?.steps) ? guide.steps.filter((v) => typeof v === 'string') : [],
        };
      }),
  ];
  const areas = L.areas.map((ar) => {
    const counts = { ok: 0, norec: 0, fail: 0, other: 0, verified: 0 };
    const tasks = ar.tasks.map((t) => {
      const status = ['ok', 'norec', 'fail'].includes(t.s) ? t.s : 'other';
      counts[status]++;
      const verified = status === 'ok' && t.v === 'yes';
      if (verified) counts.verified++;
      return { name: t.n, last: t.l || '', cadence: t.c || '', status: t.s || 'other', verified };
    });
    return { name: ar.name, total: tasks.length, ...counts, tasks };
  });
  const partial = [
    L.partial === true && 'Partial ledger',
    !Array.isArray(D?.needs) && 'Open items unavailable',
    !checks?.items && 'Checks unavailable',
  ]
    .filter(Boolean)
    .join(' · ');
  // Project notes have their own editorial date. Never stamp them with the newer ledger date.
  // Keep a small text-only projection. Project destinations are fixed by the room.
  const projects = Array.isArray(D?.projects)
    ? D.projects.filter((p) => typeof p?.name === 'string' && p.name.trim()).map((p) =>
        Object.fromEntries(
          ['id', 'name', 'status', 'summary', 'verified', 'next'].map((k) => [
            k,
            typeof p[k] === 'string' ? p[k] : '',
          ]),
        ),
      )
    : null;
  return {
    projects,
    projectsAsOf: typeof D?.projectsAsOf === 'string' ? D.projectsAsOf : '',
    asOf: L.asOfISO,
    partialLedger: L.partial === true,
    needs: items.filter((x) => x.who === 'jack'),
    blocked: items.filter((x) => x.who !== 'jack'),
    areas,
    partial,
    paused: (L.paused ?? []).length,
    pausedNames: (L.paused ?? []).filter((x) => typeof x === 'string'),
  };
}

async function loadNfl() {
  return footballArchive(await read(SRC.nfl));
}

// Manual refresh joins an existing fetch so the dock only confirms completion
// after all four groups settle.
let loading;
export function loadLive() {
  if (!loading)
    loading = Promise.resolve()
      .then(readSources)
      .finally(() => {
        loading = null;
      });
  return loading;
}
async function readSources() {
  const feeds = { paper: loadPaper, agentic: loadAgentic, ops: loadOps, nfl: loadNfl };
  for (const k of Object.keys(feeds)) if (live[k].state !== 'ok') live[k] = { state: 'loading' };
  emit();
  await Promise.all(
    Object.entries(feeds).map(async ([key, load]) => {
      try {
        live[key] = { state: 'ok', data: await load() };
      } catch (e) {
        const error =
          e.name === 'AbortError'
            ? 'Request timed out'
            : /^HTTP \d{3}$/.test(e.message)
              ? e.message
              : 'Check the connection or published file';
        live[key] = { state: 'error', error };
      }
      emit();
    }),
  );
  live.loadedAt = Date.now();
  emit();
}

// Allow a Friday paper scan through Monday morning in New York. After that
// it must not inherit a full extra day merely because the viewer opened on Monday.
const eastern = new Intl.DateTimeFormat('en-US', {
  timeZone: 'America/New_York',
  weekday: 'short',
  hour: '2-digit',
  hourCycle: 'h23',
});
export function isStale(key, now = Date.now()) {
  const s = live[key];
  if (s?.state !== 'ok') return false;
  const t = Date.parse(s.data.asOf);
  if (!Number.isFinite(t) || t > now + 5 * 60000) return true;
  let hours = { paper: 30, agentic: 8 * 24, ops: 16, nfl: 8 * 24 }[key];
  if (key === 'paper') {
    if (s.data.status && s.data.status !== 'ok') return true;
    const local = Object.fromEntries(eastern.formatToParts(now).map((p) => [p.type, p.value]));
    if (local.weekday === 'Sat') hours += 24;
    if (local.weekday === 'Sun' || (local.weekday === 'Mon' && Number(local.hour) < 10)) hours += 48;
  }
  return (now - t) / 36e5 > hours;
}

export function stamp(iso) {
  if (!Number.isFinite(Date.parse(iso))) return 'Undated';
  const date = new Date(validDay(iso) ? iso + 'T12:00:00' : iso);
  return date.toLocaleDateString([], { month: 'short', day: 'numeric' });
}
