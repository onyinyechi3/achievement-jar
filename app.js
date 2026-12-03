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
const status = byId('status');
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let storageAvailable = true;
let notes = [];
let busy = false;
let selectedColor = 0;
let lastRead = -1;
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
  byId('read-paper').style.setProperty('--paper', colors[entry.color][1]);
}
shake.addEventListener('click', async () => {
  if (busy || !notes.length) return;
  lock(true);
  try {
    if (!reducedMotion.matches) {
      await jar.animate([0, -9, 9, -7, 5, 0].map((angle) => ({
        transform: 'rotate(' + angle + 'deg)'
      })), {duration: 460}).finished;
    }
  } finally {
    lock(false);
  }
  pickNote();
  byId('again').hidden = notes.length < 2;
  reader.showModal();
});
byId('again').addEventListener('click', pickNote);
reader.addEventListener('close', () => shake.focus());
cork.addEventListener('click', () => setLid(cork.getAttribute('aria-pressed') !== 'true'));
note.addEventListener('input', updateLength);
render();
