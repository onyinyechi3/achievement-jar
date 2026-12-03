const colors = [
  ['Butter yellow', '#ffe480'], ['Bubblegum pink', '#ff99c5'],
  ['Apple green', '#b9e98a'], ['Sky blue', '#a1ddf6'],
  ['Lilac', '#c9b0f7'], ['Peach', '#ffb58d']
];
const storageKey = 'little-wins-v1';
const byId = (id) => document.getElementById(id);
const note = byId('note');
const paper = byId('paper');
const cork = byId('cork');
const shake = byId('shake');
const toss = byId('toss');
const jar = byId('jar');
const pile = byId('pile');
const reader = byId('reader');
const readPaper = byId('read-paper');
const again = byId('again');
const closeNote = reader.querySelector('.close');
const readerTitle = byId('reader-title');
const status = byId('status');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let storageAvailable = true;
let notes = [];
let busy = false;
let selectedColor = 0;
let lastRead = -1;
let exchanging = false;
try {
  const saved = JSON.parse(localStorage.getItem(storageKey) || '[]');
  if (Array.isArray(saved)) {
    notes = saved.filter((entry) => entry && typeof entry.text === 'string' && colors[entry.color]);
  }
} catch {
  storageAvailable = false;
}
if (!storageAvailable) status.textContent = 'Browser storage is unavailable.';
function setLid(open) {
  cork.setAttribute('aria-pressed', String(open));
  cork.setAttribute('aria-label', open ? 'Close cork lid' : 'Open cork lid');
  byId('jar-hint').textContent = open ? 'Cork’s off!' : 'Tap the cork to open your jar.';
}
async function moveLid(open) {
  setLid(open);
  // Read the updated style so the cork transition is registered before waiting.
  void cork.offsetWidth;
  await Promise.allSettled(cork.getAnimations().map((animation) => animation.finished));
}
function updateLength() {
  byId('length').textContent = note.value.length + ' / 240';
  note.setCustomValidity('');
}
const swatches = colors.map(([name, color], index) => {
  const swatch = document.createElement('button');
  swatch.className = 'swatch';
  swatch.type = 'button';
  swatch.setAttribute('aria-label', name);
  swatch.setAttribute('aria-pressed', String(index === selectedColor));
  swatch.style.setProperty('--swatch', color);
  swatch.style.setProperty('--tilt', [ -7, 5, -4, 7, -5, 4 ][index] + 'deg');
  swatch.addEventListener('click', () => {
    if (busy || index === selectedColor) return;
    swatches[selectedColor].setAttribute('aria-pressed', 'false');
    selectedColor = index;
    swatch.setAttribute('aria-pressed', 'true');
    paper.style.setProperty('--paper', color);
    paper.classList.remove('peel');
    void paper.offsetWidth;
    paper.classList.add('peel');
  });
  byId('swatches').append(swatch);
  return swatch;
});
function position(index) {
  const column = index % 4;
  const row = Math.floor(index / 4);
  const offset = (index * 17 % 11) - 5;
  return {
    left: 5 + column * 21 + offset,
    bottom: 1 + row * 9 + offset * .65,
    angle: (index * 49 + 15) % 94 - 47
  };
}
const maxVisible = 32;
function render() {
  byId('count').textContent = notes.length + (notes.length === 1 ? ' win' : ' wins');
  shake.disabled = busy || notes.length === 0;
  jar.classList.toggle('has-notes', notes.length > 0);
  pile.replaceChildren(...notes.slice(-maxVisible).map((entry, index) => {
    const folded = document.createElement('div');
    folded.className = 'folded';
    const spot = position(index);
    folded.style.left = spot.left + '%';
    folded.style.bottom = spot.bottom + '%';
    folded.style.setProperty('--angle', spot.angle + 'deg');
    folded.style.setProperty('--fold', colors[entry.color][1]);
    return folded;
  }));
}
function lock(locked) {
  busy = locked;
  toss.disabled = locked;
  cork.disabled = locked;
  note.readOnly = locked;
  swatches.forEach((swatch) => { swatch.disabled = locked; });
  shake.disabled = locked || notes.length === 0;
}
const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
async function animateToss(color) {
  if (reducedMotion.matches) return;
  const source = paper.getBoundingClientRect();
  const startX = source.left + source.width / 2;
  const startY = source.top + source.height / 2;
  const flyer = document.createElement('div');
  flyer.className = 'flight';
  flyer.style.setProperty('--paper', color);
  Object.assign(flyer.style, {
    width: source.width + 'px', height: source.height + 'px',
    left: source.left + 'px', top: source.top + 'px'
  });
  document.body.append(flyer);
  paper.style.opacity = '0';
  try {
    await flyer.animate([
      {transform: 'rotate(-2deg)'},
      {transform: 'translateY(-8px) perspective(450px) rotateX(50deg) scaleY(.55)', offset: .42},
      {transform: 'translateY(-13px) perspective(450px) rotateY(-45deg) scale(.44,.28)', offset: .76},
      {transform: 'translateY(-16px) rotate(12deg) scale(.23,.23)'}
    ], {duration: 430, easing: 'ease-in-out', fill: 'forwards'}).finished;
    const stage = byId('stage');
    if (stage.getBoundingClientRect().top < 40) {
      stage.scrollIntoView({block: 'center'});
      await nextFrame();
    }
    const mouth = byId('mouth').getBoundingClientRect();
    const pileRect = pile.getBoundingClientRect();
    const spot = position(Math.min(notes.length, maxVisible - 1));
    const jarX = mouth.left + mouth.width / 2;
    const jarY = mouth.top + mouth.height / 2;
    const endX = pileRect.left + pileRect.width * (spot.left + 12.5) / 100;
    const endY = pileRect.bottom - pileRect.height * (spot.bottom + 7.5) / 100;
    const transform = (x, y, angle, size) =>
      'translate(' + (x - startX) + 'px,' + (y - startY) + 'px) rotate(' + angle + 'deg) scale(' + size + ')';
    const arcY = Math.max(28, Math.min(startY - 25, jarY - 50));
    await flyer.animate([
      {transform: transform(startX, startY - 16, 12, .23)},
      {transform: transform((startX + jarX) / 2, arcY, -48, .22), offset: .34},
      {transform: transform(jarX, jarY, 36, .18), offset: .61},
      {transform: transform(endX, endY, spot.angle - 14, .16), offset: .82},
      {transform: transform(endX + 4, endY - 17, spot.angle + 7, .16), offset: .91},
      {transform: transform(endX, endY, spot.angle, .16)}
    ], {duration: 710, easing: 'linear', fill: 'forwards'}).finished;
  } finally {
    flyer.remove();
    paper.style.opacity = '';
  }
}
byId('compose').addEventListener('submit', async (event) => {
  event.preventDefault();
  if (busy) return;
  const text = note.value.trim();
  if (!text) {
    note.setCustomValidity('Write a little win first.');
    note.reportValidity();
    return;
  }
  const entry = {text, color: selectedColor};
  const wasOpen = cork.getAttribute('aria-pressed') === 'true';
  lock(true);
  note.blur();
  setLid(true);
  try {
    await animateToss(colors[entry.color][1]);
  } catch {
    // A canceled visual effect should still save the note.
  }
  notes.push(entry);
  try {
    localStorage.setItem(storageKey, JSON.stringify(notes));
    status.textContent = 'Tucked away in your jar.';
  } catch {
    status.textContent = 'Added for now. This browser couldn’t save it.';
  }
  note.value = '';
  updateLength();
  setLid(wasOpen);
  lock(false);
  render();
});
function pickNote() {
  const count = notes.length;
  let index = Math.floor(Math.random() * (count - (count > 1 && lastRead >= 0 ? 1 : 0)));
  if (count > 1 && lastRead >= 0 && index >= lastRead) index++;
  lastRead = index;
  const entry = notes[index];
  byId('read-text').textContent = entry.text;
  readPaper.style.setProperty('--paper', colors[entry.color][1]);
}
const openCard = 'rotate(-3deg)';
const play = (element, frames, duration) =>
  element.animate(frames, {duration, easing: 'ease-in-out'}).finished;

async function shakeJar() {
  const duration = 680;
  const jarMotion = play(jar, [0, -8, 8, -6, 3, 0, 0].map((angle) => ({
    transform: 'rotate(' + angle + 'deg)'
  })), duration);
  const noteMotions = Array.from(pile.children, (folded, index) => {
    const angle = position(index).angle;
    const drift = 9 + (index * 7) % 15;
    const lift = 10 + (index * 11) % 17;
    const twist = index % 2 === 0 ? 1 : -1;
    const pose = (x, y, rotate, offset) => ({
      transform: 'translate(' + x + 'px,' + y + 'px) rotate(' + (angle + rotate) + 'deg)',
      offset
    });
    return play(folded, [
      pose(0, 0, 0, 0),
      pose(drift, -lift * .64, twist * 19, .17 + (index % 3) * .02),
      pose(-drift, -lift, -twist * 25, .39 + (index % 3) * .02),
      pose(drift * .52, -lift * .32, twist * 13, .62),
      pose(-drift * .22, -lift * .15, -twist * 6, .81),
      pose(0, 0, 0, 1)
    ], duration);
  });
  await Promise.all([jarMotion, ...noteMotions]);
}

async function keepJarInView() {
  const rim = byId('mouth').getBoundingClientRect();
  if (rim.top < 22 || rim.bottom > window.innerHeight - 24) {
    byId('stage').scrollIntoView({block: 'center'});
    await nextFrame();
  }
}

function makeReadFlyer() {
  const flyer = document.createElement('div');
  flyer.className = 'flight exchange-flight envelope-face';
  const flap = document.createElement('span');
  flap.className = 'envelope-flap';
  flyer.append(flap);
  flyer.setAttribute('aria-hidden', 'true');
  flyer.style.setProperty('--paper', colors[notes[lastRead].color][1]);
  return flyer;
}

async function flyReadNote(returning, flyer) {
  const card = reader.getBoundingClientRect();
  const x = card.left + card.width / 2;
  const y = card.top + card.height / 2 - 8;
  const rim = byId('mouth').getBoundingClientRect();
  const jarX = rim.left + rim.width / 2;
  const jarY = rim.top + rim.height / 2;
  const landing = pile.getBoundingClientRect();
  const insideY = landing.bottom - landing.height * .2;
  const travel = (left, top, rotation, size) =>
    'translate(-50%,-50%) translate(' + (left - x) + 'px,' +
    (top - y) + 'px) rotate(' + rotation + 'deg) scale(' + size + ')';
  const nearCard = {transform: travel(x, y, 12, 1), opacity: 1};
  const aboveRim = {transform: travel(jarX, jarY - 33, -26, .86), opacity: 1};
  const atRim = {transform: travel(jarX, jarY, 22, .78), opacity: 1};
  const inside = {transform: travel(jarX + 10, insideY, -16, .64), opacity: 0};
  const frames = returning
    ? [nearCard, {...aboveRim, offset: .45}, {...atRim, offset: .66}, inside]
    : [inside, {...atRim, offset: .28}, {...aboveRim, offset: .52}, nearCard];

  Object.assign(flyer.style, {left: x + 'px', top: y + 'px', visibility: ''});
  await play(flyer, frames, 470);
  flyer.style.visibility = 'hidden';
}

async function animateReadEnvelope(opening) {
  const flyer = makeReadFlyer();
  flyer.style.visibility = 'hidden';
  reader.append(flyer);

  const compact = 'translateY(-8px) rotate(12deg) scale(' +
    (flyer.offsetWidth / readPaper.offsetWidth) + ',' +
    (flyer.offsetHeight / (readPaper.offsetHeight * .5)) + ') translateY(25%)';
  const halfPaper = 'inset(0 0 50% 0)';
  const open = {transform: openCard, clipPath: 'inset(0 0 0 0)'};
  const fullEnvelope = {transform: openCard, clipPath: halfPaper};
  const smallEnvelope = {transform: compact, clipPath: halfPaper};
  const face = document.createElement('div');
  face.className = 'reader-envelope envelope-face';
  face.setAttribute('aria-hidden', 'true');
  const envelopeFlap = document.createElement('span');
  envelopeFlap.className = 'envelope-flap';
  face.append(envelopeFlap);
  readPaper.append(face);
  const animate = (element, frames, duration, delay = 0) =>
    element.animate(frames, {duration, delay, easing: 'ease-in-out', fill: 'both'});
  const animations = [];

  try {
    if (opening) {
      await flyReadNote(false, flyer);
      setLid(false);
    }
    const paperFrames = opening
      ? [smallEnvelope, {...fullEnvelope, offset: .43}, open]
      : [open, {...fullEnvelope, offset: .57}, smallEnvelope];
    const paperMotion = animate(readPaper, paperFrames, 500);
    const flapMotion = animate(face, opening
      ? [{opacity: 1}, {opacity: 1, offset: .43}, {opacity: 0, offset: .75}, {opacity: 0}]
      : [{opacity: 0}, {opacity: 0, offset: .16}, {opacity: 1, offset: .57}, {opacity: 1}], 500);
    const hinge = opening
      ? [{transform: 'scaleY(1)'}, {transform: 'scaleY(.04)'}]
      : [{transform: 'scaleY(.04)'}, {transform: 'scaleY(1)'}];
    const hingeMotion = animate(envelopeFlap, hinge, 285, opening ? 215 : 0);
    animations.push(paperMotion, flapMotion, hingeMotion);
    readPaper.style.visibility = '';
    await paperMotion.finished;

    if (!opening) {
      await moveLid(true);
      readPaper.style.visibility = 'hidden';
      await flyReadNote(true, flyer);
    }
  } finally {
    animations.forEach((animation) => animation.cancel());
    face.remove();
    flyer.remove();
  }
}

async function drawNote(returning, keyboardActivation = false) {
  if (busy || exchanging || notes.length < (returning ? 2 : 1)) return;
  again.hidden = notes.length < 2;
  const focusAfterReveal = returning && keyboardActivation ? again : readerTitle;
  if (reducedMotion.matches || !readPaper.animate) {
    pickNote();
    if (!reader.open) reader.showModal();
    focusAfterReveal.focus({preventScroll: true});
    return;
  }

  exchanging = true;
  lock(true);
  again.disabled = true;
  closeNote.disabled = true;
  let picked = false;

  try {
    await keepJarInView();
    reader.classList.add('exchanging');
    if (returning) await animateReadEnvelope(false);

    await moveLid(false);
    await shakeJar();
    await moveLid(true);

    pickNote();
    picked = true;
    readPaper.style.visibility = 'hidden';
    if (!reader.open) reader.showModal();
    await animateReadEnvelope(true);
  } catch {
    if (!picked) pickNote();
    if (!reader.open) reader.showModal();
  } finally {
    readPaper.style.visibility = '';
    reader.classList.remove('exchanging');
    setLid(false);
    exchanging = false;
    lock(false);
    closeNote.disabled = false;
    again.disabled = false;
    focusAfterReveal.focus({preventScroll: true});
  }
}

shake.addEventListener('click', () => drawNote(false));
again.addEventListener('click', (event) => drawNote(true, event.detail === 0));
reader.addEventListener('cancel', (event) => {
  if (exchanging) event.preventDefault();
});
reader.addEventListener('close', () => shake.focus());
cork.addEventListener('click', () => setLid(cork.getAttribute('aria-pressed') !== 'true'));
note.addEventListener('input', updateLength);
render();
