// PRESSLOCK renderer: the tray, the rails, the poster HUD and the Broadsheet,
// all as DOM. Tiles are absolutely positioned by their tray cell and glide on
// left/top, so a slide reads as a slide; the tile that wraps around the edge
// fades instead of sweeping across the whole row. Nothing here owns game
// rules — it only paints what the session says.
import { SIZE, RAIL } from './board.js';

const CELL = 92;
const TILE = 88;

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined) node.textContent = text;
  return node;
}

function wordSpans(word) {
  const frag = document.createDocumentFragment();
  for (const ch of word) {
    const s = el('span', 'rail-letter', ch);
    frag.appendChild(s);
  }
  return frag;
}

export function createRenderer(doc) {
  const tray = doc.getElementById('tray');
  const arrows = doc.getElementById('arrows');
  const acrossWord = doc.getElementById('acrossWord');
  const acrossState = doc.getElementById('acrossState');
  const downWord = doc.getElementById('downWord');
  const downState = doc.getElementById('downState');
  const plateLabel = doc.getElementById('plateLabel');
  const scoreLabel = doc.getElementById('scoreLabel');
  const movesLabel = doc.getElementById('movesLabel');
  const plateList = doc.getElementById('plateList');
  const toastBox = doc.getElementById('toast');
  const stampBtn = doc.getElementById('stampBtn');
  const stampLabel = stampBtn.querySelector('.stamp-label');
  const hintLine = doc.getElementById('hintLine');
  const sheet = doc.getElementById('broadsheet');
  const sheetCrosses = doc.getElementById('sheetCrosses');
  const sheetTotal = doc.getElementById('sheetTotal');
  const sheetSeal = doc.getElementById('sheetSeal');
  const sheetScore = doc.getElementById('sheetScore');
  const status = doc.getElementById('status');

  const tiles = new Map();
  const lastPos = new Map();
  let toastTimer = 0;

  function cellLeft(c) {
    return 2 + c * CELL;
  }
  function cellTop(r) {
    return 2 + r * CELL;
  }

  // Arrow buttons ringing the tray: left/right of every row, above/below
  // every column. Each carries its move in data attributes; input.js reads it.
  // The arrows live in #arrows (the tray-wrap), but the tile cells are
  // measured from the tray's padding box, and the tray is centred in the
  // wrap — so the tray's offset inside the wrap is added to every arrow.
  // The offset is read from live layout sizes (clientWidth/offsetWidth are
  // local layout px, so the fit scale in main.js can never skew it), and
  // every arrow gets BOTH coordinates set explicitly, parked 8 px clear of
  // the tray's walnut edge and centred on the row or column it shifts.
  // (Before this fix the arrows used tray-relative cells in wrap coordinates
  // — top arrows sat 102 px left of their columns, side arrows 54 px above
  // their rows — and each pair overlapped, hiding half of them. The column
  // glyphs were swapped too: top showed ▼, bottom ▲. Now top is ▲, bottom ▼,
  // left ◀, right ▶, each pointing the way its line shifts.)
  function buildArrows(onShift) {
    arrows.innerHTML = '';
    const ox = (arrows.clientWidth - tray.offsetWidth) / 2 + 4;
    const oy = (arrows.clientHeight - tray.offsetHeight) / 2 + 4;
    const boxLeft = ox - 4;
    const boxTop = oy - 4;
    const GAP = 8;
    const ARROW = 36;
    for (let r = 0; r < SIZE; r += 1) {
      for (const [side, dir] of [['left', -1], ['right', 1]]) {
        const b = el('button', `arrow arrow-${side}`, dir > 0 ? '▶' : '◀');
        b.type = 'button';
        b.dataset.axis = 'row';
        b.dataset.index = String(r);
        b.dataset.dir = String(dir);
        b.setAttribute('aria-label', `Slide row ${r + 1} ${dir > 0 ? 'right' : 'left'}`);
        b.style.top = `${oy + cellTop(r) + 26}px`;
        b.style.left = side === 'left'
          ? `${boxLeft - GAP - ARROW}px`
          : `${boxLeft + tray.offsetWidth + GAP}px`;
        b.addEventListener('click', () => onShift({ axis: 'row', index: r, dir }));
        arrows.appendChild(b);
      }
    }
    for (let c = 0; c < SIZE; c += 1) {
      for (const [side, dir] of [['top', -1], ['bottom', 1]]) {
        const b = el('button', `arrow arrow-${side}`, dir > 0 ? '▼' : '▲');
        b.type = 'button';
        b.dataset.axis = 'col';
        b.dataset.index = String(c);
        b.dataset.dir = String(dir);
        b.setAttribute('aria-label', `Slide column ${c + 1} ${dir > 0 ? 'down' : 'up'}`);
        b.style.left = `${ox + cellLeft(c) + 26}px`;
        b.style.top = side === 'top'
          ? `${boxTop - GAP - ARROW}px`
          : `${boxTop + tray.offsetHeight + GAP}px`;
        b.addEventListener('click', () => onShift({ axis: 'col', index: c, dir }));
        arrows.appendChild(b);
      }
    }
  }

  // (Re)build the tile divs for a fresh plate. Tiles are <button>s so the
  // keyboard can focus a cell and slide its row or column with the arrows.
  // Two burnished-brass tracks run underneath the tiles first, framing the
  // rail row and the rail column as one continuous cross — the target rails
  // read instantly from plate 1, before any word is valid.
  function buildTray(grid, onTileKey) {
    tray.innerHTML = '';
    tiles.clear();
    lastPos.clear();
    const rowTrack = el('div', 'rail-track rail-track-row');
    rowTrack.style.left = '0px';
    rowTrack.style.top = `${cellTop(RAIL) - 3}px`;
    // 460 px is #tray's fixed size in style.css; the band spans it edge to edge.
    rowTrack.style.width = '460px';
    rowTrack.style.height = `${TILE + 6}px`;
    tray.appendChild(rowTrack);
    const colTrack = el('div', 'rail-track rail-track-col');
    colTrack.style.left = `${cellLeft(RAIL) - 3}px`;
    colTrack.style.top = '0px';
    colTrack.style.width = `${TILE + 6}px`;
    colTrack.style.height = '460px';
    tray.appendChild(colTrack);
    for (let r = 0; r < SIZE; r += 1) {
      for (let c = 0; c < SIZE; c += 1) {
        const t = grid[r][c];
        const node = el('button', 'tile', t.ch);
        node.type = 'button';
        node.dataset.id = t.id;
        node.dataset.row = String(r);
        node.dataset.col = String(c);
        node.setAttribute('aria-label', `Tile ${t.ch}, row ${r + 1}, column ${c + 1}${t.pin ? ', pinned' : ''}`);
        if (t.pin) {
          // Four brass rivets, one in each corner, so a bolted tile reads as
          // bolted even at thumbnail size — one small rivet did not.
          for (const corner of ['tl', 'tr', 'bl', 'br']) {
            const rivet = el('span', `rivet rivet-${corner}`);
            rivet.title = 'Pinned — stays bolted';
            node.appendChild(rivet);
          }
        }
        node.addEventListener('keydown', (ev) => onTileKey(ev, r, c));
        tray.appendChild(node);
        tiles.set(t.id, node);
        lastPos.set(t.id, { row: r, col: c });
      }
    }
    paintTray(grid);
  }

  // Move every tile div to its cell. A tile that jumped more than one cell
  // wrapped around the edge: fade it instead of letting it sweep the row.
  function paintTray(grid) {
    for (let r = 0; r < SIZE; r += 1) {
      for (let c = 0; c < SIZE; c += 1) {
        const t = grid[r][c];
        const node = tiles.get(t.id);
        if (!node) continue;
        const prev = lastPos.get(t.id) || { row: r, col: c };
        const jumped = Math.abs(prev.row - r) > 1 || Math.abs(prev.col - c) > 1;
        node.classList.toggle('warp', jumped);
        node.style.left = `${cellLeft(c)}px`;
        node.style.top = `${cellTop(r)}px`;
        node.classList.toggle('rail-row', r === RAIL);
        node.classList.toggle('rail-col', c === RAIL);
        node.classList.toggle('keystone', r === RAIL && c === RAIL);
        node.classList.toggle('pinned', t.pin);
        node.dataset.row = String(r);
        node.dataset.col = String(c);
        lastPos.set(t.id, { row: r, col: c });
      }
    }
    // The warp fade is one frame long: clear it after the paint lands.
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        for (const node of tiles.values()) node.classList.remove('warp');
      });
    });
  }

  // The rail readouts, and the stamp lever's two honest states: muted and
  // asking for both rails until the cross is forged, gleaming gold with its
  // Space badge once both rails read valid. The lever stays clickable when
  // locked — pressing it then explains what is missing, as before.
  function renderRails(check) {
    acrossWord.innerHTML = '';
    acrossWord.appendChild(wordSpans(check.across.word));
    downWord.innerHTML = '';
    downWord.appendChild(wordSpans(check.down.word));
    acrossState.textContent = check.across.valid ? 'VALID ✓' : 'Not a word yet';
    acrossState.className = `rail-state${check.across.valid ? ' valid' : ''}`;
    downState.textContent = check.down.valid ? 'VALID ✓' : 'Not a word yet';
    downState.className = `rail-state${check.down.valid ? ' valid' : ''}`;
    tray.classList.toggle('across-valid', check.across.valid);
    tray.classList.toggle('down-valid', check.down.valid);
    tray.classList.toggle('dual-lock', check.both);
    if (check.both) {
      stampBtn.classList.remove('locked');
      stampBtn.classList.add('ready');
      stampLabel.textContent = '⬇ STAMP PLATE';
    } else {
      stampBtn.classList.add('locked');
      stampBtn.classList.remove('ready');
      stampLabel.textContent = '🔒 LOCK BOTH RAILS';
    }
    stampBtn.disabled = false;
  }

  function renderHud(session) {
    const plate = session.plate;
    plateLabel.textContent = `PLATE ${plate.number} / 5`;
    scoreLabel.textContent = `SCORE ${session.score}`;
    movesLabel.textContent = `Moves ${session.moves} • Par ${plate.par}`;
    plateList.innerHTML = '';
    session.edition.plates.forEach((p, i) => {
      const done = session.stamped[i];
      const li = el('li', `plate-row${i === session.plateIndex ? ' current' : ''}${done ? ' done' : ''}`);
      if (i === session.plateIndex) li.setAttribute('aria-current', 'true');
      const name = el('span', 'plate-name', `Plate ${p.number}`);
      const info = el('span', 'plate-info', done ? `${done.across} ✕ ${done.down} · ${done.moves} moves · +${done.points}` : `Par ${p.par}${p.pins ? ` · ${p.pins} pin${p.pins > 1 ? 's' : ''}` : ''}`);
      li.appendChild(name);
      li.appendChild(info);
      plateList.appendChild(li);
    });
  }

  function toast(message, kind = '') {
    toastBox.textContent = message;
    toastBox.className = `toast show ${kind}`;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastBox.classList.remove('show');
    }, 3400);
  }

  function announce(message) {
    status.textContent = message;
  }

  function shakeTray() {
    tray.classList.remove('shake');
    void tray.offsetWidth;
    tray.classList.add('shake');
  }

  function pressTray() {
    tray.classList.remove('pressing');
    void tray.offsetWidth;
    tray.classList.add('pressing');
  }

  // An empty hint restores the default nudge text instead of blanking the box.
  const HINT_DEFAULT = 'Stuck? Hint nudges one letter home — it never spoils the cross.';
  function setHint(text) {
    hintLine.textContent = text || HINT_DEFAULT;
  }

  // The finished Broadsheet: all five stamped crosses as little brass
  // crosses, the total against Par, the wax seal the run earned, and the
  // final score the edition was worth.
  function showBroadsheet(session) {
    sheetCrosses.innerHTML = '';
    session.stamped.forEach((done, i) => {
      const cross = el('div', 'mini-cross');
      const label = el('div', 'mini-label', `PLATE ${i + 1} · ${done.moves} MOVES`);
      const grid = el('div', 'mini-grid');
      for (let r = 0; r < SIZE; r += 1) {
        for (let c = 0; c < SIZE; c += 1) {
          const cell = el('span', 'mini-cell');
          if (r === RAIL) cell.textContent = done.across[c];
          else if (c === RAIL) cell.textContent = done.down[r];
          if (r === RAIL || c === RAIL) cell.classList.add('inked');
          if (r === RAIL && c === RAIL) cell.classList.add('key');
          grid.appendChild(cell);
        }
      }
      cross.appendChild(label);
      cross.appendChild(grid);
      sheetCrosses.appendChild(cross);
    });
    const seal = session.seal;
    sheetTotal.textContent = `Total ${session.totalMoves} moves · Par ${session.edition.totalPar}`;
    sheetSeal.textContent = seal === 'GOLD' ? '★ GOLD WAX SEAL ★' : seal === 'COPPER' ? '★ COPPER WAX SEAL ★' : '★ IRON WAX SEAL ★';
    sheetSeal.className = `sheet-seal ${seal.toLowerCase()}`;
    sheetScore.textContent = `★ FINAL SCORE ${session.score} ★`;
    sheet.classList.add('open');
    sheet.setAttribute('aria-hidden', 'false');
  }

  function hideBroadsheet() {
    sheet.classList.remove('open');
    sheet.setAttribute('aria-hidden', 'true');
  }

  return {
    buildArrows,
    buildTray,
    paintTray,
    renderRails,
    renderHud,
    toast,
    announce,
    shakeTray,
    pressTray,
    setHint,
    showBroadsheet,
    hideBroadsheet,
  };
}
