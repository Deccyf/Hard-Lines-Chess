// ── Start here: the course ─────────────────────────────────────────────────
//
// Everything else in this app assumes you can already play: it reviews your
// games, finds your weak spots, drills your mistakes. This is what comes
// before that — the rules, how moves are written, keeping your pieces, the
// first mates, the first tactics, how to start a game and how to finish one —
// as short lessons, each one idea and then a few positions that use it.
//
// A LESSON IS AN IDEA AND THEN THE BOARD. The idea is a few sentences. The
// positions are where it is learnt: every task is a move to find, and what
// counts as right is checked on the board rather than looked up — "give mate"
// accepts any mate, "make it safe" accepts any move after which nothing can
// be taken for profit (src/safety.js counts that). A task that names a move
// in notation accepts that move and no other, because reading it is the point.
//
// THE PRACTICE IS THE PUZZLE PACK. A lesson on forks ends with forks: real
// positions from the Lichess database, tagged with the theme and rated by how
// people did on them, taken from the bottom of the pack. Where there is no
// pack (a copy opened from a file) those lessons say so instead.
//
// AND THE OTHER SCREENS ARE PART OF IT. Notation, board vision, the endgame
// trainer and the openings already teach their subjects properly; a lesson
// here says what to do there and why, and takes you to it.
//
// EVERY POSITION IS CHECKED. tests/course.test.mjs sets up every one, plays
// every move a task names, finds a mate wherever one is promised and a safe
// move wherever one is asked for — and a move that is NOT safe where the
// lesson relies on there being a wrong answer.
//
// Nothing in this file touches the page.

/**
 * The stages, in order. Each lesson: { id, title, idea, tasks?, pack?, link? }
 *   tasks — positions, each { fen, ask, goal } (see courseMoveIsRight)
 *   pack  — { theme, max, count }: puzzles from the pack with that theme,
 *           rated at most `max`
 *   link  — { section, label }: another screen that teaches it
 */
const COURSE = [
  {
    id: 'rules',
    title: 'How the pieces move',
    blurb: 'Every piece, check and checkmate, and the three special moves.',
    lessons: [
      {
        id: 'rook', title: 'The rook',
        idea: 'The rook moves in straight lines, along a row or a column, as far as it likes. It cannot jump over anything. It takes a piece by landing on its square.',
        tasks: [
          { fen: '7k/8/n7/8/8/8/8/R3K3 w - - 0 1', ask: 'Take the black knight with your rook.', goal: { type: 'moves', moves: ['a1a6'] } },
          { fen: '7k/8/8/8/8/8/4K3/R6b w - - 0 1', ask: 'The rook goes sideways just as well. Take the bishop.', goal: { type: 'moves', moves: ['a1h1'] } },
        ],
      },
      {
        id: 'bishop', title: 'The bishop',
        idea: 'The bishop moves diagonally, as far as it likes. A bishop that starts on a light square stays on light squares all game, and one on a dark square stays on dark ones.',
        tasks: [
          { fen: '7k/8/8/8/8/2r5/8/K3B3 w - - 0 1', ask: 'Take the rook with your bishop.', goal: { type: 'moves', moves: ['e1c3'] } },
          { fen: 'k7/8/8/8/6n1/8/8/K2B4 w - - 0 1', ask: 'Now take the knight.', goal: { type: 'moves', moves: ['d1g4'] } },
        ],
      },
      {
        id: 'queen', title: 'The queen',
        idea: 'The queen moves like a rook and a bishop put together: straight or diagonally, as far as she likes. She is the strongest piece on the board.',
        tasks: [
          { fen: 'k7/8/8/7r/8/8/8/K2Q4 w - - 0 1', ask: 'Take the rook — diagonally.', goal: { type: 'moves', moves: ['d1h5'] } },
          { fen: 'k7/8/8/8/8/8/8/K2Q3r w - - 0 1', ask: 'And now along the row.', goal: { type: 'moves', moves: ['d1h1'] } },
        ],
      },
      {
        id: 'knight', title: 'The knight',
        idea: 'The knight moves in an L: two squares one way and one square to the side. It is the only piece that jumps — whatever stands in between does not matter.',
        tasks: [
          { fen: 'k7/8/8/8/8/5p2/8/K5N1 w - - 0 1', ask: 'Take the pawn with your knight.', goal: { type: 'moves', moves: ['g1f3'] } },
          { fen: 'k7/8/8/2r5/2PPP3/2PNP3/2PPP3/K7 w - - 0 1', ask: 'Your knight is boxed in by its own pawns — but it jumps. Take the rook.', goal: { type: 'moves', moves: ['d3c5'] } },
        ],
      },
      {
        id: 'king', title: 'The king',
        idea: 'The king moves one square in any direction. It may never move to a square where it could be taken. When it is attacked it is in check, and the check has to be dealt with at once.',
        tasks: [
          { fen: 'k3r3/8/8/8/8/8/8/4K3 w - - 0 1', ask: 'Your king is in check from the rook. Step out of it. (Staying on the rook’s column is not allowed — the board will not let you.)', goal: { type: 'legal' } },
        ],
      },
      {
        id: 'pawn', title: 'The pawn',
        idea: 'A pawn moves straight forward one square — or two, the first time it moves. It is the only piece that takes differently from how it moves: one square diagonally forward.',
        tasks: [
          { fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', ask: 'Push the pawn in front of your king two squares.', goal: { type: 'moves', moves: ['e2e4'] } },
          { fen: 'k7/8/8/8/3n4/4P3/8/K7 w - - 0 1', ask: 'Take the knight with your pawn.', goal: { type: 'moves', moves: ['e3d4'] } },
        ],
      },
      {
        id: 'checkmate', title: 'Check and checkmate',
        idea: 'Check is an attack on the king. Checkmate is a check that cannot be escaped: the king cannot move, nothing can block, and the attacker cannot be taken. Checkmate ends the game — that is how chess is won.',
        tasks: [
          { fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', ask: 'Give checkmate in one move. The black king is shut in by its own pawns.', goal: { type: 'mate' } },
          { fen: 'k7/8/1K6/8/8/8/8/7Q w - - 0 1', ask: 'Checkmate with the queen. Your king keeps the black king off the squares beside it.', goal: { type: 'mate' } },
        ],
      },
      {
        id: 'stalemate', title: 'Stalemate',
        idea: 'If the side to move has no legal move and is NOT in check, it is stalemate, and the game is a draw. It is the commonest way to throw away a won game: you take every square from the king and forget to give check.',
        tasks: [
          { fen: 'k7/8/1K6/8/8/8/8/2Q5 w - - 0 1', ask: 'Checkmate in one. Careful: Qc7 takes every square too, but it is not check — that is stalemate.', goal: { type: 'mate' } },
        ],
      },
      {
        id: 'castling', title: 'Castling',
        idea: 'Once a game, the king may castle: it moves two squares towards a rook, and the rook jumps over to the square beside it. Neither may have moved before, the squares between must be empty, and the king may not castle out of, through or into check. It puts the king in a corner and brings a rook out — in one move.',
        tasks: [
          { fen: '4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1', ask: 'Castle on the short side: move your king two squares to the right.', goal: { type: 'play', san: 'O-O' } },
          { fen: '4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1', ask: 'Now castle on the long side, towards the rook on a1.', goal: { type: 'play', san: 'O-O-O' } },
        ],
      },
      {
        id: 'promotion', title: 'Promotion',
        idea: 'A pawn that reaches the far side of the board must become another piece — almost always a queen. That is why a pawn near the end is worth far more than one point.',
        tasks: [
          { fen: 'k7/4P3/8/8/8/8/8/K7 w - - 0 1', ask: 'Push the pawn to the last row and make it a queen.', goal: { type: 'play', san: 'e8=Q+' } },
        ],
      },
      {
        id: 'enpassant', title: 'En passant',
        idea: 'When a pawn moves two squares and lands right beside one of your pawns, your pawn may take it as if it had moved only one square — but only on the very next move. It is called en passant, "in passing".',
        tasks: [
          { fen: 'k7/8/8/3pP3/8/8/8/K7 w - d6 0 2', ask: 'Black’s pawn has just moved two squares, from d7 to d5. Take it en passant.', goal: { type: 'play', san: 'exd6' } },
        ],
      },
    ],
  },
  {
    id: 'notation',
    title: 'Reading and writing moves',
    blurb: 'Square names, and how a move is written down — so lessons, reviews and books make sense.',
    lessons: [
      {
        id: 'squares', title: 'Every square has a name',
        idea: 'The columns are files, lettered a to h from White’s left. The rows are ranks, numbered 1 to 8 from White’s side. A square is its file and then its rank: e4 is the e-file, fourth rank.',
        tasks: [
          { fen: 'k7/8/8/8/8/8/8/K2R4 w - - 0 1', ask: 'Move your rook to d5.', goal: { type: 'moves', moves: ['d1d5'] } },
          { fen: 'k7/8/8/8/8/8/8/K1B5 w - - 0 1', ask: 'Move your bishop to f4.', goal: { type: 'moves', moves: ['c1f4'] } },
          { fen: 'k7/8/8/8/8/8/8/K1B5 w - - 0 1', ask: 'Move your king to b2.', goal: { type: 'moves', moves: ['a1b2'] } },
        ],
        link: { section: 'vision', label: 'Practise square names on Vision' },
      },
      {
        id: 'letters', title: 'Pieces have letters',
        idea: 'A move is written as the piece’s letter and the square it goes to: K king, Q queen, R rook, B bishop, N knight (K is taken). A pawn has no letter — just the square. So Nf3 is "knight to f3" and e4 is "pawn to e4".',
        tasks: [
          { fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', ask: 'Play Nf3.', goal: { type: 'play', san: 'Nf3' } },
          { fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2', ask: 'Play Bc4.', goal: { type: 'play', san: 'Bc4' } },
          { fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2', ask: 'Play d4.', goal: { type: 'play', san: 'd4' } },
        ],
      },
      {
        id: 'symbols', title: 'Takes, check and mate',
        idea: 'An x means the move takes something: Nxe5 is "knight takes on e5". A + at the end means check, and # means checkmate. A pawn that takes is written with the file it came from: exd5.',
        tasks: [
          { fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 2 3', ask: 'Play Nxe5.', goal: { type: 'play', san: 'Nxe5' } },
          { fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 2 3', ask: 'Play Bxf7+.', goal: { type: 'play', san: 'Bxf7+' } },
          { fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', ask: 'Play Ra8#.', goal: { type: 'play', san: 'Ra8#' } },
        ],
      },
      {
        id: 'writing', title: 'Write it yourself',
        idea: 'Now the other way round: a move is shown on the board with an arrow, and you say how it is written. Castling is O-O on the short side and O-O-O on the long side; a promotion adds = and the new piece.',
        tasks: [
          { fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', ask: 'How is the move on the arrow written?', goal: { type: 'choose', show: 'g1f3', options: ['Nf3', 'Ng3', 'f3'] } },
          { fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 2 3', ask: 'How is the move on the arrow written?', goal: { type: 'choose', show: 'c4f7', options: ['Bf7', 'Bxf7', 'Bxf7+'] } },
          { fen: '4k3/8/8/8/8/8/8/R3K2R w KQ - 0 1', ask: 'How is the move on the arrow written?', goal: { type: 'choose', show: 'e1g1', options: ['O-O-O', 'O-O', 'Kg1'] } },
          { fen: 'k7/4P3/8/8/8/8/8/K7 w - - 0 1', ask: 'How is the move on the arrow written?', goal: { type: 'choose', show: 'e7e8q', options: ['e8', 'Qe8+', 'e8=Q+'] } },
        ],
      },
      {
        id: 'notation-all', title: 'All of notation, taken apart',
        idea: 'The Notation screen writes down every move you make on its board and takes it apart symbol by symbol, with a lesson for each rule — including the rare ones, like two knights that can reach the same square.',
        link: { section: 'notation', label: 'Open Notation' },
      },
    ],
  },
  {
    id: 'safety',
    title: 'Keep your pieces',
    blurb: 'What pieces are worth, and the question to ask before every move.',
    lessons: [
      {
        id: 'values', title: 'What the pieces are worth',
        idea: 'Count in points: a pawn is 1, a knight 3, a bishop 3, a rook 5 and a queen 9. The king cannot be traded, so it has no number. Swapping a knight for a rook wins you two points; giving a queen for a knight loses six.',
        tasks: [
          { fen: 'k7/8/8/8/1n1Q3r/8/8/K7 w - - 0 1', ask: 'Your queen can take the knight or the rook. Take the one worth more.', goal: { type: 'moves', moves: ['d4h4'] } },
        ],
      },
      {
        id: 'free', title: 'Take what is free',
        idea: 'A piece is free when it is attacked and nothing defends it. Before you take, look at who can take back: a defended piece is not free unless you take it with something worth less.',
        tasks: [
          { fen: 'k7/8/p7/1n3n2/8/3Q4/8/K7 w - - 0 1', ask: 'Both knights can be taken. One of them is defended. Take the free one.', goal: { type: 'win' } },
        ],
      },
      {
        id: 'loose', title: 'Is it safe?',
        idea: 'Before every move, ask two questions. What does my opponent want to do next? And is anything of mine attacked and not defended? Most games between beginners are lost to a piece left where it could be taken — not to a clever plan.',
        tasks: [
          { fen: 'k7/8/8/3p4/4N3/8/8/K7 w - - 0 1', ask: 'Your knight is attacked by a pawn. Move it somewhere it cannot be taken.', goal: { type: 'safe' } },
          { fen: 'k7/8/8/8/8/2b5/8/4R2K w - - 0 1', ask: 'The bishop attacks your rook. Save it.', goal: { type: 'safe' } },
          { fen: 'k7/8/8/3q4/8/8/3N4/K7 w - - 0 1', ask: 'The queen attacks your knight. Most knight moves land on another square she attacks. Find a safe one.', goal: { type: 'safe' } },
        ],
      },
      {
        id: 'hanging', title: 'Punish a loose piece',
        idea: 'Your opponent forgets to ask "is it safe?" too. These are real positions from real games where somebody left a piece loose. Find it and take it.',
        pack: { theme: 'hangingPiece', max: 900, count: 5 },
      },
    ],
  },
  {
    id: 'mates',
    title: 'Checkmate patterns',
    blurb: 'The mates that come up again and again.',
    lessons: [
      {
        id: 'mate-one', title: 'Mate in one',
        idea: 'Look at every check you have. For each one, ask where the king could go, what could block and what could take the checking piece. If the answer to all three is "nothing", it is mate.',
        tasks: [
          { fen: '6k1/5ppp/8/8/8/8/8/R5K1 w - - 0 1', ask: 'Mate in one.', goal: { type: 'mate' } },
        ],
        pack: { theme: 'mateIn1', max: 900, count: 5 },
      },
      {
        id: 'back-rank', title: 'The back rank',
        idea: 'A king behind its own unmoved pawns has no way out. A rook or queen landing on its back row is then mate. It is why strong players give their king an escape square — a pawn moved one step — before it is needed.',
        pack: { theme: 'backRankMate', max: 1100, count: 5 },
      },
      {
        id: 'basic-mates', title: 'Mating with queen and with rook',
        idea: 'With a queen or a rook and your king against a bare king you must be able to mate. The Endgames screen teaches the method for each — and its defender gives nothing away.',
        link: { section: 'endgames', label: 'Open Endgames' },
      },
      {
        id: 'mate-two', title: 'Mate in two',
        idea: 'A check that forces the king to a square where a second check is mate. Start with every check, and for each one look at the only replies.',
        pack: { theme: 'mateIn2', max: 1200, count: 4 },
      },
    ],
  },
  {
    id: 'tactics',
    title: 'Tactics',
    blurb: 'Forks, pins, skewers and discovered attacks — how material is won.',
    lessons: [
      {
        id: 'fork', title: 'The fork',
        idea: 'One piece attacking two at once. Your opponent can only save one of them. Knights are the great forkers, because their attack is hard to see coming.',
        pack: { theme: 'fork', max: 1000, count: 5 },
      },
      {
        id: 'pin', title: 'The pin',
        idea: 'A piece that cannot move without uncovering something more valuable behind it — the king, or a piece worth more. A pinned piece is a piece that is not really defending anything.',
        pack: { theme: 'pin', max: 1100, count: 5 },
      },
      {
        id: 'skewer', title: 'The skewer',
        idea: 'A pin the other way round: the more valuable piece is in front. It has to move, and the piece behind it falls.',
        pack: { theme: 'skewer', max: 1200, count: 4 },
      },
      {
        id: 'discovered', title: 'The discovered attack',
        idea: 'Move one piece out of the way and another one behind it attacks. The piece that moved can make its own threat at the same time — two attacks with one move.',
        pack: { theme: 'discoveredAttack', max: 1200, count: 4 },
      },
    ],
  },
  {
    id: 'opening',
    title: 'Starting a game',
    blurb: 'The three rules of the opening, then a first opening to learn.',
    lessons: [
      {
        id: 'principles', title: 'Centre, pieces out, king safe',
        idea: 'In the first ten moves: put a pawn or two in the centre; bring the knights and bishops out towards the middle; castle. Do not bring the queen out early — she gets chased — and do not move the same piece twice without a reason.',
        tasks: [
          { fen: 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1', ask: 'Start the game with a pawn move that takes a share of the centre.', goal: { type: 'moves', moves: ['e2e4', 'd2d4'] } },
          { fen: 'rnbqkbnr/pppp1ppp/8/4p3/4P3/8/PPPP1PPP/RNBQKBNR w KQkq e6 0 2', ask: 'Bring a knight or a bishop out towards the centre.', goal: { type: 'moves', moves: ['g1f3', 'b1c3', 'f1c4', 'f1b5'] } },
          { fen: 'r1bqk1nr/pppp1ppp/2n5/2b1p3/2B1P3/5N2/PPPP1PPP/RNBQK2R w KQkq - 4 4', ask: 'Your king is still in the middle of the board. Make it safe.', goal: { type: 'play', san: 'O-O' } },
          { fen: 'rnbqkbnr/pppp1ppp/8/4p2Q/4P3/8/PPPP1PPP/RNB1KBNR b KQkq - 1 2', ask: 'You are Black. White’s queen has come out early and attacks your pawn on e5. Defend it while bringing a piece out.', goal: { type: 'moves', moves: ['b8c6'] } },
        ],
      },
      {
        id: 'first-opening', title: 'A first opening',
        idea: 'Learn one opening for White and one answer for Black, and play them every game. The Italian Game is a good first one for White: it follows every rule above. Against 1.e4 as Black, answering 1...e5 and bringing your knights out does the same.',
        link: { section: 'openings', label: 'Learn the Italian Game, step by step', opening: 'italian-game' },
      },
    ],
  },
  {
    id: 'endgames',
    title: 'Finishing a game',
    blurb: 'Kings and pawns, and turning an extra piece into a win.',
    lessons: [
      {
        id: 'kp', title: 'King and pawn',
        idea: 'With few pieces left the king becomes a fighting piece. Put it in front of your pawn, not behind it. The Endgames screen has the five positions every player has to know, refereed by a solved table.',
        link: { section: 'endgames', label: 'Open Endgames' },
      },
      {
        id: 'review-games', title: 'Now play, and learn from your games',
        idea: 'Play a game, and the app reviews it when it ends: your best moment, your biggest mistake and one thing to practise. The Weak spots puzzles are then aimed at what goes wrong in your own games.',
        link: { section: 'play', label: 'Play a game' },
      },
    ],
  },
];

/** Every lesson, in course order, with its stage. */
function courseLessons() {
  const out = [];
  for (const stage of COURSE) for (const lesson of stage.lessons) out.push({ ...lesson, stage: stage.id });
  return out;
}

/** The lesson with this id, or null. */
function courseLesson(id) {
  return courseLessons().find((l) => l.id === id) ?? null;
}

/** What is stored, with anything an older copy is missing filled in. */
function courseData(stored) {
  const d = stored && typeof stored === 'object' ? stored : {};
  return {
    lessons: d.lessons && typeof d.lessons === 'object' ? d.lessons : {},
    // { rules: 'yes'|'some'|'no', online: 'yes'|'no', at } — the welcome's answers.
    profile: d.profile && typeof d.profile === 'object' ? d.profile : null,
    // { at, level, results: [{ rating, ok }] } — the placement puzzles.
    placement: d.placement && typeof d.placement === 'object' ? d.placement : null,
    // The stage the placement said to begin at.
    start: typeof d.start === 'string' ? d.start : null,
  };
}

/** How far through a stage: { done, of }. */
function courseStageProgress(data, stage) {
  const lessons = stage.lessons;
  return { done: lessons.filter((l) => data.lessons[l.id]?.done).length, of: lessons.length };
}

/**
 * The next lesson to do: the first not done, from the stage the placement
 * started you at, and then any left before it. Null when all are done.
 */
function courseNext(data) {
  const all = courseLessons();
  const from = Math.max(0, all.findIndex((l) => l.stage === data.start));
  const order = [...all.slice(from), ...all.slice(0, from)];
  return order.find((l) => !data.lessons[l.id]?.done) ?? null;
}

/**
 * Where the placement says to begin, from the welcome's answers and the
 * level the placement puzzles came to.
 */
function courseStartFor(profile, level) {
  if (!profile || profile.rules === 'no') return 'rules';
  if (profile.rules === 'some') return 'rules';
  if (level === null || level === undefined) return 'notation';
  if (level < 800) return 'safety';
  if (level < 1100) return 'mates';
  if (level < 1400) return 'tactics';
  return 'opening';
}

/** The placement's puzzle ratings: where it starts, and how far a puzzle moves it. */
const PLACEMENT = { start: 800, count: 5, low: 400, high: 1800 };

/**
 * The rating the next placement puzzle is aimed at. The level is moved after
 * every answer by the same rule as the Weak spots level, which moves quickly
 * while it has little to go on — so five puzzles go a long way.
 */
function placementTarget(level) {
  return Math.max(PLACEMENT.low, Math.min(PLACEMENT.high, Math.round(level)));
}

/**
 * Is this move right for this task, played from `fen`?
 *
 *   play  — exactly the move written in `san`
 *   moves — one of the moves listed
 *   legal — any legal move (the board refuses the rest)
 *   mate  — any move that is checkmate
 *   safe  — any move after which nothing can be taken for profit (safety.js)
 *   win   — a capture that comes out ahead, and leaves nothing loose behind
 *
 * Returns { ok, why } — `why` says what a wrong move did, where that can be
 * counted on the board: stalemate, a move that is not check, a piece left
 * loose. 'choose' is not a board task; see courseChoiceIsRight.
 */
function courseMoveIsRight(goal, fen, uci) {
  const board = new Board(fen);
  const move = moveFromUci(board, uci);
  if (!move) return { ok: false, why: 'That move is not legal here.' };
  const san = toSan(board, move);
  const after = new Board(fen);
  after.make(move);
  const outcome = after.outcome();
  if (goal.type === 'legal') return { ok: true, why: '' };
  if (goal.type === 'play') {
    if (san === goal.san) return { ok: true, why: '' };
    return { ok: false, why: `That move is written ${san}, not ${goal.san}.` };
  }
  if (goal.type === 'moves') {
    if (goal.moves.includes(uci)) return { ok: true, why: '' };
    return { ok: false, why: '' };
  }
  if (goal.type === 'mate') {
    if (outcome === 'checkmate') return { ok: true, why: '' };
    if (outcome === 'stalemate') return { ok: false, why: `${san} is stalemate: the king has no move but is not in check, and the game is a draw.` };
    if (after.inCheck()) return { ok: false, why: `${san} is check, but the king can get out of it.` };
    return { ok: false, why: `${san} is not even check.` };
  }
  if (goal.type === 'safe' || goal.type === 'win') {
    const danger = moveDanger(fen, uci);
    const safe = moveIsSafe(fen, uci);
    if (goal.type === 'safe') {
      if (safe) return { ok: true, why: '' };
      return { ok: false, why: danger ? dangerWords(danger, san) : `After ${san} something of yours can still be taken.` };
    }
    const gain = safetyCaptureValue(board, move);
    if (gain >= 200 && safe) return { ok: true, why: '' };
    if (moveFlags(move) & FLAG_CAPTURE) {
      return { ok: false, why: danger ? dangerWords(danger, san) : `${san} takes something, but it is taken back and you win nothing.` };
    }
    return { ok: false, why: `${san} does not take anything.` };
  }
  return { ok: false, why: '' };
}

/** The right option of a 'choose' task: the way the shown move is written. */
function courseChoiceAnswer(goal, fen) {
  const board = new Board(fen);
  const move = moveFromUci(board, goal.show);
  return move ? toSan(board, move) : null;
}
