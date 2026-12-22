// ── openings, step by step: the screen ─────────────────────────────────────
//
// src/opening-path.js decides what is asked and when it is asked again. This
// puts it on a board. Three views inside Openings:
//
//   the panel at the top — the opening being learnt, what is due for
//                          practice, and today's XP
//   the map              — the opening as a pawn's walk, a square a lesson
//   a lesson             — one thing at a time, on one board
//
// A MOVE IS ALWAYS PLAYED, never only read. A move being taught is drawn as
// an arrow and you play it; later the arrow is not there.
//
// THE BOARD CARRIES ON WHERE IT CAN. When the next question is the next move
// of the same line, their reply is simply played; only a question from
// somewhere else sets the board up again.

const Path = {
  view: null,
  where: null,       // null | 'map' | 'lesson'
  opening: null,     // the opening on the map
  lesson: null,      // the lesson, or { kind: 'practice' }
  run: null,
  ready: false,      // the board is taking an answer
  settled: false,    // the item on the board has been answered
  tries: 0,
  pool: [],          // the shuffle: what there is to ask, and what was asked lately
  recent: [],
  back: null,        // where a trap was opened from: 'map' | 'traps'
  skip: null,        // ends the watching, while a model game is being played through
  turn: 0,           // which item a late timer belongs to
};

const PATH_REPLY_MS = 420;
const PATH_ON_MS = 650;
/** A model game being watched: how long each move is left. */
const PATH_WATCH_MS = 550;

const pathData = () => (App.openings.path ??= openingPathData(null));
const pathOpening = (id) => OPENINGS.find((o) => o.id === id) ?? null;

// ── the panel on Openings ──────────────────────────────────────────────────

function renderPathHome() {
  const box = $('pathHome');
  const data = pathData();
  box.innerHTML = '';
  const opening = pathOpening(data.current);
  paintHue(box, opening ? openingHue(opening) : 0);
  const due = pathDue(data, OPENINGS).length;
  const button = (text, go, primary = false, id = null) => {
    const b = el('button', 'btn' + (primary ? ' primary' : ''), text);
    b.type = 'button';
    if (id) b.id = id;
    b.addEventListener('click', go);
    return b;
  };
  const row = el('div', 'row');

  if (!opening) {
    box.appendChild(el('h2', null, 'Learn an opening step by step'));
    box.appendChild(el('p', 'note', 'Pick an opening and take it a few minutes at a time: three or four moves, why they are played, then from memory.'));
    if ($('openingStarters').hidden) row.appendChild(button('Start with the Italian Game', () => openPath(pathOpening('italian-game')), true));
  } else {
    const { done, of, next } = pathProgress(data, opening);
    box.appendChild(el('p', 'task-kind', `You are learning · ${done} of ${of}`));
    box.appendChild(el('h2', null, opening.name));
    const bar = el('div', 'progress'), fill = el('span');
    fill.style.width = `${Math.round((done / of) * 100)}%`;
    bar.appendChild(fill);
    box.appendChild(bar);
    box.appendChild(el('p', 'note', next ? `Next: ${next.title}.` : 'Every lesson is done. Practice keeps it, and another opening is there when you want one.'));
    if (next) row.appendChild(button(done ? 'Continue' : 'Start', () => startPathLesson(opening, next), true, 'pathContinue'));
    row.appendChild(button('See the path', () => openPath(opening)));
  }
  // OFFERED FOR WHAT IS DUE, from every opening begun and not only this one.
  if (due) row.appendChild(button(`Practice ${due} ${due === 1 ? 'move' : 'moves'}`, startPathPractice, false, 'pathPractise'));
  const met = OPENING_TRAPS.filter((t) => data.moves[trapKey(t)]).length;
  row.appendChild(button(met ? `Traps · ${met} of ${OPENING_TRAPS.length}` : 'Traps', openTraps, false, 'pathTraps'));
  // Not before there is something to shuffle: five of the same few is a drill.
  if (Object.keys(data.moves).length >= 5) row.appendChild(button('Shuffle everything', startShuffle, false, 'pathShuffle'));
  box.appendChild(row);
  row.classList.add('chunky');
  if (data.shuffle.asked) box.appendChild(el('p', 'note', `Shuffle: ${data.shuffle.right} of ${data.shuffle.asked} right so far, ${data.shuffle.best} in a row at best.`));
  if (data.xp) box.appendChild(pathDayLine());
}

/** Today's XP against the goal, the run of days, and the goal itself. */
function pathDayLine() {
  const data = pathData();
  const line = el('div', 'path-day');
  const xp = data.days[dayKey()]?.xp ?? 0;
  const { run } = dailyRun(App.daily.days);
  const today = el('span');
  today.innerHTML = `Today <b>${xp} of ${data.goal} XP</b>`;
  line.appendChild(today);
  if (run > 0) {
    const days = el('span');
    days.innerHTML = `<b>${run}</b> ${run === 1 ? 'day' : 'days running'}`;
    line.appendChild(days);
  }
  const label = el('label');
  label.appendChild(document.createTextNode('Daily goal '));
  const pick = el('select');
  pick.id = 'pathGoal';
  for (const goal of PATH_GOALS) {
    const o = el('option', null, `${goal} XP`);
    o.value = goal;
    o.selected = goal === data.goal;
    pick.appendChild(o);
  }
  pick.addEventListener('change', () => {
    data.goal = Number(pick.value);
    // A lower goal may already have been met today; a higher one takes nothing back.
    if (xp && pathEarn(data, 0).done) markPractised('openings');
    Store.set('openings', App.openings);
    renderPathHome();
  });
  label.appendChild(pick);
  line.appendChild(label);
  return line;
}

/** The row on Today for the opening being learnt: its next lesson, or the moves due. */
function pathTodayRow() {
  const data = pathData();
  const opening = pathOpening(data?.current);
  if (!opening) return null;
  const { done, of, next } = pathProgress(data, opening);
  const due = pathDue(data, OPENINGS).length;
  if (!next && !due) return null;
  // What was learnt comes before anything new, once there is enough of it.
  const practice = due && (!next || due >= 6);
  return {
    kind: 'Opening, step by step',
    hue: openingHue(opening),
    title: practice ? `${due} opening ${due === 1 ? 'move' : 'moves'} to practice` : `${esc(opening.name)}: ${esc(next.title)}`,
    note: practice ? 'Moves you have learnt, asked again as they start to fade.' : `${done} of ${of} lessons done.`,
    action: practice ? 'Practice' : 'Continue',
    go: () => { show('openings'); if (practice) startPathPractice(); else startPathLesson(opening, next); },
  };
}

// ── which view is up ───────────────────────────────────────────────────────

/** Put away the map and the lesson, whatever is going on in them. */
function hidePath() {
  Path.where = null;
  Path.run = null;
  Path.lesson = null;
  Path.ready = false;
  Path.skip = null;
  Path.turn++;
  $('pathMap').hidden = true;
  $('trapList').hidden = true;
  $('pathLesson').hidden = true;
  syncLessonScreen();
}

function showPathView(where) {
  if (Openings.current) closeOpening();
  hidePath();
  Path.where = where;
  $('openingBrowse').hidden = true;
  $('openingStudy').hidden = true;
  $({ map: 'pathMap', traps: 'trapList', lesson: 'pathLesson' }[where]).hidden = false;
  $('pathLesson').classList.remove('finished', 'keep-board');
  $('pathDone').hidden = true;
  syncLessonScreen();
  window.scrollTo?.({ top: 0 });
}

function closePath() {
  hidePath();
  $('openingBrowse').hidden = false;
  renderOpenings();
}

// ── the map ────────────────────────────────────────────────────────────────

/** Open an opening's path, and make it the one being learnt. */
function openPath(opening) {
  if (pathData().current !== opening.id) {
    pathData().current = opening.id;
    Store.set('openings', App.openings);
  }
  Path.opening = opening;
  showPathView('map');
  const { lessons, done, of, next } = pathProgress(pathData(), opening);
  const white = opening.side === 'white';
  $('pathName').textContent = opening.name;
  $('pathSide').textContent = `You play ${white ? 'White' : 'Black'}`;
  $('pathSaid').textContent = next
    ? `${of} short lessons, a square at a time. ${done ? `${done} done. ` : ''}Your pawn queens on the last one.`
    : 'Your pawn has queened: every lesson is done. Any of them can be taken again.';
  $('pathStart').hidden = !next;
  if (next) {
    $('pathStart').textContent = done ? 'Continue' : 'Start';
    $('pathStart').onclick = () => startPathLesson(opening, next);
  }
  $('pathWalk').onclick = () => startOpening(opening, 'learn');

  $('pathMapFill').style.width = `${Math.round((done / of) * 100)}%`;
  $('pathMapCount').textContent = `${done} of ${of}`;
  $('pathMini').replaceChildren(miniBoard(lineFen(opening), white));
  paintHue($('pathMap'), openingHue(opening));
  $('pathPlan').textContent = opening.plan;

  // The pawn stands on the next step, and the queen waits at the end — and is
  // what it has become when all is done.
  renderTrail($('pathSquares'), lessons.map((lesson) => {
    const had = pathData().done[lesson.id];
    const isNext = next?.id === lesson.id;
    return {
      name: lesson.kind === 'branch' ? `If they play: ${lesson.title}` : lesson.title,
      sub: had ? (lesson.kind === 'mixed' ? 'Passed' : `${had.right} of ${had.of} first time`)
        : { learn: 'New moves', line: 'A test', branch: 'New moves', mixed: 'A test, with three misses allowed' }[lesson.kind],
      glyph: isNext ? '♟' : { learn: '♞', line: '♜', branch: '♝', mixed: '♛' }[lesson.kind],
      done: Boolean(had), next: isNext, flag: done ? 'Next' : 'Start here',
      data: { lesson: lesson.id }, go: () => startPathLesson(opening, lesson),
    };
  }));
  const deeper = deeperLessons(opening);
  $('pathMapDeeper').hidden = !deeper.length;
  renderTrail($('pathMapDeeperRows'), deeper.map((lesson) => {
    const had = pathData().done[lesson.id];
    return {
      name: lesson.title, sub: had ? `${had.right} of ${had.of} first time` : inTen(lesson.share), glyph: '♝',
      done: Boolean(had), data: { lesson: lesson.id }, go: () => startPathLesson(opening, lesson),
    };
  }));
  const traps = OPENING_TRAPS.filter((t) => t.opening === opening.id);
  $('pathMapTraps').hidden = !traps.length;
  renderTrapRows($('pathMapTrapRows'), traps, 'map');
  renderAfterRows(opening);
}

/** A share of games as a person would say it. */
const inTen = (share) => (share >= 0.15 ? `${Math.round(share * 10)} in 10 play this` : `1 in ${Math.round(1 / share)} play this`);

// ── after the lessons: the plan, a game, and playing it ────────────────────

function renderAfterRows(opening) {
  const steps = [];
  const add = (id, name, sub, had, go, glyph) => steps.push({ name, sub, glyph, done: Boolean(had), data: { after: id }, go });
  const { done } = pathData();
  if (OPENING_PLANS[opening.id]) add('plan', 'What now?', 'The plan once the opening is over', done[`${opening.id}/plan`], () => startAfter(opening, { id: `${opening.id}/plan`, kind: 'plan', title: 'What now?' }, planItems(opening)), '♚');
  const game = modelGame(opening);
  if (game) add('game', 'A game won with it', `${gameWords(game)} · ${game.keys.length} moves to find`, done[`${opening.id}/game`], () => startAfter(opening, { id: `${opening.id}/game`, kind: 'game', game, title: 'A game' }, gameItems(game)), '♛');
  add('play', 'Play it against the computer', 'A real game that starts here', false, () => playOpening(opening), '♜');
  renderTrail($('pathMapAfterRows'), steps);
}

/** "Psyk – Anand": surnames, as a game is spoken of. */
const gameWords = (game) => [game.white, game.black].map((n) => n.split(',')[0]).join(' – ');

function startAfter(opening, lesson, items) {
  showPathView('lesson');
  Path.back = 'map';
  Path.opening = opening;
  Path.lesson = lesson;
  Path.run = pathRun(items);
  askPathItem();
}

/** A place your own games keep going wrong, as a lesson. */
function startFix(row) {
  const opening = pathOpening(row.openingId);
  const items = opening && fixItems(row, opening);
  if (!items) return;
  startAfter(opening, { kind: 'fix', row, title: 'From your own games' }, items);
  Path.back = 'home';
}

/** Put a game on Play in which the computer goes into this opening. */
function playOpening(opening) {
  if (!confirmAbandon('Playing this opening')) return;
  Play.opening = opening.id;
  Play.myColour = opening.side === 'white' ? WHITE : BLACK;
  $('asWhite').classList.toggle('primary', Play.myColour === WHITE);
  $('asBlack').classList.toggle('primary', Play.myColour === BLACK);
  closePath();
  setPlayStage('game');
  show('play');
  newPlayGame();
}

/** The computer's move while the game is still in the opening being practiced. */
function playOpeningReply() {
  const map = playOpeningMap();
  const uci = map && openingReply(map, Play.view.board.fen());
  return uci ? { uci, opening: true } : null;
}

const playOpeningMaps = new Map();
function playOpeningMap() {
  const id = Play.game?.opening;
  if (!id) return null;
  if (!playOpeningMaps.has(id)) playOpeningMaps.set(id, openingMap(pathOpening(id)));
  return playOpeningMaps.get(id);
}

/** The other side of the board is another repertoire. */
function dropPlayOpening(colour) {
  if (Play.opening && (pathOpening(Play.opening).side === 'white') !== (colour === WHITE)) Play.opening = null;
}

/** The line on Play that says how the game stands against the opening. */
function renderPlayOpening() {
  const box = $('playOpening');
  const map = playOpeningMap();
  box.hidden = !map;
  if (!map) return;
  const name = pathOpening(Play.game.opening).name;
  const at = openingStanding(map, Play.moves.map((m) => m.uci), Play.myColour === WHITE);
  const move = `${Math.floor(at.ply / 2) + 1}${at.ply % 2 ? '…' : '.'}`;
  $('playOpeningText').textContent = at.state === 'in' ? `${name}: still in the opening.`
    : at.state === 'left' ? `You left the ${name} at ${move} ${at.played}: it plays ${at.book.join(' or ')}.${Play.over ? '' : ' Take it back, or play on.'}`
      : `${name}: the opening is over, and the game is yours. ${OPENING_PLANS[Play.game.opening]?.aim ?? ''}`;
}

// ── traps ──────────────────────────────────────────────────────────────────

/** Every trap, under the opening it belongs to. */
function openTraps() {
  showPathView('traps');
  const box = $('trapGroups');
  box.innerHTML = '';
  for (const opening of OPENINGS) {
    const traps = OPENING_TRAPS.filter((t) => t.opening === opening.id);
    if (!traps.length) continue;
    const panel = el('div', 'stage');
    paintHue(panel, openingHue(opening));
    panel.appendChild(el('h3', null, opening.name));
    const rows = el('div', 'lessons');
    renderTrapRows(rows, traps, 'traps');
    panel.appendChild(rows);
    box.appendChild(panel);
  }
}

function renderTrapRows(box, traps, back) {
  renderTrail(box, traps.map((trap) => ({
    name: trap.name, sub: trap.kind === 'punish' ? 'Their mistake: punish it' : 'Your mistake: avoid it', glyph: trap.kind === 'punish' ? '♞' : '♟',
    done: Boolean(pathData().moves[trapKey(trap)]), data: { trap: trap.id }, go: () => startTrap(trap, back),
  })));
}

function startTrap(trap, back) {
  showPathView('lesson');
  Path.back = back;
  Path.opening = pathOpening(trap.opening);
  Path.lesson = { kind: 'trap', trap, title: trap.name };
  Path.run = pathRun(trapItems(trap));
  askPathItem();
}

// ── the shuffle ────────────────────────────────────────────────────────────

/** Anything learnt, in any order, until you stop. Every answer is kept when it is given. */
function startShuffle() {
  showPathView('lesson');
  Path.pool = shufflePool(pathData(), OPENINGS);
  Path.recent = [];
  Path.lesson = { kind: 'shuffle', title: 'Shuffle' };
  Path.run = pathRun([], { endless: true });
  dealShuffle();
}

function dealShuffle() {
  const node = shuffleNext(pathData(), Path.pool, Path.recent);
  if (!node) { closePath(); return; }
  Path.recent = [...Path.recent, node.key].slice(-Math.min(8, Math.floor(Path.pool.length / 2)));
  Path.run.queue.push({ type: 'play', node });
  askPathItem();
}

// ── a lesson ───────────────────────────────────────────────────────────────

function startPathLesson(opening, lesson) {
  pathData().current = opening.id;
  showPathView('lesson');
  Path.opening = opening;
  Path.lesson = lesson;
  Path.run = pathRun(pathItems(opening, lesson), { lives: lesson.kind === 'mixed' ? PATH_LIVES : null });
  askPathItem();
}

/** The moves that are due, whichever openings they are from. */
function startPathPractice() {
  const due = pathDue(pathData(), OPENINGS);
  if (!due.length) return;
  showPathView('lesson');
  Path.lesson = { kind: 'practice', title: 'Practice' };
  Path.run = pathRun(due.map((node) => ({ type: 'play', node })));
  askPathItem();
}

function renderPathTop() {
  const shuffling = Path.lesson.kind === 'shuffle';
  $('pathBar').hidden = shuffling;
  $('pathStreak').hidden = !shuffling;
  if (shuffling) {
    const { streak, best } = pathData().shuffle;
    $('pathStreak').innerHTML = `<b>${streak}</b> in a row <span>· best ${best}</span>`;
    $('pathLives').hidden = true;
    return;
  }
  const percent = Math.round(pathShare(Path.run) * 100);
  $('pathFill').style.width = `${percent}%`;
  $('pathBar').setAttribute('aria-valuenow', percent);
  const { lives } = Path.run;
  $('pathLives').hidden = lives === null;
  if (lives !== null) {
    $('pathLives').textContent = '♟\uFE0E'.repeat(Math.max(0, lives));
    $('pathLives').setAttribute('aria-label', `${lives} ${lives === 1 ? 'miss' : 'misses'} left`);
  }
}

function askPathItem() {
  const item = pathItem(Path.run);
  renderPathTop();
  if (!item) { finishPathRun(); return; }
  const turn = ++Path.turn;
  const { node } = item;
  const opening = pathOpening(node.opening);
  const view = Path.view;
  paintHue($('pathLesson'), openingHue(opening));
  Recorded.from = opening.id;
  setDock('pathDock');
  Path.ready = false;
  Path.settled = false;
  Path.tries = 0;
  for (const id of ['pathNext', 'pathHint', 'pathShow']) $(id).hidden = true;
  $('pathOptions').hidden = true;
  $('pathAnswer').textContent = '';
  $('pathAsk').textContent = '';
  $('pathReasons').innerHTML = '';
  $('pathKind').textContent = item.again ? 'Once more' : (node.label ?? { show: 'A new move', why: 'What is it for?', play: 'From memory', spot: 'Spot the trap' }[item.type]);

  const orientation = opening.side === 'white' ? WHITE : BLACK;
  const turned = view.orientation !== orientation;
  view.orientation = orientation;
  view.interactive = false;
  // Reasons are long, so the board gives them room.
  $('pathLesson').classList.toggle('asks', item.type === 'why');

  if (item.type === 'why') {
    // The move is played out on the board, from the position it belongs to.
    view.setFen(item.fen);
    view.arrows = arrowsFor(null, item.uci);
    view.draw();
    $('pathAsk').textContent = item.theirs ? `They leave the line with ${item.san}. What is it about?` : `You play ${item.san}. What is it for?`;
    renderPathOptions(item);
    readAloud(view, beatsOf($('pathAsk').textContent));
    return;
  }

  const take = () => {
    if (Path.turn !== turn) return;
    if (item.type === 'spot') { renderPathOptions(item); readAloud(view, beatsOf($('pathAsk').textContent)); return; }
    Path.ready = true;
    view.interactive = true;
    view.arrows = item.type === 'show' ? arrowsFor(null, node.uci) : [];
    view.marks = [];
    view.refresh();
    if (item.type === 'show') $('pathAnswer').textContent = 'Follow the arrow on the board.';
    if (item.type === 'play') { $('pathHint').hidden = false; $('pathShow').hidden = false; }
    readAloud(view, aloud);
  };
  const reply = () => {
    if (Path.turn !== turn) return;
    const move = moveFromUci(view.board, node.theirUci);
    if (!move || !view.apply(move)) view.setFen(node.fen);
    take();
  };
  // What is said once the board is yours: the question, or what is being taught.
  let aloud = null;
  const from = Path.lesson.kind === 'practice' || Path.lesson.kind === 'shuffle' ? `${opening.name}. ` : '';
  if (item.ask || node.ask) {
    $('pathAsk').textContent = item.ask ?? node.ask;
    if (item.tempts) $('pathReasons').appendChild(el('p', 'note', `Why it tempts: ${item.tempts}`));
  } else if (item.type === 'show') {
    $('pathAsk').textContent = node.theirSan ? `They play ${node.theirSan}. Now play ${node.san}.` : `Play ${node.san}.`;
    // Said in the order it happens: what they have done, and then what you do
    // about it. Of theirs only the point, or the lesson waits on it.
    const played = new Board(node.fen);
    played.make(moveFromUci(played, node.uci));
    const mine = aloudText('p', 'idea', node.idea, { fen: node.fen, after: played.fen() });
    $('pathReasons').appendChild(mine.node);
    aloud = [];
    if (node.theirSan) aloud.push(...beatsOf(`They play ${node.theirSan}.`));
    if (node.theirSan && node.theirIdea) {
      const theirs = aloudText('p', 'note', node.theirIdea, { fen: node.fen }, `Their ${node.theirSan}: `);
      $('pathReasons').appendChild(theirs.node);
      aloud.push(...theirs.beats.slice(0, 1));
    }
    aloud.push(...beatsOf(`${node.theirSan ? 'Now you play' : 'You play'} ${node.san}.`), ...mine.beats);
  } else {
    $('pathAsk').textContent = `${from}${node.theirSan ? `They play ${node.theirSan}. ` : ''}What do you play?`;
  }
  aloud ??= beatsOf($('pathAsk').textContent);

  if (!node.before) {
    if (turned || view.board.fen() !== node.fen) view.setFen(node.fen);
    take();
    return;
  }
  // A GAME IS WATCHED between its questions, a move at a time, with a way to skip.
  if (node.lead?.length && !item.again) {
    $('pathAsk').textContent = Path.run.at ? 'The game goes on…' : `${Path.lesson.game.white} – ${Path.lesson.game.black}, ${Path.lesson.game.event}. Watch, and find the moves that won it.`;
    if (view.board.fen() !== node.leadFrom) view.setFen(node.leadFrom); else { view.arrows = []; view.refresh(); }
    $('pathNext').hidden = false;
    $('pathNext').textContent = 'Skip to the question';
    let i = 0;
    const then = () => {
      Path.skip = null;
      $('pathNext').hidden = true;
      $('pathAsk').textContent = node.ask;
      if (view.board.fen() !== node.before) view.setFen(node.before);
      setTimeout(reply, PATH_REPLY_MS);
    };
    Path.skip = () => { i = Infinity; then(); };
    const step = () => {
      if (Path.turn !== turn || i === Infinity) return;
      if (i >= node.lead.length) { then(); return; }
      const move = moveFromUci(view.board, node.lead[i++]);
      if (!move || !view.apply(move)) { then(); return; }
      setTimeout(step, PATH_WATCH_MS);
    };
    setTimeout(step, PATH_WATCH_MS);
    return;
  }
  if (view.board.fen() !== node.before) view.setFen(node.before); else { view.arrows = []; view.marks = []; view.refresh(); }
  setTimeout(reply, PATH_REPLY_MS);
}

function renderPathOptions(item) {
  const box = $('pathOptions');
  box.innerHTML = '';
  box.hidden = false;
  box.classList.toggle('short', item.type === 'spot');
  for (const option of item.options) {
    const b = el('button', 'btn', option);
    b.type = 'button';
    b.addEventListener('click', () => {
      if (Path.settled) return;
      if (option !== item.answer) {
        missPathItem();
        b.classList.add('wrong');
        b.disabled = true;
        $('pathAnswer').textContent = item.type === 'spot' ? `No, ${option} is a good move here.` : 'No, that is a different move. Look at what this one touches.';
        Sound.bad();
  setDock('pathDock', 'bad');
        return;
      }
      b.classList.add('right');
      b.scrollIntoView?.({ block: 'nearest', behavior: 'smooth' });
      for (const other of box.children) other.disabled = true;
      // The rest of the reason, where the option was only the start of it.
      if (item.type === 'spot') { settlePathItem(`Yes, ${option} loses. See how.`); return; }
      settlePathItem(item.idea.length > item.answer.length ? `Yes. ${item.idea.slice(item.answer.length).trim()}` : 'Yes.');
    });
    box.appendChild(b);
  }
}

function onPathMove({ move, san, uci }) {
  const item = Path.run && pathItem(Path.run);
  if (!item || !Path.ready || Path.settled) return;
  const { node } = item;
  if ((node.accept ?? [node.uci]).includes(uci)) {
    const first = !Path.run.missed && !item.again;
    Path.ready = false;
    Path.view.arrows = [];
    Path.view.marks = [];
    Path.view.interactive = false;
    Path.view.apply(move);
    // A trap's card is for the whole of it, and is set when the lesson ends.
    if (Path.lesson.kind === 'shuffle') {
      if (first) {
        shuffleAnswer(pathData(), node.key, true, dayStamp());
        if (pathEarn(pathData(), 1).done) markPractised('openings');
        renderPathTop();
        Store.set('openings', App.openings);
      }
    } else if (item.type === 'play' && !item.again && Path.lesson.kind !== 'trap' && node.key) pathRemember(pathData(), node.key, first, dayStamp());
    // GOING WELL IS QUICK: a move remembered needs no button to go on. One
    // that was missed stops, with its reason, until it has been read.
    if (first && node.pause) { settlePathItem(`Yes, ${san}. ${node.idea}`); return; }
    if (item.type === 'show' || first) { settlePathItem(item.type === 'show' ? '' : `Yes, ${san}.`, { on: true }); return; }
    settlePathItem(Path.run.missed ? `${san}. ${node.idea}` : `Yes, ${san}.`);
    return;
  }

  Path.view.refresh();
  if (item.type === 'show') { $('pathAnswer').textContent = `This one is ${node.san}: follow the arrow.`; return; }
  if (!node.trap && !node.game && pathAlsoRight(pathOpening(node.opening), node, san)) {
    $('pathAnswer').textContent = `${san} is right too — you play it here in another line. This one goes on with something else.`;
    return;
  }
  Path.tries++;
  missPathItem();
  renderPathTop();
  Sound.bad();
  setDock('pathDock', 'bad');
  if (Path.tries >= 2) { showPathMove(); return; }
  if (node.tempt === san) {
    $('pathAnswer').textContent = `${san} is what you have been playing. One more try.`;
    return;
  }
  if (node.trap && san === OPENING_TRAPS.find((t) => t.id === node.trap).tempt) {
    $('pathAnswer').textContent = `${san} is the trap. One more try.`;
    return;
  }
  const danger = moveDanger(node.fen, uci);
  $('pathAnswer').textContent = `Not ${san}.${danger ? ` ${dangerWords(danger, san)}` : (node.trap || node.game ? ' There is better.' : ' It is not a move of this line.')} One more try.`;
  readAloud(Path.view, beatsOf($('pathAnswer').textContent));
}

/** The item on the board was missed. In the shuffle that is kept at once, so that stopping there does not lose it. */
function missPathItem() {
  const already = Path.run.missed;
  pathMiss(Path.run);
  if (already || Path.lesson.kind !== 'shuffle') return;
  shuffleAnswer(pathData(), pathItem(Path.run).node.key, false, dayStamp());
  Store.set('openings', App.openings);
}

/** Which piece moves, ringed. A hint is a miss, as it is everywhere else. */
function pathHint() {
  const item = Path.run && pathItem(Path.run);
  if (!item || !Path.ready) return;
  missPathItem();
  renderPathTop();
  Path.view.marks = [nameToSquare(item.node.uci.slice(0, 2))];
  Path.view.draw();
  $('pathHint').hidden = true;
  $('pathAnswer').textContent = `It is your ${EXPLAIN_NAME[typeOf(Path.view.board.squares[Path.view.marks[0]])]} that moves.`;
}

/** Draw the move, and have it played. */
function showPathMove() {
  const item = Path.run && pathItem(Path.run);
  if (!item || !Path.ready) return;
  missPathItem();
  renderPathTop();
  Path.view.marks = [];
  Path.view.arrows = arrowsFor(null, item.node.uci);
  Path.view.refresh();
  $('pathHint').hidden = true;
  $('pathShow').hidden = true;
  $('pathAnswer').textContent = `The move is ${item.node.san}. Play it.`;
}

/** Answered: say so, and go on — by itself with `on`, or when Next is pressed. */
function settlePathItem(words, { on = false } = {}) {
  Path.settled = true;
  $('pathAnswer').textContent = words || 'Good.';
  setDock('pathDock', Path.run.missed ? '' : 'good');
  $('pathHint').hidden = true;
  $('pathShow').hidden = true;
  const turn = Path.turn;
  // The reason picked is said in full: it was only one of three until now.
  const picked = pathItem(Path.run)?.type === 'why' ? `Yes. ${pathItem(Path.run).idea}` : words;
  if (on) Speech.stop(); else readAloud(Path.view, beatsOf(picked, { fen: Path.view.board.fen() }));
  if (on) {
    setTimeout(() => { if (Path.turn === turn) nextPathItem(); }, PATH_ON_MS);
    return;
  }
  Sound.good();
  $('pathNext').hidden = false;
  $('pathNext').textContent = 'Next';
}

function nextPathItem() {
  if (!Path.run) return;
  if (Path.skip) { Path.skip(); return; }
  if (!pathItem(Path.run)) { leavePathLesson(); return; }
  if (!Path.settled) return;
  pathNext(Path.run);
  if (Path.lesson.kind === 'shuffle') { dealShuffle(); return; }
  askPathItem();
}

async function finishPathRun() {
  const { run, lesson, opening } = Path;
  const data = pathData();
  Path.turn++;
  Path.ready = false;
  Path.view.interactive = false;
  Path.view.marks = [];
  Path.view.arrows = [];
  Path.view.refresh();
  for (const id of ['pathHint', 'pathShow', 'pathOptions']) $(id).hidden = true;
  $('pathFill').style.width = run.out ? $('pathFill').style.width : '100%';

  const xp = pathWorth(lesson.kind, run);
  const queened = !run.out && lesson.id && !data.done[lesson.id] && pathProgress(data, opening).done === pathProgress(data, opening).of - 1;
  const was = Boolean(data.days[dayKey()]?.done);
  if (!run.out && lesson.id) {
    const had = data.done[lesson.id];
    // The best of the times it has been done: taking a lesson again is practice, not a risk.
    const better = !had || run.right / run.of >= had.right / had.of;
    data.done[lesson.id] = { at: Date.now(), right: better ? run.right : had.right, of: better ? run.of : had.of, times: (had?.times ?? 0) + 1 };
  }
  // THE WHOLE LINE FROM MEMORY IS THE SAME TEST as "Test me", and goes on the
  // same card, so Today does not ask tomorrow for what was shown today.
  if (lesson.kind === 'line') scoreOpeningRun(openingCardKey(opening), run.right === run.of);
  if (lesson.kind === 'trap') pathRemember(data, trapKey(lesson.trap), run.right === run.of, dayStamp());
  if (lesson.kind === 'fix') { data.fixed[lesson.row.key] = { at: Date.now() }; }
  if (xp && pathEarn(data, xp).done) markPractised('openings');

  const day = data.days[dayKey()] ?? { xp: 0 };
  $('pathKind').textContent = run.out ? 'Not this time' : 'Done';
  $('pathReasons').innerHTML = '';
  $('pathAsk').textContent = run.out
    ? 'That was the third miss. The moves you missed will come up in practice; have another go when they have.'
    : (queened ? `Your pawn has queened. You know the ${opening.name}: the line, and what to do when they leave it.`
      : `${lesson.trap ? `${lesson.trap.name}. ` : ''}${run.right} of ${run.of} right first time.`);
  if (lesson.kind === 'plan') $('pathReasons').appendChild(el('p', 'idea', `The plan, in a sentence: ${OPENING_PLANS[opening.id].aim}`));
  if (lesson.game) $('pathReasons').appendChild(gameCredit(lesson.game));
  if (lesson.kind === 'fix') $('pathReasons').appendChild(el('p', 'note', 'Play some games. The report on Openings will say whether you still leave the line here.'));
  if (lesson.trap) $('pathReasons').appendChild(el('p', 'idea', lesson.trap.why));
  $('pathAnswer').textContent = run.out ? '' : `+${xp} XP. ${day.xp} of ${data.goal} today${day.done && !was ? ' — that is your goal for the day' : ''}.${
    ['learn', 'branch', 'deeper', 'plan'].includes(lesson.kind) ? ' These moves come back tomorrow, and then less and less often.' : ''}`;
  readAloud(Path.view, beatsOf([$('pathAsk').textContent, ...[...$('pathReasons').querySelectorAll('.idea')].map((p) => p.textContent)].join(' ')));
  $('pathLesson').classList.add('finished');
  // A trap ends on the position it is about, so that board stays.
  $('pathLesson').classList.toggle('keep-board', lesson.kind === 'trap');
  // The tiles already say how many were right: the bubble is for when there is more to say.
  $('pathLesson').classList.toggle('says', run.out || queened || lesson.kind === 'trap');
  renderFinish($('pathDone'), {
    title: run.out ? 'Not this time' : (queened ? 'Your pawn has queened' : { practice: 'Practice done', trap: 'Trap learnt', game: 'Game won', fix: 'Put right' }[lesson.kind] ?? 'Lesson complete'),
    glyph: run.out ? '♟' : (queened ? '♛' : '♞'), sad: run.out, plain: lesson.kind === 'trap',
    tiles: [[run.out ? 0 : `+${xp}`, 'XP'], [`${run.right}/${run.of}`, 'first time'], daysTile()],
  });
  renderTopStats();
  $('pathNext').hidden = false;
  $('pathNext').textContent = ['practice', 'fix'].includes(lesson.kind) ? 'Done' : (lesson.kind === 'trap' && Path.back === 'traps' ? 'Back to the traps' : 'Back to the path');
  $('pathNext').focus({ preventScroll: true });
  if (run.out) Sound.bad(); else Sound.good();
  setDock('pathDock', run.out ? '' : 'good');
  await Store.set('openings', App.openings);
}

/** Whose game it was and where it is from: what its licence asks for, and what anybody would want to know. */
function gameCredit(game) {
  const p = el('p', 'note', `${game.white} (${game.elo[0]}) – ${game.black} (${game.elo[1]}), ${game.event}${game.event.includes(game.date.slice(0, 4)) ? '' : `, ${game.date.slice(0, 4)}`}. From the Lichess broadcasts, CC BY-SA 4.0: `);
  // The app on a phone has no way out to a browser, so there the address is only text.
  const link = el(IN_ANDROID_APP ? 'span' : 'a', null, game.url.replace('https://', ''));
  if (!IN_ANDROID_APP) { link.href = game.url; link.target = '_blank'; link.rel = 'noopener'; }
  link.style.overflowWrap = 'anywhere';
  p.appendChild(link);
  return p;
}

function leavePathLesson() {
  // What was remembered or missed on the way is kept, finished or not.
  Store.set('openings', App.openings);
  const { lesson, opening } = Path;
  if (['practice', 'shuffle', 'fix'].includes(lesson?.kind) || !opening) closePath();
  else if (lesson?.kind === 'trap' && Path.back === 'traps') openTraps();
  else openPath(opening);
}

function setupPath() {
  $('pathMapClose').addEventListener('click', closePath);
  $('trapsClose').addEventListener('click', closePath);
  $('playOpeningStop').addEventListener('click', () => { Play.opening = null; if (Play.game) Play.game.opening = null; renderPlayStatus(); });
  $('pathLeave').addEventListener('click', leavePathLesson);
  $('pathNext').addEventListener('click', nextPathItem);
  $('pathHint').addEventListener('click', pathHint);
  $('pathShow').addEventListener('click', showPathMove);
}
