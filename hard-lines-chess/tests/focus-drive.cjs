// On a phone, what you are in the middle of has the screen: the welcome, a
// game, its end, and each kind of practice. That each takes it, says right or
// wrong, can be left, and gives the menus back.
const { launch, serve, DIST } = require('./browser.cjs');
const path = require('path');
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('ok  ', name); } else { fail++; console.log('FAIL', name, extra); } };
(async () => {
  const srv = serve(path.join(DIST, 'pwa'), 8399);
  await srv.ready;
  const browser = await launch();
  const errors = [];
  const open = async (width) => {
    const page = await (await browser.newContext({ viewport: { width, height: 844 }, reducedMotion: 'reduce' })).newPage();
    page.setDefaultTimeout(8000);
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('dialog', (d) => d.accept());
    await page.goto(`${srv.url}/index.html`);
    await page.waitForFunction(() => typeof App !== 'undefined' && App.ready);
    return page;
  };
  const page = await open(390);
  const menus = () => page.evaluate(() => document.getElementById('tabs').getClientRects().length > 0);
  const go = (id) => page.evaluate((s) => show(s), id);
  const move = async (board, uci) => { await page.click(`#${board} .sq[aria-label="${uci.slice(0, 2)}"]`); await page.click(`#${board} .sq[aria-label="${uci.slice(2, 4)}"]`); };
  const text = (sel) => page.textContent(sel);
  const wide = () => page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
  const leaves = async (name) => { ok(`${name} has the screen`, !(await menus()) && (await wide()) <= 0); await page.click('#focusLeave'); ok(`${name} can be left, and the menus are back`, await menus()); };

  // ── the welcome ──────────────────────────────────────────────────────────
  ok('a new copy opens on one question, and nothing else', !(await menus()) && (await page.locator('#section-today button:visible').count()) === 5);
  await page.click('[data-answer="rules:some"]');
  ok('then the next', /played games before/.test(await text('#welcome')));
  await page.click('[aria-label="Back to the last question"]');
  ok('which can be gone back from', /how all the pieces move/.test(await text('#welcome')));
  await page.click('#welcomeLater');
  ok('or it can all wait', await menus() && !(await page.isVisible('#welcome')) && await page.isVisible('#newCopy'));
  await page.reload();
  await page.waitForFunction(() => typeof App !== 'undefined' && App.ready);
  ok('and is not asked again', await menus() && await page.evaluate(() => !App.prefs.warn && !App.course.start));

  await page.evaluate(async () => {
    App.course.profile = null; await Store.set('course', App.course);
    pathRemember(pathData(), pathNodes(OPENINGS[0])[0].key, true, 1); pathData().done['italian-game/1'] = { at: 1, right: 1, of: 1, times: 1 };
    await Store.set('openings', App.openings);
  });
  await page.reload();
  await page.waitForFunction(() => typeof App !== 'undefined' && App.ready);
  ok('nor of somebody who has only learnt openings here', await menus() && !(await page.isVisible('#welcome')));

  // ── a game ───────────────────────────────────────────────────────────────
  await go('play');
  ok('a game is chosen before there is a board', await page.isVisible('#playStart') && !(await page.isVisible('#playBoard')));
  await page.selectOption('#timeControl', { index: 1 });
  await page.click('#asBlack');
  await page.waitForTimeout(700);
  ok('and nothing runs until it is begun', await page.evaluate(() => Play.moves.length === 0 && !Play.thinking && !Play.clock.ticker));
  await page.click('#asWhite');
  await page.click('#playStart');
  ok('then there is a board, and not the choices', await page.isVisible('#playBoard') && !(await page.isVisible('#bandSelect')) && !(await menus()) && await page.evaluate(() => Boolean(Play.clock.ticker)));
  for (const uci of ['e2e4', 'g1f3']) { await move('playBoard', uci); await page.waitForFunction(() => !Play.thinking && Play.view.board.turn === WHITE, null, { timeout: 30000 }); }
  await page.click('#focusLeave');
  ok('it can be left as it stands', await menus() && await page.isVisible('#playResume'));
  await page.click('#playResume');
  ok('and gone back to', await page.isVisible('#playBoard') && await page.evaluate(() => Play.moves.length === 4));
  await page.click('#playResign');
  ok('it ends on what it came to', /You lost/.test(await text('#playDone')) && await page.isVisible('#playNew') && await page.evaluate(() => document.getElementById('playDone').getBoundingClientRect().top < document.getElementById('playBoard').getBoundingClientRect().top));
  await page.waitForSelector('#playReview:not([hidden])');
  await page.click('#playReview');
  await page.waitForFunction(() => document.querySelector('#playSummary .summary-card, #playSummary .note:not(:empty)') && !/Reviewing/.test(document.getElementById('playSummary').textContent), null, { timeout: 60000 });
  // One card is always there. The others are not, in two moves against an opponent that plays as it likes.
  ok('and is reviewed when asked, for somebody who has that off', /Your biggest mistake/.test(await text('#playSummary')), await text('#playSummary'));
  await page.click('#playNew');
  ok('another starts at once', await page.evaluate(() => Play.stage === 'game' && !Play.over && !Play.moves.length));
  await page.click('#focusLeave');

  // ── practice ─────────────────────────────────────────────────────────────
  await go('weak');
  await page.click('#weakStart');
  await page.waitForFunction(() => Weak.current && Weak.view.interactive);
  const wrong = await page.evaluate(() => moveToUci(Weak.view.board.legalMoves().find((m) => moveToUci(m) !== Weak.current.opened.line[0].uci && moveToUci(m).length === 4)));
  await move('weakBoard', wrong);
  ok('a wrong move is red', await page.isVisible('#weakDock.bad'));
  await page.click('#weakShow');
  ok('Next is on the screen, whatever the answer had to say', await page.evaluate(() => { const r = document.getElementById('weakNext').getBoundingClientRect(); return r.height > 30 && r.bottom <= innerHeight; }));
  await page.click('#weakNext');
  ok('and the next one starts clean', await page.evaluate(() => !document.getElementById('weakDock').matches('.good, .bad')) && await page.evaluate(() => parseInt(document.getElementById('focusFill').style.width, 10) === 10));
  await leaves('a set of puzzles');
  ok('it says how far it got', /0\/1/.test(await text('#weakDone')));

  await go('endgames');
  await page.locator('#endgameList button').last().click();
  ok('an endgame opens at its top', await page.evaluate(() => scrollY === 0));
  await leaves('an endgame');
  await go('storm');
  await page.click('#stormStart');
  await page.evaluate(() => { const right = Storm.current.uci; onStormMove({ move: Storm.view.board.legalMoves().find((m) => moveToUci(m) === right) }); });
  await leaves('a timed round');
  ok('and says what it came to', /1solved/.test((await text('#stormDone')).replace(/\s/g, '')));
  await go('vision');
  await page.click('#visionStart');
  await leaves('a vision round');
  await go('watch');
  await page.click('#watchBots');
  await leaves('a game being watched');
  await go('drills');
  ok('no drills yet is not a dead end', await page.isVisible('#drillEmptyRow [data-show="play"]'));
  await page.evaluate(() => { App.drills.items = [{ fen: new Board().fen(), side: 'white', played: 'a3', best: { san: 'e4', uci: 'e2e4' }, card: SRS.fresh() }]; Drill.current = null; renderDrills(); });
  await page.click('#drillStart');
  await move('drillBoard', 'e2e4');
  ok('a drill right is green', await page.isVisible('#drillDock.good'));
  await leaves('a drill');

  // ── the course has the two that lost their tabs ──────────────────────────
  await go('course');
  ok('Learn has four tabs', (await page.locator('#subtabs button').count()) === 4);
  await page.click('#section-course [data-show="vision"]');
  ok('and the course has the others', await page.isVisible('#visionStart') && await page.evaluate(() => document.querySelector('#subtabs .on').id === 'tab-course'));
  await page.click('#section-vision .back-link');
  ok('and a way back', await page.isVisible('#coursePath'));

  // ── a wide screen has room for both ──────────────────────────────────────
  const desk = await open(1100);
  await desk.click('#welcomeLater');
  await desk.evaluate(() => show('play'));
  ok('on a wide screen the board and the choices are side by side', await desk.isVisible('#playBoard') && await desk.isVisible('#bandSelect') && !(await desk.isVisible('#playStart')) && await desk.isVisible('#warnToggle'));
  await desk.evaluate(() => { show('endgames'); document.querySelector('#endgameList button').click(); });
  ok('and practice keeps the menus', await desk.isVisible('#tab-endgames') && await desk.isVisible('#endgameBoard'));

  await browser.close();
  srv.stop();
  ok('nothing on the page threw', errors.length === 0, errors.join(' | '));
  console.log(`${pass} checks, ${fail} failed`);
  if (fail) { console.log('FAILED'); process.exit(1); }
})().catch((e) => { console.log('FAILED', e); process.exit(1); });
