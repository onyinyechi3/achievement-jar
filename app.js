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
  if ((cork.getAttribute('aria-pressed') === 'true') !== open) sound(open ? 'open' : 'close');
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
const maxVisible = 32;
const papers = [];
const radius = 7;
const gravity = 540;
const soundToggle = byId('sound-toggle');
let soundEnabled = true;
let audio;
let noise;
try {
  soundEnabled = localStorage.getItem('little-wins-sound') !== 'off';
} catch {}
function updateSoundToggle() {
  soundToggle.textContent = soundEnabled ? 'Sound on' : 'Sound off';
  soundToggle.setAttribute('aria-pressed', String(soundEnabled));
}
updateSoundToggle();

function unlockSound() {
  const Audio = window.AudioContext || window.webkitAudioContext;
  if (!soundEnabled || !Audio) return;
  try {
    audio ??= new Audio();
    if (audio.state !== 'running') audio.resume().catch(() => {});
  } catch {}
}
function sound(kind, strength = 1) {
  if (!soundEnabled || audio?.state !== 'running') return;
  const settings = {
    fold: [1200, .11, .075],
    open: [540, .075, .11],
    close: [300, .055, .09],
    impact: [440, .045, .065],
    shake: [850, .08, .045]
  };
  const [frequency, duration, volume] = settings[kind];
  if (!noise) {
    noise = audio.createBuffer(1, Math.ceil(audio.sampleRate * .15), audio.sampleRate);
    const samples = noise.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }
  const source = audio.createBufferSource();
  const filter = audio.createBiquadFilter();
  const gain = audio.createGain();
  const time = audio.currentTime;
  source.buffer = noise;
  filter.type = 'bandpass';
  filter.frequency.value = frequency;
  filter.Q.value = kind === 'open' ? 3 : .8;
  gain.gain.setValueAtTime(Math.max(.001, volume * strength), time);
  gain.gain.exponentialRampToValueAtTime(.001, time + duration);
  source.connect(filter).connect(gain).connect(audio.destination);
  source.start(time);
  source.stop(time + duration);
}
soundToggle.addEventListener('click', () => {
  soundEnabled = !soundEnabled;
  updateSoundToggle();
  try { localStorage.setItem('little-wins-sound', soundEnabled ? 'on' : 'off'); } catch {}
  if (soundEnabled) unlockSound();
});

function addPaper(entry, x, y, vx = 0, vy = 0) {
  if (papers.length >= maxVisible) papers.shift().element.remove();
  const element = document.createElement('div');
  element.className = 'folded';
  element.style.setProperty('--fold', colors[entry.color][1]);
  const body = {entry, element, x, y, vx, vy, angle: ((papers.length * 49 + 15) % 94 - 47), spin: vx * 1.8};
  pile.append(element);
  papers.push(body);
  return body;
}
function updatePaperElements(height) {
  for (const body of papers) {
    body.element.style.left = body.x + '%';
    body.element.style.top = (body.y / height * 100) + '%';
    body.element.style.setProperty('--angle', body.angle + 'deg');
  }
}
function stepPaper(dt, height, accelerationX = 0, accelerationY = 0) {
  let impact = 0;
  for (const body of papers) {
    body.vx += accelerationX * dt;
    body.vy += (gravity + accelerationY) * dt;
    body.vx *= Math.exp(-1.7 * dt);
    body.vy *= Math.exp(-.65 * dt);
    body.spin *= Math.exp(-2.7 * dt);
    body.x += body.vx * dt;
    body.y += body.vy * dt;
    body.angle += body.spin * dt;
    if (body.x < radius || body.x > 100 - radius) {
      impact = Math.max(impact, Math.abs(body.vx));
      body.x = Math.max(radius, Math.min(100 - radius, body.x));
      body.vx *= -.31;
      body.spin += body.vx * 1.4;
    }
    if (body.y < radius || body.y > height - radius) {
      impact = Math.max(impact, Math.abs(body.vy));
      body.y = Math.max(radius, Math.min(height - radius, body.y));
      body.vy = Math.abs(body.vy) > 20 ? body.vy * -.35 : 0;
      body.vx *= .68;
      body.spin += body.vx * .5;
    }
  }
  for (let i = 0; i < papers.length; i++) {
    for (let j = i + 1; j < papers.length; j++) {
      const a = papers[i], b = papers[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const distance = Math.hypot(dx, dy);
      if (distance >= radius * 2) continue;
      const nx = distance ? dx / distance : 1;
      const ny = distance ? dy / distance : 0;
      const overlap = (radius * 2 - distance) * .5;
      a.x -= overlap * nx; a.y -= overlap * ny;
      b.x += overlap * nx; b.y += overlap * ny;
      const speed = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (speed >= 0) continue;
      impact = Math.max(impact, -speed);
      const impulse = -speed * .63;
      a.vx -= impulse * nx; a.vy -= impulse * ny;
      b.vx += impulse * nx; b.vy += impulse * ny;
      a.spin -= impulse * .4; b.spin += impulse * .4;
    }
  }
  return impact;
}
function paperHeight() {
  const bounds = pile.getBoundingClientRect();
  return bounds.height * 100 / bounds.width;
}
function render() {
  byId('count').textContent = notes.length + (notes.length === 1 ? ' win' : ' wins');
  shake.disabled = busy || notes.length === 0;
  jar.classList.toggle('has-notes', notes.length > 0);
  const height = paperHeight();
  for (const entry of notes.slice(-maxVisible)) {
    if (papers.some((body) => body.entry === entry)) continue;
    const i = papers.length;
    addPaper(entry, 16 + (i % 5) * 17, Math.max(radius, height - 10 - Math.floor(i / 5) * 13));
  }
  updatePaperElements(height);
}
async function simulatePile(shaking = false) {
  const height = paperHeight();
  let elapsed = 0, previous = 0, lastSound = -1;
  try {
    const start = await new Promise(requestAnimationFrame);
    while (elapsed < (shaking ? 1.28 : .68)) {
      const now = await new Promise(requestAnimationFrame);
      elapsed = (now - start) / 1000;
      const drive = shaking && elapsed < .59 ? Math.sin(elapsed * Math.PI / .59) : 0;
      const oscillation = elapsed * 31;
      const accelerationX = 1650 * Math.sin(oscillation) * drive;
      const accelerationY = -1120 * Math.cos(oscillation * 2) * drive;
      let impact = 0;
      let remaining = Math.min(elapsed - previous, .05);
      while (remaining > 0) {
        const dt = Math.min(remaining, 1 / 120);
        impact = Math.max(impact, stepPaper(dt, height, accelerationX, accelerationY));
        remaining -= dt;
      }
      previous = elapsed;
      if (shaking) jar.style.transform = 'rotate(' + (Math.sin(oscillation) * drive * 9) + 'deg)';
      updatePaperElements(height);
      if (impact > 29 && elapsed - lastSound > .063) {
        sound(shaking ? 'shake' : 'impact', Math.min(1, impact / 130));
        lastSound = elapsed;
      }
    }
  } finally {
    jar.style.transform = '';
  }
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
async function animateToss(entry) {
  if (reducedMotion.matches) return;
  const color = colors[entry.color][1];
  sound('fold');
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
    const jarX = mouth.left + mouth.width / 2;
    const jarY = mouth.top + mouth.height / 2;
    const launchY = startY - 16;
    const flightTime = .43;
    const flightGravity = 1550;
    const vx = (jarX - startX) / flightTime;
    const vy = (jarY - launchY - flightGravity * flightTime ** 2 / 2) / flightTime;
    const dropSpeed = Math.max(90, vy + flightGravity * flightTime);
    const dropTime = Math.max(0, (Math.sqrt(dropSpeed ** 2 + 2 * flightGravity * Math.max(0, pileRect.top - jarY)) - dropSpeed) / flightGravity);
    const total = flightTime + dropTime;
    const frames = Array.from({length: 25}, (_, index) => {
      const fraction = index / 24;
      const time = total * fraction;
      const inNeck = time > flightTime;
      const fall = time - flightTime;
      const x = inNeck ? jarX : startX + vx * time;
      const y = inNeck ? jarY + dropSpeed * fall + flightGravity * fall ** 2 / 2
        : launchY + vy * time + flightGravity * time ** 2 / 2;
      const size = .23 - .08 * fraction;
      return {transform: 'translate(' + (x - startX) + 'px,' + (y - startY) + 'px) rotate(' +
        (12 + fraction * 145) + 'deg) scale(' + size + ')'};
    });
    await flyer.animate(frames, {duration: total * 1000, fill: 'forwards'}).finished;
    flyer.remove();
    addPaper(entry, (jarX - pileRect.left) * 100 / pileRect.width, radius,
      Math.max(-23, Math.min(23, vx * .035)), Math.min(135, (dropSpeed + flightGravity * dropTime) * 100 / pileRect.width));
    await simulatePile();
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
  unlockSound();
  const entry = {text, color: selectedColor};
  const wasOpen = cork.getAttribute('aria-pressed') === 'true';
  lock(true);
  note.blur();
  setLid(true);
  try {
    await animateToss(entry);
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
  unlockSound();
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
    if (returning) {
      sound('fold');
      await animateReadEnvelope(false);
      sound('impact', .6);
    }

    await moveLid(false);
    await simulatePile(true);
    await moveLid(true);

    pickNote();
    picked = true;
    readPaper.style.visibility = 'hidden';
    if (!reader.open) reader.showModal();
    await animateReadEnvelope(true);
    sound('fold', .65);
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
cork.addEventListener('click', () => {
  unlockSound();
  setLid(cork.getAttribute('aria-pressed') !== 'true');
});
note.addEventListener('input', updateLength);
render();
