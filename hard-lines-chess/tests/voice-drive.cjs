// Lessons read aloud, and the lessons on what people really play, by taps in a
// real browser. The browser here has no voices, so one is stood in for it that
// notes what it is asked to say and says it is finished a moment later: what
// it sounds like is not something this can hear.
const { launch, serve, DIST } = require('./browser.cjs');
const path = require('path');
const SHOTS = process.env.SHOTS;
let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => { if (cond) { pass++; console.log('ok  ', name); } else { fail++; console.log('FAIL', name, extra); } };
(async () => {
  const srv = serve(path.join(DIST, 'pwa'), 8401);
  await srv.ready;
  const browser = await launch();
  const page = await (await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: SHOTS ? 2 : 1 })).newPage();
  page.setDefaultTimeout(8000);
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript(() => {
    window.said = [];
    class Utterance { constructor(text) { this.text = text; } }
    let timer = null;
    const voice = { speak(u) { window.said.push(u.text); window.rate = u.rate; if (window.never) return; timer = setTimeout(() => u.onend?.(), 60); }, cancel() { clearTimeout(timer); window.cancelled = (window.cancelled ?? 0) + 1; }, getVoices: () => [{ lang: 'fr-FR', name: 'Non', localService: true }, { lang: 'en-GB', name: 'Yes', localService: true }] };
    Object.defineProperty(window, 'speechSynthesis', { value: voice, configurable: true });
    window.SpeechSynthesisUtterance = Utterance;
  });
  const up = async () => { await page.goto(`${srv.url}/index.html`); await page.waitForFunction(() => typeof App !== 'undefined' && App.ready); await page.evaluate(() => { App.course.profile ??= { skipped: true }; }); };
  const said = () => page.evaluate(() => window.said.splice(0));
  const quiet = () => page.waitForFunction(() => !Speech.waiting && !Speech.onBeat);
  const shot = async (n) => { if (SHOTS) await page.screenshot({ path: `${SHOTS}/${n}.png` }); };
  const tap = async (uci) => { await page.click(`#pathBoard .sq[aria-label="${uci.slice(0, 2)}"]`); await page.click(`#pathBoard .sq[aria-label="${uci.slice(2, 4)}"]`); };

  await up();
  await page.evaluate(() => { show('openings'); openPath(pathOpening('italian-game')); });
  await page.click('#pathStart');
  await page.waitForFunction(() => Path.ready);
  ok('nothing is said until it is asked for', (await said()).length === 0 && await page.isVisible('#pathLesson .voice'));
  await page.evaluate(() => { window.never = true; });
  await page.click('#pathLesson .voice');
  let words = await said();
  ok('then what is being taught is said', words[0] === 'You play E4.', words.join(' | '));
  await page.evaluate(() => { window.never = false; Speech.waiting.done(); window.never = true; });
  await page.waitForFunction(() => document.querySelector('#pathReasons .saying'));
  ok('the sentence is marked, and its squares are lit', await page.evaluate(() => document.querySelectorAll('#pathBoard .lit').length > 0 && document.querySelectorAll('.saying').length === 1));
  await tap('e2e4');
  await page.waitForFunction(() => Path.turn && pathItem(Path.run).node.san === 'Nf3' && Path.ready);
  ok('playing on stops it, and what it was at', await page.evaluate(() => window.cancelled > 0));
  await said();
  await page.evaluate(() => { window.never = false; Speech.stop(); });
  await page.click('#pathPiece');
  await quiet();
  words = await said();
  ok('the pawn says it again: theirs first, then yours', /^They play E5/.test(words[0]) && words.some((w) => /^Now you play knight F3/.test(w)), words.join(' | '));
  ok('nothing is left lit or marked', await page.evaluate(() => !document.querySelector('.lit, .saying')));
  await page.click('#pathLeave');
  ok('leaving the lesson leaves it quiet', await page.evaluate(() => !Speech.waiting));

  // ── what people really play ──────────────────────────────────────────────
  ok('six common replies, with how common', (await page.locator('#pathMapDeeperRows .step').count()) === 6 && /2 in 10 play this/.test(await page.textContent('#pathMapDeeperRows')));
  await page.locator('#pathMapDeeper').scrollIntoViewIfNeeded();
  await shot('deeper');
  await page.click('#pathMapDeeperRows .step');
  for (let n = 0; n < 40; n++) {
    await page.waitForFunction(() => !Path.run || !pathItem(Path.run) || Path.ready || !document.getElementById('pathOptions').hidden);
    const it = await page.evaluate(() => { const i = Path.run && pathItem(Path.run); return i && { uci: i.node.uci, answer: i.answer, turn: Path.turn }; });
    if (!it) break;
    if (n === 0) await shot('deeper-lesson');
    if (it.answer) await page.evaluate((a) => [...document.querySelectorAll('#pathOptions button')].find((b) => b.textContent === a).click(), it.answer); else await tap(it.uci);
    await page.waitForFunction((t) => Path.turn !== t || !document.getElementById('pathNext').hidden, it.turn);
    if (await page.evaluate((t) => Path.turn === t, it.turn)) await page.click('#pathNext');
    await page.waitForFunction((t) => Path.turn !== t, it.turn);
  }
  ok('one is learnt like any other', await page.isVisible('#pathDone') && /\+15|\+10/.test(await page.textContent('#pathDone')));
  await page.click('#pathNext');
  ok('and ticked, without finishing the path', await page.isVisible('#pathMapDeeperRows .step.done') && await page.evaluate(() => pathProgress(pathData(), pathOpening('italian-game')).done === 0));
  ok('an opening with none says nothing of it', await page.evaluate(() => { openPath(pathOpening('vienna-game')); return document.getElementById('pathMapDeeper').hidden; }));

  // ── the course, and Settings ─────────────────────────────────────────────
  await said();
  await page.evaluate(() => { show('course'); startLesson('rook'); });
  await quiet();
  words = await said();
  ok('the course is read too: the idea, and then the question', /^The rook moves/.test(words[0]) && /knight/.test(words.at(-1)), words.join(' | '));
  await page.click('#courseBack');
  await page.evaluate(() => show('settings'));
  await page.click('#settingPace [data-pace="slow"]');
  ok('how fast is a choice', await page.evaluate(() => window.rate < 0.9));
  await page.reload();
  await page.waitForFunction(() => typeof App !== 'undefined' && App.ready);
  ok('and both are kept', await page.evaluate(() => Speech.on && Speech.pace === 'slow'));

  // ── a device with no voice ───────────────────────────────────────────────
  await page.evaluate(() => { Object.defineProperty(window, 'speechSynthesis', { value: undefined }); renderVoiceButtons(); });
  ok('with no voice there is no button for one', await page.evaluate(() => [...document.querySelectorAll('.voice')].every((b) => b.hidden) && document.getElementById('settingVoiceRow').hidden));

  await browser.close();
  srv.stop();
  ok('nothing on the page threw', errors.length === 0, errors.join(' | '));
  console.log(`${pass} checks, ${fail} failed`);
  if (fail) { console.log('FAILED'); process.exit(1); }
})().catch((e) => { console.log('FAILED', e); process.exit(1); });
