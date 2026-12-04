// PRESSLOCK session: bootstrap, plate progression and orchestration. The
// session owns the edition, the current tray, the move count, the cumulative
// score, the undo history and the stamped crosses; the board module owns the
// tray math, the renderer owns the paint, and input owns the gestures.
// ?seed=N fixes the edition. ?shot=dual|rules|mid|broadsheet stages that
// scene instead of a fresh game and sets window.__shotReady once it has
// painted and settled.
import { cloneGrid, applyMove, gridKey, lineHasPin } from './board.js';
import { makeEdition } from './puzzles.js';
import { checkRails, sealFor, plateSeal, scoreForSeal, hintFor } from './validator.js';
import { createRenderer } from './renderer.js';
import { attachInput } from './input.js';
import { createAudio } from './audio.js';
import { stageShot } from './shots.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const audio = createAudio();
const renderer = createRenderer(document);
const stage = document.getElementById('stage');

// The fixed 1280x720 stage scales to fit any window; at exactly 1280x720 it
// is 1:1, which is how the screenshots are taken.
function fitStage() {
  const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
  stage.style.transform = `scale(${scale})`;
}
window.addEventListener('resize', fitStage);
fitStage();

const session = {
  edition: null,
  plateIndex: 0,
  grid: null,
  moves: 0,
  undoStack: [],
  stamped: [null, null, null, null, null],
  totalMoves: 0,
  // Cumulative edition score: each stamped plate adds its seal's points
  // (GOLD 100 / COPPER 60 / IRON 30). It only ever grows in stamp().
  score: 0,
  seal: null,
  prevCheck: null,

  get plate() {
    return this.edition.plates[this.plateIndex];
  },

  freshPlateGrid() {
    return cloneGrid(this.plate.startGrid);
  },

  loadGrid(grid, moves) {
    this.grid = grid;
    this.moves = moves;
    this.undoStack = [];
    this.prevCheck = checkRails(grid);
    renderer.buildTray(grid, () => {});
    this.refresh();
  },

  jumpToPlate(index) {
    this.plateIndex = index;
    this.loadGrid(this.freshPlateGrid(), 0);
    renderer.setHint('');
  },

  refresh() {
    const check = checkRails(this.grid);
    renderer.paintTray(this.grid);
    renderer.renderRails(check);
    renderer.renderHud(this);
    this.prevCheck = check;
  },

  shift(move) {
    const before = gridKey(this.grid);
    const pinned = lineHasPin(this.grid, move);
    this.undoStack.push({ grid: cloneGrid(this.grid), moves: this.moves });
    if (!applyMove(this.grid, move)) {
      this.undoStack.pop();
      audio.pinTick();
      renderer.toast('That line is bolted down — try another row or column.', 'warn');
      return;
    }
    if (gridKey(this.grid) === before) {
      this.undoStack.pop();
      return;
    }
    this.moves += 1;
    audio.slide();
    if (pinned) audio.pinTick();
    const check = checkRails(this.grid);
    if (check.both && !this.prevCheck.both) {
      audio.dualLock();
      renderer.toast('Dual lock! Both rails read valid — stamp the plate.', 'good');
      renderer.announce('Both rails valid. Press Space or Stamp Plate.');
    } else if (check.across.valid && !this.prevCheck.across.valid) {
      audio.valid();
      renderer.toast(`ACROSS reads ${check.across.word} — valid! Now forge the DOWN rail.`, 'good');
    } else if (check.down.valid && !this.prevCheck.down.valid) {
      audio.valid();
      renderer.toast(`DOWN reads ${check.down.word} — valid! Now forge the ACROSS rail.`, 'good');
    }
    this.refresh();
  },

  stamp(options = {}) {
    const check = checkRails(this.grid);
    if (!check.both) {
      if (!options.silent) {
        audio.denied();
        renderer.shakeTray();
        const missing = [];
        if (!check.across.valid) missing.push(`ACROSS reads “${check.across.word}” — not a word yet`);
        if (!check.down.valid) missing.push(`DOWN reads “${check.down.word}” — not a word yet`);
        renderer.toast(`${missing.join(' · ')}. Keep sliding.`, 'warn');
      }
      return false;
    }
    audio.press();
    renderer.pressTray();
    // The plate's seal — and its points — come from how it was stamped:
    // on Par is GOLD (100), one over is COPPER (60), slower is IRON (30).
    // The score only ever grows here, one stamped plate at a time.
    const seal = plateSeal(this.moves, this.plate.par);
    const points = scoreForSeal(seal);
    this.stamped[this.plateIndex] = {
      across: check.across.word,
      down: check.down.word,
      moves: this.moves,
      seal,
      points,
    };
    this.score += points;
    this.totalMoves += this.moves;
    if (this.plateIndex === 4) {
      this.seal = sealFor(this.totalMoves, this.edition.totalPar);
      renderer.showBroadsheet(this);
      renderer.announce(`Edition complete. ${this.seal} wax seal. ${this.totalMoves} moves against par ${this.edition.totalPar}. Final score ${this.score}.`);
      if (!options.silent) renderer.toast('Edition printed! Your Broadsheet is ready.', 'good');
      this.refresh();
      return true;
    }
    if (!options.silent) {
      renderer.toast(`Plate ${this.plate.number} stamped — ${check.across.word} ✕ ${check.down.word}! +${points} points.`, 'good');
    }
    this.jumpToPlate(this.plateIndex + 1);
    return true;
  },

  undo() {
    const snap = this.undoStack.pop();
    if (!snap) {
      renderer.toast('Nothing to undo yet.', 'warn');
      return;
    }
    this.grid = snap.grid;
    this.moves = snap.moves;
    audio.slide();
    this.refresh();
  },

  resetPlate() {
    this.loadGrid(this.freshPlateGrid(), 0);
    renderer.setHint('');
    renderer.toast(`Plate ${this.plate.number} reset to its opening tray.`, '');
  },

  hint() {
    const found = hintFor(this.plate, this.grid);
    if (!found) {
      renderer.setHint('Both rails already read valid — stamp the plate!');
      return;
    }
    renderer.setHint(found.text);
    renderer.announce(found.text);
    const btn = document.querySelector(`.arrow[data-axis="${found.axis}"][data-index="${found.index}"][data-dir="${found.dir}"]`);
    if (btn) {
      btn.classList.remove('flash');
      void btn.offsetWidth;
      btn.classList.add('flash');
    }
  },

  newEdition(nextSeed) {
    this.edition = makeEdition(nextSeed);
    this.plateIndex = 0;
    this.stamped = [null, null, null, null, null];
    this.totalMoves = 0;
    this.score = 0;
    this.seal = null;
    renderer.hideBroadsheet();
    this.loadGrid(this.freshPlateGrid(), 0);
    renderer.setHint('');
  },
};

session.edition = makeEdition(seed);
renderer.buildArrows((move) => session.shift(move));
attachInput({
  tray: document.getElementById('tray'),
  onShift: (move) => session.shift(move),
  onStamp: () => session.stamp(),
  onUndo: () => session.undo(),
  onReset: () => session.resetPlate(),
  onHint: () => session.hint(),
});

document.getElementById('stampBtn').addEventListener('click', () => session.stamp());
document.getElementById('undoBtn').addEventListener('click', () => session.undo());
document.getElementById('resetBtn').addEventListener('click', () => session.resetPlate());
document.getElementById('hintBtn').addEventListener('click', () => session.hint());
document.getElementById('againBtn').addEventListener('click', () => {
  session.newEdition(Math.floor(Math.random() * 4294967296));
});
document.getElementById('soundBtn').addEventListener('click', (ev) => {
  const muted = audio.toggleMute();
  ev.currentTarget.textContent = muted ? '🔇 Sound off' : '🔊 Sound on';
  ev.currentTarget.setAttribute('aria-pressed', String(!muted));
});
document.addEventListener('pointerdown', () => audio.unlock(), { once: true });
document.addEventListener('keydown', () => audio.unlock(), { once: true });

// First paint, then either the staged screenshot scene or a fresh game.
session.jumpToPlate(0);
if (shot) {
  stageShot(shot, session);
  session.refresh();
  requestAnimationFrame(() => {
    setTimeout(() => {
      window.__shotReady = true;
    }, 400);
  });
} else {
  requestAnimationFrame(() => {
    window.__shotReady = true;
  });
}
