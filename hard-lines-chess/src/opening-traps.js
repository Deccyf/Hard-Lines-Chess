// ── traps, to play out ─────────────────────────────────────────────────────
//
// openings.js tells you about traps in prose. These are the ones that can be
// played: a position from your own side of an opening in the repertoire, in
// which one natural move loses something at once.
//
//   punish — THEY have just played it. `line` ends with their mistake, and
//            `win` is what follows: your move, their reply, your move…
//   avoid  — it is YOUR natural move. `line` ends with their last move,
//            `tempt` is the mistake, `win` is how THEY punish it, and `right`
//            is every move that is about as good as the best one.
//            (A punish may have `right` too, where two moves win alike.)
//
// Not every opening has one here. Several of the warnings in openings.js are
// advice — what to do when bored, when not to push — and advice made into a
// puzzle would be a puzzle with a made-up answer.
//
// ALL OF IT IS CHECKED BY A STRONGER JUDGE. tools/verify-traps.mjs asks
// Stockfish about each: that the first punishing move is the best one and
// clearly ahead of the next, that the mistake costs what it is said to, that
// `right` is right. tests/opening-traps.test.mjs holds the moves and the
// counted claims to the board on every run.
//
// Classic script: declares OPENING_TRAPS and nothing else.
const OPENING_TRAPS = [
  {
    id: 'legal', opening: 'italian-game', kind: 'punish', name: 'The queen they should not take',
    line: ['e4', 'e5', 'Nf3', 'd6', 'Bc4', 'Bg4', 'Nc3', 'g6'], win: ['Nxe5', 'Bxd1', 'Bxf7+', 'Ke7', 'Nd5#'],
    ask: 'Their bishop pins your knight to your queen, and nothing of theirs is out to help. Find the move that ignores the pin.',
    why: 'The knight goes anyway. If they take the queen, the bishop and both knights give mate in the middle of the board; if they do not, you have won a pawn for nothing.',
  },
  {
    id: 'pinned-knight', opening: 'french-exchange', kind: 'avoid', name: 'The pin you forgot',
    line: ['e4', 'e6', 'd4', 'd5', 'exd5', 'exd5', 'Nf3', 'Bg4'], tempt: 'Ne5', win: ['Bxd1'], right: ['Nc3', 'h3', 'Be3', 'Bd3', 'Be2', 'c3', 'Bb5+', 'g3', 'a4', 'a3', 'Qe2+', 'c4', 'Nbd2'],
    ask: 'The knight would love to go to e5, and e5 is a fine square.',
    why: 'The knight was all that stood between the bishop on g4 and your queen. Break the pin first.',
  },
  {
    id: 'queen-c6', opening: 'scandinavian-nc3', kind: 'punish', name: 'The queen on the wrong square',
    line: ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qc6'], win: ['Bb5', 'Qxb5', 'Nxb5'],
    ask: 'The queen has run to c6. Look at what else stands on her diagonal.',
    why: 'She is pinned to her own king by a bishop your knight defends. She can take it, and the knight takes her.',
  },
  {
    id: 'smothered', opening: 'caro-kann-classical', kind: 'avoid', name: 'Mate on move six',
    line: ['e4', 'c6', 'd4', 'd5', 'Nc3', 'dxe4', 'Nxe4', 'Nd7', 'Qe2'], tempt: 'Ngf6', win: ['Nd6#'], right: ['Ndf6', 'Qc7', 'Nb6', 'e6', 'Qa5+'],
    ask: 'You were going to bring the king’s knight out, and the queen on e2 looks clumsy.',
    why: 'The queen on e2 pins your e-pawn, so nothing can take a knight on d6 — and your own pieces shut the king in.',
  },
  {
    id: 'elephant', opening: 'queens-gambit-declined', kind: 'punish', name: 'The pin that was not one',
    line: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Nbd7', 'cxd5', 'exd5', 'Nxd5'], win: ['Nxd5', 'Bxd8', 'Bb4+'],
    ask: 'White took on d5, trusting that your knight is pinned to your queen. Is it?',
    why: 'Take anyway. They win your queen, and the check on b4 wins it straight back: the only block is their own queen. You come out a piece ahead.',
  },
  {
    id: 'englund', opening: 'london-system', kind: 'avoid', name: 'Defending the rook the wrong way',
    line: ['d4', 'e5', 'dxe5', 'Nc6', 'Nf3', 'Qe7', 'Bf4', 'Qb4+', 'Bd2', 'Qxb2'], tempt: 'Bc3', win: ['Bb4', 'Qd2', 'Bxc3', 'Qxc3', 'Qc1#'], right: ['Nc3'],
    ask: 'The queen has taken on b2 and looks at your rook. The bishop can hit her and defend it in one move.',
    why: 'The bishop on d2 was guarding c1. Once it is traded off, the queen lands there and it is mate. Bring the knight to c3 and she has nothing to take.',
  },
  {
    id: 'vienna-fork', opening: 'vienna-game', kind: 'avoid', name: 'The pawn that forks two pieces',
    line: ['e4', 'e5', 'Nc3', 'Nf6', 'Bc4', 'Nxe4', 'Nxe4', 'd5'], tempt: 'Ng3', win: ['dxc4'], right: ['Bd3', 'Bb5+'],
    ask: 'One pawn attacks your knight and your bishop. The knight is the piece that is worth saving — or is it?',
    why: 'Saving the knight loses the bishop and leaves you a pawn down. Move the bishop to d3 instead: when they take the knight, the bishop takes back, and everything is level.',
  },
  {
    id: 'noah', opening: 'ruy-lopez-d3', kind: 'avoid', name: 'The bishop with no way home',
    line: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'd6', 'd4', 'b5', 'Bb3', 'Nxd4', 'Nxd4', 'exd4'], tempt: 'Qxd4', win: ['c5', 'Qd5', 'Be6', 'Qc6+', 'Bd7', 'Qd5', 'c4'], right: ['c3', 'a4', 'O-O', 'Bd5'],
    ask: 'The pawn on d4 is there to be taken back.',
    why: 'The c-pawn gains a move on your queen, and then another on your bishop: the pawns close round it and it is lost. This is the Noah’s Ark trap.',
  },
  {
    id: 'dutch-mate', opening: 'stonewall-dutch', kind: 'avoid', name: 'The bishop you must not take',
    line: ['d4', 'f5', 'Bg5', 'h6', 'Bh4', 'g5', 'e3'], tempt: 'gxh4', win: ['Qh5#'], right: ['Bg7', 'Nf6', 'Kf7', 'Rh7'],
    ask: 'You chased the bishop, and they have simply left it there.',
    why: 'e3 opened the queen’s road to h5, and your f- and g-pawns have both left the diagonal to your king. Deal with h5 first. Better still, do not chase the bishop at all.',
  },
  {
    id: 'milner-barry', opening: 'french-rubinstein', kind: 'avoid', name: 'The pawn on d4',
    line: ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3', 'Nc6', 'Nf3', 'Qb6', 'Bd3', 'cxd4', 'cxd4'], tempt: 'Nxd4', win: ['Nxd4', 'Qxd4', 'Bb5+'], right: ['Bd7'],
    ask: 'You attack d4 twice, and White defends it once. The count says take.',
    why: 'The count is right and the pawn is still not free: your queen ends on d4, and the bishop leaves d3 with check, uncovering White’s queen. Play ...Bd7 first and the check is gone.',
  },
  {
    id: 'slav-b5', opening: 'slav-defence', kind: 'avoid', name: 'Holding on to the extra pawn',
    line: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'dxc4', 'e3', 'b5', 'a4'], tempt: 'a6', win: ['axb5', 'cxb5', 'Nxb5', 'axb5', 'Rxa8'], right: ['b4'],
    ask: 'White hits your chain of pawns. One more pawn would hold it.',
    why: 'The a-pawn is pinned to your rook, so it holds nothing. Push past with ...b4 and the knight has to move.',
  },
  {
    id: 'kid-e5', opening: 'kings-indian-defence', kind: 'punish', name: 'One attacker, no defenders',
    line: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2', 'e5', 'O-O', 'Nc6', 'dxe5', 'dxe5', 'Nxe5'], win: ['Nxe5'], right: ['Nxe5', 'Qxd1'],
    ask: 'White has taken a pawn in the centre. Count what defends the piece that took it.',
    why: 'Nothing does. A piece for a pawn, for one count.',
  },
  {
    id: 'english-queen', opening: 'english-four-knights', kind: 'avoid', name: 'Which piece takes back',
    line: ['c4', 'e5', 'Nc3', 'Nf6', 'Nf3', 'Nc6', 'g3', 'd5', 'cxd5'], tempt: 'Qxd5', win: ['Nxd5'], right: ['Nxd5'],
    ask: 'A pawn to take back, and two pieces that can do it.',
    why: 'The knight on c3 already looks at d5. Whatever takes back there can be taken, so let it be the knight and not the queen.',
  },
  {
    id: 'scholar-g6', opening: 'scholars-mate-defence', kind: 'avoid', name: 'Hitting the queen too early',
    line: ['e4', 'e5', 'Qh5'], tempt: 'g6', win: ['Qxe5+', 'Qe7', 'Qxh8'], right: ['Nc6', 'd6', 'Qe7', 'Nf6', 'Qf6'],
    ask: 'The queen is out on move two. A pawn can chase her at once.',
    why: 'She takes on e5 with check, and the hole on g7 leads straight to your rook. Defend e5 first.',
  },
  {
    id: 'scholar-nd4', opening: 'scholars-mate-defence', kind: 'avoid', name: 'The fork that forgets f7',
    line: ['e4', 'e5', 'Qh5', 'Nc6', 'Bc4', 'g6', 'Qf3'], tempt: 'Nd4', win: ['Qxf7#'], right: ['Nf6', 'Qf6', 'Qe7', 'f5', 'Nh6'],
    ask: 'Your knight can jump to d4 and hit the queen and c2 at the same time.',
    why: 'She is not running away, she is looking at f7. Block with the knight on f6, and ...Nd4 is there next move.',
  },
  {
    id: 'qga-b5', opening: 'queens-gambit-accepted', kind: 'punish', name: 'The pawn they try to keep',
    line: ['d4', 'd5', 'c4', 'dxc4', 'e3', 'b5', 'a4', 'c6', 'axb5', 'cxb5'], win: ['Qf3', 'Nc6', 'Qxc6+'],
    ask: 'They have kept the pawn, and moved three pawns to do it. What have those pawns uncovered?',
    why: 'The long diagonal, with the rook at the end of it. The only block is a knight that nothing defends.',
  },
  {
    id: 'petrov-copy', opening: 'petrov-as-white', kind: 'punish', name: 'The copycat',
    line: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'Nxe4', 'Qe2', 'Nf6'], win: ['Nc6+', 'Be7', 'Nxd8'],
    ask: 'They copied you, and then ran with the knight. Your queen, your knight and their king are on one file.',
    why: 'Any knight move is check from the queen behind it — so go where the knight hits the most. On c6 it attacks their queen, and the check has to be answered first.',
  },
  {
    id: 'kid-b2', opening: 'london-vs-kid', kind: 'punish', name: 'The pawn on b2',
    line: ['d4', 'Nf6', 'Bf4', 'g6', 'e3', 'c5', 'Nf3', 'Qb6', 'Nc3', 'Qxb2'], win: ['Nb5'],
    ask: 'The queen has taken on b2. She has left something behind her.',
    why: 'The knight and the bishop both look at c7, and nothing defends it. A check there forks the king and the rook.',
  },
  {
    id: 'london-b2', opening: 'vs-london-as-black', kind: 'avoid', name: 'Not every b2 is free',
    line: ['d4', 'd5', 'Bf4', 'c5', 'e3', 'Nc6', 'Nf3', 'Qb6', 'Nc3'], tempt: 'Qxb2', win: ['Nxd5'], right: ['cxd4'],
    ask: 'White has left b2 with nothing defending it, and it is what your queen came for.',
    why: 'The knight takes on d5 and looks at c7 together with the bishop, and nothing defends c7: the check there wins your rook. Take on d4 first, and leave b2 alone while a knight stands on c3.',
  },
  {
    id: 'damiano', opening: 'italian-game', kind: 'punish', name: 'The pawn on f6 that defended nothing',
    line: ['e4', 'e5', 'Nf3', 'f6', 'Nxe5', 'fxe5'], win: ['Qh5+', 'Ke7', 'Qxe5+', 'Kf7', 'Bc4+'],
    ask: 'They defended e5 with the f-pawn, and took your knight when you captured anyway. What did the f-pawn leave open?',
    why: 'The diagonal from h5 to their king. The knight costs them more than it is worth: queen and bishop chase a king that cannot castle.',
  },
  {
    id: 'shilling', opening: 'italian-game', kind: 'avoid', name: 'The fork that walks into mate',
    line: ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nd4', 'Nxe5', 'Qg5'], tempt: 'Nxf7', win: ['Qxg2', 'Rf1', 'Qxe4+', 'Be2', 'Nf3#'], right: ['Bxf7+'],
    ask: 'You took the free pawn, and the queen has come out at your knight. A fork of queen and rook is on the board.',
    why: 'They let you have it. The queen takes on g2 and then e4 with check, and your own pieces shut your king in. Take on f7 with the bishop, with check — or skip the pawn a move earlier and take the knight on d4.',
  },
  {
    id: 'caro-b7', opening: 'caro-kann-exchange', kind: 'punish', name: 'What the bishop stopped guarding',
    line: ['e4', 'c6', 'd4', 'd5', 'exd5', 'cxd5', 'Bd3', 'Nc6', 'c3', 'Nf6', 'Bf4', 'Bg4', 'Qb3', 'Bh5'], win: ['Qxb7'],
    ask: 'The bishop stepped back to h5 and kept its diagonal. What did it leave behind when it left c8?',
    why: 'The pawn on b7. The queen takes it, and the knight on c6 is next — it is defended by nothing now.',
  },
  {
    id: 'alapin-c3', opening: 'sicilian-alapin', kind: 'punish', name: 'One pawn too many',
    line: ['e4', 'c5', 'c3', 'Nf6', 'e5', 'Nd5', 'd4', 'cxd4', 'Nf3', 'dxc3'], win: ['Qxd5'],
    ask: 'They took a second pawn. The pawn that left d4 was standing in front of something.',
    why: 'It was blocking the d-file. With it gone your queen sees the knight on d5, and nothing defends it.',
  },
  {
    id: 'colle-fork', opening: 'colle-system', kind: 'punish', name: 'The push the Colle is built for',
    line: ['d4', 'd5', 'Nf3', 'Nf6', 'e3', 'Bf5', 'Bd3', 'Bxd3', 'Qxd3', 'e6', 'O-O', 'Bd6', 'Nbd2', 'O-O', 'e4', 'Nc6'], win: ['e5'],
    ask: 'They finished developing and did not look at your last move. What does the pawn on e4 threaten?',
    why: 'One more step forks the bishop and the knight. It is the reason e4 comes only once the pieces behind it are ready.',
  },
  {
    id: 'kia-fork', opening: 'kings-indian-attack', kind: 'punish', name: 'The bishop that stepped into the fork',
    line: ['Nf3', 'd5', 'g3', 'Nf6', 'Bg2', 'e6', 'O-O', 'Be7', 'd3', 'O-O', 'Nbd2', 'c5', 'e4', 'Bd6'], win: ['e5'],
    ask: 'The bishop has moved up to look at your king. Look at what stands beside it.',
    why: 'The pawn hits bishop and knight together. On e7 the bishop was out of its reach.',
  },
  {
    id: 'pirc-ng4', opening: 'pirc-150-attack', kind: 'punish', name: 'The knight that left too soon',
    line: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'e5', 'Nf3', 'Nbd7', 'Bc4', 'Ng4'], win: ['Ng5'],
    ask: 'Their knight has gone hunting before the king is safe. One move of yours makes two threats.',
    why: 'The knight and the bishop both hit f7, which only the king defends — and your queen now sees the knight on g4.',
  },
  {
    id: 'scandi-b5', opening: 'scandinavian-qd6', kind: 'punish', name: 'What ...a6 was for',
    line: ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qd6', 'd4', 'Nf6', 'Nf3', 'a6', 'Bc4', 'e6', 'O-O', 'Be7', 'Na4'], win: ['b5'],
    ask: 'The knight has gone to the edge of the board, level with its bishop.',
    why: 'The b-pawn forks them, and the pawn on a6 is behind it.',
  },
];
