// Drawing only, in the DOM: the game's state in, pixels out. The 1280x720
// stage is scaled to fit the window, so the game looks the same everywhere.
// Input lives here too: drag or click tiles to trace a word, Enter to submit,
// and the buttons beside the board. Nothing here scores or times anything;
// it asks game.js (through `api`) and paints what comes back.
import {
  BEST_KEY,
  GRID,
  LETTER_VALUES,
  LEVELS,
  LEVEL_TIME_SEC,
  POPUP_MS,
  SHAKE_MS,
  STAGE,
} from './config.js';
import { isWord } from './words.js';
import {
  scoreWord,
  SCREEN_LEVEL,
  SCREEN_OVER,
  SCREEN_PAUSED,
  SCREEN_PLAY,
  SCREEN_TITLE,
} from './game.js';

function $(id) {
  return document.getElementById(id);
}

export function createRenderer(api, sound) {
  const { game } = api;
  const stage = $('stage');
  const boardEl = $('board');
  const boardWrap = $('boardwrap');
  boardWrap.style.position = 'relative';

  // One tile div per cell, reused for the whole game.
  const tileEls = [];
  for (let i = 0; i < GRID.cols * GRID.rows; i += 1) {
    const tile = document.createElement('div');
    tile.className = 'tile';
    tile.dataset.index = String(i);
    const letter = document.createElement('span');
    letter.className = 'letter';
    tile.appendChild(letter);
    const value = document.createElement('span');
    value.className = 'val';
    tile.appendChild(value);
    boardEl.appendChild(tile);
    tileEls.push(tile);
  }

  let path = [];
  let dragging = false;
  let lastMessage = null;
  let lastSecond = -1;
  let lastScore = -1;

  // ---------- board painting ----------

  function paintBoard(freshCells) {
    const fresh = new Set(freshCells ?? []);
    for (let i = 0; i < tileEls.length; i += 1) {
      const tile = tileEls[i];
      const letter = game.board ? game.board.tiles[i].letter : '?';
      tile.querySelector('.letter').textContent = letter;
      tile.querySelector('.val').textContent = String(LETTER_VALUES[letter] ?? 1);
      tile.classList.toggle('selected', path.includes(i));
      tile.classList.toggle(
        'hint',
        !!(game.hintPath && game.hintPath.includes(i) && game.screen === SCREEN_PLAY),
      );
      tile.classList.toggle(
        'start',
        game.screen === SCREEN_PLAY &&
          !!game.requiredStart &&
          letter === game.requiredStart &&
          !path.includes(i),
      );
      tile.classList.toggle('fresh', fresh.has(i));
    }
  }

  function paintWordPreview() {
    const current = $('currentWord');
    const points = $('wordPoints');
    if (path.length === 0) {
      current.textContent = '—';
      points.innerHTML = '&nbsp;';
      return;
    }
    const word = path.map((i) => game.board.tiles[i].letter).join('');
    current.textContent = word;
    if (word.length < 3) {
      points.textContent = `${3 - word.length} more letter${3 - word.length === 1 ? '' : 's'}…`;
    } else if (isWord(word.toLowerCase())) {
      const scored = scoreWord(word, game.chain + 1);
      points.textContent = `✓ in the list — ${scored.base} pts × ${scored.multiplier} = ${scored.points} pts`;
    } else {
      points.textContent = 'Not in the word list — keep tracing or clear.';
    }
  }

  function paintHud() {
    if (game.score !== lastScore) {
      lastScore = game.score;
      $('scoreLabel').textContent = String(game.score);
    }
    $('levelLabel').textContent = `${game.level + 1} / ${LEVELS.length}`;
    $('bestLabel').textContent = String(Math.max(game.best, game.score));
    const seconds = Math.ceil(game.timeLeft);
    if (seconds !== lastSecond) {
      lastSecond = seconds;
      $('timertext').textContent = game.screen === SCREEN_PLAY ? `${seconds}s left` : LEVELS[game.level].label;
      $('timerfill').style.width = `${Math.max(0, (game.timeLeft / LEVEL_TIME_SEC) * 100)}%`;
      $('timerbar').classList.toggle('low', game.timeLeft <= 15 && game.screen === SCREEN_PLAY);
    }
    const target = LEVELS[game.level].target;
    $('targetValue').textContent = String(target);
    $('targetfill').style.width = `${Math.min(100, (game.score / target) * 100)}%`;
    $('targetText').textContent = `${game.score} / ${target}`;
    const letter = $('chainLetter');
    if (game.requiredStart) {
      letter.textContent = game.requiredStart;
      letter.classList.remove('any');
    } else {
      letter.textContent = 'ANY';
      letter.classList.add('any');
    }
    $('chainTitle').textContent = game.requiredStart ? 'NEXT WORD STARTS WITH' : 'FIRST WORD STARTS WITH';
    const dots = $('chaindots');
    if (dots.childElementCount !== 5) {
      dots.innerHTML = '';
      for (let i = 1; i <= 5; i += 1) {
        const dot = document.createElement('span');
        dot.className = 'chaindot';
        dot.textContent = `×${i}`;
        dots.appendChild(dot);
      }
    }
    Array.from(dots.children).forEach((dot, i) => {
      dot.classList.toggle('on', game.chain >= i + 1);
    });
    $('chainNote').textContent = game.requiredStart
      ? `Chain x${Math.min(game.chain, 5)} — keep it going for a bigger multiplier!`
      : 'First word: any word, 3+ letters!';
    const history = $('history');
    if (game.history.length === 0) {
      history.innerHTML = '<li class="empty">No words yet — trace your first!</li>';
    } else {
      history.innerHTML = game.history
        .map(
          (h) =>
            `<li><span class="w">${h.word}</span><span class="m">${h.multiplier > 1 ? `×${h.multiplier}` : ''}</span><span class="p">+${h.points}</span></li>`,
        )
        .join('');
    }
    $('hintCount').textContent = `(${game.hintsLeft})`;
    $('shuffleCount').textContent = `(${game.shufflesLeft})`;
    $('btnHint').disabled = game.hintsLeft <= 0 || game.screen !== SCREEN_PLAY;
    $('btnShuffle').disabled = game.shufflesLeft <= 0 || game.screen !== SCREEN_PLAY;
    $('btnSubmit').disabled = path.length === 0 || game.screen !== SCREEN_PLAY;
    $('btnClear').disabled = path.length === 0 || game.screen !== SCREEN_PLAY;
    $('btnPause').disabled = game.screen !== SCREEN_PLAY;
    if (game.message !== lastMessage) {
      lastMessage = game.message;
      const feedback = $('feedback');
      if (game.message) {
        feedback.textContent = game.message.text;
        feedback.className = game.message.kind;
      } else {
        feedback.textContent = '';
        feedback.className = '';
      }
    }
  }

  function showOverlay(name) {
    for (const id of ['overlay-title', 'overlay-level', 'overlay-over', 'overlay-paused']) {
      $(id).classList.toggle('hidden', id !== `overlay-${name}`);
    }
  }

  function paintOverlays() {
    // Rebuild an overlay's stats only when the screen changes, never every frame.
    if (paintOverlays.lastScreen === game.screen) return;
    paintOverlays.lastScreen = game.screen;
    if (game.screen === SCREEN_TITLE) {
      $('titleBest').textContent = String(game.best);
      showOverlay('title');
    } else if (game.screen === SCREEN_LEVEL) {
      $('levelStats').innerHTML = [
        ['Level cleared', `Level ${game.level + 1} of ${LEVELS.length}`],
        ['Score', String(game.score)],
        ['Next target', `${LEVELS[game.level + 1].target} points`],
        ['Words found', String(game.wordsFound)],
        ['Best word', game.bestWord ? `${game.bestWord.word} (+${game.bestWord.points})` : '—'],
        ['Longest chain', `×${Math.max(game.longestChain, 1)}`],
      ]
        .map(([k, v]) => `<div class="row"><span class="k">${k}</span><span class="v">${v}</span></div>`)
        .join('');
      showOverlay('level');
    } else if (game.screen === SCREEN_OVER) {
      $('overTitle').textContent = game.won ? 'YOU WIN!' : "TIME'S UP!";
      $('overSubtitle').textContent = game.won
        ? 'Every target beaten — the chain is yours.'
        : `Target was ${LEVELS[game.level].target} — the clock beat the chain this time.`;
      $('overStats').innerHTML = [
        ['Final score', String(game.score)],
        ['Level reached', `${game.level + 1} of ${LEVELS.length}`],
        ['Words found', String(game.wordsFound)],
        ['Best word', game.bestWord ? `${game.bestWord.word} (+${game.bestWord.points})` : '—'],
        ['Longest chain', `×${Math.max(game.longestChain, 1)}`],
        ['Best score', String(game.best)],
      ]
        .map(([k, v]) => `<div class="row"><span class="k">${k}</span><span class="v">${v}</span></div>`)
        .join('');
      $('overBest').textContent = String(game.best);
      showOverlay('over');
    } else if (game.screen === SCREEN_PAUSED) {
      showOverlay('paused');
    } else {
      showOverlay('');
    }
  }
  paintOverlays.lastScreen = null;

  function refreshAll(freshCells) {
    paintBoard(freshCells);
    paintWordPreview();
    paintHud();
    paintOverlays();
  }

  // ---------- feedback effects ----------

  function popup(text, cell) {
    const tile = tileEls[cell];
    const pop = document.createElement('div');
    pop.className = 'popup';
    pop.textContent = text;
    pop.style.left = `${tile.offsetLeft + tile.offsetWidth / 2}px`;
    pop.style.top = `${tile.offsetTop}px`;
    boardWrap.appendChild(pop);
    window.setTimeout(() => pop.remove(), POPUP_MS);
  }

  function shakeBoard() {
    boardEl.classList.remove('shake');
    void boardEl.offsetWidth; // restart the animation
    boardEl.classList.add('shake');
    window.setTimeout(() => boardEl.classList.remove('shake'), SHAKE_MS);
  }

  // ---------- selection ----------

  function neighboursOf(cell) {
    const col = cell % GRID.cols;
    const row = Math.floor(cell / GRID.cols);
    const found = [];
    for (let dc = -1; dc <= 1; dc += 1) {
      for (let dr = -1; dr <= 1; dr += 1) {
        if (dc === 0 && dr === 0) continue;
        const c = col + dc;
        const r = row + dr;
        if (c >= 0 && c < GRID.cols && r >= 0 && r < GRID.rows) found.push(r * GRID.cols + c);
      }
    }
    return found;
  }

  /** Click-style add: tap a tile to append it, tap the last one to take it back. */
  function clickTile(cell) {
    if (path.length > 0 && path[path.length - 1] === cell) {
      path.pop();
    } else if (path.length === 0) {
      path = [cell];
    } else if (neighboursOf(path[path.length - 1]).includes(cell) && !path.includes(cell)) {
      path.push(cell);
    } else if (!path.includes(cell)) {
      path = [cell]; // a far tile starts a fresh word
    }
    if (path.length > 0) sound.pick(path.length);
    paintBoard();
    paintWordPreview();
    paintHud();
  }

  /** Drag-style add: only a neighbour of the last tile joins the path. */
  function dragTile(cell) {
    if (path.length === 0) {
      path = [cell];
    } else if (!path.includes(cell) && neighboursOf(path[path.length - 1]).includes(cell)) {
      path.push(cell);
      sound.pick(path.length);
    }
    paintBoard();
    paintWordPreview();
    paintHud();
  }

  function submitCurrent() {
    if (game.screen !== SCREEN_PLAY || path.length === 0) return;
    const submitted = path.slice();
    const outcome = api.submitPath(path);
    path = [];
    if (outcome.ok) {
      sound.word(outcome.multiplier);
      popup(`+${outcome.points}`, submitted[submitted.length - 1]);
      refreshAll(game.lastFresh.map((f) => f.cell));
    } else {
      sound.bad();
      shakeBoard();
      refreshAll();
    }
  }

  function clearPathSelection() {
    path = [];
    game.hintPath = null;
    paintBoard();
    paintWordPreview();
    paintHud();
  }

  // ---------- input wiring ----------

  boardEl.addEventListener('pointerdown', (event) => {
    if (game.screen !== SCREEN_PLAY) return;
    const tile = event.target.closest('.tile');
    if (!tile) return;
    event.preventDefault();
    sound.unlock();
    dragging = true;
    clickTile(Number(tile.dataset.index));
  });
  boardEl.addEventListener('pointerover', (event) => {
    if (!dragging || game.screen !== SCREEN_PLAY) return;
    const tile = event.target.closest('.tile');
    if (!tile) return;
    dragTile(Number(tile.dataset.index));
  });
  window.addEventListener('pointerup', () => {
    if (!dragging) return;
    dragging = false;
    if (path.length >= 3) submitCurrent();
    else {
      paintBoard();
      paintWordPreview();
      paintHud();
    }
  });
  boardEl.addEventListener('pointerleave', () => {
    dragging = false;
  });

  window.addEventListener('keydown', (event) => {
    if (event.repeat) return;
    const key = event.key;
    if (game.screen === SCREEN_TITLE && (key === ' ' || key === 'Enter')) {
      event.preventDefault();
      api.startGame();
      refreshAll();
    } else if (game.screen === SCREEN_OVER && (key === ' ' || key === 'Enter' || key.toLowerCase() === 'r')) {
      event.preventDefault();
      api.startGame();
      refreshAll();
    } else if (game.screen === SCREEN_LEVEL && (key === ' ' || key === 'Enter')) {
      event.preventDefault();
      api.nextLevel();
      refreshAll();
    } else if (game.screen === SCREEN_PLAY) {
      if (key === 'Enter') submitCurrent();
      else if (key === 'Backspace') {
        path.pop();
        paintBoard();
        paintWordPreview();
        paintHud();
      } else if (key === 'Escape') clearPathSelection();
      else if (key.toLowerCase() === 'h') {
        api.useHint();
        refreshAll();
      } else if (key.toLowerCase() === 's') {
        api.useShuffle();
        refreshAll();
      } else if (key.toLowerCase() === 'p') {
        api.pause();
        refreshAll();
      } else if (key.toLowerCase() === 'm') {
        $('btnSound').textContent = sound.toggleMute() ? 'Muted ✕' : 'Sound ♪';
      }
    } else if (game.screen === SCREEN_PAUSED && (key.toLowerCase() === 'p' || key === 'Escape' || key === 'Enter')) {
      api.resume();
      refreshAll();
    }
  });

  $('btnPlay').addEventListener('click', () => {
    sound.unlock();
    api.startGame();
    refreshAll();
  });
  $('btnNextLevel').addEventListener('click', () => {
    api.nextLevel();
    refreshAll();
  });
  $('btnAgain').addEventListener('click', () => {
    api.startGame();
    refreshAll();
  });
  $('btnResume').addEventListener('click', () => {
    api.resume();
    refreshAll();
  });
  $('btnHint').addEventListener('click', () => {
    api.useHint();
    refreshAll();
  });
  $('btnShuffle').addEventListener('click', () => {
    api.useShuffle();
    refreshAll();
  });
  $('btnSubmit').addEventListener('click', submitCurrent);
  $('btnClear').addEventListener('click', clearPathSelection);
  $('btnPause').addEventListener('click', () => {
    api.pause();
    refreshAll();
  });
  $('btnSound').addEventListener('click', (event) => {
    event.currentTarget.textContent = sound.toggleMute() ? 'Muted ✕' : 'Sound ♪';
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && game.screen === SCREEN_PLAY) {
      api.pause();
      refreshAll();
    }
  });

  // ---------- stage scaling ----------

  function fitStage() {
    const scale = Math.min(window.innerWidth / STAGE.width, window.innerHeight / STAGE.height);
    stage.style.transform = `scale(${scale})`;
    stage.style.left = `${(window.innerWidth - STAGE.width * scale) / 2}px`;
    stage.style.top = `${(window.innerHeight - STAGE.height * scale) / 2}px`;
  }
  window.addEventListener('resize', fitStage);
  fitStage();

  // ---------- frame update ----------

  function frame(dt) {
    if (game.screen === SCREEN_PLAY) {
      const event = api.tick(dt);
      if (event === 'level') sound.level();
      else if (event === 'time') sound.over(game.won);
    }
    paintHud();
    paintOverlays();
  }

  // Test and screenshot hooks: the self-test drives the real UI through these.
  window.__lexichain = {
    game,
    api,
    getPath: () => path.slice(),
    setPath: (next) => {
      path = next.slice();
      refreshAll();
    },
    submitCurrent,
    clearPathSelection,
    refreshAll,
    paintBoard,
  };

  return { frame, refreshAll, setPath: window.__lexichain.setPath, submitCurrent, clearPathSelection };
}
