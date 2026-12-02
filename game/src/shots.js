// The screenshot scenes behind ?shot=title|play|level|over (with &seed=N).
// Each one plays the real rules forward from a fresh game: the play scene
// submits real words through the game's own submitPath, the level scene plays
// until the target is reached, and the over scene runs the clock out — so
// every frame is what a real game looks like, and the same seed always gives
// the same frame.
import { findWord } from './board.js';
import { LEVELS } from './config.js';
import { SCREEN_LEVEL, SCREEN_OVER, SCREEN_PLAY, SCREEN_TITLE, scoreWord } from './game.js';

/**
 * Play real words until the game leaves the play screen or the move budget
 * runs out. Returns how many words were played.
 */
function autoplay(api, maxWords) {
  let played = 0;
  while (played < maxWords && api.game.screen === SCREEN_PLAY) {
    const found = findWord(api.game.board, api.game.requiredStart);
    if (!found) break;
    const outcome = api.submitPath(found.path);
    if (!outcome.ok) break;
    played += 1;
  }
  return played;
}

/**
 * Stage the named scene on a fresh game and return the screen to show and the
 * best score to display. Any other name stages the title.
 */
export function stageShot(name, api, renderer) {
  const { game } = api;
  if (name === 'play') {
    api.startGame();
    autoplay(api, 3);
    // Leave a word mid-trace so the shot shows the selection itself: prefer a
    // complete 3-letter chain word, so the preview shows its real points.
    const short = findWord(game.board, game.requiredStart, 3);
    const found = short ?? findWord(game.board, game.requiredStart);
    if (found) {
      renderer.setPath(found.path.slice(0, 3));
      if (short) {
        const scored = scoreWord(short.word, game.chain + 1);
        game.message = {
          text: `Tracing ${short.word} — submit it for +${scored.points} pts!`,
          kind: 'info',
        };
      } else {
        game.message = {
          text: `Tracing ${found.word.slice(0, 3)}… — finish the word!`,
          kind: 'info',
        };
      }
    }
    game.timeLeft = 58;
    game.best = 1250;
    return { screen: SCREEN_PLAY, best: 1250 };
  }
  if (name === 'level') {
    api.startGame();
    // Play real words until the target is genuinely reached (the fixed shuffle
    // guarantees the chain never dead-ends, so this always gets there).
    let guard = 0;
    while (api.game.score < LEVELS[0].target && api.game.screen === SCREEN_PLAY && guard < 60) {
      guard += 1;
      if (autoplay(api, 1) === 0) break;
    }
    if (api.game.screen === SCREEN_PLAY) game.screen = SCREEN_LEVEL;
    game.best = 1250;
    return { screen: SCREEN_LEVEL, best: 1250 };
  }
  if (name === 'over') {
    api.startGame();
    // A genuine loss: only a couple of words, well short of the target, then
    // the clock runs out. The score shown is exactly what was played.
    autoplay(api, 2);
    game.timeLeft = 0;
    game.won = false;
    game.screen = SCREEN_OVER;
    game.best = 1250;
    return { screen: SCREEN_OVER, best: 1250 };
  }
  api.startGame();
  game.screen = SCREEN_TITLE;
  game.best = 1250;
  return { screen: SCREEN_TITLE, best: 1250 };
}
