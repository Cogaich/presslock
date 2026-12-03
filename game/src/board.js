// PRESSLOCK board: the 5x5 letter tray as plain data. The board module is the
// only truth about the tray; the renderer replays what it says, and the
// generator scrambles it with the same shifts the player can make, so every
// plate is solvable by construction. A tile is one letter with a stable id
// (so the renderer can animate it) and an optional brass pin.
export const SIZE = 5;
export const RAIL = 2;

// Small deterministic RNG (mulberry32): one seed reproduces one edition, so a
// screenshot seed always stages the same plate and a shared seed replays.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Build a tray from 25 letters (row-major) plus a set of pinned cell keys
// like "1,3". Tile ids stay fixed for the life of the plate.
export function freshGrid(letters, pinKeys = new Set()) {
  const grid = [];
  for (let r = 0; r < SIZE; r += 1) {
    const row = [];
    for (let c = 0; c < SIZE; c += 1) {
      const i = r * SIZE + c;
      row.push({ id: `t${i}`, ch: letters[i], pin: pinKeys.has(`${r},${c}`) });
    }
    grid.push(row);
  }
  return grid;
}

// Deep copy of a tray: fresh tile objects, same letters, pins and ids.
export function cloneGrid(grid) {
  return grid.map((row) => row.map((t) => ({ id: t.id, ch: t.ch, pin: t.pin })));
}

// The tray as plain letters, row-major, for hashing, tests and the solver.
export function gridLetters(grid) {
  return grid.flat().map((t) => t.ch);
}

// A tray's letters as one string; two trays match exactly when this matches.
export function gridKey(grid) {
  return gridLetters(grid).join('');
}

// Slide one row by one cell. dir +1 moves tiles right, -1 moves them left.
// Pinned tiles stay bolted: the free tiles cycle among the free columns, so a
// pinned row still slides — it just slides around its rivet. Wraps around.
export function shiftRow(grid, row, dir) {
  const free = [];
  for (let c = 0; c < SIZE; c += 1) {
    if (!grid[row][c].pin) free.push(c);
  }
  if (free.length < 2) return false;
  const tiles = free.map((c) => grid[row][c]);
  const step = dir > 0 ? 1 : free.length - 1;
  for (let k = 0; k < free.length; k += 1) {
    grid[row][free[k]] = tiles[(k - step + free.length * 2) % free.length];
  }
  return true;
}

// Slide one column by one cell. dir +1 moves tiles down, -1 moves them up.
// Same pin rule as shiftRow: pinned tiles hold, free tiles cycle past them.
export function shiftCol(grid, col, dir) {
  const free = [];
  for (let r = 0; r < SIZE; r += 1) {
    if (!grid[r][col].pin) free.push(r);
  }
  if (free.length < 2) return false;
  const tiles = free.map((r) => grid[r][col]);
  const step = dir > 0 ? 1 : free.length - 1;
  for (let k = 0; k < free.length; k += 1) {
    grid[free[k]][col] = tiles[(k - step + free.length * 2) % free.length];
  }
  return true;
}

// One move in the shape the history, the hint and the generator all share.
export function applyMove(grid, move) {
  if (move.axis === 'row') return shiftRow(grid, move.index, move.dir);
  return shiftCol(grid, move.index, move.dir);
}

// The opposite of a move: same line, opposite direction. Every shift in this
// game has one, which is what makes the generator's plates solvable.
export function inverseMove(move) {
  return { axis: move.axis, index: move.index, dir: -move.dir };
}

// Whether any tile on a move's line is pinned — the session uses this to
// play the pin rattle alongside the slide clack.
export function lineHasPin(grid, move) {
  if (move.axis === 'row') return grid[move.index].some((t) => t.pin);
  return grid.some((row) => row[move.index].pin);
}

// The word on a brass rail: 'across' reads row 3, 'down' reads column 3.
// Both rails cross at the centre Keystone cell, grid[2][2].
export function railWord(grid, which) {
  if (which === 'down') {
    let word = '';
    for (let r = 0; r < SIZE; r += 1) word += grid[r][RAIL].ch;
    return word;
  }
  let word = '';
  for (let c = 0; c < SIZE; c += 1) word += grid[RAIL][c].ch;
  return word;
}

// Where a letter sits, first match in reading order — the hint's raw material.
export function findLetter(grid, letter) {
  for (let r = 0; r < SIZE; r += 1) {
    for (let c = 0; c < SIZE; c += 1) {
      if (grid[r][c].ch === letter) return { row: r, col: c };
    }
  }
  return null;
}
