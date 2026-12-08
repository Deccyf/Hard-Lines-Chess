// ── learning from every move: hints, reasons, warnings, the game summary ────
//
// Four things a beginner needs that a trainer for players who already play
// could leave out, all built from what this app already measures:
//
//   - A PUZZLE THAT TEACHES. A hint before the answer (what kind of thing to
//     look for, then which piece), the reason after it (the fork, the pin,
//     the piece that was loose, said on the board's own squares), and for a
//     wrong move, what that move allows.
//   - A WARNING BEFORE A GIFT. On Play, a move that leaves something to be
//     taken for nothing, or lets the opponent mate, is asked about before it
//     is made (src/safety.js counts it).
//   - A GAME THAT EXPLAINS ITSELF. When a game ends it is reviewed, and the
//     review is put in three cards: your best moment, your biggest mistake,
//     and one thing to practise — each a tap from the board.
//   - AN OPPONENT AT THE RIGHT LEVEL. Easier and Harder, and, if wanted, a
//     level that moves after every game so that games stay close.

// ── puzzles: hints, reasons, and what a wrong move allowed ──────────────────

/** The first hint for each theme: what to look for, never where. */
const HINT_FOR_THEME = {
  mateIn1: 'There is a mate in one. Look at every check you have.',
  mateIn2: 'There is a forced mate in two. Start with the checks.',
  mateIn3: 'There is a forced mate. Start with the checks, and look at the only replies.',
  mateIn4: 'There is a forced mate. Start with the checks.',
  backRankMate: 'Look at the king behind its own pawns. Can anything reach its back row?',
  fork: 'One of your pieces can attack two things at once.',
  pin: 'Something of theirs is standing in front of something worth more.',
  skewer: 'Attack the valuable piece; it has to move, and what is behind it falls.',
  discoveredAttack: 'Move one piece out of the way of another.',
  hangingPiece: 'Something of theirs is attacked and not defended.',
  trappedPiece: 'One of their pieces has nowhere safe to go.',
  exposedKing: 'Their king has too few defenders. Go after it.',
  doubleCheck: 'A check from two pieces at once can only be met by moving the king.',
  sacrifice: 'The move gives something away — and gets more back.',
  promotion: 'A pawn is close to becoming a queen.',
  deflection: 'Draw a defender away from what it is guarding.',
  attraction: 'Lure their king, or a piece, onto a bad square.',
  capturingDefender: 'Take the piece that is doing the defending.',
};
const HINT_ORDER = ['mateIn1', 'mateIn2', 'mateIn3', 'mateIn4', 'backRankMate', 'fork', 'pin', 'skewer', 'discoveredAttack', 'doubleCheck', 'hangingPiece', 'trappedPiece', 'capturingDefender', 'deflection', 'attraction', 'promotion', 'exposedKing', 'sacrifice'];

/**
 * The hints for one move of a puzzle, in order: what kind of thing to look
 * for, and then which piece does it (with that piece's square ringed).
 * `themes` are the puzzle's; `uci` the move wanted; `fen` where it is played.
 */
function puzzleHints(themes, uci, fen) {
  const hints = [];
  const theme = HINT_ORDER.find((t) => (themes ?? []).includes(t));
  hints.push({ text: theme ? HINT_FOR_THEME[theme] : 'Look at every check, then every capture, then every threat — in that order.' });
  try {
    const board = new Board(fen);
    const from = nameToSquare(uci.slice(0, 2));
    const piece = board.squares[from];
    if (piece) {
      hints.push({ text: `It is your ${EXPLAIN_NAME[typeOf(piece)]} on ${uci.slice(0, 2)} that moves.`, marks: [from] });
    }
  } catch { /* a hint is a help, not a requirement */ }
  return hints;
}

/**
 * Why a puzzle's answer works, in a sentence, read off the board: the
 * classifier names what the move before it gave away (a fork allowed, a piece
 * left loose), and it is said from the solver's side. '' when there is nothing
 * it can name for certain — the line itself is then the reason.
 */
function puzzleWhy(opened) {
  try {
    const motif = classifyMistake({
      fenBefore: opened.before,
      playedUci: opened.theirUci,
      replyLine: opened.line.map((s) => s.uci),
      cpLoss: 500,
      mate: (opened.themes ?? []).some((t) => t === 'mate' || t.startsWith('mateIn')) ? 'allowed' : null,
    });
    const solver = opened.side === 'white' ? 'White' : 'Black';
    const other = solver === 'White' ? 'Black' : 'White';
    return tacticSentence(motif, solver, other);
  } catch {
    return '';
  }
}

/**
 * What a wrong move allows, for the person who just tried it. Counted first
 * (a piece left to be taken, a mate allowed — src/safety.js); otherwise the
 * engine is asked, briefly, for the reply, and only a mate or a capture is
 * said. '' when there is nothing certain to say, and the screen then just
 * says it is not the move.
 */
function wrongMoveWords(fen, uci, san) {
  const danger = moveDanger(fen, uci);
  if (danger) return dangerWords(danger, san);
  try {
    const board = new Board(fen);
    const move = moveFromUci(board, uci);
    if (!move || !board.make(move) || board.outcome()) return '';
    const r = App.engine.search(board, { nodes: 20000, maxDepth: 6 });
    if (!r?.move) return '';
    const replySan = toSan(board, r.move);
    if (r.score > MATE_EDGE) return `After ${san}, they have a forced mate, starting with ${replySan}.`;
    if (moveFlags(r.move) & FLAG_CAPTURE) {
      const victim = board.squares[moveTo(r.move)];
      if (victim && typeOf(victim) !== PAWN) return `After ${san}, they answer ${replySan} and take your ${EXPLAIN_NAME[typeOf(victim)]}.`;
    }
  } catch { /* nothing certain, so nothing said */ }
  return '';
}

/** Weak spots: the next hint for the puzzle on the board. A hint counts the puzzle as missed. */
function showWeakHint() {
  const cur = Weak.current;
  if (!cur || cur.over) return;
  const step = cur.opened.line[cur.step];
  const hints = puzzleHints(cur.opened.themes, step.uci, step.fen);
  cur.hints = (cur.hints ?? 0) + 1;
  cur.missed = true;
  const hint = hints[Math.min(cur.hints, hints.length) - 1];
  if (hint.marks) { Weak.view.marks = hint.marks; Weak.view.draw(); }
  $('weakAnswer').textContent = `Hint: ${hint.text} (A puzzle solved with a hint comes back, like one that was missed.)`;
  $('weakHint').hidden = cur.hints >= hints.length;
}

// ── Play: a warning before a gift ───────────────────────────────────────────

/** The move waiting on an answer to the warning: { move, san, uci, view }. */
const Warn = { pending: null, shown: 0, heeded: 0 };

/**
 * Whether a move needs asking about first. Asked only in a game against the
 * computer, on your move, when the warning is switched on; and the answer is
 * the move's danger, or null.
 */
function playMoveDanger(uci) {
  if (!App.prefs.warn || Play.over || Teach.looking) return null;
  try { return moveDanger(Play.view.board.fen(), uci); } catch { return null; }
}

function showPlayWarning(played, danger) {
  Warn.pending = played;
  Warn.shown++;
  $('playWarnText').textContent = `${dangerWords(danger, played.san)} Play it anyway?`;
  $('playWarn').hidden = false;
  Play.view.selected = -1;
  // Their reply, in the colour the analysis board uses for what the other side would play.
  Play.view.arrows = [{ from: nameToSquare(danger.reply.slice(0, 2)), to: nameToSquare(danger.reply.slice(2, 4)), kind: 'threat' }];
  Play.view.draw();
  if (typeof Sound !== 'undefined') Sound.bad();
}

function clearPlayWarning() {
  Warn.pending = null;
  $('playWarn').hidden = true;
  if (Play.view) { Play.view.arrows = []; Play.view.draw(); }
}

// ── Play: easier, harder, and a level that follows your results ────────────

/** Where the ladder level on the picker is, or -1 for a human-like one. */
const ladderIndex = () => (Play.band.maia ? -1 : BANDS.findIndex((b) => b.elo === Play.band.elo));

function renderLevelSteps() {
  const at = ladderIndex();
  $('levelNow').textContent = Play.band.maia ? humanName(Play.band.maia) : `Level ${bandLabel(BANDS[at], at, BANDS)}`;
  $('levelEasier').disabled = at <= 0;
  $('levelHarder').disabled = at < 0 || at >= BANDS.length - 1;
}

/** One rung up or down the ladder: a new game, asked about first when there is one to lose. */
function stepLevel(by) {
  const at = ladderIndex();
  const to = BANDS[at + by];
  if (at < 0 || !to) return;
  if (!confirmAbandon(by < 0 ? 'Making it easier' : 'Making it harder')) return;
  setPlayBand(to);
  newPlayGame();
}

/** The ladder level, kept so the next visit starts where this one left off. */
function setPlayBand(band) {
  Play.band = band;
  App.prefs.playBand = band.maia ? null : band.elo;
  Store.set('prefs', App.prefs);
  renderBandPicker();
}

/**
 * After a game against the ladder: one rung up for a win, one down for a
 * loss, when that is switched on. Returns the sentence that says so, or ''.
 */
function adaptAfterGame(game, result) {
  if (!App.prefs.adapt || game.band.maia || game.startFen || game.teach) return '';
  const at = BANDS.findIndex((b) => b.elo === game.band.elo);
  if (at < 0) return '';
  const to = result === 'w' ? at + 1 : (result === 'l' ? at - 1 : at);
  if (to === at || !BANDS[to]) return '';
  // Only if nobody has picked another opponent since this game started.
  if (Play.band !== game.band) return '';
  setPlayBand(BANDS[to]);
  const name = bandLabel(BANDS[to], to, BANDS);
  return result === 'w' ? ` You won, so the next game is one level harder: ${name}.` : ` The next game is one level easier: ${name}.`;
}

// ── Play: the game, reviewed when it ends ───────────────────────────────────

/**
 * Review the game that just ended, file it like any review, and put the three
 * cards up. THE SAME REVIEW AS ANY OTHER: this app's engine at Quick, through
 * reviewGame(), stored with its judge and budget so Progress and the walk read
 * it the way they read every game. It is marked `played` with the time of the
 * game on the record, so the opening book and the deviation report — which
 * already read the record — do not read the same game twice, and the puzzle
 * search knows it has been searched.
 */
async function reviewFinishedGame(record) {
  const box = $('playSummary');
  box.hidden = false;
  box.innerHTML = '<p class="note">Reviewing the game…</p>';
  const generation = Play.generation;
  let parsed;
  try { parsed = parsePgn(record.pgn); } catch { box.hidden = true; return; }
  const side = record.colour;
  if (parsed.plies.filter((p) => p.colour === side).length < 2) {
    box.innerHTML = '<p class="note">Too short to review.</p>';
    return;
  }
  const depth = 7;
  const budget = REVIEW_BUDGET[depth];
  let result;
  try {
    result = await reviewGame(parsed, side, { nodes: budget.nodes, depth, judge: reviewJudge('app') });
  } catch (e) {
    box.innerHTML = `<p class="note">The review stopped part-way: ${esc(e?.message ?? String(e))}. The game is saved; Game review can look at it.</p>`;
    return;
  }
  const opponent = record.maia ? `Human-like ${record.maia}` : `Level ${bandLabelFor(record.band)}`;
  const game = {
    at: record.at,
    white: side === 'white' ? 'You' : opponent,
    black: side === 'black' ? 'You' : opponent,
    result: record.result === 'w' ? (side === 'white' ? '1-0' : '0-1') : record.result === 'l' ? (side === 'white' ? '0-1' : '1-0') : '1/2-1/2',
    side,
    plies: parsed.plies.length,
    pgn: record.pgn,
    source: 'played',
    played: record.at,
  };
  writeJudgement(game, result, { depth, nodes: budget.nodes, judge: 'app' });
  App.reviews.games.push(game);
  record.reviewed = true;
  await addMistakesToDrills(result.mistakes, { worstOnly: true, judge: 'app' });
  await addTactics(result.tactics, { source: 'play', label: `the ${opponent} opponent`, at: record.at, against: 'app', judge: 'app' });
  await Store.set('reviews', App.reviews);
  await Store.set('history', App.history);
  if (generation !== Play.generation && !Play.over) return;
  renderGameSummary(parsed, side, result);
}

/** The three cards: best moment, biggest mistake, one thing to practise. */
function renderGameSummary(parsed, side, result) {
  const box = $('playSummary');
  box.innerHTML = '';
  const mine = (result.judged ?? []).filter((j) => j.colour === side);
  const worst = [...result.mistakes].sort((a, b) => (b.loss ?? 0) - (a.loss ?? 0))[0] ?? null;
  // Your best moment: a tactic you took when it was there, or else the move of
  // yours that the engine also chose and that did most for the position.
  const took = (result.tactics ?? []).find((t) => t.found);
  let best = null;
  if (took) best = mine.find((j) => j.fen === took.fen) ?? null;
  if (!best) {
    const swing = (j) => (side === 'white' ? 1 : -1) * ((j.whiteCpAfter ?? 0) - (j.whiteCpBefore ?? 0));
    best = mine.filter((j) => j.best && j.best.uci === j.uci).sort((a, b) => swing(b) - swing(a))[0] ?? null;
  }

  const card = (kind, cls, text, button, go) => {
    const c = el('div', 'summary-card ' + cls);
    c.appendChild(el('span', 'task-kind', kind));
    c.appendChild(el('p', null, text));
    if (button) {
      const b = el('button', 'btn', button);
      b.type = 'button';
      b.addEventListener('click', go);
      c.appendChild(b);
    }
    box.appendChild(c);
  };
  const moveName = (j) => `${j.moveNumber}${j.colour === 'white' ? '.' : '...'} ${j.san}`;
  const openAt = (ply, tryIt) => () => {
    Review.side = side;
    Review.parsed = parsed;
    Review.result = result;
    show('review');
    $('reviewStatus').textContent = '';
    renderReviewResult();
    const j = (result.judged ?? []).find((x) => x.ply === ply);
    if (j) {
      showJudged(j, { scroll: false, fill: 'later' });
      if (tryIt) toggleReviewTry();
    }
    $('reviewBoardWrap').scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  if (best) {
    card('Your best moment', 'good', took
      ? `${moveName(best)} — they went wrong, and you found the move that punished it.`
      : `${moveName(best)} was the engine's own choice, and the move that did most for your position.`, 'See it', openAt(best.ply, false));
  }
  if (worst) {
    const what = worst.reason ? ` ${worst.reason}` : '';
    card('Your biggest mistake', 'bad', `${worst.moveNumber}${side === 'white' ? '.' : '...'} ${worst.san}.${what}`, 'Try it yourself', openAt(worst.ply, true));
  } else {
    card('Your biggest mistake', 'good', 'None: the review found no mistake of yours in this game.', null, null);
  }
  const theme = (result.mistakes ?? []).flatMap((m) => m.themes ?? []).find((t) => t && t !== 'lostMaterial');
  const aim = theme ? WEAK_AIMS[theme]?.[0] : null;
  const lesson = aim ? courseLessons().find((l) => l.pack?.theme === aim) : null;
  if (lesson) {
    card('One thing to practise', '', `${PUZZLE_THEME_WORDS[aim]?.many ? weakCapital(PUZZLE_THEME_WORDS[aim].many) : lesson.title}: it is what went wrong in this game. The lesson "${lesson.title}" has positions on it.`, 'Practise it', () => { show('course'); startLesson(lesson.id); });
  } else if (worst) {
    card('One thing to practise', '', 'Before every move, ask: what does my opponent want, and is anything of mine loose?', 'Practise it', () => { show('course'); startLesson('loose'); });
  }
  if (result.accuracy !== null && result.accuracy !== undefined) {
    box.appendChild(el('p', 'note', `${result.mistakes.length} ${result.mistakes.length === 1 ? 'mistake' : 'mistakes'} in your ${result.counted} moves. The whole game is under Game review, and its mistakes are in Drills.`));
  }
}

// ── the switches, and Play's own wiring ─────────────────────────────────────

function setupLearning() {
  PlainWords.on = Boolean(App.prefs.plain);
  Sound.on = App.prefs.sound !== false;

  // The level kept from last time.
  if (Number.isFinite(App.prefs.playBand)) {
    const band = BANDS.find((b) => b.elo === App.prefs.playBand);
    if (band) Play.band = band;
  }
  renderBandPicker();

  $('levelEasier').addEventListener('click', () => stepLevel(-1));
  $('levelHarder').addEventListener('click', () => stepLevel(1));
  const toggle = (id, key) => {
    const box = $(id);
    box.checked = Boolean(App.prefs[key]);
    box.addEventListener('change', () => { App.prefs[key] = box.checked; Store.set('prefs', App.prefs); });
  };
  toggle('adaptToggle', 'adapt');
  toggle('warnToggle', 'warn');
  toggle('autoReviewToggle', 'autoReview');

  $('playWarnBack').addEventListener('click', () => { Warn.heeded++; clearPlayWarning(); });
  $('playWarnGo').addEventListener('click', () => {
    const played = Warn.pending;
    clearPlayWarning();
    if (played) onPlayerMove({ ...played, warned: true });
  });

  $('weakHint').addEventListener('click', showWeakHint);

  const plain = $('settingPlain');
  plain.addEventListener('change', () => { App.prefs.plain = plain.checked; PlainWords.on = plain.checked; savePrefs(); });
  const sound = $('settingSound');
  sound.addEventListener('change', () => { App.prefs.sound = sound.checked; Sound.on = sound.checked; savePrefs(); if (sound.checked) Sound.good(); });
}

/** The two learning switches on Settings, drawn from the preferences. */
function renderLearningSettings() {
  $('settingPlain').checked = Boolean(App.prefs.plain);
  $('settingSound').checked = App.prefs.sound !== false;
}

/** Play's evaluation, in pieces, when plain words are on. */
function renderPlainEval(cp) {
  const box = $('playEvalPlain');
  if (!box) return;
  const words = PlainWords.on && Number.isFinite(cp) && Math.abs(cp) < MATE_EDGE ? materialWords(cp / 100) : '';
  box.hidden = !words;
  if (words) box.textContent = cp > 0 ? `You are ${words} ahead.` : `You are ${words} behind.`;
}
