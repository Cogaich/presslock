// PRESSLOCK screenshot scenes, behind ?shot=<name>&seed=<n>. Each scene plays
// the real rules forward from a fresh edition — no mocked boards, no editor
// states — so every screenshot is what a short game really looks like, and the
// same seed always stages the same frame. The main loop sets
// window.__shotReady once the scene has painted and settled.
import { applyMove } from './board.js';
import { checkRails } from './validator.js';

// Apply inverse moves until exactly one rail reads valid: a mid-solve frame
// where the player is one move from the dual lock.
function stageMidSolve(session) {
  const plate = session.plate;
  const total = plate.inverseMoves.length;
  for (let keep = 1; keep <= total; keep += 1) {
    const grid = session.freshPlateGrid();
    for (let k = 0; k < total - keep; k += 1) applyMove(grid, plate.inverseMoves[k]);
    const check = checkRails(grid);
    const validCount = (check.across.valid ? 1 : 0) + (check.down.valid ? 1 : 0);
    if (validCount === 1) {
      session.loadGrid(grid, total - keep);
      return;
    }
  }
  // Fallback: one move short of solved, whatever the rails read.
  const grid = session.freshPlateGrid();
  for (let k = 0; k < total - 1; k += 1) applyMove(grid, plate.inverseMoves[k]);
  session.loadGrid(grid, total - 1);
}

// The cover: plate 4 (pins visible) solved outright — both rails emerald, the
// gold Keystone lit, the STAMP lever pulsing. Twist, feedback and payoff in
// one frame.
function stageDualLock(session) {
  session.jumpToPlate(3);
  const plate = session.plate;
  const grid = session.freshPlateGrid();
  for (const move of plate.inverseMoves) applyMove(grid, move);
  session.loadGrid(grid, plate.inverseMoves.length);
}

// The end of a run: play every plate to its solution and stamp it, so the
// Broadsheet shows a genuinely completed edition.
function stageBroadsheet(session) {
  for (let p = 0; p < 5; p += 1) {
    session.jumpToPlate(p);
    const plate = session.plate;
    const grid = session.freshPlateGrid();
    for (const move of plate.inverseMoves) applyMove(grid, move);
    session.loadGrid(grid, plate.inverseMoves.length);
    session.stamp({ silent: true });
  }
}

export function stageShot(name, session) {
  // Recorded on the window so a screenshot script can confirm which scene it
  // captured, without reading the URL back.
  window.__shotName = name;
  if (name === 'dual') {
    stageDualLock(session);
    return 'dual-lock';
  }
  if (name === 'mid') {
    session.jumpToPlate(1);
    stageMidSolve(session);
    return 'mid-solve';
  }
  if (name === 'broadsheet') {
    stageBroadsheet(session);
    return 'broadsheet';
  }
  // 'rules' and anything else: plate 1, fresh, untouched — the game as a new
  // player first meets it, rule strip and all.
  session.jumpToPlate(0);
  return 'rules';
}
