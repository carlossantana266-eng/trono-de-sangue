/* Trono de Sangue — Sistema Completo de Aceleradores v3 (speedups.js)
 * 100% isolado: persistência própria em localStorage ('trono_aceleradores_v1'),
 * sem sobrescrever trono_de_sangue_v2, trono_mundo_exp_v2, trono_citadel_systems_v1
 * ou qualquer outra chave existente.
 *
 * v3:
 * - Contagens ao vivo por categoria nos filtros da Loja (Todos/Geral/Obra/Treino/Cura/Ciência/Marcha),
 *   destaque visual claro para cartões com estoque (×N verde vs ×0 apagado) e migração defensiva de aliases.
 * - Sincronização de Ouro em tempo real (in-place, sem recriar DOM) no painel Aceleradores e na gaveta
 *   Acelerar, atualizando também o estado disabled dos botões ×1/×5 conforme o Ouro muda.
 * - Oculta #ts-le-embedded (Empório Real) enquanto a sub-aba Aceleradores estiver ativa.
 *
 * v2: Ícones ilustrados 3x2 de assets/world/sprites-aceleradores.png (fallback automático
 *     para assets/world/1798574600033.png e SVGs inline caso falhe), com recorte único em
 *     canvas offscreen, flood-fill branco apenas pelas bordas quando opaco, trim da bounding
 *     box e miniaturas em cache (dataURL) para Modal, Loja, Mochila/Espólios e drops.
 */
(function () {
  'use strict';

  if (window.TDS_SPEEDUPS && window.TDS_SPEEDUPS.__v3) return;

  const STORE_KEY = 'trono_aceleradores_v1';
  const SAVE_KEY = 'trono_de_sangue_v2';
  const STYLE_ID = 'ts-sp-styles';
  const OVERLAY_ID = 'ts-sp-overlay';
  const TOAST_ID = 'ts-sp-toast';
  const SHOP_BAR_ID = 'ts-sp-shop-tabs';
  const SHOP_PANEL_ID = 'ts-sp-shop-panel';
  const CITADEL_SHORTCUT_ID = 'ts-sp-citadel-btn';

  const origSetItem = Storage.prototype.setItem;

  const CATEGORIES = [
    { id: 'general',  name: 'Geral',      short: 'Geral',      color: '#facc15', bg: '#3b2e10', desc: 'Obras, treino, cura e pesquisa' },
    { id: 'build',    name: 'Construção', short: 'Obra',       color: '#fb923c', bg: '#3d2210', desc: 'Melhorias da Cidadela' },
    { id: 'train',    name: 'Treino',     short: 'Treino',     color: '#60a5fa', bg: '#132a47', desc: 'Infantaria, Arqueiros e Cavalaria' },
    { id: 'heal',     name: 'Cura',       short: 'Cura',       color: '#4ade80', bg: '#123322', desc: 'Hospital Militar' },
    { id: 'research', name: 'Pesquisa',   short: 'Ciência',    color: '#38bdf8', bg: '#102d42', desc: 'Árvore de Ciência na Academia' },
    { id: 'march',    name: 'Marcha',     short: 'Marcha',     color: '#f472b6', bg: '#3a162b', desc: 'Reduz % do tempo restante no Mundo' }
  ];

  const TIME_TIERS = [
    { id: '1m',  label: '1m',  ms: 60 * 1000,          genCost: 16,   specCost: 12 },
    { id: '5m',  label: '5m',  ms: 5 * 60 * 1000,      genCost: 60,   specCost: 45 },
    { id: '15m', label: '15m', ms: 15 * 60 * 1000,     genCost: 145,  specCost: 110 },
    { id: '30m', label: '30m', ms: 30 * 60 * 1000,     genCost: 250,  specCost: 195 },
    { id: '1h',  label: '1h',  ms: 60 * 60 * 1000,     genCost: 430,  specCost: 340 },
    { id: '3h',  label: '3h',  ms: 3 * 60 * 60 * 1000, genCost: 1020, specCost: 820 },
    { id: '8h',  label: '8h',  ms: 8 * 60 * 60 * 1000, genCost: 2280, specCost: 1850 }
  ];

  const CAT_PREFIX = {
    general: 'gen', build: 'bld', train: 'trn', heal: 'hel', research: 'res', march: 'march'
  };

  const CATALOG = [];
  const CATALOG_MAP = Object.create(null);

  ['general', 'build', 'train', 'heal', 'research'].forEach((cat) => {
    const meta = CATEGORIES.find((c) => c.id === cat);
    const pfx = CAT_PREFIX[cat];
    TIME_TIERS.forEach((t) => {
      const id = pfx + '_' + t.id;
      const item = {
        id, cat, tier: t.id, label: t.label,
        name: 'Acelerador ' + meta.short + ' ' + t.label,
        ms: t.ms, pct: 0,
        goldCost: cat === 'general' ? t.genCost : t.specCost,
        color: meta.color, bg: meta.bg
      };
      CATALOG.push(item);
      CATALOG_MAP[id] = item;
    });
  });

  [
    { id: 'march_25', tier: '25%', label: '25%', pct: 0.25, goldCost: 55,  name: 'Acelerador Marcha 25%' },
    { id: 'march_50', tier: '50%', label: '50%', pct: 0.50, goldCost: 100, name: 'Acelerador Marcha 50%' }
  ].forEach((m) => {
    const meta = CATEGORIES.find((c) => c.id === 'march');
    const item = {
      id: m.id, cat: 'march', tier: m.tier, label: m.label, name: m.name,
      ms: 0, pct: m.pct, goldCost: m.goldCost, color: meta.color, bg: meta.bg
    };
    CATALOG.push(item);
    CATALOG_MAP[item.id] = item;
  });

  // Kit inicial único de boas-vindas (concedido apenas 1 vez via welcomeGranted)
  const WELCOME_KIT = {
    gen_1m: 5, gen_5m: 3, gen_15m: 2, gen_1h: 1,
    bld_5m: 2, trn_5m: 2, hel_5m: 2, res_5m: 2,
    march_25: 3, march_50: 1
  };

  function getCatIconSvg(cat, label) {
    const meta = CATEGORIES.find((c) => c.id === cat) || CATEGORIES[0];
    const col = meta.color;
    const glyph =
      cat === 'build'    ? '<path d="M9 19l8-8M14 7l5 5-2 2-5-5 2-2zM7 17l3 3-2 2-3-3 2-2z" stroke="' + col + '" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' :
      cat === 'train'    ? '<path d="M8 20L19 9m0 0l-4-.5M19 9l.5 4M7 13l6 6M9 19l-2 2" stroke="' + col + '" stroke-width="2" fill="none" stroke-linecap="round" stroke-linejoin="round"/>' :
      cat === 'heal'     ? '<path d="M13 7v12M7 13h12" stroke="' + col + '" stroke-width="3" stroke-linecap="round"/>' :
      cat === 'research' ? '<path d="M10 6h6m-4 0v5l-4 7a1.5 1.5 0 0 0 1.3 2.2h7.4A1.5 1.5 0 0 0 18 18l-4-7V6" stroke="' + col + '" stroke-width="1.9" fill="none" stroke-linejoin="round"/><path d="M9.5 16h7" stroke="' + col + '" stroke-width="1.8" stroke-linecap="round"/>' :
      cat === 'march'    ? '<path d="M6 15l5-6 3 4 4-6 3 8H6z" stroke="' + col + '" stroke-width="1.9" fill="none" stroke-linejoin="round"/><path d="M5 19h14" stroke="' + col + '" stroke-width="1.9" stroke-linecap="round"/>' :
                           '<path d="M8 6h10M8 20h10M9 6c0 4 4 5.5 4 7s-4 3-4 7M17 6c0 4-4 5.5-4 7s4 3 4 7" stroke="' + col + '" stroke-width="1.9" fill="none" stroke-linecap="round" stroke-linejoin="round"/>';
    return '<svg viewBox="0 0 26 26" width="28" height="28" aria-hidden="true">' +
      '<rect x="1.5" y="1.5" width="23" height="23" rx="6" fill="' + meta.bg + '" stroke="' + col + '" stroke-width="1.5"/>' +
      glyph +
      (label ? '<rect x="3" y="17.5" width="20" height="7" rx="3" fill="rgba(8,12,22,0.88)"/><text x="13" y="22.8" text-anchor="middle" fill="#fef3c7" font-size="6.4" font-weight="800" font-family="Inter,system-ui,sans-serif">' + esc(label) + '</text>' : '') +
      '</svg>';
  }

  // ===== Folha 3x2 de Ícones Ilustrados (recorte único em canvas offscreen) =====
  const ICON_SHEET_CANDIDATES = [
    './assets/world/sprites-aceleradores.png',
    './assets/world/1798574600033.png'
  ];
  const ICON_GRID = [
    { id: 'general',  col: 0, row: 0 }, // Linha sup., esq.: ampulheta dourada alada com fita azul
    { id: 'build',    col: 1, row: 0 }, // Linha sup., centro: torre com martelo e compasso
    { id: 'train',    col: 2, row: 0 }, // Linha sup., dir.: espadas, escudo e elmo
    { id: 'heal',     col: 0, row: 1 }, // Linha inf., esq.: ampulheta verde com cálice e poção
    { id: 'research', col: 1, row: 1 }, // Linha inf., centro: ampulheta roxa com livro e pergaminho
    { id: 'march',    col: 2, row: 1 }  // Linha inf., dir.: ampulheta azul com bota alada e roda
  ];
  const ICON_THUMB_PX = 128;
  const ICON_WORK_MAX = 416;
  const iconDataUrls = Object.create(null);
  const iconsStatus = {
    state: 'idle', // 'idle' | 'loading' | 'ready' | 'fallback'
    loaded: false,
    src: null,
    bgRemoved: false,
    count: 0,
    errors: []
  };
  let iconSheetStarted = false;

  function isBrightNeutralWhite(r, g, b, a) {
    if (a < 18) return false;
    const mx = Math.max(r, g, b);
    const mn = Math.min(r, g, b);
    return r >= 230 && g >= 230 && b >= 230 && (mx - mn) <= 26;
  }

  // Remove branco sólido conectado SOMENTE às bordas externas (flood-fill BFS).
  // Se o recorte já tiver transparência nas bordas, preserva tudo (incluindo brilho/halo e reflexos internos).
  function removeBorderWhiteIfOpaque(ctx, w, h) {
    const imgData = ctx.getImageData(0, 0, w, h);
    const data = imgData.data;
    const stepX = Math.max(1, Math.floor(w / 6));
    const stepY = Math.max(1, Math.floor(h / 6));
    let sampled = 0, transparentCnt = 0, whiteCnt = 0;

    const inspectPt = (px, py) => {
      const off = (py * w + px) * 4;
      const r = data[off], g = data[off + 1], b = data[off + 2], a = data[off + 3];
      sampled++;
      if (a < 20) transparentCnt++;
      else if (isBrightNeutralWhite(r, g, b, a)) whiteCnt++;
    };
    for (let x = 0; x < w; x += stepX) { inspectPt(x, 0); inspectPt(x, h - 1); }
    for (let y = 0; y < h; y += stepY) { inspectPt(0, y); inspectPt(w - 1, y); }

    if (sampled === 0 || (transparentCnt / sampled) >= 0.25) return false;
    if ((whiteCnt / sampled) < 0.65) return false;

    const total = w * h;
    const visited = new Uint8Array(total);
    const q = new Int32Array(total);
    let qHead = 0, qTail = 0;

    const enqueue = (idx) => {
      if (visited[idx]) return;
      const off = idx * 4;
      const a = data[off + 3];
      if (a >= 20 && !isBrightNeutralWhite(data[off], data[off + 1], data[off + 2], a)) return;
      visited[idx] = 1;
      q[qTail++] = idx;
    };

    for (let x = 0; x < w; x++) { enqueue(x); enqueue((h - 1) * w + x); }
    for (let y = 1; y < h - 1; y++) { enqueue(y * w); enqueue(y * w + (w - 1)); }

    while (qHead < qTail) {
      const idx = q[qHead++];
      const off = idx * 4;
      data[off + 3] = 0;
      const x = idx % w;
      const y = (idx - x) / w;
      if (x > 0) enqueue(idx - 1);
      if (x < w - 1) enqueue(idx + 1);
      if (y > 0) enqueue(idx - w);
      if (y < h - 1) enqueue(idx + w);
    }
    ctx.putImageData(imgData, 0, 0);
    return true;
  }

  function findAlphaBBox(ctx, w, h) {
    const data = ctx.getImageData(0, 0, w, h).data;
    let minX = w, minY = h, maxX = -1, maxY = -1;
    for (let y = 0; y < h; y++) {
      const rowOff = y * w * 4;
      for (let x = 0; x < w; x++) {
        if (data[rowOff + x * 4 + 3] > 16) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
    if (maxX < minX || maxY < minY) return null;
    const pad = 2;
    minX = Math.max(0, minX - pad);
    minY = Math.max(0, minY - pad);
    maxX = Math.min(w - 1, maxX + pad);
    maxY = Math.min(h - 1, maxY + pad);
    return { x: minX, y: minY, w: maxX - minX + 1, h: maxY - minY + 1 };
  }

  function sliceIconSheet(img, srcUrl) {
    const iw = img.naturalWidth || img.width || 0;
    const ih = img.naturalHeight || img.height || 0;
    if (iw < 60 || ih < 40) return 0;

    const cellW = Math.floor(iw / 3);
    const cellH = Math.floor(ih / 2);
    const workScale = Math.min(1, ICON_WORK_MAX / Math.max(cellW, cellH));
    const workW = Math.max(16, Math.round(cellW * workScale));
    const workH = Math.max(16, Math.round(cellH * workScale));

    const workCanvas = document.createElement('canvas');
    workCanvas.width = workW;
    workCanvas.height = workH;
    const wCtx = workCanvas.getContext('2d');

    const thumbCanvas = document.createElement('canvas');
    thumbCanvas.width = ICON_THUMB_PX;
    thumbCanvas.height = ICON_THUMB_PX;
    const tCtx = thumbCanvas.getContext('2d');

    if (!wCtx || !tCtx || typeof thumbCanvas.toDataURL !== 'function') return 0;

    let count = 0;
    let anyBgRemoved = false;

    for (let i = 0; i < ICON_GRID.length; i++) {
      const slot = ICON_GRID[i];
      wCtx.clearRect(0, 0, workW, workH);
      wCtx.imageSmoothingEnabled = true;
      wCtx.imageSmoothingQuality = 'high';
      wCtx.drawImage(img, slot.col * cellW, slot.row * cellH, cellW, cellH, 0, 0, workW, workH);

      if (removeBorderWhiteIfOpaque(wCtx, workW, workH)) anyBgRemoved = true;
      const bb = findAlphaBBox(wCtx, workW, workH);
      if (!bb || bb.w < 4 || bb.h < 4) continue;

      tCtx.clearRect(0, 0, ICON_THUMB_PX, ICON_THUMB_PX);
      tCtx.imageSmoothingEnabled = true;
      tCtx.imageSmoothingQuality = 'high';
      const inner = ICON_THUMB_PX - 6;
      const fit = Math.min(inner / bb.w, inner / bb.h);
      const dw = Math.max(1, bb.w * fit);
      const dh = Math.max(1, bb.h * fit);
      const dx = (ICON_THUMB_PX - dw) * 0.5;
      const dy = (ICON_THUMB_PX - dh) * 0.5;
      tCtx.drawImage(workCanvas, bb.x, bb.y, bb.w, bb.h, dx, dy, dw, dh);

      const url = thumbCanvas.toDataURL('image/png');
      if (url && url.indexOf('data:image/') === 0) {
        iconDataUrls[slot.id] = url;
        count++;
      }
    }

    if (count > 0) {
      iconsStatus.state = 'ready';
      iconsStatus.loaded = true;
      iconsStatus.src = srcUrl;
      iconsStatus.bgRemoved = anyBgRemoved;
      iconsStatus.count = count;
    }
    return count;
  }

  function renderIconInner(cat, label, sizePx, showBadge) {
    const meta = CATEGORIES.find((c) => c.id === cat) || CATEGORIES[0];
    const sz = safeInt(sizePx, 38, 24, 64);
    const dataUrl = iconDataUrls[cat];
    if (dataUrl) {
      return '<img class="ts-sp-img" src="' + dataUrl + '" alt="' + esc(meta.name) + '" width="' + sz + '" height="' + sz + '" decoding="async" draggable="false" style="width:' + sz + 'px;height:' + sz + 'px;" />' +
        (showBadge && label
          ? '<span class="ts-sp-ico-lbl" style="border-color:' + meta.color + ';">' + esc(label) + '</span>'
          : '');
    }
    return getCatIconSvg(cat, showBadge ? label : '');
  }

  function getIconHtml(cat, label, sizePx, showBadge) {
    const sz = safeInt(sizePx, 38, 24, 64);
    const badgeFlag = showBadge === false ? '0' : '1';
    const cls = badgeFlag === '1' ? 'ts-sp-ico' : 'ts-sp-ico clean';
    return '<span class="' + cls + '" data-sp-ico-cat="' + esc(cat) + '" data-sp-ico-label="' + esc(label || '') + '" data-sp-ico-size="' + sz + '" data-sp-ico-badge="' + badgeFlag + '" style="width:' + sz + 'px;height:' + sz + 'px;">' +
      renderIconInner(cat, label, sz, badgeFlag === '1') +
    '</span>';
  }

  function upgradeRenderedIcons() {
    if (!iconsStatus.loaded || typeof document.querySelectorAll !== 'function') return;
    const nodes = document.querySelectorAll('[data-sp-ico-cat]');
    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      const cat = el.getAttribute('data-sp-ico-cat');
      if (!iconDataUrls[cat]) continue;
      const label = el.getAttribute('data-sp-ico-label') || '';
      const sz = safeInt(el.getAttribute('data-sp-ico-size'), 38, 24, 64);
      const showBadge = el.getAttribute('data-sp-ico-badge') !== '0';
      el.innerHTML = renderIconInner(cat, label, sz, showBadge);
    }
  }

  function loadIconSheet() {
    if (iconSheetStarted || typeof Image !== 'function') return;
    iconSheetStarted = true;
    iconsStatus.state = 'loading';
    let idx = 0;
    const tryNext = () => {
      if (idx >= ICON_SHEET_CANDIDATES.length) {
        iconsStatus.state = 'fallback';
        if (typeof console !== 'undefined' && typeof console.warn === 'function') {
          console.warn('[TDS-Speedups] Folha de ícones indisponível; mantendo SVGs fallback.', iconsStatus.errors);
        }
        return;
      }
      const candidate = ICON_SHEET_CANDIDATES[idx++];
      const img = new Image();
      img.decoding = 'async';
      img.onload = () => {
        try {
          const okCount = sliceIconSheet(img, candidate);
          if (okCount > 0) {
            upgradeRenderedIcons();
            return;
          }
          iconsStatus.errors.push(candidate + ' (slice=0)');
        } catch (err) {
          iconsStatus.errors.push(candidate + ' (' + (err && err.message ? err.message : 'erro') + ')');
        }
        tryNext();
      };
      img.onerror = () => {
        iconsStatus.errors.push(candidate);
        tryNext();
      };
      img.src = candidate;
    };
    tryNext();
  }

  function safeInt(v, fb, mn, mx) {
    const n = Math.floor(Number(v));
    if (!Number.isFinite(n)) return fb;
    let out = mn !== undefined ? Math.max(mn, n) : n;
    if (mx !== undefined) out = Math.min(mx, out);
    return out;
  }

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function formatNum(n) {
    return safeInt(n, 0, 0).toLocaleString('pt-BR');
  }

  function formatClock(ms) {
    const total = Math.max(0, Math.ceil((Number(ms) || 0) / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0') + ':' + String(s).padStart(2, '0');
  }

  function formatShortMs(ms) {
    const sec = Math.max(0, Math.round(ms / 1000));
    if (sec >= 3600) {
      const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60);
      return h + 'h' + (m > 0 ? (' ' + m + 'm') : '');
    }
    if (sec >= 60) {
      const m = Math.floor(sec / 60), s = sec % 60;
      return m + 'm' + (s > 0 ? (' ' + s + 's') : '');
    }
    return sec + 's';
  }

  // ===== Estado Persistido (trono_aceleradores_v1) =====
  function createDefaultState() {
    const inv = {};
    CATALOG.forEach((it) => { inv[it.id] = 0; });
    Object.keys(WELCOME_KIT).forEach((k) => { inv[k] = WELCOME_KIT[k]; });
    return {
      version: 1,
      welcomeGranted: true,
      inv,
      history: [],
      stats: { used: 0, bought: 0, dropped: 0 }
    };
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORE_KEY);
      if (!raw) {
        const fresh = createDefaultState();
        saveStateObj(fresh);
        return fresh;
      }
      const p = JSON.parse(raw);
      if (!p || typeof p !== 'object') {
        const fresh = createDefaultState();
        saveStateObj(fresh);
        return fresh;
      }
      const ALIAS_PREFIX = {
        geral: 'gen', general: 'gen',
        obra: 'bld', build: 'bld',
        treino: 'trn', train: 'trn',
        cura: 'hel', heal: 'hel',
        ciencia: 'res', research: 'res'
      };
      const inv = {};
      CATALOG.forEach((it) => {
        inv[it.id] = safeInt(p.inv && p.inv[it.id], 0, 0, 999999);
      });
      let migratedAlias = false;
      if (p.inv && typeof p.inv === 'object') {
        Object.keys(p.inv).forEach((rawKey) => {
          if (CATALOG_MAP[rawKey]) return;
          const m = /^([a-z]+)_(.+)$/i.exec(rawKey);
          if (!m) return;
          const pfx = ALIAS_PREFIX[m[1].toLowerCase()];
          if (!pfx) return;
          const canon = pfx + '_' + m[2].toLowerCase();
          if (!CATALOG_MAP[canon]) return;
          const extra = safeInt(p.inv[rawKey], 0, 0, 999999);
          if (extra > 0) {
            inv[canon] = Math.min(999999, inv[canon] + extra);
            migratedAlias = true;
          }
        });
      }
      let welcomeGranted = !!p.welcomeGranted;
      if (!welcomeGranted) {
        Object.keys(WELCOME_KIT).forEach((k) => { inv[k] = safeInt(inv[k], 0, 0) + WELCOME_KIT[k]; });
        welcomeGranted = true;
      }
      const out = {
        version: 1,
        welcomeGranted,
        inv,
        history: Array.isArray(p.history) ? p.history.slice(-40) : [],
        stats: {
          used: safeInt(p.stats && p.stats.used, 0, 0),
          bought: safeInt(p.stats && p.stats.bought, 0, 0),
          dropped: safeInt(p.stats && p.stats.dropped, 0, 0)
        }
      };
      if (!p.welcomeGranted || migratedAlias) saveStateObj(out);
      return out;
    } catch (_) {
      return createDefaultState();
    }
  }

  function saveStateObj(obj) {
    try {
      origSetItem.call(localStorage, STORE_KEY, JSON.stringify(obj));
    } catch (_) {}
  }

  let state = loadState();
  function saveState() { saveStateObj(state); syncCitadelCount(); syncShopGold(); }

  // ===== Bridge Segura de Ouro (prioriza window.TDS_GAME) =====
  function getGold() {
    try {
      if (window.TDS_GAME && typeof window.TDS_GAME.getGold === 'function') {
        return safeInt(window.TDS_GAME.getGold(), 0, 0);
      }
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const p = JSON.parse(raw);
        return safeInt(p && p.resources && p.resources.gold, 0, 0);
      }
    } catch (_) {}
    return 0;
  }

  function spendGold(amount) {
    const amt = safeInt(amount, 0, 0);
    if (amt <= 0) return true;
    try {
      if (window.TDS_GAME && typeof window.TDS_GAME.spendGold === 'function') {
        return !!window.TDS_GAME.spendGold(amt);
      }
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return false;
      const p = JSON.parse(raw);
      if (!p || !p.resources || safeInt(p.resources.gold, 0, 0) < amt) return false;
      p.resources.gold = safeInt(p.resources.gold, 0, 0) - amt;
      origSetItem.call(localStorage, SAVE_KEY, JSON.stringify(p));
      return true;
    } catch (_) {
      return false;
    }
  }

  function addItem(itemId, qty, source) {
    const it = CATALOG_MAP[itemId];
    const n = safeInt(qty, 0, 0, 9999);
    if (!it || n <= 0) return false;
    state.inv[itemId] = safeInt(state.inv[itemId], 0, 0, 999999) + n;
    if (source === 'drop') state.stats.dropped += n;
    saveState();
    try {
      if (activeView && overlayEl && overlayEl.style.display === 'flex') renderDrawer();
    } catch (_) {}
    return true;
  }

  function getQty(itemId) {
    return safeInt(state.inv && state.inv[itemId], 0, 0);
  }

  function getTotalCount() {
    let sum = 0;
    CATALOG.forEach((it) => { sum += getQty(it.id); });
    return sum;
  }

  function getCategoryCount(cat) {
    let sum = 0;
    CATALOG.forEach((it) => { if (it.cat === cat) sum += getQty(it.id); });
    return sum;
  }

  function getCompatibleItems(cat) {
    if (cat === 'march') {
      return CATALOG.filter((it) => it.cat === 'march');
    }
    const spec = CATALOG.filter((it) => it.cat === cat);
    const gen = CATALOG.filter((it) => it.cat === 'general');
    return spec.concat(gen);
  }

  // ===== Consulta / Aplicação em Todas as 5 Filas =====
  function getTargetInfo(target) {
    if (!target || !target.type) return null;
    const now = Date.now();
    if (target.type === 'build') {
      const g = window.TDS_GAME;
      if (g && typeof g.getBuildTask === 'function') {
        const t = g.getBuildTask();
        if (!t) return null;
        return {
          type: 'build', cat: 'build', title: 'Construção: ' + t.name,
          startedAt: t.startedAt, endsAt: t.endsAt,
          durationMs: Math.max(1000, t.durationMs || (t.endsAt - t.startedAt)),
          remMs: Math.max(0, t.endsAt - now)
        };
      }
      try {
        const raw = localStorage.getItem(SAVE_KEY);
        if (!raw) return null;
        const p = JSON.parse(raw);
        if (!p || !p.buildQueue) return null;
        const bq = p.buildQueue;
        return {
          type: 'build', cat: 'build', title: 'Construção: ' + bq.id,
          startedAt: bq.startedAt || (now - 1000), endsAt: bq.endsAt,
          durationMs: Math.max(1000, bq.endsAt - (bq.startedAt || (now - 1000))),
          remMs: Math.max(0, bq.endsAt - now)
        };
      } catch (_) { return null; }
    }
    if (target.type === 'train') {
      const cs = window.TDS_CITADEL_SYS;
      if (!cs || typeof cs.getState !== 'function') return null;
      const st = cs.getState();
      const b = st && st.barracks && st.barracks[target.cat || 'infantry'];
      const q = b && b.queue;
      if (!q) return null;
      const def = cs.getBarracksDefs ? cs.getBarracksDefs()[target.cat || 'infantry'] : null;
      return {
        type: 'train', cat: 'train', sub: target.cat || 'infantry',
        title: (def ? def.short : 'Quartel') + ': ' + q.qty + '× ' + q.name,
        startedAt: q.startedAt, endsAt: q.endsAt,
        durationMs: Math.max(1000, q.durationMs || (q.endsAt - q.startedAt)),
        remMs: Math.max(0, q.endsAt - now)
      };
    }
    if (target.type === 'heal') {
      const cs = window.TDS_CITADEL_SYS;
      if (!cs || typeof cs.getState !== 'function') return null;
      const q = cs.getState().hospital && cs.getState().hospital.queue;
      if (!q) return null;
      return {
        type: 'heal', cat: 'heal',
        title: 'Hospital: Curando ' + q.total + ' tropas',
        startedAt: q.startedAt, endsAt: q.endsAt,
        durationMs: Math.max(1000, q.durationMs || (q.endsAt - q.startedAt)),
        remMs: Math.max(0, q.endsAt - now)
      };
    }
    if (target.type === 'research') {
      const cs = window.TDS_CITADEL_SYS;
      if (!cs || typeof cs.getState !== 'function') return null;
      const q = cs.getState().science && cs.getState().science.queue;
      if (!q) return null;
      return {
        type: 'research', cat: 'research',
        title: 'Ciência: ' + q.name + ' → Nv.' + q.targetLv,
        startedAt: q.startedAt, endsAt: q.endsAt,
        durationMs: Math.max(1000, q.durationMs || (q.endsAt - q.startedAt)),
        remMs: Math.max(0, q.endsAt - now)
      };
    }
    if (target.type === 'march') {
      const we = window.TDS_WORLD_EXP;
      if (!we || typeof we.getMarchInfo !== 'function') return null;
      const mi = we.getMarchInfo(target.marchId);
      if (!mi) return null;
      const ph = mi.phase === 'outbound' ? 'Indo' : (mi.phase === 'acting' ? (mi.type === 'gather' ? 'Coleta' : (mi.type === 'aid' ? 'Reforço' : 'Combate')) : 'Voltando');
      return {
        type: 'march', cat: 'march', marchId: target.marchId,
        phase: mi.phase,
        title: 'Marcha (' + ph + '): ' + (mi.spotName || 'Alvo'),
        startedAt: mi.phaseStartAt, endsAt: mi.phaseEndAt,
        durationMs: Math.max(1000, mi.phaseEndAt - mi.phaseStartAt),
        remMs: Math.max(0, mi.remMs)
      };
    }
    return null;
  }

  function dispatchReduction(target, msOrPct, isPct) {
    if (target.type === 'build') {
      const ms = isPct ? 0 : Math.max(0, Math.round(msOrPct));
      if (window.TDS_GAME && typeof window.TDS_GAME.applyBuildSpeedup === 'function') {
        return !!window.TDS_GAME.applyBuildSpeedup(ms);
      }
      try {
        const raw = localStorage.getItem(SAVE_KEY);
        if (!raw) return false;
        const p = JSON.parse(raw);
        if (!p || !p.buildQueue) return false;
        p.buildQueue.endsAt -= ms;
        origSetItem.call(localStorage, SAVE_KEY, JSON.stringify(p));
        return true;
      } catch (_) { return false; }
    }
    if (target.type === 'train') {
      return !!(window.TDS_CITADEL_SYS && typeof window.TDS_CITADEL_SYS.speedupTraining === 'function' && window.TDS_CITADEL_SYS.speedupTraining(target.cat || 'infantry', msOrPct));
    }
    if (target.type === 'heal') {
      return !!(window.TDS_CITADEL_SYS && typeof window.TDS_CITADEL_SYS.speedupHealing === 'function' && window.TDS_CITADEL_SYS.speedupHealing(msOrPct));
    }
    if (target.type === 'research') {
      return !!(window.TDS_CITADEL_SYS && typeof window.TDS_CITADEL_SYS.speedupScience === 'function' && window.TDS_CITADEL_SYS.speedupScience(msOrPct));
    }
    if (target.type === 'march') {
      return !!(window.TDS_WORLD_EXP && typeof window.TDS_WORLD_EXP.speedupMarch === 'function' && window.TDS_WORLD_EXP.speedupMarch(target.marchId, isPct ? msOrPct : 0, isPct ? 0 : msOrPct));
    }
    return false;
  }

  function needsWasteConfirm(item, remMs) {
    if (!item || item.cat === 'march' || remMs <= 0) return false;
    const wasted = item.ms - remMs;
    return wasted >= 5 * 60 * 1000;
  }

  function useItemOnTarget(itemId, target, forceConfirm) {
    const item = CATALOG_MAP[itemId];
    if (!item) return { ok: false, msg: 'Acelerador inválido.' };
    const info = getTargetInfo(target);
    if (!info || info.remMs <= 0) return { ok: false, msg: 'Nenhuma tarefa ativa para acelerar.' };
    if (info.cat === 'march' && item.cat !== 'march') return { ok: false, msg: 'Use aceleradores de Marcha aqui.' };
    if (info.cat !== 'march' && item.cat !== info.cat && item.cat !== 'general') {
      return { ok: false, msg: 'Categoria incompatível.' };
    }
    if (getQty(itemId) <= 0) return { ok: false, msg: 'Saldo insuficiente. Compre com Ouro!' };
    if (!forceConfirm && needsWasteConfirm(item, info.remMs)) {
      return { ok: false, confirmWaste: true, wastedMs: item.ms - info.remMs, remMs: info.remMs };
    }

    const ok = dispatchReduction(target, item.cat === 'march' ? item.pct : item.ms, item.cat === 'march');
    if (!ok) return { ok: false, msg: 'Não foi possível aplicar agora.' };

    state.inv[itemId] = Math.max(0, getQty(itemId) - 1);
    state.stats.used += 1;
    state.history.push({
      ts: Date.now(),
      cat: item.cat,
      itemId: item.id,
      target: info.title,
      appliedMs: item.cat === 'march' ? Math.round(info.remMs * item.pct) : Math.min(info.remMs, item.ms)
    });
    if (state.history.length > 40) state.history = state.history.slice(-40);
    saveState();
    try {
      if (window.TDS_DAILY_MISSIONS && typeof window.TDS_DAILY_MISSIONS.recordEvent === 'function') {
        window.TDS_DAILY_MISSIONS.recordEvent('use_speedup', 1);
      }
    } catch (_) {}

    const after = getTargetInfo(target);
    const done = !after || after.remMs <= 0;
    const msg = done
      ? '⚡ ' + item.name + ' usado — tarefa concluída!'
      : '⚡ ' + item.name + ' aplicado! Falta ' + formatClock(after.remMs) + '.';
    return { ok: true, done, msg, remMs: after ? after.remMs : 0 };
  }

  // Combo automático "Completar": usa específicos menores primeiro, depois gerais (sem desperdício extremo)
  function autoCompleteTarget(target) {
    const info0 = getTargetInfo(target);
    if (!info0 || info0.remMs <= 0) return { ok: false, msg: 'Tarefa já está concluída.' };

    if (info0.cat === 'march') {
      // Para marchas, aplica 50% e/ou 25% disponíveis (no máximo 2 itens por clique para evitar queimar inventário inteiro)
      const order = ['march_50', 'march_25'];
      let usedCount = 0;
      const usedNames = [];
      for (let step = 0; step < 2; step++) {
        const cur = getTargetInfo(target);
        if (!cur || cur.remMs <= 500) break;
        const pick = order.find((id) => getQty(id) > 0);
        if (!pick) break;
        const r = useItemOnTarget(pick, target, true);
        if (!r.ok) break;
        usedCount++;
        usedNames.push(CATALOG_MAP[pick].label);
      }
      if (!usedCount) return { ok: false, msg: 'Sem aceleradores de Marcha disponíveis.' };
      return { ok: true, usedCount, msg: '⚡ Marcha acelerada (' + usedNames.join(' + ') + ')!' };
    }

    const pool = getCompatibleItems(info0.cat).slice().sort((a, b) => {
      const aSpec = a.cat === info0.cat ? 0 : 1;
      const bSpec = b.cat === info0.cat ? 0 : 1;
      if (aSpec !== bSpec) return aSpec - bSpec;
      return a.ms - b.ms;
    });

    const used = [];
    let guard = 0;
    while (guard++ < 60) {
      const cur = getTargetInfo(target);
      if (!cur || cur.remMs <= 0) break;
      const rem = cur.remMs;
      // 1) Tenta maior específico que NÃO desperdice (<= rem); senão menor específico disponível; depois o mesmo com Geral
      const avail = pool.filter((it) => getQty(it.id) > 0);
      if (!avail.length) break;

      const specAvail = avail.filter((it) => it.cat === info0.cat);
      const genAvail = avail.filter((it) => it.cat === 'general');
      const specNoWaste = specAvail.filter((it) => it.ms <= rem).sort((a, b) => b.ms - a.ms);
      const genNoWaste = genAvail.filter((it) => it.ms <= rem).sort((a, b) => b.ms - a.ms);
      const pick = specNoWaste[0]
        || genNoWaste[0]
        || specAvail.slice().sort((a, b) => a.ms - b.ms)[0]
        || genAvail.slice().sort((a, b) => a.ms - b.ms)[0];
      if (!pick) break;
      const r = useItemOnTarget(pick.id, target, true);
      if (!r.ok) break;
      used.push(pick.label);
      if (r.done) break;
    }
    if (!used.length) return { ok: false, msg: 'Você não tem aceleradores compatíveis. Compre na Loja!' };
    const end = getTargetInfo(target);
    const done = !end || end.remMs <= 0;
    return {
      ok: true,
      done,
      usedCount: used.length,
      msg: done
        ? '⚡ Concluído com ' + used.length + ' acelerador(es)!'
        : '⚡ ' + used.length + ' usado(s)! Restam ' + formatClock(end.remMs) + '.'
    };
  }

  function getItemPrice(item, qty) {
    const count = safeInt(qty, 1, 1, 99);
    if (!item) return 0;
    if (count === 5) return Math.floor(item.goldCost * 5 * 0.9);
    return item.goldCost * count;
  }

  function buyItem(itemId, qty) {
    const item = CATALOG_MAP[itemId];
    const count = safeInt(qty, 1, 1, 99);
    if (!item) return { ok: false, msg: 'Pacote inválido.' };
    const totalGold = getItemPrice(item, count);
    if (getGold() < totalGold) {
      return { ok: false, msg: 'Ouro insuficiente! Precisa de ' + formatNum(totalGold) + ' Ouro.' };
    }
    if (!spendGold(totalGold)) {
      return { ok: false, msg: 'Não foi possível debitar Ouro agora.' };
    }
    state.inv[itemId] = safeInt(state.inv[itemId], 0, 0, 999999) + count;
    state.stats.bought += count;
    saveState();
    try {
      if (window.TDS_GAME && typeof window.TDS_GAME.refreshUI === 'function') window.TDS_GAME.refreshUI();
    } catch (_) {}
    refreshShopPanel();
    const savedGold = count === 5 ? Math.max(0, item.goldCost * 5 - totalGold) : 0;
    return { ok: true, msg: 'Comprou ' + count + '× ' + item.name + ' por ' + formatNum(totalGold) + ' Ouro' + (savedGold > 0 ? (' (-10%, poupou ' + formatNum(savedGold) + ')!') : '!') };
  }

  // Drops naturais ao vencer feras, acampamentos e bots no mapa Mundo
  function rollBattleDrop(spot) {
    const isHigh = !!(spot && (spot.isBoss || spot.kind === 'bot' || (spot.level || 1) >= 5));
    const chance = isHigh ? 0.78 : 0.56;
    if (Math.random() > chance) return null;
    const table = isHigh
      ? [
          { id: 'gen_15m', w: 20 }, { id: 'gen_5m', w: 26 },
          { id: 'march_25', w: 20 }, { id: 'trn_5m', w: 12 },
          { id: 'bld_5m', w: 10 }, { id: 'hel_5m', w: 6 }, { id: 'res_5m', w: 6 }
        ]
      : [
          { id: 'gen_1m', w: 32 }, { id: 'gen_5m', w: 22 },
          { id: 'march_25', w: 16 }, { id: 'trn_5m', w: 9 },
          { id: 'bld_5m', w: 8 }, { id: 'hel_5m', w: 7 }, { id: 'res_5m', w: 6 }
        ];
    const totalW = table.reduce((s, x) => s + x.w, 0);
    let r = Math.random() * totalW;
    let chosenId = table[0].id;
    for (let i = 0; i < table.length; i++) {
      r -= table[i].w;
      if (r <= 0) { chosenId = table[i].id; break; }
    }
    const item = CATALOG_MAP[chosenId];
    if (!item) return null;
    addItem(chosenId, 1, 'drop');
    showToast('Drop: +1 ' + item.name + '!', 'win', item.cat, item.label);
    return item;
  }

  // ===== Estilos & Toast abaixo da barra de recursos (.hud-top) =====
  let overlayEl = null, drawerEl = null, toastEl = null, toastTimer = null;
  let activeView = null; // { mode: 'target', target } | { mode: 'backpack', cat }
  let pendingConfirmId = null;
  let tickTimer = null;
  let shopSubTab = 'classic'; // 'classic' | 'speedups'
  let shopCatFilter = 'all';

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = [
      '#' + OVERLAY_ID + ' { position: fixed; inset: 0; z-index: 1000018; display: none; align-items: flex-end; justify-content: center; background: rgba(2,6,16,0.78); backdrop-filter: blur(4px); padding: 0; box-sizing: border-box; }',
      '.ts-sp-drawer { width: 100%; max-width: 440px; max-height: 82dvh; display: flex; flex-direction: column; overflow: hidden; border-radius: 18px 18px 0 0; background: linear-gradient(180deg, #162238 0%, #0b1220 100%); border-top: 2px solid rgba(217,178,74,0.82); border-left: 1px solid rgba(217,178,74,0.38); border-right: 1px solid rgba(217,178,74,0.38); box-shadow: 0 -14px 40px rgba(0,0,0,0.78); color: #f1f5f9; font-family: "Inter", system-ui, sans-serif; box-sizing: border-box; padding-bottom: env(safe-area-inset-bottom, 8px); }',
      '.ts-sp-handle { width: 38px; height: 4px; border-radius: 999px; background: rgba(255,255,255,0.25); margin: 8px auto 2px; flex-shrink: 0; }',
      '.ts-sp-head { flex-shrink: 0; display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 8px 13px 9px; border-bottom: 1px solid rgba(217,178,74,0.26); }',
      '.ts-sp-head h3 { margin: 0; font: 700 14px/1.2 "Cinzel", Georgia, serif; color: #fef3c7; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }',
      '.ts-sp-x { width: 28px; height: 28px; border-radius: 50%; border: 1px solid rgba(255,255,255,0.24); background: rgba(255,255,255,0.08); color: #f8fafc; font-size: 13px; cursor: pointer; flex-shrink: 0; }',
      '.ts-sp-body { flex: 1 1 auto; min-height: 0; overflow-y: auto; overflow-x: hidden; -webkit-overflow-scrolling: touch; padding: 10px 12px 14px; display: flex; flex-direction: column; gap: 8px; }',
      '.ts-sp-task { background: rgba(10,16,28,0.82); border: 1px solid rgba(217,178,74,0.34); border-radius: 12px; padding: 9px 10px; display: flex; flex-direction: column; gap: 6px; }',
      '.ts-sp-row { display: flex; align-items: center; justify-content: space-between; gap: 6px; min-width: 0; }',
      '.ts-sp-clock { font-variant-numeric: tabular-nums; font-weight: 800; font-size: 14px; color: #fde047; flex-shrink: 0; }',
      '.ts-sp-bar { width: 100%; height: 7px; border-radius: 999px; background: rgba(255,255,255,0.12); overflow: hidden; }',
      '.ts-sp-fill { height: 100%; background: linear-gradient(90deg, #facc15, #4ade80); transition: width 0.18s linear; }',
      '.ts-sp-btn { border: 1px solid rgba(254,240,138,0.72); border-radius: 9px; padding: 8px 11px; background: linear-gradient(180deg, #facc15, #ca8a04); color: #1a1203; font: 800 11.5px/1 "Inter", system-ui, sans-serif; cursor: pointer; white-space: nowrap; }',
      '.ts-sp-btn:active { transform: scale(0.95); }',
      '.ts-sp-btn.green { background: linear-gradient(180deg, #4ade80, #16a34a); border-color: #bbf7d0; color: #052e16; }',
      '.ts-sp-btn.blue { background: linear-gradient(180deg, #38bdf8, #0284c7); border-color: #bae6fd; color: #082f49; }',
      '.ts-sp-btn.ghost { background: rgba(255,255,255,0.08); border-color: rgba(217,178,74,0.42); color: #fef3c7; }',
      '.ts-sp-btn.red { background: linear-gradient(180deg, #ef4444, #991b1b); border-color: #fca5a5; color: #fff; }',
      '.ts-sp-btn.sm { padding: 6px 9px; font-size: 10.5px; }',
      '.ts-sp-btn:disabled { opacity: 0.45; cursor: not-allowed; }',
      '.ts-sp-warn { background: rgba(127,29,29,0.45); border: 1px solid rgba(248,113,113,0.75); border-radius: 10px; padding: 8px 10px; font-size: 11px; color: #fee2e2; display: flex; flex-direction: column; gap: 6px; }',
      '.ts-sp-sec { font-size: 10.5px; font-weight: 800; letter-spacing: 0.03em; color: #fde68a; text-transform: uppercase; margin: 4px 0 0; }',
      '.ts-sp-item { display: flex; align-items: center; gap: 9px; padding: 7px 8px; border-radius: 11px; background: rgba(255,255,255,0.045); border: 1px solid rgba(217,178,74,0.22); min-width: 0; }',
      '.ts-sp-ico { position: relative; flex-shrink: 0; width: 40px; height: 40px; display: grid; place-items: center; }',
      '.ts-sp-ico.clean { width: 44px; height: 44px; }',
      '.ts-sp-ico .ts-sp-img { display: block; width: 100%; height: 100%; object-fit: contain; filter: drop-shadow(0 2px 4px rgba(0,0,0,0.55)); pointer-events: none; user-select: none; }',
      '.ts-sp-ico > svg { width: 100%; height: 100%; display: block; }',
      '.ts-sp-ico-lbl { position: absolute; left: 50%; bottom: -2px; transform: translateX(-50%); padding: 1px 4px; border-radius: 6px; background: rgba(8,12,22,0.94); border: 1px solid #facc15; color: #fef3c7; font: 800 8.5px/1.1 "Inter", system-ui, sans-serif; white-space: nowrap; letter-spacing: 0.01em; box-shadow: 0 2px 5px rgba(0,0,0,0.65); }',
      '.ts-sp-info { flex: 1 1 auto; min-width: 0; display: flex; flex-direction: column; gap: 2px; }',
      '.ts-sp-name { font-size: 11.4px; font-weight: 700; color: #f8fafc; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }',
      '.ts-sp-meta { font-size: 10px; color: #94a3b8; font-variant-numeric: tabular-nums; }',
      '.ts-sp-meta strong { color: #fde68a; }',
      '.ts-sp-tabs { display: flex; gap: 4px; overflow-x: auto; -webkit-overflow-scrolling: touch; padding-bottom: 2px; scrollbar-width: none; }',
      '.ts-sp-tabs::-webkit-scrollbar { display: none; }',
      '.ts-sp-tab { flex: 0 0 auto; border: 1px solid rgba(217,178,74,0.32); background: rgba(12,19,32,0.8); color: #cbd5e1; border-radius: 8px; padding: 6px 7px; font: 700 10px/1 "Inter", system-ui, sans-serif; cursor: pointer; white-space: nowrap; }',
      '.ts-sp-tab.active { background: linear-gradient(180deg, #facc15, #ca8a04); color: #191103; border-color: #fef08a; }',
      '.ts-sp-bp-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(100px, 1fr)); gap: 6px; }',
      '.ts-sp-bp-card { background: rgba(10,16,28,0.82); border: 1px solid rgba(217,178,74,0.24); border-radius: 10px; padding: 7px 6px; display: flex; flex-direction: column; align-items: center; gap: 3px; text-align: center; }',
      '.ts-sp-bp-card.empty { opacity: 0.46; }',
      '.ts-sp-shop-bar { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 5px; margin: 0 0 10px; }',
      '.ts-sp-shop-bar .ts-sp-tab { text-align: center; padding: 7px 4px; font-size: 9.8px; overflow: hidden; text-overflow: ellipsis; }',
      '.ts-sp-shop-panel { display: flex; flex-direction: column; gap: 8px; padding-bottom: 22px; }',
      '.ts-sp-shop-card { background: rgba(17,26,44,0.94); border: 1px solid rgba(217,178,74,0.24); border-radius: 12px; padding: 9px 10px; display: flex; align-items: center; gap: 9px; min-width: 0; }',
      '.ts-sp-shop-card.has-stock { background: linear-gradient(90deg, rgba(22,52,38,0.72), rgba(17,26,44,0.96)); border-color: rgba(134,239,172,0.58); box-shadow: inset 3px 0 0 #4ade80; }',
      '.ts-sp-qty-badge { font-weight: 800; }',
      '.ts-sp-qty-badge.has { color: #86efac; }',
      '.ts-sp-qty-badge.zero { color: #64748b; }',
      '.ts-sp-shop-acts { display: flex; flex-direction: column; gap: 4px; flex-shrink: 0; }',
      '.ts-sp-shop-acts .ts-sp-btn { display: inline-flex; align-items: center; justify-content: center; gap: 4px; }',
      '.ts-sp-disc { display: inline-block; padding: 1px 4px; border-radius: 5px; background: rgba(22,163,74,0.32); border: 1px solid #4ade80; color: #bbf7d0; font: 800 8.6px/1.1 "Inter", system-ui, sans-serif; letter-spacing: 0.01em; }',
      '.ts-sp-btn:disabled .ts-sp-disc { opacity: 0.72; }',
      '#tab-shop #shop-inventory { display: flex !important; flex-wrap: nowrap !important; align-items: center !important; gap: 5px !important; margin: 0 0 6px !important; overflow-x: auto; scrollbar-width: none; -webkit-overflow-scrolling: touch; }',
      '#tab-shop #shop-inventory::-webkit-scrollbar { display: none; }',
      '#tab-shop #shop-inventory .inv-pill { flex: 0 0 auto; font-size: 9.8px !important; line-height: 1.15 !important; padding: 3px 7px !important; opacity: 0.88; white-space: nowrap; }',
      '.ts-sp-citadel-btn { margin-top: 8px; width: 100%; display: flex; align-items: center; justify-content: center; gap: 6px; border: 1px solid rgba(217,178,74,0.52); border-radius: 10px; padding: 8px 10px; background: linear-gradient(180deg, rgba(44,34,14,0.92), rgba(20,16,8,0.95)); color: #fde68a; font: 700 11.5px/1 "Inter", system-ui, sans-serif; cursor: pointer; }',
      '.ts-sp-citadel-btn:active { transform: scale(0.97); }',
      '#' + TOAST_ID + ' { position: fixed; top: calc(env(safe-area-inset-top, 0px) + 96px); left: 50%; transform: translateX(-50%) translateY(-10px); z-index: 1000024; opacity: 0; pointer-events: none; display: inline-flex; align-items: center; justify-content: center; gap: 8px; padding: 6px 13px; border-radius: 999px; max-width: calc(100vw - 24px); text-align: left; font: 700 11px/1.25 "Inter", system-ui, sans-serif; color: #fef3c7; background: rgba(15,23,42,0.96); border: 1px solid rgba(217,178,74,0.72); box-shadow: 0 8px 24px rgba(0,0,0,0.62); transition: opacity 0.2s, transform 0.2s; }',
      '#' + TOAST_ID + '.has-ico { padding: 5px 13px 5px 7px; }',
      '#' + TOAST_ID + '.show { opacity: 1; transform: translateX(-50%) translateY(0); }',
      '#' + TOAST_ID + '.win { border-color: #86efac; color: #dcfce7; }',
      '#' + TOAST_ID + '.err { border-color: #f87171; color: #fee2e2; }'
    ].join('\n');
    (document.head || document.documentElement).appendChild(style);
  }

  function showToast(msg, tone, iconCat, iconLabel) {
    if (!toastEl) {
      toastEl = document.createElement('div');
      toastEl.id = TOAST_ID;
      toastEl.setAttribute('role', 'status');
      toastEl.setAttribute('aria-live', 'polite');
      document.body.appendChild(toastEl);
    }
    try {
      const topHud = document.querySelector('.hud-top');
      if (topHud && typeof topHud.getBoundingClientRect === 'function') {
        const r = topHud.getBoundingClientRect();
        if (r && r.bottom > 20) toastEl.style.top = Math.round(r.bottom + 6) + 'px';
      }
    } catch (_) {}
    if (iconCat) {
      toastEl.innerHTML = getIconHtml(iconCat, iconLabel || '', 32, false) + '<span>' + esc(String(msg || '')) + '</span>';
    } else {
      toastEl.textContent = String(msg || '');
    }
    toastEl.className = 'show' + (iconCat ? ' has-ico' : '') + (tone === 'err' ? ' err' : (tone === 'win' ? ' win' : ''));
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { if (toastEl) toastEl.className = ''; }, 2900);
  }

  // ===== Gaveta / Modal de Aceleradores =====
  function ensureOverlay() {
    if (overlayEl) return;
    overlayEl = document.createElement('div');
    overlayEl.id = OVERLAY_ID;
    overlayEl.setAttribute('role', 'dialog');
    overlayEl.setAttribute('aria-modal', 'true');
    drawerEl = document.createElement('div');
    drawerEl.className = 'ts-sp-drawer';
    overlayEl.appendChild(drawerEl);
    overlayEl.addEventListener('click', (e) => { if (e.target === overlayEl) close(); });
    document.body.appendChild(overlayEl);
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && activeView) close(); });
  }

  function open(target) {
    injectStyles();
    ensureOverlay();
    pendingConfirmId = null;
    activeView = { mode: 'target', target: Object.assign({}, target) };
    overlayEl.style.display = 'flex';
    renderDrawer();
    startTick();
  }

  function openBackpack(cat) {
    injectStyles();
    ensureOverlay();
    pendingConfirmId = null;
    activeView = { mode: 'backpack', cat: cat || 'all' };
    overlayEl.style.display = 'flex';
    renderDrawer();
  }

  function close() {
    activeView = null;
    pendingConfirmId = null;
    if (tickTimer) { clearInterval(tickTimer); tickTimer = null; }
    if (overlayEl) overlayEl.style.display = 'none';
  }

  function startTick() {
    if (tickTimer) clearInterval(tickTimer);
    tickTimer = setInterval(() => {
      if (!activeView || activeView.mode !== 'target' || !overlayEl || overlayEl.style.display !== 'flex') return;
      const info = getTargetInfo(activeView.target);
      if (!info || info.remMs <= 0) {
        renderDrawer();
        return;
      }
      const cl = drawerEl.querySelector('#ts-sp-clock');
      const fl = drawerEl.querySelector('#ts-sp-fill');
      const dg = drawerEl.querySelector('#ts-sp-drawer-gold');
      if (cl) cl.textContent = formatClock(info.remMs);
      if (dg) dg.textContent = formatNum(getGold());
      if (fl) {
        const pct = Math.max(0, Math.min(100, ((info.durationMs - info.remMs) / Math.max(1, info.durationMs)) * 100));
        fl.style.width = pct.toFixed(1) + '%';
      }
    }, 250);
  }

  function renderItemRow(item, remMs, isTargetMode) {
    const qty = getQty(item.id);
    const subTxt = item.cat === 'march'
      ? ('Reduz <strong>' + item.label + '</strong> do tempo restante')
      : ('Reduz <strong>' + formatShortMs(item.ms) + '</strong>');
    let actHtml = '';
    if (isTargetMode) {
      if (qty > 0) {
        actHtml = '<button type="button" class="ts-sp-btn sm" data-sp-use="' + item.id + '">Usar</button>';
      } else {
        actHtml = '<button type="button" class="ts-sp-btn ghost sm" data-sp-buy-use="' + item.id + '">🪙 ' + formatNum(item.goldCost) + '</button>';
      }
    }
    return '<div class="ts-sp-item">' +
      getIconHtml(item.cat, item.label, 40, true) +
      '<div class="ts-sp-info">' +
        '<span class="ts-sp-name">' + esc(item.name) + '</span>' +
        '<span class="ts-sp-meta">' + subTxt + ' • Na mochila: <strong>×' + qty + '</strong></span>' +
      '</div>' +
      actHtml +
    '</div>';
  }

  function renderDrawer() {
    if (!activeView || !drawerEl) return;
    if (activeView.mode === 'backpack') {
      const cat = activeView.cat || 'all';
      drawerEl.innerHTML =
        '<div class="ts-sp-handle"></div>' +
        '<div class="ts-sp-head"><h3>⚡ Mochila de Aceleradores (' + formatNum(getTotalCount()) + ')</h3><button type="button" class="ts-sp-x" id="ts-sp-x">✕</button></div>' +
        '<div class="ts-sp-body">' + renderBackpackHtml(cat) + '</div>';
      drawerEl.querySelector('#ts-sp-x').addEventListener('click', close);
      bindBackpackEvents(drawerEl, (nextCat) => { activeView.cat = nextCat; renderDrawer(); });
      return;
    }

    const info = getTargetInfo(activeView.target);
    const gold = getGold();
    if (!info || info.remMs <= 0) {
      drawerEl.innerHTML =
        '<div class="ts-sp-handle"></div>' +
        '<div class="ts-sp-head"><h3>⚡ Acelerar Tarefa</h3><button type="button" class="ts-sp-x" id="ts-sp-x">✕</button></div>' +
        '<div class="ts-sp-body">' +
          '<div class="ts-sp-task" style="text-align:center;align-items:center;padding:18px 12px;">' +
            '<strong style="color:#86efac;font-size:14px;">✅ Tarefa concluída!</strong>' +
            '<span class="ts-sp-meta">Nenhum tempo restante nessa fila.</span>' +
            '<button type="button" class="ts-sp-btn green" id="ts-sp-done-close">Fechar</button>' +
          '</div>' +
        '</div>';
      drawerEl.querySelector('#ts-sp-x').addEventListener('click', close);
      const dc = drawerEl.querySelector('#ts-sp-done-close');
      if (dc) dc.addEventListener('click', close);
      return;
    }

    const pct = Math.max(0, Math.min(100, ((info.durationMs - info.remMs) / Math.max(1, info.durationMs)) * 100));
    const list = getCompatibleItems(info.cat);
    const specList = info.cat === 'march' ? list : list.filter((x) => x.cat === info.cat);
    const genList = info.cat === 'march' ? [] : list.filter((x) => x.cat === 'general');
    const confirmItem = pendingConfirmId ? CATALOG_MAP[pendingConfirmId] : null;
    const catMeta = CATEGORIES.find((c) => c.id === info.cat) || CATEGORIES[0];

    drawerEl.innerHTML =
      '<div class="ts-sp-handle"></div>' +
      '<div class="ts-sp-head"><h3>⚡ Acelerar ' + esc(catMeta.short) + '</h3><button type="button" class="ts-sp-x" id="ts-sp-x">✕</button></div>' +
      '<div class="ts-sp-body">' +
        '<div class="ts-sp-task">' +
          '<div class="ts-sp-row"><strong style="font-size:12px;color:#fef3c7;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">' + esc(info.title) + '</strong><span class="ts-sp-clock" id="ts-sp-clock">' + formatClock(info.remMs) + '</span></div>' +
          '<div class="ts-sp-bar"><div class="ts-sp-fill" id="ts-sp-fill" style="width:' + pct.toFixed(1) + '%;"></div></div>' +
          '<div class="ts-sp-row"><span class="ts-sp-meta">🪙 Seu Ouro: <strong id="ts-sp-drawer-gold">' + formatNum(gold) + '</strong></span><button type="button" class="ts-sp-btn green sm" id="ts-sp-auto">⚡ Completar</button></div>' +
        '</div>' +
        (confirmItem && needsWasteConfirm(confirmItem, info.remMs)
          ? '<div class="ts-sp-warn">' +
              '<span>⚠️ Usar <strong>' + esc(confirmItem.name) + '</strong> desperdiça <strong>' + formatShortMs(confirmItem.ms - info.remMs) + '</strong> (restam apenas ' + formatShortMs(info.remMs) + '). Confirmar?</span>' +
              '<div class="ts-sp-row" style="justify-content:flex-end;">' +
                '<button type="button" class="ts-sp-btn ghost sm" id="ts-sp-cancel-w">Cancelar</button>' +
                '<button type="button" class="ts-sp-btn red sm" id="ts-sp-confirm-w">Usar mesmo assim</button>' +
              '</div>' +
            '</div>'
          : '') +
        '<div class="ts-sp-sec">' + (info.cat === 'march' ? 'Aceleradores de Marcha' : ('Específicos de ' + esc(catMeta.name))) + '</div>' +
        specList.map((it) => renderItemRow(it, info.remMs, true)).join('') +
        (genList.length
          ? '<div class="ts-sp-sec">Aceleradores Gerais</div>' + genList.map((it) => renderItemRow(it, info.remMs, true)).join('')
          : '') +
      '</div>';

    drawerEl.querySelector('#ts-sp-x').addEventListener('click', close);
    const autoBtn = drawerEl.querySelector('#ts-sp-auto');
    if (autoBtn) autoBtn.addEventListener('click', () => {
      pendingConfirmId = null;
      const r = autoCompleteTarget(activeView.target);
      showToast(r.msg, r.ok ? 'win' : 'err');
      renderDrawer();
    });
    const cw = drawerEl.querySelector('#ts-sp-cancel-w');
    if (cw) cw.addEventListener('click', () => { pendingConfirmId = null; renderDrawer(); });
    const okw = drawerEl.querySelector('#ts-sp-confirm-w');
    if (okw) okw.addEventListener('click', () => {
      const id = pendingConfirmId;
      pendingConfirmId = null;
      const r = useItemOnTarget(id, activeView.target, true);
      showToast(r.msg, r.ok ? 'win' : 'err');
      renderDrawer();
    });
    drawerEl.querySelectorAll('[data-sp-use]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-sp-use');
        const r = useItemOnTarget(id, activeView.target, false);
        if (r.confirmWaste) { pendingConfirmId = id; renderDrawer(); return; }
        pendingConfirmId = null;
        showToast(r.msg, r.ok ? 'win' : 'err');
        renderDrawer();
      });
    });
    drawerEl.querySelectorAll('[data-sp-buy-use]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const id = btn.getAttribute('data-sp-buy-use');
        const r = buyItem(id, 1);
        showToast(r.msg, r.ok ? 'win' : 'err');
        renderDrawer();
      });
    });
  }

  // ===== Mochila agrupada por categoria (Espólios + Modal) =====
  function renderBackpackHtml(selectedCat) {
    const active = selectedCat || 'all';
    const tabs = '<div class="ts-sp-tabs">' +
      '<button type="button" class="ts-sp-tab' + (active === 'all' ? ' active' : '') + '" data-sp-bp-cat="all">Todos (' + getTotalCount() + ')</button>' +
      CATEGORIES.map((c) => '<button type="button" class="ts-sp-tab' + (active === c.id ? ' active' : '') + '" data-sp-bp-cat="' + c.id + '">' + esc(c.short) + ' (' + getCategoryCount(c.id) + ')</button>').join('') +
    '</div>';
    const catsToShow = active === 'all' ? CATEGORIES : CATEGORIES.filter((c) => c.id === active);
    const sections = catsToShow.map((c) => {
      const items = CATALOG.filter((it) => it.cat === c.id);
      const cards = items.map((it) => {
        const q = getQty(it.id);
        return '<div class="ts-sp-bp-card' + (q === 0 ? ' empty' : '') + '">' +
          getIconHtml(it.cat, it.label, 44, false) +
          '<span style="font-size:10px;font-weight:700;color:#f8fafc;">' + esc(it.label) + '</span>' +
          '<span style="font-size:11px;font-weight:800;color:' + (q > 0 ? '#fde047' : '#64748b') + ';">×' + formatNum(q) + '</span>' +
        '</div>';
      }).join('');
      return '<div class="ts-sp-sec">' + esc(c.name) + ' — <span style="color:#94a3b8;font-weight:600;text-transform:none;">' + esc(c.desc) + '</span></div>' +
        '<div class="ts-sp-bp-grid">' + cards + '</div>';
    }).join('');
    return tabs + sections +
      '<div class="ts-sp-row" style="margin-top:6px;"><span class="ts-sp-meta">🪙 Ouro: <strong>' + formatNum(getGold()) + '</strong></span><button type="button" class="ts-sp-btn ghost sm" data-sp-goto-shop="1">Comprar na Loja →</button></div>';
  }

  function bindBackpackEvents(container, onSwitchCat) {
    if (!container) return;
    container.querySelectorAll('[data-sp-bp-cat]').forEach((btn) => {
      btn.addEventListener('click', () => onSwitchCat(btn.getAttribute('data-sp-bp-cat')));
    });
    const go = container.querySelector('[data-sp-goto-shop]');
    if (go) go.addEventListener('click', () => {
      close();
      if (window.TDS_SALVAGE && typeof window.TDS_SALVAGE.close === 'function') {
        try { window.TDS_SALVAGE.close(); } catch (_) {}
      }
      const shopNav = document.querySelector('.nav-btn[data-tab="shop"]');
      if (shopNav && typeof shopNav.click === 'function') shopNav.click();
      shopSubTab = 'speedups';
      syncShopSubTabs();
    });
  }

  // ===== Sub-aba Aceleradores na Loja (sem remover itens originais!) =====
  function mountShopIntegration() {
    const shopTab = document.getElementById('tab-shop');
    const shopGrid = document.getElementById('shop-grid');
    if (!shopTab || !shopGrid || document.getElementById(SHOP_BAR_ID)) return;

    const bar = document.createElement('div');
    bar.id = SHOP_BAR_ID;
    bar.className = 'ts-sp-shop-bar';
    bar.innerHTML =
      '<button type="button" class="ts-sp-tab active" data-sp-stab="classic">🛍️ Itens Reais</button>' +
      '<button type="button" class="ts-sp-tab" data-sp-stab="speedups">⚡ Aceleradores</button>' +
      '<button type="button" class="ts-sp-tab" data-sp-stab="packs">🎁 Pacotes</button>';
    shopGrid.parentNode.insertBefore(bar, shopGrid);

    const panel = document.createElement('div');
    panel.id = SHOP_PANEL_ID;
    panel.className = 'ts-sp-shop-panel';
    panel.style.display = 'none';
    shopGrid.parentNode.insertBefore(panel, shopGrid.nextSibling);

    bar.querySelectorAll('[data-sp-stab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        shopSubTab = btn.getAttribute('data-sp-stab');
        syncShopSubTabs();
      });
    });
    syncShopSubTabs();
  }

  function syncShopSubTabs() {
    const shopTab = document.getElementById('tab-shop');
    const bar = document.getElementById(SHOP_BAR_ID);
    const shopGrid = document.getElementById('shop-grid');
    const panel = document.getElementById(SHOP_PANEL_ID);
    if (!bar || !shopGrid || !panel) return;
    if (shopTab) shopTab.setAttribute('data-sp-subtab', shopSubTab);
    bar.querySelectorAll('[data-sp-stab]').forEach((b) => {
      b.classList.toggle('active', b.getAttribute('data-sp-stab') === shopSubTab);
    });
    const emporio = document.getElementById('ts-le-embedded');
    const packsPanel = document.getElementById('ts-hg-packs-panel');
    if (shopSubTab === 'speedups') {
      shopGrid.style.display = 'none';
      if (emporio) emporio.style.display = 'none';
      if (packsPanel) packsPanel.style.display = 'none';
      panel.style.display = 'flex';
      refreshShopPanel();
    } else if (shopSubTab === 'packs') {
      shopGrid.style.display = 'none';
      if (emporio) emporio.style.display = 'none';
      panel.style.display = 'none';
      if (window.TDS_HEROES && typeof window.TDS_HEROES.refreshPacksPanel === 'function') {
        window.TDS_HEROES.refreshPacksPanel();
      }
      const pk = document.getElementById('ts-hg-packs-panel');
      if (pk) pk.style.display = 'flex';
    } else {
      shopGrid.style.display = '';
      if (emporio) emporio.style.display = '';
      if (packsPanel) packsPanel.style.display = 'none';
      panel.style.display = 'none';
    }
    if (window.TDS_LOJA_EXTRA) {
      if (typeof window.TDS_LOJA_EXTRA.syncVisibility === 'function') window.TDS_LOJA_EXTRA.syncVisibility();
      if (shopSubTab === 'classic' && typeof window.TDS_LOJA_EXTRA.syncGold === 'function') window.TDS_LOJA_EXTRA.syncGold();
    }
  }

  function syncShopGold() {
    const panel = document.getElementById(SHOP_PANEL_ID);
    if (!panel || panel.style.display === 'none') return;
    const gold = getGold();
    const goldEl = panel.querySelector('#ts-sp-shop-gold');
    if (goldEl) {
      const txt = formatNum(gold);
      if (goldEl.textContent !== txt) goldEl.textContent = txt;
    }
    const totalEl = panel.querySelector('#ts-sp-shop-total');
    if (totalEl) {
      const txt = formatNum(getTotalCount());
      if (totalEl.textContent !== txt) totalEl.textContent = txt;
    }
    const scatBtns = panel.querySelectorAll('[data-sp-scat]');
    for (let i = 0; i < scatBtns.length; i++) {
      const btn = scatBtns[i];
      const cat = btn.getAttribute('data-sp-scat');
      if (cat === 'all') {
        const t = 'Todos (' + formatNum(getTotalCount()) + ')';
        if (btn.textContent !== t) btn.textContent = t;
      } else {
        const meta = CATEGORIES.find((c) => c.id === cat);
        if (meta) {
          const t = meta.short + ' (' + formatNum(getCategoryCount(cat)) + ')';
          if (btn.textContent !== t) btn.textContent = t;
        }
      }
    }
    const qtyEls = panel.querySelectorAll('[data-sp-qty-id]');
    for (let i = 0; i < qtyEls.length; i++) {
      const qe = qtyEls[i];
      const q = getQty(qe.getAttribute('data-sp-qty-id'));
      const t = '×' + formatNum(q);
      if (qe.textContent !== t) qe.textContent = t;
      qe.className = 'ts-sp-qty-badge ' + (q > 0 ? 'has' : 'zero');
      const card = qe.closest ? qe.closest('.ts-sp-shop-card') : null;
      if (card && card.classList) card.classList.toggle('has-stock', q > 0);
    }
    const buyBtns = panel.querySelectorAll('[data-sp-buy]');
    for (let i = 0; i < buyBtns.length; i++) {
      const b = buyBtns[i];
      const item = CATALOG_MAP[b.getAttribute('data-sp-buy')];
      if (!item) continue;
      const qty = safeInt(b.getAttribute('data-qty'), 1, 1, 99);
      const shouldDisable = gold < getItemPrice(item, qty);
      if (b.disabled !== shouldDisable) b.disabled = shouldDisable;
    }
  }

  function refreshShopPanel() {
    const panel = document.getElementById(SHOP_PANEL_ID);
    if (!panel || panel.style.display === 'none') return;
    const emporio = document.getElementById('ts-le-embedded');
    if (shopSubTab === 'speedups' && emporio) emporio.style.display = 'none';
    const gold = getGold();
    const list = shopCatFilter === 'all' ? CATALOG : CATALOG.filter((it) => it.cat === shopCatFilter);
    panel.innerHTML =
      '<div class="ts-sp-row"><span class="ts-sp-meta">🪙 Seu Ouro: <strong id="ts-sp-shop-gold">' + formatNum(gold) + '</strong></span><span class="ts-sp-meta">Mochila: <strong id="ts-sp-shop-total">' + formatNum(getTotalCount()) + '</strong></span></div>' +
      '<div class="ts-sp-tabs">' +
        '<button type="button" class="ts-sp-tab' + (shopCatFilter === 'all' ? ' active' : '') + '" data-sp-scat="all">Todos (' + formatNum(getTotalCount()) + ')</button>' +
        CATEGORIES.map((c) => '<button type="button" class="ts-sp-tab' + (shopCatFilter === c.id ? ' active' : '') + '" data-sp-scat="' + c.id + '">' + esc(c.short) + ' (' + formatNum(getCategoryCount(c.id)) + ')</button>').join('') +
      '</div>' +
      list.map((it) => {
        const q = getQty(it.id);
        const c1 = getItemPrice(it, 1), c5 = getItemPrice(it, 5);
        return '<div class="ts-sp-shop-card' + (q > 0 ? ' has-stock' : '') + '">' +
          getIconHtml(it.cat, it.label, 42, true) +
          '<div class="ts-sp-info">' +
            '<span class="ts-sp-name">' + esc(it.name) + '</span>' +
            '<span class="ts-sp-meta">Mochila: <strong class="ts-sp-qty-badge ' + (q > 0 ? 'has' : 'zero') + '" data-sp-qty-id="' + it.id + '">×' + formatNum(q) + '</strong> • ' + (it.cat === 'march' ? ('-' + it.label + ' restante') : ('-' + formatShortMs(it.ms))) + '</span>' +
          '</div>' +
          '<div class="ts-sp-shop-acts">' +
            '<button type="button" class="ts-sp-btn sm" data-sp-buy="' + it.id + '" data-qty="1"' + (gold < c1 ? ' disabled' : '') + '>×1 · ' + formatNum(c1) + '</button>' +
            '<button type="button" class="ts-sp-btn ghost sm" data-sp-buy="' + it.id + '" data-qty="5"' + (gold < c5 ? ' disabled' : '') + '><span>×5 · ' + formatNum(c5) + '</span><span class="ts-sp-disc">-10%</span></button>' +
          '</div>' +
        '</div>';
      }).join('');

    panel.querySelectorAll('[data-sp-scat]').forEach((b) => {
      b.addEventListener('click', () => { shopCatFilter = b.getAttribute('data-sp-scat'); refreshShopPanel(); });
    });
    panel.querySelectorAll('[data-sp-buy]').forEach((b) => {
      b.addEventListener('click', () => {
        const r = buyItem(b.getAttribute('data-sp-buy'), safeInt(b.getAttribute('data-qty'), 1, 1, 99));
        showToast(r.msg, r.ok ? 'win' : 'err');
      });
    });
  }

  // Atalho discreto na Cidadela (abaixo do card de Fila de Construção) para abrir a mochila
  function mountCitadelShortcut() {
    if (document.getElementById(CITADEL_SHORTCUT_ID)) return;
    const dash = document.querySelector('#tab-citadel .kingdom-dashboard');
    if (!dash) return;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.id = CITADEL_SHORTCUT_ID;
    btn.className = 'ts-sp-citadel-btn';
    btn.innerHTML = '⚡ Mochila de Aceleradores (<span id="ts-sp-citadel-cnt">' + formatNum(getTotalCount()) + '</span>)';
    btn.addEventListener('click', () => openBackpack('all'));
    dash.appendChild(btn);
  }

  function syncCitadelCount() {
    const el = document.getElementById('ts-sp-citadel-cnt');
    if (el) el.textContent = formatNum(getTotalCount());
  }

  function init() {
    injectStyles();
    mountShopIntegration();
    mountCitadelShortcut();
    loadIconSheet();

    // Fallback seguro caso algum <img> falhe após renderizado
    if (typeof document.addEventListener === 'function') {
      document.addEventListener('error', (ev) => {
        const img = ev && ev.target;
        if (!img || !img.classList || !img.classList.contains('ts-sp-img')) return;
        const wrap = img.parentNode;
        if (!wrap || typeof wrap.getAttribute !== 'function') return;
        const cat = wrap.getAttribute('data-sp-ico-cat');
        if (!cat) return;
        const label = wrap.getAttribute('data-sp-ico-label') || '';
        const showBadge = wrap.getAttribute('data-sp-ico-badge') !== '0';
        delete iconDataUrls[cat];
        wrap.innerHTML = getCatIconSvg(cat, showBadge ? label : '');
      }, true);
    }

    // Atualiza contador na Cidadela e sub-aba Loja se o jogador trocar de aba
    document.querySelectorAll('.nav-btn[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        setTimeout(() => {
          syncCitadelCount();
          if (btn.getAttribute('data-tab') === 'shop') {
            syncShopSubTabs();
            syncShopGold();
          }
        }, 30);
      });
    });

    // Fallback de sincronização ao vivo (1s) caso o Ouro mude fora de game.js (ex: extras/liveops/mundo)
    setInterval(() => {
      const shopTab = document.getElementById('tab-shop');
      if (!shopTab || !shopTab.classList || !shopTab.classList.contains('active')) return;
      if (shopSubTab !== 'classic') {
        const emporio = document.getElementById('ts-le-embedded');
        if (emporio && emporio.style.display !== 'none') emporio.style.display = 'none';
        if (shopSubTab === 'speedups') syncShopGold();
      }
    }, 1000);
  }

  window.TDS_SPEEDUPS = {
    __v1: true,
    __v2: true,
    __v3: true,
    STORE_KEY,
    CATEGORIES,
    TIME_TIERS,
    CATALOG,
    iconsStatus,
    getState: () => state,
    getQty,
    getTotalCount,
    getCategoryCount,
    getCompatibleItems,
    addItem,
    getItemPrice,
    buyItem,
    useItemOnTarget,
    autoCompleteTarget,
    needsWasteConfirm,
    rollBattleDrop,
    getTargetInfo,
    getIconSvg: getCatIconSvg,
    getIconHtml,
    getIconUrl: (cat) => iconDataUrls[cat] || null,
    renderBackpackHtml,
    bindBackpackEvents,
    open,
    openBackpack,
    openShopTab: (sub) => {
      const shopNav = document.querySelector('.nav-btn[data-tab="shop"]');
      if (shopNav && typeof shopNav.click === 'function') shopNav.click();
      shopSubTab = (sub === 'packs' || sub === 'classic' || sub === 'speedups') ? sub : 'speedups';
      syncShopSubTabs();
    },
    close,
    syncShopGold,
    refreshShopPanel,
    toast: showToast
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
