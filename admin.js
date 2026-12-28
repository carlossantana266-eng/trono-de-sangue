(function () {
  const SAVE_KEY = 'trono_de_sangue_v2';
  const ADMIN_FLAG_KEY = 'trono_admin_dev';
  const SEMPRE_VISIVEL = false; // mude para true APENAS na sua cópia privada do APK

  try {
    const params = new URLSearchParams(window.location.search);
    if (params.get('admin') === '1') localStorage.setItem(ADMIN_FLAG_KEY, '1');
    if (params.get('admin') === '0') localStorage.removeItem(ADMIN_FLAG_KEY);
  } catch (_) {}

  window.ativarAdminTS = function () {
    localStorage.setItem(ADMIN_FLAG_KEY, '1');
    location.reload();
  };
  window.desativarAdminTS = function () {
    localStorage.removeItem(ADMIN_FLAG_KEY);
    location.reload();
  };

  let enabled = SEMPRE_VISIVEL;
  try {
    enabled = enabled || localStorage.getItem(ADMIN_FLAG_KEY) === '1';
  } catch (_) {}
  if (!enabled) return;

  const FIELD_LABELS = {
    'resources.gold': '⭐ Ouro (resources.gold)',
    'resources.food': '🌾 Comida (resources.food)',
    'resources.wood': '🪵 Madeira (resources.wood)',
    'resources.stone': '🪨 Pedra (resources.stone)',
    'resources.iron': '⛏️ Ferro (resources.iron)',
    'inventory.speedup15': '⏩ Acelerador 15m (inventory.speedup15)',
    'inventory.finishNow': '⚡ Concluir Agora (inventory.finishNow)',
    'troops.infantry': '🗡️ [Tropa] Infantaria',
    'troops.archers': '🏹 [Tropa] Arqueiros',
    'troops.cavalry': '🐎 [Tropa] Cavalaria',
    'techs.engineering': '📚 [Pesquisa] Engenharia',
    'techs.economy': '📚 [Pesquisa] Economia',
    'techs.tactics': '📚 [Pesquisa] Táticas',
    'levels.fortaleza': '🏰 [Prédio] Fortaleza',
    'levels.fazenda': '🌾 [Prédio] Fazenda',
    'levels.serraria': '🪵 [Prédio] Serraria',
    'levels.pedreira': '🪨 [Prédio] Pedreira',
    'levels.mina': '⛏️ [Prédio] Mina',
    'levels.moeda': '🏦 [Prédio] Casa Moeda',
    'levels.quartel': '⚔️ [Prédio] Quartel',
    'levels.academia': '🎓 [Prédio] Academia',
    'levels.forja': '🔨 [Prédio] Forja',
    'levels.muralha': '🧱 [Prédio] Muralha',
    'boss.level': '🐉 [Chefe] Nível',
    'boss.hp': '🐉 [Chefe] HP atual',
    'boss.maxHp': '🐉 [Chefe] HP máx.'
  };

  const FIELD_ORDER = Object.keys(FIELD_LABELS);
  const IGNORE_LEAF_RE = /(cooldown|until|time|stamp)$/i;

  function readSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (err) {
      console.error('[AdminTS] Erro ao ler save:', err);
      return null;
    }
  }

  function listNumericPaths(obj, prefix, depth, out) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj) || depth > 3) return out;
    Object.keys(obj).forEach((key) => {
      if (IGNORE_LEAF_RE.test(key)) return;
      const val = obj[key];
      const path = prefix.concat(key);
      const dot = path.join('.');
      if (typeof val === 'number' && Number.isFinite(val)) {
        out.push({ path, dot, label: FIELD_LABELS[dot] || dot, value: val });
      } else if (val && typeof val === 'object' && !Array.isArray(val)) {
        listNumericPaths(val, path, depth + 1, out);
      }
    });
    return out;
  }

  function getByPath(obj, path) {
    let cur = obj;
    for (let i = 0; i < path.length; i++) {
      if (!cur || typeof cur !== 'object') return undefined;
      cur = cur[path[i]];
    }
    return cur;
  }

  function setByPath(obj, path, value) {
    let cur = obj;
    for (let i = 0; i < path.length - 1; i++) {
      if (!cur[path[i]] || typeof cur[path[i]] !== 'object') return false;
      cur = cur[path[i]];
    }
    cur[path[path.length - 1]] = Math.max(0, Math.floor(value));
    return true;
  }

  function commitAndReload(updated) {
    const origSetItem = Storage.prototype.setItem;
    origSetItem.call(localStorage, SAVE_KEY, JSON.stringify(updated));
    Storage.prototype.setItem = function (k, v) {
      if (this === localStorage && k === SAVE_KEY) return;
      return origSetItem.call(this, k, v);
    };
    location.reload();
  }

  function injectStyles() {
    const style = document.createElement('style');
    style.textContent = `
      #ts-admin-btn {
        position: fixed; bottom: var(--ts-dock-bottom, 74px); left: 10px; z-index: 999998;
        background: rgba(36,28,19,.94); color: #f5d073; border: 1px solid #c9a24b;
        border-radius: 9px; padding: 6px 10px; font: 700 11px/1 system-ui, sans-serif;
        min-height: 28px; box-shadow: 0 3px 10px rgba(0,0,0,.55); cursor: pointer;
      }
      #ts-admin-overlay {
        position: fixed; inset: 0; z-index: 999999;
        background: rgba(0,0,0,.74); display: none;
        align-items: center; justify-content: center; padding: 12px; box-sizing: border-box;
      }
      #ts-admin-panel {
        width: 100%; max-width: 370px; max-height: 88vh; overflow-y: auto;
        background: #171310; color: #f0e6d2; border: 1px solid #c9a24b;
        border-radius: 14px; padding: 15px; font: 13px/1.4 system-ui, sans-serif;
        box-sizing: border-box; box-shadow: 0 12px 32px rgba(0,0,0,.78);
      }
      #ts-admin-panel h3 {
        margin: 0 0 10px; color: #f5d073; font-size: 16px;
        display: flex; justify-content: space-between; align-items: center;
      }
      #ts-admin-panel label { display: block; font-size: 12px; color: #cbbba0; margin: 10px 0 4px; }
      #ts-admin-panel select, #ts-admin-panel input, #ts-admin-panel textarea {
        width: 100%; box-sizing: border-box; background: #26201a; color: #f0e6d2;
        border: 1px solid #594932; border-radius: 8px; padding: 8px 10px; font-size: 13px;
      }
      .ts-adm-row { display: flex; gap: 6px; margin-top: 7px; flex-wrap: wrap; }
      .ts-adm-btn {
        flex: 1; min-height: 36px; background: #2e2418; color: #f5d073;
        border: 1px solid #8a6d33; border-radius: 8px; font: 700 12px/1.1 system-ui, sans-serif;
        cursor: pointer; padding: 7px;
      }
      .ts-adm-btn-primary { background: #c9a24b; color: #171310; border-color: #f5d073; }
      .ts-adm-btn-fix { background: #5b261e; color: #ffd9c7; border-color: #e06d53; width: 100%; }
      .ts-adm-btn-close { background: transparent; border: none; color: #cbbba0; font-size: 18px; cursor: pointer; padding: 2px 6px; }
      #ts-adm-status { margin-top: 9px; font-size: 12px; color: #9be39b; min-height: 16px; }
      #ts-admin-panel details { margin-top: 10px; font-size: 12px; color: #cbbba0; }
      #ts-admin-panel textarea { margin-top: 6px; height: 110px; font: 11px/1.3 monospace; }
    `;
    document.head.appendChild(style);
  }

  function mount() {
    injectStyles();

    const trigger = document.createElement('button');
    trigger.id = 'ts-admin-btn';
    trigger.type = 'button';
    trigger.textContent = 'ADM';
    document.body.appendChild(trigger);

    const overlay = document.createElement('div');
    overlay.id = 'ts-admin-overlay';
    overlay.innerHTML = `
      <div id="ts-admin-panel">
        <h3>
          <span>Painel Admin · Trono de Sangue</span>
          <button type="button" class="ts-adm-btn-close" id="ts-adm-close" aria-label="Fechar">✕</button>
        </h3>
        <div id="ts-adm-fix-wrap" style="display:none;margin-bottom:8px;">
          <button type="button" class="ts-adm-btn ts-adm-btn-fix" id="ts-adm-fix-levels">
            🔧 Reparar Fortaleza (13) e Casa Moeda (2)
          </button>
        </div>

        <label for="ts-adm-field">Campo exato do save</label>
        <select id="ts-adm-field"></select>

        <div class="ts-adm-row">
          <button type="button" class="ts-adm-btn" data-add="1000">+1.000</button>
          <button type="button" class="ts-adm-btn" data-add="10000">+10.000</button>
          <button type="button" class="ts-adm-btn" data-add="100000">+100.000</button>
        </div>

        <label for="ts-adm-custom">Quantidade personalizada</label>
        <input id="ts-adm-custom" type="number" inputmode="numeric" placeholder="Ex: 50000" value="50000" />
        <div class="ts-adm-row">
          <button type="button" class="ts-adm-btn" id="ts-adm-add-custom">Somar valor</button>
          <button type="button" class="ts-adm-btn" id="ts-adm-set-custom">Definir valor</button>
        </div>

        <div class="ts-adm-row">
          <button type="button" class="ts-adm-btn" id="ts-adm-fill-res">+50k Recursos</button>
          <button type="button" class="ts-adm-btn" id="ts-adm-add-inv">+20 Acel. / +10 Conc.</button>
        </div>
        <div class="ts-adm-row">
          <button type="button" class="ts-adm-btn" id="ts-adm-add-troops">+100 cada Tropa</button>
          <button type="button" class="ts-adm-btn" id="ts-adm-reset-cd">Zerar Cooldowns</button>
        </div>

        <div class="ts-adm-row">
          <button type="button" class="ts-adm-btn ts-adm-btn-primary" id="ts-adm-save">Salvar e Aplicar (Recarregar)</button>
        </div>

        <div id="ts-adm-status"></div>

        <details>
          <summary>Ver JSON completo do save</summary>
          <textarea id="ts-adm-json" readonly></textarea>
        </details>
      </div>
    `;
    document.body.appendChild(overlay);

    const fixWrap = overlay.querySelector('#ts-adm-fix-wrap');
    const fieldSel = overlay.querySelector('#ts-adm-field');
    const customInput = overlay.querySelector('#ts-adm-custom');
    const statusEl = overlay.querySelector('#ts-adm-status');
    const jsonEl = overlay.querySelector('#ts-adm-json');

    let draft = null;
    let paths = [];

    function refreshUI(keepDot) {
      fieldSel.textContent = '';
      if (!draft) {
        fixWrap.style.display = 'none';
        statusEl.style.color = '#f59f9f';
        statusEl.textContent = `Save "${SAVE_KEY}" não encontrado ainda.`;
        jsonEl.value = '';
        return;
      }

      const inflated = draft.levels && (Number(draft.levels.fortaleza) > 50 || Number(draft.levels.moeda) > 50);
      fixWrap.style.display = inflated ? 'block' : 'none';

      paths = listNumericPaths(draft, [], 0, []);
      paths.sort((a, b) => {
        const ai = FIELD_ORDER.indexOf(a.dot);
        const bi = FIELD_ORDER.indexOf(b.dot);
        if (ai !== -1 && bi !== -1) return ai - bi;
        if (ai !== -1) return -1;
        if (bi !== -1) return 1;
        return a.dot.localeCompare(b.dot);
      });

      paths.forEach((p, idx) => {
        const opt = document.createElement('option');
        opt.value = String(idx);
        opt.textContent = `${p.label} · ${Math.floor(p.value).toLocaleString('pt-BR')}`;
        fieldSel.appendChild(opt);
        if (keepDot && p.dot === keepDot) opt.selected = true;
      });
      if (!keepDot) {
        const goldIdx = paths.findIndex((p) => p.dot === 'resources.gold');
        if (goldIdx >= 0) fieldSel.selectedIndex = goldIdx;
      }

      jsonEl.value = JSON.stringify(draft, null, 2);
    }

    function getSelected() {
      const idx = Number(fieldSel.value);
      return Number.isInteger(idx) && paths[idx] ? paths[idx] : null;
    }

    function showOk(msg) {
      statusEl.style.color = '#9be39b';
      statusEl.textContent = msg;
    }

    trigger.addEventListener('click', () => {
      draft = readSave();
      statusEl.textContent = '';
      refreshUI();
      overlay.style.display = 'flex';
    });

    overlay.querySelector('#ts-adm-close').addEventListener('click', () => { overlay.style.display = 'none'; });
    overlay.addEventListener('click', (e) => { if (e.target === overlay) overlay.style.display = 'none'; });

    overlay.querySelector('#ts-adm-fix-levels').addEventListener('click', () => {
      if (!draft || !draft.levels) return;
      draft.levels.fortaleza = 13;
      draft.levels.moeda = 2;
      refreshUI('levels.moeda');
      showOk('Prévia: Fortaleza → 13 e Casa Moeda → 2. Clique em Salvar e Aplicar!');
    });

    overlay.querySelectorAll('[data-add]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sel = getSelected();
        if (!draft || !sel) return;
        const next = Math.floor((Number(getByPath(draft, sel.path)) || 0) + Number(btn.getAttribute('data-add')));
        setByPath(draft, sel.path, next);
        refreshUI(sel.dot);
        showOk(`Prévia: ${sel.dot} = ${next.toLocaleString('pt-BR')} (clique em Salvar e Aplicar)`);
      });
    });

    overlay.querySelector('#ts-adm-add-custom').addEventListener('click', () => {
      const sel = getSelected();
      if (!draft || !sel) return;
      const delta = Number(customInput.value);
      if (!Number.isFinite(delta)) return;
      const next = Math.max(0, Math.floor((Number(getByPath(draft, sel.path)) || 0) + delta));
      setByPath(draft, sel.path, next);
      refreshUI(sel.dot);
      showOk(`Prévia: ${sel.dot} = ${next.toLocaleString('pt-BR')} (clique em Salvar e Aplicar)`);
    });

    overlay.querySelector('#ts-adm-set-custom').addEventListener('click', () => {
      const sel = getSelected();
      if (!draft || !sel) return;
      const next = Number(customInput.value);
      if (!Number.isFinite(next)) return;
      setByPath(draft, sel.path, next);
      refreshUI(sel.dot);
      showOk(`Prévia: ${sel.dot} = ${Math.max(0, Math.floor(next)).toLocaleString('pt-BR')} (clique em Salvar e Aplicar)`);
    });

    overlay.querySelector('#ts-adm-fill-res').addEventListener('click', () => {
      if (!draft || !draft.resources) return;
      ['food', 'wood', 'stone', 'iron'].forEach((k) => {
        draft.resources[k] = Math.floor((Number(draft.resources[k]) || 0) + 50000);
      });
      refreshUI('resources.gold');
      showOk('Prévia: food, wood, stone e iron receberam +50.000. Clique em Salvar e Aplicar.');
    });

    overlay.querySelector('#ts-adm-add-inv').addEventListener('click', () => {
      if (!draft) return;
      if (!draft.inventory) draft.inventory = { speedup15: 0, finishNow: 0 };
      draft.inventory.speedup15 = Math.floor((Number(draft.inventory.speedup15) || 0) + 20);
      draft.inventory.finishNow = Math.floor((Number(draft.inventory.finishNow) || 0) + 10);
      refreshUI('inventory.speedup15');
      showOk('Prévia: +20 Acelerador 15m e +10 Concluir Agora. Clique em Salvar e Aplicar.');
    });

    overlay.querySelector('#ts-adm-add-troops').addEventListener('click', () => {
      if (!draft || !draft.troops) return;
      ['infantry', 'archers', 'cavalry'].forEach((k) => {
        draft.troops[k] = Math.floor((Number(draft.troops[k]) || 0) + 100);
      });
      refreshUI('troops.infantry');
      showOk('Prévia: +100 Infantaria, Arqueiros e Cavalaria. Clique em Salvar e Aplicar.');
    });

    overlay.querySelector('#ts-adm-reset-cd').addEventListener('click', () => {
      if (!draft) return;
      if (draft.boss) draft.boss.cooldownUntil = 0;
      if ('scoutCooldown' in draft) draft.scoutCooldown = 0;
      if (draft.territories && typeof draft.territories === 'object') {
        Object.keys(draft.territories).forEach((k) => {
          if (draft.territories[k] && typeof draft.territories[k] === 'object') {
            draft.territories[k].cooldownUntil = 0;
          }
        });
      }
      refreshUI('resources.gold');
      showOk('Prévia: Cooldowns de chefe, batedor e territórios zerados. Clique em Salvar e Aplicar.');
    });

    overlay.querySelector('#ts-adm-save').addEventListener('click', () => {
      if (!draft) return;
      try {
        commitAndReload(draft);
      } catch (err) {
        statusEl.style.color = '#f59f9f';
        statusEl.textContent = 'Erro ao salvar: ' + err.message;
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();
})();
