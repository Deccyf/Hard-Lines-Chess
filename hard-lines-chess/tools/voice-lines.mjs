// Every sentence a lesson can say, by the file it is kept in: what
// tools/record-voice.py records, and what tests/voice.test.mjs holds the
// recordings to. On its own it prints them as JSON.
//
// WHAT IS NOT HERE IS NOT SAID when the recordings are used, rather than said
// in another voice: chiefly what is worked out about a mistake as it is made,
// and the positions out of the puzzle pack.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const read = (f) => readFileSync(new URL('../src/' + f, import.meta.url), 'utf8').replace(/^export /gm, '').replace(/^import .*$/gm, '');
const src = ['engine/bundle.js', 'notation.js', 'pgn.js', 'openings.js', 'store.js', 'daily.js', 'opening-traps.js', 'opening-plans.js', 'opening-deeper.js', 'model-games.js', 'opening-path.js', 'opening-more.js', 'course.js', 'speak.js'].map(read).join('\n');
const S = new Function('window', 'localStorage', 'navigator', src + `; return { OPENINGS, OPENING_PLANS, OPENING_TRAPS, COURSE, pathNodes, pathLines, deeperNodes, planNodes, trapItems, trapQuestion, modelGame, gameItems, beatsOf, voiceKey };`)({}, undefined, { language: 'en-GB' });
export const { voiceKey } = S;

/** What the screens say whatever the lesson. */
const ALWAYS = ['What do you play?', 'What is it for?', 'What is it about?', 'Yes.', 'One more try.', 'It is not a move of this line.', 'There is better.',
  'No, that is a different move.', 'See how.', 'Find the best move for White.', 'Find the best move for Black.', 'Try again.', 'Have another look.', 'And now?',
  'That was the third miss.', 'The moves you missed will come up in practice; have another go when they have.',
  'Lessons will be read to you like this.', 'Knight f3, then bishop c4.', 'This is how fast it will be.'];

export function voiceLines() {
  const packs = {};
  const add = (pack, ...texts) => { for (const t of texts) if (t) for (const b of S.beatsOf(t)) (packs[pack] ??= new Set()).add(b.said); };
  add('always', ...ALWAYS);
  // The short ones around a move are the same in every opening, so they are kept once.
  const move = (node) => {
    if (node.theirSan) add('moves', `They play ${node.theirSan}.`, `Now you play ${node.san}.`);
    add('moves', `You play ${node.san}.`, `Yes, ${node.san}.`, `${node.san}.`);
  };
  for (const o of S.OPENINGS) {
    add(o.id, `${o.name}.`, 'Your pawn has queened.', `You know the ${o.name}: the line, and what to do when they leave it.`);
    for (const { branch, at, nodes } of [...S.pathLines(o), ...S.deeperNodes(o), { branch: null, at: 0, nodes: S.planNodes(o) }]) {
      for (const node of nodes) { move(node); add(o.id, node.idea, node.theirIdea); }
      const first = nodes.find((n) => n.ply >= at);
      if (branch !== null && first?.theirSan) add(o.id, `They leave the line with ${first.theirSan}.`);
    }
    if (S.OPENING_PLANS[o.id]) add(o.id, `The plan, in a sentence: ${S.OPENING_PLANS[o.id].aim}`, S.OPENING_PLANS[o.id].aim);
    for (const trap of S.OPENING_TRAPS.filter((t) => t.opening === o.id)) {
      add(o.id, `${trap.name}.`, trap.why, trap.tempt && `Yes, ${trap.tempt} loses.`);
      for (const item of [...S.trapItems(trap), { node: S.trapQuestion(trap) }]) { add(o.id, item.ask, item.node.ask, item.node.idea); if (item.node.san) move(item.node); }
    }
    const game = S.modelGame(o);
    if (game) for (const { node } of S.gameItems(game)) add(o.id, node.ask, node.idea, `Yes, ${node.san}.`, `${node.san}.`);
  }
  for (const stage of S.COURSE) for (const lesson of stage.lessons) {
    add('course', lesson.idea);
    for (const task of lesson.tasks ?? []) {
      add('course', task.ask);
      for (const option of task.goal.options ?? []) add('course', `Yes: ${option}.`);
      if (task.goal.san) add('course', `Yes, ${task.goal.san}.`);
    }
  }
  // What two openings both say goes with the moves, which every lesson has.
  const met = new Map();
  for (const [id, lines] of Object.entries(packs)) if (id !== 'always') for (const l of lines) met.set(l, (met.get(l) ?? 0) + 1);
  for (const [l, n] of met) if (n > 1) packs.moves.add(l);
  // Said in every lesson, or already with the moves: not twice.
  const once = new Set([...packs.always, ...packs.moves]);
  for (const [id, lines] of Object.entries(packs)) if (id !== 'always' && id !== 'moves') for (const l of once) lines.delete(l);
  for (const l of packs.always) packs.moves.delete(l);
  return Object.fromEntries(Object.entries(packs).map(([id, lines]) => [id, [...lines].map((said) => ({ key: S.voiceKey(said), said }))]));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) console.log(JSON.stringify(voiceLines()));
