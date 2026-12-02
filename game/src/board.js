// The letter board: a 5x5 grid of tiles, the paths a player can trace on it,
// and the cascade that refills it after a word is cleared. Nothing here knows
// about score, time or screens; it only answers questions about letters.
import { GRID, LETTER_WEIGHTS, MIN_VOWEL_SHARE, MIN_WORD } from './config.js';
import { isPrefix, isWord, WORD_SET } from './words.js';

export const VOWELS = new Set(['A', 'E', 'I', 'O', 'U']);

/** A tile: its letter and a stable id so the renderer can track it. */
let nextTileId = 1;
function makeTile(letter) {
  return { id: nextTileId, letter };
}

/** Deal one letter from the weighted bag. */
export function dealLetter(random) {
  return random.weighted(LETTER_WEIGHTS);
}

/** The eight neighbours of a cell (including diagonals), inside the grid. */
export function neighbours(index) {
  const col = index % GRID.cols;
  const row = Math.floor(index / GRID.cols);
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

export function createBoard(random) {
  const tiles = [];
  for (let i = 0; i < GRID.cols * GRID.rows; i += 1) tiles.push(makeTile(dealLetter(random)));
  const board = { tiles, random };

  // Keep the vowel share honest so the opening board almost always holds a word.
  const vowels = tiles.filter((t) => VOWELS.has(t.letter)).length;
  if (vowels / tiles.length < MIN_VOWEL_SHARE) {
    const need = Math.ceil(tiles.length * MIN_VOWEL_SHARE) - vowels;
    const consonants = board.random.shuffle(
      tiles.map((t, i) => i).filter((i) => !VOWELS.has(tiles[i].letter)),
    );
    for (let k = 0; k < need && k < consonants.length; k += 1) {
      tiles[consonants[k]] = makeTile(board.random.pick(['A', 'E', 'I', 'O', 'U']));
    }
  }
  return board;
}

/** The word spelled by a path of cell indexes, in order. */
export function wordOf(board, path) {
  return path.map((i) => board.tiles[i].letter).join('');
}

/** True when each step of the path moves to a neighbour and no cell repeats. */
export function isValidPath(board, path) {
  if (path.length < 1) return false;
  const seen = new Set();
  for (let step = 0; step < path.length; step += 1) {
    const cell = path[step];
    if (cell < 0 || cell >= board.tiles.length || seen.has(cell)) return false;
    seen.add(cell);
    if (step > 0 && !neighbours(path[step - 1]).includes(cell)) return false;
  }
  return true;
}

/**
 * Remove the path's tiles, drop the tiles above down, and deal fresh letters
 * into the empty cells at the top of each column. Returns the new tiles, so
 * the renderer can animate them falling in.
 */
export function clearPath(board, path) {
  const removed = new Set(path);
  const fresh = [];
  for (let col = 0; col < GRID.cols; col += 1) {
    const kept = [];
    for (let row = GRID.rows - 1; row >= 0; row -= 1) {
      const cell = row * GRID.cols + col;
      if (!removed.has(cell)) kept.push(board.tiles[cell]);
    }
    let row = GRID.rows - 1;
    for (const tile of kept) {
      board.tiles[row * GRID.cols + col] = tile;
      row -= 1;
    }
    while (row >= 0) {
      const tile = makeTile(dealLetter(board.random));
      board.tiles[row * GRID.cols + col] = tile;
      fresh.push({ cell: row * GRID.cols + col, tile });
      row -= 1;
    }
  }
  return fresh;
}

/** Re-deal every tile with fresh letters from the bag (a shuffle, not a refill). */
export function shuffleBoard(board) {
  for (let i = 0; i < board.tiles.length; i += 1) {
    board.tiles[i] = makeTile(dealLetter(board.random));
  }
}

/** Words of 3-4 letters by their starting letter, built lazily from the dictionary. */
const BY_START = new Map();
function wordsStartingWith(startLetter) {
  let list = BY_START.get(startLetter);
  if (!list) {
    list = [...WORD_SET].filter(
      (w) => w[0] === startLetter.toLowerCase() && w.length >= 3 && w.length <= 4,
    );
    BY_START.set(startLetter, list);
  }
  return list;
}

/**
 * Guarantee a playable board: write a short word starting with `startLetter`
 * along the top row (cells 0, 1, 2, ... are neighbours). Used only when fresh
 * shuffles somehow leave the board without a chain word, so the game can
 * never dead-end on a missing starting letter.
 */
export function plantWord(board, startLetter) {
  if (!startLetter) return false;
  const list = wordsStartingWith(startLetter);
  if (list.length === 0) return false;
  const word = list[board.random.int(list.length)].toUpperCase();
  for (let i = 0; i < word.length; i += 1) board.tiles[i] = makeTile(word[i]);
  return true;
}

/**
 * Depth-first search for a word on the board. startLetter, when given, is the
 * letter the word must begin with (the chain rule); otherwise any word of at
 * least MIN_WORD letters counts. maxLen caps the word length (8 by default).
 * Returns the path of the longest word found (ties go to the first found),
 * or null when the board holds no such word.
 * The search prunes on dictionary prefixes, so it stays fast on 25 tiles.
 */
export function findWord(board, startLetter, maxLen = 8) {
  let best = null;
  const letters = board.tiles.map((t) => t.letter);

  function walk(cell, path, word) {
    if (word.length >= MIN_WORD && isWord(word.toLowerCase())) {
      if (!best || word.length > best.word.length) best = { path: path.slice(), word };
    }
    if (word.length >= maxLen) return;
    for (const next of neighbours(cell)) {
      if (path.includes(next)) continue;
      const longer = word + letters[next];
      if (!isPrefix(longer.toLowerCase()) && !isWord(longer.toLowerCase())) continue;
      path.push(next);
      walk(next, path, longer);
      path.pop();
    }
  }

  const starts = [];
  for (let i = 0; i < letters.length; i += 1) {
    if (!startLetter || letters[i] === startLetter) starts.push(i);
  }
  for (const cell of board.random.shuffle(starts)) {
    walk(cell, [cell], letters[cell]);
    if (best && best.word.length >= 6) break; // a long word is hint enough
  }
  return best;
}

/** True when the board holds any word (used to guarantee a playable board). */
export function boardHasWord(board, startLetter) {
  return findWord(board, startLetter) !== null;
}
