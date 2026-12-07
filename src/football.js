// The Sports Hub archive provides scores and corrected play-by-play. It usually
// omits clock and final status. A numeric score alone cannot establish either.
const number = (n) => (Number.isFinite(n) ? n : null);
export function scoreStatus(g) {
  const status = String(g.status?.type?.state ?? g.status ?? '').toLowerCase();
  if (
    g.completed === true ||
    g.status?.type?.completed === true ||
    ['final', 'complete', 'completed', 'post'].includes(status)
  )
    return 'Final';
  if (['live', 'in_progress', 'in progress', 'in'].includes(status)) return 'Live';
  if (['canceled', 'cancelled', 'postponed', 'suspended', 'delayed'].includes(status))
    return status[0].toUpperCase() + status.slice(1);
  return Number.isFinite(g.homeScore) && Number.isFinite(g.awayScore) ? 'Score' : 'Scheduled';
}

function side(s = {}) {
  const out = { qb: s.qbs?.[0]?.name ?? null };
  for (const k of ['passEPA', 'rushEPA', 'passN', 'rushN', 'plays', 'success', 'explosive', 'sacks', 'drives'])
    out[k] = number(s[k]);
  return out;
}

export function footballArchive(d) {
  if (!Array.isArray(d.games)) throw new Error('Missing schedule');
  const season = d.currentSeason;
  const byWeek = new Map();
  for (const [index, g] of d.games.entries()) {
    if (!Number.isInteger(g?.season) || !Number.isInteger(g.week) || g.week < 1) continue;
    const key = g.season + '/' + g.week;
    if (!byWeek.has(key)) byWeek.set(key, { season: g.season, week: g.week, games: [] });
    const away = g.away || 'TBD',
      home = g.home || 'TBD';
    byWeek.get(key).games.push({
      id: g.id ?? key + '/' + index,
      season: g.season,
      week: g.week,
      date: g.date,
      away,
      home,
      awayScore: number(g.awayScore),
      homeScore: number(g.homeScore),
      status: scoreStatus(g),
      neutral: g.neutral === true,
      sides: { [away]: side(g.sides?.[away] ?? {}), [home]: side(g.sides?.[home] ?? {}) },
    });
  }
  const weeks = [...byWeek.values()].sort((a, b) => a.season - b.season || a.week - b.week);
  for (const w of weeks) w.games.sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
  // Keep the latest scored week contract for the Operations summary. The
  // navigator can also display future games if the source begins providing them.
  const scored = (g) => g.awayScore != null && g.homeScore != null;
  const current = weeks.filter((w) => w.season === season && w.games.some(scored)).at(-1);
  return {
    asOf: d.generatedAt,
    season,
    week: current?.week ?? null,
    games: current?.games.filter(scored) ?? [],
    weeks,
  };
}

// Prior scored games only. Never include the selected matchup, later weeks
// or a game in progress in the retrospective record.
export function formBefore(weeks, selected, team) {
  const start = Date.parse(selected.date);
  const history = weeks
    .filter((w) => w.season === selected.season && w.week <= selected.week)
    .flatMap((w) => w.games)
    .filter(
      (g) =>
        g.id !== selected.id &&
        Date.parse(g.date) < start &&
        ['Score', 'Final'].includes(g.status) &&
        Number.isFinite(g.awayScore) &&
        Number.isFinite(g.homeScore) &&
        (g.home === team || g.away === team),
    )
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date))
    .map((g) => ({
      id: g.id,
      week: g.week,
      opponent: g.home === team ? g.away : g.home,
      margin: g.home === team ? g.homeScore - g.awayScore : g.awayScore - g.homeScore,
    }));
  const wins = history.filter((g) => g.margin > 0).length,
    losses = history.filter((g) => g.margin < 0).length;
  const ties = history.length - wins - losses;
  return {
    record: history.length ? [wins, losses, ...(ties ? [ties] : [])].join('–') : '—',
    recent: history.slice(-5),
  };
}
