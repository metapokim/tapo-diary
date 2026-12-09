/* TAPO's diary — app logic */
(function () {
  'use strict';

  /* =========================================================
     constants & helpers
     ========================================================= */
  const PAGE_W = 640, PAGE_H = 900, SPREAD_W = 1280, SPREAD_H = 900;

  const FONTS = {
    sans: '-apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", "Pretendard", "Malgun Gothic", "Noto Sans KR", sans-serif',
    serif: '"AppleMyungjo", "Nanum Myeongjo", "Noto Serif KR", Georgia, serif',
    hand: '"Nanum Pen Script", "Nanum Pen", "Apple SD Gothic Neo", cursive'
  };
  const FONT_LABEL = { sans: '고딕', serif: '명조', hand: '손글씨' };
  const SWATCHES = ['#3B3733', '#33415C', '#5B4A3F', '#A8503F', '#C2708A', '#7D8F6B'];

  const $ = s => document.querySelector(s);
  let booted = false;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const uid = p => (p || 'i') + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  const pad2 = n => String(n).padStart(2, '0');

  function todayISO() {
    const d = new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  const WD = ['일', '월', '화', '수', '목', '금', '토'];
  function dateObj(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
    if (!m) return new Date();
    return new Date(+m[1], +m[2] - 1, +m[3]);
  }
  function fmtDateLong(iso) {
    const d = dateObj(iso);
    return d.getFullYear() + '. ' + pad2(d.getMonth() + 1) + '. ' + pad2(d.getDate()) + ' (' + WD[d.getDay()] + ')';
  }
  function fmtDateShort(iso) {
    const d = dateObj(iso);
    return pad2(d.getMonth() + 1) + '.' + pad2(d.getDate()) + ' (' + WD[d.getDay()] + ')';
  }

  async function blobToDataURL(blob) {
    return new Promise((res, rej) => {
      const r = new FileReader();
      r.onload = () => res(r.result);
      r.onerror = () => rej(r.error);
      r.readAsDataURL(blob);
    });
  }

  /* =========================================================
     storage
     ========================================================= */
  const DB_NAME = 'tapo-diary', DB_VER = 1;
  let db = null;
  const assets = Object.create(null);   // id -> {id,url,w,h,kind,name}
  let storageOK = true;

  function dbOpen() {
    return new Promise((resolve, reject) => {
      let req;
      try { req = indexedDB.open(DB_NAME, DB_VER); } catch (e) { reject(e); return; }
      req.onupgradeneeded = () => {
        const d = req.result;
        if (!d.objectStoreNames.contains('doc')) d.createObjectStore('doc');
        if (!d.objectStoreNames.contains('assets')) d.createObjectStore('assets');
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
      req.onblocked = () => reject(new Error('blocked'));
    });
  }
  function idb(store, mode, fn) {
    return new Promise((resolve, reject) => {
      if (!db) { reject(new Error('no db')); return; }
      let tx;
      try { tx = db.transaction(store, mode); } catch (e) { reject(e); return; }
      const os = tx.objectStore(store);
      let req;
      try { req = fn(os); } catch (e) { reject(e); return; }
      tx.oncomplete = () => resolve(req ? req.result : undefined);
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
  }
  const dbGet = (store, key) => idb(store, 'readonly', os => os.get(key));
  const dbPut = (store, val, key) => idb(store, 'readwrite', os => os.put(val, key));
  const dbDel = (store, key) => idb(store, 'readwrite', os => os.delete(key));
  const dbAll = store => idb(store, 'readonly', os => os.getAll());

  /* =========================================================
     state
     ========================================================= */
  const state = {
    doc: null,
    index: 0,
    sel: null,
    activePage: 'L'
  };
  const ui = { zoom: 1, sheet: null, editing: null };
  const view = { s: 1 };

  const els = {};
  let lastTap = { id: null, t: 0 };

  function current() { return state.doc.pages[state.index]; }
  function newPage(date) {
    return { id: uid('p'), date: date || todayISO(), title: '', items: [] };
  }
  function itemsOf(side) {
    const list = side ? current().items.filter(i => i.side === side) : current().items.slice();
    return list.sort((a, b) => a.z - b.z);
  }
  function sideOf(it) {
    return (it.x + it.w / 2) < PAGE_W ? 'L' : 'R';
  }
  function findPage(id) {
    for (const p of state.doc.pages) if (p.items.some(i => i.id === id)) return p;
    return null;
  }
  function findItem(id) {
    for (const p of state.doc.pages) {
      const it = p.items.find(i => i.id === id);
      if (it) return it;
    }
    return null;
  }
  function nextZ() {
    let m = 0;
    for (const it of current().items) m = Math.max(m, it.z || 0);
    return m + 1;
  }

  function ensureDoc(raw) {
    const doc = raw && typeof raw === 'object' ? raw : {};
    if (!Array.isArray(doc.pages) || !doc.pages.length) doc.pages = [newPage()];
    doc.pages.forEach(p => {
      if (!Array.isArray(p.items)) p.items = [];
      if (!p.id) p.id = uid('p');
      if (!p.date) p.date = todayISO();
      if (typeof p.title !== 'string') p.title = '';
      p.items.forEach(it => {
        if (!it.id) it.id = uid('i');
        if (!it.side) it.side = 'L';
        if (typeof it.rot !== 'number') it.rot = 0;
        if (typeof it.opacity !== 'number') it.opacity = 1;
        if (typeof it.z !== 'number') it.z = 1;
        if (typeof it.w !== 'number' || it.w <= 0) it.w = 200;
        if (typeof it.h !== 'number' || it.h <= 0) it.h = 200;
        if (typeof it.x !== 'number') it.x = 100;
        if (typeof it.y !== 'number') it.y = 100;
      });
    });
    if (!doc.palette || typeof doc.palette !== 'object') doc.palette = {};
    ['tapes', 'memos', 'stickers'].forEach(k => { if (!Array.isArray(doc.palette[k])) doc.palette[k] = []; });
    doc.index = clamp(doc.index || 0, 0, doc.pages.length - 1);
    doc.version = doc.version || 1;
    /* v1: items lived inside one page (page-local x). v2: one spread-wide layer. */
    if (doc.version < 2) {
      doc.pages.forEach(p => p.items.forEach(it => { if (it.side === 'R') it.x += PAGE_W; }));
      doc.version = 2;
    }
    doc.pages.forEach(p => p.items.forEach(it => { it.side = sideOf(it); }));
    return doc;
  }

  /* =========================================================
     save
     ========================================================= */
  let saveTimer = null, saveState = 'saved', lastSaveAt = 0;

  function scheduleSave() {
    saveState = 'dirty';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(doSave, 400);
  }
  async function doSave() {
    if (!state.doc) return;
    const doc = JSON.parse(JSON.stringify(state.doc));
    doc.index = state.index;
    doc.updatedAt = Date.now();
    try {
      await dbPut('doc', doc, 'main');
      saveState = 'saved'; lastSaveAt = Date.now();
    } catch (e) {
      saveState = 'error';
    }
  }
  function saveNow() { clearTimeout(saveTimer); return doSave(); }

  /* =========================================================
     history
     ========================================================= */
  const hist = { past: [], future: [] };
  const snap = () => JSON.stringify(state.doc);
  function pushPast(s) {
    hist.past.push(s || snap());
    if (hist.past.length > 50) hist.past.shift();
    hist.future.length = 0;
    updateHistBtns();
  }
  function undo() {
    if (!hist.past.length) return;
    hist.future.push(snap());
    state.doc = ensureDoc(JSON.parse(hist.past.pop()));
    state.index = clamp(state.index, 0, state.doc.pages.length - 1);
    state.sel = null;
    render(); scheduleSave(); updateHistBtns();
  }
  function redo() {
    if (!hist.future.length) return;
    hist.past.push(snap());
    state.doc = ensureDoc(JSON.parse(hist.future.pop()));
    state.index = clamp(state.index, 0, state.doc.pages.length - 1);
    state.sel = null;
    render(); scheduleSave(); updateHistBtns();
  }
  function updateHistBtns() {
    if (!els.btnUndo) return;
    els.btnUndo.disabled = !hist.past.length;
    els.btnRedo.disabled = !hist.future.length;
  }

  /* =========================================================
     palette
     ========================================================= */
  function builtinEntry(kind, spec) {
    return { key: spec.key, name: spec.name, builtin: true, kind };
  }
  function paletteFor(kind) {
    const A = window.TapoArt;
    const specs = kind === 'tape' ? A.TAPES : kind === 'memo' ? A.MEMOS : A.STICKERS;
    const builtins = specs.map(s => builtinEntry(kind, s));
    const key = kind === 'tape' ? 'tapes' : kind === 'memo' ? 'memos' : 'stickers';
    return builtins.concat(state.doc.palette[key] || []);
  }
  function specOf(kind, key) {
    const A = window.TapoArt;
    if (kind === 'memo') return A.memoSpec(key);
    if (kind === 'sticker') return A.stickerSpec(key);
    return A.tapeSpec(key);
  }
  function assetURL(it) {
    if (it.builtin) {
      const spec = specOf(it.type, it.builtin);
      if (!spec) return null;
      if (it.type === 'tape') return window.TapoArt.tape(spec);
      if (it.type === 'memo') return window.TapoArt.memo(spec);
      return window.TapoArt.sticker(spec);
    }
    const a = assets[it.assetId];
    return a ? a.url : null;
  }
  function memoPad(it) {
    if (it.type === 'text') return { l: .02, r: .02, t: .015, b: .015 };
    if (it.builtin) {
      const spec = window.TapoArt.memoSpec(it.builtin);
      if (spec && spec.pad) return spec.pad;
    }
    return { l: .08, r: .08, t: .08, b: .08 };
  }

  /* =========================================================
     layout
     ========================================================= */
  function layout() {
    const wrap = els.stagewrap;
    const availW = Math.max(120, wrap.clientWidth - 22);
    const availH = Math.max(120, wrap.clientHeight - 22);
    const fit = Math.min(availW / SPREAD_W, availH / SPREAD_H);
    const s = fit * ui.zoom;
    view.s = s;
    els.stage.style.width = (SPREAD_W * s) + 'px';
    els.stage.style.height = (SPREAD_H * s) + 'px';
    els.book.style.setProperty('--s', s);
    els.book.style.setProperty('--hs', (1 / s).toFixed(4));
    els.book.classList.toggle('hide-hd', s < 0.42);
    positionNav();
  }

  function positionNav() {
    if (!els.navPrev) return;
    const wr = els.stagewrap.getBoundingClientRect();
    const st = els.stage.getBoundingClientRect();
    const gap = 10, size = 34;
    const leftOuter = st.left - wr.left - size - gap;
    const rightOuter = st.right - wr.left + gap;
    const leftInside = st.left - wr.left + 8;
    const rightInside = st.right - wr.left - size - 8;
    els.navPrev.style.left = (leftOuter >= 2 ? leftOuter : leftInside) + 'px';
    els.navNext.style.left = (rightOuter + size + 2 <= wr.width ? rightOuter : rightInside) + 'px';
    els.navNext.style.right = 'auto';
    const top = st.top - wr.top + st.height / 2 - size / 2 + els.stagewrap.scrollTop;
    els.navPrev.style.top = top + 'px';
    els.navNext.style.top = top + 'px';
  }

  /* =========================================================
     render
     ========================================================= */
  function render() {
    const p = current();
    els.metaDate.textContent = fmtDateLong(p.date);
    els.metaPage.textContent = (state.index + 1) + ' / ' + state.doc.pages.length;
    els.hdL.textContent = fmtDateLong(p.date);
    els.hdR.textContent = p.title || '';
    const multi = state.doc.pages.length > 1;
    els.navPrev.hidden = !multi;
    els.navNext.hidden = !multi;
    els.navPrev.disabled = state.index <= 0;
    els.navNext.disabled = state.index >= state.doc.pages.length - 1;
    state.doc.index = state.index;
    renderItems();
    updateQuickbar();
    updateHistBtns();
    layout();
  }

  function renderItems() {
    const layer = els.itemsLayer;
    layer.innerHTML = '';
    for (const it of itemsOf()) layer.appendChild(buildItemEl(it));
    const total = current().items.length;
    els.emptyHint.hidden = total > 0;
    renderSelection();
  }

  function buildItemEl(it) {
    const el = document.createElement('div');
    el.className = 'item ' + it.type + (state.sel === it.id ? ' selected' : '') + (it.flip ? ' flip' : '');
    el.dataset.id = it.id;
    el.style.left = it.x + 'px';
    el.style.top = it.y + 'px';
    el.style.width = it.w + 'px';
    el.style.height = it.h + 'px';
    el.style.zIndex = String(it.z || 1);
    el.style.opacity = String(it.opacity == null ? 1 : it.opacity);
    el.style.transform = 'rotate(' + (it.rot || 0) + 'deg)';

    const inner = document.createElement('div');
    inner.className = 'icont';
    inner.style.transform = it.flip ? 'scaleX(-1)' : '';

    const url = assetURL(it);
    if (it.type === 'memo' || it.type === 'text') {
      if (it.type === 'memo') {
        const bg = document.createElement('img');
        bg.className = 'mbg';
        bg.alt = '';
        bg.draggable = false;
        if (url) bg.src = url;
        inner.appendChild(bg);
      }
      const t = document.createElement('div');
      t.className = 'mtxt';
      applyTextStyle(t, it);
      inner.appendChild(t);
    } else {
      const img = document.createElement('img');
      img.alt = '';
      img.draggable = false;
      if (url) img.src = url;
      inner.appendChild(img);
    }
    el.appendChild(inner);
    return el;
  }

  function renderSelection() {
    const layer = els.selLayer;
    layer.innerHTML = '';
    if (!state.sel) return;
    const it = findItem(state.sel);
    if (!it) return;
    const f = document.createElement('div');
    f.className = 'selframe';
    f.dataset.for = it.id;
    f.style.left = it.x + 'px';
    f.style.top = it.y + 'px';
    f.style.width = it.w + 'px';
    f.style.height = it.h + 'px';
    f.style.transform = 'rotate(' + (it.rot || 0) + 'deg)';
    f.innerHTML = '<div class="hnd nw" data-handle="nw"></div><div class="hnd ne" data-handle="ne"></div>' +
      '<div class="hnd sw" data-handle="sw"></div><div class="hnd se" data-handle="se"></div>' +
      '<div class="hnd rot" data-handle="rotate"></div>';
    layer.appendChild(f);
  }

  function applyTextStyle(t, it) {
    const tx = it.text || {};
    const pad = memoPad(it);
    t.style.fontFamily = FONTS[tx.font] || FONTS.hand;
    t.style.fontSize = (tx.size || 17) + 'px';
    t.style.color = tx.color || '#3B3733';
    t.style.textAlign = tx.align || 'left';
    t.style.padding = (pad.t * it.h) + 'px ' + (pad.r * it.w) + 'px ' + (pad.b * it.h) + 'px ' + (pad.l * it.w) + 'px';
    t.textContent = tx.v || '';
  }

  /* text-only boxes grow instead of clipping the writing */
  function autoGrowText(it, el) {
    if (it.type !== 'text') return;
    const t = el.querySelector('.mtxt');
    if (!t) return;
    const need = t.scrollHeight + 1;
    if (need > t.clientHeight + 1) {
      it.h = Math.round(it.h + (need - t.clientHeight));
      clampToPage(it);
      applyLive(el, it);
    }
  }

  function elOf(id) {
    return els.book.querySelector('.item[data-id="' + id + '"]');
  }

  /* =========================================================
     selection + quick bar
     ========================================================= */
  function select(id) {
    state.sel = id;
    renderItems();
    updateQuickbar();
    return id ? elOf(id) : null;
  }

  function updateQuickbar() {
    const q = els.quickbar;
    if (!state.sel) { q.hidden = true; return; }
    const it = findItem(state.sel);
    if (!it) { q.hidden = true; return; }
    q.hidden = false;
    els.qOpacity.value = String(it.opacity == null ? 1 : it.opacity);
    els.qRotate.value = String(Math.round(it.rot || 0));
    const writeBtn = q.querySelector('[data-q="write"]');
    writeBtn.hidden = it.type !== 'memo' && it.type !== 'text';
  }

  /* =========================================================
     item creation
     ========================================================= */
  function placeOnPage(it) {
    const spot = findSpot(it.w, it.h);
    it.x = spot.x;
    it.y = spot.y;
    it.side = sideOf(it);
    it.z = nextZ();
    it.rot = it.rot || 0;
    it.opacity = 1;
    it.flip = false;
    return it;
  }

  function overlapArea(x, y, w, h, it) {
    const ox = Math.max(0, Math.min(x + w, it.x + it.w) - Math.max(x, it.x));
    const oy = Math.max(0, Math.min(y + h, it.y + it.h) - Math.max(y, it.y));
    return ox * oy;
  }

  /* free placement across the whole spread; the open page wins when it has room */
  function activePageCenter() {
    return { x: state.activePage === 'R' ? PAGE_W * 1.5 : PAGE_W * 0.5, y: PAGE_H / 2 };
  }

  function findSpot(w, h) {
    const items = current().items;
    const m = 22;
    const maxX = SPREAD_W - w - m, maxY = PAGE_H - h - m;
    if (maxX <= m || maxY <= m) {
      const c = activePageCenter();
      return {
        x: clamp(c.x - w / 2, 4, Math.max(4, SPREAD_W - w - 4)),
        y: clamp((PAGE_H - h) / 2, 4, Math.max(4, PAGE_H - h - 4))
      };
    }
    const act = activePageCenter();
    const n = 10;
    let best = null, bestScore = Infinity;
    for (let i = 0; i <= n; i++) {
      for (let j = 0; j <= n; j++) {
        const x = m + (maxX - m) * (i / n);
        const y = m + (maxY - m) * (j / n);
        let ov = 0;
        for (const it of items) ov += overlapArea(x, y, w, h, it);
        const dx = (x + w / 2) - act.x, dy = (y + h / 2) - act.y;
        const crossesFold = (x < PAGE_W && x + w > PAGE_W) ? 1 : 0;
        const otherPage = sideOf({ x: x, w: w }) !== state.activePage ? 1 : 0;
        const score = ov * 2 + Math.hypot(dx, dy) * 3 + crossesFold * 240000 + otherPage * 90000;
        if (score < bestScore) { bestScore = score; best = { x, y }; }
      }
    }
    return best || { x: (SPREAD_W - w) / 2, y: (PAGE_H - h) / 2 };
  }

  function addFromPalette(kind, entry) {
    pushPast();
    let it;
    if (kind === 'tape') {
      let w, h, builtin = null, assetId = null;
      if (entry.builtin) {
        const spec = specOf('tape', entry.key);
        w = spec.w; h = spec.h; builtin = entry.key;
      } else {
        const a = assets[entry.assetId];
        if (!a) return;
        w = 230; h = 230 * (a.h / a.w); assetId = entry.assetId;
      }
      it = placeOnPage({ id: uid(), type: 'tape', builtin, assetId, w, h, rot: Math.round((Math.random() * 7 - 3.5) * 10) / 10 });
    } else if (kind === 'memo') {
      let w, h, builtin = null, assetId = null;
      let spec = null;
      if (entry.builtin) { spec = specOf('memo', entry.key); w = spec.w; h = spec.h; builtin = entry.key; }
      else {
        const a = assets[entry.assetId];
        if (!a) return;
        w = 280; h = 280 * (a.h / a.w); assetId = entry.assetId;
      }
      const size = spec ? spec.size : 17;
      it = placeOnPage({
        id: uid(), type: 'memo', builtin, assetId, w, h, rot: 0,
        text: { v: '', font: spec ? spec.font : 'hand', size, color: spec ? spec.ink : '#3B3733', align: 'left' }
      });
    } else {
      let w, h, builtin = null, assetId = null;
      if (entry.builtin) {
        const spec = specOf('sticker', entry.key);
        w = spec.w * .88; h = spec.h * .88; builtin = entry.key;
      } else {
        const a = assets[entry.assetId];
        if (!a) return;
        w = 150; h = 150 * (a.h / a.w); assetId = entry.assetId;
      }
      it = placeOnPage({ id: uid(), type: 'sticker', builtin, assetId, w, h, rot: 0 });
    }
    if (!it) return;
    if (kind === 'tape') anchorTape(it);
    if (kind === 'sticker') anchorSticker(it);
    current().items.push(it);
    state.sel = it.id;
    closeSheet();
    render();
    scheduleSave();
  }

  function hostOnPage() {
    const list = current().items.filter(i => i.type !== 'tape' && sideOf(i) === state.activePage);
    return list.sort((a, b) => (b.z || 0) - (a.z || 0))[0] || null;
  }

  function anchorTape(it) {
    const host = hostOnPage();
    if (!host) return;
    const left = Math.random() < 0.5;
    it.x = host.x + (left ? 0 : host.w) - it.w / 2;
    it.y = host.y - it.h / 2 + 10;
    it.rot = (left ? -1 : 1) * (4 + Math.random() * 4);
    clampToPage(it);
  }

  function anchorSticker(it) {
    const host = hostOnPage();
    if (!host) return;
    it.x = host.x + host.w - it.w * 0.72;
    it.y = host.y + host.h - it.h * 0.72;
    it.rot = (Math.random() * 8 - 4);
    clampToPage(it);
  }

  /* text-only scrap (no memo paper) */
  function addTextOnly() {
    pushPast();
    const it = placeOnPage({
      id: uid(), type: 'text', builtin: null, assetId: null,
      w: 510, h: 160, rot: 0,
      text: { v: '', font: 'hand', size: 40, color: '#3B3733', align: 'left' }
    });
    current().items.push(it);
    state.sel = it.id;
    render();
    scheduleSave();
    openTextSheet(it, { fresh: true });
  }

  /* =========================================================
     file input plumbing
     ========================================================= */
  let filePickHandler = null;
  function pickFiles(opts, onFiles) {
    const inp = els.fileInput;
    inp.accept = opts.accept || 'image/*';
    inp.multiple = !!opts.multiple;
    filePickHandler = onFiles;
    inp.value = '';
    inp.click();
  }
  els.fileInput = $('#fileInput');
  els.fileInput.addEventListener('change', e => {
    const files = Array.from(e.target.files || []);
    const fn = filePickHandler;
    filePickHandler = null;
    if (files.length && fn) fn(files);
  });

  function readImageFile(file) {
    return new Promise((resolve, reject) => {
      const url = URL.createObjectURL(file);
      const img = new Image();
      img.onload = () => {
        try {
          const MAX = canWebp ? 1800 : 1400;
          const long = Math.max(img.naturalWidth, img.naturalHeight) || 1;
          const k = Math.min(1, MAX / long);
          const w = Math.max(1, Math.round(img.naturalWidth * k));
          const h = Math.max(1, Math.round(img.naturalHeight * k));
          const c = document.createElement('canvas');
          c.width = w; c.height = h;
          const ctx = c.getContext('2d');
          ctx.imageSmoothingQuality = 'high';
          ctx.drawImage(img, 0, 0, w, h);
          const mime = canWebp ? 'image/webp' : 'image/png';
          const dataURL = c.toDataURL(mime, 0.9);
          URL.revokeObjectURL(url);
          resolve({ url: dataURL, w, h });
        } catch (err) { URL.revokeObjectURL(url); reject(err); }
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('이미지를 읽을 수 없어요')); };
      img.src = url;
    });
  }
  const canWebp = (() => {
    try {
      const c = document.createElement('canvas'); c.width = 1; c.height = 1;
      return c.toDataURL('image/webp').indexOf('data:image/webp') === 0;
    } catch (e) { return false; }
  })();

  async function makeAsset(file, kind, name) {
    const { url, w, h } = await readImageFile(file);
    const id = uid('a');
    const rec = { id, url, w, h, kind, name: name || file.name || '', createdAt: Date.now() };
    assets[id] = rec;
    try { await dbPut('assets', rec, id); } catch (e) { storageOK = false; }
    return rec;
  }

  /* =========================================================
     photos
     ========================================================= */
  function addPhotos() {
    pickFiles({ accept: 'image/*', multiple: true }, async files => {
      const images = files.filter(f => /^image\//.test(f.type));
      if (!images.length) { toast('이미지 파일이 아니에요'); return; }
      toast(images.length > 1 ? '사진 ' + images.length + '장을 붙이는 중…' : '사진을 붙이는 중…', null, null, 1200);
      pushPast();
      const before = current().items.length;
      const basePage = state.activePage;
      for (let idx = 0; idx < images.length; idx++) {
        const f = images[idx];
        try {
          const a = await makeAsset(f, 'photo');
          const maxW = PAGE_W * 0.46, maxH = PAGE_H * 0.44;
          const k = Math.min(maxW / a.w, maxH / a.h, 1.6);
          const w = Math.round(a.w * k);
          const h = Math.round(a.h * k);
          if (images.length > 1) {
            state.activePage = (idx % 2 === 0) ? basePage : (basePage === 'L' ? 'R' : 'L');
          }
          const it = placeOnPage({ id: uid(), type: 'photo', builtin: null, assetId: a.id, w, h, rot: 0 });
          current().items.push(it);
          state.sel = it.id;
        } catch (e) {
          toast('사진 한 장을 불러오지 못했어요');
        }
      }
      state.activePage = basePage;
      render();
      scheduleSave();
      if (current().items.length > before) toast('붙였어요 · 손가락으로 옮겨 보세요');
    });
  }

  /* =========================================================
     gestures
     ========================================================= */
  let G = null;

  function localPt(e) {
    const r = els.book.getBoundingClientRect();
    return { x: (e.clientX - r.left) / view.s, y: (e.clientY - r.top) / view.s };
  }
  function rotv(x, y, a) {
    const c = Math.cos(a), s = Math.sin(a);
    return { x: x * c - y * s, y: x * s + y * c };
  }

  function onDown(e) {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (e.target.closest('.handles')) { /* fallthrough */ }

    if (G && !G.pointers.has(e.pointerId)) {
      const p = localPt(e);
      G.pointers.set(e.pointerId, p);
      if (G.mode === 'move' && G.pointers.size === 2) {
        G.mode = 'pinch';
        G.pinchBase = pinchBase(G);
      }
      e.preventDefault();
      return;
    }

    const handleEl = e.target.closest('[data-handle]');
    let itemEl = e.target.closest('.item');
    if (!itemEl && handleEl) {
      const frame = handleEl.closest('.selframe');
      if (frame) itemEl = els.book.querySelector('.item[data-id="' + frame.dataset.for + '"]');
    }
    if (!itemEl) {
      const pEl = e.target.closest('.page');
      if (pEl) state.activePage = pEl.dataset.page;
      if (state.sel) select(null);
      return;
    }
    const it = findItem(itemEl.dataset.id);
    if (!it) return;
    state.activePage = sideOf(it);

    const p = localPt(e);
    const wasSelected = state.sel === it.id;
    let el = itemEl;
    if (!wasSelected) {
      el = select(it.id) || itemEl;
    }

    G = {
      mode: 'move', item: it, el,
      start: p,
      orig: { x: it.x, y: it.y, w: it.w, h: it.h, rot: it.rot },
      pointers: new Map([[e.pointerId, p]]),
      snap: snap(),
      moved: false,
      downT: performance.now(),
      startClient: { x: e.clientX, y: e.clientY }
    };

    if (handleEl) {
      const h = handleEl.dataset.handle;
      G.mode = h === 'rotate' ? 'rotate' : 'resize';
      G.handle = h;
    }
    e.preventDefault();
    window.addEventListener('pointermove', onMove, { passive: false });
    window.addEventListener('pointerup', onUp);
    window.addEventListener('pointercancel', onUp);
  }

  function clampToPage(it) {
    const slack = it.type === 'tape' ? 46 : 0;
    const pad = it.type === 'tape' ? 0 : 10;
    if (it.w >= SPREAD_W - 2 * pad) it.x = (SPREAD_W - it.w) / 2;
    else it.x = clamp(it.x, -slack + pad, SPREAD_W - it.w + slack - pad);
    if (it.h >= PAGE_H - 2 * pad) it.y = (PAGE_H - it.h) / 2;
    else it.y = clamp(it.y, -slack + pad, PAGE_H - it.h + slack - pad);
    it.side = sideOf(it);
    return it;
  }

  function pinchBase(g) {
    const pts = Array.from(g.pointers.values()).slice(0, 2);
    const a = pts[0], b = pts[1];
    const it = g.item;
    return {
      d: Math.max(8, Math.hypot(b.x - a.x, b.y - a.y)),
      ang: Math.atan2(b.y - a.y, b.x - a.x),
      cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2,
      w: it.w, h: it.h, rot: it.rot,
      cx0: it.x + it.w / 2, cy0: it.y + it.h / 2
    };
  }

  function onMove(e) {
    if (!G) return;
    e.preventDefault();
    const p = localPt(e);
    if (G.pointers.has(e.pointerId)) G.pointers.set(e.pointerId, p);
    else return;

    const it = G.item, o = G.orig, el = G.el;
    if (!el) return;

    if (G.mode === 'pinch' && G.pointers.size >= 2) {
      const pts = Array.from(G.pointers.values()).slice(0, 2);
      const a = pts[0], b = pts[1];
      const base = G.pinchBase;
      const d = Math.max(8, Math.hypot(b.x - a.x, b.y - a.y));
      const ang = Math.atan2(b.y - a.y, b.x - a.x);
      const cx = (a.x + b.x) / 2, cy = (a.y + b.y) / 2;
      const scale = clamp(d / base.d, 0.2, 4);
      it.w = clamp(base.w * scale, 30, SPREAD_W);
      it.h = clamp(base.h * scale, 30, SPREAD_W);
      it.rot = base.rot + (ang - base.ang) * 180 / Math.PI;
      it.x = base.cx0 + (cx - base.cx) - it.w / 2;
      it.y = base.cy0 + (cy - base.cy) - it.h / 2;
      clampToPage(it);
      G.moved = true;
      applyLive(el, it);
      return;
    }

    if (G.mode === 'move') {
      const dx = p.x - G.start.x, dy = p.y - G.start.y;
      if (Math.abs(dx) > 1.5 || Math.abs(dy) > 1.5) G.moved = true;
      if (!G.moved) return;
      it.x = o.x + dx;
      it.y = o.y + dy;
      clampToPage(it);
      applyLive(el, it);
      return;
    }

    if (G.mode === 'rotate') {
      const cx = o.x + o.w / 2, cy = o.y + o.h / 2;
      let ang = Math.atan2(p.y - cy, p.x - cx) * 180 / Math.PI + 90;
      ang = ((ang + 180) % 360 + 360) % 360 - 180;
      for (const t of [-180, -90, -45, -15, 0, 15, 45, 90, 180]) {
        if (Math.abs(ang - t) < 2.2) { ang = t; break; }
      }
      it.rot = Math.round(ang * 10) / 10;
      G.moved = true;
      applyLive(el, it);
      updateQuickbarValues();
      return;
    }

    if (G.mode === 'resize') {
      const th = o.rot * Math.PI / 180;
      const cx0 = o.x + o.w / 2, cy0 = o.y + o.h / 2;
      const sx = (G.handle === 'ne' || G.handle === 'se') ? 1 : -1;
      const sy = (G.handle === 'sw' || G.handle === 'se') ? 1 : -1;
      const anchorOff = rotv(-sx * o.w / 2, -sy * o.h / 2, th);
      const ax = cx0 + anchorOff.x, ay = cy0 + anchorOff.y;
      const v = rotv(p.x - ax, p.y - ay, -th);
      const ratio = o.w / o.h;
      let w = Math.max(36, Math.abs(v.x));
      let h = Math.max(36, Math.abs(v.y));
      if (w / o.w > h / o.h) h = w / ratio; else w = h * ratio;
      w = clamp(w, 36, PAGE_W * 1.02); h = clamp(h, 36, PAGE_H * 1.02);
      const half = rotv(sx * w / 2, sy * h / 2, th);
      const ncx = ax + half.x, ncy = ay + half.y;
      it.w = Math.round(w * 10) / 10;
      it.h = Math.round(h * 10) / 10;
      it.x = Math.round((ncx - w / 2) * 10) / 10;
      it.y = Math.round((ncy - h / 2) * 10) / 10;
      clampToPage(it);
      G.moved = true;
      applyLive(el, it);
      return;
    }
  }

  function applyLive(el, it) {
    el.style.left = it.x + 'px';
    el.style.top = it.y + 'px';
    el.style.width = it.w + 'px';
    el.style.height = it.h + 'px';
    el.style.transform = 'rotate(' + it.rot + 'deg)';
    const f = els.selLayer.querySelector('.selframe');
    if (f && it.id === state.sel) {
      f.style.left = it.x + 'px';
      f.style.top = it.y + 'px';
      f.style.width = it.w + 'px';
      f.style.height = it.h + 'px';
      f.style.transform = 'rotate(' + it.rot + 'deg)';
    }
    if (it.type === 'memo') {
      const t = el.querySelector('.mtxt');
      if (t) applyTextStyle(t, it);
    }
  }

  function onUp(e) {
    if (!G) return;
    const g = G;
    if (e && g.pointers.has(e.pointerId)) g.pointers.delete(e.pointerId);
    if (g.pointers.size > 0) return;

    window.removeEventListener('pointermove', onMove);
    window.removeEventListener('pointerup', onUp);
    window.removeEventListener('pointercancel', onUp);
    G = null;

    const it = g.item;
    const changed = snap() !== g.snap;
    if (changed) { pushPast(g.snap); scheduleSave(); }

    if (!g.moved && g.mode === 'move') {
      const dt = performance.now() - g.downT;
      if (dt < 400 && Math.hypot((e ? e.clientX : 0) - g.startClient.x, (e ? e.clientY : 0) - g.startClient.y) < 8) {
        const now = Date.now();
        if ((it.type === 'memo' || it.type === 'text') && lastTap.id === it.id && now - lastTap.t < 360) {
          openTextSheet(it);
          lastTap = { id: null, t: 0 };
        } else {
          lastTap = { id: it.id, t: now };
        }
      }
    }
    updateQuickbarValues();
    if (changed) render();
  }

  function updateQuickbarValues() {
    if (!state.sel) return;
    const it = findItem(state.sel);
    if (!it) return;
    els.qOpacity.value = String(it.opacity == null ? 1 : it.opacity);
    els.qRotate.value = String(Math.round(it.rot || 0));
  }

  /* =========================================================
     quick actions
     ========================================================= */
  function actFront() {
    const it = findItem(state.sel); if (!it) return;
    pushPast(); it.z = nextZ(); render(); scheduleSave();
  }
  function actBack() {
    const it = findItem(state.sel); if (!it) return;
    pushPast();
    let m = Infinity;
    current().items.forEach(i => { m = Math.min(m, i.z || 0); });
    it.z = m - 1;
    render(); scheduleSave();
  }
  function actFlip() {
    const it = findItem(state.sel); if (!it) return;
    pushPast(); it.flip = !it.flip; render(); scheduleSave();
  }
  function actDup() {
    const it = findItem(state.sel); if (!it) return;
    pushPast();
    const copy = JSON.parse(JSON.stringify(it));
    copy.id = uid();
    copy.x = clamp(it.x + 26, -it.w + 56, SPREAD_W - 56);
    copy.y = clamp(it.y + 26, -it.h + 56, PAGE_H - 56);
    copy.z = nextZ();
    clampToPage(copy);
    if (copy.text) copy.text = Object.assign({}, copy.text);
    current().items.push(copy);
    state.sel = copy.id;
    render(); scheduleSave();
    toast('복제했어요');
  }
  function actDel() {
    const it = findItem(state.sel); if (!it) return;
    pushPast();
    const p = current();
    p.items = p.items.filter(i => i.id !== it.id);
    state.sel = null;
    render(); scheduleSave();
    toast('지웠어요', '실행 취소', undo);
  }

  /* =========================================================
     sheets
     ========================================================= */
  let sheetTimer = null;

  function openSheet(kind, opts) {
    clearTimeout(sheetTimer);
    ui.sheet = kind;
    els.sheet.hidden = false;
    els.backdrop.hidden = false;
    requestAnimationFrame(() => {
      els.sheet.classList.add('open');
      els.backdrop.classList.add('show');
    });
    buildSheet(kind, opts || {});
  }
  function closeSheet() {
    if (!ui.sheet) return;
    ui.sheet = null;
    els.sheet.classList.remove('open');
    els.backdrop.classList.remove('show');
    clearTimeout(sheetTimer);
    sheetTimer = setTimeout(() => {
      els.sheet.hidden = true;
      els.backdrop.hidden = true;
      els.sheetBody.innerHTML = '';
    }, 290);
  }

  function setSheetTitle(t) { els.sheetTitle.textContent = t; }

  function buildSheet(kind, opts) {
    const body = els.sheetBody;
    body.innerHTML = '';
    if (kind === 'tape' || kind === 'memo' || kind === 'sticker') {
      buildPaletteSheet(kind, body);
    } else if (kind === 'pages') {
      buildPagesSheet(body);
    } else if (kind === 'menu') {
      buildMenuSheet(body);
    } else if (kind === 'text') {
      buildTextSheet(body, opts || {});
    } else if (kind === 'export') {
      buildExportSheet(body, opts);
    } else if (kind === 'help') {
      buildHelpSheet(body);
    } else if (kind === 'confirm') {
      buildConfirmSheet(body, opts);
    }
  }

  function palKindLabel(kind) {
    return kind === 'tape' ? '마스킹테이프' : kind === 'memo' ? '메모지' : '패치 스티커';
  }

  function buildPaletteSheet(kind, body) {
    body.innerHTML = '';
    setSheetTitle(palKindLabel(kind));
    const list = paletteFor(kind);

    if (kind === 'memo') {
      const tb = document.createElement('button');
      tb.className = 'text-add';
      tb.innerHTML = '<svg><use href="#i-write"/></svg>' +
        '<span class="ta-txt"><b>글씨만 쓰기</b><em>메모지 없이 글씨만 올려요</em></span>';
      tb.addEventListener('click', addTextOnly);
      body.appendChild(tb);
    }

    const grid = document.createElement('div');
    grid.className = 'pal-grid';

    list.forEach(entry => {
      const btn = document.createElement('button');
      btn.className = 'pal-item';
      if (kind === 'sticker') btn.dataset;
      const thumb = document.createElement('div');
      thumb.className = 'thumb' + (kind === 'sticker' ? ' checker' : '');
      const img = document.createElement('img');
      img.alt = entry.name;
      if (entry.builtin) {
        const spec = specOf(kind, entry.key);
        if (kind === 'tape') img.src = window.TapoArt.tape(spec);
        else if (kind === 'memo') img.src = window.TapoArt.memo(spec);
        else img.src = window.TapoArt.sticker(spec);
      } else {
        const a = assets[entry.assetId];
        if (a) img.src = a.url;
      }
      thumb.appendChild(img);
      const cap = document.createElement('span');
      cap.className = 'cap';
      cap.textContent = entry.name;
      btn.appendChild(thumb);
      btn.appendChild(cap);

      if (!entry.builtin) {
        const del = document.createElement('span');
        del.className = 'pal-del';
        del.textContent = '×';
        del.setAttribute('role', 'button');
        del.setAttribute('aria-label', entry.name + ' 지우기');
        del.addEventListener('click', ev => {
          ev.stopPropagation();
          removePaletteEntry(kind, entry.key);
          buildPaletteSheet(kind, body);
        });
        btn.appendChild(del);
      }
      btn.addEventListener('click', () => addFromPalette(kind, entry));
      grid.appendChild(btn);
    });

    const add = document.createElement('button');
    add.className = 'pal-item pal-add';
    add.innerHTML = '<span class="plus">+</span><span class="cap">' + (kind === 'tape' ? '테이프' : kind === 'memo' ? '메모지' : '스티커') + ' 추가</span>';
    add.addEventListener('click', () => addCustomPalette(kind));
    grid.appendChild(add);

    body.appendChild(grid);

    const note = document.createElement('p');
    note.className = 'pal-note';
    if (kind === 'tape') {
      note.textContent = '내 테이프는 이 기기에 저장되어 계속 다시 쓸 수 있어요. 사진 위에 걸치면 살짝 비쳐 보여요.';
    } else if (kind === 'memo') {
      note.textContent = '메모지를 올린 뒤 두 번 톡 누르면 그 위에 글씨를 쓸 수 있어요. 배경 없이 글씨만 올리려면 위의 「글씨만 쓰기」를 눌러요.';
    } else {
      note.textContent = '아이폰 누끼(배경 없는 PNG)를 올리면 투명한 패치처럼 붙일 수 있어요.';
    }
    body.appendChild(note);
  }

  function removePaletteEntry(kind, key) {
    const arr = state.doc.palette[kind === 'tape' ? 'tapes' : kind === 'memo' ? 'memos' : 'stickers'];
    const i = arr.findIndex(e => e.key === key);
    if (i >= 0) { pushPast(); arr.splice(i, 1); scheduleSave(); toast('팔레트에서 뺐어요', '실행 취소', undo); }
  }

  function addCustomPalette(kind) {
    pickFiles({ accept: 'image/*', multiple: false }, async files => {
      const f = files[0];
      if (!f) return;
      try {
        const a = await makeAsset(f, 'custom-' + kind, f.name);
        pushPast();
        const arr = state.doc.palette[kind === 'tape' ? 'tapes' : kind === 'memo' ? 'memos' : 'stickers'];
        const n = arr.length + 1;
        arr.push({
          key: uid('c'), name: (kind === 'tape' ? '내 테이프 ' : kind === 'memo' ? '내 메모지 ' : '내 스티커 ') + n,
          assetId: a.id, w: a.w, h: a.h
        });
        scheduleSave();
        buildPaletteSheet(kind, els.sheetBody);
        toast('팔레트에 담았어요');
      } catch (e) {
        toast('이미지를 불러오지 못했어요');
      }
    });
  }

  /* pages */
  function buildPagesSheet(body) {
    setSheetTitle('페이지');
    const p = current();

    const row = document.createElement('div');
    row.className = 'field-row';
    const f1 = document.createElement('div');
    f1.className = 'field';
    f1.innerHTML = '<label>날짜</label>';
    const dateInp = document.createElement('input');
    dateInp.type = 'date';
    dateInp.value = p.date || todayISO();
    dateInp.addEventListener('change', () => {
      pushPast(); p.date = dateInp.value || todayISO(); render(); scheduleSave();
    });
    f1.appendChild(dateInp);

    const f2 = document.createElement('div');
    f2.className = 'field';
    f2.innerHTML = '<label>제목</label>';
    const titleInp = document.createElement('input');
    titleInp.type = 'text';
    titleInp.placeholder = '오늘의 기록';
    titleInp.maxLength = 40;
    titleInp.value = p.title || '';
    titleInp.addEventListener('change', () => {
      pushPast(); p.title = titleInp.value.trim(); render(); scheduleSave();
    });
    f2.appendChild(titleInp);
    row.appendChild(f1); row.appendChild(f2);
    body.appendChild(row);

    const list = document.createElement('div');
    list.className = 'plist';
    state.doc.pages.forEach((pg, idx) => {
      const r = document.createElement('button');
      r.className = 'prow' + (idx === state.index ? ' active' : '');
      const no = document.createElement('span'); no.className = 'no'; no.textContent = String(idx + 1);
      const info = document.createElement('span'); info.className = 'pinfo';
      const d = document.createElement('span'); d.className = 'pdate'; d.textContent = fmtDateShort(pg.date);
      const t = document.createElement('span'); t.className = 'ptitle'; t.textContent = pg.title || '제목 없음';
      info.appendChild(d); info.appendChild(t);
      const c = document.createElement('span'); c.className = 'pcount'; c.textContent = pg.items.length ? pg.items.length + '개' : '';
      const del = document.createElement('span'); del.className = 'pdel';
      del.innerHTML = '<svg><use href="#i-trash"/></svg>';
      del.addEventListener('click', ev => {
        ev.stopPropagation();
        deletePage(pg.id);
      });
      r.appendChild(no); r.appendChild(info); r.appendChild(c); r.appendChild(del);
      r.addEventListener('click', () => {
        state.index = idx;
        state.sel = null;
        closeSheet();
        render(); scheduleSave();
      });
      list.appendChild(r);
    });
    body.appendChild(list);

    const bar = document.createElement('div');
    bar.className = 'btnrow';
    const addBtn = document.createElement('button');
    addBtn.className = 'btn primary';
    addBtn.innerHTML = '<svg><use href="#i-plus"/></svg>새 펼침면';
    addBtn.addEventListener('click', () => {
      pushPast();
      const pg = newPage(shiftDate(current().date, 1));
      state.doc.pages.splice(state.index + 1, 0, pg);
      state.index += 1;
      state.sel = null;
      closeSheet(); render(); scheduleSave();
      toast('새 펼침면을 만들었어요');
    });
    const dupBtn = document.createElement('button');
    dupBtn.className = 'btn';
    dupBtn.innerHTML = '<svg><use href="#i-copy"/></svg>이 펼침면 복제';
    dupBtn.addEventListener('click', () => {
      pushPast();
      const copy = JSON.parse(JSON.stringify(current()));
      copy.id = uid('p');
      copy.items.forEach(it => { it.id = uid(); });
      state.doc.pages.splice(state.index + 1, 0, copy);
      state.index += 1;
      state.sel = null;
      closeSheet(); render(); scheduleSave();
      toast('복제했어요');
    });
    bar.appendChild(addBtn); bar.appendChild(dupBtn);
    body.appendChild(bar);
  }

  function shiftDate(iso, days) {
    const d = dateObj(iso);
    d.setDate(d.getDate() + days);
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }

  function deletePage(id) {
    if (state.doc.pages.length <= 1) { toast('마지막 펼침면은 지울 수 없어요'); return; }
    const idx = state.doc.pages.findIndex(p => p.id === id);
    if (idx < 0) return;
    pushPast();
    state.doc.pages.splice(idx, 1);
    if (state.index >= state.doc.pages.length) state.index = state.doc.pages.length - 1;
    state.sel = null;
    buildPagesSheet(els.sheetBody);
    render(); scheduleSave();
    toast('펼침면을 지웠어요', '실행 취소', undo);
  }

  /* menu */
  function buildMenuSheet(body) {
    setSheetTitle('TAPO’s diary');
    const mk = (icon, label, hint, fn, cls) => {
      const b = document.createElement('button');
      b.className = 'mrow' + (cls ? ' ' + cls : '');
      b.innerHTML = '<svg><use href="#i-' + icon + '"/></svg><span class="mtext">' + label + '</span>' +
        (hint ? '<span class="mhint">' + hint + '</span>' : '');
      b.addEventListener('click', fn);
      return b;
    };

    const g1 = document.createElement('div'); g1.className = 'mgroup-label'; g1.textContent = '내보내기';
    body.appendChild(g1);
    const l1 = document.createElement('div'); l1.className = 'menu-list';
    l1.appendChild(mk('download', 'PNG · 인스타 4:5', '1080×1350', () => doExport('insta')));
    l1.appendChild(mk('download', 'PNG · 고해상도', '2560×1800', () => doExport('spread')));
    body.appendChild(l1);

    const g2 = document.createElement('div'); g2.className = 'mgroup-label'; g2.textContent = '백업';
    body.appendChild(g2);
    const l2 = document.createElement('div'); l2.className = 'menu-list';
    l2.appendChild(mk('download', 'JSON으로 저장', '전체 페이지 + 사진', exportJSON));
    l2.appendChild(mk('upload', 'JSON 불러오기', '', importJSON));
    body.appendChild(l2);

    const g3 = document.createElement('div'); g3.className = 'mgroup-label'; g3.textContent = '화면';
    body.appendChild(g3);
    const l3 = document.createElement('div'); l3.className = 'menu-list';
    const zoomRow = mk('zoom', '확대', ['100%', '150%', '200%'][[1, 1.5, 2].indexOf(ui.zoom)] || Math.round(ui.zoom * 100) + '%', () => { cycleZoom(); buildMenuSheet(body); });
    l3.appendChild(zoomRow);
    l3.appendChild(mk('dots', '도움말 · 단축키', '', () => openSheet('help')));
    body.appendChild(l3);

    const stat = document.createElement('div');
    stat.className = 'mstat';
    const st = saveState === 'saved' ? '방금 저장됨' : saveState === 'error' ? '저장하지 못했어요' : '저장 중…';
    stat.textContent = '이 기기(IndexedDB)에 자동 저장 · ' + st;
    body.appendChild(stat);

    const g4 = document.createElement('div'); g4.className = 'mgroup-label'; g4.textContent = '정리';
    body.appendChild(g4);
    const l4 = document.createElement('div'); l4.className = 'menu-list';
    l4.appendChild(mk('trash', '모든 페이지 지우기', '', () => {
      openSheet('confirm', {
        title: '모든 페이지를 지울까요?',
        message: '사진과 꾸민 내용이 이 기기에서 모두 사라져요. 필요하면 먼저 JSON으로 백업해 두세요.',
        ok: '전부 지우기',
        run: () => {
          pushPast();
          state.doc = ensureDoc({ version: 1, pages: [newPage()], palette: state.doc.palette });
          state.index = 0; state.sel = null;
          render(); scheduleSave();
          toast('새 다이어리로 시작해요', '실행 취소', undo);
        }
      });
    }, 'danger'));
    body.appendChild(l4);
  }

  function buildHelpSheet(body) {
    setSheetTitle('이렇게 써요');
    const wrap = document.createElement('div');
    wrap.className = 'pal-note';
    wrap.style.fontSize = '12.5px';
    wrap.style.lineHeight = '1.75';
    wrap.innerHTML =
      '<b>사진</b> — 아래 사진 버튼으로 여러 장을 한 번에 붙일 수 있어요.<br>' +
      '<b>옮기기</b> — 손가락(마우스)으로 끌면 이동, 모서리 동그라미로 크기, 위쪽 동그라미로 회전, 두 손가락으로 확대·회전. 왼쪽·오른쪽 페이지 어디로나 옮길 수 있어요.<br>' +
      '<b>테이프</b> — 사진 모서리에 걸치면 오려 붙인 느낌이 나요. 내 테이프는 + 로 추가.<br>' +
      '<b>메모지</b> — 두 번 톡 누르거나 [글쓰기]로 글씨를 써요. 고딕·명조·손글씨 중에 고를 수 있어요.<br>' +
      '<b>글씨만</b> — 메모지에서 「글씨만 쓰기」를 누르면 종이 없이 글씨만 올릴 수 있어요.<br>' +
      '<b>페이지</b> — 날짜와 제목을 넣고, 펼침면을 더하거나 복제할 수 있어요.<br>' +
      '<b>저장</b> — 모든 변화는 자동 저장되고, JSON으로 백업할 수 있어요.<br>' +
      '<b>키보드</b> — ⌘Z 실행취소 · ⌘D 복제 · Delete 삭제 · 방향키 미세 이동 · [ ] 회전';
    body.appendChild(wrap);
    const p = document.createElement('p');
    p.className = 'pal-note';
    p.textContent = '아이폰에서는 사진을 길게 눌러 "사진에 저장"으로 PNG를 저장할 수 있어요.';
    body.appendChild(p);
  }

  /* confirm */
  function buildConfirmSheet(body, opts) {
    setSheetTitle(opts.title || '확인');
    const msg = document.createElement('p');
    msg.className = 'pal-note';
    msg.style.fontSize = '12.5px';
    msg.textContent = opts.message || '';
    body.appendChild(msg);
    const bar = document.createElement('div');
    bar.className = 'btnrow';
    bar.style.marginTop = '14px';
    const cancel = document.createElement('button');
    cancel.className = 'btn';
    cancel.textContent = '취소';
    cancel.addEventListener('click', closeSheet);
    const ok = document.createElement('button');
    ok.className = 'btn primary';
    ok.textContent = opts.ok || '확인';
    ok.addEventListener('click', () => { closeSheet(); setTimeout(() => opts.run && opts.run(), 60); });
    bar.appendChild(cancel); bar.appendChild(ok);
    body.appendChild(bar);
  }

  /* text editor */
  function buildTextSheet(body, opts) {
    const it = opts && opts.item;
    const fresh = !!(opts && opts.fresh);
    if (!it) { closeSheet(); return; }
    setSheetTitle('글쓰기');
    const tx = it.text || (it.text = { v: '', font: 'hand', size: 17, color: '#3B3733', align: 'left' });
    const snapBefore = snap();
    let touched = false;

    const ta = document.createElement('textarea');
    ta.className = 'txtarea';
    ta.placeholder = '메모지 위에 남길 말';
    ta.value = tx.v || '';
    ta.rows = 4;
    body.appendChild(ta);

    const rowFont = document.createElement('div');
    rowFont.className = 'ctrl-row';
    rowFont.innerHTML = '<span class="ctrl-label">글꼴</span>';
    const seg = document.createElement('div');
    seg.className = 'seg';
    ['hand', 'serif', 'sans'].forEach(f => {
      const b = document.createElement('button');
      b.textContent = FONT_LABEL[f];
      b.className = (tx.font || 'hand') === f ? 'on' : '';
      b.addEventListener('click', () => {
        tx.font = f; touched = true;
        Array.from(seg.children).forEach(c => c.classList.remove('on'));
        b.classList.add('on');
        live();
      });
      seg.appendChild(b);
    });
    rowFont.appendChild(seg);
    body.appendChild(rowFont);

    const rowSize = document.createElement('div');
    rowSize.className = 'ctrl-row';
    rowSize.innerHTML = '<span class="ctrl-label">크기</span>';
    const range = document.createElement('input');
    range.type = 'range'; range.className = 'sizer';
    range.min = '11'; range.max = '54'; range.step = '1'; range.value = String(tx.size || 17);
    const val = document.createElement('span');
    val.className = 'sizeval';
    val.textContent = String(tx.size || 17);
    range.addEventListener('input', () => { tx.size = +range.value; val.textContent = range.value; touched = true; live(); });
    rowSize.appendChild(range); rowSize.appendChild(val);
    body.appendChild(rowSize);

    const rowColor = document.createElement('div');
    rowColor.className = 'ctrl-row';
    rowColor.innerHTML = '<span class="ctrl-label">색</span>';
    const sw = document.createElement('div');
    sw.className = 'swatches';
    SWATCHES.forEach(c => {
      const b = document.createElement('button');
      b.className = 'sw' + ((tx.color || '').toLowerCase() === c.toLowerCase() ? ' on' : '');
      b.style.background = c;
      b.addEventListener('click', () => {
        tx.color = c; touched = true;
        Array.from(sw.children).forEach(x => x.classList.remove('on'));
        b.classList.add('on');
        live();
      });
      sw.appendChild(b);
    });
    rowColor.appendChild(sw);
    body.appendChild(rowColor);

    const rowAlign = document.createElement('div');
    rowAlign.className = 'ctrl-row';
    rowAlign.innerHTML = '<span class="ctrl-label">정렬</span>';
    const segA = document.createElement('div');
    segA.className = 'seg';
    [['left', '왼쪽'], ['center', '가운데'], ['right', '오른쪽']].forEach(([k, label]) => {
      const b = document.createElement('button');
      b.textContent = label;
      b.className = (tx.align || 'left') === k ? 'on' : '';
      b.addEventListener('click', () => {
        tx.align = k; touched = true;
        Array.from(segA.children).forEach(c => c.classList.remove('on'));
        b.classList.add('on');
        live();
      });
      segA.appendChild(b);
    });
    rowAlign.appendChild(segA);
    body.appendChild(rowAlign);

    const bar = document.createElement('div');
    bar.className = 'btnrow';
    bar.style.marginTop = '4px';
    const clear = document.createElement('button');
    clear.className = 'btn ghost';
    clear.textContent = '글씨 지우기';
    clear.addEventListener('click', () => { ta.value = ''; tx.v = ''; touched = true; live(); });
    const done = document.createElement('button');
    done.className = 'btn primary';
    done.innerHTML = '<svg><use href="#i-check"/></svg>완료';
    done.addEventListener('click', closeSheet);
    bar.appendChild(clear); bar.appendChild(done);
    body.appendChild(bar);

    function live() {
      tx.v = ta.value;
      const el = elOf(it.id);
      if (el) {
        const t = el.querySelector('.mtxt');
        if (t) { applyTextStyle(t, it); autoGrowText(it, el); }
      }
      scheduleSave();
    }
    ta.addEventListener('input', () => { touched = true; live(); ta.style.fontFamily = FONTS[tx.font]; });
    ta.style.fontFamily = FONTS[tx.font];

    ui.editing = it.id;
    // remember snapshot for undo if anything changed
    const closeWatcher = setInterval(() => {
      if (ui.sheet !== 'text') {
        clearInterval(closeWatcher);
        ui.editing = null;
        if (fresh && !((it.text && it.text.v) || '').trim()) {
          /* nothing was written → drop the empty box again */
          const pg = findPage(it.id);
          if (pg) pg.items = pg.items.filter(x => x.id !== it.id);
          if (state.sel === it.id) state.sel = null;
          render(); scheduleSave();
          return;
        }
        if (touched && snap() !== snapBefore) { pushPast(snapBefore); scheduleSave(); render(); }
      }
    }, 220);
    setTimeout(() => { try { ta.focus(); } catch (e) { } }, 260);
  }

  /* export preview */
  function buildExportSheet(body, opts) {
    setSheetTitle('내보낸 이미지');
    const wrap = document.createElement('div');
    wrap.className = 'exp-wrap';
    const img = document.createElement('img');
    img.src = opts.url;
    img.alt = '내보낸 다이어리 이미지';
    wrap.appendChild(img);
    const note = document.createElement('p');
    note.className = 'exp-note';
    note.textContent = opts.note || '이미지를 길게 누르면 사진 앱에 저장할 수 있어요.';
    wrap.appendChild(note);
    const acts = document.createElement('div');
    acts.className = 'exp-actions';
    const dl = document.createElement('button');
    dl.className = 'btn primary';
    dl.innerHTML = '<svg><use href="#i-download"/></svg>이미지 저장';
    dl.addEventListener('click', () => downloadURL(opts.url, opts.filename));
    const close = document.createElement('button');
    close.className = 'btn';
    close.textContent = '닫기';
    close.addEventListener('click', closeSheet);
    acts.appendChild(dl); acts.appendChild(close);
    wrap.appendChild(acts);
    body.appendChild(wrap);
  }

  function downloadURL(url, filename) {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename || 'tapo-diary.png';
    a.rel = 'noopener';
    document.body.appendChild(a);
    a.click();
    a.remove();
  }

  /* export JSON */
  function exportJSON() {
    const used = new Set();
    state.doc.pages.forEach(p => p.items.forEach(it => { if (it.assetId) used.add(it.assetId); }));
    ['tapes', 'memos', 'stickers'].forEach(k => (state.doc.palette[k] || []).forEach(e => { if (e.assetId) used.add(e.assetId); }));
    const assetMap = {};
    used.forEach(id => { if (assets[id]) assetMap[id] = assets[id].url; });
    const payload = {
      app: 'tapo-diary', version: 1, exportedAt: new Date().toISOString(),
      pages: state.doc.pages, palette: state.doc.palette, assets: assetMap
    };
    const blob = new Blob([JSON.stringify(payload)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const d = new Date();
    const name = 'tapo-diary-backup-' + d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '.json';
    downloadURL(url, name);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    toast('백업 파일을 만들었어요');
  }

  function importJSON() {
    const inp = $('#jsonInput');
    inp.value = '';
    inp.click();
  }
  $('#jsonInput').addEventListener('change', async e => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    try {
      const text = await f.text();
      const data = JSON.parse(text);
      if (!data || !Array.isArray(data.pages)) throw new Error('bad');
      openSheet('confirm', {
        title: '불러올까요?',
        message: '지금 다이어리를 이 백업 파일로 바꿔요. 지금 내용은 JSON으로 먼저 저장해 두면 안전해요.',
        ok: '불러오기',
        run: async () => {
          await applyImport(data);
        }
      });
    } catch (err) {
      toast('백업 파일을 읽을 수 없어요');
    }
  });

  async function applyImport(data) {
    pushPast();
    const oldPalette = state.doc.palette;
    for (const [id, url] of Object.entries(data.assets || {})) {
      if (!url || typeof url !== 'string') continue;
      try {
        const dim = await new Promise((res, rej) => {
          const im = new Image();
          im.onload = () => res({ w: im.naturalWidth, h: im.naturalHeight });
          im.onerror = rej;
          im.src = url;
        });
        const rec = { id, url, w: dim.w, h: dim.h, kind: 'imported', createdAt: Date.now() };
        assets[id] = rec;
        await dbPut('assets', rec, id).catch(() => { });
      } catch (e) { /* skip broken asset */ }
    }
    const doc = ensureDoc({
      version: 1,
      pages: data.pages,
      palette: data.palette || oldPalette
    });
    state.doc = doc;
    state.index = 0;
    state.sel = null;
    hist.past.length = 0; hist.future.length = 0;
    render(); await saveNow();
    toast('불러왔어요');
  }

  /* =========================================================
     PNG export (pure canvas)
     ========================================================= */
  const imgCache = new Map();
  function loadImg(url) {
    if (!url) return Promise.resolve(null);
    if (imgCache.has(url)) return imgCache.get(url);
    const p = new Promise((res, rej) => {
      const im = new Image();
      im.onload = () => res(im);
      im.onerror = () => rej(new Error('img'));
      im.src = url;
    });
    imgCache.set(url, p);
    return p;
  }

  function rrect(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function wrapLines(ctx, text, maxW) {
    const out = [];
    const paras = String(text || '').split('\n');
    for (const para of paras) {
      if (!para) { out.push(''); continue; }
      let line = '';
      const chars = Array.from(para);
      for (const ch of chars) {
        const test = line + ch;
        if (ctx.measureText(test).width > maxW && line) {
          out.push(line);
          line = ch;
        } else {
          line = test;
        }
      }
      out.push(line);
    }
    return out;
  }

  async function paintBook(ctx, ox, oy, s) {
    ctx.save();
    ctx.translate(ox, oy);
    ctx.scale(s, s);

    /* cover shadow + cover */
    ctx.save();
    ctx.shadowColor = 'rgba(92,70,54,.30)';
    ctx.shadowBlur = 34;
    ctx.shadowOffsetY = 14;
    const cg = ctx.createLinearGradient(-11, -11, SPREAD_W, SPREAD_H);
    cg.addColorStop(0, '#F4E7DC');
    cg.addColorStop(.55, '#EBDACD');
    cg.addColorStop(1, '#E2CEC0');
    ctx.fillStyle = cg;
    rrect(ctx, -11, -11, SPREAD_W + 22, SPREAD_H + 22, 28);
    ctx.fill();
    ctx.restore();

    /* pages */
    ctx.save();
    ctx.beginPath();
    rrect(ctx, 0, 0, SPREAD_W, SPREAD_H, 15);
    const pg = ctx.createLinearGradient(0, 0, SPREAD_W, 0);
    pg.addColorStop(0, '#FBF7EF');
    pg.addColorStop(.44, '#FCF9F2');
    pg.addColorStop(.5, '#F3ECE0');
    pg.addColorStop(.56, '#FCF9F2');
    pg.addColorStop(1, '#FBF7EF');
    ctx.fillStyle = pg;
    ctx.fill();
    ctx.restore();

    /* paper grain */
    ctx.save();
    ctx.beginPath();
    rrect(ctx, 0, 0, SPREAD_W, SPREAD_H, 15);
    ctx.clip();
    ctx.globalAlpha = .5;
    ctx.fillStyle = ctx.createPattern(window.TapoArt.grainCanvas(), 'repeat');
    ctx.fillRect(0, 0, SPREAD_W, SPREAD_H);
    ctx.globalAlpha = 1;
    ctx.restore();

    /* headers */
    const p = current();
    ctx.fillStyle = '#B98F7E';
    ctx.font = '15px "Nanum Pen Script", cursive';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(fmtDateLong(p.date), 36, 43);
    if (p.title) {
      ctx.fillStyle = '#A5836F';
      ctx.textAlign = 'right';
      ctx.fillText(p.title, PAGE_W * 2 - 36, 43);
    }

    /* spine */
    const sp = ctx.createLinearGradient(PAGE_W - 46, 0, PAGE_W + 46, 0);
    sp.addColorStop(0, 'rgba(110,84,60,0)');
    sp.addColorStop(.34, 'rgba(110,84,60,.05)');
    sp.addColorStop(.46, 'rgba(110,84,60,.13)');
    sp.addColorStop(.5, 'rgba(110,84,60,.17)');
    sp.addColorStop(.54, 'rgba(110,84,60,.13)');
    sp.addColorStop(.66, 'rgba(110,84,60,.05)');
    sp.addColorStop(1, 'rgba(110,84,60,0)');
    ctx.fillStyle = sp;
    ctx.fillRect(PAGE_W - 46, 0, 92, PAGE_H);
    ctx.strokeStyle = 'rgba(120,94,70,.26)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(PAGE_W + .5, 0);
    ctx.lineTo(PAGE_W + .5, PAGE_H);
    ctx.stroke();

    /* page edge */
    ctx.strokeStyle = 'rgba(150,122,98,.22)';
    ctx.lineWidth = 1;
    rrect(ctx, .5, .5, SPREAD_W - 1, SPREAD_H - 1, 15);
    ctx.stroke();

    /* items — one spread-wide layer, so a scrap can sit on either page or across the fold */
    ctx.save();
    rrect(ctx, 0, 0, SPREAD_W, SPREAD_H, 15);
    ctx.clip();
    for (const it of itemsOf()) {
      await drawItem(ctx, it);
    }
    ctx.restore();

    ctx.restore();
  }

  async function drawItem(ctx, it) {
    const cx = it.x + it.w / 2, cy = it.y + it.h / 2;
    ctx.save();
    ctx.globalAlpha = it.opacity == null ? 1 : it.opacity;
    ctx.translate(cx, cy);
    ctx.rotate((it.rot || 0) * Math.PI / 180);
    if (it.flip) ctx.scale(-1, 1);

    if (it.type !== 'text') {
      const img = await loadImg(assetURL(it));
      if (!img) { ctx.restore(); return; }
      if (it.type === 'photo') {
        ctx.shadowColor = 'rgba(60,45,30,.26)'; ctx.shadowBlur = 6; ctx.shadowOffsetY = 2;
      } else if (it.type === 'memo') {
        ctx.shadowColor = 'rgba(60,45,30,.22)'; ctx.shadowBlur = 7; ctx.shadowOffsetY = 3;
      } else if (it.type === 'sticker') {
        ctx.shadowColor = 'rgba(40,30,20,.24)'; ctx.shadowBlur = 5; ctx.shadowOffsetY = 2;
      } else {
        ctx.shadowColor = 'rgba(70,55,40,.14)'; ctx.shadowBlur = 4; ctx.shadowOffsetY = 1;
      }
      ctx.drawImage(img, -it.w / 2, -it.h / 2, it.w, it.h);
      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
    }

    if ((it.type === 'memo' || it.type === 'text') && it.text && it.text.v) {
      drawMemoText(ctx, it);
    }
    ctx.restore();
  }

  function drawMemoText(ctx, it) {
    const tx = it.text;
    const pad = memoPad(it);
    const padL = pad.l * it.w, padR = pad.r * it.w, padT = pad.t * it.h, padB = pad.b * it.h;
    const maxW = it.w - padL - padR;
    const size = tx.size || 17;
    const fam = FONTS[tx.font] || FONTS.hand;
    ctx.font = size + 'px ' + fam;
    ctx.fillStyle = tx.color || '#3B3733';
    ctx.textBaseline = 'top';
    const lines = wrapLines(ctx, tx.v, maxW);
    const lh = size * 1.36;
    const maxY = it.h - padB;
    let y = -it.h / 2 + padT;
    for (const ln of lines) {
      if (y + lh > -it.h / 2 + maxY + lh * .6) break;
      if (tx.align === 'center') { ctx.textAlign = 'center'; ctx.fillText(ln, -it.w / 2 + padL + maxW / 2, y); }
      else if (tx.align === 'right') { ctx.textAlign = 'right'; ctx.fillText(ln, it.w / 2 - padR, y); }
      else { ctx.textAlign = 'left'; ctx.fillText(ln, -it.w / 2 + padL, y); }
      y += lh;
    }
  }

  async function renderPNG(mode) {
    try { await document.fonts.load('16px "Nanum Pen Script"'); } catch (e) { }
    try { await document.fonts.ready; } catch (e) { }

    const insta = mode === 'insta';
    const W = insta ? 1080 : 2560;
    const H = insta ? 1350 : 1800;
    const c = document.createElement('canvas');
    c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, W, H);

    const bw = insta ? 940 : W - 48;
    const s = bw / SPREAD_W;
    const ox = (W - bw) / 2;
    const oy = (H - SPREAD_H * s) / 2;

    await paintBook(ctx, ox, oy, s);
    return c;
  }

  async function doExport(mode) {
    closeSheet();
    toast('이미지를 만들고 있어요…', null, null, 1400);
    try {
      const c = await renderPNG(mode);
      const d = new Date();
      const stamp = d.getFullYear() + pad2(d.getMonth() + 1) + pad2(d.getDate()) + '-' + (state.index + 1);
      const filename = 'tapo-diary-' + stamp + (mode === 'insta' ? '-insta' : '-spread') + '.png';
      const url = c.toDataURL('image/png');
      openSheet('export', {
        url,
        filename,
        note: mode === 'insta'
          ? '1080 × 1350 · 인스타그램 4:5 비율이에요. 길게 눌러 사진에 저장하거나 아래 버튼을 눌러 주세요.'
          : '2560 × 1800 · 고해상도 펼침면이에요. 길게 눌러 사진에 저장할 수 있어요.'
      });
    } catch (e) {
      toast('이미지를 만들지 못했어요');
    }
  }

  /* =========================================================
     toast
     ========================================================= */
  let toastTimer = null;
  function toast(msg, actionLabel, action, ms) {
    const t = els.toast, m = els.toastMsg, a = els.toastAct;
    m.textContent = msg;
    if (actionLabel && action) {
      a.hidden = false;
      a.textContent = actionLabel;
      a.onclick = () => { hideToast(); action(); };
    } else {
      a.hidden = true;
      a.onclick = null;
    }
    t.hidden = false;
    requestAnimationFrame(() => t.classList.add('show'));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(hideToast, ms || 2600);
  }
  function hideToast() {
    els.toast.classList.remove('show');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { els.toast.hidden = true; }, 220);
  }

  /* =========================================================
     zoom
     ========================================================= */
  const ZOOMS = [1, 1.5, 2];
  function cycleZoom() {
    const i = ZOOMS.indexOf(ui.zoom);
    ui.zoom = ZOOMS[(i + 1) % ZOOMS.length] || 1;
    layout();
    els.btnZoom.style.color = ui.zoom > 1 ? '#3A5673' : '';
    els.btnZoom.title = '확대 · ' + Math.round(ui.zoom * 100) + '%';
  }

  /* =========================================================
     keyboard
     ========================================================= */
  function onKey(e) {
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea') {
      if (e.key === 'Escape') e.target.blur();
      return;
    }
    const meta = e.metaKey || e.ctrlKey;
    if (meta && e.key.toLowerCase() === 'z') {
      e.preventDefault();
      if (e.shiftKey) redo(); else undo();
      return;
    }
    if (meta && e.key.toLowerCase() === 'd') {
      e.preventDefault(); if (state.sel) actDup(); return;
    }
    if (e.key === 'Escape') { if (ui.sheet) closeSheet(); else select(null); return; }
    if (!state.sel) return;
    const it = findItem(state.sel);
    if (!it) return;
    if (e.key === 'Backspace' || e.key === 'Delete') { e.preventDefault(); actDel(); return; }
    const step = e.shiftKey ? 10 : 1;
    if (e.key === 'ArrowLeft') { it.x -= step; }
    else if (e.key === 'ArrowRight') { it.x += step; }
    else if (e.key === 'ArrowUp') { it.y -= step; }
    else if (e.key === 'ArrowDown') { it.y += step; }
    else if (e.key === '[') { it.rot = (it.rot || 0) - (e.shiftKey ? 15 : 1); }
    else if (e.key === ']') { it.rot = (it.rot || 0) + (e.shiftKey ? 15 : 1); }
    else return;
    e.preventDefault();
    pushPast();
    clampToPage(it);
    applyLive(elOf(it.id), it);
    scheduleSave();
    updateQuickbarValues();
  }

  /* =========================================================
     boot
     ========================================================= */
  function cacheEls() {
    els.stagewrap = $('#stagewrap');
    els.stage = $('#stage');
    els.book = $('#book');
    els.selLayer = $('#selLayer');
    els.itemsLayer = $('#itemsLayer');
    els.pageL = $('#pageL');
    els.pageR = $('#pageR');
    els.hdL = $('#hdL');
    els.hdR = $('#hdR');
    els.metaDate = $('#metaDate');
    els.metaPage = $('#metaPage');
    els.emptyHint = $('#emptyHint');
    els.navPrev = $('#navPrev');
    els.navNext = $('#navNext');
    els.quickbar = $('#quickbar');
    els.qOpacity = $('#qOpacity');
    els.qRotate = $('#qRotate');
    els.sheet = $('#sheet');
    els.sheetBody = $('#sheetBody');
    els.sheetTitle = $('#sheetTitle');
    els.backdrop = $('#backdrop');
    els.toast = $('#toast');
    els.toastMsg = $('#toastMsg');
    els.toastAct = $('#toastAct');
    els.btnUndo = $('#btnUndo');
    els.btnRedo = $('#btnRedo');
    els.btnZoom = $('#btnZoom');
    els.btnMenu = $('#btnMenu');
  }

  /* =========================================================
     safe areas (iOS Safari can report 0 while drawing under the status bar)
     ========================================================= */
  function measureSafeInsets() {
    const d = document.createElement('div');
    d.style.cssText = 'position:fixed;left:0;top:0;width:0;height:0;visibility:hidden;pointer-events:none;' +
      'padding-top:env(safe-area-inset-top,0px);padding-bottom:env(safe-area-inset-bottom,0px);';
    document.body.appendChild(d);
    const cs = getComputedStyle(d);
    const top = parseFloat(cs.paddingTop) || 0;
    const bot = parseFloat(cs.paddingBottom) || 0;
    d.remove();
    return { top: top, bot: bot };
  }

  function applySafeInsets() {
    const m = measureSafeInsets();
    const iOS = /iPad|iPhone|iPod/.test(navigator.userAgent) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const standalone = (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
      navigator.standalone === true;
    let top = m.top, bot = m.bot;
    if (iOS && !standalone) {
      /* iOS 26 Safari can draw the page edge-to-edge under the status bar while
         still reporting a 0 top inset, so the clock would sit on the title bar.
         Fall back to this device's status-bar height in that case. */
      const ua = navigator.userAgent;
      const isPad = /iPad/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
      const devH = Math.round(Math.max(window.screen.width || 0, window.screen.height || 0));
      const est = isPad ? 24 : devH >= 850 ? 59 : devH >= 800 ? 50 : 20;
      if (top < est) top = est;
      if (bot < 8) bot = 8;
    }
    const root = document.documentElement.style;
    root.setProperty('--sat', top + 'px');
    root.setProperty('--sab', bot + 'px');
  }

  async function boot() {
    if (booted) return;
    booted = true;
    applySafeInsets();
    cacheEls();
    document.documentElement.style.setProperty('--noise', window.TapoArt.noiseCSS());

    try {
      db = await dbOpen();
      const rawAssets = await dbAll('assets');
      rawAssets.forEach(a => { if (a && a.id) assets[a.id] = a; });
      const req = await dbGet('doc', 'main');
      const rawVer = (req && req.version) || 1;
      state.doc = ensureDoc(req);
      state.index = clamp(state.doc.index || 0, 0, state.doc.pages.length - 1);
      if (rawVer < 2) saveNow();   /* persist the v1→v2 position shift right away */
    } catch (e) {
      storageOK = false;
      state.doc = ensureDoc(null);
    }

    render();
    layout();

    /* events */
    els.book.addEventListener('pointerdown', onDown, { passive: false });
    els.navPrev.addEventListener('click', () => goPage(-1));
    els.navNext.addEventListener('click', () => goPage(1));
    els.btnUndo.addEventListener('click', undo);
    els.btnRedo.addEventListener('click', redo);
    els.btnZoom.addEventListener('click', cycleZoom);
    els.btnMenu.addEventListener('click', () => openSheet('menu'));
    $('#sheetClose').addEventListener('click', closeSheet);
    els.backdrop.addEventListener('click', closeSheet);

    document.querySelectorAll('.tool').forEach(b => {
      b.addEventListener('click', () => {
        const k = b.dataset.sheet;
        if (k === 'photo') addPhotos();
        else openSheet(k);
      });
    });

    els.quickbar.addEventListener('click', e => {
      const b = e.target.closest('[data-q]');
      if (!b) return;
      const q = b.dataset.q;
      if (q === 'front') actFront();
      else if (q === 'back') actBack();
      else if (q === 'flip') actFlip();
      else if (q === 'dup') actDup();
      else if (q === 'del') actDel();
      else if (q === 'write') { const it = findItem(state.sel); if (it) openTextSheet(it); }
      else if (q === 'adjust') {
        const row = document.querySelector('#qSliders');
        row.hidden = !row.hidden;
        b.classList.toggle('on', !row.hidden);
      }
    });
    let sliderSnap = null;
    [els.qOpacity, els.qRotate].forEach(inp => {
      inp.addEventListener('pointerdown', () => { sliderSnap = snap(); });
      inp.addEventListener('focus', () => { if (!sliderSnap) sliderSnap = snap(); });
    });
    els.qOpacity.addEventListener('input', () => {
      const it = findItem(state.sel); if (!it) return;
      it.opacity = +els.qOpacity.value;
      const el = elOf(it.id); if (el) el.style.opacity = String(it.opacity);
    });
    els.qOpacity.addEventListener('change', () => {
      if (sliderSnap && sliderSnap !== snap()) pushPast(sliderSnap);
      sliderSnap = null; scheduleSave();
    });
    els.qRotate.addEventListener('input', () => {
      const it = findItem(state.sel); if (!it) return;
      it.rot = +els.qRotate.value;
      const el = elOf(it.id); if (el) el.style.transform = 'rotate(' + it.rot + 'deg)';
    });
    els.qRotate.addEventListener('change', () => {
      if (sliderSnap && sliderSnap !== snap()) pushPast(sliderSnap);
      sliderSnap = null; scheduleSave();
      updateQuickbarValues();
    });

    let rsz = null;
    window.addEventListener('resize', () => {
      clearTimeout(rsz);
      rsz = setTimeout(() => { applySafeInsets(); layout(); }, 120);
    });
    window.addEventListener('orientationchange', () => setTimeout(() => { applySafeInsets(); layout(); }, 260));
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', () => { applySafeInsets(); });
    }
    window.addEventListener('keydown', onKey);

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden') saveNow();
    });
    window.addEventListener('pagehide', saveNow);

    updateHistBtns();
    els.btnZoom.title = '확대 · 100%';

    if (!storageOK) toast('저장 공간을 열지 못했어요 · 화면은 그대로 쓸 수 있어요', null, null, 4000);

    if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      navigator.serviceWorker.register('sw.js').catch(() => {});
    }

    /* warm up art assets so the first palette open is instant */
    setTimeout(() => {
      try {
        window.TapoArt.TAPES.forEach(t => window.TapoArt.tape(t));
        window.TapoArt.MEMOS.forEach(m => window.TapoArt.memo(m));
        window.TapoArt.STICKERS.forEach(s => window.TapoArt.sticker(s));
      } catch (e) { }
    }, 300);
  }

  function goPage(delta) {
    const ni = state.index + delta;
    if (ni < 0 || ni >= state.doc.pages.length) return;
    state.index = ni;
    state.sel = null;
    els.book.classList.remove('flip-next', 'flip-prev');
    void els.book.offsetWidth;
    els.book.classList.add(delta > 0 ? 'flip-next' : 'flip-prev');
    render();
    scheduleSave();
  }

  function openTextSheet(it, opts) {
    openSheet('text', Object.assign({ item: it }, opts || {}));
  }

  document.addEventListener('DOMContentLoaded', boot);
  if (document.readyState !== 'loading') boot();
})();
