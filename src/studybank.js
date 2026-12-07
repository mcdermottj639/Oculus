// Read the public Study Lab's data declarations as text. Never execute its page,
// import scripts, read its local storage, or copy the question bank into HQ.
export const source = 'https://mcdermottj639.github.io/CFP-Study-Lab/';
export const courses = {
  FP513: 'Investment planning',
  FP512: 'Insurance and benefits',
  FP511: 'Planning foundations',
};
const valid = (v) => typeof v === 'string' && v.trim().length > 0;
const quoted = /"(?:[^"\\]|\\.)*"/.source;
function declaration(page, key) {
  const m = page.match(new RegExp('^const ' + key + '\\s*=\\s*(\\[.*\\]);\\s*$', 'm'));
  if (!m) throw Error('Study format changed');
  return JSON.parse(m[1]);
}
function modules(page, id) {
  const names = new Map(),
    topics = new Map();
  const block =
    page
      .split('const MODMETA={')[1]
      ?.split('\n};')[0]
      ?.split(id + ':{')[1]
      ?.split('}')[0] || '';
  for (const [, idx, title] of block.matchAll(new RegExp('(\\d+):(' + quoted + ')', 'g')))
    names.set(+idx, JSON.parse(title));
  const index =
    page
      .split('const TOPIC_MOD={')[1]
      ?.split('\n};')[0]
      ?.split(id + ':{')[1]
      ?.split('}')[0] || '';
  for (const [, title, idx] of index.matchAll(new RegExp('(' + quoted + '):(\\d+)', 'g')))
    topics.set(JSON.parse(title), +idx);
  return { names, topics };
}
// The public page appends Madison case context after its JSON bank. Accept
// only the known literal strings and skip incomplete case questions on change.
function caseDetails(page) {
  const head = page.match(/^const MC_HEAD = '([^'\n]+)';/m)?.[1];
  const ruth = page.match(/^const MC_RUTH = '([^'\n]+)';/m)?.[1];
  const facts = page.split('const MADISON_FACTS = [')[1]?.split('\n];')[0];
  if (!head || !facts) return [];
  const rows = [];
  for (const [, needle, expr] of facts.matchAll(/\['([^']+)',\s*(MC_RUTH|'[^']*'(?:\s*\+\s*'[^']*')*)\s*\]/g)) {
    const body = expr === 'MC_RUTH' ? ruth : [...expr.matchAll(/'([^']*)'/g)].map((m) => m[1]).join('');
    if (body) rows.push([needle, head + body]);
  }
  return rows;
}
function cleaner() {
  const decoder = typeof document === 'undefined' ? null : document.createElement('textarea');
  return (value) => {
    let text = value
      .replace(/<sup>/gi, '^')
      .replace(/<sub>/gi, '_')
      .replace(/<li>/gi, ' • ')
      .replace(/<\/(?:td|th)>/gi, ' | ')
      .replace(/<(?:br\s*\/?|\/p|\/tr)>/gi, '  /  ')
      .replace(/<\/?[a-z][^>]*>/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
    // Decode only isolated character references. No markup reaches the DOM.
    if (decoder)
      text = text.replace(/&(?:#\d+|#x[\da-f]+|[a-z][a-z0-9]*);/gi, (entity) => {
        decoder.innerHTML = entity;
        return decoder.textContent;
      });
    return text;
  };
}
// Stable identifiers keep grades attached to unchanged questions after reordering.
function hash(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return (h >>> 0).toString(36);
}
export function parseBank(page) {
  const clean = cleaner(),
    cases = caseDetails(page);
  const groups = Object.fromEntries(Object.keys(courses).map((id) => [id, modules(page, id)]));
  const byId = new Map();
  let omitted = 0;
  for (const type of ['cards', 'quiz']) {
    for (const row of declaration(page, type === 'cards' ? 'CARDS' : 'MCQ')) {
      if (!Object.hasOwn(courses, row?.m)) continue;
      const quiz = type === 'quiz',
        front = quiz ? row.q : row.f,
        back = quiz ? row.e : row.b;
      if (
        !valid(front) ||
        !valid(back) ||
        (quiz &&
          (!Array.isArray(row.o) ||
            row.o.length !== 4 ||
            !row.o.every(valid) ||
            !Number.isInteger(row.a) ||
            row.a < 0 ||
            row.a > 3))
      ) {
        omitted++;
        continue;
      }
      let stem = row.stem || '';
      if (quiz && row.t === 'Insurance in the Plan' && !stem) {
        const match = cases.filter(([key]) => front.includes(key));
        if (match.length === 1) stem = match[0][1];
        else if (!front.includes('nonqualified variable annuity')) {
          omitted++;
          continue;
        }
      }
      const { topics, names } = groups[row.m];
      const mod = topics.get(row.t) || Number(/^LO (\d+)\./.exec(row.lo)?.[1]) || 0;
      const id = row.m + '-' + type + '-' + hash(JSON.stringify([stem, front, back, row.o, row.a]));
      if (byId.has(id)) throw Error('Ambiguous question');
      byId.set(id, {
        id,
        type,
        course: row.m,
        module: names.has(mod) ? mod : 0,
        topic: clean(row.t || row.m),
        prompt: clean((stem ? stem + ' ' : '') + front),
        answer: clean(back),
        options: quiz ? row.o.map(clean) : null,
        correct: quiz ? row.a : null,
      });
    }
  }
  if (!byId.size) throw Error('Empty bank');
  return { byId, groups, omitted };
}
export async function loadBank() {
  const controller = new AbortController(),
    timeout = setTimeout(() => controller.abort(), 20000);
  try {
    const response = await fetch(source, {
      signal: controller.signal,
      credentials: 'omit',
      redirect: 'error',
      referrerPolicy: 'no-referrer',
      cache: 'no-cache',
    });
    if (!response.ok) throw Error('Study Lab unavailable');
    return {
      ...parseBank(await response.text()),
      checked: new Date().toISOString(),
      published: response.headers.get('last-modified'),
    };
  } finally {
    clearTimeout(timeout);
  }
}
const validID = (id) => typeof id === 'string' && /^FP51[123]-(cards|quiz)-[a-z0-9]{1,7}$/.test(id);
export function restorePractice(saved) {
  const grades = Object.fromEntries(
    Object.entries(saved?.grades || {}).filter(([id, n]) => validID(id) && [0, 1].includes(n)),
  );
  const progress = {
    grades,
    course: Object.hasOwn(courses, saved?.course) ? saved.course : 'FP513',
    module: Number.isInteger(saved?.module) ? saved.module : -1,
    size: [10, 25, 50].includes(saved?.size) ? saved.size : 10,
    round: null,
  };
  const r = saved?.round;
  if (
    Array.isArray(r?.ids) &&
    r.ids.length > 0 &&
    r.ids.length <= 50 &&
    r.ids.every(validID) &&
    r.ids.every((id) => id.split('-').slice(0, 2).join('-') === r.ids[0].split('-').slice(0, 2).join('-')) &&
    new Set(r.ids).size === r.ids.length &&
    Array.isArray(r.picks) &&
    r.picks.length <= r.ids.length &&
    r.picks.every((n) => Number.isInteger(n) && n >= 0 && n <= (r.ids[0].includes('-quiz-') ? 3 : 1))
  ) {
    progress.round = {
      ids: r.ids,
      picks: r.picks,
      feedback: r.ids[0].includes('-quiz-') && !!r.feedback && r.picks.length > 0,
    };
  }
  return progress;
}
export function roundFor(rows, progress, missed = false) {
  const pool = rows.filter((r) => !missed || progress.grades[r.id] === 0);
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  if (!missed) pool.sort((a, b) => (progress.grades[a.id] ?? -1) - (progress.grades[b.id] ?? -1));
  const ids = pool.slice(0, progress.size).map((r) => r.id);
  return ids.length ? { ids, picks: [], feedback: false } : null;
}
