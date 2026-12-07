// Match Sports Hub's published model routing. The historical challenger and
// owner-only fantasy services have no place in these public, read-only queries.
const HUB = 'https://mcdermottj639.github.io/Sports-Hub/';
const PROJECT = 'https://oqrfdhoyyogjmiqmjhnp.supabase.co';
const versions = { nfl: 'nfl-football-v1', nba: 'nba-v1', cbb: 'cbb-v1', cfb: 'v239', mlb: 'v239' };
export const college = (key) => key === 'cfb' || key === 'cbb';
export const markets = ['moneyline', 'spread', 'total'];
export const marketName = { moneyline: 'Winner', spread: 'Spread', total: 'Total' };
export const modelFor = (key) => (Object.hasOwn(versions, key) ? versions[key] : null);
export const researchOnly = (key, market) => key === 'cbb' || (key === 'cfb' && market === 'total');
export const validEvent = (id) => /^\d{1,20}$/.test(String(id ?? ''));
const tests = { nfl: 'nfl-football', nba: 'nba', cbb: 'cbb' };
export const hasTest = (key) => Object.hasOwn(tests, key);
const finite = (v) => (Number.isFinite(v) ? v : null);
const probability = (v) => (finite(v) !== null && v >= 0 && v <= 1 ? v : null);
const clean = (v) =>
  typeof v === 'string'
    ? v
        .replace(/[\u0000-\u001f]/g, ' ')
        .trim()
        .slice(0, 90)
    : '';
export function hubLink(key, tab) {
  if (!modelFor(key)) return HUB;
  const sub = { forecast: 'picks', results: 'results', research: 'method' }[tab] || 'picks';
  return HUB + '#/models/' + key + '/' + sub;
}
async function read(url, headers, asText = false) {
  const abort = new AbortController(),
    timer = setTimeout(() => abort.abort(), 14000);
  try {
    const r = await fetch(url, {
      method: 'GET',
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      cache: 'no-store',
      headers,
      signal: abort.signal,
    });
    if (!r.ok) throw Error('Public source unavailable');
    return await (asText ? r.text() : r.json());
  } finally {
    clearTimeout(timer);
  }
}
// Parse only the public browser declaration, never execute remote code. The
// destination is pinned independently. No tokens go in URLs, storage or logs.
function publishable(text) {
  const config = text.match(
    /globalThis\.SPORTS_HUB_SUPABASE\s*=\s*Object\.freeze\(\s*\{\s*url:\s*['"]([^'"]+)['"],\s*key:\s*['"](sb_publishable_[\w-]{16,128})['"],?\s*\}\s*\)/,
  );
  if (!config || config[1] !== PROJECT) throw Error('Unsupported public source');
  return config[2];
}
let pendingConfig;
function publicAccess() {
  // Share concurrent reads only. A rotation is picked up at the next refresh.
  return (pendingConfig ??= read(HUB + 'supabase-config.js', undefined, true)
    .then(publishable)
    .finally(() => {
      pendingConfig = null;
    }));
}
const basic =
  'sport,event_id,model_version,market,starts_at,captured_at,selection,model_probability,result,research:snapshot->researchOnly';
const detail =
  ',selection_home,market_probability,projection,provider,quality,margin:snapshot->forecast->margin,total:snapshot->forecast->total';
const resultFields = ',matchup,final_home_score,final_away_score';
export function normalizeForecasts(rows, key, { event, market } = {}) {
  if (!Array.isArray(rows) || !modelFor(key)) throw Error('Invalid public records');
  const out = [],
    seen = new Set();
  for (const r of rows) {
    const id = String(r?.event_id ?? '');
    if (
      !validEvent(id) ||
      r.sport !== key ||
      r.model_version !== modelFor(key) ||
      !markets.includes(r.market) ||
      (event != null && id !== String(event)) ||
      (market && market !== r.market) ||
      !(Date.parse(r.captured_at) < Date.parse(r.starts_at)) ||
      !clean(r.selection) ||
      !['win', 'loss', 'push', 'pending'].includes(r.result) ||
      (market && r.result === 'pending')
    )
      continue;
    const identity = id + '/' + r.market;
    if (seen.has(identity)) throw Error('Ambiguous forecast');
    seen.add(identity);
    out.push({
      id,
      market: r.market,
      start: r.starts_at,
      captured: r.captured_at,
      selection: clean(r.selection),
      home: typeof r.selection_home === 'boolean' ? r.selection_home : null,
      prob: probability(r.model_probability),
      marketProb: probability(r.market_probability),
      projection: finite(r.projection),
      margin: finite(r.margin),
      total: finite(r.total),
      provider: clean(r.provider),
      warning: Array.isArray(r.quality) ? r.quality.map(clean).filter(Boolean)[0] || '' : '',
      matchup: clean(r.matchup),
      homeScore: finite(r.final_home_score),
      awayScore: finite(r.final_away_score),
      result: r.result,
      research: researchOnly(key, r.market) || r.research === true,
    });
  }
  if (out.length !== rows.length) throw Error('Incomplete or mismatched public records');
  return out;
}
// The ledger has no verified rank at game time. College summaries use all
// model coverage. Never request matchup identities, picks or scores for them.
const aggregateFields = 'sport,model_version,market,starts_at,captured_at,model_probability,result';
function aggregateRows(rows, key, market) {
  if (!Array.isArray(rows)) throw Error('Missing grade sample');
  return rows.map((r) => {
    if (
      r?.sport !== key ||
      r.model_version !== modelFor(key) ||
      r.market !== market ||
      !(Date.parse(r.captured_at) < Date.parse(r.starts_at)) ||
      !['win', 'loss', 'push'].includes(r.result)
    )
      throw Error('Invalid grade sample');
    return { start: r.starts_at, prob: probability(r.model_probability), result: r.result };
  });
}
async function query(key, { event, market }) {
  if (!modelFor(key) || !(event ? validEvent(event) : markets.includes(market))) throw Error('Unknown scope');
  const params = new URLSearchParams({
    sport: 'eq.' + key,
    model_version: 'eq.' + modelFor(key),
    ...(event
      ? {
          event_id: 'eq.' + event,
          market: 'in.(moneyline,spread,total)',
          result: 'in.(pending,win,loss,push)',
          select: basic + detail,
          order: 'market.asc',
          limit: '3',
        }
      : {
          market: 'eq.' + market,
          result: 'in.(win,loss,push)',
          select: college(key) ? aggregateFields : basic + resultFields,
          order: 'starts_at.desc,event_id.desc',
          limit: '30',
        }),
  });
  const data = await read(PROJECT + '/rest/v1/ai_predictions?' + params, { apikey: await publicAccess() });
  return market && college(key)
    ? aggregateRows(data, key, market)
    : normalizeForecasts(data, key, { event, market });
}
export async function loadForecast(key, id) {
  if (!validEvent(id)) throw Error('Choose a game');
  return query(key, { event: String(id) });
}
export function summarize(rows) {
  const wins = rows.filter((r) => r.result === 'win').length,
    losses = rows.filter((r) => r.result === 'loss').length;
  const pushes = rows.filter((r) => r.result === 'push').length;
  const measured = rows.filter((r) => ['win', 'loss'].includes(r.result) && probability(r.prob) !== null);
  const mean = (fn) => (measured.length ? measured.reduce((a, r) => a + fn(r), 0) / measured.length : null);
  return {
    wins,
    losses,
    pushes,
    rate: wins + losses ? wins / (wins + losses) : null,
    n: measured.length,
    expected: mean((r) => r.prob),
    observed: mean((r) => Number(r.result === 'win')),
    brier: mean((r) => (r.prob - Number(r.result === 'win')) ** 2),
  };
}
export async function loadResults(key) {
  const parts = await Promise.allSettled(markets.map((m) => query(key, { market: m })));
  if (parts.every((p) => p.status === 'rejected')) throw Error('No results source');
  return Object.fromEntries(
    markets.map((m, i) => [m, parts[i].status === 'fulfilled' ? parts[i].value : null]),
  );
}
export function normalizeTest(key, d) {
  const nfl = key === 'nfl',
    h = key === 'nba' ? d : key === 'cbb' ? d.top25 : d.holdout,
    w = nfl ? h.moneyline.candidate : h;
  const sample = nfl ? w.n : key === 'nba' ? d.holdoutN : h.games;
  const season = String(nfl ? d.split.holdout : d.holdoutSeason);
  const accuracy = probability(nfl ? w.accuracy : w.winnerAccuracy);
  const baseline = probability(nfl ? h.moneyline.baseline.accuracy : w.homeBaselineAccuracy);
  if (
    !hasTest(key) ||
    !/^\d{4}$/.test(season) ||
    !Number.isInteger(sample) ||
    sample <= 0 ||
    accuracy === null
  )
    throw Error('Missing validation');
  return {
    season,
    sample,
    accuracy,
    baseline,
    brier: finite(w.brier),
    margin: finite(nfl ? h.margin.candidate.mae : w.marginMAE),
    total: finite(nfl ? h.total.candidate.mae : w.totalMAE),
  };
}
export async function loadTest(key) {
  if (!hasTest(key)) throw Error('No historical test');
  return normalizeTest(key, await read(HUB + 'data/' + tests[key] + '-validation.json'));
}
