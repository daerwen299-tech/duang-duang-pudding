import { STEP_SECONDS } from '../stage-a/physics.mjs';
import { createPuddingFall } from './fall.mjs';
import { MENU_COURSES, PATISSERIE_ORDERS, createCampaignProgress, createOrderRecords } from '../serve-playtest/menu.mjs';
import { createPuddingSound } from './audio.mjs';
import { performanceTrack } from './performance-track.mjs';
import { createControlPreference, MOTION_DENIED, normalizeOffset } from './controls.mjs';
import { createPuddingGame, createPuddingMotion, createPuddingPointer, createPuddingTray } from './play.mjs';
import { createPuddingRenderer } from './render.mjs';
import { nextGoal } from './next-goal.mjs';
import { createDessertArt, drawAtlasFrame } from './dessert-art.mjs';
import { showRewardedAd, adsAvailable, notifyAd, localPlaytest } from './ads.mjs';
import { safeLocalStorage } from './safe-storage.mjs';
import { PUDDING_STORAGE_NAMESPACE, createAdProgress, isAdUnlocked, resetAdsFromSearch, unlockChapterByAd } from './ad-unlocks.mjs';
import { createToppingFeedback, toppingNotes } from './toppings.mjs';
import { BEAT_LOOKAHEAD, COUNT_IN_BEATS, PUDDING_ORDERS, chartAccent, nextCue, TICKS, createBeatFeedback, shouldPrepareToServe } from './rhythm.mjs';

const el = id => document.getElementById(id);
const text = (node, value) => {
  const label = String(value);
  if (node.textContent !== label) node.textContent = label;
};
const iconPaths = {
  play: '<path d="M8 5v14l11-7z" fill="currentColor" stroke="none"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M5 19l2-2M17 7l2-2"/><circle cx="12" cy="12" r="7"/>',
  back: '<path d="M12 5.2c-.5-.5-1.2-.5-1.7 0l-6 5.7c-.6.6-.6 1.6 0 2.2l6 5.7c.5.5 1.2.5 1.7 0l1.1-1.2c.5-.5.5-1.2 0-1.7L9 12l4.1-3.9c.5-.5.5-1.2 0-1.7z" fill="#fff0ce" stroke="#9d3b60" stroke-width="1.3"/><path d="m18 6 .8 1.8 1.9.8-1.9.8-.8 1.9-.8-1.9-1.8-.8 1.8-.8z" fill="#d68ba3" stroke="none"/>',
  forward: '<g transform="translate(24 0) scale(-1 1)"><path d="M12 5.2c-.5-.5-1.2-.5-1.7 0l-6 5.7c-.6.6-.6 1.6 0 2.2l6 5.7c.5.5 1.2.5 1.7 0l1.1-1.2c.5-.5.5-1.2 0-1.7L9 12l4.1-3.9c.5-.5.5-1.2 0-1.7z" fill="#fff0ce" stroke="#9d3b60" stroke-width="1.3"/><path d="m18 6 .8 1.8 1.9.8-1.9.8-.8 1.9-.8-1.9-1.8-.8 1.8-.8z" fill="#d68ba3" stroke="none"/></g>',
  pause: '<path d="M9 5v14m6-14v14" stroke-width="3.4"/>',
  clock: '<circle cx="12" cy="12" r="8"/><path d="M12 7v5l3 2"/>',
  bounce: '<path d="m8 8 4-4 4 4m-4-4v8M4 17c0-2 3.5-3 8-3s8 1 8 3-3.5 3-8 3-8-1-8-3Z"/>',
  serve: '<path d="M3 17h18M5 15a7 7 0 0 1 14 0M12 8V5"/>',
  alert: '<path d="m12 4 9 15H3zM12 10v3m0 3h.01"/>',
  hand: '<path d="M9 13V5a1.6 1.6 0 0 1 3.2 0v5l4.6 1.1a3 3 0 0 1 2.3 3.4l-.3 2.5a4 4 0 0 1-4 3.5h-3a4 4 0 0 1-3.4-1.9l-3-4.6a1.6 1.6 0 0 1 2.5-1.9l1.1 1.1z"/>',
  sway: '<path d="M3.1 11.2c-.4-2.4 1.1-4.2 3.6-4.6m-3.8 2.1.2 2.5 2.2-.8m15.4 2.4c.1 2.4-1.5 4-4 4.5m4-2.3v-2.2l-2.2.7" stroke="#a64969" stroke-width="1.5"/><g transform="rotate(-13 12 12)"><path d="M4.1 14.1c0 2.5 3.5 4.4 7.9 4.4s7.9-1.9 7.9-4.4c0-2-3.7-3.1-7.9-3.1s-7.9 1.1-7.9 3.1z" fill="#e9a5af" stroke="#953e5d" stroke-width="1.2"/><ellipse cx="12" cy="13.8" rx="7.8" ry="2.8" fill="#fff3d3" stroke="#953e5d" stroke-width="1.1"/><path d="m9.1 9-1 4c0 1.5 7.8 1.5 7.8 0l-1-4z" fill="#f3c17b" stroke="#9b4b4c" stroke-width=".95"/><ellipse cx="12" cy="9" rx="2.9" ry="1.2" fill="#ad5745" stroke="#9b4b4c" stroke-width=".8"/><path d="M10 11.2l-.3 1.5" stroke="#fff1c4" stroke-width="1"/></g>',
  sugar: '<path d="M6.3 5.7h7.2l-.8 7.5c-.1 1-1 1.8-2.1 1.8H9.2c-1.1 0-2-.8-2.1-1.8z" fill="#fff0d2" stroke="#92536e" stroke-width="1.2" transform="rotate(24 10 10)"/><ellipse cx="11.8" cy="5.8" rx="3.7" ry="1.6" fill="#edabc1" stroke="#92536e" stroke-width="1.1"/><path d="M15.1 10.5 16 11m1.2 3.1h1m-3.6 1.5.5.7m5 .7 1 .3m-3.4 2.6.7.7" stroke="#92536e" stroke-width="1.45"/>',
  chocolate: '<path d="M6 14.5 14.5 4c.5-.6 1.4-.7 2-.2l3.1 2.6c.6.5.7 1.4.2 2L11.3 19c-.5.6-1.4.7-2 .2l-3.1-2.6c-.6-.5-.7-1.4-.2-2z" fill="#ad614d" stroke="#723d40" stroke-width="1.2"/><path d="M9 11.2l5.3 4.3m-2.5-7.8 5.3 4.3m-7.3 5.2L18.1 7" stroke="#f2bc9a" stroke-width="1.1"/>',
  map: '<path d="M3 7h18l-2-4H5zM5 7v13h14V7m-10 13v-7h6v7M3 9a3 3 0 0 0 4.5 2.6 3 3 0 0 0 4.5 0 3 3 0 0 0 4.5 0A3 3 0 0 0 21 9V7"/>',
  retry: '<path d="M5 9a8 8 0 1 1-.2 6m.2-6V4m0 5h5"/>',
  close: '<path d="m6 6 12 12M18 6 6 18"/>',
  motion: '<rect x="7.5" y="3" width="9" height="18" rx="2" transform="rotate(-21 12 12)"/><path d="M4 14H3m17-4h1M4 9l-1-1m17 7 1 1"/>',
  sound: '<path d="M4 10v4h4l4 4V6l-4 4H4zM16 9a4 4 0 0 1 0 6m2-8a7 7 0 0 1 0 10"/>',
  mute: '<path d="M4 10v4h4l4 4V6l-4 4H4zm12 0 4 4m0-4-4 4"/>',
};

function setIcon(node, name) {
  node.dataset.icon = name;
  node.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round">' + iconPaths[name] + '</svg>';
}
for (const node of document.querySelectorAll('[data-icon]')) setIcon(node, node.dataset.icon);

const { ui, manifest } = JSON.parse(el('art-data').textContent);
for (const [name, uri] of Object.entries(ui)) document.documentElement.style.setProperty('--art-' + name, 'url("' + uri + '")');
const art = createDessertArt(manifest, document);
const verifyVisuals = localPlaytest && new URLSearchParams(location.search).get('verify') === '1';
if (localPlaytest) text(el('unlock-chapter-ad').lastElementChild, '模拟广告只开本章第 1 关');

const orders = PUDDING_ORDERS;
const namespace = PUDDING_STORAGE_NAMESPACE;
if (localPlaytest && resetAdsFromSearch(location.search)) {
  console.info('已重置广告解锁');
  const url = new URL(location.href);
  url.searchParams.delete('resetAds');
  try { history.replaceState(history.state, '', url); } catch {}
}
const neutral = Object.freeze({ x: 0, y: 0 });
const STALL_SECONDS = 0.2;
const PAUSE_SECONDS = 1;
const AUDIO_UNAVAILABLE = '声音未能开启。请点击继续。';
const AUDIO_INTERRUPTED = '声音暂时中断。点击继续。';
const starMemory = new Map();
const records = createOrderRecords(() => safeLocalStorage, namespace);
const progress = createCampaignProgress(orders, records);
const { isStageUnlocked, isStageCleared } = createAdProgress({ orders, records, progress, isAdUnlocked });
const sound = createPuddingSound({ onStateChange: handleAudioState });
const tray = el('tray-canvas');
const render = createPuddingRenderer(tray, { art, verify: verifyVisuals });
const pointer = createPuddingPointer(tray);
const motion = createPuddingMotion();
const controls = createControlPreference(motion, {
  saved: readSaved('input'),
  remember: mode => save('input', mode),
  showNotice: showControlNotice,
});
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const sectionNodes = Array.from(el('round-sections').children);
const hit = el('hit');
const beatHud = el('beat');
const beatTargets = Object.fromEntries(Array.from(beatHud.querySelectorAll('.beat-target'), node => [node.dataset.kind, node]));
const roundCombo = el('round-combo');
const beatNodes = Array.from({ length: 1 + Math.ceil((BEAT_LOOKAHEAD + 1) * TICKS) }, () => {
  const node = document.createElement('i');
  el('beat-track').append(node);
  return node;
});
const sustainCue = el('sustain-cue');
const sustainNote = el('sustain-note');
const toppingCue = el('topping-cue');
const toppingTap = el('topping-tap');
const toppingGrade = el('topping-grade');
const countdown = el('countdown');
const settleBanner = el('settle-banner');

function readSaved(key) {
  return safeLocalStorage.getItem(namespace + '.' + key);
}

function showStorageStatus() {
  for (const node of document.querySelectorAll('[data-storage-warning]')) node.hidden = safeLocalStorage.persistent;
  if (!safeLocalStorage.persistent) text(el('map-toppings').lastElementChild, '存储受限，进度仅本页有效，刷新后可能丢失');
}

function save(key, value) {
  safeLocalStorage.setItem(namespace + '.' + key, value);
  showStorageStatus();
}

function starsFor(index) {
  const id = orders[index].id;
  const stored = Number(readSaved(id + '.stars'));
  return Math.max(starMemory.get(id) ?? 0, stored >= 1 && stored <= 3 && Number.isInteger(stored) ? stored : 0);
}

function starsEarned(result, target) {
  return result.phase !== 'served' ? 0 : 1 + Number(result.bestStreak >= 3)
    + Number(result.bestStreak >= 5 && result.score >= target * 96);
}

function starIcons(container, count) {
  const stars = Array.from(container.children);
  for (const [index, node] of stars.entries()) {
    node.dataset.earned = String(index < count);
    node.style.setProperty('--star-index', index);
  }
  container.setAttribute('aria-label', count + ' 星');
}

function newStars() {
  const group = document.createElement('span');
  group.className = 'stars';
  for (let index = 0; index < 3; index++) {
    const icon = document.createElement('i');
    icon.className = 'art-star';
    group.append(icon);
  }
  return group;
}

function availableStage() {
  return Math.min(progress.clearedCount(), orders.length - 1);
}

let screen = 'title';
let phase = 'idle';
let stage = availableStage();
let chapter = orders[stage].chapter;
let dessert = Math.floor(stage / 3);
let roundMode = controls.mode;
let offsetMs = normalizeOffset(readSaved('offsetMs'));
let muted = readSaved('mute') === 'true';
let adPlaying = false;
let afterAd = false;
let game;
let roundTrack;
let beatFeedback;
let toppingFeedback;
let toppings = [];
let toppingPrompt;
let toppingResult;
let pendingTopping;
let sustainResult;
let teachingTray;
let lessonKind = 'sway';
let newLesson = 'sway';
let lessonTime = 0;
let lastFrame = null;
let accumulator = 0;
let input = neutral;
let startToken = 0;
let clockAnchor = 0;
let countInOffset = 0;
let fullCountIn = false;
let countInStartedAt = 0;
let calibrationDeadline = 0;
let spill;
let lastJudgement;
let hitAt = -Infinity;
let lastImpact;
let pauseSettings = false;
let modeRequest = 0;
let reduced = reducedMotion.matches;
reducedMotion.addEventListener('change', event => { reduced = event.matches; });
sound.setMuted(muted);

function show(id) {
  screen = id;
  if (afterAd && id !== 'map') {
    afterAd = false;
    refreshAdAudio();
  }
  for (const name of ['title', 'map', 'table', 'results']) el(name).hidden = name !== id;
  el('game-shell').dataset.screen = id;
  window.scrollTo(0, 0);
}

const previews = new Map();

function startPreview(slot, material, action) {
  let node = el(slot);
  if (node.tagName === 'CANVAS') {
    const image = document.createElement('img');
    image.id = slot;
    image.alt = '';
    image.draggable = false;
    node.replaceWith(image);
    node = image;
  }
  art.thumbnail(node, material);
  previews.set(slot, { material, action, startedAt: performance.now(), frame: -1 });
}

function animatePreview(slot, now) {
  const preview = previews.get(slot);
  if (!preview) return;
  if (reduced) {
    if (el(slot).tagName === 'CANVAS') startPreview(slot, preview.material, 'idle');
    return;
  }
  const seconds = Math.max(0, now - preview.startedAt) / 1000;
  const sprite = art.clipAt(preview.material, preview.action, seconds);
  if (!sprite) return;
  let node = el(slot);
  if (node.tagName !== 'CANVAS') {
    const canvas = document.createElement('canvas');
    canvas.id = slot;
    canvas.setAttribute('aria-hidden', 'true');
    node.replaceWith(canvas);
    node = canvas;
  }
  const density = Math.min(devicePixelRatio, verifyVisuals ? 3 : 2);
  const width = Math.round(node.clientWidth * density);
  const height = Math.round(node.clientHeight * density);
  if (!width || !height) return;
  if (preview.frame === sprite.index && preview.drawnAction === sprite.action
    && node.width === width && node.height === height) return;
  if (node.width !== width) node.width = width;
  if (node.height !== height) node.height = height;
  const ctx = node.getContext('2d');
  ctx.clearRect(0, 0, width, height);
  const { bodyWidth, bodyHeight = bodyWidth * .72 } = sprite.entry;
  const verticalSpace = slot === 'selected-image' ? .57 : .46;
  const scale = Math.min(width * .86 / bodyWidth, height * verticalSpace / (bodyHeight + 10));
  drawAtlasFrame(ctx, sprite, width * .5, height * .80, scale);
  preview.frame = sprite.index;
  preview.drawnAction = sprite.action;
}

function resetFrame() {
  accumulator = 0;
  lastFrame = null;
  input = neutral;
}

function cellButton(label) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  return button;
}

function renderMap() {
  const cleared = orders.map((_, i) => isStageCleared(i));
  const stars = orders.map((_, i) => starsFor(i));
  const completedDesserts = PATISSERIE_ORDERS.filter((_, index) =>
    [0, 1, 2].every(offset => cleared[index * 3 + offset])).length;
  const totalStars = stars.reduce((total, count) => total + count, 0);
  text(el('next-goal'), nextGoal(orders, stage, cleared, stars, isStageUnlocked));
  text(el('collection-count'), totalStars + ' / ' + orders.length * 3);
  text(el('collection-served'), completedDesserts + ' / ' + PATISSERIE_ORDERS.length + ' 款');
  el('collection-progress').style.width = totalStars / (orders.length * 3) * 100 + '%';
  el('chapters').replaceChildren(...MENU_COURSES.map(name => {
    const button = cellButton(name);
    button.setAttribute('aria-pressed', String(name === chapter));
    button.addEventListener('click', () => {
      if (name === chapter) return;
      chapter = name;
      const next = orders.findIndex((order, index) => order.chapter === name && isStageUnlocked(index) && !isStageCleared(index));
      stage = next >= 0 ? next : orders.findIndex(order => order.chapter === name);
      dessert = Math.floor(stage / 3);
      renderMap();
      el('chapters').querySelector('[aria-pressed=true]')?.focus({ preventScroll: true });
    });
    return button;
  }));

  const item = PATISSERIE_ORDERS[dessert];
  art.retryFailed(item.id);
  const order = orders[stage];
  text(el('dessert-name'), item.name);
  const difficulty = el('dessert-difficulty');
  const meter = document.createElement('b');
  meter.className = 'difficulty-meter';
  meter.textContent = '●'.repeat(order.difficulty) + '○'.repeat(5 - order.difficulty);
  meter.setAttribute('aria-hidden', 'true');
  const rhythm = document.createElement('span');
  rhythm.className = 'difficulty-style';
  rhythm.textContent = order.sustainSections.length ? '持续左右摇' : order.difficultyLabel;
  difficulty.replaceChildren('难度 ' + order.difficulty + '/5 ', meter, rhythm);
  const chapterNumber = MENU_COURSES.indexOf(chapter) + 1;
  const chapterEntry = orders.findIndex(candidate => candidate.chapter === chapter);
  el('game-shell').dataset.chapter = chapterNumber;
  const previous = previews.get('selected-image');
  if (previous?.material !== item.id) startPreview('selected-image', item.id, previous ? 'sway' : 'idle');
  const locked = !isStageUnlocked(dessert * 3);
  el('selected-art').dataset.locked = String(locked);
  el('selected-lock').hidden = !locked;
  const lockedEntry = locked && chapterNumber > 1 && dessert * 3 === chapterEntry;
  el('unlock-chapter-ad').hidden = !lockedEntry || !adsAvailable();
  el('ad-toast').hidden = true;

  el('desserts').replaceChildren(...PATISSERIE_ORDERS.flatMap((candidate, index) => {
    if (candidate.chapter !== chapter) return [];
    const first = index * 3;
    const locked = !isStageUnlocked(first);
    const button = cellButton(candidate.name);
    const img = new Image();
    art.thumbnail(img, candidate.id);
    img.alt = '';
    img.draggable = false;
    button.prepend(img);
    button.dataset.locked = String(locked);
    button.setAttribute('aria-pressed', String(dessert === index));
    if (locked) {
      const lock = document.createElement('i');
      lock.className = 'art-lock';
      button.append(lock);
      button.setAttribute('aria-label', candidate.name + '，未解锁');
    }
    button.addEventListener('click', () => {
      if (dessert === index) return art.retryFailed(candidate.id);
      dessert = index;
      stage = [first + 2, first + 1].find(isStageUnlocked) ?? first;
      renderMap();
      el('desserts').querySelector('[aria-pressed=true]')?.focus({ preventScroll: true });
    });
    return [button];
  }));

  el('stages').replaceChildren(...orders.slice(dessert * 3, dessert * 3 + 3).map((candidate, index) => {
    const position = dessert * 3 + index;
    const unlocked = isStageUnlocked(position);
    const button = cellButton('第 ' + (index + 1) + ' 关');
    button.setAttribute('aria-pressed', String(position === stage));
    if (unlocked) {
      const group = newStars();
      starIcons(group, stars[position]);
      button.append(group);
    } else {
      const lock = document.createElement('i');
      lock.className = 'art-lock';
      button.append(lock);
      button.setAttribute('aria-label', button.textContent + '，未解锁');
    }
    button.addEventListener('click', () => {
      if (stage === position) return;
      stage = position;
      renderMap();
      el('stages').querySelector('[aria-pressed=true]')?.focus({ preventScroll: true });
    });
    return button;
  }));
  const playable = isStageUnlocked(stage);
  el('stage-start').disabled = !playable;
  text(el('stage-goal'), playable
    ? Math.round(order.duration) + ' 秒 · ' + (order.hitTarget ? '命中 ' + order.hitTarget + ' 拍' : order.target + ' 次回弹') + (order.tossTarget ? ' · ' + order.tossTarget + ' 次轻颠' : '')
    : lockedEntry ? (adsAvailable() ? '也可通关上一章免费解锁' : '通关上一章可解锁本章第 1 关')
    : '先完成上一关，再来端这盘甜点');
  text(el('stage-start').lastElementChild, playable ? '端起盘子' : '尚未解锁');
  const toppingRule = !toppingNotes(order).length ? '通关焦糖三关，解锁新甜点后可撒料'
    : playable ? '演奏时跟拍撒料，给甜点加分' : '解锁本关后可跟拍撒料';
  text(el('map-toppings').lastElementChild, toppingRule);
  showStorageStatus();
}

function clearRoundDialogs() {
  pauseSettings = false;
  for (const id of ['paused', 'settings']) if (el(id).open) el(id).close();
  el('resume').disabled = false;
  el('retry-motion').hidden = true;
  text(el('pause-reason'), '');
  text(el('settings-message'), '');
}

function showMap(selection = stage) {
  ++startToken;
  clearRoundDialogs();
  phase = 'idle';
  pointer.reset();
  motion.reset();
  resetFrame();
  stage = selection;
  chapter = orders[stage].chapter;
  dessert = Math.floor(stage / 3);
  renderMap();
  show('map');
  void playMenuIfVisible();
}

function menuVisible() {
  return !adPlaying && !document.hidden && (screen === 'title' || screen === 'map' || phase === 'lesson');
}

function playMenuIfVisible() {
  if (menuVisible()) return sound.playMenu();
}

async function startMenuMusic() {
  if (await sound.unlock()) await playMenuIfVisible();
}

function refreshAdAudio() {
  const prompt = afterAd && !muted && !sound.isRunning();
  el('ad-audio').hidden = !prompt;
  el('map-heading').hidden = prompt;
}

async function resumeVisibleAudio() {
  if (document.hidden || adPlaying) return;
  if (await sound.resume()) await playMenuIfVisible();
  if (afterAd) refreshAdAudio();
}

// 广告关闭时可能已失去 Safari 用户激活。只恢复橱窗声音，开局仍由下一次点击触发。
async function playChapterAd(number) {
  adPlaying = true;
  afterAd = false;
  refreshAdAudio();
  sound.stop();
  try {
    return await showRewardedAd('unlock-chapter-' + number);
  } finally {
    adPlaying = false;
    if (screen === 'map' && phase === 'idle') {
      afterAd = true;
      refreshAdAudio();
      void resumeVisibleAudio();
    }
  }
}

function handleAudioState(state) {
  if (document.hidden) return;
  if (afterAd) refreshAdAudio();
  if (state === 'running') {
    void playMenuIfVisible();
  } else if (phase === 'count-in' || (phase === 'round' && game.snapshot().phase === 'playing')) {
    pause(AUDIO_INTERRUPTED, { needsAudio: true });
  }
}

function refreshSettings() {
  el('offset-ms').value = String(offsetMs);
  text(el('offset-value'), (offsetMs > 0 ? '+' : '') + offsetMs + ' ms');
  for (const name of ['touch', 'motion']) {
    const button = el('use-' + name);
    button.setAttribute('aria-pressed', String(controls.mode === name));
    button.disabled = phase === 'paused';
  }
  const button = el('mute');
  button.setAttribute('aria-pressed', String(muted));
  button.setAttribute('aria-label', muted ? '打开声音' : '静音');
  setIcon(button.firstElementChild, muted ? 'mute' : 'sound');
}

function showSettings() {
  showStorageStatus();
  void startMenuMusic();
  pauseSettings = el('paused').open;
  if (pauseSettings) el('paused').close();
  refreshSettings();
  text(el('settings-message'), pauseSettings ? '回到橱窗后可更换操作方式。' : '');
  el('settings').showModal();
}

function showControlNotice(reason) {
  for (const id of ['map-control-status', 'lesson-control-status']) {
    const notice = el(id);
    text(notice, reason);
    notice.hidden = !reason;
  }
  refreshSettings();
  refreshLesson();
}

function activateMenuControls() {
  void startMenuMusic();
  void controls.authorize();
}

const lessonTypes = ['sway', 'toss', 'sustain', 'topping'];
const lessonCaption = {
  sway: ['音符到线时左右轻摇', '音符到线时横划，可双指交替'],
  toss: ['音符到线时向上轻颠', '音符到线时上划，回落不计拍'],
  sustain: ['金色段来回摇盘，直到进度填满', '金色段来回横拖，直到进度填满'],
  topping: ['继续端盘，用拇指跟拍轻点撒料', '继续摇盘，跟拍点亮的撒料提示'],
};

function lessonTypesFor(order) {
  const kinds = [...order.gestureKinds];
  if (order.sustainSections.length) kinds.push('sustain');
  if (toppingNotes(order).length) kinds.push('topping');
  return kinds;
}

function refreshLesson() {
  const lesson = el('lesson');
  const kinds = lessonTypesFor(orders[stage]);
  const icon = lessonKind === 'topping' ? 'sugar' : lessonKind === 'toss' ? 'bounce' : 'sway';
  lesson.dataset.kind = lessonKind;
  setIcon(lesson.querySelector('.lesson-gesture i'), icon);
  for (const kind of lessonTypes) {
    const tab = el('lesson-' + kind);
    tab.hidden = !kinds.includes(kind);
    tab.setAttribute('aria-pressed', String(kind === lessonKind));
  }
  text(el('lesson-caption'), lessonCaption[lessonKind][Number(controls.mode !== 'motion')]);
}

function openStage() {
  if (screen !== 'map' || phase !== 'idle' || !isStageUnlocked(stage)) return;
  const order = orders[stage];
  newLesson = lessonTypesFor(order).at(-1);
  if (readSaved('lesson.' + newLesson) !== 'true') {
    teachingTray = createPuddingTray(order.material, order);
    lessonKind = newLesson;
    lessonTime = 0;
    phase = 'lesson';
    resetFrame();
    refreshLesson();
    updateTable(true);
    activateMenuControls();
    el('lesson-start').focus();
  } else {
    beginRound();
  }
}

function updateTable(lesson = false) {
  render.reset();
  const order = orders[stage];
  const track = lesson ? order.track : roundTrack;
  el('game-shell').dataset.chapter = MENU_COURSES.indexOf(order.chapter) + 1;
  art.preparePose(order.material);
  text(el('round-name'), order.name + ' · 第 ' + order.stage + ' 关');
  text(el('round-track'), track.title + ' · ' + track.bpm + ' BPM');
  el('round-track').hidden = lesson;
  beatHud.dataset.bpm = String(track.bpm);
  const singleLane = !order.gestureKinds.includes('toss');
  beatHud.dataset.single = String(singleLane);
  beatTargets.toss.hidden = singleLane;
  beatHud.setAttribute('aria-label', singleLane ? '摇盘音符从右向左移动，跟拍左右摇'
    : '摇盘音符表示左右摇，竖箭头表示向上轻颠' + (order.sustainSections.length ? '，金色长条期间持续来回摇盘' : ''));
  tray.setAttribute('aria-label', singleLane ? '左右拖动盘子摇晃甜品' : '拖动盘子来摇晃、轻颠甜品');
  resetSpecialCues();
  for (const target of Object.values(beatTargets)) {
    delete target.dataset.result;
    delete target.dataset.pulse;
  }
  for (const node of beatNodes) node.hidden = true;
  text(el('round-score'), 0);
  el('pause').hidden = lesson;
  el('lesson-return').hidden = !lesson;
  el('round-hud').hidden = lesson;
  el('lesson').hidden = !lesson;
  el('calibration').hidden = true;
  roundCombo.hidden = true;
  el('danger').hidden = true;
  el('fall-label').hidden = true;
  delete el('table').dataset.spilling;
  el('round-progress').hidden = lesson;
  countdown.hidden = true;
  settleBanner.hidden = true;
  hit.hidden = true;
  show('table');
}

function attemptRound() {
  if (phase === 'lesson') save('lesson.' + newLesson, true);
  beginRound();
}

function accentAt(time, kind) {
  const order = orders[stage];
  const song = sound.songTime(clockAnchor + time * 1000) ?? time;
  return chartAccent(order, song - offsetMs / 1000, kind);
}

async function beginRound() {
  if (['opening', 'calibration', 'count-in', 'round', 'spill'].includes(phase)) return;
  const token = ++startToken;
  phase = 'opening';
  clearRoundDialogs();
  const tryingMotion = controls.mode === 'motion';
  sound.stop();
  const audio = sound.unlock();
  const permission = controls.authorize();
  const order = orders[stage];
  roundTrack = performanceTrack(order);
  const buffer = sound.prepare(roundTrack, order.bars);
  resetFrame();
  pointer.reset();
  motion.reset();
  lastJudgement = undefined;
  hitAt = -Infinity;
  lastImpact = undefined;
  spill = null;
  game = createPuddingGame({ ...order, accentAt, actionTiming: true });
  beatFeedback = createBeatFeedback(order);
  toppingFeedback = createToppingFeedback(order);
  toppings = [];
  pendingTopping = null;
  updateTable();
  renderHud(game.snapshot());
  const [unlocked, ready, authorizedMode] = await Promise.all([audio, buffer, permission]);
  if (token !== startToken) return;
  roundMode = authorizedMode;
  if (document.hidden) pause('切回页面后继续');
  else if (!unlocked || !ready || !sound.isRunning()) pause(AUDIO_UNAVAILABLE, { needsAudio: true });
  else if (tryingMotion && roundMode === 'touch') pause(MOTION_DENIED, { touch: true });
  else prepareRound();
}

function prepareRound() {
  if (el('paused').open) el('paused').close();
  text(el('pause-reason'), '');
  resetFrame();
  if (roundMode === 'motion') {
    phase = 'calibration';
    const now = performance.now();
    motion.calibrate(now);
    calibrationDeadline = now + 7000;
    text(el('calibration'), '平端手机，正在校准…');
    el('calibration').hidden = false;
  } else {
    startPlaying();
  }
}

function startPlaying() {
  resetFrame();
  el('calibration').hidden = true;
  el('pause').hidden = false;
  const order = orders[stage];
  beatFeedback.reset(game.physics.state.time - offsetMs / 1000, { interrupted: true });
  if (game.snapshot().phase === 'settling') {
    phase = 'round';
    return;
  }
  countInOffset = game.physics.state.time;
  fullCountIn = countInOffset === 0;
  const lead = fullCountIn ? COUNT_IN_BEATS * order.beatLength : .025;
  if (!sound.isRunning() || !sound.start(roundTrack, order.bars, countInOffset, lead)) {
    pause(AUDIO_UNAVAILABLE, { needsAudio: true });
    return;
  }
  countInStartedAt = performance.now();
  phase = 'count-in';
  countdown.hidden = !fullCountIn;
}

function updatePauseMessage(reason, { needsAudio = false, touch = false, retryMotion = false } = {}) {
  text(el('pause-reason'), reason);
  text(el('resume').lastElementChild, needsAudio ? '点击开启声音' : touch ? '触屏继续' : '继续演奏');
  el('retry-motion').hidden = !retryMotion;
}

function pause(reason, options) {
  if (screen !== 'table' || !['opening', 'calibration', 'count-in', 'round'].includes(phase)) return;
  ++startToken;
  phase = 'paused';
  sound.stop();
  for (const scored of game.interrupt().judgements) beatFeedback.acceptHit(scored);
  beatFeedback.reset(game.physics.state.time - offsetMs / 1000, { interrupted: true });
  discardSpecialCues(game.physics.state.time - offsetMs / 1000);
  lastJudgement = undefined;
  lastImpact = undefined;
  pointer.reset();
  motion.reset();
  resetFrame();
  hit.hidden = true;
  roundCombo.hidden = true;
  countdown.hidden = true;
  el('calibration').hidden = true;
  updatePauseMessage(reason, options);
  if (!el('paused').open && !el('settings').open) el('paused').showModal();
}

async function resumeRound() {
  if (phase !== 'paused' || el('resume').disabled) return;
  const token = ++startToken;
  el('resume').disabled = true;
  const tryingMotion = controls.mode === 'motion';
  const audio = sound.unlock();
  const permission = controls.authorize();
  const order = orders[stage];
  const [unlocked, ready, authorizedMode] = await Promise.all([audio, sound.prepare(roundTrack, order.bars), permission]);
  if (token !== startToken) return;
  el('resume').disabled = false;
  if (document.hidden) return;
  roundMode = authorizedMode;
  if (!unlocked || !ready || !sound.isRunning()) {
    updatePauseMessage(AUDIO_UNAVAILABLE, { needsAudio: true });
    return;
  }
  if (tryingMotion && roundMode === 'touch') {
    updatePauseMessage(MOTION_DENIED, { touch: true });
    return;
  }
  phase = 'opening';
  prepareRound();
}

function renderHud(snapshot) {
  const order = orders[stage];
  const settling = snapshot.phase === 'settling';
  const preparing = shouldPrepareToServe(order, snapshot, offsetMs);
  text(el('round-score'), snapshot.score + toppingFeedback.snapshot().points);
  text(el('round-timer'), Math.ceil(settling ? snapshot.settleRemaining : snapshot.remaining));
  text(el('timer-unit'), settling ? '端稳' : '秒');
  el('round-timer').parentElement.dataset.urgent = String(snapshot.remaining <= 5);
  text(el('round-count'), order.hitTarget ? '命中 ' + snapshot.accentCount + '/' + order.hitTarget : snapshot.count + ' / ' + order.target);
  el('round-toss').hidden = !order.tossTarget;
  text(el('round-toss'), '轻颠 ' + snapshot.tossCount + '/' + order.tossTarget);
  const currentSection = Math.min(2, Math.floor((1 - snapshot.remaining / order.duration) * 3 + 1e-9));
  for (const [index, node] of sectionNodes.entries()) {
    const count = snapshot.sections[index];
    const target = snapshot.sectionTarget;
    const label = ['前段 ', '中段 ', '尾段 '][index] + count + '/' + target;
    if (node.textContent !== label) {
      text(node.firstElementChild, label);
      node.style.setProperty('--fill', Math.min(1, count / target) * 100 + '%');
    }
    node.dataset.current = String(index === currentSection);
    node.dataset.complete = String(count >= target);
  }
  el('round-progress').firstElementChild.style.transform = 'scaleX(' + snapshot.remaining / order.duration + ')';
  el('round-objectives').hidden = settling;
  el('settle').hidden = !settling;
  beatHud.hidden = settling || preparing;
  el('settle').querySelector('b').style.transform = 'scaleX(' + snapshot.settleProgress + ')';
  settleBanner.hidden = !settling && !preparing;
  if (!settleBanner.hidden) {
    settleBanner.dataset.phase = settling ? 'settling' : 'prepare';
    const caption = settleBanner.lastElementChild;
    text(caption.firstElementChild, settling ? '稳住盘子' : '准备端稳');
    text(caption.lastElementChild, settling
      ? (roundMode === 'motion' ? '保持手机水平' : '松开手指，等布丁停稳')
      : (roundMode === 'motion' ? '放轻动作，慢慢端平' : '松开手指，让甜品停稳'));
    settleBanner.style.setProperty('--steady', snapshot.settleProgress.toFixed(3));
  }
  const danger = el('danger');
  danger.hidden = !snapshot.warning;
  if (snapshot.warning) text(danger.lastElementChild, snapshot.warning);
}

const judgementLabels = { perfect: '完美！', great: '很好！', good: '不错！', miss: '错过' };

function pulseHaptics(pattern) {
  if (!reduced) navigator.vibrate?.(pattern);
}

function flashJudgement(judgement, now) {
  if (judgement.points > 0) {
    const { streak } = judgement;
    lastImpact = { tier: judgement.tier, streak, shownAt: now };
    if (streak >= 3 && streak % 3 === 0) pulseHaptics([20, 28, 24]);
    else if (judgement.tier === 'perfect') pulseHaptics(24);
    text(roundCombo.firstElementChild, '×' + streak);
    roundCombo.dataset.charged = String(streak >= 5);
    roundCombo.hidden = streak < 2;
    if (!roundCombo.hidden) {
      roundCombo.dataset.pop = 'true';
      for (const animation of roundCombo.getAnimations()) animation.currentTime = 0;
    }
  } else {
    sound.judgement(judgement);
  }
  // Keep the action's rating readable when the previous note expires in the same moment.
  if (judgement.tier === 'miss' && !hit.hidden && hit.dataset.tier !== 'miss' && now - hitAt < 225) return;
  lastJudgement = { ...judgement, shownAt: now };
  hit.dataset.tier = judgement.tier;
  text(hit.querySelector('b'), judgementLabels[judgement.tier]);
  const scoreBadge = hit.lastElementChild;
  scoreBadge.hidden = !judgement.points;
  text(scoreBadge.firstElementChild, judgement.points ? '+' + judgement.points : '');
  const timing = judgement.tier === 'great' || judgement.tier === 'good'
    ? (judgement.errorMs < 0 ? '偏快' : '偏慢') : '';
  scoreBadge.lastElementChild.hidden = !timing;
  text(scoreBadge.lastElementChild, timing);
  hitAt = now;
  hit.hidden = false;
  for (const animation of hit.getAnimations()) animation.currentTime = 0;
}

function showResult(snapshot) {
  phase = 'result';
  const order = orders[stage];
  snapshot = { ...snapshot, score: snapshot.score + toppingFeedback.snapshot().points };
  const served = snapshot.phase === 'served';
  const nextWasOpen = isStageUnlocked(stage + 1);
  const newRecord = records.record(order.id, roundMode, snapshot);
  const earned = starsEarned(snapshot, order.target);
  if (earned > starsFor(stage)) {
    starMemory.set(order.id, earned);
    save(order.id + '.stars', earned);
  }
  const last = stage + 1 === orders.length;
  const next = orders[stage + 1];
  const canAdvance = served && isStageUnlocked(stage + 1);
  const newDessert = canAdvance && !nextWasOpen && next.material !== order.material;
  el('results').dataset.outcome = served ? 'served' : 'failed';
  el('results').dataset.newDessert = String(newDessert);
  startPreview('result-dessert', order.material, served ? 'toss' : 'idle');
  el('result-medal').hidden = !served;
  starIcons(el('result-stars'), earned);
  const finish = served ? (last && orders.every((_, index) => isStageCleared(index)) ? '全甜点已上桌！' : '成功上桌！')
    : snapshot.phase === 'spill' ? '甜点掉啦！' : '差一点上桌';
  text(el('result-heading'), finish);
  text(el('result-detail'), (served ? snapshot.count + ' 次回弹' : snapshot.reason) + ' · 最佳连击 ' + snapshot.bestStreak);
  text(el('result-score'), snapshot.score);
  const best = records.best(order.id, roundMode);
  text(el('result-record'), newRecord ? '本关新纪录！' : best ? '本关纪录 ' + best : '');
  el('unlocked').hidden = !canAdvance || nextWasOpen;
  el('unlocked').dataset.celebration = String(newDessert);
  text(el('unlock-status'), newDessert ? '新甜品解锁' : '新关卡解锁');
  text(el('unlocked-name'), canAdvance ? next.name + ' · 第 ' + next.stage + ' 关' : '');
  const unlockImage = el('unlocked-image');
  unlockImage.hidden = !newDessert;
  el('unlocked-medal').hidden = newDessert;
  if (newDessert) art.thumbnail(unlockImage, next.material);
  if (newDessert) sound.celebrate();
  else if (served) sound.served();
  el('next-stage').hidden = !canAdvance;
  text(el('retry').lastElementChild, served ? '再玩一次' : '免费再玩');
  showStorageStatus();
  show('results');
  el('result-heading').setAttribute('tabindex', '-1');
  el('result-heading').focus({ preventScroll: true });
}

function stopRound(snapshot, now) {
  sound.stop();
  pointer.reset();
  resetSpecialCues();
  if (snapshot.phase === 'spill') {
    sound.spilled();
    phase = 'spill';
    spill = { start: now, ...createPuddingFall(game.physics.state, { reducedMotion: reduced }), snapshot };
    el('table').dataset.spilling = 'true';
    el('pause').hidden = true;
    el('danger').hidden = true;
    const fallLabel = el('fall-label');
    text(fallLabel, game.physics.state.fallen ? '甜点掉啦！' : snapshot.reason);
    fallLabel.hidden = false;
    roundCombo.hidden = true;
    hit.hidden = true;
    beatHud.hidden = true;
    return;
  }
  showResult(snapshot);
}

function keepMotionPeaks(peaks, events) {
  for (const event of events) {
    const slot = event.type === 'landing' ? 'landing' : event.type === 'sway_peak' ? 'sway' : null;
    if (slot && Math.abs(event.value) > Math.abs(peaks[slot]?.value ?? 0)) peaks[slot] = event;
  }
}

function drawLesson(elapsed) {
  lessonTime += elapsed;
  const cycle = lessonTime % 2.9;
  const live = pointer.read(performance.now());
  let drive = live;
  if (!reduced && !live.x && !live.y) {
    if (lessonKind === 'sway') drive = { x: cycle < .15 ? .75 : cycle > 1.36 && cycle < 1.52 ? -.72 : 0, y: 0 };
    else if (lessonKind === 'toss') drive = { x: 0, y: cycle < .10 ? .76 : cycle < .23 ? -.52 : 0 };
    else if (lessonKind === 'sustain') drive = { x: Math.sin(lessonTime * 6.3) * .48, y: 0 };
  }
  accumulator += elapsed;
  const peaks = {};
  while (accumulator >= STEP_SECONDS) {
    keepMotionPeaks(peaks, teachingTray.step(drive).events);
    accumulator -= STEP_SECONDS;
  }
  const lessonToppings = lessonKind === 'topping' && cycle >= .5
    ? [{ kind: 'sugar', at: teachingTray.state.time - (cycle - .5) }]
    : [];
  render.draw(teachingTray.state, orders[stage].material, { ...peaks, toppings: lessonToppings, reducedMotion: reduced });
}

const toppingLabels = { sugar: '糖粉', chocolate: '巧克力' };
const TOPPING_PREVIEW = .9;

function resetSpecialCues() {
  toppingPrompt = null;
  toppingResult = null;
  sustainResult = null;
  toppingCue.hidden = sustainCue.hidden = true;
  sustainNote.hidden = true;
}

function placeTopping(event, age = 0) {
  toppings.push({ kind: event.kind, at: game.physics.state.time - age });
}

function discardSpecialCues(songTime) {
  toppingFeedback.reset(songTime);
  if (pendingTopping) placeTopping(pendingTopping, 1);
  pendingTopping = null;
  resetSpecialCues();
}

function showSustain(songTime, now) {
  const span = beatFeedback.sustainAt(songTime);
  const result = now - sustainResult?.shownAt < 1100 ? sustainResult : null;
  sustainCue.hidden = !span && !result;
  if (sustainCue.hidden) return 0;
  const completed = result?.tier === 'great' || span?.progress === 1;
  const progress = completed ? 1 : span?.progress ?? result?.progress ?? 0;
  sustainCue.dataset.active = String(Boolean(span?.active));
  sustainCue.dataset.result = completed ? 'great' : result?.tier ?? '';
  const label = completed ? '连摇完成！' : result?.tier === 'miss' ? '这一段没摇满'
    : span?.active ? '来回摇盘，填满金条' : '准备连续左右摇';
  text(sustainCue.firstElementChild.lastElementChild, label);
  sustainCue.lastElementChild.setAttribute('aria-valuenow', Math.round(progress * 100));
  sustainCue.style.setProperty('--sustain', progress);
  return progress;
}

function showToppings(songTime, now, reportMisses) {
  for (const missed of toppingFeedback.advance(songTime, { reportMisses })) {
    toppingResult = { ...missed, shownAt: now };
    sound.judgement(missed);
  }
  if (pendingTopping && songTime >= pendingTopping.at - 1e-6) {
    placeTopping(pendingTopping);
    toppingResult = { ...pendingTopping, shownAt: now };
    pendingTopping = null;
  }
  toppingPrompt = toppingFeedback.peek(songTime, TOPPING_PREVIEW);
  const recent = now - toppingResult?.shownAt < 1050 ? toppingResult : null;
  toppingCue.hidden = !toppingPrompt && !recent;
  toppingTap.hidden = !toppingPrompt;
  toppingGrade.hidden = !recent;
  if (toppingPrompt) {
    const { kind, at, openAt, closeAt } = toppingPrompt;
    if (toppingTap.dataset.kind !== kind) {
      toppingTap.dataset.kind = kind;
      setIcon(toppingTap.firstElementChild, kind);
      text(toppingTap.querySelector('strong'), '撒' + toppingLabels[kind]);
    }
    const active = songTime >= openAt && songTime <= closeAt;
    toppingTap.dataset.active = String(active);
    text(toppingTap.querySelector('small'), active ? '跟拍轻点' : '等亮起');
    toppingTap.style.setProperty('--topping', Math.max(0, Math.min(1, 1 - (at - songTime) / TOPPING_PREVIEW)));
  }
  if (recent) {
    toppingGrade.dataset.tier = recent.tier;
    const outcome = recent.points ? judgementLabels[recent.tier] + ' +' + recent.points : '错过 · 未撒上';
    text(toppingGrade, toppingLabels[recent.kind] + ' · ' + outcome);
  }
}

function tapTopping(event) {
  if (phase !== 'round' || !toppingPrompt || toppingCue.hidden || beatHud.hidden) return;
  const now = performance.now();
  const clickedAt = event.timeStamp > 0 && event.timeStamp <= now ? event.timeStamp : now;
  const songTime = sound.songTime(clickedAt);
  if (songTime === null) return;
  const accepted = toppingFeedback.tap(songTime - offsetMs / 1000, toppingPrompt.id);
  if (!accepted) return;
  pendingTopping = accepted;
  sound.judgement(accepted, toppingPrompt.at);
}

function showSustainNote(sections, position, progress) {
  // The sustain input window extends half a beat beyond the first and last cue centers.
  const section = sections.find(({ startBeat, endBeat }) =>
    startBeat - .5 - position <= BEAT_LOOKAHEAD && position <= endBeat + .5);
  const hidden = !section;
  if (sustainNote.hidden !== hidden) sustainNote.hidden = hidden;
  if (hidden) return;
  sustainNote.style.setProperty('--head-travel', ((section.startBeat - .5 - position) / BEAT_LOOKAHEAD).toFixed(3));
  sustainNote.style.setProperty('--tail-travel', ((section.endBeat + .5 - position) / BEAT_LOOKAHEAD).toFixed(3));
  sustainNote.style.setProperty('--sustain', progress);
}

function showBeats(order, songTime, now) {
  const position = songTime / order.beatLength;
  const sustainProgress = showSustain(songTime, now);
  showSustainNote(order.sustainSections, position, sustainProgress);
  const base = Math.floor(position * TICKS + 1e-8);
  const previousKind = order.grid[base];
  const lateWindow = order.goodWindowMs / 1000 / order.beatLength;
  const recent = lastJudgement && now - lastJudgement.shownAt < 220 ? lastJudgement : null;
  for (const [kind, target] of Object.entries(beatTargets)) {
    target.dataset.pulse = String(previousKind === kind && position - base / TICKS < .18);
    target.dataset.result = recent?.kind === kind ? recent.tier : '';
  }
  for (let offset = 0; offset < beatNodes.length; offset++) {
    const tick = base - TICKS + offset;
    const index = tick / TICKS;
    const node = beatNodes[(tick % beatNodes.length + beatNodes.length) % beatNodes.length];
    const kind = order.grid[tick];
    const distance = index - position;
    const scored = recent?.beatId === index && recent.points > 0;
    const held = kind === 'sway' && order.sustainSections.some(({ startBeat, endBeat }) => index >= startBeat && index <= endBeat);
    const hidden = !kind || held || (!scored && (distance < -lateWindow || distance > BEAT_LOOKAHEAD));
    if (node.hidden !== hidden) node.hidden = hidden;
    if (hidden) continue;
    if (node.dataset.kind !== kind) {
      node.dataset.kind = kind;
      setIcon(node, kind === 'toss' ? 'bounce' : 'sway');
    }
    // A confirmed note flashes at its own circle even if physics completed after its window.
    node.style.setProperty('--travel', (scored ? 0 : Math.max(0, distance) / BEAT_LOOKAHEAD).toFixed(3));
    node.style.opacity = (scored ? 1 : Math.min(1, (BEAT_LOOKAHEAD - distance) * 2, 1 + distance / lateWindow)).toFixed(3);
  }
  return nextCue(order, position);
}

function countInFrame(now, elapsed) {
  if (document.hidden || elapsed > PAUSE_SECONDS) {
    pause('页面中断，点击继续。');
    return;
  }
  const audible = sound.songTime(Math.max(now, countInStartedAt));
  if (audible === null) {
    pause(AUDIO_INTERRUPTED, { needsAudio: true });
    return;
  }
  const order = orders[stage];
  const remaining = countInOffset - audible;
  if (remaining <= 1e-6) {
    phase = 'round';
    countdown.hidden = true;
    clockAnchor = now - audible * 1000;
    lastFrame = clockAnchor + countInOffset * 1000;
  } else if (fullCountIn) {
    text(countdown.lastElementChild, Math.min(COUNT_IN_BEATS, Math.ceil(remaining / order.beatLength)));
  }
  const cue = beatHud.hidden ? undefined : showBeats(order, audible - offsetMs / 1000, now);
  render.draw(game.physics.state, order.material, { cue, toppings });
}

function playFrame(now, elapsed) {
  if (document.hidden || elapsed > PAUSE_SECONDS) {
    pause('页面中断，点击继续。');
    return;
  }
  if (roundMode === 'motion' && motion.status(now).startsWith('体感数据已中断')) {
    pause('体感数据断开，继续时会重新校准');
    return;
  }
  const recovering = elapsed > STALL_SECONDS;
  let snapshot = game.snapshot();
  const order = orders[stage];
  const audible = sound.songTime(now);
  const anchoredTime = (now - clockAnchor) / 1000;
  const untilEnd = order.duration - anchoredTime;
  if (audible === null && snapshot.phase === 'playing' && (!sound.isRunning() || untilEnd > order.beatLength)) {
    pause(AUDIO_INTERRUPTED, { needsAudio: true });
    return;
  }
  accumulator += elapsed;
  if (!recovering) input = roundMode === 'motion' ? motion.read(now) : pointer.read(now, clockAnchor);
  if (recovering) {
    pointer.reset();
    game.discardInput();
    snapshot = game.snapshot();
    for (const scored of snapshot.judgements) beatFeedback.acceptHit(scored);
    input = neutral;
    if (audible !== null && snapshot.phase === 'playing') {
      accumulator = Math.max(0, audible - game.physics.state.time);
      clockAnchor = now - audible * 1000;
      beatFeedback.reset(audible - offsetMs / 1000);
      discardSpecialCues(audible - offsetMs / 1000);
    }
  }
  const peaks = {};
  const useMotionTiming = roundMode === 'motion';
  const toRoundTime = stamp => (stamp - clockAnchor) / 1000;
  const convert = sample => sample && {
    direction: sample.direction, time: toRoundTime(sample.timeMs), peakTime: () => toRoundTime(sample.peakTimeMs()),
  };
  const drive = input.swing ? {
    ...input, swingFloor: toRoundTime(input.swingFloorMs),
    swing: { sway: convert(input.swing.sway), toss: convert(input.swing.toss) },
  } : input;
  while (accumulator + 1e-8 >= STEP_SECONDS && (snapshot.phase === 'playing' || snapshot.phase === 'settling')) {
    // Missing sensor or pointer samples can't earn stable holding time.
    snapshot = game.step(drive, !recovering, useMotionTiming && !recovering);
    if (!recovering) {
      keepMotionPeaks(peaks, game.physics.state.events);
      for (const scored of snapshot.judgements) {
        const hitTime = sound.songTime(clockAnchor + scored.timingAt * 1000) ?? scored.timingAt;
        const judgement = beatFeedback.acceptHit(scored, hitTime - offsetMs / 1000);
        if (judgement) sound.judgement(judgement, judgement.beatId * order.beatLength);
      }
    }
    accumulator -= STEP_SECONDS;
  }
  renderHud(snapshot);
  if (now - hitAt > 760) hit.hidden = true;
  let cue;
  if (snapshot.phase === 'playing') {
    const performanceTime = (audible ?? game.physics.state.time) - offsetMs / 1000;
    if (!recovering && !beatHud.hidden) beatFeedback.sampleSustain(performanceTime, input.x);
    const through = (sound.songTime(clockAnchor + snapshot.timingThrough * 1000) ?? snapshot.timingThrough) - offsetMs / 1000;
    const judgements = beatFeedback.advance(performanceTime, { through, reportMisses: !recovering && !beatHud.hidden });
    for (const judgement of judgements) {
      if (judgement.type !== 'sustain') {
        flashJudgement(judgement, now);
        continue;
      }
      sustainResult = { tier: judgement.tier, progress: judgement.progress, shownAt: now };
      if (judgement.tier === 'great') {
        sound.sustain();
        pulseHaptics([20, 36, 42]);
      }
    }
    if (!beatHud.hidden) {
      cue = showBeats(order, performanceTime, now);
      showToppings(performanceTime, now, !recovering);
    } else {
      sustainCue.hidden = toppingCue.hidden = true;
    }
  } else {
    sustainCue.hidden = toppingCue.hidden = true;
    if (sound.hasClock()) sound.stop();
  }
  if (snapshot.streak < 2) roundCombo.hidden = true;
  const impact = lastImpact && now - lastImpact.shownAt < 440
    ? { tier: lastImpact.tier, streak: lastImpact.streak, age: (now - lastImpact.shownAt) / 1000 }
    : null;
  const sustainImpact = sustainResult?.tier === 'great' && now - sustainResult.shownAt < 620
    ? { age: (now - sustainResult.shownAt) / 1000 }
    : null;
  if (order.material === 'matcha-yokan' && peaks.landing?.value >= .15 && snapshot.phase !== 'spill') sound.yokanLanded();
  render.draw(game.physics.state, order.material, {
    cue, settling: snapshot.phase === 'settling' ? snapshot.settleProgress : null,
    danger: snapshot.warning, impact, sustainImpact, toppings,
    ...peaks, reducedMotion: reduced,
  });
  if (snapshot.phase !== 'playing' && snapshot.phase !== 'settling') stopRound(snapshot, now);
}

function frame(now) {
  const first = lastFrame === null;
  const elapsed = first ? 0 : Math.max(0, (now - lastFrame) / 1000);
  lastFrame = now;
  if (phase === 'lesson') drawLesson(Math.min(.05, elapsed));
  else if (phase === 'calibration') {
    const { state, status } = controls.calibration(now, calibrationDeadline);
    if (state === 'ready') startPlaying();
    else if (state === 'expired') {
      roundMode = controls.mode;
      pause(status, { touch: true, retryMotion: true });
    } else text(el('calibration'), status);
    render.draw(game.physics.state, orders[stage].material);
  } else if (phase === 'opening') {
    render.draw(game.physics.state, orders[stage].material);
  } else if (phase === 'count-in') countInFrame(now, elapsed);
  else if (phase === 'round') playFrame(now, elapsed);
  else if (phase === 'spill') {
    const time = (now - spill.start) / 1000;
    const pose = spill.pose(time);
    render.draw(pose, orders[stage].material, { danger: time < .23 && pose.fall.released, toppings, reducedMotion: reduced });
    if (time >= spill.duration) {
      delete el('table').dataset.spilling;
      showResult(spill.snapshot);
    }
  }
  if (screen === 'map') animatePreview('selected-image', now);
  if (screen === 'results') animatePreview('result-dessert', now);
  requestAnimationFrame(frame);
}

el('enter').addEventListener('click', () => {
  showMap(availableStage());
  activateMenuControls();
  el('map-heading').focus({ preventScroll: true });
});
el('title-return').addEventListener('click', () => { show('title'); void startMenuMusic(); el('enter').focus(); });
el('stage-start').addEventListener('click', openStage);
el('ad-audio').addEventListener('click', async () => {
  if (!afterAd || !menuVisible() || muted) return;
  await startMenuMusic();
  refreshAdAudio();
});
el('unlock-chapter-ad').addEventListener('click', async () => {
  if (adPlaying || screen !== 'map' || phase !== 'idle' || el('settings').open || el('unlock-chapter-ad').hidden) return;
  const requestedChapter = chapter;
  const number = MENU_COURSES.indexOf(requestedChapter) + 1;
  const entry = orders.findIndex(order => order.chapter === requestedChapter);
  if (number <= 1 || isStageUnlocked(entry)) return;
  const result = await playChapterAd(number);
  if (!result.rewarded) return;
  const saved = unlockChapterByAd(number);
  if (screen === 'map' && phase === 'idle' && chapter === requestedChapter) {
    stage = entry;
    dessert = Math.floor(stage / 3);
    renderMap();
    notifyAd('第 ' + number + ' 章第 1 关已解锁' + (saved ? '，已保存' : '，仅本页有效，刷新后可能丢失'));
    el('stage-start').focus({ preventScroll: true });
  }
});
el('lesson-return').addEventListener('click', () => showMap());
el('lesson-start').addEventListener('click', attemptRound);
for (const kind of lessonTypes) el('lesson-' + kind).addEventListener('click', () => {
  lessonKind = kind;
  lessonTime = 0;
  teachingTray.reset();
  render.reset();
  refreshLesson();
});
toppingTap.addEventListener('pointerdown', event => {
  if (event.button === 0) tapTopping(event);
});
toppingTap.addEventListener('click', event => {
  if (event.detail === 0) tapTopping(event);
});
el('offset-ms').addEventListener('input', event => {
  offsetMs = normalizeOffset(event.target.value);
  save('offsetMs', String(offsetMs));
  refreshSettings();
});
el('retry').addEventListener('click', beginRound);
el('next-stage').addEventListener('click', () => {
  if (!el('next-stage').hidden && isStageUnlocked(stage + 1)) showMap(stage + 1);
});
el('map-return').addEventListener('click', () => showMap());
el('leave-round').addEventListener('click', () => showMap());
el('pause').addEventListener('click', () => pause('盘子停在这一拍'));
el('resume').addEventListener('click', resumeRound);
el('retry-motion').addEventListener('click', () => {
  if (phase !== 'paused' || el('resume').disabled) return;
  controls.select('motion');
  void resumeRound();
});
el('paused').addEventListener('cancel', event => { event.preventDefault(); void resumeRound(); });
for (const button of document.querySelectorAll('[data-settings]')) button.addEventListener('click', showSettings);
el('settings').querySelector('[data-close]').addEventListener('click', () => el('settings').close());
el('settings').addEventListener('close', () => {
  ++modeRequest;
  if (pauseSettings && phase === 'paused' && !el('paused').open) el('paused').showModal();
  pauseSettings = false;
});
el('use-touch').addEventListener('click', () => {
  ++modeRequest;
  controls.select('touch', true);
  text(el('settings-message'), '');
});
el('use-motion').addEventListener('click', async () => {
  const request = ++modeRequest;
  void startMenuMusic();
  el('use-motion').disabled = true;
  const defaultMotion = controls.mode === 'motion';
  const permitted = defaultMotion ? (await controls.authorize()) === 'motion' : await motion.enable();
  if (request !== modeRequest || !el('settings').open) return;
  el('use-motion').disabled = false;
  if (permitted) controls.select('motion', true);
  text(el('settings-message'), permitted ? '开局时平端手机校准。'
    : defaultMotion ? MOTION_DENIED : motion.status(performance.now()));
});
el('mute').addEventListener('click', () => {
  muted = !muted;
  sound.setMuted(muted);
  save('mute', muted);
  if (afterAd) refreshAdAudio();
  refreshSettings();
  if (!muted) void startMenuMusic();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    if (phase === 'paused') {
      ++startToken;
      el('resume').disabled = false;
    } else {
      pause('切回页面后继续');
    }
    sound.stop();
  } else {
    void resumeVisibleAudio();
  }
});
refreshSettings();
requestAnimationFrame(frame);
