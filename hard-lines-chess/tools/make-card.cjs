// The picture a shared link shows, drawn with the app's own board and pieces:
//   cd tests && node ../tools/make-card.cjs
// writes pwa/card.png, 1200 by 630. Look at it small: it is mostly seen the
// width of a phone.
const path = require('path');
const { launch, serve, DIST } = require('../tests/browser.cjs');
(async () => {
  const srv = serve(path.join(DIST, 'pwa'), 8471);
  await srv.ready;
  const browser = await launch();
  const page = await (await browser.newContext({ viewport: { width: 1200, height: 630 }, colorScheme: 'light' })).newPage();
  await page.goto(`${srv.url}/index.html`);
  await page.waitForFunction(() => typeof App !== 'undefined' && App.ready);
  await page.evaluate(() => {
    const card = document.createElement('div');
    card.innerHTML = `<style>
      #card { position: fixed; inset: 0; z-index: 999; overflow: hidden; background: #1f6f5c; color: #fff; font-family: var(--sans); }
      #card .words { position: absolute; left: 68px; top: 0; bottom: 0; width: 590px; display: flex; flex-direction: column; justify-content: center; }
      #card .top { display: flex; align-items: center; gap: 20px; margin-bottom: 30px; }
      #card .tile { width: 84px; height: 84px; display: grid; place-items: center; border-radius: 25px; background: #fff; color: #1f6f5c; font-size: 58px; line-height: 1; box-shadow: 0 7px 0 #154d40; }
      #card h1 { font-size: 88px; line-height: .98; letter-spacing: -.035em; font-weight: 700; margin: 0 0 26px; color: #fff; }
      #card p { font-size: 33px; line-height: 1.32; margin: 0; color: #fff; max-width: 540px; }
      #card .picture { position: absolute; right: -58px; top: 50%; transform: translateY(-50%) rotate(-6deg); }
      #card .mini { width: 560px; border-radius: 26px; box-shadow: 0 16px 0 #154d40; }
      #card .mini .piece { font-size: 10.6cqw; }
      #card svg { position: absolute; inset: 0; width: 560px; height: 560px; }
    </style><div id="card"><div class="words"><div class="top"><span class="tile">♞\uFE0E</span></div>
      <h1>Hard Lines Chess</h1><p>Learn openings, tactics and endgames, with practice from your own games.</p></div><div class="picture"></div></div>`;
    document.body.appendChild(card);
    const board = new Board();
    for (const san of ['e4', 'e5', 'Nf3', 'Nc6']) board.make(sanToMove(board, san));
    const box = card.querySelector('.picture');
    box.appendChild(miniBoard(board.fen()));
    // The bishop's move to c4: f1 to c4, in squares from the top left.
const arrow = (colour, line, edge) => `<path d="M5.5 7.5 3 5" stroke="${colour}" stroke-width="${line}"/><path d="M2.62 4.62l.12.62.5-.5z" fill="${colour}" stroke="${colour}" stroke-width="${edge}"/>`;
    box.insertAdjacentHTML('beforeend', `<svg viewBox="0 0 8 8" fill="none" stroke-linecap="round" stroke-linejoin="round">${arrow('#fff', 0.27, 0.27)}${arrow('#1b8a4c', 0.15, 0.13)}</svg>`);
  });
  await page.waitForTimeout(300);
  await page.screenshot({ path: path.join(__dirname, '..', 'pwa', 'card.png') });
  await browser.close();
  srv.stop();
})().catch((e) => { console.log('FAILED', e); process.exit(1); });
