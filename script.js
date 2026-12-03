(() => {
  'use strict';

  const COLS = 10;
  const ROWS = 20;
  const CELL = 30;
  const COLORS = { I: '#47e9e2', O: '#f7dc52', T: '#b477ff', S: '#65ee8c', Z: '#ff6684', J: '#5f91ff', L: '#ff9e52' };
  const SHAPES = {
    I: [[0, 0, 0, 0], [1, 1, 1, 1], [0, 0, 0, 0], [0, 0, 0, 0]],
    O: [[1, 1], [1, 1]],
    T: [[0, 1, 0], [1, 1, 1], [0, 0, 0]],
    S: [[0, 1, 1], [1, 1, 0], [0, 0, 0]],
    Z: [[1, 1, 0], [0, 1, 1], [0, 0, 0]],
    J: [[1, 0, 0], [1, 1, 1], [0, 0, 0]],
    L: [[0, 0, 1], [1, 1, 1], [0, 0, 0]]
  };

  const canvas = document.querySelector('#game-canvas');
  const ctx = canvas.getContext('2d');
  const preview = document.querySelector('#next-canvas');
  const previewCtx = preview.getContext('2d');
  const scoreEl = document.querySelector('#score');
  const highScoreEl = document.querySelector('#high-score');
  const levelEl = document.querySelector('#level');
  const linesEl = document.querySelector('#lines');
  const statusEl = document.querySelector('#game-status');
  const overlay = document.querySelector('#game-overlay');
  const overlayIcon = document.querySelector('#overlay-icon');
  const overlayEyebrow = document.querySelector('#overlay-eyebrow');
  const overlayTitle = document.querySelector('#overlay-title');
  const overlayCopy = document.querySelector('#overlay-copy');
  const overlayStart = document.querySelector('#overlay-start');
  const startButton = document.querySelector('#start-button');
  const pauseButton = document.querySelector('#pause-button');
  const restartButton = document.querySelector('#restart-button');
  const muteButton = document.querySelector('#mute-button');

  let board = emptyBoard();
  let current = null;
  let nextType = null;
  let bag = [];
  let score = 0;
  let lines = 0;
  let level = 1;
  let highScore = loadHighScore();
  let state = 'ready';
  let dropCounter = 0;
  let lastTime = 0;
  let animationId = 0;
  let muted = false;
  let audioContext = null;
  let touchRepeat = 0;

  function emptyBoard() { return Array.from({ length: ROWS }, () => Array(COLS).fill(null)); }
  function loadHighScore() {
    try { return Number(localStorage.getItem('neonStackHighScore')) || 0; } catch (_) { return 0; }
  }
  function saveHighScore() {
    try { localStorage.setItem('neonStackHighScore', String(highScore)); } catch (_) { /* Storage may be disabled. */ }
  }
  function updateStats() {
    if (score > highScore) {
      highScore = score;
      saveHighScore();
    }
    scoreEl.textContent = score.toLocaleString();
    highScoreEl.textContent = highScore.toLocaleString();
    levelEl.textContent = String(level).padStart(2, '0');
    linesEl.textContent = String(lines);
  }
  function setStatus(label, active = false) {
    statusEl.innerHTML = `<i class="mini-dot"${active ? '' : ' style="background:#7c88a3;box-shadow:none"'}></i> ${label}`;
  }
  function makePiece(type) { return { type, matrix: SHAPES[type].map(row => row.slice()), x: Math.floor((COLS - SHAPES[type][0].length) / 2), y: 0 }; }
  function refillBag() {
    bag = Object.keys(SHAPES);
    for (let i = bag.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [bag[i], bag[j]] = [bag[j], bag[i]];
    }
  }
  function takeType() { if (!bag.length) refillBag(); return bag.pop(); }
  function collision(piece, dx = 0, dy = 0, matrix = piece.matrix) {
    for (let y = 0; y < matrix.length; y++) for (let x = 0; x < matrix[y].length; x++) {
      if (!matrix[y][x]) continue;
      const bx = piece.x + x + dx;
      const by = piece.y + y + dy;
      if (bx < 0 || bx >= COLS || by >= ROWS || (by >= 0 && board[by][bx])) return true;
    }
    return false;
  }
  function spawnPiece() {
    const type = nextType || takeType();
    nextType = takeType();
    current = makePiece(type);
    drawPreview();
    if (collision(current)) endGame();
  }
  function rotateMatrix(matrix) { return matrix[0].map((_, i) => matrix.map(row => row[i]).reverse()); }
  function rotate() {
    if (state !== 'playing' || !current) return;
    const rotated = rotateMatrix(current.matrix);
    for (const offset of [0, -1, 1, -2, 2]) if (!collision(current, offset, 0, rotated)) {
      current.x += offset;
      current.matrix = rotated;
      playTone(420, 0.045, 'triangle', 0.025);
      draw();
      return;
    }
  }
  function move(dx, dy = 0) {
    if (state !== 'playing' || !current || collision(current, dx, dy)) return false;
    current.x += dx;
    current.y += dy;
    if (dy) dropCounter = 0;
    draw();
    return true;
  }
  function lockPiece() {
    current.matrix.forEach((row, y) => row.forEach((value, x) => {
      if (value && current.y + y >= 0) board[current.y + y][current.x + x] = current.type;
    }));
    clearLines();
    spawnPiece();
    if (state === 'playing') draw();
  }
  function hardDrop() {
    if (state !== 'playing' || !current) return;
    let distance = 0;
    while (!collision(current, 0, 1)) { current.y++; distance++; }
    if (distance) { score += distance * 2; playTone(190, 0.09, 'sawtooth', 0.045); }
    updateStats();
    lockPiece();
  }
  function clearLines() {
    let cleared = 0;
    for (let y = ROWS - 1; y >= 0; y--) {
      if (board[y].every(Boolean)) { board.splice(y, 1); board.unshift(Array(COLS).fill(null)); cleared++; y++; }
    }
    if (!cleared) return;
    const points = [0, 100, 300, 500, 800][cleared] || cleared * 250;
    score += points * level;
    lines += cleared;
    level = Math.floor(lines / 10) + 1;
    if (score > highScore) { highScore = score; saveHighScore(); }
    updateStats();
    playTone(cleared === 4 ? 740 : 560, 0.16, 'sine', 0.05);
    if (cleared === 4) setTimeout(() => playTone(980, 0.18, 'triangle', 0.04), 90);
  }
  function dropInterval() { return Math.max(90, 850 * Math.pow(0.82, level - 1)); }
  function update(time = 0) {
    if (state !== 'playing') return;
    const delta = Math.min(time - lastTime, 100);
    lastTime = time;
    dropCounter += delta;
    if (dropCounter > dropInterval()) {
      if (!move(0, 1)) { lockPiece(); playTone(125, 0.055, 'triangle', 0.025); }
      dropCounter = 0;
    }
    animationId = requestAnimationFrame(update);
  }
  function startGame() {
    if (state === 'playing') return;
    if (state === 'ready' || state === 'over') {
      board = emptyBoard(); score = 0; lines = 0; level = 1; bag = []; current = null; nextType = takeType();
      updateStats(); spawnPiece();
    }
    state = 'playing';
    overlay.classList.add('hidden');
    pauseButton.disabled = false;
    pauseButton.innerHTML = 'PAUSE <span>Ⅱ</span>';
    startButton.innerHTML = 'RESUME <span>→</span>';
    setStatus('PLAYING', true);
    lastTime = performance.now(); dropCounter = 0;
    cancelAnimationFrame(animationId);
    animationId = requestAnimationFrame(update);
    draw();
    playTone(480, 0.08, 'sine', 0.025);
  }
  function pauseGame() {
    if (state === 'playing') {
      state = 'paused'; cancelAnimationFrame(animationId);
      showOverlay('PAUSED', 'Take a breather.', 'Your stack is waiting right where you left it.', 'Ⅱ', 'RESUME GAME', 'CONTINUE');
      pauseButton.innerHTML = 'RESUME <span>▶</span>';
      startButton.innerHTML = 'RESUME <span>→</span>';
      pauseButton.disabled = false;
      setStatus('PAUSED');
      draw();
    } else if (state === 'paused') startGame();
  }
  function restartGame() {
    cancelAnimationFrame(animationId);
    board = emptyBoard(); current = null; nextType = null; bag = []; score = 0; lines = 0; level = 1;
    state = 'ready'; updateStats();
    showOverlay('READY WHEN YOU ARE', 'Take the<br><span>first drop.</span>', 'Build clean lines and chase your high score.', '✦', 'START GAME', 'START GAME');
    setStatus('READY'); pauseButton.disabled = true;
    startButton.innerHTML = 'START GAME <span>→</span>';
    draw(); drawPreview();
  }
  function endGame() {
    state = 'over'; cancelAnimationFrame(animationId);
    if (score > highScore) { highScore = score; saveHighScore(); }
    updateStats(); pauseButton.disabled = true;
    showOverlay('STACK COMPLETE', 'Game<br><span>over.</span>', `Final score: ${score.toLocaleString()} · Best: ${highScore.toLocaleString()}`, '✦', 'PLAY AGAIN', 'PLAY AGAIN');
    setStatus('GAME OVER');
    playTone(150, 0.25, 'sawtooth', 0.035);
    draw();
  }
  function showOverlay(eyebrow, title, copy, icon, button, buttonText) {
    overlayEyebrow.textContent = eyebrow;
    overlayTitle.innerHTML = title;
    overlayCopy.textContent = copy;
    overlayIcon.textContent = icon;
    overlayStart.innerHTML = `${button} <span>→</span>`;
    overlayStart.setAttribute('aria-label', buttonText);
    overlay.classList.remove('hidden');
  }
  function drawCell(context, x, y, color, size, ghost = false) {
    const pad = Math.max(1, size * 0.07);
    context.save();
    if (ghost) {
      context.strokeStyle = `${color}99`; context.lineWidth = 1.5;
      context.setLineDash([4, 3]); context.strokeRect(x * size + pad + 1, y * size + pad + 1, size - 2 * pad - 2, size - 2 * pad - 2);
      context.restore(); return;
    }
    context.shadowColor = color; context.shadowBlur = size * 0.25;
    context.fillStyle = color; context.beginPath(); context.roundRect(x * size + pad, y * size + pad, size - pad * 2, size - pad * 2, Math.max(2, size * 0.15)); context.fill();
    context.shadowBlur = 0;
    const shine = context.createLinearGradient(0, y * size, 0, (y + 1) * size);
    shine.addColorStop(0, '#ffffff55'); shine.addColorStop(0.28, '#ffffff12'); shine.addColorStop(1, '#00000020');
    context.fillStyle = shine; context.beginPath(); context.roundRect(x * size + pad + 1, y * size + pad + 1, size - pad * 2 - 2, size - pad * 2 - 2, Math.max(2, size * 0.13)); context.fill();
    context.strokeStyle = '#ffffff38'; context.lineWidth = 1; context.stroke();
    context.restore();
  }
  function drawPiece(context, piece, ghost = false) {
    if (!piece) return;
    piece.matrix.forEach((row, y) => row.forEach((value, x) => {
      if (value && piece.y + y >= 0) drawCell(context, piece.x + x, piece.y + y, COLORS[piece.type], CELL, ghost);
    }));
  }
  function draw() {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.fillStyle = '#090e1b'; ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#ffffff08'; ctx.lineWidth = 1;
    for (let x = 1; x < COLS; x++) { ctx.beginPath(); ctx.moveTo(x * CELL + .5, 0); ctx.lineTo(x * CELL + .5, canvas.height); ctx.stroke(); }
    for (let y = 1; y < ROWS; y++) { ctx.beginPath(); ctx.moveTo(0, y * CELL + .5); ctx.lineTo(canvas.width, y * CELL + .5); ctx.stroke(); }
    board.forEach((row, y) => row.forEach((type, x) => { if (type) drawCell(ctx, x, y, COLORS[type], CELL); }));
    if (current) {
      let landingY = current.y;
      while (!collision({ ...current, y: landingY }, 0, 1)) landingY++;
      drawPiece(ctx, { ...current, y: landingY }, true);
      drawPiece(ctx, current);
    }
  }
  function drawPreview() {
    previewCtx.clearRect(0, 0, preview.width, preview.height);
    if (!nextType) return;
    const matrix = SHAPES[nextType];
    const size = 22;
    const width = matrix[0].length * size;
    const height = matrix.length * size;
    const offsetX = (preview.width - width) / 2;
    const offsetY = (preview.height - height) / 2;
    matrix.forEach((row, y) => row.forEach((value, x) => {
      if (!value) return;
      const px = offsetX + x * size; const py = offsetY + y * size; const pad = 2;
      previewCtx.shadowColor = COLORS[nextType]; previewCtx.shadowBlur = 8;
      previewCtx.fillStyle = COLORS[nextType]; previewCtx.beginPath(); previewCtx.roundRect(px + pad, py + pad, size - pad * 2, size - pad * 2, 4); previewCtx.fill();
      previewCtx.shadowBlur = 0; previewCtx.strokeStyle = '#ffffff50'; previewCtx.lineWidth = 1; previewCtx.stroke();
    }));
  }
  function playTone(frequency, duration, type = 'sine', volume = 0.035) {
    if (muted) return;
    try {
      audioContext ||= new (window.AudioContext || window.webkitAudioContext)();
      if (audioContext.state === 'suspended') audioContext.resume();
      const oscillator = audioContext.createOscillator(); const gain = audioContext.createGain();
      oscillator.type = type; oscillator.frequency.setValueAtTime(frequency, audioContext.currentTime);
      gain.gain.setValueAtTime(volume, audioContext.currentTime); gain.gain.exponentialRampToValueAtTime(0.001, audioContext.currentTime + duration);
      oscillator.connect(gain); gain.connect(audioContext.destination); oscillator.start(); oscillator.stop(audioContext.currentTime + duration);
    } catch (_) { /* Audio is optional in restricted browsers. */ }
  }

  startButton.addEventListener('click', () => state === 'paused' ? startGame() : startGame());
  overlayStart.addEventListener('click', () => state === 'paused' ? startGame() : startGame());
  pauseButton.addEventListener('click', pauseGame);
  restartButton.addEventListener('click', restartGame);
  muteButton.addEventListener('click', () => {
    muted = !muted; document.body.classList.toggle('muted', muted);
    muteButton.setAttribute('aria-label', muted ? 'Unmute sound' : 'Mute sound');
    if (!muted) playTone(600, 0.08, 'sine', 0.025);
  });
  window.addEventListener('keydown', event => {
    const keys = ['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', ' ', 'p', 'P'];
    if (keys.includes(event.key)) event.preventDefault();
    if (event.repeat && ['ArrowUp', ' ', 'p', 'P'].includes(event.key)) return;
    if (event.key === 'p' || event.key === 'P') { pauseGame(); return; }
    if (state !== 'playing') return;
    if (event.key === 'ArrowLeft') move(-1);
    else if (event.key === 'ArrowRight') move(1);
    else if (event.key === 'ArrowDown') { if (move(0, 1)) { score++; updateStats(); playTone(240, 0.025, 'sine', 0.018); } else lockPiece(); }
    else if (event.key === 'ArrowUp') rotate();
    else if (event.key === ' ') hardDrop();
  });
  document.querySelectorAll('[data-action]').forEach(button => {
    const action = button.dataset.action;
    const perform = () => {
      if (state !== 'playing') return;
      if (action === 'left') move(-1);
      else if (action === 'right') move(1);
      else if (action === 'down') { if (move(0, 1)) { score++; updateStats(); } else lockPiece(); }
      else if (action === 'rotate') rotate();
      else if (action === 'drop') hardDrop();
    };
    button.addEventListener('pointerdown', event => {
      event.preventDefault(); perform();
      if (['left', 'right', 'down'].includes(action)) touchRepeat = window.setInterval(perform, 115);
    });
    ['pointerup', 'pointerleave', 'pointercancel'].forEach(type => button.addEventListener(type, () => { clearInterval(touchRepeat); touchRepeat = 0; }));
    button.addEventListener('click', event => { if (event.detail === 0) perform(); });
  });

  updateStats(); draw(); drawPreview();
})();
