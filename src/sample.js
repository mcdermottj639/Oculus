// Made-up data for sample mode (see samplemode.js). It loads only when sample mode is on.
// Every file here has the shape of the real one and goes through the app's own readers, so
// a sample screen tests the real code. No price, holding, score, record or pick is real.
// Dates follow the clock, and the numbers stay the same all day.
import { todayET, shiftDate } from './scorefeed.js';
import { modelFor, college, markets } from './modeldata.js';

const now = Date.now(),
  today = todayET(now);
const ago = (minutes) => new Date(now - minutes * 60000).toISOString();
const round = (n, digits = 2) => +n.toFixed(digits);
const weekday = (day) => new Date(day + 'T12:00:00Z').getUTCDay();

// A repeatable random stream for each name.
function dice(seed) {
  let a = 2166136261;
  for (const ch of String(seed)) a = Math.imul(a ^ ch.charCodeAt(0), 16777619);
  return (lo = 0, hi = 1) => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return lo + (((t ^ (t >>> 14)) >>> 0) / 4294967296) * (hi - lo);
  };
}
// An Eastern wall-clock time on a given day, as an exact instant.
function eastern(day, hour, minute = 0) {
  const pad = (n) => String(n).padStart(2, '0');
  const guess = Date.parse(`${day}T${pad(hour)}:${pad(minute)}:00Z`);
  const shown = new Date(guess).toLocaleString('sv-SE', { timeZone: 'America/New_York' });
  return new Date(2 * guess - Date.parse(shown.replace(' ', 'T') + 'Z')).toISOString();
}

// ---------- Investments ----------
const sessions = [];
for (let day = shiftDate(today, -1); sessions.length < 23; day = shiftDate(day, -1))
  if (weekday(day) % 6) sessions.unshift(day);
// ticker, name, sector, price, drift a day, setup
const stocks = [
  ['ALFA', 'Alfa Sample Tech', 'Technology', 84, 0.005, 'A'],
  ['BRVO', 'Bravo Sample Rail', 'Industrials', 142, 0.001, 'B'],
  ['CHRL', 'Charlie Sample Foods', 'Consumer Defensive', 61, -0.007, 'B'],
  ['DLTA', 'Delta Sample Energy', 'Energy', 97, 0.003, 'C'],
  ['EKKO', 'Echo Sample Health', 'Healthcare', 218, 0.006, 'A'],
  ['FXTR', 'Foxtrot Sample Bank', 'Financial Services', 48, -0.002, 'B'],
  ['GLFX', 'Golf Sample Retail', 'Consumer Cyclical', 33, 0.002, 'A'],
  ['HTEL', 'Hotel Sample Trust', 'Real Estate', 76, -0.001, 'C'],
  ['IDIA', 'India Sample Media', 'Communication Services', 119, 0.004, 'A'],
  ['JLTT', 'Juliett Sample Power', 'Utilities', 55, 0.001, 'B'],
].map(([sym, name, sector, start, drift, setup]) => {
  const roll = dice(sym);
  let price = start;
  const bars = sessions.map((day) => {
    const open = price * (1 + roll(-0.006, 0.006));
    price *= 1 + drift + roll(-0.015, 0.015);
    return [day, round(open), round(Math.min(open, price) * (1 - roll(0.001, 0.01))), round(price)];
  });
  return { sym, name, sector, setup, bars, last: round(price * (1 + roll(-0.004, 0.004))), roll };
});
const spyRoll = dice('SPY');
let spyPrice = 652;
const spy = sessions.map((day) => {
  const open = spyPrice;
  spyPrice *= 1 + spyRoll(-0.006, 0.008);
  return [day, round(open), round(Math.min(open, spyPrice) * 0.997), round(spyPrice)];
});
const setups = { A: 'breakout', B: 'pullback', C: 'reversal' };

function paper() {
  const qualified = stocks.map((s) => {
    const momentum = round(s.roll(5.5, 9.6), 1),
      fundamental = round(s.roll(5, 9.5), 1),
      entry = round(s.last * 1.003);
    return {
      sym: s.sym,
      name: s.name,
      sector: s.sector,
      setup: s.setup,
      setupLabel: setups[s.setup],
      theme: s.sector,
      composite: round(0.5 * momentum + 0.5 * fundamental),
      momentum,
      fundamental,
      rr: round(s.roll(1.9, 3.6)),
      last: s.last,
      entry,
      entryType: 'limit',
      stop: round(entry * 0.93),
      tp1: round(entry * s.roll(1.14, 1.24)),
      why: 'Sample note. The real scan explains here why a name made the list.',
      stopBasis: 'Sample level, 7% under the entry',
      tp1Basis: 'Sample level, at the last high',
    };
  });
  qualified.sort((a, b) => b.composite - a.composite);
  // Four weekly batches of four. The newest is too young to grade.
  const cohorts = [2, 7, 12, 19].map((at, week) => ({
    asOf: sessions[at],
    at,
    picks: [0, 3, 5, 8].map((step) => {
      const s = stocks[(week * 3 + step) % stocks.length],
        fill = s.bars[at][3];
      return {
        sym: s.sym,
        status: 'entered',
        w: [18, 16, 14, 12][(step + week) % 4],
        setup: s.setup,
        theme: s.sector,
        entryPx: fill,
        entryDate: sessions[at],
        stop: round(fill * 0.94),
        tp1: round(fill * 1.18),
      };
    }),
  }));
  const paths = {},
    marks = [];
  const move = (bars, at) => round((bars[at + 5][3] / bars[at][3] - 1) * 100);
  for (const { asOf, at, picks } of cohorts) {
    paths[asOf] = { SPY: spy.slice(at) };
    for (const p of picks) {
      const { bars } = stocks.find((s) => s.sym === p.sym);
      paths[asOf][p.sym] = bars.slice(at);
      if (!bars[at + 5]) continue;
      const ret = move(bars, at),
        spyRet = move(spy, at);
      marks.push({ asOf, sym: p.sym, horizon: 5, ret, spyRet, alpha: round(ret - spyRet) });
    }
  }
  return {
    schema: 1,
    paper: true,
    rulesVersion: 'sample',
    asOf: ago(95),
    status: 'ok',
    universe: { scanned: 1540 },
    funnel: { setupMatches: { A: 4, B: 4, C: 2 }, qualified: qualified.length, near: 0 },
    ranked: { qualified, near: [], emerging: [] },
    cohorts: cohorts.map(({ asOf, picks }) => ({ asOf, picks })),
    marks,
    paths,
    batch: {
      picks: qualified.slice(0, 4).map((q, i) => ({ sym: q.sym, weightPct: [18, 16, 14, 12][i] })),
      cashPct: 40,
      techBatchPct: 18,
    },
  };
}

function agentic() {
  const weights = [14.5, 12.8, 11.6, 10.4, 9.7, 9.1, 8.6, 8.2, 7.9, 7.2];
  const order = [4, 0, 8, 3, 1, 6, 9, 5, 7, 2];
  const evidence = {};
  const names = order.map((at, i) => {
    const s = stocks[at],
      out = i === order.length - 1;
    const score = () => round(s.roll(4.2, 9.6), 1);
    const m3 = round(s.roll(-9, 24), 1),
      m6 = round(m3 + s.roll(-6, 18), 1);
    evidence[s.sym] = Object.fromEntries(
      ['quality', 'growth', 'momentum'].map((key) => [
        key,
        {
          ticker: s.sym,
          status: 'observed',
          score: score(),
          note: 'Sample note on ' + key + '.',
          evidence: [
            {
              source: 'sample',
              asOf: sessions.at(-2),
              claim: key === 'momentum' ? `3m ${m3}%, 6m ${m6}% vs SPY 4.6% / 8.9%` : 'Sample ' + key + ' record',
            },
          ],
        },
      ]),
    );
    return {
      ticker: s.sym,
      sector: s.sector,
      weightPct: weights[i],
      entryLo: round(s.last * 0.96),
      entryHi: round(s.last * 1.01),
      spot: s.last,
      stop: round(s.last * 0.88),
      target: round(s.last * s.roll(1.12, 1.31)),
      entry: 'Sample entry zone.',
      thesis: 'Sample thesis for ' + s.name + '. The real plan explains here why the name is held.',
      singleNameCapPct: 25,
      phaseOut: out,
    };
  });
  return { asOf: ago(300), names, construction: { active: 9, phaseOut: 1 }, research: { evidence } };
}

// ---------- Operations ----------
const task = (n, c, daysAgo, s, v = 'no') => ({
  n,
  c,
  l:
    daysAgo === null
      ? ''
      : new Date(shiftDate(today, -daysAgo) + 'T12:00:00Z').toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          timeZone: 'UTC',
        }) + ' 7:10 AM',
  s,
  v,
});
const area = (name, ...tasks) => ({ id: name.toLowerCase().replace(/\W+/g, '-'), name, tasks });
const operations = {
  'data.js': [
    'HQ_DATA',
    () => ({
      projectsAsOf: 'Sample',
      needs: [
        {
          key: 'sample-look',
          who: 'jack',
          title: 'Sample: check the folded layout',
          chip: 'Device check',
          desc: 'A made-up action, to show what a waiting item looks like.',
          steps: ['Open this page on the folded phone.', 'Unfold it and look again.'],
        },
        {
          key: 'sample-pick',
          who: 'jack',
          title: 'Sample: choose a chart color',
          chip: 'Decision',
          desc: 'A made-up choice between two looks.',
          steps: ['Compare the two pictures.', 'Tap the one to keep.'],
        },
      ],
      resolvedBlockers: [],
      howto: [],
      projects: [
        ['portfolio', 'Portfolio', 'Sample status', 'A made-up project note.', 'Look at the sample chart.'],
        ['sports', 'Sports Hub', 'Sample status', 'A made-up project note.', 'Look at a sample game.'],
        ['golf', 'Caddie HQ', 'Sample status', 'A made-up project note.', 'Open a sample round.'],
        ['cfp', 'CFP Study Lab', 'Sample status', 'A made-up project note.', 'Try a sample card.'],
        ['league', 'League History', 'Sample status', 'A made-up project note.', 'Read a sample season.'],
      ].map(([id, name, status, summary, next]) => ({ id, name, status, summary, next, verified: 'Sample only' })),
    }),
  ],
  'ledger.js': [
    'HQ_LEDGER',
    () => ({
      asOfISO: ago(140),
      partial: false,
      areas: [
        area(
          'Investing',
          task('Sample morning scan', 'Mon-Fri 7:52 AM', 0, 'ok', 'yes'),
          task('Sample price refresh', 'Hourly', 0, 'ok'),
          task('Sample weekly report', 'Fri 5:00 PM', 5, 'ok', 'yes'),
          task('Sample stop check', 'Daily 9:40 AM', 1, 'fail'),
        ),
        area(
          'Sports Hub',
          task('Sample score check', 'Daily 6:20 AM', 0, 'ok', 'yes'),
          task('Sample model run', 'Daily 10:50 PM', 1, 'ok'),
          task('Sample grade pass', 'Daily 2:15 AM', 0, 'norec'),
        ),
        area(
          'Caddie HQ',
          task('Sample course check', 'Daily 4:45 AM', 0, 'ok', 'yes'),
          task('Sample round import', 'Sun 8:00 PM', 3, 'ok'),
        ),
        area(
          'Card Vault',
          task('Sample price watch', 'Tue 8:00 PM', 1, 'ok', 'yes'),
          task('Sample listing check', 'Daily 8:15 PM', 1, 'fail'),
        ),
        area(
          'App health',
          task('Sample link check', 'Daily 7:35 AM', 0, 'ok', 'yes'),
          task('Sample backup', 'Daily 1:10 AM', 0, 'ok', 'yes'),
          task('Sample layout check', 'Sat 9:00 AM', null, 'new'),
        ),
        area('Study', task('Sample card update', 'Sun 6:00 PM', 3, 'ok', 'yes')),
      ],
      paused: ['Sample brainstorm', 'Sample digest'],
      blockers: [
        { who: 'claude', text: 'Sample: waiting on a made-up review', hint: 'next pass' },
        { who: 'chatgpt', text: 'Sample: a made-up picture is still being drawn', hint: '' },
      ],
    }),
  ],
  'checks.js': ['HQ_CHECKS', () => ({ verifiedAtISO: ago(140), items: {} })],
};

// ---------- Sports ----------
// code, place, nickname, color, rank (college only; 99 means unranked)
const clubs = {
  nfl: [
    ['PHI', 'Philadelphia', 'Eagles', '004c54'],
    ['DAL', 'Dallas', 'Cowboys', '002a5c'],
    ['BUF', 'Buffalo', 'Bills', '00338d'],
    ['KC', 'Kansas City', 'Chiefs', 'e31837'],
    ['SF', 'San Francisco', '49ers', 'aa0000'],
    ['DET', 'Detroit', 'Lions', '0076b6'],
    ['BAL', 'Baltimore', 'Ravens', '29126f'],
    ['GB', 'Green Bay', 'Packers', '204e32'],
  ],
  nba: [
    ['BOS', 'Boston', 'Celtics', '008348'],
    ['NY', 'New York', 'Knicks', '1d428a'],
    ['LAL', 'Los Angeles', 'Lakers', '552583'],
    ['DEN', 'Denver', 'Nuggets', '0e2240'],
    ['MIA', 'Miami', 'Heat', '98002e'],
    ['OKC', 'Oklahoma City', 'Thunder', '007ac1'],
    ['MIL', 'Milwaukee', 'Bucks', '00471b'],
    ['PHX', 'Phoenix', 'Suns', '29127a'],
  ],
  mlb: [
    ['BOS', 'Boston', 'Red Sox', 'bd3039'],
    ['NYY', 'New York', 'Yankees', '132448'],
    ['LAD', 'Los Angeles', 'Dodgers', '005a9c'],
    ['ATL', 'Atlanta', 'Braves', 'ce1141'],
    ['HOU', 'Houston', 'Astros', '002d62'],
    ['CHC', 'Chicago', 'Cubs', '0e3386'],
    ['SEA', 'Seattle', 'Mariners', '005c5c'],
    ['SD', 'San Diego', 'Padres', '2f241d'],
  ],
  cfb: [
    ['OSU', 'Ohio State', 'Buckeyes', 'ba0c2f', 1],
    ['UGA', 'Georgia', 'Bulldogs', 'ba0c2f', 3],
    ['TEX', 'Texas', 'Longhorns', 'af5c37', 6],
    ['ORE', 'Oregon', 'Ducks', '007030', 8],
    ['ND', 'Notre Dame', 'Irish', '0c2340', 14],
    ['BC', 'Boston College', 'Eagles', '8c2232', 99],
    ['SYR', 'Syracuse', 'Orange', 'd74100', 99],
    ['RUTG', 'Rutgers', 'Knights', 'd21034', 99],
  ],
  cbb: [
    ['DUKE', 'Duke', 'Blue Devils', '00539b', 2],
    ['UCONN', 'UConn', 'Huskies', '0c2340', 5],
    ['KU', 'Kansas', 'Jayhawks', '0051ba', 9],
    ['HOU', 'Houston', 'Cougars', 'c92a39', 11],
    ['UNC', 'North Carolina', 'Tar Heels', '7bafd4', 19],
    ['PROV', 'Providence', 'Friars', '1f2937', 99],
    ['VILL', 'Villanova', 'Wildcats', '00205b', 99],
    ['BC', 'Boston College', 'Eagles', '8c2232', 99],
  ],
};
const leagues = Object.keys(clubs);
const espnNames = {
  nfl: 'nfl',
  nba: 'nba',
  mlb: 'mlb',
  'college-football': 'cfb',
  'mens-college-basketball': 'cbb',
};
// Away and home scores: finished games, then games still being played.
const finals = {
  nfl: ['27-20', '16-19', '31-28', '9-24', '23-13', '38-17', '20-26', '14-10'],
  nba: ['118-109', '97-104', '126-131', '101-88', '112-115', '93-121', '107-99', '120-114'],
  mlb: ['5-3', '2-6', '1-0', '7-9', '3-8', '6-4', '10-2', '4-5'],
  cfb: ['34-31', '13-41', '45-17', '20-23', '28-7', '24-38', '17-14', '42-35'],
  cbb: ['78-72', '61-83', '90-87', '66-58', '74-79', '81-63', '69-70', '55-76'],
};
const partials = {
  nfl: ['17-13', '6-21'],
  nba: ['64-71', '88-82'],
  mlb: ['4-1', '0-3'],
  cfb: ['24-10', '7-16'],
  cbb: ['41-38', '29-45'],
};
const clocks = {
  nfl: '8:24 - 3rd',
  nba: '4:12 - 3rd',
  mlb: 'Top 7th',
  cfb: '2:51 - 2nd',
  cbb: '11:30 - 2nd',
};
// Today always has games in every league. Other days keep a believable rhythm.
const playsOn = (league, day) =>
  day === today ||
  { nfl: weekday(day) === 0, cfb: weekday(day) === 6, mlb: true }[league] ||
  (['nba', 'cbb'].includes(league) && Math.round(Date.parse(day) / 864e5) % (league === 'nba' ? 2 : 3) === 0);
const seasonOf = (league) => {
  const [year, month] = today.split('-').map(Number);
  if (league === 'mlb') return year;
  if (['nba', 'cbb'].includes(league)) return month > 6 ? year + 1 : year;
  return month > 6 ? year : year - 1;
};
const teamOf = (league, at) => {
  const [code, place, nick, color, rank] = clubs[league][at];
  return { at, code, name: place + ' ' + nick, short: league === 'cfb' || league === 'cbb' ? place : nick, color, rank };
};
const recordOf = (league, at) => {
  const roll = dice(league + clubs[league][at][0]),
    played = { nfl: 15, nba: 28, mlb: 70, cfb: 12, cbb: 13 }[league];
  const wins = Math.round(played * roll(0.28, 0.82));
  return [wins, played - wins];
};
function slate(league, day) {
  if (!playsOn(league, day)) return [];
  const roll = dice(league + day),
    order = clubs[league].map((_, i) => i).sort((a, b) => dice(day + league + a)() - dice(day + league + b)());
  const start = Math.floor(roll(0, 8));
  return [0, 1, 2, 3].map((i) => {
    const state = day < today ? 'post' : day > today ? 'pre' : ['in', 'post', 'pre', league === 'mlb' ? 'off' : 'pre'][i];
    const score =
      state === 'post'
        ? finals[league][(start + i * 3) % 8]
        : state === 'in'
          ? partials[league][start % 2]
          : null;
    const [awayScore, homeScore] = score ? score.split('-').map(Number) : [null, null];
    return {
      league,
      day,
      i,
      id: '9' + leagues.indexOf(league) + day.replaceAll('-', '') + i,
      start: eastern(day, [13, 12, 19, 20][i], [0, 30, 30, 15][i]),
      state,
      away: teamOf(league, order[i * 2]),
      home: teamOf(league, order[i * 2 + 1]),
      awayScore,
      homeScore,
    };
  });
}
const status = {
  pre: { name: 'STATUS_SCHEDULED', state: 'pre', completed: false },
  in: { name: 'STATUS_IN_PROGRESS', state: 'in', completed: false },
  post: { name: 'STATUS_FINAL', state: 'post', completed: true, shortDetail: 'Final' },
  off: { name: 'STATUS_POSTPONED', state: 'post', completed: false, shortDetail: 'Postponed' },
};
function event(g) {
  const side = (homeAway) => {
    const t = g[homeAway];
    return {
      homeAway,
      score: String(g[homeAway + 'Score'] ?? 0),
      ...(t.rank ? { curatedRank: { current: t.rank } } : {}),
      records: [{ type: 'total', summary: recordOf(g.league, t.at).join('-') }],
      team: {
        id: String(t.at + 1),
        abbreviation: t.code,
        displayName: t.name,
        shortDisplayName: t.short,
        color: t.color,
      },
    };
  };
  const type = { shortDetail: g.state === 'in' ? clocks[g.league] : '', ...status[g.state] };
  return {
    id: g.id,
    date: g.start,
    season: { year: seasonOf(g.league) },
    week: { number: Math.min(18, Math.max(1, Math.ceil((Date.parse(g.day) - Date.parse(g.day.slice(0, 4) + '-09-03')) / 6048e5))) },
    competitions: [
      {
        date: g.start,
        venue: { fullName: 'Sample Field' },
        broadcasts: [{ names: ['Sample TV'] }],
        status: { type },
        competitors: [side('home'), side('away')],
      },
    ],
  };
}
function espn(url) {
  const [, name, page, team] =
    /\/([a-z-]+)\/(scoreboard|standings|teams\/([a-z0-9]+)\/schedule)$/i.exec(url.pathname) || [];
  const league = espnNames[name],
    season = seasonOf(league);
  if (!league) return null;
  if (page === 'scoreboard') {
    const day = (url.searchParams.get('dates') || '').replace(/^(\d{4})(\d\d)(\d\d)$/, '$1-$2-$3') || today;
    return { leagues: [{ season: { year: season } }], events: slate(league, day).map(event) };
  }
  if (page === 'standings') {
    const rows = clubs[league].map((_, at) => {
      const t = teamOf(league, at),
        [wins, losses] = recordOf(league, at);
      return {
        wins,
        team: { id: String(at + 1), abbreviation: t.code, displayName: t.name },
        stats: [
          { name: 'overall', displayValue: wins + '-' + losses },
          { name: 'winPercent', value: wins / (wins + losses) },
        ],
      };
    });
    return {
      children: ['East', 'West'].map((group, half) => ({
        name: 'Sample ' + group,
        standings: { season, seasonDisplayName: String(season), entries: rows.filter((_, i) => i % 2 === half) },
      })),
    };
  }
  const at = clubs[league].findIndex(([code], i) => code.toLowerCase() === team.toLowerCase() || String(i + 1) === team);
  if (at < 0) return null;
  const t = teamOf(league, at),
    reach = { nfl: 77, cfb: 77, mlb: 9 }[league] || 24,
    games = [];
  for (let n = -reach; n <= reach / 3; n++)
    games.push(...slate(league, shiftDate(today, n)).filter((g) => g.away.at === at || g.home.at === at));
  return {
    team: {
      abbreviation: t.code,
      displayName: t.name,
      color: t.color,
      recordSummary: recordOf(league, at).join('-'),
      seasonSummary: String(season),
    },
    season: { year: season },
    events: games.map(event),
  };
}

// Saved forecasts, graded against the same sample scores that the boards show.
function forecasts(g) {
  const roll = dice('forecast' + g.id),
    points = { nfl: 44, nba: 224, mlb: 8, cfb: 51, cbb: 144 }[g.league];
  const margin = round(roll(-1, 1) * { nfl: 9, nba: 11, mlb: 2.4, cfb: 16, cbb: 12 }[g.league], 1) || 0.5,
    total = round(points * roll(0.93, 1.07), 1),
    line = Math.round(margin * 0.6) - 0.5 || 0.5,
    mark = Math.round(points) + 0.5;
  const home = margin > 0,
    over = total > mark,
    cover = margin + -line > 0;
  const done = g.state === 'post',
    edge = g.homeScore - g.awayScore,
    grade = (good) => (done ? (good ? 'win' : 'loss') : 'pending');
  const side = (isHome) => (isHome ? g.home.code : g.away.code),
    signed = (n) => (n > 0 ? '+' : '') + n;
  const prob = round(0.5 + Math.min(0.32, Math.abs(margin) / { nfl: 28, nba: 34, mlb: 9, cfb: 50, cbb: 38 }[g.league]), 3);
  const base = {
    sport: g.league,
    event_id: g.id,
    model_version: modelFor(g.league),
    starts_at: g.start,
    captured_at: new Date(Date.parse(g.start) - 5 * 36e5).toISOString(),
    provider: 'Sample odds',
    quality: [],
    research: null,
    margin,
    total,
    matchup: g.away.code + ' at ' + g.home.code,
    final_home_score: done ? g.homeScore : null,
    final_away_score: done ? g.awayScore : null,
  };
  return {
    moneyline: {
      ...base,
      market: 'moneyline',
      selection: home ? g.home.name : g.away.name,
      selection_home: home,
      model_probability: prob,
      market_probability: round(prob - roll(0.01, 0.06), 3),
      projection: margin,
      result: grade(edge > 0 === home),
    },
    spread: {
      ...base,
      market: 'spread',
      selection: side(cover) + ' ' + signed(cover ? -line : line),
      selection_home: cover,
      model_probability: round(roll(0.51, 0.6), 3),
      market_probability: 0.5,
      projection: margin,
      result: grade(edge > line === cover),
    },
    total: {
      ...base,
      market: 'total',
      selection: (over ? 'Over ' : 'Under ') + mark,
      selection_home: null,
      model_probability: round(roll(0.51, 0.59), 3),
      market_probability: 0.5,
      projection: total,
      result: grade(g.homeScore + g.awayScore > mark === over),
    },
  };
}
function predictions({ searchParams: q }) {
  const get = (key) => (q.get(key) || '').replace(/^eq\./, ''),
    league = get('sport');
  if (!clubs[league]) return null;
  if (q.has('event_id')) {
    const [, digits, i] = /^\d\d(\d{8})(\d)$/.exec(get('event_id')) || [];
    const g = digits && slate(league, digits.replace(/^(\d{4})(\d\d)/, '$1-$2-'))[i];
    return g && g.state !== 'off' ? markets.map((m) => forecasts(g)[m]) : [];
  }
  const market = get('market'),
    rows = [];
  for (let n = 1; rows.length < 16 && n < 90; n++)
    for (const g of slate(league, shiftDate(today, -n))) if (rows.length < 16) rows.push(forecasts(g)[market]);
  if (!college(league)) return rows;
  return rows.map(({ sport, model_version, market, starts_at, captured_at, model_probability, result }) => ({
    sport,
    model_version,
    market,
    starts_at,
    captured_at,
    model_probability,
    result,
  }));
}
const history = { nfl: [271, 0.638, 0.612, 9.8, 10.4], nba: [1230, 0.664, 0.571, 11.2, 14.6], cbb: [812, 0.701, 0.633, 9.4, 13.1] };
function pastTest(league) {
  const [games, accuracy, baseline, margin, total] = history[league],
    season = seasonOf(league) - 1;
  if (league === 'nfl')
    return {
      split: { holdout: season },
      holdout: {
        moneyline: { candidate: { n: games, accuracy, brier: 0.221 }, baseline: { accuracy: baseline } },
        margin: { candidate: { mae: margin } },
        total: { candidate: { mae: total } },
      },
    };
  const test = { winnerAccuracy: accuracy, homeBaselineAccuracy: baseline, marginMAE: margin, totalMAE: total, brier: 0.21 };
  return league === 'nba'
    ? { holdoutSeason: season, holdoutN: games, ...test }
    : { holdoutSeason: season, top25: { games, ...test } };
}
// The NFL archive: seven played weeks, with enough play detail for the Offense screen.
function nflArchive() {
  const games = [],
    season = seasonOf('nfl'),
    stat = dice('archive');
  for (let week = 1; week <= 7; week++)
    for (let i = 0; i < 4; i++) {
      // Fix one team and turn the other seven, so everyone meets once.
      const turn = (n) => (n === 0 ? 0 : ((n - 1 + week) % 7) + 1);
      const [away, home] = [teamOf('nfl', turn(i)), teamOf('nfl', turn(7 - i))];
      const [awayScore, homeScore] = finals.nfl[(week * 3 + i * 5) % 8].split('-').map(Number);
      const offense = (points) => ({
        qbs: [{ name: 'S. Sample' }],
        passN: Math.round(stat(28, 41)),
        passEPA: round((points - 21) * 0.7 + stat(-5, 6), 1),
        rushN: Math.round(stat(21, 34)),
        rushEPA: round((points - 21) * 0.3 + stat(-4, 4), 1),
        plays: 64,
        success: Math.round(stat(23, 35)),
        explosive: Math.round(stat(3, 10)),
        sacks: Math.round(stat(0, 5)),
        drives: 11,
      });
      games.push({
        id: 'sample_' + week + '_' + i,
        season,
        week,
        date: eastern(shiftDate(today, -7 * (8 - week)), [13, 13, 16, 20][i], [0, 0, 25, 15][i]),
        away: away.code,
        home: home.code,
        awayScore,
        homeScore,
        completed: true,
        sides: { [away.code]: offense(awayScore), [home.code]: offense(homeScore) },
      });
    }
  return { schema: 1, generatedAt: ago(400), currentSeason: season, games };
}

// ---------- Fantasy and pools ----------
const crews = [
  ['Sample Herons', 10, 4],
  ['Sample Otters', 9, 5],
  ['Sample Foxes', 9, 5],
  ['Sample Bears', 7, 7],
  ['Sample Larks', 6, 8],
  ['Sample Moose', 5, 9],
  ['Sample Newts', 5, 9],
  ['Sample Goats', 5, 9],
].map(([name, wins, losses]) => {
  const roll = dice(name),
    scores = Array.from({ length: 14 }, () => round(roll(82, 148), 1));
  return { name, wins, losses, scores, pf: round(scores.reduce((a, b) => a + b, 0), 1), pa: round(roll(1480, 1660), 1) };
});
const seasonNow = { y: seasonOf('nfl'), d: shiftDate(today, -1), t: crews.map((c) => ({ n: c.name, w: c.wins, l: c.losses, pf: c.pf, pa: c.pa, s: c.scores })) };
const seasonsPast = () =>
  'const LEAGUE_HISTORY = [\n' +
  [1, 2, 3]
    .map((back) => {
      const roll = dice('season' + back);
      const rows = crews.map((c, i) => {
        const wins = [11, 9, 8, 8, 7, 6, 4, 3][(i + back * 3) % 8];
        return `    { t: "${c.name}", w: ${wins}, l: ${14 - wins}, pf: ${round(roll(1450, 1790), 1)}, pa: ${round(roll(1450, 1790), 1)} },`;
      });
      return `  { yr: ${seasonNow.y - back}, games: 14, rows: [\n${rows.join('\n')}\n  ] },`;
    })
    .join('\n') +
  '\n];';
const roster = (seed) =>
  ['QB', 'RB', 'RB', 'WR', 'WR', 'TE', 'K'].map((pos, i) => {
    const roll = dice(seed + i);
    return { name: 'Sample ' + pos + ' ' + (i + 1), pos, lineupSlot: pos, status: 'active', points: round(roll(3, 26), 1), projected: round(roll(6, 21), 1) };
  });
const [mine, theirs] = crews;
// Stand-ins for the two Sports Hub copies a visitor may have saved on this device.
export const saved = {
  'sportshub:league:football': JSON.stringify({
    coreSyncedAt: now - 40 * 60000,
    team: mine.name,
    matchup: { me: { team: mine.name, score: 96.4 }, opponent: { team: theirs.name, score: 88.1 } },
    opponent: { opponent: theirs.name, roster: roster('them') },
    rosterFull: roster('us'),
    standings: { teams: crews.map((c) => ({ team: c.name, wins: c.wins, losses: c.losses, pointsFor: c.pf })) },
  }),
  'sportshub:pickem': JSON.stringify({
    [seasonNow.y]: {
      weeks: Object.fromEntries(
        [15, 16].map((week) => [
          week,
          {
            keys: [week + '1'],
            picks: Object.fromEntries(
              ['DAL @ PHI', 'KC @ BUF', 'DET @ GB', 'SF @ BAL'].map((m, i) => [
                week + '' + i,
                { m, side: i % 2 ? 'away' : 'home', sp: [-3.5, 2.5, -1, 6][i], at: now - (17 - week) * 2 * 864e5 },
              ]),
            ),
          },
        ]),
      ),
    },
  }),
};

// ---------- Study ----------
const topics = {
  FP511: ['Planning foundations', 'the planning process', 'an emergency fund'],
  FP512: ['Insurance and benefits', 'a deductible', 'an elimination period'],
  FP513: ['Investment planning', 'diversification', 'duration'],
};
function studyPage() {
  const cards = [],
    quiz = [];
  for (const [m, [t, one, two]] of Object.entries(topics))
    for (const [i, idea] of [one, two].entries()) {
      cards.push({ m, t, f: `Sample card: what is ${idea}?`, b: `A sample answer about ${idea}. The real card teaches it.` });
      quiz.push({
        m,
        t,
        q: `Sample question about ${idea}: which choice is marked right?`,
        o: ['The first', 'The second', 'The third', 'The fourth'],
        a: (i + 1) % 4,
        e: 'Sample explanation. The real question explains the rule here.',
      });
    }
  const names = Object.entries(topics).map(([m, [t]]) => ` ${m}:{1:${JSON.stringify('Sample · ' + t)}}`);
  const index = Object.entries(topics).map(([m, [t]]) => ` ${m}:{${JSON.stringify(t)}:1}`);
  return `const MODMETA={\n${names.join(',\n')}\n};\nconst TOPIC_MOD={\n${index.join(',\n')}\n};\nconst CARDS=${JSON.stringify(cards)};\nconst MCQ=${JSON.stringify(quiz)};`;
}

// ---------- Answering the app's reads ----------
const pages = {
  '/portfolio-dashboard/data/apex-paper-v29.json': paper,
  '/portfolio-dashboard/producer/agentic-target.json': agentic,
  '/Sports-Hub/data/nfl-football-live.json': nflArchive,
  '/Sports-Hub/data/nfl-football-validation.json': () => pastTest('nfl'),
  '/Sports-Hub/data/nba-validation.json': () => pastTest('nba'),
  '/Sports-Hub/data/cbb-validation.json': () => pastTest('cbb'),
  // A stand-in for the public browser key. It opens nothing.
  '/Sports-Hub/supabase-config.js': () =>
    `globalThis.SPORTS_HUB_SUPABASE = Object.freeze({ url: 'https://oqrfdhoyyogjmiqmjhnp.supabase.co', key: '${'sb_' + 'publishable_' + 'sample'.repeat(4)}' })`,
  '/League-History/season/current.json': () => seasonNow,
  '/League-History/history.js': seasonsPast,
  '/CFP-Study-Lab/': studyPage,
};
for (const [file, [name, make]] of Object.entries(operations))
  pages['/Operations-HQ/' + file] = () => `window.${name} = ${JSON.stringify(make())};`;

const home = globalThis.document ? new URL('.', document.baseURI).href : null;
// A Response for anything that would leave the app, or null for the app's own files.
export function answer(input) {
  let url;
  try {
    url = new URL(input?.url ?? input, home || undefined);
  } catch {
    return null;
  }
  const make =
    url.hostname === 'site.api.espn.com'
      ? () => espn(url)
      : url.pathname === '/rest/v1/ai_predictions'
        ? () => predictions(url)
        : pages[url.pathname];
  if (!make && home && url.href.startsWith(home)) return null;
  const body = make?.();
  if (body == null) return Promise.resolve(new Response('', { status: 404 }));
  return Promise.resolve(
    new Response(typeof body === 'string' ? body : JSON.stringify(body), {
      headers: { 'last-modified': new Date(now - 864e5).toUTCString() },
    }),
  );
}
