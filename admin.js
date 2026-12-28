(function () {
  const SAVE_KEY = 'trono_de_sangue_v2'; // ajuste se o game.js usar outro nome
  const ADMIN_FLAG_KEY = 'trono_admin_dev';
  const SEMPRE_VISIVEL = false; // mude para true APENAS na sua cópia privada do APK

  // Atalho por URL (?admin=1 ativa, ?admin=0 desativa) — útil no celular sem F12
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

  const CURRENCY_RE = /moeda|ouro|gold|coin|gema|gem|diamante|rubi|coroa|crown/i;
  const RESOURCE_EXACT_RE = /^(wood|madeira|stone|pedra|food|comida|iron|ferro|gold|ouro|moeda|moedas|coin|coins|grain|trigo|lumber|agua|water|silver|prata)$/i;
  const IGNORE_KEY_RE = /^(last|updated|created|time|ts|id|vers)/i;

  function readSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (!raw) return null;
      return JSON.parse(raw);
    } catch (err) {
      console.error('[AdminTS] Erro ao ler save:', err);
      return null;
    }
  }

  function listNumericPaths(obj, prefix = [], depth = 0, out = []) {
    if (!obj || typeof obj !== 'object' || Array.isArray(obj) || depth > 3) return out;
    for (const key of Object.keys(obj)) {
      if (IGNORE_KEY_RE.test(key)) continue;
      const val = obj[key];
      const path = prefix.concat(key);
      if (typeof val === 'number' && Number.isFinite(val)) {
        out.push({ path, label: path.join('.'), value: val });
      } else if (val && typeof val === 'object' && !Array.isArray(val)) {
        listNumericPaths(val, path, depth + 1, out);
      }
    }
    return out;
  }

  function getByPath(obj, path) {
    let cur = obj;
    for (const k of path) {
      if (!cur || typeof cur !== 'object') return undefined;
      cur = cur[k];
    }
    return cur;
  }

  function setByPath(obj, path, value) {
    let cur = obj;
    for (let i = 0; i < path.length - 1; i++) {
      if (!cur[path[i]] || typeof cur[path[i]] !== 'object') return false;
      cur = cur[path[i]];
    }
    cur[path[path.length - 1]] = value;
    return true;
  }

  function commitAndReload(updated) {
    const origSetItem = Storage.prototype.setItem;
    origSetItem.call(localStorage, SAVE_KEY, JSON.stringify(updated));
    // Evita que um listener beforeunload do jogo regrave o valor antigo antes de recarregar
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
        position: fixed; bottom: 78px; left: 12px; z-index: 999998;
        background: #241c13; color: #f5d073; border: 1px solid #c9a24b;
        border-radius: 10px; padding: 8px 12px; font: 700 12px/1 system-ui, sans-serif;
        box-shadow: 0 4px 12px rgba(0,0,0,.55); cursor: pointer;
      }
      #ts-admin-overlay {
        position: fixed; inset: 0; z-index: 999999;
        background: rgba(0,0,0,.72); display: none;
        align-items: center; justify-content: center; padding: 12px; box-sizing: border-box;
      }
      #ts-admin-panel {
        width: 100%; max-width: 360px; max-height: 88vh; overflow-y: auto;
        background: #171310; color: #f0e6d2; border: 1px solid #c9a24b;
        border-radius: 14px; padding: 16px; font: 14px/1.4 system-ui, sans-serif;
        box-sizing: border-box; box-shadow: 0 12px 32px rgba(0,0,0,.75);
      }
      #ts-admin-panel h3 { margin: 0 0 10px; color: #f5d073; font-size: 16px; display: flex; justify-content: space-between; align-items: center; }
      #ts-admin-panel label { display: block; font-size: 12px; color: #cbbba0; margin: 10px 0 4px; }
      #ts-admin-panel select, #ts-admin-panel input, #ts-admin-panel textarea {
        width: 100%; box-sizing: border-box; background: #26201a; color: #f0e6d2;
        border: 1px solid #594932; border-radius: 8px; padding: 9px 10px; font-size: 14px;
      }
      .ts-adm-row { display: flex; gap: 6px; margin-top: 8px; flex-wrap: wrap; }
      .ts-adm-btn {
        flex: 1; min-height: 40px; background: #2e2418; color: #f5d073;
        border: 1px solid #8a6d33; border-radius: 8px; font: 600 13px/1 system-ui, sans-serif;
        cursor: pointer; padding: 8px;
      }
      .ts-adm-btn-primary { background: #c9a24b; color: #171310; border-color: #f5d073; }
      .ts-adm-btn-close { background: transparent; border: none; color: #cbbba0; font-size: 18px; cursor: pointer; padding: 2px 6px; }
      #ts-adm-status { margin-top: 10px; font-size: 12px; color: #9be39b; min-height: 16px; }
      #ts-admin-panel details { margin-top: 12px; font-size: 12px; color: #cbbba0; }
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
        <div id="ts-adm-body">
          <label for="ts-adm-field">Campo numérico (moedas / ouro / recursos)</label>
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
            <button type="button" class="ts-adm-btn" id="ts-adm-fill-res">Encher recursos (+50.000)</button>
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
      </div>
    `;
    document.body.appendChild(overlay);

    const fieldSel = overlay.querySelector('#ts-adm-field');
    const customInput = overlay.querySelector('#ts-adm-custom');
    const statusEl = overlay.querySelector('#ts-adm-status');
    const jsonEl = overlay.querySelector('#ts-adm-json');

    let draft = null;
    let paths = [];

    function refreshUI(keepLabel) {
      fieldSel.textContent = '';
      if (!draft) {
        statusEl.style.color = '#f59f9f';
        statusEl.textContent = `Save "${SAVE_KEY}" não encontrado ainda. Faça 1 ação no jogo e abra o painel novamente.`;
        jsonEl.value = '';
        return;
      }

      paths = listNumericPaths(draft);
      paths.sort((a, b) => {
        const aCur = CURRENCY_RE.test(a.label) ? 0 : 1;
        const bCur = CURRENCY_RE.test(b.label) ? 0 : 1;
        if (aCur !== bCur) return aCur - bCur;
        return a.label.localeCompare(b.label);
      });

      paths.forEach((p, idx) => {
        const opt = document.createElement('option');
        opt.value = String(idx);
        opt.textContent = `${p.label} (${Math.floor(p.value).toLocaleString('pt-BR')})`;
        fieldSel.appendChild(opt);
        if (keepLabel && p.label === keepLabel) opt.selected = true;
      });

      jsonEl.value = JSON.stringify(draft, null, 2);
      if (paths.length === 0) {
        statusEl.style.color = '#f59f9f';
        statusEl.textContent = 'Nenhum campo numérico encontrado no save.';
      }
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

    overlay.querySelector('#ts-adm-close').addEventListener('click', () => {
      overlay.style.display = 'none';
    });

    overlay.addEventListener('click', (e) => {
      if (e.target === overlay) overlay.style.display = 'none';
    });

    overlay.querySelectorAll('[data-add]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sel = getSelected();
        if (!draft || !sel) return;
        const delta = Number(btn.getAttribute('data-add'));
        const cur = Number(getByPath(draft, sel.path)) || 0;
        const next = cur + delta;
        setByPath(draft, sel.path, next);
        refreshUI(sel.label);
        showOk(`Prévia: ${sel.label} = ${Math.floor(next).toLocaleString('pt-BR')} (clique em Salvar e Aplicar)`);
      });
    });

    overlay.querySelector('#ts-adm-add-custom').addEventListener('click', () => {
      const sel = getSelected();
      if (!draft || !sel) return;
      const delta = Number(customInput.value);
      if (!Number.isFinite(delta)) return;
      const cur = Number(getByPath(draft, sel.path)) || 0;
      const next = cur + delta;
      setByPath(draft, sel.path, next);
      refreshUI(sel.label);
      showOk(`Prévia: ${sel.label} = ${Math.floor(next).toLocaleString('pt-BR')} (clique em Salvar e Aplicar)`);
    });

    overlay.querySelector('#ts-adm-set-custom').addEventListener('click', () => {
      const sel = getSelected();
      if (!draft || !sel) return;
      const next = Number(customInput.value);
      if (!Number.isFinite(next)) return;
      setByPath(draft, sel.path, next);
      refreshUI(sel.label);
      showOk(`Prévia: ${sel.label} = ${Math.floor(next).toLocaleString('pt-BR')} (clique em Salvar e Aplicar)`);
    });

    overlay.querySelector('#ts-adm-fill-res').addEventListener('click', () => {
      if (!draft) return;
      let count = 0;
      for (const p of paths) {
        const leaf = p.path[p.path.length - 1];
        if (RESOURCE_EXACT_RE.test(leaf)) {
          const cur = Number(getByPath(draft, p.path)) || 0;
          setByPath(draft, p.path, cur + 50000);
          count++;
        }
      }
      const sel = getSelected();
      refreshUI(sel ? sel.label : undefined);
      showOk(
        count > 0
          ? `${count} recurso(s) receberam +50.000. Clique em Salvar e Aplicar.`
          : 'Nenhuma chave padrão de recurso encontrada. Use o seletor acima.'
      );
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

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }
})();
