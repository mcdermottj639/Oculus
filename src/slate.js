// Only the current Eastern calendar day belongs on the cross-league wall.
// Previous days remain accessible through each league's date controls.
import { includeGame } from './scorefeed.js';
import { LIVE, say } from './samplemode.js';
export const sports = { nfl: 'NFL', nba: 'NBA', mlb: 'MLB', cfb: 'CFB Top 25', cbb: 'CBB Top 25' };
const clock = new Intl.DateTimeFormat('en-US', {
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  timeZone: 'America/New_York',
});
export const timeET = (iso) => (Number.isFinite(Date.parse(iso)) ? clock.format(new Date(iso)) : '');
export function gameTime(g) {
  if (g.status === 'Scheduled') return (g.timeValid !== false && timeET(g.date)) || g.detail || 'Time pending';
  if (g.status === 'Live') return LIVE + ' · ' + (g.detail || 'In progress');
  return g.status || 'Status unavailable';
}
export function trackedTeam(key, g) {
  const id = key === 'nfl' ? 'PHI' : key === 'mlb' ? 'BOS' : null;
  return !!id && (g.away === id || g.home === id);
}
function rank({ key, g }) {
  return (
    (g.status === 'Live' ? 0 : g.status === 'Scheduled' ? 2 : g.status === 'Final' ? 4 : 6) +
    (trackedTeam(key, g) ? 0 : 1)
  );
}
export function todaysGames(entries, day) {
  const groups = Object.entries(sports).map(([key, name]) => {
    const e = entries?.[key];
    const usable = e?.date === day && e.state === 'ok' && Array.isArray(e.data?.games);
    const stale = !!(usable && (e.stale || e.error));
    const games = usable ? e.data.games.filter((g) => includeGame(key, g)) : [];
    const unverified = usable ? e.data.unverified || 0 : 0;
    const status = usable
      ? (stale ? 'Stale · ' : '') + games.length + (games.length === 1 ? ' game' : ' games')
      : e?.state === 'error'
        ? 'Unavailable'
        : 'Checking…';
    return { key, name, usable, stale, games, unverified, status, checked: usable ? e.refreshedAt : null };
  });
  const rows = groups.flatMap(({ key, name, games, stale }) => games.map((g) => ({ key, name, g, stale })));
  rows.sort(
    (a, b) =>
      rank(a) - rank(b) ||
      (a.g.status === 'Final' ? -1 : 1) * (Date.parse(a.g.date) - Date.parse(b.g.date)) ||
      String(a.g.id).localeCompare(String(b.g.id)),
  );
  // Within each priority, put one game per league first. Keep the rest in time order.
  const seen = new Set(),
    lead = new Set();
  for (const row of rows) {
    const group = rank(row) + '/' + row.key;
    if (!seen.has(group)) lead.add(row);
    seen.add(group);
  }
  rows.sort((a, b) => rank(a) - rank(b) || Number(lead.has(b)) - Number(lead.has(a)));
  const dated = groups
    .map((x) => x.checked)
    .filter((x) => Number.isFinite(Date.parse(x)))
    .sort();
  return { groups, rows, checked: timeET(dated[0]), available: groups.filter((x) => x.usable).length };
}
export function shortDate(day) {
  return new Date(day + 'T12:00:00Z').toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}
export function teamCode(g, side) {
  const n = g[side + 'Rank'];
  return (Number.isInteger(n) && n >= 1 && n <= 25 ? '#' + n + ' ' : '') + (g[side] || 'TBD');
}
export function sportsTicker(entries, day) {
  const { rows, groups, available, checked } = todaysGames(entries, day);
  const scores = rows.map(({ name, g, stale }) => {
    const scored = Number.isFinite(g.awayScore) && Number.isFinite(g.homeScore);
    const away = teamCode(g, 'away'),
      home = teamCode(g, 'home');
    const match = scored
      ? away + ' ' + g.awayScore + '   ' + home + ' ' + g.homeScore
      : away + (g.neutral ? ' vs ' : ' at ') + home;
    return name + '   ' + match + '   ' + (stale ? 'Stale · ' : '') + gameTime(g);
  });
  if (available < groups.length) scores.push(available + ' of 5 feeds available');
  return {
    label: say('ESPN', 'SAMPLE') + '  ·  ' + shortDate(day) + (checked ? ' · ' + checked + ' ET' : ' · Eastern'),
    text: scores.join('     •     ') || 'No matching games listed today',
  };
}
