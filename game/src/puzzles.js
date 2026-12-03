// PRESSLOCK plates: a 5-Plate Edition built backwards. Pick two solution
// words that share their middle (Keystone) letter, lay the solved cross, fill
// the other sixteen cells with plausible letters, bolt the brass pins on, then
// scramble with real shifts and remember their inverses. The plate is
// solvable by construction — replaying the inverse moves always restores the
// cross — and Par is exactly the number of shifts applied.
import { WORD_SET, POOL } from './dictionary.js';
import {
  SIZE,
  RAIL,
  mulberry32,
  freshGrid,
  cloneGrid,
  gridKey,
  applyMove,
  inverseMove,
  railWord,
} from './board.js';

// The difficulty ramp, one mechanic at a time: plates 1–2 teach the coupled
// rails, plate 3 introduces one brass pin, plates 4–5 tighten the weave.
export const PLATE_PLAN = [
  { shifts: [2, 3], pins: 0 },
  { shifts: [3, 4], pins: 0 },
  { shifts: [4, 4], pins: 1 },
  { shifts: [4, 5], pins: 2 },
  { shifts: [5, 6], pins: 3 },
];

// Common English letter frequencies, for filler that looks like words rather
// than alphabet soup. Filler never lands on a rail cell by accident of the
// check below: a plate whose start already reads valid is re-rolled.
const FILLER = 'EEEEEEEEAAAAAAAOOOOOOIIIIIIINNNNRRRRTTTTLLLLSSSSUUUUDDDDGGGBBCCPPMMFFHHVVWWYYKJXQZ';

function pick(rng, list) {
  return list[Math.floor(rng() * list.length)];
}

function shuffled(rng, list) {
  const out = list.slice();
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

// Only five-letter pool words can cross a five-wide tray; anything else in
// the pool is ignored rather than corrupting a plate.
const POOL5 = POOL.filter((w) => w.length === 5);

// Two pool words that cross: the across word's middle letter must equal the
// down word's middle letter, because both spell the same Keystone tile.
function pickCross(rng) {
  const across = pick(rng, POOL5);
  const key = across[RAIL];
  const downs = POOL5.filter((w) => w !== across && w[RAIL] === key);
  if (downs.length === 0) return pickCross(rng);
  return { across, down: pick(rng, downs) };
}

function randomShift(rng) {
  const axis = rng() < 0.5 ? 'row' : 'col';
  return {
    axis,
    index: Math.floor(rng() * SIZE),
    dir: rng() < 0.5 ? -1 : 1,
  };
}

// One plate: solved cross, filler, pins, then K real shifts. Retries the
// filler when a rail already reads as a word at the start, so no plate ever
// opens pre-solved (or half-solved).
function makePlate(rng, plan, number) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const { across, down } = pickCross(rng);
    const letters = [];
    for (let i = 0; i < SIZE * SIZE; i += 1) {
      letters.push(FILLER[Math.floor(rng() * FILLER.length)]);
    }
    for (let c = 0; c < SIZE; c += 1) letters[RAIL * SIZE + c] = across[c];
    for (let r = 0; r < SIZE; r += 1) letters[r * SIZE + RAIL] = down[r];
    const solved = freshGrid(letters);

    // Pins: never on the Keystone itself; the first pin prefers an off-rail
    // cell so plate 3 teaches pins gently, later plates pin anywhere.
    const cells = [];
    for (let r = 0; r < SIZE; r += 1) {
      for (let c = 0; c < SIZE; c += 1) {
        if (r === RAIL && c === RAIL) continue;
        cells.push({ row: r, col: c, rail: r === RAIL || c === RAIL });
      }
    }
    const ordered = shuffled(rng, cells).sort((a, b) => a.rail - b.rail);
    const pinKeys = new Set();
    for (let k = 0; k < plan.pins; k += 1) {
      const cell = ordered[k];
      pinKeys.add(`${cell.row},${cell.col}`);
    }
    for (const key of pinKeys) {
      const [r, c] = key.split(',').map(Number);
      solved[r][c].pin = true;
    }

    const shifts = plan.shifts[0] + Math.floor(rng() * (plan.shifts[1] - plan.shifts[0] + 1));
    const start = cloneGrid(solved);
    const moves = [];
    for (let k = 0; k < shifts; k += 1) {
      const move = randomShift(rng);
      applyMove(start, move);
      moves.push(move);
    }
    // The start must not already read valid on either rail, and must differ
    // from the solved tray — otherwise the plate opens half-finished.
    if (WORD_SET.has(railWord(start, 'across'))) continue;
    if (WORD_SET.has(railWord(start, 'down'))) continue;
    if (gridKey(start) === gridKey(solved)) continue;

    const inverseMoves = moves.reverse().map(inverseMove);
    return {
      number,
      par: shifts,
      pins: plan.pins,
      pinKeys: [...pinKeys],
      startGrid: start,
      solvedLetters: letters.join(''),
      solution: { across, down },
      inverseMoves,
    };
  }
  throw new Error(`could not build plate ${number} after 60 tries`);
}

// A whole edition: five plates from one seed, in ramp order.
export function makeEdition(seed) {
  const rng = mulberry32(seed);
  const plates = PLATE_PLAN.map((plan, i) => makePlate(rng, plan, i + 1));
  return { seed, plates, totalPar: plates.reduce((sum, p) => sum + p.par, 0) };
}

// Replays a plate's inverse moves on a fresh copy of its start tray and
// returns the tray: used by the self-check to prove every plate is solvable
// inside Par, and by the screenshot stager to reach the solved state.
export function solvePlate(plate) {
  const grid = cloneGrid(plate.startGrid);
  for (const move of plate.inverseMoves) applyMove(grid, move);
  return grid;
}
