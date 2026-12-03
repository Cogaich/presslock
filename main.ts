// PRESSLOCK — the hand-in program (Node 22, standard library only).
//
// The game itself is plain static files under game/ (game/index.html and its
// ES modules, no library, no network request), and the screenshots in
// screenshots/ are real renders of that code in a browser. This program
// copies both folders from beside this file to /output and writes
// /output/dossier.json — the summary the judge reads — with the vendored
// make.fun library (vendor/makefun-game.ts, unchanged from the kit).
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The program does nothing else: it runs no browser, fetches nothing, and
// reads nothing outside this repository. If the dossier library refuses the
// entry, the program prints every refusal it can find and exits non-zero, so
// the problem is read locally instead of at submit time.

import {
  cpSync,
  existsSync,
  lstatSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  buildDossier,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  GAME_PATH_MAX_BYTES,
  INDEX_HTML_MAX_BYTES,
} from './vendor/makefun-game.ts';
import type { DossierCaps } from './vendor/makefun-game.ts';

const here = fileURLToPath(new URL('.', import.meta.url));
const out = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// The gate's own caps, from the competition's gate: the dossier text cap
// shapes the bytes; the rest refuse an entry the scorer would refuse.
const CAPS: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  game_max_files: 993,
  game_max_bytes: 50331648,
  game_path_max_bytes: 1000,
};

mkdirSync(out, { recursive: true });
cpSync(join(here, 'game'), join(out, 'game'), { recursive: true });
mkdirSync(join(out, 'screenshots'), { recursive: true });
if (existsSync(join(here, 'screenshots'))) {
  cpSync(join(here, 'screenshots'), join(out, 'screenshots'), { recursive: true });
}

try {
  writeFileSync(join(out, 'dossier.json'), buildDossier(out, CAPS));
  console.log(`main.ts: wrote ${join(out, 'dossier.json')}`);
} catch (err) {
  if (!(err instanceof DossierError)) throw err;
  console.error(refusalReport(out, err));
  process.exitCode = 1;
}

// ---- refusal report: every reason the entry would be refused, one line each ----

function countBytes(n: number): string {
  return n.toLocaleString('en-US');
}

// Walk a directory tree the way the dossier walks it, collecting plain facts:
// how many entries, how many bytes, which paths are too long, and whether
// index.html is present and small enough.
function walkTree(root: string, label: string, found: string[]): { files: { path: string; bytes: number }[]; entries: number } {
  const files: { path: string; bytes: number }[] = [];
  let entries = 0;
  const stack: string[] = [''];
  while (stack.length > 0) {
    const rel = stack.pop()!;
    const dir = rel === '' ? root : join(root, rel);
    let listing;
    try {
      listing = readdirSync(dir, { withFileTypes: true });
    } catch {
      found.push(`dossier: ${label}/${rel === '' ? '' : `${rel}/`} cannot be read`);
      continue;
    }
    for (const entry of listing) {
      const path = rel === '' ? entry.name : `${rel}/${entry.name}`;
      entries += 1;
      if (Buffer.byteLength(path) > GAME_PATH_MAX_BYTES) {
        found.push(`dossier cap: ${label}/${path} is a path of ${countBytes(Buffer.byteLength(path))} bytes (max ${countBytes(GAME_PATH_MAX_BYTES)})`);
      }
      const full = join(root, path);
      const st = lstatSync(full);
      if (st.isDirectory()) stack.push(path);
      else if (st.isFile()) files.push({ path, bytes: st.size });
      else found.push(`dossier: ${label}/${path} is a link or special file (${label}/ holds plain files and directories only)`);
    }
  }
  return { files, entries };
}

function refusalReport(dir: string, err: Error): string {
  const found: string[] = [];
  const gameRoot = join(dir, 'game');
  if (!existsSync(gameRoot)) {
    found.push('dossier: game/ is missing (it is a directory of static files, its index.html at its root)');
  } else {
    const { files, entries } = walkTree(gameRoot, 'game', found);
    if (entries > 993) found.push(`dossier cap: game/ has ${countBytes(entries)} files and directories (max 993)`);
    const total = files.reduce((sum, f) => sum + f.bytes, 0);
    if (total > 50331648) found.push(`dossier cap: game/'s files come to ${countBytes(total)} bytes (max 50,331,648)`);
    const index = files.find((f) => f.path === 'index.html');
    if (!index) found.push('dossier: game/index.html is missing (the page a browser opens, at game/\'s root)');
    else if (index.bytes > INDEX_HTML_MAX_BYTES) {
      found.push(`dossier cap: game/index.html is ${countBytes(index.bytes)} bytes (max ${countBytes(INDEX_HTML_MAX_BYTES)})`);
    }
  }

  const shotsRoot = join(dir, 'screenshots');
  const maxShots = Math.min(CAPS.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(CAPS.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!existsSync(shotsRoot)) {
    found.push('dossier: screenshots/ is missing (it holds the game screenshots, the first by name is the cover)');
  } else {
    const shots = readdirSync(shotsRoot, { withFileTypes: true })
      .filter((e) => e.isFile() && !e.name.startsWith('.'))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push('dossier: screenshots/ holds no image (the first by name is the cover)');
    if (shots.length > maxShots) found.push(`dossier cap: screenshots/ has ${countBytes(shots.length)} files (max ${countBytes(maxShots)})`);
    const pngHead = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const path = join(shotsRoot, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      const bytes = readFileSync(path);
      if (bytes.length > maxShotBytes) found.push(`dossier cap: screenshots/${name} is ${countBytes(bytes.length)} bytes (max ${countBytes(maxShotBytes)})`);
      const head = bytes.subarray(0, 8);
      if (!head.equals(pngHead) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
      }
    }
  }

  const head = `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? '1 reason' : `${found.length} reasons`}):`;
  return [head, ...found.map((line) => `  ${line}`), `(buildDossier stopped at the first it met: ${err.message})`].join('\n');
}
