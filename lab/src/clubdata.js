// Strict projections of published fantasy results and optional device copies.
// Never execute a remote script or retain account identifiers, roster or owner fields.
const n = Number.isFinite;
const count = (x) => Number.isInteger(x) && x >= 0;
const day = (d) =>
  typeof d === 'string' &&
  /^\d{4}-\d\d-\d\d$/.test(d) &&
  n(Date.parse(d)) &&
  new Date(d).toISOString().slice(0, 10) === d;
const score = (x) =>
  n(x) ? x : typeof x === 'string' && x.length < 20 && /^-?\d+(\.\d+)?$/.test(x) ? Number(x) : null;
function team(t) {
  if (typeof t.n !== 'string' || !t.n.trim() || ![t.w, t.l, t.ti ?? 0].every(count) || !n(t.pf))
    throw Error('Incomplete standings');
  const ties = t.ti ?? 0,
    played = t.w + t.l + ties;
  return {
    name: t.n.trim().slice(0, 100),
    wins: t.w,
    losses: t.l,
    ties,
    played,
    pf: t.pf,
    pa: n(t.pa) ? t.pa : null,
    scores: (Array.isArray(t.s) ? t.s : []).slice(0, played).map((v) => (n(v) ? v : null)),
  };
}
// League History sorts by wins (ties count half), then total points. This is
// regular-season form. Playoff finishes live separately in the source app.
function table(year, date, teams) {
  if (!Number.isInteger(year) || year < 1990 || year > 2100 || !teams.length) throw Error('No season');
  teams.sort((a, b) => b.wins + b.ties / 2 - (a.wins + a.ties / 2) || b.pf - a.pf || a.name.localeCompare(b.name));
  return { year, date, teams, played: Math.max(...teams.map((t) => t.played)) };
}
export function standings(source) {
  if (!Array.isArray(source?.t) || !day(source.d)) throw Error('Missing dated standings');
  return table(source.y, source.d, source.t.map(team));
}

// Read only explicitly formatted regular-season rows in the history array.
// If the site changes format, fail closed rather than guessing at records.
export function archive(source) {
  const block = /const\s+LEAGUE_HISTORY\s*=\s*\[([\s\S]*?)\n\s*\];/.exec(source)?.[1];
  if (!block) throw Error('Missing archive');
  const years = [];
  for (const section of block.split(/(?=^\s*\{ yr: \d{4}, games: )/m)) {
    const head = /^\s*\{ yr: (\d{4}), games: (\d+),/.exec(section);
    if (!head) continue;
    const body = /rows:\s*\[([^\]]*)\]/.exec(section)?.[1];
    if (!body) throw Error('Missing rows');
    const rows = body
      .trim()
      .split('\n')
      .filter((line) => line.trim())
      .map((line) => {
        const m =
          /^\s*\{ t: ("(?:[^"\\]|\\.)*"), w: (\d+), l: (\d+), pf: ([\d.]+), pa: ([\d.]+)(?:, tx: \d+)?(?:, seed: \d+)? \},?\s*$/.exec(
            line,
          );
        if (!m || +m[2] + +m[3] !== +head[2]) throw Error('Unrecognized archive row');
        return team({ n: JSON.parse(m[1]), w: +m[2], l: +m[3], pf: +m[4], pa: +m[5] });
      });
    years.push(table(+head[1], null, rows));
  }
  if (!years.length) throw Error('No archived seasons');
  return years.sort((a, b) => b.year - a.year);
}

export function savedMatchup(d, now = Date.now()) {
  const at = d?.coreSyncedAt ?? d?.syncedAt,
    m = d?.matchup;
  if (
    !n(at) ||
    at > now + 300000 ||
    now - at > 30 * 86400000 ||
    !m?.me?.team ||
    !m.opponent?.team ||
    d.team !== m.me.team ||
    d.opponent?.opponent !== m.opponent.team
  )
    return null;
  const mine = score(m.me.score),
    other = score(m.opponent.score);
  if (mine === null || other === null) return null;
  return { at, mine, other };
}

export function savedPicks(d) {
  const weeks = [];
  for (const [season, s] of Object.entries(d ?? {})) {
    if (!/^20\d\d$/.test(season)) continue;
    for (const [week, w] of Object.entries(s?.weeks ?? {})) {
      if (!/^([1-9]|1[0-8])$/.test(week)) continue;
      const matchups = [];
      for (const [id, p] of Object.entries(w?.picks ?? {})) {
        if (!['home', 'away'].includes(p?.side)) continue;
        const m = /^([A-Z]{2,4}) @ ([A-Z]{2,4})$/.exec(p.m || '');
        const side = m ? m[p.side === 'home' ? 2 : 1] : 'Team unavailable';
        const spread = score(p.sp);
        matchups.push({
          side,
          matchup: m ? m[0] : 'Saved game',
          spread: spread === null ? null : p.side === 'home' ? spread : -spread,
          key: Array.isArray(w.keys) && w.keys.some((k) => String(k) === id),
          at: n(p.at) && p.at > 0 && p.at <= Date.now() + 300000 ? p.at : null,
        });
      }
      if (matchups.length) weeks.push({ season: +season, week: +week, matchups });
    }
  }
  return weeks.sort((a, b) => b.season - a.season || b.week - a.week);
}
