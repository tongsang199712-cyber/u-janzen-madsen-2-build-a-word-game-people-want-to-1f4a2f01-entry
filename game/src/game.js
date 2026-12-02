// LexiChain's rules, as one state machine. The board (board.js) holds the
// letters; this file holds everything a player cares about: the chain, the
// score, the clock, the levels, and what each move is worth.
//
// The twist: after the first word, every word must START with the LAST letter
// of the previous word (CAT -> TIGER -> RAIN). Each word in an unbroken chain
// scores a bigger multiplier, so the game rewards planning the next word
// while you trace this one. Used tiles clear and fresh letters fall in, so
// the board never stops changing.
import {
  CHAIN_MULTIPLIER,
  HINTS_PER_LEVEL,
  LENGTH_BONUS_PER_LETTER,
  LETTER_VALUES,
  LEVELS,
  LEVEL_TIME_SEC,
  MAX_CHAIN,
  MIN_WORD,
  SHUFFLES_PER_LEVEL,
} from './config.js';
import { boardHasWord, clearPath, createBoard, findWord, plantWord, shuffleBoard, wordOf } from './board.js';
import { isWord } from './words.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_PLAY = 'play';
export const SCREEN_PAUSED = 'paused';
export const SCREEN_LEVEL = 'level';
export const SCREEN_OVER = 'over';

/** Points for a word: letter values, plus a length bonus, times the chain multiplier. */
export function scoreWord(word, chainLength) {
  let base = 0;
  for (const letter of word) base += LETTER_VALUES[letter] ?? 1;
  base += LENGTH_BONUS_PER_LETTER * Math.max(0, word.length - MIN_WORD);
  const step = Math.min(Math.max(chainLength, 1), MAX_CHAIN) - 1;
  return { points: base * CHAIN_MULTIPLIER[step], base, multiplier: CHAIN_MULTIPLIER[step] };
}

export function createGame(random) {
  const game = {
    random,
    screen: SCREEN_TITLE,
    level: 0, // 0-based index into LEVELS
    score: 0,
    best: 0,
    timeLeft: LEVEL_TIME_SEC,
    chain: 0, // words in the current unbroken chain
    requiredStart: null, // letter the next word must start with, or null
    lastWord: null,
    hintsLeft: HINTS_PER_LEVEL,
    shufflesLeft: SHUFFLES_PER_LEVEL,
    wordsFound: 0,
    bestWord: null, // { word, points }
    longestChain: 0,
    history: [], // newest first: { word, points, multiplier }
    board: null,
    message: null, // { text, kind: 'good' | 'bad' | 'info' }
    hintPath: null,
    won: false,
    // The renderer reads these to animate the last move.
    lastCleared: [],
    lastFresh: [],
  };

  function setMessage(text, kind) {
    game.message = { text, kind };
  }

  /** Make sure the board holds a word the chain rule allows: fresh shuffles, then a planted word. */
  function ensurePlayable(note) {
    let tries = 0;
    while (!boardHasWord(game.board, game.requiredStart) && tries < 12) {
      shuffleBoard(game.board);
      tries += 1;
    }
    if (!boardHasWord(game.board, game.requiredStart)) plantWord(game.board, game.requiredStart);
    if (tries > 0 && note) setMessage('No chain word on the board — tiles reshuffled!', 'info');
  }

  function startLevel(index) {
    game.level = index;
    game.timeLeft = LEVEL_TIME_SEC;
    game.hintsLeft = HINTS_PER_LEVEL;
    game.shufflesLeft = SHUFFLES_PER_LEVEL;
    game.board = createBoard(game.random);
    game.hintPath = null;
    game.lastCleared = [];
    game.lastFresh = [];
    ensurePlayable(false);
  }

  function startGame() {
    game.score = 0;
    game.chain = 0;
    game.requiredStart = null;
    game.lastWord = null;
    game.wordsFound = 0;
    game.bestWord = null;
    game.longestChain = 0;
    game.history = [];
    game.won = false;
    startLevel(0);
    game.screen = SCREEN_PLAY;
    setMessage('Trace your first word — any word, 3+ letters!', 'info');
  }

  /** Advance the clock by dt seconds; returns 'time' when the level clock hits zero. */
  function tick(dt) {
    if (game.screen !== SCREEN_PLAY) return null;
    game.timeLeft -= dt;
    if (game.timeLeft <= 0) {
      game.timeLeft = 0;
      if (game.score >= LEVELS[game.level].target) return finishLevel();
      return finishGame(false);
    }
    return null;
  }

  function finishLevel() {
    if (game.level + 1 >= LEVELS.length) return finishGame(true);
    game.screen = SCREEN_LEVEL;
    return 'level';
  }

  function nextLevel() {
    startLevel(game.level + 1);
    game.screen = SCREEN_PLAY;
    setMessage(`Level ${game.level + 1}: reach ${LEVELS[game.level].target} points!`, 'info');
  }

  function finishGame(won) {
    game.won = won;
    game.screen = SCREEN_OVER;
    if (game.score > game.best) game.best = game.score;
    return 'time';
  }

  /**
   * Submit a traced path. Returns an object describing the outcome, which the
   * renderer turns into feedback: { ok, word, points, multiplier, reason }.
   * reason is one of: 'too-short' | 'not-a-word' | 'wrong-start' | null.
   */
  function submitPath(path) {
    game.hintPath = null;
    game.lastCleared = [];
    game.lastFresh = [];
    if (path.length < MIN_WORD) {
      setMessage(`Too short — words need ${MIN_WORD}+ letters.`, 'bad');
      return { ok: false, reason: 'too-short' };
    }
    const word = wordOf(game.board, path);
    if (game.requiredStart && word[0] !== game.requiredStart) {
      setMessage(`Chain rule! This word must start with ${game.requiredStart}.`, 'bad');
      return { ok: false, reason: 'wrong-start' };
    }
    if (!isWord(word.toLowerCase())) {
      setMessage(`"${word}" is not in the word list — try another.`, 'bad');
      return { ok: false, reason: 'not-a-word' };
    }
    const chainLength = game.chain + 1;
    const { points, base, multiplier } = scoreWord(word, chainLength);
    game.chain = chainLength;
    game.longestChain = Math.max(game.longestChain, game.chain);
    game.score += points;
    game.wordsFound += 1;
    if (!game.bestWord || points > game.bestWord.points) game.bestWord = { word, points };
    game.history.unshift({ word, points, multiplier });
    if (game.history.length > 6) game.history.length = 6;
    game.requiredStart = word[word.length - 1];
    game.lastWord = word;
    game.lastCleared = path.slice();
    game.lastFresh = clearPath(game.board, path);
    setMessage(
      multiplier > 1
        ? `${word} +${points}  (chain x${multiplier} — next word starts with ${game.requiredStart})`
        : `${word} +${points} — next word starts with ${game.requiredStart}`,
      'good',
    );
    ensurePlayable(true);
    return { ok: true, word, points, base, multiplier };
  }

  /** Spend a hint: highlight a word the chain rule allows. Returns its path or null. */
  function useHint() {
    if (game.hintsLeft <= 0) {
      setMessage('No hints left this level.', 'bad');
      return null;
    }
    const found = findWord(game.board, game.requiredStart);
    if (!found) {
      setMessage('No chain word on this board — shuffling!', 'info');
      useShuffle();
      return useHint();
    }
    game.hintsLeft -= 1;
    game.hintPath = found.path;
    setMessage(`Hint: a ${found.word.length}-letter word is glowing green.`, 'info');
    return found.path;
  }

  /** Spend a shuffle: re-deal the board's letters until a chain word exists. */
  function useShuffle() {
    if (game.shufflesLeft <= 0) {
      setMessage('No shuffles left this level.', 'bad');
      return false;
    }
    game.shufflesLeft -= 1;
    game.hintPath = null;
    let tries = 0;
    do {
      shuffleBoard(game.board);
      tries += 1;
    } while (!boardHasWord(game.board, game.requiredStart) && tries < 12);
    if (!boardHasWord(game.board, game.requiredStart)) plantWord(game.board, game.requiredStart);
    setMessage('Board shuffled — fresh letters, same chain.', 'info');
    return true;
  }

  function pause() {
    if (game.screen === SCREEN_PLAY) game.screen = SCREEN_PAUSED;
  }

  function resume() {
    if (game.screen === SCREEN_PAUSED) game.screen = SCREEN_PLAY;
  }

  return {
    game,
    startGame,
    startLevel,
    tick,
    nextLevel,
    finishGame,
    submitPath,
    useHint,
    useShuffle,
    pause,
    resume,
    setMessage,
  };
}
