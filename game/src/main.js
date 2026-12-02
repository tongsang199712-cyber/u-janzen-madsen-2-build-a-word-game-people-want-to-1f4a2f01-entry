// Boot and the one loop: the clock advances every frame while the game is on
// the play screen, and the renderer paints what is there. The game moves
// between five screens: title, play, paused, level-clear and game over.
//
// ?seed=N fixes the dealt boards. ?shot=title|play|level|over (with &seed=N)
// stages that scene instead of running the loop, paints it twice and sets
// window.__shotReady for a screenshot.
import { BEST_KEY } from './config.js';
import { createRandom } from './random.js';
import { createGame } from './game.js';
import { createRenderer } from './render.js';
import { createSound } from './sound.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const status = document.getElementById('status');
const api = createGame(createRandom(seed));
const sound = createSound();
const renderer = createRenderer(api, sound);

function readBest() {
  try {
    return Number.parseInt(window.localStorage.getItem(BEST_KEY) ?? '0', 10) || 0;
  } catch {
    return 0;
  }
}

function saveBest(value) {
  try {
    window.localStorage.setItem(BEST_KEY, String(value));
  } catch {
    // Storage can be off (private windows): the best score then lasts this visit only.
  }
}

// Screen readers (and anyone watching the page's text) hear the screen changes.
function announce(message) {
  status.textContent = message;
}

api.game.best = readBest();
// Deal the opening board now, so the title screen already shows real letters
// behind its panel (the screen stays 'title' until the player presses Play).
api.startLevel(0);

function runShot(name) {
  const scene = stageShot(name, api, renderer);
  api.game.best = scene.best;
  let painted = 0;
  function paint() {
    renderer.refreshAll();
    painted += 1;
    if (painted < 2) requestAnimationFrame(paint);
    else window.__shotReady = true;
  }
  requestAnimationFrame(paint);
}

function runGame() {
  let last = performance.now();
  let savedBest = api.game.best;

  function frame(now) {
    requestAnimationFrame(frame);
    const dt = Math.min((now - last) / 1000, 0.25);
    last = now;
    const before = api.game.screen;
    renderer.frame(dt);
    if (api.game.screen !== before) {
      if (api.game.screen === 'over') {
        if (api.game.score > savedBest) {
          savedBest = api.game.score;
          saveBest(savedBest);
        }
        announce(
          api.game.won
            ? `You win! Final score ${api.game.score}.`
            : `Time's up. Final score ${api.game.score}. Best ${savedBest}.`,
        );
      } else if (api.game.screen === 'level') {
        announce(`Level ${api.game.level + 1} clear! Score ${api.game.score}.`);
      } else if (api.game.screen === 'play' && before === 'title') {
        announce('Playing. Trace a word on the board.');
      }
    }
  }

  announce('LexiChain. Press Space or click Play to start.');
  requestAnimationFrame(frame);
}

if (shot) runShot(shot);
else runGame();
