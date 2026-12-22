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

const PHONE = window.matchMedia?.('(max-width: 859px)') ?? { matches: false };
const onPhone = () => PHONE.matches;

/**
 * What else has the whole of a phone while it is going on: whether it is, how
 * to leave it, and how far through it is or what to call it. A WIDE SCREEN
 * KEEPS ITS MENUS, there being room for both.
 */
const FOCUS = {
  play: { on: () => Play.stage !== 'setup', leave: () => setPlayStage('setup'), name: () => opponentName(Play.game.band) },
  puzzles: { on: () => Boolean(Puzzles.current), leave: () => { Puzzles.current = null; renderPuzzles(); }, name: () => 'Puzzles' },
  weak: { on: () => Boolean(Weak.current), leave: () => stopWeakSet(), share: () => Weak.set.at / Weak.set.slots.length },
  drills: { on: () => Boolean(Drill.current), leave: () => { Drill.current = null; renderDrills(); }, name: () => 'Drills' },
  endgames: { on: () => Boolean(Endgames.current), leave: () => closeEndgame(), name: () => 'Endgames' },
  storm: { on: () => Storm.running, leave: () => stopStorm(), name: () => 'Against the clock' },
  vision: { on: () => Vision.running, leave: () => stopVision(), name: () => 'Board vision' },
  watch: { on: () => !$('watchStage').hidden, leave: () => closeWatch(), name: () => Watch.title ?? '' },
};

/** Called whenever a lesson opens or closes, and whenever the section changes. */
function syncLessonScreen() {
  const lesson = (App.section === 'openings' && Path.where === 'lesson') || (App.section === 'course' && Boolean(Course.mode));
  const focus = App.ready && FOCUS[App.section]?.on() ? FOCUS[App.section] : null;
  const body = document.body.classList;
  if (!lesson) Speech.stop();
  body.toggle('lesson-on', lesson);
  // It begins at its top, wherever the list it was picked from had got to.
  if (focus && !body.contains('focus-on') && onPhone()) window.scrollTo?.({ top: 0 });
  body.toggle('focus-on', Boolean(focus));
  // Today's session has a bar of its own, with its own way out.
  body.toggle('in-session', Session.running);
  body.toggle('welcome-on', App.ready && App.section === 'today' && welcomeDue());
  if (!focus) return;
  const share = focus.share?.();
  $('focusBar').hidden = share === undefined;
  if (share !== undefined) $('focusFill').style.width = `${Math.round(share * 100)}%`;
  $('focusName').textContent = focus.name?.() ?? '';
}

/**
 * Practice starts and stops in a dozen places, and each of them already shows
 * or hides its board. So that is what is watched, rather than a call to
 * remember in every one.
 */
function setupFocus() {
  const watch = new MutationObserver(syncLessonScreen);
  for (const id of ['puzzleBoardWrap', 'weakBoardWrap', 'drillBoardWrap', 'endgameBoardWrap', 'stormSetup', 'visionSetup', 'watchStage', 'sessionBar']) {
    watch.observe($(id), { attributes: true, attributeFilter: ['hidden'] });
  }
  watch.observe($('weakWhere'), { childList: true });
  $('focusLeave').addEventListener('click', () => { FOCUS[App.section]?.leave(); syncLessonScreen(); window.scrollTo?.({ top: 0 }); });
  document.addEventListener('click', (e) => {
    const to = e.target.closest?.('[data-show]')?.dataset.show;
    if (to) show(to);
  });
  $('playMore').open = !onPhone();
  $('playStart').addEventListener('click', () => {
    if (playUnderWay() && !confirmAbandon('Play')) return;
    setPlayStage('game');
    newPlayGame();
    window.scrollTo?.({ top: 0 });
  });
  $('playResume').addEventListener('click', () => { setPlayStage(Play.over ? 'over' : 'game'); window.scrollTo?.({ top: 0 }); });
  $('playChange').addEventListener('click', () => { setPlayStage('setup'); window.scrollTo?.({ top: 0 }); });
}

// ── Play: choosing, playing, and what it came to ───────────────────────────

/** Whether you have made a move in a game that is not over. */
const playUnderWay = () => !Play.over && Play.moves.length > (Play.myColour === WHITE ? 0 : 1);

/**
 * On a phone a game is chosen first and then begun. Until it is, nothing is
 * running: no clock, and no opponent moving on a board nobody can see.
 */
const playWaiting = () => onPhone() && Play.stage === 'setup';

function setPlayStage(stage) {
  Play.stage = stage;
  $('section-play').dataset.stage = stage;
  $('playResume').hidden = !playUnderWay();
  syncLessonScreen();
}

function renderPlayDone(result, head, body) {
  renderFinish($('playDone'), {
    title: { w: 'You won', l: 'You lost', d: 'A draw' }[result], sub: head === 'You lost' || head === 'You won' ? body : `${head}. ${body}`,
    glyph: { w: '♛', l: '♟', d: '♚' }[result], quiet: result !== 'w',
    tiles: [[Math.ceil(Play.moves.length / 2), Play.moves.length > 2 ? 'moves' : 'move'], [Play.game.band.maia ?? bandLabelFor(Play.game.band.elo), 'opponent'], daysTile()],
  });
  if (result === 'w') Sound.good();
  if (onPhone() && App.section === 'play') window.scrollTo?.({ top: 0 });
}

/** The bar along the bottom: 'good', 'bad' or nothing yet. */
function setDock(id, tone = '') {
  const dock = $(id);
  dock.classList.toggle('good', tone === 'good');
  dock.classList.toggle('bad', tone === 'bad');
}

// ── the finish ─────────────────────────────────────────────────────────────

/** @param tiles [[number, words], …] — `plain` leaves the piece and the paper out. */
function renderFinish(box, { title, sub = '', glyph = '♛', tiles, sad = false, plain = false, quiet = false }) {
  box.innerHTML = '';
  box.hidden = false;
  if (!plain) {
    const piece = el('div', 'finish-piece' + (sad ? ' sad' : ''), glyph + '\uFE0E');
    piece.setAttribute('aria-hidden', 'true');
    box.appendChild(piece);
  }
  box.appendChild(el('h2', null, title));
  if (sub) box.appendChild(el('p', 'finish-sub', sub));
  const grid = el('div', 'finish-tiles');
  for (const [n, words] of tiles) {
    const t = el('div');
    t.appendChild(el('b', String(n).length > 5 ? 'long' : null, String(n)));
    t.appendChild(el('span', null, words));
    grid.appendChild(t);
  }
  box.appendChild(grid);
  if (!sad && !plain && !quiet) throwPaper(box);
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
