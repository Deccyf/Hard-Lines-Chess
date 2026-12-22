// ── Start here: the screen ─────────────────────────────────────────────────
//
// src/course.js holds the lessons and decides what is right. This is the
// page's side of it:
//
//   THE WELCOME. A copy nobody has used yet opens on two questions — do you
//   know how the pieces move, have you played online — and then five puzzles
//   to find a level, or straight into the rules for somebody who has never
//   played. The answers set where the course starts, the level of the Weak
//   spots puzzles and of the opponent on Play, and switch on the helps a new
//   player wants: the warning before a gift, the review after every game, the
//   level that follows your results, plain words.
//
//   THE PATH. Seven stages, each a list of lessons with a tick against the
//   ones done, and the next one to do marked. Nothing is locked: the path says
//   what to do next, it does not stop anybody looking ahead.
//
//   A LESSON. The idea, then each position in turn on one board. A wrong move
//   is told what it did where that can be counted, and the board stays for
//   another go; a hint says what to look for and then which piece; the answer
//   can be asked for. A lesson is done when it has been seen through, and says
//   how many were right first time.

const Course = {
  view: null,
  lesson: null,      // the lesson on the board
  mode: null,        // 'lesson' | 'placement'
  items: [],         // what the lesson asks, in order
  at: 0,
  cur: null,         // { item, missed, hints, over, step, opened }
  turn: 0,           // which item a late timer belongs to
  right: 0,          // right first time, this lesson
  placement: null,   // { level, counted, results, taken } while placing
  after: null,       // the lesson Next goes on to, once a lesson is finished
};

/** How long a reply is left to be seen before the board is yours again. */
const COURSE_REPLY_MS = 450;
/** How many puzzles from the pack the course remembers having shown. */
const COURSE_SEEN_KEEP = 2000;

// ── the welcome, on Today ───────────────────────────────────────────────────

/**
 * Whether this copy is new to somebody: no answers yet, and nothing done in it
 * of ANY kind. The welcome has a phone to itself, so somebody who had only ever
 * practiced openings here would find it standing where Today should be.
 */
function welcomeDue() {
  return Boolean(App.course) && !App.course.profile && !App.history.games.length && !App.reviews.games.length
    && !Object.keys(App.course.lessons).length && copyHoldsNothing();
}

const Welcome = { rules: null, online: null };

function renderWelcome() {
  const box = $('welcome');
  if (!box) return;
  box.hidden = !welcomeDue();
  if (box.hidden) return;
  box.innerHTML = '';
  // ONE QUESTION AT A TIME, and nothing else on a phone until they are answered.
  const at = !Welcome.rules ? 0 : (!Welcome.online ? 1 : 2);
  const top = el('div', 'path-top');
  if (at) {
    const back = el('button', 'lesson-x', '‹');
    back.type = 'button';
    back.setAttribute('aria-label', 'Back to the last question');
    back.addEventListener('click', () => { if (Welcome.online) Welcome.online = null; else Welcome.rules = null; renderWelcome(); });
    top.appendChild(back);
  }
  const bar = el('div', 'progress'), fill = el('span');
  fill.style.width = `${[8, 45, 82][at]}%`;
  bar.appendChild(fill);
  top.appendChild(bar);
  box.appendChild(top);

  const say = (kind, words, note) => {
    const row = el('div', 'say');
    const piece = el('span', 'say-piece', '♟\uFE0E');
    piece.setAttribute('aria-hidden', 'true');
    row.appendChild(piece);
    const bubble = el('div', 'say-words');
    bubble.appendChild(el('p', 'task-kind', kind));
    bubble.appendChild(el('h3', 'say-ask', words));
    if (note) bubble.appendChild(el('p', 'note', note));
    row.appendChild(bubble);
    box.appendChild(row);
  };
  const choices = el('div', 'path-options');
  const choose = (text, go, { id = null, answer = null, primary = false } = {}) => {
    const b = el('button', primary ? 'btn primary' : 'btn', text);
    b.type = 'button';
    if (id) b.id = id;
    if (answer) b.dataset.answer = answer;
    b.addEventListener('click', go);
    choices.appendChild(b);
  };
  const ask = (key, options) => {
    for (const [value, text] of options) choose(text, () => { Welcome[key] = value; renderWelcome(); }, { answer: `${key}:${value}` });
  };
  if (at === 0) {
    say('Welcome', 'Do you know how all the pieces move?', 'Two questions, so the app starts at the right place for you. Nothing leaves this device.');
    ask('rules', [['yes', 'Yes'], ['some', 'Some of them'], ['no', 'Not yet']]);
  } else if (at === 1) {
    say('One more', 'Have you played games before — online or at a board?');
    ask('online', [['yes', 'Yes'], ['no', 'Not really']]);
  } else if (Welcome.rules === 'no') {
    say('Ready', 'Then we start with how the pieces move.', 'One piece at a time, each with a couple of positions to try.');
    choose('Start with the rules', () => finishWelcome({ place: false }), { id: 'welcomeGo', primary: true });
  } else {
    say('Ready', 'Five puzzles to find your level.', 'They get harder when you solve one and easier when you miss. The course, the puzzles and your opponent then start from there.');
    choose('Find my level', () => finishWelcome({ place: true }), { id: 'welcomeGo', primary: true });
    choose('Skip, start the course', () => finishWelcome({ place: false }), { id: 'welcomeSkip' });
  }
  box.appendChild(choices);

  const links = el('p', 'note welcome-links');
  const link = (text, go, id) => {
    const b = el('button', 'linkish', text);
    b.type = 'button';
    if (id) b.id = id;
    b.addEventListener('click', go);
    links.appendChild(b);
  };
  link('Used it before? Bring your history across', () => $('backupOpen').click());
  link('Look around first', leaveWelcome, 'welcomeLater');
  box.appendChild(links);
}

/** Not now: nothing is switched on or chosen for them, and it is not asked again. */
async function leaveWelcome() {
  App.course.profile = { skipped: true, at: Date.now() };
  // Before the save, which may take a moment in which another tab is tapped.
  show('today');
  await Store.set('course', App.course);
}

/**
 * The answers are in. Keep them, switch on the helps a new player wants, and
 * go to the course — through the placement puzzles when asked for.
 */
async function finishWelcome({ place }) {
  const profile = { rules: Welcome.rules, online: Welcome.online, at: Date.now() };
  App.course.profile = profile;
  App.course.start = courseStartFor(profile, null);
  const p = App.prefs;
  p.warn = true;
  p.autoReview = true;
  p.adapt = true;
  // Plain words for anybody still learning what a point is worth.
  p.plain = profile.rules !== 'yes' || profile.online === 'no';
  PlainWords.on = p.plain;
  // An opponent to begin with: the weakest for somebody new to the rules, a
  // little stronger for somebody who has played. The level then follows the
  // results.
  if (profile.rules === 'no' || profile.online === 'no') setPlayBand(BANDS[profile.rules === 'no' ? 0 : 2]);
  for (const id of ['adaptToggle', 'warnToggle', 'autoReviewToggle']) $(id).checked = true;
  await Store.set('prefs', p);
  await Store.set('course', App.course);
  show('course');
  if (place) startPlacement();
  else { const next = courseNext(App.course); if (next) startLesson(next.id); }
}

// ── the path ────────────────────────────────────────────────────────────────

/** The piece on a lesson's step: the one it is about, or its stage's. */
const COURSE_GLYPHS = {
  rook: '♜', bishop: '♝', queen: '♛', knight: '♞', king: '♚', pawn: '♟', checkmate: '♚', stalemate: '♚', castling: '♜', promotion: '♛', enpassant: '♟',
  notation: '♝', safety: '♜', mates: '♚', 'back-rank': '♜', 'basic-mates': '♛', tactics: '♞', pin: '♝', skewer: '♜', opening: '♟', endgames: '♚',
};

function renderCourse() {
  if (Course.mode) return;  // a lesson is on the board
  syncLessonScreen();
  $('courseHome').hidden = false;
  $('courseLessonWrap').hidden = true;
  const data = App.course;
  const next = courseNext(data);

  const card = $('courseNextCard');
  card.innerHTML = '';
  paintHue(card, next ? stageHue(next.stage) : 0);
  if (next) {
    const stage = COURSE.find((s) => s.id === next.stage);
    card.appendChild(el('p', 'task-kind', `Next · ${stage.title}`));
    card.appendChild(el('h3', null, next.title));
    card.appendChild(el('p', 'note', next.idea));
    const row = el('div', 'row chunky');
    const go = el('button', 'btn primary', 'Start');
    go.id = 'courseStart';
    go.type = 'button';
    go.addEventListener('click', () => startLesson(next.id));
    row.appendChild(go);
    if (!data.placement && Weak.about) {
      const place = el('button', 'btn', 'Find my level first');
      place.type = 'button';
      place.addEventListener('click', startPlacement);
      row.appendChild(place);
    }
    card.appendChild(row);
  } else {
    card.appendChild(el('h3', null, 'The course is done'));
    card.appendChild(el('p', 'note', 'Every lesson has been seen through. From here, play — each game is reviewed when it ends — and the Weak spots puzzles are aimed at what goes wrong in your games.'));
  }
  if (data.placement) {
    const placed = el('p', 'note', `Your placement came to about ${data.placement.level} on the puzzles' scale (${data.placement.results.filter((r) => r.ok).length} of ${data.placement.results.length} solved), so the course started at "${COURSE.find((s) => s.id === data.start)?.title ?? 'the beginning'}". Every stage is open.`);
    placed.id = 'coursePlaced';
    card.appendChild(placed);
  }

  const path = $('coursePath');
  path.innerHTML = '';
  for (const stage of COURSE) {
    const { done, of } = courseStageProgress(data, stage);
    const box = el('div', 'unit' + (next?.stage === stage.id ? ' current' : ''));
    paintHue(box, stageHue(stage.id));
    const head = el('div', 'banner');
    head.appendChild(el('p', 'task-kind', `Stage ${COURSE.indexOf(stage) + 1} · ${done} of ${of}`));
    head.appendChild(el('h3', null, stage.title));
    head.appendChild(el('p', 'note', stage.blurb));
    const bar = el('div', 'progress');
    const fill = el('span');
    fill.style.width = `${Math.round((done / of) * 100)}%`;
    bar.appendChild(fill);
    head.appendChild(bar);
    box.appendChild(head);
    const list = el('ol');
    renderTrail(list, stage.lessons.map((lesson) => {
      const n = (lesson.tasks?.length ?? 0) + (lesson.pack?.count ?? 0);
      const isNext = next?.id === lesson.id;
      return {
        name: lesson.title, sub: n ? `${n} ${n === 1 ? 'position' : 'positions'}` : 'On another screen',
        glyph: COURSE_GLYPHS[lesson.id] ?? COURSE_GLYPHS[stage.id] ?? '♟',
        done: Boolean(data.lessons[lesson.id]?.done), next: isNext, flag: Object.keys(data.lessons).length ? 'Next' : 'Start here',
        data: { lesson: lesson.id }, go: () => startLesson(lesson.id),
      };
    }));
    box.appendChild(list);
    path.appendChild(box);
  }
}

// ── a lesson ────────────────────────────────────────────────────────────────

/** Open a lesson: its idea, and its positions in order. */
async function startLesson(id) {
  const lesson = courseLesson(id);
  if (!lesson) return;
  Course.mode = 'lesson';
  Course.lesson = lesson;
  Course.after = null;
  Course.items = (lesson.tasks ?? []).map((task) => ({ kind: 'task', task }));
  Course.at = 0;
  Course.right = 0;
  Course.cur = null;
  showLessonFrame(lesson);

  if (lesson.pack) {
    $('coursePrompt').textContent = 'Finding the puzzles…';
    try {
      const pack = Weak.pack ?? await loadPuzzlePack();
      Course.items.push(...coursePackItems(pack, lesson.pack));
    } catch (e) {
      if (!Course.items.length && !lesson.link) {
        $('coursePrompt').textContent = '';
        $('courseAnswer').textContent = `This lesson's positions come from the puzzle pack. ${e.message}`;
        return;
      }
    }
  }
  if (Course.lesson !== lesson) return;
  if (!Course.items.length) { showLessonLink(lesson); return; }
  nextCourseItem();
}

/** Up to `count` puzzles with the theme, at or under the lesson's ceiling and near your level. */
function coursePackItems(pack, { theme, max, count }) {
  const seen = new Set(App.course.seen ?? []);
  for (const id of App.weak.done) seen.add(id);
  const around = Math.max(400, Math.min(max - 100, App.weak.level - 150));
  const items = [];
  for (let tries = 0; items.length < count && tries < count * 4; tries++) {
    const index = pickPackPuzzle(pack, { theme, around, taken: seen, reach: 600 });
    if (index < 0) break;
    const puzzle = readPackRow(pack.rows[index], pack.themes);
    seen.add(puzzle?.id ?? packRowId(pack.rows[index]));
    if (!puzzle || puzzle.rating > max) continue;
    const opened = openPackPuzzle(puzzle);
    if (opened) items.push({ kind: 'pack', opened });
  }
  return items;
}

function showLessonFrame(lesson) {
  $('courseHome').hidden = true;
  $('courseLessonWrap').hidden = false;
  const stage = COURSE.find((s) => s.id === lesson.stage);
  paintHue($('courseLessonWrap'), stage ? stageHue(stage.id) : 1);
  $('courseLessonWrap').classList.remove('finished');
  $('courseLessonWrap').classList.toggle('no-board', !lesson.tasks?.length && !lesson.pack && lesson.stage !== undefined);
  $('courseDone').hidden = true;
  $('courseFill').style.width = '0';
  setDock('courseDock');
  syncLessonScreen();
  $('courseStageName').textContent = stage ? stage.title : 'Placement';
  $('courseLessonTitle').textContent = lesson.title;
  const idea = aloudText('span', null, lesson.idea);
  $('courseIdea').replaceChildren(idea.node);
  Course.idea = idea.beats;
  Recorded.from = 'course';
  $('courseWhere').textContent = '';
  $('coursePrompt').textContent = '';
  $('courseAnswer').textContent = '';
  $('courseChoices').hidden = true;
  $('courseLegend').hidden = true;
  for (const id of ['courseNext', 'courseHint', 'courseShow', 'courseGo', 'courseMark']) $(id).hidden = true;
  Course.view.setFen('8/8/8/8/8/8/8/8 w - - 0 1');
  window.scrollTo?.({ top: 0 });
}

/** A lesson that is another screen: what to do there, and the way to it. */
function showLessonLink(lesson) {
  Course.cur = null;
  const link = lesson.link;
  $('coursePrompt').textContent = 'This one is taught on another screen.';
  $('courseGo').hidden = false;
  $('courseGo').textContent = link.label;
  $('courseGo').onclick = () => {
    markLessonDone(lesson, null);
    leaveLesson();
    show(link.section);
    if (link.opening) {
      const opening = OPENINGS.find((o) => o.id === link.opening);
      if (opening) openPath(opening);
    }
  };
  $('courseMark').hidden = Boolean(App.course.lessons[lesson.id]?.done);
  $('courseMark').onclick = async () => { await markLessonDone(lesson, null); leaveLesson(); renderCourse(); };
}

function leaveLesson() {
  Course.after = null;
  Course.mode = null;
  Course.lesson = null;
  Course.cur = null;
  Course.turn++;
  Course.placement = null;
  syncLessonScreen();
}

/** The side to move in a position, as a word. */
const sideToMove = (fen) => (fen.split(' ')[1] === 'b' ? 'Black' : 'White');

function nextCourseItem() {
  const item = Course.items[Course.at];
  if (!item) { finishLesson(); return; }
  const turn = ++Course.turn;
  Course.cur = { item, missed: false, hints: 0, over: false, step: 0, opened: item.opened ?? null };
  for (const id of ['courseNext', 'courseShow', 'courseHint', 'courseGo', 'courseMark']) $(id).hidden = true;
  $('courseAnswer').textContent = '';
  $('courseChoices').hidden = true;
  $('courseLegend').hidden = true;
  Course.view.marks = [];
  setDock('courseDock');
  const total = Course.items.length;
  $('courseFill').style.width = `${Math.round((Course.at / total) * 100)}%`;
  $('courseWhere').textContent = Course.mode === 'placement'
    ? `Puzzle ${Course.at + 1} of ${total}.`
    : `Position ${Course.at + 1} of ${total}${item.kind === 'pack' ? ' · from a real game' : ''}.`;

  if (item.kind === 'task') {
    const { task } = item;
    Course.view.orientation = sideToMove(task.fen) === 'White' ? WHITE : BLACK;
    $('coursePrompt').textContent = task.ask;
    // The idea is said once, before the first position on it.
    const say = () => { readAloud(Course.view, [...(Course.at ? [] : Course.idea), ...beatsOf(task.ask, { fen: task.fen })]); };
    if (task.goal.type === 'choose') {
      Course.view.interactive = false;
      Course.view.setFen(task.fen, { arrows: arrowsFor(null, task.goal.show) });
      renderCourseChoices(task);
      say();
      return;
    }
    Course.view.interactive = true;
    Course.view.setFen(task.fen);
    $('courseShow').hidden = false;
    $('courseHint').hidden = !courseTaskAnswer(task);
    say();
    return;
  }

  // A puzzle from the pack: their move first, played in front of you.
  const { opened } = item;
  const side = opened.side === 'white' ? 'White' : 'Black';
  $('coursePrompt').textContent = `They have just played ${opened.theirSan}. Find the best move for ${side}.`;
  Course.view.orientation = opened.side === 'white' ? WHITE : BLACK;
  Course.view.interactive = false;
  Course.view.setFen(opened.before);
  setTimeout(() => {
    if (Course.turn !== turn) return;
    Course.view.interactive = true;
    const move = moveFromUci(Course.view.board, opened.theirUci);
    if (!move || !Course.view.apply(move)) Course.view.refresh();
    $('courseShow').hidden = false;
    $('courseHint').hidden = Course.mode === 'placement';
    readAloud(Course.view, [...(Course.at || Course.mode === 'placement' ? [] : Course.idea), ...beatsOf($('coursePrompt').textContent)]);
  }, COURSE_REPLY_MS);
}

/** The buttons of a "how is it written" question. */
function renderCourseChoices(task) {
  const box = $('courseChoices');
  box.innerHTML = '';
  box.hidden = false;
  const answer = courseChoiceAnswer(task.goal, task.fen);
  for (const option of task.goal.options) {
    const b = el('button', 'btn choice', option);
    b.type = 'button';
    b.addEventListener('click', () => {
      const cur = Course.cur;
      if (!cur || cur.over) return;
      if (option === answer) {
        b.classList.add('right');
        courseItemDone(true, `Yes: ${answer}.`);
      } else {
        cur.missed = true;
        b.classList.add('wrong');
        b.disabled = true;
        $('courseAnswer').textContent = `Not ${option}. ${choiceWhy(option, answer)}`;
        if (typeof Sound !== 'undefined') Sound.bad();
        setDock('courseDock', 'bad');
      readAloud(Course.view, beatsOf($('courseAnswer').textContent));
      }
    });
    box.appendChild(b);
  }
}

/** Why one way of writing a move is not the other, in the one way it differs. */
function choiceWhy(option, answer) {
  if (answer.startsWith('O-O') && option.startsWith('O-O')) return answer === 'O-O' ? 'The king went to the short side: O-O.' : 'The king went to the long side: O-O-O.';
  if (answer.startsWith('O-O')) return 'A king moving two squares with the rook jumping over it is castling, written with O’s.';
  if (/[+#]$/.test(answer) && option === answer.replace(/[+#]$/, '')) return 'The move gives check, so it ends with +.';
  if (answer.includes('x') && !option.includes('x')) return 'The move takes something, so it has an x in it.';
  if (answer.includes('=')) return 'A pawn reaching the end becomes a piece, and = says which.';
  if (/^[a-h]/.test(answer) !== /^[a-h]/.test(option)) return /^[a-h]/.test(answer) ? 'It is a pawn that moves, and a pawn has no letter.' : 'A piece’s move starts with its letter.';
  return 'Look again at which square it goes to.';
}

/** A move that answers this task — for "show the answer" and the hints — or null. */
function courseTaskAnswer(task) {
  const board = new Board(task.fen);
  for (const move of board.legalMoves()) {
    const uci = moveToUci(move);
    if (task.goal.type === 'play' && toSan(board, move) === task.goal.san) return uci;
    if (task.goal.type === 'moves' && task.goal.moves.includes(uci)) return uci;
  }
  if (!['mate', 'safe', 'win', 'legal'].includes(task.goal.type)) return null;
  for (const move of board.legalMoves()) {
    const uci = moveToUci(move);
    if (courseMoveIsRight(task.goal, task.fen, uci).ok) return uci;
  }
  return null;
}

function onCourseMove({ move, san, uci }) {
  const cur = Course.cur;
  if (!cur || cur.over || !Course.view.interactive) return;

  if (cur.item.kind === 'task') {
    const { task } = cur.item;
    const said = courseMoveIsRight(task.goal, task.fen, uci);
    if (!said.ok) {
      cur.missed = true;
      Course.view.draw();
      const why = said.why || (task.goal.type === 'moves' ? '' : wrongMoveWords(task.fen, uci, san));
      $('courseAnswer').textContent = `Not ${san}.${why ? ` ${why}` : ''} Try again.`;
      if (typeof Sound !== 'undefined') Sound.bad();
      setDock('courseDock', 'bad');
      readAloud(Course.view, beatsOf($('courseAnswer').textContent));
      return;
    }
    Course.view.marks = [];
    Course.view.apply(move);
    Course.view.interactive = false;
    courseItemDone(!cur.missed, cur.missed ? `${san} — that is it.` : `Yes, ${san}.`);
    return;
  }

  // A puzzle from the pack. In the placement only the first move is asked.
  const { opened } = cur;
  const step = opened.line[cur.step];
  if (!packMoveIsRight(step, uci)) {
    if (Course.mode === 'placement') {
      cur.missed = true;
      placementAnswered(false, `Not ${san}. The move was ${step.san}.`);
      Course.view.setFen(step.fen, { arrows: arrowsFor(null, step.uci) });
      $('courseLegend').hidden = false;
      return;
    }
    cur.missed = true;
    Course.view.draw();
    const allowed = wrongMoveWords(step.fen, uci, san);
    $('courseAnswer').textContent = `Not ${san}.${allowed ? ` ${allowed}` : ''} Have another look.`;
    if (typeof Sound !== 'undefined') Sound.bad();
    setDock('courseDock', 'bad');
      readAloud(Course.view, beatsOf($('courseAnswer').textContent));
    return;
  }
  Course.view.marks = [];
  Course.view.apply(move);
  if (Course.mode === 'placement') { placementAnswered(true, `Yes, ${san}.`); return; }
  if (cur.step === opened.line.length - 1) {
    const why = opened.themes.some((t) => t.startsWith('mateIn')) ? '' : puzzleWhy(opened);
    courseItemDone(!cur.missed, `${cur.missed ? `${san} — found.` : `Yes, ${san}.`}${why ? ` ${why}` : ''}`);
    return;
  }
  const reply = opened.line[cur.step + 1];
  cur.step += 2;
  Course.view.interactive = false;
  $('courseAnswer').textContent = `Yes, ${san}. They answer ${reply.san}. And now?`;
  const turn = Course.turn;
  setTimeout(() => {
    if (Course.turn !== turn) return;
    Course.view.interactive = true;
    const m = moveFromUci(Course.view.board, reply.uci);
    if (!m || !Course.view.apply(m)) Course.view.refresh();
  }, COURSE_REPLY_MS);
}

/** One position over: say so, count it, and offer the next. */
function courseItemDone(firstTime, words) {
  const cur = Course.cur;
  cur.over = true;
  Course.turn++;
  if (firstTime) Course.right++;
  if (cur.opened) {
    App.course.seen = [...(App.course.seen ?? []), cur.opened.id].slice(-COURSE_SEEN_KEEP);
  }
  $('courseAnswer').textContent = words;
  readAloud(Course.view, beatsOf(words));
  for (const id of ['courseShow', 'courseHint']) $(id).hidden = true;
  $('courseNext').hidden = false;
  $('courseNext').textContent = Course.at >= Course.items.length - 1 ? 'Finish the lesson' : 'Next';
  if (typeof Sound !== 'undefined') { if (firstTime) Sound.good(); }
  setDock('courseDock', firstTime ? 'good' : '');
}

function courseHint() {
  const cur = Course.cur;
  if (!cur || cur.over) return;
  let hints;
  if (cur.item.kind === 'task') {
    const uci = courseTaskAnswer(cur.item.task);
    if (!uci) return;
    hints = puzzleHints(cur.item.task.goal.type === 'mate' ? ['mateIn1'] : [], uci, cur.item.task.fen);
    // A task's first hint is the question it already asks; the useful one is the piece.
    hints = hints.slice(1).length ? hints.slice(1) : hints;
  } else {
    const step = cur.opened.line[cur.step];
    hints = puzzleHints(cur.opened.themes, step.uci, step.fen);
  }
  cur.hints++;
  cur.missed = true;
  const hint = hints[Math.min(cur.hints, hints.length) - 1];
  if (hint.marks) { Course.view.marks = hint.marks; Course.view.draw(); }
  $('courseAnswer').textContent = `Hint: ${hint.text}`;
  $('courseHint').hidden = cur.hints >= hints.length;
}

function courseShowAnswer() {
  const cur = Course.cur;
  if (!cur || cur.over) return;
  cur.missed = true;
  let uci, fen, extra = '';
  if (cur.item.kind === 'task') {
    uci = courseTaskAnswer(cur.item.task);
    fen = cur.item.task.fen;
  } else {
    const step = cur.opened.line[cur.step];
    uci = step.uci; fen = step.fen;
    if (cur.opened.line.length > 1) extra = ` The line runs ${packLineText(cur.opened)}.`;
    const why = cur.opened.themes.some((t) => t.startsWith('mateIn')) ? '' : puzzleWhy(cur.opened);
    if (why) extra += ` ${why}`;
  }
  if (!uci) return;
  const board = new Board(fen);
  const san = toSan(board, moveFromUci(board, uci));
  Course.view.interactive = false;
  Course.view.setFen(fen, { arrows: arrowsFor(null, uci) });
  $('courseLegend').hidden = false;
  if (Course.mode === 'placement') { placementAnswered(false, `The move was ${san}.`); return; }
  courseItemDone(false, `The move is ${san}.${extra}`);
}

function courseNextPressed() {
  if (Course.after) { const id = Course.after; Course.after = null; startLesson(id); return; }
  if (Course.mode === 'placement') { Course.at++; nextPlacement(); return; }
  Course.at++;
  nextCourseItem();
}

async function markLessonDone(lesson, score) {
  const had = App.course.lessons[lesson.id];
  App.course.lessons[lesson.id] = {
    done: true,
    at: Date.now(),
    ...(score ? { right: score.right, of: score.of } : {}),
    times: (had?.times ?? 0) + 1,
  };
  // A lesson done on the board makes a day; one marked done by hand does not.
  if (score) markPractised('course');
  await Store.set('course', App.course);
}

async function finishLesson() {
  const lesson = Course.lesson;
  const of = Course.items.length;
  const right = Course.right;
  await markLessonDone(lesson, { right, of });
  Course.cur = null;
  for (const id of ['courseShow', 'courseHint', 'courseNext']) $(id).hidden = true;
  $('courseChoices').hidden = true;
  $('coursePrompt').textContent = `Lesson done: ${right} of ${of} right first time.`;
  $('courseAnswer').textContent = right < of / 2
    ? 'Worth doing again tomorrow — the positions that went wrong are the ones that teach most.'
    : (right === of ? 'Every one first time.' : 'Good. On to the next.');
  if (typeof Sound !== 'undefined' && right === of) Sound.good();
  $('courseFill').style.width = '100%';
  setDock('courseDock', 'good');
  $('courseLessonWrap').classList.add('finished');
  renderFinish($('courseDone'), {
    title: 'Lesson complete', glyph: COURSE_GLYPHS[lesson.id] ?? COURSE_GLYPHS[lesson.stage] ?? '♟',
    tiles: [[`${right}/${of}`, 'first time'], [Object.values(App.course.lessons).filter((l) => l.done).length, `of ${courseLessons().length} lessons`], daysTile()],
  });
  const next = courseNext(App.course);
  if (lesson.link) {
    $('courseGo').hidden = false;
    $('courseGo').textContent = lesson.link.label;
    $('courseGo').onclick = () => { leaveLesson(); show(lesson.link.section); };
  }
  if (next) {
    $('courseNext').hidden = false;
    $('courseNext').textContent = `Next lesson: ${next.title}`;
    Course.after = next.id;
  }
}

// ── the placement ───────────────────────────────────────────────────────────

async function startPlacement() {
  show('course');
  Course.mode = 'placement';
  Course.lesson = { id: 'placement', title: 'Finding your level', idea: 'Five puzzles from real games. Solve one and the next is harder; miss one and the next is easier. Only the first move counts here.' };
  Course.items = [];
  Course.at = 0;
  showLessonFrame(Course.lesson);
  $('courseStageName').textContent = 'Placement';
  $('coursePrompt').textContent = 'Finding the puzzles…';
  let pack;
  try { pack = Weak.pack ?? await loadPuzzlePack(); } catch (e) {
    $('coursePrompt').textContent = '';
    $('courseAnswer').textContent = `${e.message} The course starts from the beginning instead.`;
    Course.mode = null;
    return;
  }
  Course.placement = { level: PLACEMENT.start, counted: 0, results: [], taken: new Set(App.weak.done), pack };
  nextPlacement();
}

function nextPlacement() {
  const p = Course.placement;
  if (!p) return;
  if (p.results.length >= PLACEMENT.count) { finishPlacement(); return; }
  const index = pickPackPuzzle(p.pack, { around: placementTarget(p.level), taken: p.taken });
  if (index < 0) { finishPlacement(); return; }
  const puzzle = readPackRow(p.pack.rows[index], p.pack.themes);
  p.taken.add(puzzle?.id ?? packRowId(p.pack.rows[index]));
  const opened = puzzle ? openPackPuzzle(puzzle) : null;
  if (!opened) { nextPlacement(); return; }
  Course.items[p.results.length] = { kind: 'pack', opened };
  Course.items.length = PLACEMENT.count;
  Course.at = p.results.length;
  nextCourseItem();
}

function placementAnswered(ok, words) {
  const p = Course.placement;
  const cur = Course.cur;
  if (!p || !cur || cur.over) return;
  cur.over = true;
  Course.turn++;
  Course.view.interactive = false;
  const rating = cur.opened.rating;
  p.level = nextWeakLevel(p.level, p.counted, rating, ok);
  p.counted++;
  p.results.push({ rating, ok });
  $('courseAnswer').textContent = `${words} That one was rated ${rating}.`;
  for (const id of ['courseShow', 'courseHint']) $(id).hidden = true;
  $('courseNext').hidden = false;
  $('courseNext').textContent = p.results.length >= PLACEMENT.count ? 'See where to start' : 'Next';
  if (typeof Sound !== 'undefined') { if (ok) Sound.good(); else Sound.bad(); }
  setDock('courseDock', ok ? 'good' : 'bad');
}

async function finishPlacement() {
  const p = Course.placement;
  const level = Math.round(p.level / 10) * 10;
  App.course.placement = { at: Date.now(), level, results: p.results };
  App.course.start = courseStartFor(App.course.profile ?? { rules: 'yes' }, level);
  // The Weak spots level starts here rather than at 1000 — unless it already
  // rests on puzzles of its own.
  if (App.weak.counted < 5) { App.weak.level = level; await Store.set('weakspots', App.weak); }
  // And the opponent: a few hundred under the puzzle level, because a puzzle
  // says there is something to find and a game does not. It moves after every
  // game from there.
  const target = Math.max(0, level - 500);
  let at = 0;
  BANDS.forEach((b, i) => { if (Math.abs(b.elo - target) < Math.abs(BANDS[at].elo - target)) at = i; });
  setPlayBand(BANDS[at]);
  await Store.set('course', App.course);
  const stage = COURSE.find((s) => s.id === App.course.start);
  Course.placement = null;
  Course.mode = null;
  Course.cur = null;
  $('courseLessonWrap').hidden = true;
  renderCourse();
  const note = el('p', 'note good-note', `${p.results.filter((r) => r.ok).length} of ${p.results.length} solved: about ${level} on the puzzles' scale. The course starts at "${stage.title}", the Weak spots puzzles at ${level}, and your opponent on Play at level ${bandLabel(BANDS[at], at, BANDS)}.`);
  note.id = 'placementResult';
  // Said once, in full, rather than here and again in the card's own line.
  $('courseNextCard').querySelector('#coursePlaced')?.remove();
  $('courseNextCard').prepend(note);
}

// ── Today: the next lesson, and the week ────────────────────────────────────

/** The row on Today for the course, while there is a next lesson and it was started. */
function courseTodayRow() {
  if (!App.course?.profile) return null;
  const next = courseNext(App.course);
  if (!next) return null;
  const stage = COURSE.find((s) => s.id === next.stage);
  const done = Object.values(App.course.lessons).filter((l) => l.done).length;
  return {
    kind: 'Start here',
    title: next.title,
    note: `${stage.title} · ${done} of ${courseLessons().length} lessons done.`,
    action: 'Continue',
    go: () => { show('course'); startLesson(next.id); },
  };
}

/**
 * The week, set beside the week before: days a session was finished, lessons,
 * puzzles and games — and one sentence about what got better, said only where
 * there is enough to say it. Hidden in a week with nothing in it.
 */
function renderWeekCard() {
  const box = $('weekCard');
  if (!box) return;
  const now = Date.now(), DAY = 86400000;
  const inWeek = (t, back) => Number.isFinite(t) && t > now - (back + 1) * 7 * DAY && t <= now - back * 7 * DAY;
  const count = (back) => {
    const days = Object.entries(App.daily?.days ?? {}).filter(([key, d]) => d?.done && inWeek(new Date(key + 'T12:00:00').getTime(), back)).length;
    const lessons = Object.values(App.course?.lessons ?? {}).filter((l) => inWeek(l.at, back)).length;
    const log = (App.weak?.log ?? []).filter((r) => inWeek(r.t, back) && r.k !== 'again');
    const games = App.history.games.filter((g) => inWeek(g.at, back)).length;
    const reviewed = App.reviews.games.filter((g) => inWeek(g.at, back) && Array.isArray(g.mistakes) && g.counted > 0);
    const mistakes = reviewed.length ? reviewed.reduce((s, g) => s + g.mistakes.length, 0) / reviewed.length : null;
    return { days, lessons, puzzles: log.length, solved: log.filter((r) => r.ok).length, games, reviewed: reviewed.length, mistakes };
  };
  const now7 = count(0), last7 = count(1);
  const any = (c) => c.days + c.lessons + c.puzzles + c.games > 0;
  box.hidden = !any(now7);
  if (box.hidden) return;
  box.innerHTML = '<h3>This week</h3>';
  const grid = el('div', 'week-grid');
  const stat = (n, label) => { const d = el('div'); d.appendChild(el('b', null, String(n))); d.appendChild(el('span', null, label)); grid.appendChild(d); };
  stat(now7.lessons, now7.lessons === 1 ? 'lesson' : 'lessons');
  stat(`${now7.solved}/${now7.puzzles}`, 'puzzles solved');
  stat(now7.games, now7.games === 1 ? 'game' : 'games');
  stat(now7.days, now7.days === 1 ? 'day practiced' : 'days practiced');
  box.appendChild(grid);

  // WHAT GOT BETTER, only where both weeks have enough in them to compare.
  const said = [];
  if (now7.reviewed >= 3 && last7.reviewed >= 3 && now7.mistakes < last7.mistakes - 0.5) {
    said.push(`Fewer mistakes a game: ${now7.mistakes.toFixed(1)}, down from ${last7.mistakes.toFixed(1)} the week before.`);
  }
  if (now7.puzzles >= 10 && last7.puzzles >= 10 && now7.solved / now7.puzzles > last7.solved / last7.puzzles + 0.1) {
    said.push(`More puzzles solved first time: ${Math.round((100 * now7.solved) / now7.puzzles)}%, up from ${Math.round((100 * last7.solved) / last7.puzzles)}%.`);
  }
  if (now7.lessons > last7.lessons && now7.lessons >= 2) said.push(`${now7.lessons} lessons, more than the week before.`);
  if (said.length) box.appendChild(el('p', 'note good-note', said.join(' ')));
  else if (!any(last7)) box.appendChild(el('p', 'note', 'Next week this sets itself beside this one.'));
}

// ── Openings: where to begin ────────────────────────────────────────────────

/** For somebody new: one opening for each side, before the list of twenty-five. */
function renderOpeningStarters() {
  const box = $('openingStarters');
  if (!box) return;
  const p = App.course?.profile;
  const early = ['rules', 'notation', 'safety', 'mates'].includes(App.course?.start ?? '');
  box.hidden = !(p && (p.rules !== 'yes' || p.online === 'no' || early));
  if (box.hidden) return;
  box.innerHTML = '';
  box.appendChild(el('h3', null, 'New to openings? Start with these'));
  box.appendChild(el('p', 'note', 'One for White and one answer for Black, learnt properly, beat twenty-five half-known. Both follow the rules of the opening: centre, pieces out, king safe.'));
  const row = el('div', 'row');
  for (const [id, label] of [['italian-game', 'Italian Game (as White)'], ['scholars-mate-defence', 'Stopping the early queen (as Black)']]) {
    const opening = OPENINGS.find((o) => o.id === id);
    if (!opening) continue;
    const b = el('button', 'btn', label);
    b.type = 'button';
    b.addEventListener('click', () => openPath(opening));
    row.appendChild(b);
  }
  box.appendChild(row);
}

function setupCourse() {
  $('courseBack').addEventListener('click', () => { leaveLesson(); renderCourse(); });
  $('courseShow').addEventListener('click', courseShowAnswer);
  $('courseHint').addEventListener('click', courseHint);
  $('courseNext').addEventListener('click', courseNextPressed);
}
