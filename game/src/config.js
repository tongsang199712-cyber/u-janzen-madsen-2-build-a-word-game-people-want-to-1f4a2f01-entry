// LexiChain tuning: every number and colour in one place.
// The playfield is a fixed 1280x720 logical stage; the page scales it to the
// window, so no rule below depends on the screen size.

export const STAGE = { width: 1280, height: 720 };

/** The letter grid: 5 columns by 5 rows of tiles. */
export const GRID = { cols: 5, rows: 5 };

/** A word must be at least this many letters long. */
export const MIN_WORD = 3;

/** Seconds on the clock for each level. */
export const LEVEL_TIME_SEC = 75;

/** Score a player must reach to clear each level (level 1, 2, 3). */
export const LEVELS = [
  { target: 150, label: 'Level 1 · Warm-up' },
  { target: 350, label: 'Level 2 · Getting hot' },
  { target: 650, label: 'Level 3 · Word master' },
];

/** Chain multiplier: the Nth word in a row (1-based) scores times this. */
export const CHAIN_MULTIPLIER = [1, 2, 3, 4, 5];
export const MAX_CHAIN = 5;

/** Bonus points per extra letter past the minimum word length. */
export const LENGTH_BONUS_PER_LETTER = 5;

/** Hints and shuffles granted fresh at the start of every level. */
export const HINTS_PER_LEVEL = 3;
export const SHUFFLES_PER_LEVEL = 2;

/** Scrabble-like letter values (1 = common, up to 10 = rare). */
export const LETTER_VALUES = {
  A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1, J: 8, K: 5, L: 1,
  M: 3, N: 1, O: 1, P: 3, Q: 10, R: 1, S: 1, T: 1, U: 1, V: 4, W: 4, X: 8,
  Y: 4, Z: 10,
};

/**
 * How often each letter is dealt onto the board: a weighted bag. Vowels are
 * heavy so the board almost always holds a word; rare letters are spice.
 * (weights are relative; they do not need to sum to anything in particular)
 */
export const LETTER_WEIGHTS = {
  A: 9, B: 2, C: 3, D: 4, E: 12, F: 2, G: 3, H: 2, I: 9, J: 1, K: 1, L: 4,
  M: 2, N: 6, O: 8, P: 2, Q: 1, R: 6, S: 6, T: 9, U: 4, V: 2, W: 2, X: 1,
  Y: 2, Z: 1,
};

/** A freshly dealt tile keeps this share of vowels at minimum (sanity guard). */
export const MIN_VOWEL_SHARE = 0.32;

export const PALETTE = {
  backdrop: '#141126',
  panel: '#1e1a38',
  panelEdge: '#35305e',
  tile: '#2c2760',
  tileEdge: '#4a4390',
  tileSelected: '#f2b705',
  tileSelectedEdge: '#ffd94d',
  tileHint: '#37d67a',
  tileStart: '#7c5cff',
  text: '#f4f1ff',
  muted: '#a49ed1',
  accent: '#f2b705',
  accent2: '#37d67a',
  danger: '#ff5d73',
  chain: '#ff9f1c',
  board: '#17132e',
};

export const FONT = "'Trebuchet MS', 'Segoe UI', system-ui, sans-serif";

/** Where the best score is kept between visits (this browser only). */
export const BEST_KEY = 'lexichain.best';

/** How long a score popup floats before it fades, in milliseconds. */
export const POPUP_MS = 1100;

/** How long the "not a word" shake lasts, in milliseconds. */
export const SHAKE_MS = 450;
