// PRESSLOCK validation: what the rails read, whether they are words, how
// each stamped plate is sealed, and the one-step hint. The dictionary is the
// judge, not a hidden word list — any pair of valid words stamps the plate.
import { WORD_SET } from './dictionary.js';
import { RAIL, SIZE, railWord } from './board.js';

// Both rails, spelled out, with a verdict each. Emerald means valid; anything
// else is charcoal "Not a word yet" — never a per-letter colour clue, so the
// game never reads like a Wordle clone.
export function checkRails(grid) {
  const across = railWord(grid, 'across');
  const down = railWord(grid, 'down');
  const acrossValid = WORD_SET.has(across);
  const downValid = WORD_SET.has(down);
  return {
    across: { word: across, valid: acrossValid },
    down: { word: down, valid: downValid },
    both: acrossValid && downValid,
  };
}

// The wax seal on a finished Broadsheet, from total moves against total Par.
export function sealFor(totalMoves, totalPar) {
  if (totalMoves <= totalPar) return 'GOLD';
  if (totalMoves <= totalPar + 6) return 'COPPER';
  return 'IRON';
}

// The seal of ONE stamped plate, from that plate's moves against its own
// Par — the per-plate cousin of sealFor. Stamped exactly on Par earns GOLD,
// one move over earns COPPER, anything slower earns IRON. The +1 COPPER
// band mirrors the edition seal's +6 spread over five plates. This is the
// only new rule in v2 and it only reads moves and Par; it never touches
// solving, the dictionary, or the generator.
export function plateSeal(moves, par) {
  if (moves <= par) return 'GOLD';
  if (moves <= par + 1) return 'COPPER';
  return 'IRON';
}

// Points one stamped plate is worth, from its seal. The edition score is
// the sum across the five plates, so a clean run is worth 500.
export const SEAL_POINTS = { GOLD: 100, COPPER: 60, IRON: 30 };
export function scoreForSeal(seal) {
  return SEAL_POINTS[seal] ?? 0;
}

// A nudge, never a spoiler: find the first rail cell that does not yet match
// the solved cross, locate that letter somewhere on the same row or column,
// and name the slide that brings it home. Returns null when the cross is
// already solved (the hint button then just says so).
export function hintFor(plate, grid) {
  const solved = plate.solvedLetters;
  const targets = [];
  for (let c = 0; c < SIZE; c += 1) targets.push({ row: RAIL, col: c });
  for (let r = 0; r < SIZE; r += 1) {
    if (r !== RAIL) targets.push({ row: r, col: RAIL });
  }
  for (const t of targets) {
    const want = solved[t.row * SIZE + t.col];
    if (grid[t.row][t.col].ch === want) continue;
    // The wanted letter may already sit on this row: slide the row to fetch it.
    for (let c = 0; c < SIZE; c += 1) {
      if (grid[t.row][c].ch === want && c !== t.col) {
        const dir = c < t.col ? 1 : -1;
        const way = dir > 0 ? 'right' : 'left';
        return {
          text: `The ${want} belongs on the across rail — slide row ${t.row + 1} ${way}.`,
          axis: 'row',
          index: t.row,
          dir,
        };
      }
    }
    // Or on this column: slide the column to fetch it.
    for (let r = 0; r < SIZE; r += 1) {
      if (grid[r][t.col].ch === want && r !== t.row) {
        const dir = r < t.row ? 1 : -1;
        const way = dir > 0 ? 'down' : 'up';
        return {
          text: `The ${want} belongs on the down rail — slide column ${t.col + 1} ${way}.`,
          axis: 'col',
          index: t.col,
          dir,
        };
      }
    }
    // The letter is off both lines: point at the Keystone instead.
    return {
      text: `The ${want} is hiding off the rails — slide row 3 or column 3 to stir the Keystone line.`,
      axis: 'row',
      index: RAIL,
      dir: 1,
    };
  }
  return null;
}
