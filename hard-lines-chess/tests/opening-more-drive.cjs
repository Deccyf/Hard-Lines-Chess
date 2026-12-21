// After an opening's lessons, by taps in a real browser: the plan, a model
// game watched and stopped, a place your own games go wrong put right, the
// computer playing into an opening, and one count of days for all of it.
const { launch, serve, DIST, gotoSection } = require('./browser.cjs');
const path = require('path');
const SHOTS = process.env.SHOTS;
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('ok  ', name); } else { fail++; console.log('FAIL', name, extra); } };
(async () => {
  const srv = serve(path.join(DIST, 'pwa'), 8391);
  await srv.ready;
  const browser = await launch();
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1 })).newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('dialog', (d) => d.accept());
  const up = async (section) => { await page.goto(`${srv.url}/index.html`); await page.waitForFunction(() => typeof App !== 'undefined' && App.course && Store.ready && Path.view); await gotoSection(page, section); };
  const text = (sel) => page.textContent(sel);
  const shot = async (n) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${n}.png` }); };
  const item = async () => {
    await page.waitForFunction(() => !Path.run || !pathItem(Path.run) || Path.ready || Path.skip || !document.getElementById('pathOptions').hidden);
    if (await page.evaluate(() => Boolean(Path.skip))) {
      await page.click('#pathNext');
      await page.waitForFunction(() => Path.ready);
    }
    return page.evaluate(() => { const i = Path.run && pathItem(Path.run); return i && { type: i.type, uci: i.node.uci, san: i.node.san, answer: i.answer, key: i.node.key }; });
  };
  const tapOn = async (board, uci) => { await page.click(`${board} .sq[aria-label="${uci.slice(0, 2)}"]`); await page.click(`${board} .sq[aria-label="${uci.slice(2, 4)}"]`); };
  const tap = (uci) => tapOn('#pathBoard', uci);
  const right = async (it) => {
    const turn = await page.evaluate(() => Path.turn);
    if (it.answer) await page.evaluate((a) => [...document.querySelectorAll('#pathOptions button')].find((b) => b.textContent === a).click(), it.answer); else await tap(it.uci);
    await page.waitForFunction((t) => Path.turn !== t || !document.getElementById('pathNext').hidden, turn);
    if (await page.evaluate((t) => Path.turn === t, turn)) await page.click('#pathNext');
    await page.waitForFunction((t) => Path.turn !== t, turn);
  };
  const through = async () => { let it, n = 0; while (n++ < 40 && (it = await item())) await right(it); };

  // ── what now? ────────────────────────────────────────────────────────────
  await up('openings');
  await page.click('[data-path="italian-game"]');
  ok('three things after the lessons', (await page.locator('#pathMapAfterRows [data-after]').count()) === 3);
  await page.locator('#pathMapAfterRows').scrollIntoViewIfNeeded();
  await shot('after');
  await page.click('[data-after="plan"]');
  let it = await item();
  ok('the plan begins where the line ends', it.type === 'show' && it.san === await page.evaluate(() => planNodes(pathOpening('italian-game'))[0].san));
  await shot('plan');
  await through();
  ok('it ends with the plan in a sentence', /The plan, in a sentence/.test(await text('#pathReasons')));
  ok('its moves are remembered', await page.evaluate(() => planNodes(pathOpening('italian-game')).every((n) => pathData().moves[n.key])));
  await page.click('#pathNext');
  ok('and it is ticked', await page.isVisible('.done[data-after="plan"]'));

  // ── one count of days ────────────────────────────────────────────────────
  const day = () => page.evaluate(() => App.daily.days[dayKey()] ?? null);
  ok('some XP is not yet a day', await page.evaluate(() => pathData().goal > (pathData().days[dayKey()]?.xp ?? 0)) === ((await day()) === null));

  // ── a model game ─────────────────────────────────────────────────────────
  await page.click('[data-after="game"]');
  await page.waitForFunction(() => Path.skip && Path.view.board.fen() !== new Board().fen());
  ok('the game is played through by itself', /Watch, and find/.test(await text('#pathAsk')));
  await page.waitForTimeout(700);
  await shot('game-watch');
  it = await item();
  ok('and stops at a question', /What did White play here/.test(await text('#pathAsk')) && !it.key);
  const wrong = await page.evaluate((u) => { const b = Path.view.board; const m = b.legalMoves().find((x) => moveToUci(x) !== u && moveToUci(x).length === 4); return moveToUci(m); }, it.uci);
  await tap(wrong);
  ok('another move is told there is better', /There is better/.test(await text('#pathAnswer')), await text('#pathAnswer'));
  await tap(it.uci);
  await page.waitForSelector('#pathNext:not([hidden])');
  await shot('game-found');
  await page.click('#pathNext');
  await through();
  ok('it ends saying whose game it was, and on what terms', /CC BY-SA 4\.0/.test(await text('#pathReasons')) && (await page.getAttribute('#pathReasons a', 'href')).startsWith('https://lichess.org/'));
  await shot('game-end');
  await page.click('#pathNext');
  ok('a goal reached makes the day', (await day())?.by === 'openings', JSON.stringify(await page.evaluate(() => [pathData().goal, pathData().days, App.daily.days])));
  await gotoSection(page, 'today');
  ok('and Today knows, and still offers its session', await page.evaluate(() => { const t = document.getElementById('section-today').textContent; return /openings goal was reached/.test(t) && /Today’s session as well/.test(t); }));
  await shot('today-done');

  // ── a place your own games go wrong ──────────────────────────────────────
  await page.evaluate(async () => {
    const line = pathOpening('italian-game').line;
    const pgn = [...line.slice(0, 4), 'a3', 'Nf6'].map((s, i) => (i % 2 ? '' : `${i / 2 + 1}. `) + s).join(' ');
    App.history.games = [1, 2, 3].map((n) => ({ at: Date.now() - n * 1e6, band: 800, colour: 'white', result: 'l', plies: 6, control: 'none', pgn }));
    await Store.set('history', App.history); await Store.set('daily', App.daily);
  });
  await up('today');
  const todayFix = page.locator('#section-today button', { hasText: 'Fix it' });
  ok('Today offers to fix it', (await todayFix.count()) === 1);
  await gotoSection(page, 'openings');
  await page.waitForSelector('[data-fix]');
  await page.locator('[data-fix]').first().scrollIntoViewIfNeeded();
  await shot('fix-row');
  await page.locator('[data-fix]').first().click();
  it = await item();
  ok('the position is yours, and so is the move', /You have been here 3 times and played a3/.test(await text('#pathAsk')), await text('#pathAsk'));
  await shot('fix');
  await tap('a2a3');
  ok('the old move is known for it', /a3 is what you have been playing/.test(await text('#pathAnswer')), await text('#pathAnswer'));
  await through();
  ok('it ends asking for games', /Play some games/.test(await text('#pathReasons')));
  await page.click('#pathNext');
  ok('the report says it has been worked on', /You have worked on it/.test(await text('#deviationList')));
  await gotoSection(page, 'today');
  ok('and it is off Today', (await todayFix.count()) === 0);
  const since = (san) => page.evaluate((move) => {
    const pgn = [...pathOpening('italian-game').line.slice(0, 4), move, 'Nf6'].map((s, i) => (i % 2 ? '' : `${i / 2 + 1}. `) + s).join(' ');
    App.history.games.unshift({ at: Date.now() + App.history.games.length, band: 800, colour: 'white', result: 'l', plies: 6, control: 'none', pgn });
    forgetDeviations();
  }, san);
  await since('Bc4');
  await gotoSection(page, 'openings');
  ok('a game that went right is counted', /1 game reached this position, and you played Bc4 in 1/.test(await text('#deviationList')), await text('#deviationList'));
  await since('a3');
  await gotoSection(page, 'today');
  ok('and one that went wrong again brings it back', (await todayFix.count()) === 1);

  // ── playing it against the computer ──────────────────────────────────────
  await gotoSection(page, 'openings');
  await page.click('[data-path="caro-kann-classical"]');
  await page.click('[data-after="play"]');
  ok('Play opens, with your side of it', await page.evaluate(() => Play.myColour === BLACK && Play.game.opening === 'caro-kann-classical' && document.getElementById('playOpening').offsetParent !== null));
  await page.waitForFunction(() => Play.moves.length === 1 && !Play.thinking);
  ok('the computer plays into it', await page.evaluate(() => Play.moves[0].uci === 'e2e4'));
  await tapOn('#playBoard', 'c7c6');
  await page.waitForFunction(() => Play.moves.length === 3 && !Play.thinking);
  ok('and goes on', /still in the opening/.test(await text('#playOpeningText')) && await page.evaluate(() => openingMap(pathOpening('caro-kann-classical')) && openingStanding(openingMap(pathOpening('caro-kann-classical')), Play.moves.map((m) => m.uci), false).state === 'in'));
  await shot('play-in');
  await tapOn('#playBoard', 'a7a6');
  await page.waitForFunction(() => Play.moves.length >= 4);
  ok('leaving it is said, with what it plays', /You left the Caro-Kann.* at 2… a6: it plays d5/.test(await text('#playOpeningText')), await text('#playOpeningText'));
  await page.waitForFunction(() => Play.moves.length === 5 && !Play.thinking, null, { timeout: 30000 });
  ok('and the game carries on', true);
  await shot('play-left');
  await page.click('#playOpeningStop');
  ok('it can be stopped', !(await page.isVisible('#playOpening')) && await page.evaluate(() => Play.opening === null));

  await browser.close();
  srv.stop();
  ok('nothing on the page threw', errors.length === 0, errors.join(' | '));
  console.log(`${pass} checks, ${fail} failed`);
  if (fail) { console.log('FAILED'); process.exit(1); }
})().catch((e) => { console.log('FAILED', e); process.exit(1); });
