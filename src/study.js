// FP513 progress lives on this device. Missed review filters the same queue,
// so a grade counts once whether it came from the full deck or a retry.
import { courses, loadBank, restorePractice, roundFor } from './studybank.js?v=42498d9';
import { CARDS } from './content.js?v=42498d9';

const ids = () => CARDS.map((_, i) => i);
const isCard = (i) => Number.isInteger(i) && i >= 0 && i < CARDS.length;
const minutes = [10, 25, 45];
const fresh = () => ({ order: ids(), pos: 0, flipped: false, got: new Set(), missed: new Set(), review: false });
const current = (s) => (s.review ? s.order.find((i) => s.missed.has(i)) : s.order[s.pos]);

function readDeck(value) {
  const order = value?.order,
    pos = value?.pos;
  // v1 already saved the learned cards as a prefix. Append any newly added
  // cards to an intact old deck without changing the learner's position.
  if (
    !Array.isArray(order) ||
    !order.every(isCard) ||
    new Set(order).size !== order.length ||
    !Number.isInteger(pos) ||
    pos < 0 ||
    pos > order.length
  )
    return null;
  const got = new Set(order.slice(0, pos));
  const missed = new Set(
    (Array.isArray(value.missed) ? value.missed : []).filter((i) => isCard(i) && !got.has(i)),
  );
  const s = {
    order: order.concat(ids().filter((i) => !order.includes(i))),
    pos,
    got,
    missed,
    review: value.review === true,
  };
  s.flipped = value.flipped === true && current(s) !== undefined;
  return s;
}
function snapshot(s) {
  return { order: [...s.order], pos: s.pos, flipped: s.flipped, missed: [...s.missed], review: s.review };
}
function resetClock(total) {
  return { total, left: total, running: false, endAt: 0 };
}
export function restoreStudy(saved, now = Date.now()) {
  const restored = readDeck(saved),
    study = restored || fresh();
  const before = restored && readDeck(saved?.undo);
  study.undo = before?.flipped ? snapshot(before) : null;
  const t = saved?.timer;
  const total = minutes.includes(t?.total / 60) ? t.total : 1500;
  const timer = resetClock(total);
  if (Number.isFinite(t?.left)) {
    const running = t.running === true && Number.isFinite(t.endAt) && t.endAt > 0;
    timer.left = Math.max(0, Math.min(total, running ? (t.endAt - now) / 1000 : t.left));
    timer.running = running && timer.left > 0;
    timer.endAt = timer.running ? now + timer.left * 1000 : 0;
  }
  study.practice = restorePractice(saved?.practice);
  return { study, timer };
}
export function serializeStudy({ study, timer }) {
  return { ...snapshot(study), undo: study.undo || null, practice: study.practice, timer: { ...timer } };
}

function grade(s, learned) {
  const card = current(s);
  if (!s.flipped || card === undefined) return;
  s.undo = snapshot(s);
  s.order.splice(s.order.indexOf(card), 1);
  if (learned) {
    s.order.splice(s.pos++, 0, card);
    s.got.add(card);
    s.missed.delete(card);
  } else {
    s.missed.add(card);
    // In missed mode count only other missed cards towards the retry delay.
    let next = s.pos,
      count = 0;
    while (next < s.order.length && count < 3) {
      if (!s.review || s.missed.has(s.order[next])) count++;
      next++;
    }
    s.order.splice(next, 0, card);
  }
  s.flipped = false;
}
function toggleClock(t) {
  const now = Date.now();
  if (t.running) {
    t.left = Math.max(0, Math.min(t.total, (t.endAt - now) / 1000));
    t.running = false;
    t.endAt = 0;
  } else {
    if (t.left <= 0) t.left = t.total;
    t.endAt = now + t.left * 1000;
    t.running = true;
  }
}

// Local canvas styles keep the progress helpers usable without a WebGL scene.
const ink = '#f1f6ff',
  dim = '#bdcee1',
  cyan = '#7ddff1',
  mint = '#74e4b7',
  amber = '#ffc176';
const navy = '#081929',
  muted = '#212f44',
  hot = '#374f69';
const font = '"Inter","Segoe UI",system-ui,sans-serif';
function box(c, x, y, w, h, color, radius = 18) {
  c.beginPath();
  c.roundRect(x, y, w, h, radius);
  c.fillStyle = color;
  c.fill();
}
function label(c, value, x, y, size, color = ink, align = 'left', weight = 500) {
  c.font = weight + ' ' + size + 'px ' + font;
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.fillStyle = color;
  c.fillText(value, x, y);
}
function button(p, id, x, y, w, h, title, run, fill = null, size = 37) {
  const c = p.ctx,
    hover = !!run && p.isHovered(id);
  box(c, x, y, w, h, fill || (hover ? hot : run ? muted : '#182334'));
  if (hover) {
    c.strokeStyle = ink;
    c.lineWidth = 5;
    c.stroke();
  }
  label(c, title, x + w / 2, y + h / 2, size, fill ? navy : run ? ink : '#91a5bd', 'center', 600);
  if (run) p.region(id, x, y, w, h, run);
}
function cardBody(c, body) {
  // Fit both short prompts and multi-line formulas, using the same font for
  // measuring and painting. Keep the entire answer visible without scrolling.
  for (let size = 64; size >= 32; size -= 2) {
    c.font = '500 ' + size + 'px ' + font;
    const rows = [''];
    for (const word of body.split(/\s+/)) {
      const i = rows.length - 1,
        next = (rows[i] + ' ' + word).trim();
      if (rows[i] && c.measureText(next).width > 914) rows.push(word);
      else rows[i] = next;
    }
    const step = size * 1.26;
    if (step * rows.length > 290 && size > 32) continue;
    rows.forEach((row, i) => label(c, row, 91, 568 + (i - (rows.length - 1) / 2) * step, size));
    break;
  }
}
// The part of the timer screen that changes each second: ring, clock and status line.
export const TIMER_RECT = [284, 162, 332, 332];

function arc(c, fraction, color) {
  if (fraction <= 0) return;
  c.beginPath();
  c.arc(450, 328, 150, -Math.PI / 2, (2 * fraction - 0.5) * Math.PI);
  c.strokeStyle = color;
  c.lineWidth = 16;
  c.lineCap = 'round';
  c.stroke();
}

export function makeStudy({ state, act }) {
  const change = (fn) => () => {
    fn();
    act.redrawZone();
  };
  const lab = makeLab(state.study.practice, act);
  function deck(c, p) {
    if (lab.active()) return lab.draw(c, p);
    const s = state.study,
      card = current(s),
      n = CARDS.length,
      remaining = n - s.got.size;
    const setMode = (review) =>
      change(() => {
        if (s.review !== review) s.flipped = false;
        s.review = review;
      });
    label(c, 'FP513', 44, 117, 57, cyan, 'left', 700);
    button(p, 'study-courses', 239, 83, 440, 78, 'FP511–513 courses  ›', lab.open, mint, 33);
    label(c, s.got.size + ' / ' + n + ' learned', 1056, 120, 34, dim, 'right');
    const pitch = 1018 / n;
    for (let i = 0; i < n; i++) {
      const color = i < s.got.size ? mint : i < s.got.size + s.missed.size ? amber : '#334358';
      box(c, 44 + i * pitch, 171, pitch - 6, 16, color, 5);
    }
    button(p, 'all-cards', 44, 216, 312, 88, 'All cards', setMode(false), s.review ? null : cyan);
    button(
      p,
      'missed-only',
      372,
      216,
      322,
      88,
      'Missed  ·  ' + s.missed.size,
      setMode(true),
      s.review ? amber : null,
    );
    button(
      p,
      'undo-grade',
      710,
      216,
      346,
      88,
      'Undo grade',
      s.undo &&
        change(() => {
          Object.assign(s, readDeck(s.undo), { undo: null });
        }),
    );

    if (card === undefined) {
      const done = remaining === 0;
      label(c, done ? 'Deck complete' : 'No missed cards', 550, 482, 72, mint, 'center', 650);
      label(
        c,
        done
          ? 'You learned all ' + n + ' cards in this round.'
          : 'Cards marked Again appear here until you get them.',
        550,
        578,
        37,
        ink,
        'center',
      );
      if (done) {
        button(
          p,
          'restart',
          224,
          699,
          652,
          110,
          'Start a new round',
          change(() => Object.assign(s, fresh(), { undo: null })),
          cyan,
          43,
        );
      } else {
        button(p, 'resume-deck', 224, 699, 652, 110, 'Back to all cards', setMode(false), cyan, 43);
        label(c, remaining + (remaining === 1 ? ' card left' : ' cards left'), 550, 885, 39, dim, 'center');
      }
      return;
    }

    const accent = s.flipped ? mint : cyan;
    const flip = change(() => {
      s.flipped = !s.flipped;
    });
    box(c, 44, 334, 1012, 456, p.isHovered('flip') ? '#263c52' : '#19293d', 28);
    label(c, s.flipped ? 'Answer' : 'Question', 91, 392, 40, accent, 'left', 650);
    const left = s.review ? s.missed.size : remaining;
    label(
      c,
      (s.missed.has(card) ? 'Retry   ·   ' : '') + left + ' left',
      1006,
      392,
      36,
      s.missed.has(card) ? amber : dim,
      'right',
    );
    cardBody(c, CARDS[card][s.flipped ? 1 : 0]);
    p.region('flip', 44, 334, 1012, 456, flip);
    if (s.flipped) {
      label(c, 'Tap the card to see the question', 91, 750, 32, dim);
      button(
        p,
        'again',
        44,
        821,
        495,
        108,
        'Again',
        change(() => grade(s, false)),
        amber,
        44,
      );
      button(
        p,
        'got',
        561,
        821,
        495,
        108,
        'Got it',
        change(() => grade(s, true)),
        mint,
        44,
      );
      label(
        c,
        s.review ? 'Got it clears this card from missed review.' : 'Again adds this card to missed review.',
        550,
        978,
        34,
        dim,
        'center',
      );
    } else {
      button(p, 'reveal', 44, 821, 1012, 108, 'Show answer', flip, cyan, 44);
      label(c, 'Recall the answer, then reveal it to grade yourself.', 550, 978, 34, dim, 'center');
    }
  }

  function session(c, p) {
    const t = state.timer,
      seconds = Math.ceil(t.left),
      paused = !t.running && seconds > 0 && t.left < t.total;
    const clock = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
    label(c, 'Focus timer', 44, 116, 51, ink, 'left', 650);
    label(c, t.total / 60 + ' min session', 856, 119, 36, dim, 'right');
    // The timer patch stays in the centre. Keep the grade shortcuts
    // outside TIMER_RECT and explicitly scoped to the quick deck.
    if (!lab.active()) {
      const { got, missed } = state.study;
      const stats = [
        [44, 'Learned', got.size, mint, 'All cards', false],
        [633, 'Missed', missed.size, amber, 'Review', true],
      ];
      for (const [x, name, count, color, title, review] of stats) {
        const id = review ? 'timer-missed' : 'timer-all';
        box(c, x, 191, 223, 274, muted);
        label(c, name, x + 111, 236, 35, dim, 'center');
        label(c, String(count), x + 111, 310, 78, color, 'center', 650);
        const enabled = !review || count > 0;
        button(p, id, x, 386, 223, 79, title, enabled ? () => {
          if (state.study.review !== review) state.study.flipped = false;
          state.study.review = review;
          act.redrawZone();
          act.showPanel?.('deck');
        } : null, enabled ? color : null, 35);
      }
    }
    arc(c, 1, muted);
    arc(c, seconds ? t.left / t.total : 1, seconds ? cyan : mint);
    label(c, clock, 450, 306, 79, ink, 'center', 650);
    label(
      c,
      !seconds ? 'Finished' : t.running ? 'Studying' : paused ? 'Paused' : 'Ready',
      450,
      386,
      34,
      seconds ? dim : mint,
      'center',
    );
    if (t.running) {
      label(c, 'Pause to change the session length.', 450, 550, 35, dim, 'center');
    } else {
      minutes.forEach((m, i) => {
        const selected = m * 60 === t.total;
        button(
          p,
          'timer-' + m,
          44 + i * 275,
          512,
          262,
          78,
          m + ' min',
          change(() => {
            if (!selected) Object.assign(t, resetClock(m * 60));
          }),
          selected ? cyan : null,
        );
      });
    }
    button(
      p,
      'timer',
      44,
      615,
      395,
      93,
      t.running ? 'Pause' : paused ? 'Resume' : !seconds ? 'Start again' : 'Start',
      change(() => toggleClock(t)),
      cyan,
      40,
    );
    button(
      p,
      'timer-reset',
      461,
      615,
      395,
      93,
      'Reset',
      change(() => Object.assign(t, resetClock(t.total))),
      null,
      40,
    );
    button(p, 'open-cfp', 44, 734, 812, 80, 'Open CFP Study Lab ↗', () => act.openApp('cfp'));
  }
  return { deck, session };
}

// Public course material is loaded only when requested. The local saved record
// holds stable item IDs and answers by index, never the downloaded text.
function makeLab(progress, act) {
  let view = 'quick',
    bank = null,
    loading = false,
    page = 0,
    flipped = false,
    notice = '';
  const redraw = () => act.redrawZone();
  const go = (next) => {
    view = next;
    page = 0;
    flipped = false;
    redraw();
  };
  const open = async () => {
    if (bank || loading) return go('home');
    loading = true;
    go('home');
    try {
      bank = await loadBank();
      if (progress.round?.ids.some((id) => !bank.byId.has(id))) {
        progress.round = null;
        notice = 'Some questions changed. Start a new round.';
      }
    } catch {
      bank = null;
    } finally {
      loading = false;
      if (view !== 'quick') redraw();
    }
  };
  const date = (v) =>
    Number.isFinite(Date.parse(v))
      ? new Date(v).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
      : 'unknown';
  const letters = 'ABCD';
  function draw(c, p) {
    const b = (id, x, y, w, title, run, color, size = 35) => button(p, id, x, y, w, 87, title, run, color, size);
    const fit = (s, x, y, w, n = 36, color = ink, align = 'left') => {
      c.font = '500 ' + n + 'px ' + font;
      if (c.measureText(s).width > w) {
        while (s.length && c.measureText(s + '…').width > w) s = s.slice(0, -1);
        s += '…';
      }
      label(c, s, x, y, n, color, align);
    };
    const paginate = (count) => {
      page = Math.max(0, Math.min(page, count - 1));
      if (count <= 1) return;
      b(
        'read-prev',
        44,
        770,
        312,
        '‹ Previous',
        page
          ? () => {
              page--;
              redraw();
            }
          : null,
      );
      fit(page + 1 + ' / ' + count, 550, 813, 300, 36, dim, 'center');
      b(
        'read-next',
        744,
        770,
        312,
        'Read more ›',
        page + 1 < count
          ? () => {
              page++;
              redraw();
            }
          : null,
      );
    };
    const body = (paragraphs) => {
      c.font = '500 39px ' + font;
      const lines = [];
      let optionsAt = -1;
      for (const text of paragraphs) {
        if (/^A  ·/.test(text)) optionsAt = lines.length;
        let line = '';
        for (let word of text.split(/\s+/)) {
          if (line && c.measureText(line + ' ' + word).width > 928) {
            lines.push(line);
            line = '';
          }
          while (c.measureText(word).width > 928) {
            let i = 1;
            while (c.measureText(word.slice(0, i + 1)).width <= 928) i++;
            lines.push(word.slice(0, i));
            word = word.slice(i);
          }
          line += (line ? ' ' : '') + word;
        }
        if (line) lines.push(line);
      }
      const per = 9;
      // Keep all choices together whenever they fit on one page.
      if (optionsAt > 0 && lines.length - optionsAt <= per && (optionsAt % per) + lines.length - optionsAt > per) {
        lines.splice(optionsAt, 0, ...Array(per - (optionsAt % per)).fill(''));
      }
      paginate(Math.ceil(lines.length / per));
      box(c, 44, 252, 1012, 494, '#17293d');
      lines
        .slice(page * per, (page + 1) * per)
        .forEach((s, i) => label(c, s, 84, 286 + 52 * i, 39, /^[A-D] ·/.test(s) ? cyan : ink));
      return page + 1 >= Math.ceil(lines.length / per);
    };
    b('quick-cards', 44, 86, 292, '‹ Quick cards', () => go('quick'), null, 32);
    if (view !== 'home') b('courses-home', 354, 86, 304, 'Courses', () => go('home'), null, 32);
    fit(view === 'home' ? 'CFP Study Lab' : progress.course, 1056, 129, 380, 44, cyan, 'right');
    if (!bank) {
      fit(loading ? 'Loading courses…' : 'Courses unavailable', 550, 435, 959, 54, ink, 'center');
      fit('Quick cards and the timer still work in this room.', 550, 535, 971, 36, dim, 'center');
      if (!loading) b('course-retry', 275, 630, 550, 'Try again', open, cyan);
      return;
    }
    const all = [...bank.byId.values()],
      r = progress.round;
    const accuracy = (r) => r.picks.filter((n, i) => n === bank.byId.get(r.ids[i]).correct).length;
    if (view === 'home') {
      b(
        'course-refresh',
        354,
        86,
        304,
        'Refresh',
        () => {
          bank = null;
          notice = '';
          return open();
        },
        null,
        32,
      );
      fit('Choose a course', 44, 231, 960, 45);
      Object.entries(courses).forEach(([id, title], i) => {
        const items = all.filter((x) => x.course === id),
          cards = items.filter((x) => x.type === 'cards').length;
        const y = 281 + i * 150,
          buttonID = 'course-' + id;
        box(c, 44, y, 1012, 131, p.isHovered(buttonID) ? hot : muted);
        fit(id, 69, y + 47, 158, 39, cyan);
        fit(title, 246, y + 47, 713, 40);
        const right = items.filter((x) => progress.grades[x.id] === 1).length;
        fit(
          cards + ' cards   ·   ' + (items.length - cards) + ' questions   ·   ' + right + ' correct or learned',
          69,
          y + 99,
          914,
          31,
          dim,
        );
        fit('›', 997, y + 65, 47, 55, mint);
        if (items.length)
          p.region(buttonID, 44, y, 1012, 131, () => {
            progress.course = id;
            progress.module = -1;
            go('course');
          });
      });
      if (r)
        b(
          'resume-practice',
          44,
          739,
          1012,
          'Resume ' + bank.byId.get(r.ids[0]).course + '   ·   ' + r.picks.length + ' / ' + r.ids.length,
          () => {
            progress.course = bank.byId.get(r.ids[0]).course;
            progress.module = -1;
            go('round');
          },
          mint,
        );
      else fit('FP514–518 have no published decks yet.', 44, 783, 970, 34, dim);
      fit(
        'Study Lab   ·   Updated ' + date(bank.published) + '   ·   Checked ' + date(bank.checked),
        44,
        886,
        1009,
        31,
        dim,
      );
      fit(
        notice ||
          (bank.omitted
            ? bank.omitted + ' incomplete items omitted.'
            : 'Progress stays here. Study Lab keeps separate records.'),
        44,
        950,
        1009,
        29,
        amber,
      );
      return;
    }
    const courseRows = all.filter((x) => x.course === progress.course),
      names = bank.groups[progress.course].names;
    const filtered = courseRows.filter((x) => progress.module === -1 || x.module === progress.module);
    if (view === 'modules') {
      const options = [[-1, 'All modules'], ...names, [0, 'Other topics']].filter(
        ([n]) => n === -1 || courseRows.some((x) => x.module === n),
      );
      paginate(Math.ceil(options.length / 5));
      options.slice(page * 5, page * 5 + 5).forEach(([n, t], i) => {
        const title = (n > 0 ? n + '   ' : '') + t;
        const y = 224 + 106 * i;
        button(
          p,
          'module-' + n,
          44,
          y,
          1012,
          88,
          '',
          () => {
            progress.module = n;
            go('course');
          },
          null,
        );
        fit(title, 75, y + 44, 946, 34, n === progress.module ? cyan : ink);
      });
      b('module-back', 44, 890, 1012, 'Back', () => go('course'));
      return;
    }
    function start(items, missed) {
      progress.round = roundFor(items, progress, missed);
      notice = '';
      go('round');
    }
    if (view === 'course') {
      fit(courses[progress.course], 44, 228, 1012, 43);
      b('choose-module', 44, 275, 1012, '', () => go('modules'));
      fit(
        (progress.module === -1 ? 'All modules' : names.get(progress.module) || 'Other topics') + '   ›',
        71,
        319,
        955,
        34,
        cyan,
      );
      fit('Round length', 44, 428, 287, 34, dim);
      [10, 25, 50].forEach((n, i) =>
        b(
          'size-' + n,
          343 + 245 * i,
          383,
          223,
          '' + n,
          () => {
            progress.size = n;
            redraw();
          },
          progress.size === n ? cyan : null,
        ),
      );
      for (const [i, type] of ['cards', 'quiz'].entries()) {
        const rows = filtered.filter((x) => x.type === type),
          miss = rows.filter((x) => progress.grades[x.id] === 0).length;
        const right = rows.filter((x) => progress.grades[x.id] === 1).length;
        const x = 44 + 517 * i;
        fit(type === 'cards' ? 'Flashcards' : 'Practice quiz', x, 532, 490, 40);
        fit(right + ' / ' + rows.length + (i ? ' correct' : ' learned'), x, 591, 491, 35, dim);
        box(c, x, 628, 495, 15, muted, 6);
        if (right) box(c, x, 628, (495 * right) / rows.length, 15, mint, 6);
        b(
          'practice-' + type,
          x,
          679,
          495,
          'Start ' + Math.min(progress.size, rows.length),
          rows.length ? () => start(rows, false) : null,
          rows.length ? mint : null,
        );
        b('retry-' + type, x, 785, 495, 'Missed   ·   ' + miss, miss ? () => start(rows, true) : null);
      }
      fit(
        r
          ? 'A new round replaces the current round. Saved grades stay.'
          : 'New items come first. Use Missed to retry earlier mistakes.',
        44,
        951,
        1012,
        31,
        dim,
      );
      return;
    }
    const quiz = bank.byId.get(r.ids[0]).type === 'quiz';
    const i = r.picks.length - (r.feedback ? 1 : 0),
      item = bank.byId.get(r.ids[i]);
    const next = () => {
      r.feedback = false;
      go('round');
    };
    const answer = (n) => {
      if (r.picks.length !== i || r.feedback) return;
      r.picks.push(n);
      progress.grades[item.id] = Number(quiz ? n === item.correct : n === 1);
      r.feedback = quiz;
      go('round');
    };
    if (!item) {
      const right = quiz ? accuracy(r) : r.picks.filter(Boolean).length;
      const missed = r.ids.filter((id) => !progress.grades[id]).map((id) => bank.byId.get(id));
      fit('Round complete', 550, 268, 976, 51, ink, 'center');
      fit(right + ' / ' + r.ids.length + (quiz ? ' correct' : ' learned'), 550, 399, 980, 72, mint, 'center');
      box(c, 94, 478, 912, 37, muted);
      if (right) box(c, 94, 478, (912 * right) / r.ids.length, 37, mint);
      fit(
        quiz ? 'Practice score for this round only' : 'Self-graded flashcards',
        550,
        576,
        960,
        35,
        dim,
        'center',
      );
      if (missed.length) {
        const topics = new Map();
        for (const row of missed) topics.set(row.topic, (topics.get(row.topic) || 0) + 1);
        const [topic, count] = [...topics].sort((a, b) => b[1] - a[1])[0];
        fit('Review ' + topic + '   ·   ' + count + ' missed', 550, 628, 984, 32, amber, 'center');
      }
      b(
        'retry-round',
        44,
        682,
        1012,
        'Retry missed   ·   ' + missed.length,
        missed.length ? () => start(missed, false) : null,
        missed.length ? amber : null,
      );
      b(
        'finish-round',
        44,
        804,
        1012,
        'Choose another round',
        () => {
          progress.round = null;
          go('course');
        },
        cyan,
      );
      return;
    }
    fit(i + 1 + ' / ' + r.ids.length + '   ·   ' + item.topic, 44, 213, 1012, 33, dim);
    if (quiz && r.feedback) {
      const selected = r.picks[i],
        correct = item.correct;
      body([
        selected === correct
          ? 'Correct'
          : 'You chose ' + letters[selected] + '. The answer is ' + letters[correct] + '.',
        letters[correct] + '  ·  ' + item.options[correct],
        item.answer,
      ]);
      b('quiz-next', 44, 894, 1012, i + 1 === r.ids.length ? 'View score' : 'Next question', next, cyan);
    } else if (quiz) {
      if (body([item.prompt, ...item.options.map((s, i) => letters[i] + '  ·  ' + s)])) {
        letters
          .split('')
          .forEach((letter, n) => b('choice-' + n, 44 + n * 258, 894, 238, letter, () => answer(n), cyan, 42));
      } else
        b(
          'read-prompt',
          44,
          894,
          1012,
          'Continue reading',
          () => {
            page++;
            redraw();
          },
          cyan,
        );
    } else {
      body([flipped ? 'Answer' : 'Question', flipped ? item.answer : item.prompt]);
      if (!flipped)
        b(
          'course-reveal',
          44,
          894,
          1012,
          'Show answer',
          () => {
            flipped = true;
            page = 0;
            redraw();
          },
          cyan,
        );
      else {
        b('course-again', 44, 894, 495, 'Again', () => answer(0), amber);
        b('course-got', 561, 894, 495, 'Got it', () => answer(1), mint);
      }
    }
  }
  return { active: () => view !== 'quick', open, draw };
}
