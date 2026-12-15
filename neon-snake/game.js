'use strict';

const COLS = 24;
const ROWS = 24;
const CELL = 30;
const VIEW = COLS * CELL;
const BASE_TICK = 160;
const MIN_TICK = 64;
const TICK_STEP = 4;
const FOOD_SCORE = 10;
const MAX_LEVEL = 8;
const FOODS_PER_LEVEL = 3;
const STORAGE_BEST = 'neon-snake.best';
const STORAGE_SOUND = 'neon-snake.sound';
const TAU = Math.PI * 2;

const UP = Object.freeze({ x: 0, y: -1 });
const DOWN = Object.freeze({ x: 0, y: 1 });
const LEFT = Object.freeze({ x: -1, y: 0 });
const RIGHT = Object.freeze({ x: 1, y: 0 });
const DIR_BY_NAME = { up: UP, down: DOWN, left: LEFT, right: RIGHT };
const KEY_DIRS = {
  ArrowUp: UP, w: UP, W: UP,
  ArrowDown: DOWN, s: DOWN, S: DOWN,
  ArrowLeft: LEFT, a: LEFT, A: LEFT,
  ArrowRight: RIGHT, d: RIGHT, D: RIGHT,
};
const STATE_META = {
  idle: { zh: '待機中', en: 'STANDBY', chip: '待機中' },
  running: { zh: '遊戲進行中', en: 'RUNNING', chip: '遊戲進行中' },
  paused: { zh: '已暫停', en: 'PAUSED', chip: '已暫停' },
  gameover: { zh: '遊戲結束', en: 'GAME OVER', chip: '遊戲結束' },
};
const SCREEN_KEYS = {
  start: { section: 'screenStart', title: 'startTitle', focus: 'startBtn' },
  pause: { section: 'screenPause', title: 'pauseTitle', focus: 'resumeBtn' },
  over: { section: 'screenOver', title: 'overTitle', focus: 'playAgainBtn' },
};

const BODY_START = [64, 248, 214];
const BODY_END = [36, 130, 250];
const WHITE = [255, 255, 255];

const dom = {
  app: document.getElementById('app'),
  canvas: document.getElementById('gameCanvas'),
  overlay: document.getElementById('overlay'),
  screenStart: document.getElementById('screenStart'),
  screenPause: document.getElementById('screenPause'),
  screenOver: document.getElementById('screenOver'),
  startBtn: document.getElementById('startBtn'),
  resumeBtn: document.getElementById('resumeBtn'),
  pauseRestartBtn: document.getElementById('pauseRestartBtn'),
  playAgainBtn: document.getElementById('playAgainBtn'),
  pauseToggle: document.getElementById('pauseToggle'),
  pauseToggleLabel: document.getElementById('pauseToggleLabel'),
  restartBtn: document.getElementById('restartBtn'),
  soundToggle: document.getElementById('soundToggle'),
  soundLabel: document.getElementById('soundLabel'),
  scoreValue: document.getElementById('scoreValue'),
  bestValue: document.getElementById('bestValue'),
  statusText: document.getElementById('statusText'),
  statusSub: document.getElementById('statusSub'),
  chipText: document.getElementById('chipText'),
  pauseScore: document.getElementById('pauseScore'),
  finalScore: document.getElementById('finalScore'),
  finalBest: document.getElementById('finalBest'),
  recordBadge: document.getElementById('recordBadge'),
  speedBox: document.getElementById('speedBox'),
  speedLabel: document.getElementById('speedLabel'),
  speedValue: document.getElementById('speedValue'),
  speedBars: document.getElementById('speedBars'),
  dpad: document.querySelector('.dpad'),
  srAnnouncer: document.getElementById('srAnnouncer'),
};
const ctx = dom.canvas.getContext('2d');

let state = 'idle';
let snake = [];
let prevSnake = [];
let food = { x: 17, y: 12 };
let direction = RIGHT;
let turnQueue = [];
let score = 0;
let foodsEaten = 0;
let best = loadBest();
let newRecord = false;
let tick = BASE_TICK;
let acc = 0;
let lastTs = 0;
let visualTime = 0;
let particles = [];
let floaters = [];
let rings = [];
let shake = 0;
let eatFlash = 0;
let overlayTimer = 0;
let overlayName = 'start';
let scale = 1;
let swipeStart = null;
let soundEnabled = readSoundPref();
let audioCtx = null;
let announceTimer = 0;
let reduceMotion = false;

const motionQuery = typeof window.matchMedia === 'function'
  ? window.matchMedia('(prefers-reduced-motion: reduce)')
  : null;
reduceMotion = !!(motionQuery && motionQuery.matches);

/* --------------------------------------------------------------------------
   Small helpers
   -------------------------------------------------------------------------- */

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function easeOutCubic(t) {
  return 1 - Math.pow(1 - clamp(t, 0, 1), 3);
}

function formatScore(value) {
  return String(Math.max(0, Math.floor(value))).padStart(4, '0');
}

function rgb(color, alpha = 1) {
  return `rgba(${Math.round(color[0])}, ${Math.round(color[1])}, ${Math.round(color[2])}, ${alpha})`;
}

function mixColor(a, b, t) {
  const k = clamp(t, 0, 1);
  return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
}

function roundedRectPath(c, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  c.beginPath();
  c.moveTo(x + radius, y);
  c.arcTo(x + w, y, x + w, y + h, radius);
  c.arcTo(x + w, y + h, x, y + h, radius);
  c.arcTo(x, y + h, x, y, radius);
  c.arcTo(x, y, x + w, y, radius);
  c.closePath();
}

function restartCssAnimation(el, className) {
  el.classList.remove(className);
  void el.offsetWidth;
  el.classList.add(className);
}

function copySnake(source) {
  return source.map((segment) => ({ x: segment.x, y: segment.y }));
}

function safeGet(key) {
  try {
    return window.localStorage.getItem(key);
  } catch (error) {
    return null;
  }
}

function safeSet(key, value) {
  try {
    window.localStorage.setItem(key, value);
  } catch (error) {
    /* Storage can be unavailable in private browsing; the game still works. */
  }
}

function loadBest() {
  const stored = Number.parseInt(safeGet(STORAGE_BEST) ?? '', 10);
  return Number.isFinite(stored) && stored > 0 ? stored : 0;
}

function readSoundPref() {
  return safeGet(STORAGE_SOUND) !== '0';
}

function announce(message) {
  clearTimeout(announceTimer);
  dom.srAnnouncer.textContent = '';
  announceTimer = setTimeout(() => {
    dom.srAnnouncer.textContent = message;
  }, 30);
}

function vibrate(ms) {
  if (typeof navigator.vibrate === 'function') {
    try {
      navigator.vibrate(ms);
    } catch (error) {
      /* Vibration is a progressive enhancement. */
    }
  }
}

/* --------------------------------------------------------------------------
   Audio (synthesised with Web Audio — no sound files required)
   -------------------------------------------------------------------------- */

function getAudio() {
  if (!soundEnabled) return null;
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return null;
  if (!audioCtx) {
    try {
      audioCtx = new AudioCtor();
    } catch (error) {
      return null;
    }
  }
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => {});
  }
  return audioCtx;
}

function tone({ freq, to = freq, dur = 0.09, type = 'triangle', vol = 0.04, delay = 0 }) {
  const ac = getAudio();
  if (!ac) return;
  try {
    const start = ac.currentTime + delay;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(20, freq), start);
    if (to !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + dur);
    }
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), start + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(start);
    osc.stop(start + dur + 0.04);
  } catch (error) {
    /* Audio is optional; ignore playback errors. */
  }
}

function playStartSound() {
  if (!soundEnabled) return;
  [392, 523.25, 659.25, 880].forEach((freq, index) => {
    tone({
      freq,
      dur: index === 3 ? 0.16 : 0.075,
      type: 'triangle',
      vol: 0.038,
      delay: index * 0.065,
    });
  });
}

function playEatSound(leveledUp) {
  const level = currentLevel();
  const base = 520 + level * 38;
  tone({ freq: base, to: base * 1.22, dur: 0.075, type: 'triangle', vol: 0.045 });
  tone({ freq: base * 1.5, to: base * 1.8, dur: 0.085, type: 'sine', vol: 0.034, delay: 0.055 });
  if (leveledUp) {
    tone({ freq: 1174.66, to: 1567.98, dur: 0.15, type: 'sine', vol: 0.032, delay: 0.12 });
  }
}

function playPauseSound(pausing) {
  if (pausing) {
    tone({ freq: 520, to: 360, dur: 0.11, type: 'sine', vol: 0.035 });
  } else {
    tone({ freq: 360, to: 560, dur: 0.11, type: 'sine', vol: 0.035 });
  }
}

function playGameOverSound(isRecord) {
  if (!soundEnabled) return;
  tone({ freq: 392, to: 294, dur: 0.18, type: 'triangle', vol: 0.05 });
  tone({ freq: 294, to: 196, dur: 0.2, type: 'triangle', vol: 0.05, delay: 0.16 });
  tone({ freq: 196, to: 82, dur: 0.42, type: 'sawtooth', vol: 0.028, delay: 0.34 });
  if (isRecord) {
    [659.25, 830.61, 987.77, 1318.51].forEach((freq, index) => {
      tone({ freq, dur: 0.17, type: 'sine', vol: 0.034, delay: 0.86 + index * 0.085 });
    });
  }
}

function syncSoundUI() {
  dom.soundToggle.setAttribute('aria-pressed', String(soundEnabled));
  dom.soundToggle.setAttribute('aria-label', soundEnabled ? '關閉音效' : '開啟音效');
  dom.soundLabel.textContent = soundEnabled ? '音效 ON' : '音效 OFF';
}

function toggleSound() {
  soundEnabled = !soundEnabled;
  safeSet(STORAGE_SOUND, soundEnabled ? '1' : '0');
  syncSoundUI();
  if (soundEnabled) {
    tone({ freq: 660, to: 880, dur: 0.1, type: 'sine', vol: 0.04 });
  }
}

/* --------------------------------------------------------------------------
   HUD + overlay state
   -------------------------------------------------------------------------- */

function setState(next) {
  state = next;
  const meta = STATE_META[next];
  dom.app.dataset.state = next;
  dom.statusText.textContent = meta.zh;
  dom.statusSub.textContent = meta.en;
  dom.chipText.textContent = meta.chip;

  const paused = next === 'paused';
  dom.pauseToggle.disabled = next === 'idle' || next === 'gameover';
  dom.pauseToggle.classList.toggle('is-resume', paused);
  dom.pauseToggleLabel.textContent = paused ? '繼續' : '暫停';
  dom.pauseToggle.setAttribute('aria-label', paused ? '繼續遊戲' : '暫停遊戲');
}

function updateScoreUI(animate = false) {
  dom.scoreValue.textContent = formatScore(score);
  dom.bestValue.textContent = formatScore(best);
  if (animate) restartCssAnimation(dom.scoreValue, 'is-popping');
}

function currentLevel() {
  return Math.min(MAX_LEVEL, 1 + Math.floor(foodsEaten / FOODS_PER_LEVEL));
}

function computeTick() {
  return Math.max(MIN_TICK, BASE_TICK - foodsEaten * TICK_STEP);
}

function updateSpeedUI(freshLevel = false) {
  const level = currentLevel();
  dom.speedLabel.textContent = `LV.${level}`;
  dom.speedValue.textContent = `${tick} ms / 格`;
  dom.speedBars.setAttribute('aria-label', `移動速度等級 ${level}，共 ${MAX_LEVEL} 級`);
  dom.speedBox.classList.toggle('is-max', level >= MAX_LEVEL);

  const bars = dom.speedBars.children;
  for (let i = 0; i < bars.length; i += 1) {
    const active = i < level;
    const wasActive = bars[i].classList.contains('is-active');
    bars[i].classList.toggle('is-active', active);
    if (freshLevel && active && !wasActive) {
      restartCssAnimation(bars[i], 'is-fresh');
    }
  }
}

function showOverlay(name, focusPrimary = true) {
  overlayName = name;
  const meta = SCREEN_KEYS[name];
  dom.overlay.hidden = false;
  dom.overlay.dataset.screen = name;
  dom.overlay.setAttribute('aria-labelledby', meta.title);
  Object.keys(SCREEN_KEYS).forEach((key) => {
    dom[SCREEN_KEYS[key].section].hidden = key !== name;
  });

  if (focusPrimary) {
    const target = dom[meta.focus];
    requestAnimationFrame(() => {
      if (overlayName === name && !dom.overlay.hidden) {
        target.focus({ preventScroll: true });
      }
    });
  }
}

function hideOverlay() {
  overlayName = null;
  dom.overlay.hidden = true;
}

/* --------------------------------------------------------------------------
   Canvas sizing
   -------------------------------------------------------------------------- */

function resizeCanvas() {
  const rect = dom.canvas.getBoundingClientRect();
  const cssSize = Math.max(1, rect.width || dom.canvas.clientWidth || VIEW);
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const target = Math.max(240, Math.round(cssSize * dpr));
  if (dom.canvas.width !== target || dom.canvas.height !== target) {
    dom.canvas.width = target;
    dom.canvas.height = target;
  }
  scale = dom.canvas.width / VIEW;
}

/* --------------------------------------------------------------------------
   Game flow
   -------------------------------------------------------------------------- */

function resetRun() {
  snake = [
    { x: 12, y: 12 },
    { x: 11, y: 12 },
    { x: 10, y: 12 },
    { x: 9, y: 12 },
  ];
  prevSnake = copySnake(snake);
  direction = RIGHT;
  turnQueue = [];
  food = { x: 17, y: 12 };
  score = 0;
  foodsEaten = 0;
  newRecord = false;
  tick = computeTick();
  acc = 0;
  particles = [];
  floaters = [];
  rings = [];
  shake = 0;
  eatFlash = 0;
  swipeStart = null;
  dom.recordBadge.hidden = true;
  dom.speedBox.classList.remove('is-boosting');
  updateScoreUI();
  updateSpeedUI();
}

function startGame() {
  clearTimeout(overlayTimer);
  overlayTimer = 0;
  hideOverlay();
  resetRun();
  lastTs = performance.now();
  setState('running');
  dom.canvas.focus({ preventScroll: true });
  playStartSound();
  announce('遊戲開始');
}

function updatePauseScreen() {
  dom.pauseScore.textContent = formatScore(score);
}

function pauseGame(auto = false) {
  if (state !== 'running') return;
  clearTimeout(overlayTimer);
  overlayTimer = 0;
  acc = 0;
  prevSnake = copySnake(snake);
  setState('paused');
  updatePauseScreen();
  showOverlay('pause', !auto);
  playPauseSound(true);
  announce('遊戲已暫停');
}

function resumeGame() {
  if (state !== 'paused') return;
  hideOverlay();
  acc = 0;
  lastTs = performance.now();
  setState('running');
  dom.canvas.focus({ preventScroll: true });
  playPauseSound(false);
  announce('繼續遊戲');
}

function togglePause() {
  if (state === 'running') {
    pauseGame();
  } else if (state === 'paused') {
    resumeGame();
  }
}

function queueDirection(next) {
  if (state !== 'running' || !next) return false;
  const last = turnQueue.length ? turnQueue[turnQueue.length - 1] : direction;
  if (last.x === next.x && last.y === next.y) return false;
  if (last.x === -next.x && last.y === -next.y) return false;
  if (turnQueue.length >= 2) return false;
  turnQueue.push(next);
  return true;
}

function spawnFood() {
  const free = [];
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      let occupied = false;
      for (let i = 0; i < snake.length; i += 1) {
        if (snake[i].x === x && snake[i].y === y) {
          occupied = true;
          break;
        }
      }
      if (!occupied) free.push({ x, y });
    }
  }
  food = free.length ? free[Math.floor(Math.random() * free.length)] : null;
}

function step() {
  if (turnQueue.length) {
    direction = turnQueue.shift();
  }
  prevSnake = copySnake(snake);

  const head = { x: snake[0].x + direction.x, y: snake[0].y + direction.y };
  if (head.x < 0 || head.x >= COLS || head.y < 0 || head.y >= ROWS) {
    endGame(head);
    return;
  }

  const eating = !!food && head.x === food.x && head.y === food.y;
  // The tail vacates its cell this tick unless the snake grows, so it is not a collision.
  const selfLimit = eating ? snake.length : snake.length - 1;
  for (let i = 0; i < selfLimit; i += 1) {
    if (snake[i].x === head.x && snake[i].y === head.y) {
      endGame(head);
      return;
    }
  }

  snake.unshift(head);
  if (!eating) {
    snake.pop();
    return;
  }

  const consumed = food;
  const previousLevel = currentLevel();
  score += FOOD_SCORE;
  foodsEaten += 1;
  tick = computeTick();
  eatFlash = 1;
  spawnEatEffects(consumed);

  if (score > best) {
    best = score;
    newRecord = true;
    safeSet(STORAGE_BEST, String(best));
  }

  updateScoreUI(true);
  const leveledUp = currentLevel() > previousLevel;
  updateSpeedUI(leveledUp);
  if (leveledUp) {
    restartCssAnimation(dom.speedBox, 'is-boosting');
    announce(`得分 ${score} 分，移動速度提升至等級 ${currentLevel()}`);
  }

  spawnFood();
  playEatSound(leveledUp);
  vibrate(8);
}

function endGame(collision) {
  clearTimeout(overlayTimer);
  overlayTimer = 0;
  acc = 0;
  turnQueue = [];
  prevSnake = copySnake(snake);
  setState('gameover');
  updateScoreUI();

  if (!reduceMotion) shake = 1;
  const hitX = clamp((collision.x + 0.5) * CELL, 6, VIEW - 6);
  const hitY = clamp((collision.y + 0.5) * CELL, 6, VIEW - 6);
  spawnDeathEffects(hitX, hitY);

  const isRecord = newRecord && score > 0;
  dom.finalScore.textContent = formatScore(score);
  dom.finalBest.textContent = formatScore(best);
  dom.recordBadge.hidden = !isRecord;
  playGameOverSound(isRecord);
  vibrate(30);
  announce(`遊戲結束，最終得分 ${score} 分${isRecord ? '，刷新最高紀錄' : ''}`);

  const delay = reduceMotion ? 60 : 440;
  overlayTimer = setTimeout(() => {
    overlayTimer = 0;
    if (state === 'gameover') showOverlay('over', true);
  }, delay);
}

/* --------------------------------------------------------------------------
   Particles, rings and floating score
   -------------------------------------------------------------------------- */

function spawnEatEffects(cell) {
  const cx = (cell.x + 0.5) * CELL;
  const cy = (cell.y + 0.5) * CELL;
  const palette = ['#ff4d94', '#ff8fb8', '#ffd6e5', '#ffb454', '#ffffff'];
  const count = reduceMotion ? 6 : 18;
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * TAU;
    const speed = 70 + Math.random() * 220;
    particles.push({
      x: cx,
      y: cy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 24,
      life: 0,
      maxLife: 0.34 + Math.random() * 0.42,
      size: 2 + Math.random() * 3.8,
      color: palette[(Math.random() * palette.length) | 0],
      drag: 3,
      gravity: 180,
      glow: true,
      shape: Math.random() < 0.35 ? 'square' : 'circle',
      spin: Math.random() * TAU,
      spinSpeed: (Math.random() - 0.5) * 8,
    });
  }
  rings.push({
    x: cx,
    y: cy,
    life: 0,
    maxLife: 0.38,
    radius: 58,
    color: '255, 77, 148',
    lineWidth: 2.6,
  });
  floaters.push({
    x: cx,
    y: cy - 12,
    text: `+${FOOD_SCORE}`,
    color: '#ffd3e4',
    life: 0,
    maxLife: 0.85,
  });
}

function spawnDeathEffects(px, py) {
  const palette = ['#9bfff2', '#2ef2d0', '#3aa8ff', '#ff4d94', '#ffffff'];
  const count = reduceMotion ? 8 : 30;
  for (let i = 0; i < count; i += 1) {
    const angle = Math.random() * TAU;
    const speed = 80 + Math.random() * 300;
    particles.push({
      x: px,
      y: py,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 30,
      life: 0,
      maxLife: 0.4 + Math.random() * 0.55,
      size: 2 + Math.random() * 4.2,
      color: palette[(Math.random() * palette.length) | 0],
      drag: 2.4,
      gravity: 260,
      glow: true,
      shape: Math.random() < 0.4 ? 'square' : 'circle',
      spin: Math.random() * TAU,
      spinSpeed: (Math.random() - 0.5) * 10,
    });
  }
  rings.push({
    x: px,
    y: py,
    life: 0,
    maxLife: 0.46,
    radius: 86,
    color: '255, 71, 111',
    lineWidth: 3.2,
  });
  rings.push({
    x: px,
    y: py,
    life: 0,
    maxLife: 0.32,
    radius: 48,
    color: '155, 255, 242',
    lineWidth: 2,
  });
}

function updateEffects(dt) {
  const delta = Math.min(dt, 0.05);

  for (let i = particles.length - 1; i >= 0; i -= 1) {
    const p = particles[i];
    p.life += delta;
    if (p.life >= p.maxLife) {
      particles.splice(i, 1);
      continue;
    }
    const damping = Math.exp(-p.drag * delta);
    p.vx *= damping;
    p.vy = p.vy * damping + p.gravity * delta;
    p.x += p.vx * delta;
    p.y += p.vy * delta;
    p.spin += p.spinSpeed * delta;
  }

  for (let i = rings.length - 1; i >= 0; i -= 1) {
    rings[i].life += delta;
    if (rings[i].life >= rings[i].maxLife) rings.splice(i, 1);
  }

  for (let i = floaters.length - 1; i >= 0; i -= 1) {
    floaters[i].life += delta;
    if (floaters[i].life >= floaters[i].maxLife) floaters.splice(i, 1);
  }

  if (shake > 0) shake = Math.max(0, shake - delta * 2.7);
  if (eatFlash > 0) eatFlash = Math.max(0, eatFlash - delta * 4.2);
}

/* --------------------------------------------------------------------------
   Canvas rendering
   -------------------------------------------------------------------------- */

function drawBoardBackground() {
  const bg = ctx.createLinearGradient(0, 0, VIEW, VIEW);
  bg.addColorStop(0, '#071422');
  bg.addColorStop(0.48, '#050c17');
  bg.addColorStop(1, '#070b18');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, VIEW, VIEW);

  const glowA = ctx.createRadialGradient(90, 60, 0, 90, 60, 520);
  glowA.addColorStop(0, 'rgba(38, 190, 220, 0.12)');
  glowA.addColorStop(1, 'rgba(38, 190, 220, 0)');
  ctx.fillStyle = glowA;
  ctx.fillRect(0, 0, VIEW, VIEW);

  const glowB = ctx.createRadialGradient(660, 680, 0, 660, 680, 470);
  glowB.addColorStop(0, 'rgba(124, 92, 255, 0.12)');
  glowB.addColorStop(1, 'rgba(124, 92, 255, 0)');
  ctx.fillStyle = glowB;
  ctx.fillRect(0, 0, VIEW, VIEW);

  ctx.fillStyle = 'rgba(130, 220, 255, 0.022)';
  for (let y = 0; y < ROWS; y += 1) {
    for (let x = 0; x < COLS; x += 1) {
      if ((x + y) % 2 === 0) {
        ctx.fillRect(x * CELL, y * CELL, CELL, CELL);
      }
    }
  }

  ctx.save();
  ctx.strokeStyle = 'rgba(120, 210, 255, 0.065)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let i = 1; i < COLS; i += 1) {
    const p = i * CELL;
    ctx.moveTo(p, 0);
    ctx.lineTo(p, VIEW);
    ctx.moveTo(0, p);
    ctx.lineTo(VIEW, p);
  }
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.fillStyle = 'rgba(140, 232, 255, 0.2)';
  for (let gy = 6; gy < ROWS; gy += 6) {
    for (let gx = 6; gx < COLS; gx += 6) {
      ctx.beginPath();
      ctx.arc(gx * CELL, gy * CELL, 1.7, 0, TAU);
      ctx.fill();
    }
  }
  ctx.restore();

  const vignette = ctx.createRadialGradient(VIEW / 2, VIEW / 2, VIEW * 0.3, VIEW / 2, VIEW / 2, VIEW * 0.76);
  vignette.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vignette.addColorStop(1, 'rgba(0, 0, 0, 0.42)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, VIEW, VIEW);
}

function drawFood() {
  if (!food) return;
  const cx = (food.x + 0.5) * CELL;
  const cy = (food.y + 0.5) * CELL;
  const pulse = 0.5 + 0.5 * Math.sin(visualTime * 5.4);

  ctx.save();
  const haloRadius = 36 + pulse * 9;
  const halo = ctx.createRadialGradient(cx, cy, 1, cx, cy, haloRadius);
  halo.addColorStop(0, 'rgba(255, 61, 139, 0.52)');
  halo.addColorStop(0.45, 'rgba(255, 61, 139, 0.18)');
  halo.addColorStop(1, 'rgba(255, 61, 139, 0)');
  ctx.fillStyle = halo;
  ctx.beginPath();
  ctx.arc(cx, cy, haloRadius, 0, TAU);
  ctx.fill();

  for (let i = 0; i < 2; i += 1) {
    const angle = visualTime * 2.3 + i * Math.PI;
    const radius = 18 + pulse * 2.2;
    ctx.fillStyle = i === 0 ? 'rgba(255, 196, 219, 0.9)' : 'rgba(255, 135, 180, 0.8)';
    ctx.beginPath();
    ctx.arc(cx + Math.cos(angle) * radius, cy + Math.sin(angle) * radius, 1.6, 0, TAU);
    ctx.fill();
  }

  ctx.translate(cx, cy);
  ctx.rotate(visualTime * 1.25);
  const half = 9.4 + pulse * 1.3;
  ctx.shadowColor = 'rgba(255, 61, 139, 0.95)';
  ctx.shadowBlur = 18;
  ctx.fillStyle = '#ff3d8b';
  roundedRectPath(ctx, -half, -half, half * 2, half * 2, 5);
  ctx.fill();
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#ffe5f0';
  roundedRectPath(ctx, -half * 0.4, -half * 0.4, half * 0.8, half * 0.8, 2.2);
  ctx.fill();
  ctx.restore();
}

function drawSnake(alpha) {
  const count = snake.length;
  if (!count) return;
  const flash = reduceMotion ? 0 : clamp(eatFlash, 0, 1) * 0.3;

  for (let i = count - 1; i >= 0; i -= 1) {
    const cur = snake[i];
    const prev = prevSnake.length ? prevSnake[Math.min(i, prevSnake.length - 1)] : cur;
    const gx = lerp(prev.x, cur.x, alpha);
    const gy = lerp(prev.y, cur.y, alpha);
    const px = (gx + 0.5) * CELL;
    const py = (gy + 0.5) * CELL;

    if (i === 0) {
      const size = CELL - 4.4;
      ctx.save();
      ctx.shadowColor = 'rgba(46, 242, 208, 0.9)';
      ctx.shadowBlur = 24;
      const grad = ctx.createLinearGradient(px - size / 2, py - size / 2, px + size / 2, py + size / 2);
      grad.addColorStop(0, '#e9fffb');
      grad.addColorStop(0.45, '#6ffbe2');
      grad.addColorStop(1, '#1fd7c4');
      ctx.fillStyle = grad;
      roundedRectPath(ctx, px - size / 2, py - size / 2, size, size, 9.5);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.5)';
      ctx.lineWidth = 1;
      ctx.stroke();

      const perpX = -direction.y;
      const perpY = direction.x;
      const forward = 5.4;
      const side = 6.1;
      for (let s = -1; s <= 1; s += 2) {
        const ex = px + direction.x * forward + perpX * side * s;
        const ey = py + direction.y * forward + perpY * side * s;
        ctx.fillStyle = '#04212b';
        ctx.beginPath();
        ctx.arc(ex, ey, 3.25, 0, TAU);
        ctx.fill();
        ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
        ctx.beginPath();
        ctx.arc(ex - 1, ey - 1.1, 1.05, 0, TAU);
        ctx.fill();
      }
      ctx.restore();
    } else {
      const t = count <= 2 ? 1 : (i - 1) / (count - 2);
      let color = mixColor(BODY_START, BODY_END, t);
      if (flash > 0.005) color = mixColor(color, WHITE, flash);
      const size = CELL - 6.6;
      ctx.save();
      ctx.shadowColor = rgb(color, 0.58);
      ctx.shadowBlur = 11 - t * 3;
      ctx.fillStyle = rgb(color);
      roundedRectPath(ctx, px - size / 2, py - size / 2, size, size, 8);
      ctx.fill();
      ctx.shadowBlur = 0;
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.16)';
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.restore();
    }
  }
}

function drawEffects() {
  for (const ring of rings) {
    const t = ring.life / ring.maxLife;
    const radius = 8 + easeOutCubic(t) * ring.radius;
    ctx.save();
    ctx.strokeStyle = `rgba(${ring.color}, ${(1 - t) * 0.65})`;
    ctx.lineWidth = Math.max(0.5, ring.lineWidth * (1 - t * 0.7));
    ctx.beginPath();
    ctx.arc(ring.x, ring.y, radius, 0, TAU);
    ctx.stroke();
    ctx.restore();
  }

  for (const p of particles) {
    const t = p.life / p.maxLife;
    const size = p.size * (1 - t * 0.45);
    ctx.save();
    ctx.globalAlpha = Math.max(0, 1 - t * t);
    ctx.fillStyle = p.color;
    if (p.glow) {
      ctx.shadowColor = p.color;
      ctx.shadowBlur = 10;
    }
    if (p.shape === 'square') {
      ctx.translate(p.x, p.y);
      ctx.rotate(p.spin);
      ctx.fillRect(-size / 2, -size / 2, size, size);
    } else {
      ctx.beginPath();
      ctx.arc(p.x, p.y, size * 0.55, 0, TAU);
      ctx.fill();
    }
    ctx.restore();
  }

  for (const floater of floaters) {
    const t = floater.life / floater.maxLife;
    const alpha = t < 0.62 ? 1 : clamp((1 - t) / 0.38, 0, 1);
    const y = floater.y - easeOutCubic(t) * 38;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '700 19px Orbitron, Rajdhani, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(7, 12, 24, 0.75)';
    ctx.strokeText(floater.text, floater.x, y);
    ctx.fillStyle = floater.color;
    ctx.shadowColor = 'rgba(255, 77, 148, 0.85)';
    ctx.shadowBlur = 14;
    ctx.fillText(floater.text, floater.x, y);
    ctx.restore();
  }
}

function render() {
  if (!ctx) return;
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.clearRect(0, 0, dom.canvas.width, dom.canvas.height);
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  ctx.save();

  if (shake > 0.001) {
    const amount = shake * 8;
    ctx.translate((Math.random() - 0.5) * amount, (Math.random() - 0.5) * amount);
  }

  drawBoardBackground();
  drawFood();
  const alpha = state === 'running' ? clamp(acc / tick, 0, 1) : 1;
  drawSnake(alpha);
  drawEffects();
  ctx.restore();
}

function loop(timestamp) {
  requestAnimationFrame(loop);
  if (!lastTs) lastTs = timestamp;
  const dtMs = clamp(timestamp - lastTs, 0, 100);
  lastTs = timestamp;

  if (state === 'running') {
    visualTime += dtMs / 1000;
    acc += dtMs;
    let guard = 0;
    while (state === 'running' && acc >= tick && guard < 6) {
      acc -= tick;
      step();
      guard += 1;
    }
    updateEffects(dtMs / 1000);
  } else if (state === 'gameover' || state === 'idle') {
    visualTime += dtMs / 1000;
    updateEffects(dtMs / 1000);
  }

  render();
}

/* --------------------------------------------------------------------------
   Input
   -------------------------------------------------------------------------- */

function handleKeydown(event) {
  if (event.ctrlKey || event.metaKey || event.altKey) return;
  const key = event.key;
  const dir = KEY_DIRS[key];
  const target = event.target;
  const onControl = target instanceof Element && !!target.closest('button, a, input, select, textarea');

  if (dir) {
    event.preventDefault();
    queueDirection(dir);
    return;
  }

  const isSpace = key === ' ' || key === 'Spacebar' || event.code === 'Space';
  const isEnter = key === 'Enter';

  if (isSpace || isEnter) {
    if (onControl) return;
    if (isSpace) {
      event.preventDefault();
      if (event.repeat) return;
      if (state === 'running') pauseGame();
      else if (state === 'paused') resumeGame();
      else startGame();
      return;
    }
    if (state === 'idle' || state === 'gameover') {
      event.preventDefault();
      if (!event.repeat) startGame();
    } else if (state === 'paused') {
      event.preventDefault();
      if (!event.repeat) resumeGame();
    }
    return;
  }

  if (key === 'p' || key === 'P' || key === 'Escape') {
    if (state === 'running' || state === 'paused') {
      event.preventDefault();
      if (!event.repeat) togglePause();
    }
    return;
  }

  if (key === 'r' || key === 'R') {
    event.preventDefault();
    if (!event.repeat) startGame();
  }
}

function bindDirectionButton(button) {
  const dir = DIR_BY_NAME[button.dataset.dir];
  const release = () => button.classList.remove('is-pressed');

  button.addEventListener('pointerdown', (event) => {
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    button.classList.add('is-pressed');
    try {
      button.setPointerCapture(event.pointerId);
    } catch (error) {
      /* Pointer capture is best-effort. */
    }
    queueDirection(dir);
  });

  button.addEventListener('pointerup', release);
  button.addEventListener('pointercancel', release);
  button.addEventListener('lostpointercapture', release);
  button.addEventListener('contextmenu', (event) => event.preventDefault());

  button.addEventListener('click', (event) => {
    if (event.detail === 0) queueDirection(dir);
  });
}

function handleSoundClick(event) {
  toggleSound();
  if (event.detail > 0) {
    if (state === 'running') {
      dom.canvas.focus({ preventScroll: true });
    } else {
      dom.soundToggle.blur();
    }
  }
}

function handleCanvasPointerDown(event) {
  if (state !== 'running') return;
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  swipeStart = { id: event.pointerId, x: event.clientX, y: event.clientY };
  try {
    dom.canvas.setPointerCapture(event.pointerId);
  } catch (error) {
    /* Pointer capture is best-effort. */
  }
}

function handleCanvasPointerUp(event) {
  if (!swipeStart || swipeStart.id !== event.pointerId) return;
  const dx = event.clientX - swipeStart.x;
  const dy = event.clientY - swipeStart.y;
  swipeStart = null;
  if (Math.hypot(dx, dy) < 22) return;
  if (Math.abs(dx) > Math.abs(dy)) {
    queueDirection(dx > 0 ? RIGHT : LEFT);
  } else {
    queueDirection(dy > 0 ? DOWN : UP);
  }
}

function bindEvents() {
  dom.startBtn.addEventListener('click', startGame);
  dom.playAgainBtn.addEventListener('click', startGame);
  dom.resumeBtn.addEventListener('click', resumeGame);
  dom.pauseRestartBtn.addEventListener('click', startGame);
  dom.restartBtn.addEventListener('click', startGame);
  dom.pauseToggle.addEventListener('click', togglePause);
  dom.soundToggle.addEventListener('click', handleSoundClick);

  document.querySelectorAll('.dpad-btn').forEach(bindDirectionButton);
  dom.dpad.addEventListener('contextmenu', (event) => event.preventDefault());

  window.addEventListener('keydown', handleKeydown);

  dom.canvas.addEventListener('pointerdown', handleCanvasPointerDown);
  dom.canvas.addEventListener('pointerup', handleCanvasPointerUp);
  dom.canvas.addEventListener('pointercancel', () => {
    swipeStart = null;
  });
  dom.canvas.addEventListener('contextmenu', (event) => {
    if (state === 'running') event.preventDefault();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pauseGame(true);
  });
  window.addEventListener('blur', () => {
    pauseGame(true);
  });

  window.addEventListener('resize', resizeCanvas);
  if ('ResizeObserver' in window) {
    const observer = new ResizeObserver(resizeCanvas);
    observer.observe(dom.canvas);
  }

  if (motionQuery) {
    const onMotionChange = (event) => {
      reduceMotion = event.matches;
    };
    if (typeof motionQuery.addEventListener === 'function') {
      motionQuery.addEventListener('change', onMotionChange);
    } else if (typeof motionQuery.addListener === 'function') {
      motionQuery.addListener(onMotionChange);
    }
  }
}

/* --------------------------------------------------------------------------
   Boot
   -------------------------------------------------------------------------- */

function init() {
  syncSoundUI();
  resetRun();
  setState('idle');
  showOverlay('start', false);
  resizeCanvas();
  bindEvents();
  render();
  requestAnimationFrame(loop);
}

init();
