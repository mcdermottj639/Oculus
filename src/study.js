// FP513 progress lives on this device. Missed review filters the same queue,
// so a grade counts once whether it came from the full deck or a retry.
import { CARDS } from './content.js?v=e8d327f';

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
  return { study, timer };
}
export function serializeStudy({ study, timer }) {
  return { ...snapshot(study), undo: study.undo || null, timer: { ...timer } };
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
  function deck(c, p) {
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
    label(c, 'Investment planning', 247, 120, 37);
    label(c, s.got.size + ' / ' + n + ' learned', 1056, 120, 38, dim, 'right');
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
