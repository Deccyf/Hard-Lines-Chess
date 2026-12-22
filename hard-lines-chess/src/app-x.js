// ── the look of learning ───────────────────────────────────────────────────
//
// What the course and the openings share on the screen, so that a lesson is a
// lesson wherever it is from:
//
//   a colour    — each opening and each stage of the course has its own
//   a trail     — its lessons as steps on a winding path, a piece on each
//   the screen  — a lesson takes all of it: the menus go until it is over
//   the dock    — the bar along the bottom that says right or wrong
//   the finish  — what it came to, and something to be pleased about
//
// Nothing here decides what is asked or what counts as right.

/** White is read on every one of these, at the size of the smallest text put on it. */
const HUES = [
  ['#1f6f5c', '#154d40'], ['#2b62b8', '#1d4584'], ['#8a3d9c', '#622a70'], ['#b0482a', '#7e321c'],
  ['#8a5a00', '#614000'], ['#a8325e', '#782242'], ['#3f6b21', '#2b4b16'], ['#4a4fb5', '#343884'],
];

function paintHue(box, n) {
  const [hue, deep] = HUES[((n % HUES.length) + HUES.length) % HUES.length];
  box.style.setProperty('--hue', hue);
  box.style.setProperty('--hue-deep', deep);
}
const openingHue = (opening) => OPENINGS.indexOf(opening);
const stageHue = (id) => COURSE.findIndex((s) => s.id === id);

// ── a small board to look at ───────────────────────────────────────────────

const lineFens = new Map();
/** Where an opening's main line arrives. */
function lineFen(opening) {
  if (!lineFens.has(opening.id)) {
    const board = new Board();
    for (const san of opening.line) board.make(sanToMove(board, san));
    lineFens.set(opening.id, board.fen());
  }
  return lineFens.get(opening.id);
}

/** A position as a picture: nothing on it can be pressed, and it is not read out. */
function miniBoard(fen, white = true) {
  const box = el('div', 'mini');
  box.setAttribute('aria-hidden', 'true');
  const board = new Board(fen);
  for (let i = 0; i < 64; i++) {
    const file = white ? i % 8 : 7 - (i % 8), rank = white ? 7 - (i >> 3) : i >> 3;
    const cell = el('i', (file + rank) % 2 ? 'l' : 'd');
    const piece = board.squares[nameToSquare('abcdefgh'[file] + (rank + 1))];
    if (piece) cell.appendChild(el('span', `piece ${colourOf(piece) === WHITE ? 'w' : 'b'}`, pieceText(piece)));
    box.appendChild(cell);
  }
  return box;
}

// ── the trail ──────────────────────────────────────────────────────────────

const TRAIL = { row: 104, tile: 72, bends: [0, 1, 2, 1], bend: 38 };

/**
 * Steps on a winding path. Each is { name, sub, glyph, done, next, data, go }.
 * NOTHING IS LOCKED: the next one stands out, and any can be pressed.
 */
function renderTrail(box, steps) {
  box.innerHTML = '';
  box.classList.add('trail');
  const x = (i) => TRAIL.bends[i % 4] * TRAIL.bend + TRAIL.tile / 2;
  const y = (i) => i * TRAIL.row + TRAIL.tile / 2 + 8;
  const way = (upTo) => {
    let d = `M${x(0)} ${y(0)}`;
    for (let i = 1; i <= upTo; i++) d += ` C${x(i - 1)} ${y(i) - 40} ${x(i)} ${y(i - 1) + 40} ${x(i)} ${y(i)}`;
    return d;
  };
  let walked = 0;
  while (walked < steps.length && steps[walked].done) walked++;
  const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  svg.setAttribute('class', 'trail-way');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('width', TRAIL.bend * 2 + TRAIL.tile);
  svg.setAttribute('height', steps.length * TRAIL.row);
  svg.innerHTML = `<path d="${way(steps.length - 1)}"/><path class="walked" d="${way(Math.min(walked, steps.length - 1))}"/>`;
  const items = el(box.tagName === 'OL' ? 'li' : 'div', 'trail-svg');
  items.setAttribute('aria-hidden', 'true');
  items.appendChild(svg);
  box.appendChild(items);
  steps.forEach((step, i) => {
    const state = `${step.done ? ' done' : ''}${step.next ? ' next' : ''}`;
    const li = el(box.tagName === 'OL' ? 'li' : 'div', `trail-step${state}`);
    const b = el('button', `step${state}`);
    b.type = 'button';
    for (const [k, v] of Object.entries(step.data ?? {})) b.dataset[k] = v;
    b.style.paddingLeft = `${TRAIL.bends[i % 4] * TRAIL.bend}px`;
    const tile = el('span', 'sqr', step.glyph + '\uFE0E');
    tile.setAttribute('aria-hidden', 'true');
    b.appendChild(tile);
    const words = el('span', 'step-words');
    if (step.next) words.appendChild(el('span', 'step-flag', step.flag ?? 'Start here'));
    words.appendChild(el('b', null, step.name));
    words.appendChild(el('small', null, step.sub));
    b.appendChild(words);
    b.addEventListener('click', step.go);
    li.appendChild(b);
    box.appendChild(li);
  });
}

// ── a lesson has the whole screen ──────────────────────────────────────────

/** Called whenever a lesson opens or closes, and whenever the section changes. */
function syncLessonScreen() {
  const on = (App.section === 'openings' && Path.where === 'lesson') || (App.section === 'course' && Boolean(Course.mode));
  document.body.classList.toggle('lesson-on', on);
}

/** The bar along the bottom: 'good', 'bad' or nothing yet. */
function setDock(id, tone = '') {
  const dock = $(id);
  dock.classList.toggle('good', tone === 'good');
  dock.classList.toggle('bad', tone === 'bad');
}

// ── the finish ─────────────────────────────────────────────────────────────

/** @param tiles [[number, words], …] — `plain` leaves the piece and the paper out. */
function renderFinish(box, { title, glyph = '♛', tiles, sad = false, plain = false }) {
  box.innerHTML = '';
  box.hidden = false;
  if (!plain) {
    const piece = el('div', 'finish-piece' + (sad ? ' sad' : ''), glyph + '\uFE0E');
    piece.setAttribute('aria-hidden', 'true');
    box.appendChild(piece);
  }
  box.appendChild(el('h2', null, title));
  const grid = el('div', 'finish-tiles');
  for (const [n, words] of tiles) {
    const t = el('div');
    t.appendChild(el('b', null, String(n)));
    t.appendChild(el('span', null, words));
    grid.appendChild(t);
  }
  box.appendChild(grid);
  if (!sad && !plain) throwPaper(box);
}

function throwPaper(box) {
  if (document.documentElement.dataset.animate === 'off' || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  const paper = el('div', 'paper');
  paper.setAttribute('aria-hidden', 'true');
  for (let i = 0; i < 28; i++) {
    const bit = el('i');
    bit.style.cssText = `left:${Math.random() * 100}%;background:${HUES[i % HUES.length][0]};animation-delay:${Math.random() * .35}s;--sway:${Math.random() * 120 - 60}px;--turn:${Math.random() * 900 - 450}deg`;
    paper.appendChild(bit);
  }
  box.appendChild(paper);
  setTimeout(() => paper.remove(), 2600);
}

/** Days in a row, as a tile — or, with none yet, how far today has got. */
function daysTile() {
  const { run } = dailyRun(App.daily.days);
  const data = pathData();
  return run ? [run, run === 1 ? 'day' : 'days in a row'] : [`${data.days[dayKey()]?.xp ?? 0}/${data.goal}`, 'today’s goal'];
}

const FLAME = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2c1 4 6 6 6 12a6 6 0 0 1-12 0c0-3 2-4 2-7 2 1 3 2 3 4 2-2 2-5 1-9z"/></svg>';
/** At the top of every screen: the days in a row, and today's XP once there is any. */
function renderTopStats() {
  const box = $('topStats');
  if (!App.ready) return;
  const { run, today } = dailyRun(App.daily.days);
  const xp = pathData().days[dayKey()]?.xp ?? 0;
  box.innerHTML = !run ? '' : `<span class="run${today === 'done' ? ' lit' : ''}">${FLAME}<b>${run}</b><span class="sr"> ${run === 1 ? 'day' : 'days'} in a row</span></span>`;
  box.innerHTML += `${xp ? `<span class="xp"><b>${xp}</b> XP</span>` : ''}`;
}
