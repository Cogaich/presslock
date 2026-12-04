// PRESSLOCK screenshot scenes, behind ?shot=<name>&seed=<n>. Each scene plays
// the real rules forward from a fresh edition — no mocked boards, no editor
// states — so every screenshot is what a short game really looks like, and
// the same seed always stages the same frame. The main loop sets
// window.__shotReady once the scene has painted and settled.
import { applyMove } from './board.js';
import { checkRails } from './validator.js';

// Solve one plate outright and stamp it, silently: the building block every
// staged scene uses for the plates that must already be finished when the
// frame is taken. Stamping records the cross, the moves, the seal and the
// points, so the ledger and the cumulative score read as a real run.
function solveAndStamp(session, index) {
  session.jumpToPlate(index);
  const plate = session.plate;
  const grid = session.freshPlateGrid();
  for (const move of plate.inverseMoves) applyMove(grid, move);
  session.loadGrid(grid, plate.inverseMoves.length);
  session.stamp({ silent: true });
}

// Apply inverse moves until exactly one rail reads valid: a mid-solve frame
// where the player is one move from the dual lock.
function stageMidSolve(session) {
  // Plate 1 is already stamped when this frame is taken, so the score and
  // the ledger show a run in progress rather than a cold start. Stamping
  // plate 1 already advanced the session to plate 2, fresh.
  solveAndStamp(session, 0);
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

// The cover: plates 1–3 already stamped, plate 4 (pins visible) solved
// outright — both rails emerald, the gold Keystone lit, the STAMP lever
// ready. Twist, feedback, progress and payoff in one frame.
function stageDualLock(session) {
  solveAndStamp(session, 0);
  solveAndStamp(session, 1);
  solveAndStamp(session, 2);
  // Stamping plate 3 already advanced the session to plate 4, fresh.
  const plate = session.plate;
  const grid = session.freshPlateGrid();
  for (const move of plate.inverseMoves) applyMove(grid, move);
  session.loadGrid(grid, plate.inverseMoves.length);
}

// The end of a run: play every plate to its solution and stamp it, so the
// Broadsheet shows a genuinely completed edition.
function stageBroadsheet(session) {
  for (let p = 0; p < 5; p += 1) solveAndStamp(session, p);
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
