// Public ESPN scoreboards, standings and team schedules. All caches are in
// memory. A date change moves the view to another entry before the fetch starts.
const host = 'https://site.api.espn.com/apis/';
const sports = {
  nfl: 'football/nfl',
  mlb: 'baseball/mlb',
  nba: 'basketball/nba',
  cfb: 'football/college-football',
  cbb: 'basketball/mens-college-basketball',
};
const eastern = { timeZone: 'America/New_York' };
const calendar = new Intl.DateTimeFormat('en-US', {
  ...eastern,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
});
const clock = new Intl.DateTimeFormat('en-US', {
  ...eastern,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const validDay = (s) =>
  typeof s === 'string' &&
  /^\d{4}-\d\d-\d\d$/.test(s) &&
  Number.isFinite(Date.parse(s)) &&
  new Date(s).toISOString().slice(0, 10) === s;
export function todayET(instant = Date.now()) {
  if (validDay(instant)) return instant;
  const d = Object.fromEntries(calendar.formatToParts(new Date(instant)).map((p) => [p.type, p.value]));
  return d.year + '-' + d.month + '-' + d.day;
}
export function shiftDate(day, delta) {
  if (!validDay(day) || !Number.isInteger(delta)) throw new RangeError('Invalid calendar date');
  const d = new Date(day + 'T12:00:00Z');
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
}
const list = (v) => (Array.isArray(v) ? v : []);
const str = (v) => (typeof v === 'string' ? v.trim().slice(0, 180) : '');
const number = (v) =>
  (typeof v === 'number' || (typeof v === 'string' && v.trim())) && Number.isFinite(Number(v)) ? Number(v) : null;
const iso = (v) => (typeof v === 'string' && Number.isFinite(Date.parse(v)) ? new Date(v).toISOString() : null);
const hex = (v) => (typeof v === 'string' && /^#?[a-f\d]{6}$/i.test(v || '') ? '#' + v.replace('#', '') : null);
const code = (t) => str(t?.abbreviation).toUpperCase() || str(t?.shortDisplayName).toUpperCase() || 'TBD';
const name = (t) => str(t?.displayName) || str(t?.shortDisplayName) || code(t);
const rank = (v) => (Number.isInteger(v) && v > 0 && v <= 25 ? v : null);
const college = (key) => key === 'cfb' || key === 'cbb';
// Use only the rank ESPN attaches to this competitor in this game. The
// current standings seed and today's poll cannot verify a different date.
// ESPN uses 99 for an explicitly unranked team.
function eventRank(side) {
  const raw = side?.curatedRank?.current;
  const value = typeof raw === 'string' && /^\d{1,2}$/.test(raw) ? Number(raw) : raw;
  return value === 99 ? 99 : rank(value);
}
export function includeGame(key, g) {
  return !college(key) || rank(g?.homeRank) !== null || rank(g?.awayRank) !== null;
}
function selectGames(key, games) {
  if (!college(key)) return { games, top25Only: false, unverified: 0 };
  const selected = games.filter((g) => includeGame(key, g));
  // Count only omitted games whose status is uncertain. A verified
  // ranked opponent qualifies even if the other team's rank is missing.
  const unverified = games.filter((g) => !includeGame(key, g) && !g.ranksKnown).length;
  return { games: selected, top25Only: true, unverified };
}
function link(url) {
  try {
    const u = new URL(url);
    return u.protocol === 'https:' &&
      ['www.espn.com', 'espn.com'].includes(u.hostname) &&
      !u.username &&
      !u.password
      ? u.href
      : '';
  } catch {
    return '';
  }
}
function gameStatus(type) {
  const raw = [type?.name, type?.description].join(' ').toLowerCase();
  if (/postpon/.test(raw)) return 'Postponed';
  if (/cancel/.test(raw)) return 'Canceled';
  if (/suspend/.test(raw)) return 'Suspended';
  if (/delay/.test(raw)) return 'Delayed';
  if (type?.completed === true || /final/.test(raw)) return 'Final';
  return { pre: 'Scheduled', in: 'Live', post: 'Final' }[type?.state] || 'Unknown';
}
function gameSide(side, team, status) {
  const t = team?.team,
    ranked = rank(eventRank(team));
  const record = list(team?.records ?? team?.record).find((r) => r?.type === 'total' || r?.name === 'overall');
  const points = team?.score;
  const score = number(points?.value ?? points?.displayValue ?? points);
  return {
    [side]: code(t),
    [side + 'Id']: String(t?.id ?? ''),
    [side + 'Name']: name(t),
    [side + 'Short']: str(t?.shortDisplayName) || str(t?.location),
    [side + 'Color']: hex(t?.color),
    [side + 'Rank']: ranked,
    [side + 'Record']: str(record?.summary) || str(record?.displayValue),
    [side + 'Score']: ['Final', 'Live', 'Suspended'].includes(status) ? score : null,
  };
}
function parseGame(e) {
  const c = e?.competitions?.[0],
    date = iso(c?.date ?? e?.date),
    id = String(e?.id ?? '');
  if (!c || !date || !id) return null;
  const side = (k) => list(c.competitors).find((t) => t.homeAway === k);
  const type = (c.status ?? e.status)?.type,
    status = gameStatus(type);
  const timeValid = e.timeValid !== false && c.timeValid !== false && !/TBD|TBA/i.test(type?.shortDetail ?? '');
  const detail =
    status === 'Scheduled'
      ? timeValid
        ? clock.format(new Date(date))
        : 'Time TBD'
      : str(type?.shortDetail) || str(type?.description) || status;
  const stations = list(c.broadcasts)
    .flatMap((b) => [...list(b.names), b.media?.shortName])
    .map(str)
    .filter(Boolean);
  const links = list(e.links);
  return {
    id,
    date,
    week: number(e.week?.number),
    season: number(e.season?.year),
    status,
    detail,
    timeValid,
    neutral: c.neutralSite === true,
    venue: str(c.venue?.fullName),
    broadcast: [...new Set(stations)].join(' / ') || str(c.broadcast),
    link: link((links.find((l) => list(l.rel).includes('summary')) ?? links[0])?.href),
    ranksKnown: eventRank(side('home')) !== null && eventRank(side('away')) !== null,
    ...gameSide('away', side('away'), status),
    ...gameSide('home', side('home'), status),
  };
}
function gamesOf(d) {
  if (!Array.isArray(d?.events)) throw Error('Missing schedule');
  const unique = new Map();
  for (const event of d.events) {
    const game = parseGame(event);
    if (game) unique.set(game.id, game);
  }
  if (d.events.length && !unique.size) throw Error('Unrecognized games');
  return [...unique.values()].sort((a, b) => a.date.localeCompare(b.date));
}
export function parseBoard(d, date, league) {
  return {
    date,
    ...selectGames(
      league,
      gamesOf(d).filter((g) => todayET(g.date) === date),
    ),
    season: number(d.leagues?.[0]?.season?.year),
  };
}
export function parseTeam(d, league) {
  const t = d?.team;
  if (!t?.abbreviation) throw Error('Missing team');
  const games = gamesOf(d);
  // Off-season schedules can already cover next year while the record is
  // still from the season just completed. Keep the dates independent.
  return {
    team: code(t),
    name: name(t),
    color: hex(t.color),
    record: str(t.recordSummary),
    standing: str(t.standingSummary),
    season: number(d.season?.year),
    seasonLabel: str(t.seasonSummary) || str(d.season?.displayName) || String(d.season?.year ?? ''),
    link: link(t.clubhouse),
    ...selectGames(league, games),
  };
}
export function parseStandings(d) {
  const groups = [];
  function collect(node) {
    if (Array.isArray(node?.standings?.entries)) groups.push(node);
    else for (const child of list(node?.children)) collect(child);
  }
  collect(d);
  if (!groups.length && (!Array.isArray(d?.children) || d.children.length)) throw Error('Missing standings');
  const first = groups[0]?.standings;
  const season = number(first?.season ?? d.season?.year);
  const seasonLabel = str(first?.seasonDisplayName) || String(season ?? '');
  const rows = [];
  for (const group of groups) {
    const entries = [];
    for (const e of group.standings.entries) {
      if (!e?.team?.id) continue;
      // ESPN repeats stat names for home/road/conference splits. Overall is first.
      const stats = list(e.stats);
      const stat = (k) => stats.find((s) => s.name === k);
      const val = (k) => number(stat(k)?.value);
      const show = (k) => str(stat(k)?.displayValue);
      // Some FBS standings omit losses and winPercent. Only derive them
      // from an unambiguous published overall W-L[-T] record.
      const overall = show('overall');
      const parts = /^\d+-\d+(-\d+)?$/.test(overall) ? overall.split('-').map(Number) : [];
      const wins = val('wins') ?? parts[0] ?? null,
        losses = val('losses') ?? parts[1] ?? null,
        ties = val('ties') ?? parts[2] ?? null;
      const total = wins != null && losses != null ? wins + losses + (ties ?? 0) : 0;
      const pct = val('winPercent') ?? (total ? (wins + (ties ?? 0) / 2) / total : null);
      const record =
        overall || (wins != null && losses != null ? [wins, losses, ...(ties ? [ties] : [])].join('-') : '');
      const seed = val('playoffSeed');
      entries.push({
        id: String(e.team.id),
        team: code(e.team),
        name: name(e.team),
        group: str(group.name) || str(group.shortName),
        rank: Number.isInteger(seed) && seed > 0 ? seed : null,
        wins,
        losses,
        ties,
        record,
        pct,
        gb: show('gamesBehind'),
        confRecord: show('vs. Conf.'),
        streak: show('streak'),
      });
    }
    rows.push(
      ...entries.sort(
        (a, b) =>
          (a.rank ?? Infinity) - (b.rank ?? Infinity) ||
          (b.pct ?? -1) - (a.pct ?? -1) ||
          a.name.localeCompare(b.name),
      ),
    );
  }
  if (!rows.length && groups.some((g) => g.standings.entries.length)) throw Error('Unrecognized standings');
  return { season, seasonLabel, rows };
}

export const scorefeed = { boards: {}, today: {}, standings: {}, teams: {}, comparison: {} };
const entries = new Map(),
  listeners = new Set();
export function onScores(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
function emit() {
  for (const fn of listeners) fn();
}
function path(league, standings = false) {
  if (!Object.hasOwn(sports, league)) throw Error('Unsupported sport');
  return host + (standings ? '' : 'site/') + 'v2/sports/' + sports[league] + '/';
}
function prune() {
  if (entries.size <= 45) return;
  const active = new Set(Object.values(scorefeed).flatMap((table) => Object.values(table)));
  for (const [url, e] of entries) {
    if (!active.has(e) && !e.refreshing) entries.delete(url);
    if (entries.size <= 35) break;
  }
}
// Cache by exact request so ticker, room, and rapid back/forward navigation
// share in-flight work. A slow old response only mutates its own entry.
function load(table, key, url, date, ttl, parse, force) {
  let e = entries.get(url);
  if (!e) {
    e = {
      state: 'loading',
      date,
      data: null,
      asOf: null,
      sourceDated: false,
      refreshedAt: null,
      error: '',
      refreshing: false,
      get stale() {
        return !!this.error || (!!this.asOf && Date.now() - Date.parse(this.asOf) > this.ttl * 2);
      },
    };
    entries.set(url, e);
  }
  e.ttl = ttl;
  const changed = table[key] !== e;
  table[key] = e;
  if (e.pending || (!force && Date.now() - (e.attempted ?? 0) < (e.error ? 30000 : ttl))) {
    if (changed) emit();
    return e.pending ?? Promise.resolve(e);
  }
  e.refreshing = true;
  if (!e.data) e.state = 'loading';
  e.attempted = Date.now();
  e.pending = Promise.resolve().then(async () => {
    const controller = new AbortController(),
      timer = setTimeout(() => controller.abort(), 16000);
    try {
      const r = await fetch(url, {
        signal: controller.signal,
        credentials: 'omit',
        referrerPolicy: 'no-referrer',
        cache: 'no-store',
      });
      if (!r.ok) throw Error('HTTP ' + r.status);
      const raw = await r.json();
      if (!raw || raw.error || raw.status === 'error') throw Error('Unavailable');
      const data = parse(raw),
        refreshedAt = new Date().toISOString(),
        sourceTime = iso(raw.timestamp);
      Object.assign(e, {
        state: 'ok',
        data,
        refreshedAt,
        asOf: sourceTime ?? refreshedAt,
        sourceDated: !!sourceTime,
        error: '',
      });
    } catch (err) {
      e.state = e.data ? 'ok' : 'error';
      e.error = controller.signal.aborted
        ? 'ESPN timed out'
        : /^HTTP \d{3}$/.test(err?.message)
          ? 'ESPN ' + err.message
          : 'ESPN unavailable';
    } finally {
      clearTimeout(timer);
      e.refreshing = false;
      delete e.pending;
      prune();
      emit();
    }
    return e;
  });
  const pending = e.pending;
  emit();
  return pending;
}
function board(table, league, date, force) {
  if (!validDay(date)) throw RangeError('Invalid calendar date');
  // Scan the full group to catch either ranked side and count missing ranks.
  const group = league === 'cfb' ? '&groups=80' : league === 'cbb' ? '&groups=50' : '';
  const url = path(league) + 'scoreboard?dates=' + date.replaceAll('-', '') + '&limit=1000' + group;
  return load(
    table,
    league,
    url,
    date,
    date === todayET() ? 60000 : 900000,
    (d) => parseBoard(d, date, league),
    force,
  );
}
export function loadBoard(league, date = todayET(), force = false) {
  return board(scorefeed.boards, league, date, force);
}
export function loadToday(force = false) {
  const date = todayET();
  return Promise.all(Object.keys(sports).map((k) => board(scorefeed.today, k, date, force)));
}
export function loadStandings(league, force = false) {
  return load(scorefeed.standings, league, path(league, true) + 'standings', null, 900000, parseStandings, force);
}
export function loadTeam(league, team, force = false) {
  const id = String(team).toUpperCase();
  if (!/^[A-Z0-9]{1,12}$/.test(id)) throw Error('Invalid team code');
  return load(
    scorefeed.teams,
    league + ':' + id,
    path(league) + 'teams/' + id.toLowerCase() + '/schedule',
    null,
    300000,
    (d) => parseTeam(d, league),
    force,
  );
}

// Two independent slots keep comparisons from changing the selected team's
// schedule. Include the requested season so past dates never use this year's form.
export function comparisonKey(g, side) {
  const id = g?.[side + 'Id'];
  return /^\d+$/.test(id) && Number.isInteger(g.season) && g.season >= 1900 && g.season <= 2200
    ? id + '?season=' + g.season
    : null;
}
export function loadComparison(key, g, side, force = false) {
  if (!includeGame(key, g) || !comparisonKey(g, side)) return;
  const url = path(key) + 'teams/' + g[side + 'Id'] + '/schedule?season=' + g.season;
  return load(
    scorefeed.comparison,
    side,
    url,
    null,
    300000,
    (d) => ({ ...parseTeam(d, key), scope: key + '/' + comparisonKey(g, side) }),
    force,
  );
}
// Last five completed games in the returned schedule, sorted by actual start.
// Exclude the selected event, later games, wrong seasons and incomplete scores.
export function teamForm(key, g, side, rows) {
  const id = g[side + 'Id'],
    opponent = g[side === 'home' ? 'awayId' : 'homeId'];
  const eligible = (rows || [])
    .filter(
      (e) =>
        includeGame(key, e) &&
        String(e.id) !== String(g.id) &&
        e.season === g.season &&
        e.status === 'Final' &&
        Date.parse(e.date) < Date.parse(g.date) &&
        Number.isFinite(e.homeScore) &&
        Number.isFinite(e.awayScore) &&
        id &&
        (e.homeId === id || e.awayId === id),
    )
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date))
    .map((e) => {
      const own = e.homeId === id ? 'home' : 'away',
        opp = own === 'home' ? 'away' : 'home';
      return {
        date: e.date,
        opponent: e[opp],
        meeting: e[opp + 'Id'] === opponent,
        scored: e[own + 'Score'],
        allowed: e[opp + 'Score'],
        margin: e[own + 'Score'] - e[opp + 'Score'],
      };
    });
  const last = eligible.slice(-5);
  const mean = (k) => (last.length ? last.reduce((n, e) => n + e[k], 0) / last.length : null);
  return {
    last,
    meeting: eligible.findLast((e) => e.meeting) || null,
    scored: mean('scored'),
    allowed: mean('allowed'),
    margin: mean('margin'),
  };
}
