// League tools stay read-only. Public tables are loaded at runtime. Device
// summaries require a fresh user action and never leave this page.
import { C, text, roundRect } from './panel.js?v=6659857';
import { live, isStale, stamp } from './live.js?v=6659857';
import { scorefeed, todayET } from './scorefeed.js?v=6659857';
import { gameTime } from './slate.js?v=6659857';
import { archive, standings, savedLeague, fantasyWeek, savedPicks } from './clubdata.js?v=6659857';

const historyURL = 'https://mcdermottj639.github.io/League-History/';
const hub = 'https://mcdermottj639.github.io/Sports-Hub/#/';
const ice = '#86d9ff',
  mint = '#69e0bc',
  gold = '#ffca79',
  soft = '#b9c9de';
const tabs = [
  ['fantasy', 'Nectars'],
  ['survivor', 'Family Survivor'],
  ['pickem', 'Pick’em'],
];
const fmt = (n) => (Number.isFinite(n) ? n.toFixed(1) : '—');
const signed = (n) => (n > 0 ? '+' + n.toFixed(1) : fmt(n));
const record = (t) => [t.wins, t.losses, ...(t.ties ? [t.ties] : [])].join('–');
const date = (ms) =>
  new Date(ms).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'America/New_York',
  });
const alias = (t) => ({ LAR: 'LA', WSH: 'WAS', JAC: 'JAX' })[t] || t;
function label(c, s, x, y, size = 35, color = C.ink, align = 'left', max = 1000) {
  text(c, String(s), x, y, { size, color, align, max, weight: 600, display: size >= 46 });
}
function box(c, x, y, w, h, color, r = 14) {
  if (w <= 0 || h <= 0) return;
  roundRect(c, x, y, w, h, Math.min(r, w / 2, h / 2));
  c.fillStyle = color;
  c.fill();
}
async function get(path, parse) {
  const controller = new AbortController(),
    timeout = setTimeout(() => controller.abort(), 12000);
  try {
    const r = await fetch(historyURL + path, {
      credentials: 'omit',
      cache: 'no-store',
      referrerPolicy: 'no-referrer',
      signal: controller.signal,
    });
    if (!r.ok) throw Error('Unavailable');
    return parse(await r.text());
  } finally {
    clearTimeout(timeout);
  }
}
function prior(team, g) {
  const cutoff = Date.parse(g.date),
    season = new Date(cutoff - 60 * 86400000).getUTCFullYear();
  if (!Number.isFinite(cutoff) || live.nfl.state !== 'ok') return [];
  return (live.nfl.data.weeks || [])
    .filter((w) => w.season === season)
    .flatMap((w) => w.games)
    .filter(
      (x) =>
        Date.parse(x.date) < cutoff &&
        !(
          alias(x.home) === alias(g.home) &&
          alias(x.away) === alias(g.away) &&
          todayET(x.date) === todayET(g.date)
        ) &&
        ['Score', 'Final'].includes(x.status) &&
        Number.isFinite(x.homeScore) &&
        Number.isFinite(x.awayScore) &&
        (alias(x.home) === alias(team) || alias(x.away) === alias(team)),
    )
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date))
    .slice(-5)
    .map((x) =>
      alias(x.home) === alias(team)
        ? { opponent: x.away, margin: x.homeScore - x.awayScore }
        : { opponent: x.home, margin: x.awayScore - x.homeScore },
    );
}

export function makeClubhouse({ state, act, selection }) {
  let tab = 'fantasy',
    current = null,
    old = null,
    mode = 'published',
    season = 0,
    page = 0,
    team = null;
  let privateTab = 'score',
    matchup = null,
    weeks = null,
    pickWeek = 0,
    attempted = false;
  const redraw = () => act.redrawZone();
  const change = (fn) => () => {
    fn();
    redraw();
  };
  const go = (title, url) => () => act.openLink(title, url);
  function forget() {
    matchup = null;
    privateTab = 'score';
    weeks = null;
    attempted = false;
    pickWeek = 0;
    if (mode === 'device') mode = 'published';
  }
  function clearPrivate() {
    const displayed = !!(matchup || weeks?.length);
    forget();
    // Scrub visible pixels too, including when restored from the back/forward cache.
    if (displayed) redraw();
  }
  // The host also calls clearPrivate when leaving Sports or ending immersion.
  if (typeof window !== 'undefined') window.addEventListener('pagehide', clearPrivate);
  async function load(kind) {
    const isOld = kind === 'archive';
    if ((isOld ? old : current)?.loading) return;
    const target = { loading: true };
    if (isOld) old = target;
    else current = target;
    try {
      target.data = isOld
        ? await get('history.js', archive)
        : await get('season/current.json', (s) => standings(JSON.parse(s)));
    } catch {
      target.failed = true;
    } finally {
      target.loading = false;
      redraw();
    }
  }
  function refresh() {
    return Promise.all([load('published'), ...(old ? [load('archive')] : [])]);
  }
  function show(next) {
    forget();
    mode = next;
    page = 0;
    season = 0;
    team = null;
    if (next === 'archive' && !old) void load('archive');
  }
  function readDevice(kind) {
    // Never enumerate storage, read session keys, send data or write a copy.
    attempted = true;
    try {
      if (kind === 'match') matchup = savedLeague(JSON.parse(localStorage.getItem('sportshub:league:football')));
      else weeks = savedPicks(JSON.parse(localStorage.getItem('sportshub:pickem')));
    } catch {
      matchup = null;
      privateTab = 'score';
      weeks = null;
    }
    page = 0;
    pickWeek = 0;
  }

  function game(c, p) {
    if (!current) void load('published');
    const button = (id, x, y, w, title, fn, on = false) =>
      p.button(id, x, y, w, 80, title + (id.startsWith('open-') ? ' ↗' : ''), fn, { active: on, size: 33 });
    if (tab !== 'pickem' || !weeks?.length) label(c, 'My leagues', 44, 124, 50);
    label(c, 'Read only', 1056, 130, 32, soft, 'right');
    tabs.forEach(([id, name], i) =>
      button(
        'club-' + id,
        44 + i * 342,
        155,
        328,
        name,
        change(() => {
          show('published');
          tab = id;
        }),
        tab === id,
      ),
    );
    button('open-sports', 44, 916, 496, 'Open Sports Hub', () => act.openApp('sports'));
    button('open-caddie', 560, 916, 496, 'Open Caddie HQ', () => act.openApp('caddie'));

    function pager(rows, n, y) {
      const total = Math.max(1, Math.ceil(rows.length / n));
      page = Math.min(page, total - 1);
      if (page > 0)
        button(
          'club-prev',
          44,
          y,
          230,
          'Previous',
          change(() => page--),
        );
      if (page + 1 < total)
        button(
          'club-next',
          826,
          y,
          230,
          'Next',
          change(() => page++),
        );
      if (total > 1) label(c, page + 1 + ' / ' + total, 550, y + 52, 35, soft, 'center');
      return rows.slice(page * n, page * n + n);
    }
    function metric(x, title, value, color, width = 305) {
      label(c, title, x, 530, 32, soft, 'left', width);
      label(c, value, x, 604, 62, color, 'left', width);
    }
    function consent(kind) {
      const fantasy = kind === 'match';
      label(c, attempted ? 'No usable copy here' : 'Read from this browser?', 550, 424, 47, C.ink, 'center');
      label(
        c,
        fantasy
          ? 'Show saved scores, starter names, stats and team standings.'
          : 'Show my saved Sports Hub picks, lines and key games.',
        550,
        495,
        30,
        soft,
        'center',
      );
      label(c, 'Only on this screen. No upload or changes to Sports Hub.', 550, 550, 33, soft, 'center');
      if (attempted)
        label(c, 'Open Sports Hub on this device to load or save the data.', 550, 615, 32, gold, 'center');
      button(
        'read-' + kind,
        280,
        656,
        540,
        attempted ? 'Read again' : 'Read saved ' + (fantasy ? 'league' : 'picks'),
        change(() => readDevice(kind)),
      );
    }

    if (tab === 'fantasy') {
      [
        ['published', 'Standings'],
        ['archive', 'Past seasons'],
        ['device', 'My league'],
      ].forEach(([id, name], i) =>
        button(
          'club-' + id,
          44 + i * 342,
          257,
          328,
          name,
          change(() => show(id)),
          mode === id,
        ),
      );
      button('open-matchup', 44, 815, 328, 'Matchup', go('Fantasy matchup', hub + 'fantasy/matchup'));
      button('open-season', 386, 815, 328, 'Season', go('Fantasy season', hub + 'fantasy/season'));
      button('open-history', 728, 815, 328, 'League History', go('League History', historyURL));
      if (mode === 'device') {
        if (!matchup) return consent('match');
        const { at, mine, other, own, league } = matchup;
        const when = privateTab === 'table' && league ? league.at : at;
        const stale =
          fantasyWeek(when) !== fantasyWeek(Date.now())
            ? 'Earlier week'
            : Date.now() - when > 86400000
              ? 'Stale'
              : 'Saved';
        const checked = new Date(when).toLocaleString('en-US', {
          month: 'short',
          day: 'numeric',
          hour: 'numeric',
          minute: '2-digit',
          timeZone: 'America/New_York',
        });
        label(
          c,
          stale +
            ' · ' +
            checked +
            ' ET' +
            (privateTab === 'table' && league?.carried ? ' · Carried forward' : ''),
          44,
          393,
          32,
          gold,
        );
        [
          ['score', 'Matchup'],
          ['starts', 'Starters'],
          ['table', 'League table'],
        ].forEach(([id, title], i) =>
          button(
            'saved-' + id,
            44 + i * 342,
            415,
            328,
            title,
            change(() => {
              privateTab = id;
              page = 0;
            }),
            privateTab === id,
          ),
        );
        button(
          'hide-score',
          44,
          716,
          254,
          'Hide',
          change(() => show('published')),
        );
        button(
          'reload-score',
          806,
          716,
          250,
          'Read again',
          change(() => readDevice('match')),
        );
        if (privateTab === 'score') {
          const max = Math.max(1, mine, other);
          [mine, other].forEach((v, i) => {
            const y = 546 + i * 67,
              color = i ? mint : ice;
            label(c, i ? 'Opponent' : 'You', 44, y, 36, color, 'left', 210);
            box(c, 267, y - 23, 535, 18, '#294057');
            if (v > 0) box(c, 267, y - 23, (535 * v) / max, 18, color);
            label(c, String(v), 1056, y, 43, color, 'right', 235);
          });
          label(
            c,
            mine === 0 && other === 0
              ? 'Both scores are zero in this copy. Check kickoff in Sports Hub.'
              : mine === other
                ? 'Tied in this copy'
                : (mine > other ? 'Ahead by ' : 'Behind by ') +
                  Math.abs(mine - other).toFixed(2) +
                  ' in this copy',
            44,
            680,
            35,
            soft,
          );
          return;
        }
        const table = privateTab === 'table';
        const rows = table
          ? league?.rows || []
          : [
              ...own.map((p) => ({ ...p, side: 'You' })),
              ...matchup.opponentStarters.map((p) => ({ ...p, side: 'Opponent' })),
            ];
        if (!rows.length) {
          label(
            c,
            'No saved ' + (table ? 'league table' : 'starters') + ' available.',
            550,
            595,
            41,
            C.ink,
            'center',
          );
          label(c, 'Refresh Sports Hub, then choose Read again.', 550, 654, 32, soft, 'center');
          return;
        }
        const total = Math.ceil(rows.length / 3);
        page = Math.min(page, total - 1);
        if (page)
          button(
            'saved-prev',
            311,
            716,
            172,
            '‹ Prev',
            change(() => page--),
          );
        if (page + 1 < total)
          button(
            'saved-next',
            623,
            716,
            170,
            'Next ›',
            change(() => page++),
          );
        label(c, page + 1 + '/' + total, 553, 766, 29, soft, 'center', 126);
        label(c, table ? 'Sorted by wins, then points' : 'Side   /   Position and starter', 44, 540, 30, soft);
        label(c, table ? 'Record' : 'Points', 795, 540, 30, soft, 'right');
        label(c, table ? 'Points for' : 'Projection', 1056, 540, 30, soft, 'right');
        rows.slice(page * 3, page * 3 + 3).forEach((t, i) => {
          const y = 592 + i * 49;
          label(
            c,
            table
              ? page * 3 + i + 1 + '   ' + (t.mine ? 'You · ' : t.opponent ? 'Opponent · ' : '') + t.name
              : t.side + '   /   ' + t.position + '   ' + t.name,
            44,
            y,
            33,
            table ? (t.mine ? ice : t.opponent ? mint : C.ink) : t.side === 'You' ? ice : mint,
            'left',
            555,
          );
          label(c, table ? record(t) : fmt(t.points), 795, y, 34, C.ink, 'right', 176);
          label(c, fmt(table ? t.pf : t.projection), 1056, y, 34, C.ink, 'right', 222);
        });
        return;
      }
      const past = mode === 'archive',
        src = past ? old : current;
      if (!src || src.loading) {
        label(c, 'Loading league records…', 550, 545, 46, soft, 'center');
        return;
      }
      if (src.failed) {
        label(c, 'Standings unavailable', 550, 498, 47, C.ink, 'center');
        button(
          'club-retry',
          355,
          553,
          390,
          'Try again',
          change(() => load(mode)),
        );
        return;
      }
      const data = past ? src.data[Math.min(season, src.data.length - 1)] : src.data;
      const stale = !past && (Date.now() - Date.parse(data.date) > 8 * 86400000 || data.date > todayET());
      const caption = past
        ? data.year + ' regular season'
        : (stale ? 'Stale · ' : '') +
          date(data.date + 'T12:00:00Z') +
          ' · ' +
          data.played +
          (data.played === 1 ? ' game' : ' games');
      label(c, caption, 44, 389, 34, stale ? gold : ice, 'left', past ? 520 : 1012);
      if (past) {
        if (season + 1 < src.data.length)
          button(
            'club-older',
            570,
            351,
            227,
            '‹ Earlier',
            change(() => {
              season++;
              team = null;
              page = 0;
            }),
          );
        if (season > 0)
          button(
            'club-newer',
            826,
            351,
            230,
            'Later ›',
            change(() => {
              season--;
              team = null;
              page = 0;
            }),
          );
      }
      if (!data.played) {
        label(c, 'No regular-season results yet', 550, 545, 44, soft, 'center');
        return;
      }
      const chosen = data.teams.find((t) => t.name === team);
      if (chosen) {
        label(c, chosen.name, 44, 472, 42, C.ink, 'left', 1012);
        metric(44, 'Record', record(chosen), ice);
        metric(386, 'Points for', fmt(chosen.pf), mint);
        metric(728, 'Points against', fmt(chosen.pa), C.ink);
        label(c, 'Per game   ' + fmt(chosen.played ? chosen.pf / chosen.played : null), 44, 674, 37, soft);
        const last = chosen.scores.slice(-4);
        if (last.some(Number.isFinite)) {
          label(c, 'Latest scores · oldest first', 1056, 674, 32, soft, 'right');
          last.forEach((n, i) =>
            label(c, fmt(n), 1056 - (last.length - 1 - i) * 134, 754, 35, mint, 'right', 128),
          );
        } else if (chosen.pa !== null) {
          label(c, 'Point difference   ' + signed(chosen.pf - chosen.pa), 1056, 674, 37, soft, 'right');
        }
        button(
          'club-back',
          44,
          713,
          420,
          '‹ Standings',
          change(() => {
            team = null;
          }),
        );
        return;
      }
      label(c, 'Team   /   Wins, then points', 44, 462, 31, soft);
      label(c, 'Record', 815, 462, 31, soft, 'right');
      label(c, 'Points', 1024, 462, 31, soft, 'right');
      pager(data.teams, 3, 713).forEach((t, i) => {
        const y = 478 + i * 75,
          id = 'club-team-' + i;
        box(c, 44, y, 1012, 68, p.isHovered(id) ? '#25425b' : '#112439');
        const maxPoints = Math.max(1, ...data.teams.map((row) => row.pf));
        box(c, 883, y + 57, 141, 5, '#31495e');
        box(c, 883, y + 57, (141 * t.pf) / maxPoints, 5, mint);
        label(c, page * 3 + i + 1, 76, y + 47, 34, ice);
        label(c, '›', 646, y + 47, 36, ice);
        label(c, t.name, 138, y + 47, 36, C.ink, 'left', 495);
        label(c, record(t), 815, y + 47, 36, C.ink, 'right', 158);
        label(c, fmt(t.pf), 1024, y + 47, 36, mint, 'right', 183);
        p.region(
          id,
          44,
          y,
          1012,
          68,
          change(() => {
            team = t.name;
          }),
        );
      });
      return;
    }

    if (tab === 'survivor') {
      button('open-survivor', 44, 815, 1012, 'Open Family Survivor', () => act.openApp('survivor'));
      const sel = state.sportsToday ? null : selection?.(),
        feed = scorefeed.today?.nfl;
      const today = feed?.date === todayET() && feed.state === 'ok' ? feed : null;
      const picked = sel?.key === 'nfl' && sel.game,
        entry = picked ? sel.entry : today;
      const g = picked || today?.data?.games?.[0];
      label(c, 'NFL form before kickoff', 44, 310, 43);
      label(c, 'Check eligibility and pool standings in Family Survivor.', 44, 775, 31, soft);
      if (!g) {
        label(c, 'Select an NFL matchup on the game board.', 550, 520, 40, soft, 'center');
        return;
      }
      const time = Number.isFinite(Date.parse(g.date)) ? date(g.date) : 'Date unavailable';
      label(
        c,
        (entry?.stale || entry?.error ? 'Stale · ' : '') +
          time +
          ' · ' +
          gameTime(g) +
          (g.status === 'Scheduled' ? ' ET' : '') +
          ' · ' +
          g.away +
          ' at ' +
          g.home,
        44,
        365,
        33,
        entry?.stale || entry?.error ? gold : soft,
      );
      [g.away, g.home].forEach((name, i) => {
        const x = 44 + 518 * i,
          recent = prior(name, g);
        box(c, x, 403, 494, 243, '#13263a');
        label(c, g[i ? 'homeName' : 'awayName'] || name, x + 22, 466, 42, ice, 'left', 450);
        label(c, recent.length ? 'Last ' + recent.length + ' margins' : 'No prior scores', x + 22, 520, 33, soft);
        recent.forEach(({ margin: m, opponent }, j) => {
          const color = m > 0 ? mint : m < 0 ? C.blocked : soft;
          label(c, opponent, x + 63 + j * 90, 568, 30, soft, 'center', 85);
          label(c, m > 0 ? '+' + m : m, x + 63 + j * 90, 616, 37, color, 'center', 85);
        });
      });
      label(
        c,
        live.nfl.state === 'ok'
          ? 'Sports Hub · ' +
              (isStale('nfl') ? 'Stale · ' : '') +
              stamp(live.nfl.data.asOf) +
              ' · Oldest to newest'
          : 'Sports Hub history unavailable',
        44,
        712,
        33,
        soft,
      );
      return;
    }

    button('open-pickem', 44, 815, 1012, 'Open Pick’em in Sports Hub', go('Pick’em', hub + 'pickem'));
    if (!weeks?.length) return consent('picks');
    const week = weeks[pickWeek];
    if (pickWeek + 1 < weeks.length)
      button(
        'pick-older',
        44,
        262,
        225,
        '‹ Earlier',
        change(() => {
          pickWeek++;
          page = 0;
        }),
      );
    if (pickWeek > 0)
      button(
        'pick-newer',
        831,
        262,
        225,
        'Later ›',
        change(() => {
          pickWeek--;
          page = 0;
        }),
      );
    label(c, week.season + ' · Week ' + week.week, 550, 317, 40, ice, 'center');
    const last = Math.max(0, ...week.matchups.map((m) => m.at || 0));
    label(c, 'Saved picks · ' + (last ? date(last) : 'Undated'), 44, 391, 33, gold);
    label(c, 'Your pick', 419, 391, 31, soft);
    label(c, 'Line', 838, 391, 31, soft, 'right');
    const keyCount = week.matchups.filter((m) => m.key).length;
    label(c, keyCount + ' key', 1056, 391, 33, soft, 'right');
    pager(week.matchups, 4, 714).forEach((m, i) => {
      const y = 417 + i * 70;
      box(c, 44, y, 1012, 62, '#13263a');
      label(c, m.matchup, 62, y + 43, 34, soft, 'left', 335);
      label(c, m.side, 419, y + 43, 35, C.ink, 'left', 273);
      label(c, m.spread === null ? 'No line' : signed(m.spread), 838, y + 43, 35, ice, 'right', 138);
      if (m.key) label(c, 'KEY', 1020, y + 43, 31, gold, 'right');
    });
    p.button(
      'hide-picks',
      44,
      75,
      248,
      66,
      'Hide picks',
      change(() => show('published')),
      { size: 33 },
    );
  }
  return { game, refresh, clearPrivate };
}
