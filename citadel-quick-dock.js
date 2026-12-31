/* Trono de Sangue — Atalhos recolhíveis exclusivos da Cidadela */
(() => {
  'use strict';
  if (window.__TDS_CITADEL_QUICKDOCK__) return;
  window.__TDS_CITADEL_QUICKDOCK__ = true;

  const DOCK_ID = 'ts-citadel-quickdock';
  const BUTTON_IDS = ['ts-cr-btn', 'ts-rx-btn', 'ts-extras-dock', 'ts-sv-btn'];
  const RESTORE_ORDER = ['ts-cr-btn', 'ts-rx-btn', 'ts-extras-dock', 'ts-sv-btn'];
  let expanded = false;
  let syncing = false;
  let observer = null;
  let timer = 0;

  const isCitadel = () => {
    const panel = document.getElementById('tab-citadel');
    return !!(panel && panel.classList.contains('active'));
  };

  function toast(message) {
    let el = document.getElementById('game-toast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'game-toast';
      el.className = 'game-toast';
      document.body.appendChild(el);
    }
    el.textContent = message;
    el.className = 'game-toast info';
    requestAnimationFrame(() => el.classList.add('show'));
    clearTimeout(timer);
    timer = setTimeout(() => el.classList.remove('show'), 2400);
  }

  function formatRemaining(ms) {
    const sec = Math.max(0, Math.ceil(ms / 1000));
    const min = Math.floor(sec / 60);
    return min ? min + ':' + String(sec % 60).padStart(2, '0') : sec + 's';
  }

  function createDock() {
    if (document.getElementById(DOCK_ID)) return;
    const dock = document.createElement('section');
    dock.id = DOCK_ID;
    dock.setAttribute('aria-label', 'Atalhos rápidos da Cidadela');
    dock.innerHTML =
      '<div class="ts-cqd-panel" id="ts-cqd-panel" aria-hidden="true">' +
        '<div class="ts-cqd-row" id="ts-cqd-row" role="toolbar" aria-label="Ações rápidas da Cidadela">' +
          '<button type="button" class="ts-cqd-action" id="ts-cqd-collect">🌾 Colher tudo</button>' +
          '<button type="button" class="ts-cqd-action" id="ts-cqd-queue">🏗️ Fila ativa</button>' +
          '<button type="button" class="ts-cqd-action" id="ts-cqd-speed">⚡ Acelerar obra</button>' +
          '<button type="button" class="ts-cqd-action" id="ts-cqd-recruit">⚔️ Recrutar</button>' +
        '</div>' +
      '</div>' +
      '<button type="button" class="ts-cqd-toggle" id="ts-cqd-toggle" aria-expanded="false" aria-controls="ts-cqd-panel">' +
        '<span class="ts-cqd-chevron" aria-hidden="true">⌃</span><span>Atalhos</span><span class="ts-cqd-badge" id="ts-cqd-badge" aria-label="Pendências" hidden></span>' +
      '</button>';
    const citadel = document.getElementById('tab-citadel');
    const dashboard = citadel && citadel.querySelector('.kingdom-dashboard');
    if (citadel) {
      // Insert the dock immediately before the dashboard using the dashboard's actual
      // parent. Never pass a reference node owned by a different parent to insertBefore.
      const refNode = dashboard;
      const parent = refNode && refNode.parentNode;
      if (parent && refNode.parentNode === parent) {
        parent.insertBefore(dock, refNode);
      } else {
        // Safe fallback: append to the dashboard's live parent when possible so the
        // dock remains before the queue; otherwise append to the Citadel panel.
        const liveParent = dashboard && dashboard.parentNode;
        if (liveParent && dashboard.parentNode === liveParent) liveParent.insertBefore(dock, dashboard);
        else citadel.appendChild(dock);
      }
    } else {
      document.body.appendChild(dock);
    }

    const toggle = dock.querySelector('#ts-cqd-toggle');
    toggle.addEventListener('click', () => setExpanded(!expanded));
    dock.querySelector('#ts-cqd-collect').addEventListener('click', collectAllReady);
    const collectAllButton = document.getElementById('ts-collect-all');
    if (collectAllButton) collectAllButton.addEventListener('click', collectAllReady);
    dock.querySelector('#ts-cqd-queue').addEventListener('click', openQueueSummary);
    dock.querySelector('#ts-cqd-speed').addEventListener('click', openBuildSpeedups);
    dock.querySelector('#ts-cqd-recruit').addEventListener('click', openRecruitment);
    window.addEventListener('tds-citadel-state-updated', refreshBadge);
  }

  function setExpanded(next) {
    expanded = !!next;
    const dock = document.getElementById(DOCK_ID);
    if (!dock) return;
    dock.classList.toggle('is-expanded', expanded);
    const toggle = dock.querySelector('#ts-cqd-toggle');
    const panel = dock.querySelector('#ts-cqd-panel');
    toggle.setAttribute('aria-expanded', String(expanded));
    panel.setAttribute('aria-hidden', String(!expanded));
    dock.querySelector('.ts-cqd-chevron').textContent = expanded ? '⌄' : '⌃';
  }

  function moveDockButtons() {
    const dock = document.getElementById(DOCK_ID);
    const row = document.getElementById('ts-cqd-row');
    const globalDock = document.getElementById('ts-bottom-dock');
    if (!dock || !row || !globalDock || syncing) return;
    syncing = true;
    try {
      if (isCitadel()) {
        document.body.classList.add('ts-citadel-quickdock-active');
        BUTTON_IDS.forEach((id) => {
          const el = document.getElementById(id);
          if (el && el.parentElement !== row) row.appendChild(el);
        });
      } else {
        document.body.classList.remove('ts-citadel-quickdock-active');
        RESTORE_ORDER.forEach((id) => {
          const el = document.getElementById(id);
          if (el && el.parentElement !== globalDock) globalDock.appendChild(el);
        });
        setExpanded(false);
        if (window.TDS_HUD_LAYOUT && typeof window.TDS_HUD_LAYOUT.sync === 'function') {
          window.TDS_HUD_LAYOUT.sync();
        }
      }
    } finally {
      syncing = false;
    }
  }

  function collectAllReady() {
    const ready = Array.from(document.querySelectorAll('#ts-cl-bubbles [data-cl-building="fazenda"] button, #ts-cl-bubbles [data-cl-building="pedreira"] button, #ts-cl-bubbles [data-cl-building="serraria"] button, #ts-cl-bubbles [data-cl-building="mina"] button, #ts-cl-bubbles [data-cl-building="moeda"] button'));
    if (!ready.length) {
      toast('Nenhum recurso pronto para colher.');
      return;
    }
    // Reutiliza os handlers nativos de coleta das bolhas, sem duplicar regras de cooldown/recompensa.
    ready.forEach((button) => button.click());
    toast(ready.length === 1 ? 'Coleta iniciada!' : 'Coletas iniciadas: ' + ready.length + ' recursos.');
    refreshBadge();
  }

  function openQueueSummary() {
    const task = window.TDS_GAME && typeof window.TDS_GAME.getBuildTask === 'function'
      ? window.TDS_GAME.getBuildTask() : null;
    const card = document.querySelector('#tab-citadel .build-progress-card');
    if (card) {
      card.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
      if (typeof card.focus === 'function') card.focus({ preventScroll: true });
    }
    toast(task ? 'Obra ativa: ' + task.name + ' · ' + formatRemaining(task.endsAt - Date.now()) : 'Fila de construção livre.');
  }

  function openBuildSpeedups() {
    const task = window.TDS_GAME && typeof window.TDS_GAME.getBuildTask === 'function'
      ? window.TDS_GAME.getBuildTask() : null;
    if (!task) {
      toast('Não há obra ativa para acelerar.');
      return;
    }
    const existing = document.getElementById('btn-open-speedups');
    if (existing) {
      existing.click();
      return;
    }
    if (window.TDS_SPEEDUPS && typeof window.TDS_SPEEDUPS.open === 'function') {
      window.TDS_SPEEDUPS.open({ type: 'build' });
    } else {
      toast('Aceleradores ainda estão carregando.');
    }
  }

  function openRecruitment() {
    if (window.TDS_CITADEL_SYS && typeof window.TDS_CITADEL_SYS.openBarracks === 'function') {
      window.TDS_CITADEL_SYS.openBarracks('infantry');
      return;
    }
    const pin = document.querySelector('#citadel-map .map-pin[data-building="quartel"]');
    if (pin) pin.click();
    else toast('Quartel não está disponível neste momento.');
  }

  function refreshBadge() {
    const badge = document.getElementById('ts-cqd-badge');
    const toggle = document.getElementById('ts-cqd-toggle');
    if (!badge || !toggle) return;
    const readyKeys = new Set();
    document.querySelectorAll('#ts-cl-bubbles [data-cl-building]').forEach((node) => {
      const key = node.getAttribute('data-cl-building');
      if (['fazenda', 'pedreira', 'serraria', 'mina', 'moeda'].includes(key) &&
          (node.matches('button') || node.querySelector('button'))) readyKeys.add(key);
    });
    const readyResources = readyKeys.size;
    const collectButton = document.getElementById('ts-collect-all');
    const collectBadge = document.getElementById('ts-collect-all-badge');
    const collectStatus = document.getElementById('ts-collect-all-status');
    if (collectButton) {
      const hasReady = readyResources > 0;
      collectButton.disabled = !hasReady;
      collectButton.classList.toggle('has-ready', hasReady);
      if (collectBadge) {
        collectBadge.hidden = !hasReady;
        collectBadge.textContent = String(readyResources);
      }
      if (collectStatus) collectStatus.textContent = hasReady
        ? readyResources + (readyResources === 1 ? ' recurso pronto' : ' recursos prontos')
        : 'Nenhum recurso pronto';
      collectButton.setAttribute('aria-label', hasReady
        ? 'Recolher todos os recursos prontos: ' + readyResources
        : 'Nenhum recurso pronto para recolher');
    }
    const activeBuild = window.TDS_GAME && typeof window.TDS_GAME.getBuildTask === 'function'
      ? !!window.TDS_GAME.getBuildTask() : false;
    const extrasBadge = document.getElementById('ts-extras-badge');
    const extrasPending = !!(extrasBadge && extrasBadge.style.display !== 'none' && extrasBadge.textContent.trim());
    const extrasDot = !!(extrasBadge && extrasBadge.style.display !== 'none');
    const salvageBadge = document.getElementById('ts-sv-badge');
    const salvagePending = !!(salvageBadge && salvageBadge.textContent.trim() && salvageBadge.textContent.trim() !== '0');
    const count = readyResources + (activeBuild ? 1 : 0) + (extrasPending || extrasDot ? 1 : 0) + (salvagePending ? 1 : 0);
    badge.hidden = count === 0;
    badge.textContent = count > 9 ? '9+' : String(count);
    toggle.setAttribute('aria-label', count ? 'Abrir atalhos da Cidadela, ' + count + ' pendências' : 'Abrir atalhos da Cidadela');
    const queueButton = document.getElementById('ts-cqd-queue');
    const task = window.TDS_GAME && typeof window.TDS_GAME.getBuildTask === 'function'
      ? window.TDS_GAME.getBuildTask() : null;
    if (queueButton) queueButton.textContent = task
      ? '🏗️ Fila: ' + formatRemaining(task.endsAt - Date.now())
      : '🏗️ Fila livre';
  }

  function closeOnOutside(event) {
    if (!expanded) return;
    const dock = document.getElementById(DOCK_ID);
    if (dock && !dock.contains(event.target)) setExpanded(false);
  }

  function init() {
    createDock();
    moveDockButtons();
    refreshBadge();
    document.addEventListener('pointerdown', closeOnOutside, true);
    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => setTimeout(moveDockButtons, 50));
    });
    if (typeof MutationObserver === 'function') {
      // Observa apenas filhos diretos do dock global, sem subtree/attributes no body.
      // A observação ampla anterior reentrava em refreshBadge() ao observar suas próprias
      // alterações de texto/badge; esse ciclo de MutationObserver bloqueava DOMContentLoaded.
      const globalDock = document.getElementById('ts-bottom-dock');
      if (globalDock) {
        observer = new MutationObserver((mutations) => {
          if (syncing) return;
          const shortcutMutation = mutations.some((mutation) =>
            [...mutation.addedNodes, ...mutation.removedNodes].some((node) =>
              node && node.nodeType === 1 && BUTTON_IDS.includes(node.id)
            )
          );
          if (shortcutMutation) moveDockButtons();
        });
        observer.observe(globalDock, { childList: true });
      }
    }
    setInterval(refreshBadge, 1000);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();