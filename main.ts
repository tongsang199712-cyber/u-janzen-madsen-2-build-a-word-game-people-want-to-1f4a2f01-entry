// LexiChain's hand-in program (Node 22, standard library only). The game is
// the static files under game/ beside this file, plus the screenshots/ its
// maker took of it. This program copies both into /output (or
// MAKEFUN_OUTPUT_DIR outside the grader) and writes /output/dossier.json with
// the vendored make.fun library, the summary the judge reads.
//
// Run it locally first, before any submission:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// It refuses loudly, naming every cap a file breaks, instead of writing a
// dossier the sealed scorer would reject.
import { cpSync, existsSync, lstatSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildDossier } from './vendor/makefun-game.ts';
import { DOSSIER_MAX_BYTES, DOSSIER_MAX_IMAGES, DossierError, GAME_PATH_MAX_BYTES, INDEX_HTML_MAX_BYTES, type DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The game must open in a desktop browser: refuse to package a missing page
// here, where the fix is a keystroke, rather than in the grader.
const indexPath = join(here, 'game', 'index.html');
if (!existsSync(indexPath)) {
  console.error('main.ts: game/index.html is missing; the game has no page to open.');
  process.exitCode = 1;
} else if (lstatSync(indexPath).size > INDEX_HTML_MAX_BYTES) {
  console.error(`main.ts: game/index.html is over ${INDEX_HTML_MAX_BYTES} bytes; the scorer refuses it.`);
  process.exitCode = 1;
}

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });

// The scorer's own caps, as the kit's reference names them: only
// text_max_bytes shapes the dossier text; the others refuse an entry the
// scorer would refuse (more than 4 screenshots or one over 256 KiB; more
// than 993 files in game/ or 48 MiB of game files in all, or a path under
// game/ over 1000 bytes).
const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

function countTree(dir: string): { entries: number; bytes: number; longPaths: string[] } {
  let entries = 0;
  let bytes = 0;
  const longPaths: string[] = [];
  const stack: string[] = [''];
  while (stack.length > 0) {
    const rel = stack.pop()!;
    for (const entry of readdirSync(rel === '' ? dir : join(dir, rel), { withFileTypes: true })) {
      const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
      entries += 1;
      if (Buffer.byteLength(path) > GAME_PATH_MAX_BYTES) longPaths.push(path);
      const st = lstatSync(join(dir, path));
      if (st.isDirectory()) stack.push(path);
      else if (st.isFile()) bytes += st.size;
      else longPaths.push(`${path} (not a plain file)`);
    }
  }
  return { entries, bytes, longPaths };
}

function checkShots(): string[] {
  const problems: string[] = [];
  const dir = join(here, 'screenshots');
  if (!existsSync(dir)) return ['screenshots/ is missing'];
  const names = readdirSync(dir, { withFileTypes: true })
    .filter((e) => e.isFile() && !e.name.startsWith('.'))
    .map((e) => e.name)
    .sort();
  if (names.length === 0) problems.push('screenshots/ holds no image (the first by name is the cover)');
  if (names.length > DOSSIER_MAX_IMAGES) problems.push(`screenshots/ has ${names.length} files (max ${DOSSIER_MAX_IMAGES})`);
  for (const name of names) {
    const size = lstatSync(join(dir, name)).size;
    if (size > DOSSIER_MAX_BYTES) problems.push(`screenshots/${name} is ${size} bytes (max ${DOSSIER_MAX_BYTES})`);
    if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) problems.push(`screenshots/${name}: a name is letters, digits and . _ -, not starting with . or -`);
  }
  return problems;
}

const problems: string[] = [];
const tree = countTree(join(here, 'game'));
if (tree.entries > 993) problems.push(`game/ has ${tree.entries} files and directories (max 993)`);
if (tree.bytes > 50331648) problems.push(`game/ comes to ${tree.bytes} bytes (max 48 MiB)`);
for (const p of tree.longPaths.slice(0, 5)) problems.push(`game/${p} breaks a path rule`);
problems.push(...checkShots());
if (problems.length > 0) {
  console.error(`main.ts: refusing to package (${problems.length} problem${problems.length === 1 ? '' : 's'}):\n${problems.map((p) => `  ${p}`).join('\n')}`);
  process.exitCode = 1;
} else {
  try {
    writeFileSync(join(out, 'dossier.json'), buildDossier(out, caps));
    const gameFiles = readdirSync(join(out, 'game'), { recursive: true }).length;
    const shots = readdirSync(join(out, 'screenshots')).length;
    console.log(`main.ts: packaged ${gameFiles} game entries and ${shots} screenshots into ${out}`);
  } catch (err) {
    if (err instanceof DossierError) {
      console.error(`main.ts: no dossier.json written: ${err.message}`);
      process.exitCode = 1;
    } else throw err;
  }
}
