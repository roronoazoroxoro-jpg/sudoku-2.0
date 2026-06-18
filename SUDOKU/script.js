const SIZE = 9;
const BOX = 3;
const LEVEL_COUNT = 100;
const PAYMENT_ALIAS = 'AxExXx.mp';
const PAYMENT_AMOUNT = 10;
const LIVES_PER_PURCHASE = 3;
const LEVEL_COMPLETE_DELAY = 2000;

const levelSelect = document.querySelector('#level-select');
const levelLabel = document.querySelector('#level-label');
const difficultyLabel = document.querySelector('#difficulty-label');
const cluesLabel = document.querySelector('#clues-label');
const livesDisplay = document.querySelector('#lives-display');
const streakBadge = document.querySelector('#streak-badge');
const timerLabel = document.querySelector('#timer-label');
const globalProgressFill = document.querySelector('#global-progress-fill');
const boardFillBar = document.querySelector('#board-fill-bar');
const fillPercent = document.querySelector('#fill-percent');
const boardElement = document.querySelector('#sudoku-board');
const messageElement = document.querySelector('#message');
const btnNext = document.querySelector('#btn-next');
const btnPrev = document.querySelector('#btn-prev');
const btnReset = document.querySelector('#btn-reset');
const btnSolve = document.querySelector('#btn-solve');
const musicToggle = document.querySelector('#music-toggle');
const padTop = document.querySelector('#pad-top');
const padLeft = document.querySelector('#pad-left');
const padRight = document.querySelector('#pad-right');
const padBottom = document.querySelector('#pad-bottom');
const levelCompleteOverlay = document.querySelector('#level-complete-overlay');
const overlayTitle = document.querySelector('#overlay-title');
const overlaySubtitle = document.querySelector('#overlay-subtitle');
const gameOverModal = document.querySelector('#game-over-modal');
const btnCopyAlias = document.querySelector('#btn-copy-alias');
const btnConfirmPayment = document.querySelector('#btn-confirm-payment');
const btnRestartLevel = document.querySelector('#btn-restart-level');
const btnCloseModal = document.querySelector('#btn-close-modal');
const confettiCanvas = document.querySelector('#confetti-canvas');

let lives = 3;
let streak = 0;
let timerSeconds = 0;
let timerInterval = null;
let audioContext = null;
let musicInterval = null;
let currentMusicIndex = 0;
let selectedCell = { cell: null, input: null, row: null, col: null };
let isTransitioning = false;
let isBoardDisabled = false;
let confettiParticles = [];
let confettiAnimating = false;

const baseSolution = [
  [1, 2, 3, 4, 5, 6, 7, 8, 9],
  [4, 5, 6, 7, 8, 9, 1, 2, 3],
  [7, 8, 9, 1, 2, 3, 4, 5, 6],
  [2, 3, 4, 5, 6, 7, 8, 9, 1],
  [5, 6, 7, 8, 9, 1, 2, 3, 4],
  [8, 9, 1, 2, 3, 4, 5, 6, 7],
  [3, 4, 5, 6, 7, 8, 9, 1, 2],
  [6, 7, 8, 9, 1, 2, 3, 4, 5],
  [9, 1, 2, 3, 4, 5, 6, 7, 8],
];

let currentLevelNumber = 1;
let currentLevel = null;
let currentBoard = [];
let currentSolution = [];

const CONFETTI_COLORS = ['#a855f7', '#22d3ee', '#fbbf24', '#4ade80', '#f472b6', '#fb7185'];

function xmur3(str) {
  let h = 1779033703 ^ str.length;
  for (let i = 0; i < str.length; i++) {
    h = Math.imul(h ^ str.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  return function () {
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    return (h ^= h >>> 16) >>> 0;
  };
}

function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function createRng(seedText) {
  const seed = xmur3(seedText)();
  return mulberry32(seed);
}

function cloneGrid(grid) {
  return grid.map(row => row.slice());
}

function shuffle(array, rng) {
  const result = array.slice();
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

function swapRowsWithinBand(board, rng) {
  for (let band = 0; band < SIZE; band += BOX) {
    const rows = board.slice(band, band + BOX);
    const order = shuffle([0, 1, 2], rng);
    for (let i = 0; i < BOX; i += 1) board[band + i] = rows[order[i]];
  }
}

function swapColsWithinStack(board, rng) {
  for (let stack = 0; stack < SIZE; stack += BOX) {
    const columns = [];
    for (let c = 0; c < BOX; c += 1) columns.push(board.map(row => row[stack + c]));
    const order = shuffle([0, 1, 2], rng);
    for (let r = 0; r < SIZE; r += 1) {
      for (let c = 0; c < BOX; c += 1) board[r][stack + c] = columns[order[c]][r];
    }
  }
}

function swapBandRows(board, rng) {
  const bands = [];
  for (let band = 0; band < SIZE; band += BOX) bands.push(board.slice(band, band + BOX));
  const order = shuffle([0, 1, 2], rng);
  for (let i = 0; i < BOX; i += 1) board.splice(i * BOX, BOX, ...bands[order[i]]);
}

function swapBandCols(board, rng) {
  const stacks = [[], [], []];
  for (let c = 0; c < SIZE; c += BOX) {
    for (let r = 0; r < SIZE; r += 1) stacks[c / BOX].push(board[r].slice(c, c + BOX));
  }
  const order = shuffle([0, 1, 2], rng);
  for (let r = 0; r < SIZE; r += 1) {
    const newRow = [];
    for (let block = 0; block < BOX; block += 1) newRow.push(...stacks[order[block]][r]);
    board[r] = newRow;
  }
}

function applyDigitMapping(grid, rng) {
  const map = shuffle([1, 2, 3, 4, 5, 6, 7, 8, 9], rng);
  return grid.map(row => row.map(value => map[value - 1]));
}

function generateCompleteGrid(seedText) {
  const rng = createRng(seedText);
  let board = cloneGrid(baseSolution);
  swapRowsWithinBand(board, rng);
  swapBandRows(board, rng);
  swapColsWithinStack(board, rng);
  swapBandCols(board, rng);
  board = applyDigitMapping(board, rng);
  return board;
}

function isValidValue(board, row, col, value) {
  if (board[row][col] !== 0) return false;
  for (let x = 0; x < SIZE; x += 1) {
    if (board[row][x] === value || board[x][col] === value) return false;
  }
  const boxRow = Math.floor(row / BOX) * BOX;
  const boxCol = Math.floor(col / BOX) * BOX;
  for (let r = 0; r < BOX; r += 1) {
    for (let c = 0; c < BOX; c += 1) {
      if (board[boxRow + r][boxCol + c] === value) return false;
    }
  }
  return true;
}

function removeCells(grid, removals, seedText) {
  const puzzle = cloneGrid(grid);
  const rng = createRng(`${seedText}-remove`);
  const positions = [];
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) positions.push([r, c]);
  }
  const shuffled = shuffle(positions, rng);
  let removed = 0;
  for (const [r, c] of shuffled) {
    if (removed >= removals) break;
    puzzle[r][c] = 0;
    removed += 1;
  }
  return puzzle;
}

function getDifficultyLabel(levelNumber) {
  if (levelNumber <= 20) return 'Fácil';
  if (levelNumber <= 60) return 'Intermedio';
  return 'Desafiante';
}

function getDifficultyClass(levelNumber) {
  if (levelNumber <= 20) return 'easy';
  if (levelNumber <= 60) return 'medium';
  return 'hard';
}

function generateLevel(levelNumber) {
  const seedText = `sudoku-pelu-${levelNumber}`;
  const solution = generateCompleteGrid(seedText);
  const removals = 35 + Math.min(22, Math.floor((levelNumber - 1) / 3));
  const puzzle = removeCells(solution, removals, seedText);
  return { number: levelNumber, puzzle, solution, clues: SIZE * SIZE - removals };
}

/* ── Timer ── */

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function startTimer() {
  stopTimer();
  timerSeconds = 0;
  if (timerLabel) timerLabel.textContent = '00:00';
  timerInterval = setInterval(() => {
    timerSeconds += 1;
    if (timerLabel) timerLabel.textContent = formatTime(timerSeconds);
  }, 1000);
}

function stopTimer() {
  if (timerInterval) {
    clearInterval(timerInterval);
    timerInterval = null;
  }
}

/* ── Confetti ── */

function launchConfetti() {
  if (!confettiCanvas) return;
  const ctx = confettiCanvas.getContext('2d');
  confettiCanvas.width = window.innerWidth;
  confettiCanvas.height = window.innerHeight;

  const cx = window.innerWidth / 2;
  const cy = window.innerHeight * 0.4;

  confettiParticles = Array.from({ length: 120 }, () => ({
    x: cx + (Math.random() - 0.5) * 200,
    y: cy,
    vx: (Math.random() - 0.5) * 14,
    vy: Math.random() * -16 - 4,
    color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)],
    size: Math.random() * 8 + 4,
    rotation: Math.random() * 360,
    spin: (Math.random() - 0.5) * 12,
    life: 1,
  }));

  if (!confettiAnimating) {
    confettiAnimating = true;
    animateConfetti(ctx);
  }
}

function animateConfetti(ctx) {
  ctx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);

  confettiParticles = confettiParticles.filter(p => {
    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.35;
    p.vx *= 0.99;
    p.rotation += p.spin;
    p.life -= 0.012;

    if (p.life <= 0) return false;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate((p.rotation * Math.PI) / 180);
    ctx.globalAlpha = Math.max(0, p.life);
    ctx.fillStyle = p.color;
    ctx.fillRect(-p.size / 2, -p.size / 4, p.size, p.size / 2);
    ctx.restore();
    return true;
  });

  if (confettiParticles.length > 0) {
    requestAnimationFrame(() => animateConfetti(ctx));
  } else {
    confettiAnimating = false;
    ctx.clearRect(0, 0, confettiCanvas.width, confettiCanvas.height);
  }
}

window.addEventListener('resize', () => {
  if (confettiCanvas) {
    confettiCanvas.width = window.innerWidth;
    confettiCanvas.height = window.innerHeight;
  }
});

/* ── Board fill progress ── */

function updateBoardFillProgress() {
  let filled = 0;
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      if (currentBoard[r][c] !== 0) filled += 1;
    }
  }
  const pct = Math.round((filled / 81) * 100);
  if (boardFillBar) boardFillBar.style.width = `${pct}%`;
  if (fillPercent) fillPercent.textContent = `${pct}%`;
}

function updateGlobalProgress(levelNumber) {
  const pct = (levelNumber / LEVEL_COUNT) * 100;
  if (globalProgressFill) globalProgressFill.style.width = `${pct}%`;
}

/* ── Number pads ── */

function buildNumberPads() {
  const createButtons = () => {
    const fragment = document.createDocumentFragment();
    for (let n = 1; n <= 9; n += 1) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'key-button';
      btn.dataset.value = String(n);
      btn.textContent = String(n);
      fragment.appendChild(btn);
    }
    return fragment;
  };

  padTop.innerHTML = '';
  padLeft.innerHTML = '';
  padRight.innerHTML = '';
  padTop.appendChild(createButtons());
  padLeft.appendChild(createButtons());
  padRight.appendChild(createButtons());

  [padTop, padLeft, padRight, padBottom].forEach(pad => {
    pad.addEventListener('click', event => {
      const button = event.target.closest('button');
      if (!button || button.classList.contains('exhausted')) return;
      handleNumberPadClick(button.dataset.value);
    });
  });
}

function isCellFixed(input) {
  return input.dataset.fixed === 'true';
}

function bindCellEvents(cell, row, col, input) {
  const activate = event => {
    if (event.type === 'pointerdown' && event.pointerType === 'mouse' && event.button !== 0) return;
    event.preventDefault();
    selectCell(cell, row, col, input);
  };

  cell.addEventListener('pointerdown', activate);
  input.setAttribute('tabindex', '-1');
}

function createBoardInputs(level) {
  boardElement.innerHTML = '';
  currentBoard = cloneGrid(level.puzzle);
  currentSolution = level.solution;
  selectedCell = { cell: null, input: null, row: null, col: null };

  let cellIndex = 0;
  for (let row = 0; row < SIZE; row += 1) {
    for (let col = 0; col < SIZE; col += 1) {
      const value = level.puzzle[row][col];
      const cell = document.createElement('div');
      cell.className = 'cell';
      cell.dataset.row = row;
      cell.dataset.col = col;
      cell.style.animationDelay = `${cellIndex * 12}ms`;
      cellIndex += 1;

      const input = document.createElement('input');
      input.type = 'text';
      input.inputMode = 'numeric';
      input.maxLength = 1;
      input.dataset.row = row;
      input.dataset.col = col;
      input.value = value === 0 ? '' : String(value);
      input.autocomplete = 'off';
      input.setAttribute('aria-label', `Casilla fila ${row + 1} columna ${col + 1}`);

      if (value !== 0) {
        cell.classList.add('fixed');
        input.dataset.fixed = 'true';
      }

      input.addEventListener('input', handleCellInput);
      input.addEventListener('keydown', event => {
        if (isBoardDisabled || isTransitioning) return;
        const key = event.key;
        if (key >= '1' && key <= '9') {
          event.preventDefault();
          if (isCellFixed(input)) return;
          input.value = key;
          handleCellInput({ target: input });
          return;
        }
        if (key === 'Backspace' || key === 'Delete') {
          event.preventDefault();
          if (isCellFixed(input)) return;
          input.value = '';
          handleCellInput({ target: input });
        }
      });

      cell.appendChild(input);
      bindCellEvents(cell, row, col, input);
      boardElement.appendChild(cell);
    }
  }

  updateNumberPadVisibility();
  updateBoardFillProgress();
  highlightActiveNumber(null);
}

function highlightActiveNumber(value) {
  document.querySelectorAll('.key-button[data-value]').forEach(btn => {
    const num = Number(btn.dataset.value);
    btn.classList.toggle('active-num', value !== null && num === value);
  });
}

function selectCell(cell, row, col, input) {
  if (isBoardDisabled || isTransitioning) return;

  boardElement.querySelectorAll('.cell').forEach(c => {
    c.classList.remove('selected', 'highlight-row', 'highlight-col', 'highlight-box', 'highlight-match');
  });

  selectedCell = { row, col, cell, input };
  cell.classList.add('selected');

  const boxRow = Math.floor(row / BOX) * BOX;
  const boxCol = Math.floor(col / BOX) * BOX;
  const selectedValue = currentBoard[row][col];

  boardElement.querySelectorAll('.cell').forEach(c => {
    const r = Number(c.dataset.row);
    const colIndex = Number(c.dataset.col);
    if (r === row) c.classList.add('highlight-row');
    if (colIndex === col) c.classList.add('highlight-col');
    if (r >= boxRow && r < boxRow + BOX && colIndex >= boxCol && colIndex < boxCol + BOX) {
      c.classList.add('highlight-box');
    }
    if (selectedValue && currentBoard[r][colIndex] === selectedValue) {
      c.classList.add('highlight-match');
    }
  });

  highlightActiveNumber(selectedValue || null);
  input.focus();
}

function handleNumberPadClick(value) {
  if (isBoardDisabled || isTransitioning) return;

  if (!selectedCell.input) {
    setMessage('Tocá primero una casilla del tablero.', 'danger');
    return;
  }

  if (value === 'clear') {
    if (isCellFixed(selectedCell.input)) return;
    selectedCell.input.value = '';
    handleCellInput({ target: selectedCell.input });
    return;
  }

  if (isCellFixed(selectedCell.input)) return;
  selectedCell.input.value = value;
  handleCellInput({ target: selectedCell.input });
}

function updateBoardFromInput(row, col, value) {
  currentBoard[row][col] = value;
  updateNumberPadVisibility();
  updateBoardFillProgress();
}

function countDigitOnBoard(digit) {
  let count = 0;
  for (let row = 0; row < SIZE; row += 1) {
    for (let col = 0; col < SIZE; col += 1) {
      if (currentBoard[row][col] === digit) count += 1;
    }
  }
  return count;
}

function updateNumberPadVisibility() {
  document.querySelectorAll('.key-button[data-value]').forEach(button => {
    const val = Number(button.dataset.value);
    if (!Number.isInteger(val)) return;
    const exhausted = countDigitOnBoard(val) >= 9;
    button.classList.toggle('exhausted', exhausted);
    button.disabled = exhausted;
  });
}

function handleCellInput(event) {
  if (isBoardDisabled || isTransitioning) return;

  const input = event.target;
  const row = Number(input.dataset.row);
  const col = Number(input.dataset.col);
  const value = parseInt(input.value, 10);
  const parent = input.parentElement;

  parent.classList.remove('invalid', 'correct', 'pop');

  if (!input.value) {
    updateBoardFromInput(row, col, 0);
    selectCell(parent, row, col, input);
    setMessage('Seguí completando el tablero.', 'info');
    return;
  }

  if (!Number.isInteger(value) || value < 1 || value > 9) {
    input.value = '';
    updateBoardFromInput(row, col, 0);
    setMessage('Solo números del 1 al 9.', 'danger');
    return;
  }

  if (!isValidPlacement(row, col, value)) {
    parent.classList.add('invalid');
    input.value = '';
    updateBoardFromInput(row, col, 0);
    playSound('error');
    loseLife('Ese número rompe las reglas del Sudoku.');
    return;
  }

  updateBoardFromInput(row, col, value);
  parent.classList.add('correct', 'pop');
  playSound('place');
  selectCell(parent, row, col, input);
  setMessage('¡Excelente movimiento!', 'success');

  requestAnimationFrame(() => checkLevelCompletion());
}

function isValidPlacement(row, col, value) {
  const boardCopy = cloneGrid(currentBoard);
  boardCopy[row][col] = 0;
  return isValidValue(boardCopy, row, col, value);
}

function isBoardCompleteAndCorrect() {
  for (let row = 0; row < SIZE; row += 1) {
    for (let col = 0; col < SIZE; col += 1) {
      const value = currentBoard[row][col];
      if (value === 0) return false;
      if (currentSolution[row][col] !== value) return false;
    }
  }
  return true;
}

function checkLevelCompletion() {
  if (!isBoardCompleteAndCorrect() || isTransitioning) return;
  completeCurrentLevel();
}

function completeCurrentLevel() {
  if (isTransitioning) return;
  isTransitioning = true;
  stopTimer();
  streak += 1;
  updateStreakDisplay();
  playSound('win');
  launchConfetti();
  saveProgress();

  const completedLevel = currentLevelNumber;
  const nextLevel = Math.min(completedLevel + 1, LEVEL_COUNT);

  overlayTitle.textContent = `¡Nivel ${completedLevel} completado!`;
  overlaySubtitle.textContent =
    nextLevel > completedLevel ? `Preparando nivel ${nextLevel}...` : '¡Los 100 niveles conquistados!';

  levelCompleteOverlay.hidden = false;
  requestAnimationFrame(() => levelCompleteOverlay.classList.add('visible'));
  boardElement.classList.add('board-celebrate');

  setTimeout(() => {
    levelCompleteOverlay.classList.remove('visible');
    levelCompleteOverlay.hidden = true;
    boardElement.classList.remove('board-celebrate');

    if (nextLevel > completedLevel) {
      transitionToLevel(nextLevel);
    } else {
      isTransitioning = false;
      setMessage('¡Felicitaciones! Completaste todos los niveles.', 'success');
    }
  }, LEVEL_COMPLETE_DELAY);
}

function transitionToLevel(levelNumber) {
  const frame = document.querySelector('#sudoku-frame');
  frame.classList.add('level-transition');

  setTimeout(() => {
    loadLevel(levelNumber, { resetLives: false, keepMessage: false });
    frame.classList.remove('level-transition');
    isTransitioning = false;
    setMessage(`Nivel ${levelNumber} — ¡dale que podés!`, 'success');
  }, 450);
}

function loadLevel(levelNumber, options = {}) {
  const { resetLives = true, keepMessage = false } = options;
  isTransitioning = false;
  currentLevelNumber = levelNumber;
  currentLevel = generateLevel(levelNumber);
  createBoardInputs(currentLevel);

  levelLabel.textContent = String(currentLevel.number);
  difficultyLabel.textContent = getDifficultyLabel(currentLevel.number);
  difficultyLabel.className = `difficulty-pill ${getDifficultyClass(currentLevel.number)}`;
  cluesLabel.textContent = String(currentLevel.clues);
  levelSelect.value = String(levelNumber);
  updateGlobalProgress(levelNumber);

  if (resetLives) setLives(3);

  isBoardDisabled = false;
  enableBoard();
  hideGameOverModal();
  startTimer();

  if (!keepMessage) {
    setMessage('Tocá una casilla y completá el tablero.', 'info');
  }

  saveProgress();
}

function renderLevel(levelNumber) {
  streak = 0;
  updateStreakDisplay();
  loadLevel(levelNumber, { resetLives: true });
}

function renderLives() {
  if (!livesDisplay) return;
  livesDisplay.innerHTML = '';
  const slots = Math.max(3, lives);
  for (let i = 0; i < slots; i += 1) {
    const heart = document.createElement('span');
    heart.className = `heart${i < lives ? '' : ' lost'}`;
    heart.textContent = i < lives ? '❤️' : '🖤';
    livesDisplay.appendChild(heart);
  }
}

function setLives(count) {
  lives = Math.max(0, count);
  renderLives();
}

function updateStreakDisplay() {
  if (streakBadge) streakBadge.textContent = `${streak} 🔥`;
}

function loseLife(reason) {
  if (lives <= 0 || isTransitioning) return;

  lives -= 1;
  renderLives();
  streak = 0;
  updateStreakDisplay();

  const livesCard = document.querySelector('.lives-card');
  if (livesCard) {
    livesCard.classList.add('shake');
    setTimeout(() => livesCard.classList.remove('shake'), 500);
  }

  if (lives <= 0) {
    disableBoard();
    stopTimer();
    showGameOverModal();
    setMessage('Sin vidas. Comprá un pack o reiniciá el nivel.', 'danger');
    return;
  }

  setMessage(`${reason} Te quedan ${lives} vidas.`, 'danger');
}

function enableBoard() {
  isBoardDisabled = false;
  boardElement.querySelectorAll('input').forEach(input => {
    if (!isCellFixed(input)) input.disabled = false;
  });
}

function disableBoard() {
  isBoardDisabled = true;
  boardElement.querySelectorAll('input').forEach(input => {
    input.disabled = true;
  });
}

function showGameOverModal() {
  gameOverModal.hidden = false;
  requestAnimationFrame(() => gameOverModal.classList.add('visible'));
}

function hideGameOverModal() {
  gameOverModal.classList.remove('visible');
  gameOverModal.hidden = true;
}

function closeGameOverModal() {
  if (lives <= 0) {
    setMessage('Sin vidas: reiniciá el nivel o comprá un pack de 3 vidas.', 'danger');
    return;
  }
  hideGameOverModal();
  enableBoard();
}

function purchaseLives() {
  setLives(lives + LIVES_PER_PURCHASE);
  enableBoard();
  hideGameOverModal();
  startTimer();
  playSound('purchase');
  setMessage(`¡${LIVES_PER_PURCHASE} vidas extras activadas! Seguí jugando.`, 'success');

  const purchases = JSON.parse(localStorage.getItem('sudoku-pelu-purchases') || '[]');
  purchases.push({ date: new Date().toISOString(), amount: PAYMENT_AMOUNT, alias: PAYMENT_ALIAS });
  localStorage.setItem('sudoku-pelu-purchases', JSON.stringify(purchases));
}

async function copyPaymentAlias() {
  try {
    await navigator.clipboard.writeText(PAYMENT_ALIAS);
    setMessage(`Alias ${PAYMENT_ALIAS} copiado.`, 'success');
    btnCopyAlias.textContent = '¡Copiado!';
    setTimeout(() => { btnCopyAlias.textContent = 'Copiar'; }, 2000);
  } catch {
    setMessage(`Copiá manualmente: ${PAYMENT_ALIAS}`, 'info');
  }
}

function setMessage(text, type) {
  messageElement.textContent = text;
  messageElement.className = 'toast-bar';
  if (type) messageElement.classList.add(type);
}

function revealSolution() {
  if (isTransitioning) return;
  boardElement.querySelectorAll('input').forEach(input => {
    const row = Number(input.dataset.row);
    const col = Number(input.dataset.col);
    if (isCellFixed(input)) return;
    input.value = String(currentSolution[row][col]);
    input.parentElement.classList.add('correct');
    currentBoard[row][col] = currentSolution[row][col];
  });
  updateNumberPadVisibility();
  updateBoardFillProgress();
  setMessage('Solución revelada.', 'info');
}

function playSound(type) {
  if (!window.AudioContext && !window.webkitAudioContext) return;
  if (!audioContext) audioContext = new (window.AudioContext || window.webkitAudioContext)();
  if (audioContext.state === 'suspended') audioContext.resume();

  if (type === 'win') {
    playWinFanfare();
    return;
  }

  const now = audioContext.currentTime;
  const osc = audioContext.createOscillator();
  const gain = audioContext.createGain();
  osc.connect(gain);
  gain.connect(audioContext.destination);

  const presets = {
    place: { freq: 587, duration: 0.1, volume: 0.05, wave: 'sine' },
    error: { freq: 160, duration: 0.3, volume: 0.07, wave: 'sawtooth' },
    purchase: { freq: 523, duration: 0.25, volume: 0.06, wave: 'triangle' },
  };

  const p = presets[type] || presets.place;
  osc.type = p.wave;
  osc.frequency.setValueAtTime(p.freq, now);
  gain.gain.setValueAtTime(0, now);
  gain.gain.linearRampToValueAtTime(p.volume, now + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.001, now + p.duration);
  osc.start(now);
  osc.stop(now + p.duration);
}

function playWinFanfare() {
  const notes = [523, 659, 784, 1047];
  const now = audioContext.currentTime;
  notes.forEach((freq, i) => {
    const osc = audioContext.createOscillator();
    const gain = audioContext.createGain();
    osc.type = 'triangle';
    osc.frequency.value = freq;
    const t = now + i * 0.12;
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.07, t + 0.03);
    gain.gain.exponentialRampToValueAtTime(0.001, t + 0.35);
    osc.connect(gain);
    gain.connect(audioContext.destination);
    osc.start(t);
    osc.stop(t + 0.4);
  });
}

function startAmbientMusic() {
  if (!window.AudioContext && !window.webkitAudioContext) return;
  if (!audioContext) audioContext = new (window.AudioContext || window.webkitAudioContext)();
  if (audioContext.state === 'suspended') audioContext.resume();
  if (musicInterval) return;

  const notes = [196, 220, 247, 277, 330, 370, 415];
  musicInterval = setInterval(() => {
    if (audioContext.state !== 'running') return;
    const now = audioContext.currentTime;
    const osc = audioContext.createOscillator();
    const gain = audioContext.createGain();
    osc.type = 'sine';
    osc.frequency.value = notes[currentMusicIndex % notes.length];
    gain.gain.setValueAtTime(0, now);
    gain.gain.linearRampToValueAtTime(0.035, now + 0.06);
    gain.gain.linearRampToValueAtTime(0, now + 0.9);
    osc.connect(gain);
    gain.connect(audioContext.destination);
    osc.start(now);
    osc.stop(now + 0.95);
    currentMusicIndex += 1;
  }, 1100);
}

function stopAmbientMusic() {
  if (musicInterval) {
    clearInterval(musicInterval);
    musicInterval = null;
  }
}

function saveProgress() {
  localStorage.setItem(
    'sudoku-pelu-progress',
    JSON.stringify({ level: currentLevelNumber, lives, streak, bestStreak: Math.max(streak, loadBestStreak()) })
  );
}

function loadBestStreak() {
  try {
    const saved = JSON.parse(localStorage.getItem('sudoku-pelu-progress') || 'null');
    return saved?.bestStreak || 0;
  } catch {
    return 0;
  }
}

function loadSavedProgress() {
  try {
    const saved = JSON.parse(localStorage.getItem('sudoku-pelu-progress') || 'null');
    if (!saved) {
      setLives(3);
      return 1;
    }
    const savedLives = saved.lives !== undefined ? saved.lives : 3;
    setLives(savedLives <= 0 ? 3 : savedLives);
    if (saved.streak !== undefined) {
      streak = saved.streak;
      updateStreakDisplay();
    }
    return Math.min(Math.max(1, saved.level || 1), LEVEL_COUNT);
  } catch {
    setLives(3);
    return 1;
  }
}

function changeLevel(delta) {
  if (isTransitioning) return;
  let next = currentLevelNumber + delta;
  if (next < 1) next = 1;
  if (next > LEVEL_COUNT) next = LEVEL_COUNT;
  streak = 0;
  updateStreakDisplay();
  loadLevel(next, { resetLives: false });
}

function initLevelSelector() {
  for (let i = 1; i <= LEVEL_COUNT; i += 1) {
    const option = document.createElement('option');
    option.value = String(i);
    option.textContent = `Nivel ${i}`;
    levelSelect.appendChild(option);
  }
  levelSelect.addEventListener('change', event => {
    if (isTransitioning) {
      levelSelect.value = String(currentLevelNumber);
      return;
    }
    streak = 0;
    updateStreakDisplay();
    loadLevel(Number(event.target.value), { resetLives: false });
  });
}

btnNext.addEventListener('click', () => changeLevel(1));
btnPrev.addEventListener('click', () => changeLevel(-1));
btnReset.addEventListener('click', () => renderLevel(currentLevelNumber));
btnSolve.addEventListener('click', revealSolution);

musicToggle.addEventListener('change', event => {
  if (event.target.checked) startAmbientMusic();
  else stopAmbientMusic();
});

btnCopyAlias.addEventListener('click', copyPaymentAlias);
btnConfirmPayment.addEventListener('click', purchaseLives);
btnRestartLevel.addEventListener('click', () => {
  hideGameOverModal();
  renderLevel(currentLevelNumber);
});
btnCloseModal.addEventListener('click', closeGameOverModal);

gameOverModal.addEventListener('click', event => {
  if (event.target === gameOverModal) closeGameOverModal();
});

buildNumberPads();
initLevelSelector();
const startLevel = loadSavedProgress();
loadLevel(startLevel, { resetLives: false });
if (musicToggle.checked) startAmbientMusic();
