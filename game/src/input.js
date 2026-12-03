// PRESSLOCK input: one named action per player intent, three ways to reach it.
// Drag a tile (pointer), click a brass arrow (mouse), or focus a tile and use
// the arrow keys (keyboard). Space stamps, Z undoes, R resets the plate, H
// asks for a hint. No chords, no hidden gestures: every control is also a
// visible button, so the game is fully playable by mouse alone or keys alone.
export function attachInput(hooks) {
  const { tray, onShift, onStamp, onUndo, onReset, onHint } = hooks;
  const doc = tray.ownerDocument;

  // Drag-to-slide: press a tile, pull past 26 px, and its row or column
  // slides once in the pull direction. The gesture ends on release.
  let drag = null;
  tray.addEventListener('pointerdown', (ev) => {
    const tile = ev.target.closest('.tile');
    if (!tile) return;
    drag = {
      row: Number(tile.dataset.row),
      col: Number(tile.dataset.col),
      x: ev.clientX,
      y: ev.clientY,
      fired: false,
    };
    tray.setPointerCapture(ev.pointerId);
  });
  tray.addEventListener('pointermove', (ev) => {
    if (!drag || drag.fired) return;
    const dx = ev.clientX - drag.x;
    const dy = ev.clientY - drag.y;
    if (Math.abs(dx) > 26 && Math.abs(dx) >= Math.abs(dy)) {
      drag.fired = true;
      onShift({ axis: 'row', index: drag.row, dir: dx > 0 ? 1 : -1 });
    } else if (Math.abs(dy) > 26 && Math.abs(dy) > Math.abs(dx)) {
      drag.fired = true;
      onShift({ axis: 'col', index: drag.col, dir: dy > 0 ? 1 : -1 });
    }
  });
  const endDrag = () => {
    drag = null;
  };
  tray.addEventListener('pointerup', endDrag);
  tray.addEventListener('pointercancel', endDrag);

  // Keyboard, two layers: a focused tile's arrows slide its own row/column,
  // and the global shortcuts work anywhere on the page.
  doc.addEventListener('keydown', (ev) => {
    const tile = ev.target.closest ? ev.target.closest('.tile') : null;
    if (tile && ev.key.startsWith('Arrow')) {
      const row = Number(tile.dataset.row);
      const col = Number(tile.dataset.col);
      ev.preventDefault();
      if (ev.key === 'ArrowLeft') onShift({ axis: 'row', index: row, dir: -1 });
      if (ev.key === 'ArrowRight') onShift({ axis: 'row', index: row, dir: 1 });
      if (ev.key === 'ArrowUp') onShift({ axis: 'col', index: col, dir: -1 });
      if (ev.key === 'ArrowDown') onShift({ axis: 'col', index: col, dir: 1 });
      return;
    }
    if (ev.key === ' ' && !tile) {
      // Space stamps unless focus sits on a button that owns the press.
      const tag = ev.target && ev.target.tagName;
      if (tag !== 'BUTTON') {
        ev.preventDefault();
        onStamp();
      }
      return;
    }
    if (ev.key === ' ' && tile) {
      ev.preventDefault();
      onStamp();
      return;
    }
    const key = ev.key.toLowerCase();
    if (key === 'z') onUndo();
    else if (key === 'r') onReset();
    else if (key === 'h') onHint();
    else if (ev.key === 'Escape') {
      const hintLine = doc.getElementById('hintLine');
      if (hintLine) hintLine.textContent = 'Stuck? Hint nudges one letter home — it never spoils the cross.';
    }
  });
}
