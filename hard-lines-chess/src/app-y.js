// ── lessons read aloud: the screen ─────────────────────────────────────────
//
// src/speak.js knows how things are said. This says them over a lesson: the
// sentence being said is marked where it is written, and what it is about is
// lit on the board. The same button turns it on and off in every lesson, and
// tapping the pawn says the last thing again.

const Aloud = { view: null, beats: [], base: null };

/** A paragraph whose sentences can be marked as they are said, and what to say for it. */
function aloudText(tag, cls, text, at = {}, lead = '') {
  const node = el(tag, cls);
  if (lead) node.appendChild(document.createTextNode(lead));
  const beats = beatsOf(text, at);
  beats.forEach((beat, i) => {
    beat.span = el('span', 'said', beat.text);
    if (i) node.appendChild(document.createTextNode(' '));
    node.appendChild(beat.span);
  });
  return { node, beats };
}

/** Say these over a board, leaving its own arrows where they are. */
function readAloud(view, beats) {
  Speech.stop();
  Aloud.view = view;
  Aloud.beats = beats;
  if (!Speech.on || !beats.length) return;
  const own = view.arrows;
  const lit = [];
  Speech.say(beats, (beat) => {
    for (const cell of lit.splice(0)) cell.classList.remove('lit');
    for (const b of beats) b.span?.classList.toggle('saying', b === beat);
    if (beat) for (const sq of beat.squares ?? []) { const cell = view.cells.get(sq); if (cell) { cell.classList.add('lit'); lit.push(cell); } }
    // The board may have moved on: only arrows this put there are taken away.
    const extra = (beat?.arrows ?? []).filter((a) => !own.some((b) => b.from === a.from && b.to === a.to));
    if (view.arrows === own || view.arrows === Aloud.drawn) {
      Aloud.drawn = extra.length ? [...own, ...extra] : own;
      if (view.arrows !== Aloud.drawn) { view.arrows = Aloud.drawn; view.redrawArrows(); }
    }
  });
}

const plainBeat = (text, at) => beatsOf(text, at);

const EAR = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9.5v5h3.5L12 18.5v-13L7.500 9.5z"/><path class="wave" d="M15 9a4 4 0 0 1 0 6M17.500 6.500a7.500 7.500 0 0 1 0 11"/></svg>';

function renderVoiceButtons() {
  for (const b of document.querySelectorAll('.voice')) {
    b.hidden = !Speech.engine();
    b.classList.toggle('on', Speech.on);
    b.setAttribute('aria-pressed', String(Speech.on));
    b.innerHTML = `${EAR}<span>${Speech.on ? 'On' : 'Listen'}</span>`;
    b.setAttribute('aria-label', Speech.on ? 'Stop reading lessons aloud' : 'Read lessons aloud');
  }
  $('settingVoice').checked = Speech.on;
  $('settingVoiceRow').hidden = !Speech.engine();
  $('settingPaceRow').hidden = !Speech.on || !Speech.engine();
  $('settingVoiceNote').textContent = Speech.engine() === 'recorded' ? 'Recorded for the app, with the squares it mentions lit up. Works without a connection once an opening has been heard.' : 'In this device’s own voice, with the squares it mentions lit up.';
  for (const b of $('settingPace').children) b.classList.toggle('on', b.dataset.pace === Speech.pace);
}

function setVoice(on) {
  if (on) Speech.wake();
  Speech.stop();
  Speech.on = on;
  App.prefs.voice = on;
  savePrefs();
  renderVoiceButtons();
  if (on && document.body.classList.contains('lesson-on') && Aloud.view) readAloud(Aloud.view, Aloud.beats);
}

function setupVoice() {
  Speech.on = App.prefs.voice === true;
  Speech.pace = SPEECH_RATE[App.prefs.voicePace] ? App.prefs.voicePace : 'normal';
  for (const b of document.querySelectorAll('.voice')) b.addEventListener('click', () => setVoice(!Speech.on));
  for (const id of ['pathPiece', 'coursePiece']) $(id).addEventListener('click', () => { if (Speech.on && Aloud.view) readAloud(Aloud.view, Aloud.beats); });
  $('settingVoice').addEventListener('change', (e) => { setVoice(e.target.checked); if (Speech.on) Speech.say(plainBeat('Lessons will be read to you like this. Knight f3, then bishop c4.')); });
  for (const b of $('settingPace').children) b.addEventListener('click', () => {
    Speech.pace = App.prefs.voicePace = b.dataset.pace;
    savePrefs();
    renderVoiceButtons();
    Speech.say(plainBeat('This is how fast it will be.'));
  });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'hidden') Speech.stop(); });
  // Left on from last time, the first tap anywhere is the one that lets it speak.
  document.addEventListener('pointerdown', () => { if (Speech.on) Speech.wake(); }, { once: true });
  Recorded.find().then(renderVoiceButtons);
  renderVoiceButtons();
}
