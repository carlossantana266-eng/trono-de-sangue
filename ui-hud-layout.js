/*
 * Trono de Sangue — Reorganização Definitiva de HUD e Botões Flutuantes
 * Arquivo isolado: ui-hud-layout.js
 *
 * Responsabilidades:
 * 1. Agrupa Online (#tdso-fab), Ranking (#ts-rg-btn), Aliança (#ts-al-btn) e
 *    Eventos (#ts-lo-btn) em uma barra horizontal medieval compacta dentro de
 *    header.hud-top (em fluxo real do documento, sem jamais cobrir botões de
 *    colheita, Tropas Prontas ou o mapa em nenhuma aba).
 * 2. Fixa Crônicas (#ts-cr-btn), Central (#ts-rx-btn), Extras (#ts-extras-dock)
 *    e Espólios (#ts-sv-btn) em uma única faixa limpa (#ts-bottom-dock) logo
 *    acima da navegação inferior (nav.hud-bottom) em todas as abas.
 * 3. Mede dinamicamente a altura real da navegação e do dock inferior e aplica
 *    padding-bottom suficiente em .game-main para que Fila de Construção e
 *    cards inferiores nunca fiquem escondidos.
 * 4. Preserva todos os nós DOM originais, listeners de clique e badges.
 */
(() => {
  'use strict';

  const STYLE_ID = 'ts-hud-layout-styles';
  const TOP_BAR_ID = 'ts-hud-top-bar';
  const BOTTOM_DOCK_ID = 'ts-bottom-dock';

  const TOP_BTN_ORDER = ['tdso-fab', 'ts-rg-btn', 'ts-al-btn', 'ts-lo-btn'];
  const BOTTOM_ITEM_ORDER = ['ts-cr-btn', 'ts-rx-btn', 'ts-extras-dock', 'ts-sv-btn'];

  let scheduled = false;
  let observer = null;
  let resizeObs = null;
  let observedNav = null;
  let observedDock = null;

  function ensureStyles() {
    let style = document.getElementById(STYLE_ID);
    if (!style) {
      style = document.createElement('style');
      style.id = STYLE_ID;
      (document.head || document.documentElement).appendChild(style);
    } else if (style.parentElement && style !== style.parentElement.lastElementChild) {
      // Mantém a folha por último em <head> para prevalecer sobre estilos de módulos anteriores.
      style.parentElement.appendChild(style);
    }

    style.textContent = `
      /* ===== Compactação leve do topo para acomodar perfil + barra HUD medieval ===== */
      header.hud-top {
        padding: max(6px, env(safe-area-inset-top, 0px)) 10px 6px !important;
      }
      header.hud-top .hud-brand {
        margin-bottom: 4px !important;
        gap: 8px !important;
        min-height: 38px !important;
      }
      header.hud-top .hud-brand #ts-le-header-badge {
        position: static !important;
        top: auto !important;
        right: auto !important;
        max-width: 102px !important;
        flex-shrink: 1 !important;
        font-size: 9.5px !important;
        padding: 3px 7px !important;
      }

      /* ===== Barra Superior Compacta: Online | Ranking | Aliança | Eventos ===== */
      #${TOP_BAR_ID} {
        display: grid !important;
        grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
        gap: 5px !important;
        width: 100% !important;
        max-width: 620px !important;
        margin: 6px auto 0 !important;
        padding: 6px 0 0 !important;
        border-top: 1px solid rgba(217, 178, 74, 0.26) !important;
        box-sizing: border-box !important;
      }
      #${TOP_BAR_ID}:empty {
        display: none !important;
        margin: 0 !important;
        padding: 0 !important;
        border-top: none !important;
      }

      /* Neutraliza posicionamento fixo/drag inline (inclusive overrides de world-expeditions.js) */
      body #${TOP_BAR_ID} #tdso-fab,
      body #${TOP_BAR_ID} #ts-rg-btn,
      body #${TOP_BAR_ID} #ts-al-btn,
      body #${TOP_BAR_ID} #ts-lo-btn,
      body.ts-we-world-active #${TOP_BAR_ID} #tdso-fab,
      body.ts-we-world-active #${TOP_BAR_ID} #ts-rg-btn,
      body.ts-we-world-active #${TOP_BAR_ID} #ts-al-btn,
      body.ts-we-world-active #${TOP_BAR_ID} #ts-lo-btn,
      body.tdso-modal-open #${TOP_BAR_ID} #tdso-fab,
      body.tdso-modal-open #${TOP_BAR_ID} #ts-rg-btn,
      body.tdso-modal-open #${TOP_BAR_ID} #ts-al-btn,
      body.tdso-modal-open #${TOP_BAR_ID} #ts-lo-btn {
        position: relative !important;
        inset: auto !important;
        top: auto !important;
        right: auto !important;
        bottom: auto !important;
        left: auto !important;
        z-index: 1 !important;
        width: 100% !important;
        min-width: 0 !important;
        max-width: none !important;
        height: 30px !important;
        min-height: 30px !important;
        margin: 0 !important;
        padding: 0 5px !important;
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        gap: 3px !important;
        box-sizing: border-box !important;
        border-radius: 9px !important;
        font: 700 10.5px/1 'Inter', system-ui, -apple-system, sans-serif !important;
        letter-spacing: 0.01em !important;
        white-space: nowrap !important;
        overflow: hidden !important;
        text-overflow: ellipsis !important;
        transform: none !important;
        touch-action: manipulation !important;
        cursor: pointer !important;
        visibility: visible !important;
        pointer-events: auto !important;
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.14), 0 2px 6px rgba(0, 0, 0, 0.42) !important;
        transition: transform 0.1s ease, filter 0.15s ease !important;
      }

      body #${TOP_BAR_ID} #tdso-fab:active,
      body #${TOP_BAR_ID} #ts-rg-btn:active,
      body #${TOP_BAR_ID} #ts-al-btn:active,
      body #${TOP_BAR_ID} #ts-lo-btn:active {
        transform: scale(0.95) !important;
      }

      /* Paleta medieval harmônica por função */
      body #${TOP_BAR_ID} #tdso-fab {
        background: linear-gradient(180deg, #163a52 0%, #0d2233 100%) !important;
        border: 1px solid rgba(56, 189, 248, 0.62) !important;
        color: #e0f2fe !important;
      }
      body #${TOP_BAR_ID} #ts-rg-btn {
        background: linear-gradient(180deg, #3c2e14 0%, #20180b 100%) !important;
        border: 1px solid rgba(217, 178, 74, 0.68) !important;
        color: #fef08a !important;
      }
      body #${TOP_BAR_ID} #ts-al-btn {
        background: linear-gradient(180deg, #421d24 0%, #231016 100%) !important;
        border: 1px solid rgba(248, 113, 113, 0.56) !important;
        color: #fee2e2 !important;
      }
      body #${TOP_BAR_ID} #ts-lo-btn {
        background: linear-gradient(180deg, #1a372a 0%, #0f2018 100%) !important;
        border: 1px solid rgba(74, 222, 128, 0.52) !important;
        color: #dcfce7 !important;
      }

      /* Preserva texto legível e badges sem corte */
      body #${TOP_BAR_ID} #tdso-fab > span:not(.tdso-dot):not(.tdso-fab-badge),
      body #${TOP_BAR_ID} #ts-al-btn > span:first-child,
      body #${TOP_BAR_ID} #ts-lo-btn > span:first-child {
        min-width: 0 !important;
        overflow: hidden !important;
        text-overflow: ellipsis !important;
        white-space: nowrap !important;
      }
      body #${TOP_BAR_ID} .tdso-dot {
        flex-shrink: 0 !important;
        width: 7px !important;
        height: 7px !important;
        min-width: 7px !important;
        border-radius: 50% !important;
        display: inline-block !important;
      }
      body #${TOP_BAR_ID} .tdso-fab-badge,
      body #${TOP_BAR_ID} #ts-al-badge,
      body #${TOP_BAR_ID} #ts-lo-badge {
        position: static !important;
        inset: auto !important;
        flex-shrink: 0 !important;
        min-width: 14px !important;
        height: 14px !important;
        padding: 0 3px !important;
        font-size: 8.5px !important;
        line-height: 1 !important;
        border-radius: 999px !important;
        align-items: center !important;
        justify-content: center !important;
        box-sizing: border-box !important;
      }

      /* ===== Faixa Inferior Única: Crônicas | Central | Extras | Espólios ===== */
      body #${BOTTOM_DOCK_ID},
      body.ts-tab-world #${BOTTOM_DOCK_ID} {
        position: fixed !important;
        left: 50% !important;
        right: auto !important;
        transform: translateX(-50%) !important;
        bottom: var(--ts-nav-h, calc(64px + env(safe-area-inset-bottom, 0px))) !important;
        z-index: 35 !important;
        width: 100% !important;
        max-width: 620px !important;
        margin: 0 !important;
        padding: 6px 8px !important;
        display: grid !important;
        grid-template-columns: repeat(4, minmax(0, 1fr)) !important;
        gap: 5px !important;
        align-items: center !important;
        justify-content: stretch !important;
        box-sizing: border-box !important;
        background: linear-gradient(180deg, rgba(14, 20, 34, 0.94) 0%, rgba(9, 14, 24, 0.98) 100%) !important;
        border-top: 1px solid rgba(217, 178, 74, 0.36) !important;
        backdrop-filter: blur(8px) !important;
        -webkit-backdrop-filter: blur(8px) !important;
        box-shadow: 0 -4px 16px rgba(0, 0, 0, 0.5) !important;
        pointer-events: auto !important;
      }

      body #${BOTTOM_DOCK_ID} #ts-extras-dock {
        position: static !important;
        inset: auto !important;
        top: auto !important;
        right: auto !important;
        bottom: auto !important;
        left: auto !important;
        z-index: auto !important;
        display: block !important;
        width: 100% !important;
        min-width: 0 !important;
        margin: 0 !important;
        padding: 0 !important;
      }

      body #${BOTTOM_DOCK_ID} #ts-cr-btn,
      body #${BOTTOM_DOCK_ID} #ts-rx-btn,
      body #${BOTTOM_DOCK_ID} #ts-extras-btn,
      body #${BOTTOM_DOCK_ID} #ts-sv-btn {
        position: relative !important;
        inset: auto !important;
        top: auto !important;
        right: auto !important;
        bottom: auto !important;
        left: auto !important;
        z-index: 1 !important;
        width: 100% !important;
        min-width: 0 !important;
        max-width: none !important;
        height: 32px !important;
        min-height: 32px !important;
        margin: 0 !important;
        padding: 0 5px !important;
        display: inline-flex !important;
        align-items: center !important;
        justify-content: center !important;
        gap: 3px !important;
        box-sizing: border-box !important;
        border-radius: 9px !important;
        font: 700 10.5px/1 'Inter', system-ui, -apple-system, sans-serif !important;
        white-space: nowrap !important;
        overflow: hidden !important;
        text-overflow: ellipsis !important;
        transform: none !important;
        cursor: pointer !important;
        box-shadow: inset 0 1px 0 rgba(255, 255, 255, 0.12), 0 2px 6px rgba(0, 0, 0, 0.42) !important;
        transition: transform 0.1s ease, filter 0.15s ease !important;
      }

      body #${BOTTOM_DOCK_ID} #ts-cr-btn:active,
      body #${BOTTOM_DOCK_ID} #ts-rx-btn:active,
      body #${BOTTOM_DOCK_ID} #ts-extras-btn:active,
      body #${BOTTOM_DOCK_ID} #ts-sv-btn:active {
        transform: scale(0.95) !important;
      }

      /* Paleta harmônica da faixa inferior */
      body #${BOTTOM_DOCK_ID} #ts-cr-btn {
        background: linear-gradient(180deg, #2d2148 0%, #1b142c 100%) !important;
        border: 1px solid rgba(181, 140, 255, 0.56) !important;
        color: #f3e8ff !important;
      }
      body #${BOTTOM_DOCK_ID} #ts-rx-btn {
        background: linear-gradient(180deg, #3e2115 0%, #24130d 100%) !important;
        border: 1px solid rgba(217, 150, 66, 0.62) !important;
        color: #fde68a !important;
      }
      body #${BOTTOM_DOCK_ID} #ts-extras-btn {
        background: linear-gradient(180deg, #2f2516 0%, #1b150d 100%) !important;
        border: 1px solid rgba(217, 178, 74, 0.58) !important;
        color: #fef08a !important;
      }
      body #${BOTTOM_DOCK_ID} #ts-sv-btn {
        background: linear-gradient(180deg, #3a2a14 0%, #21170b 100%) !important;
        border: 1px solid rgba(234, 179, 8, 0.64) !important;
        color: #f8e5a8 !important;
      }

      /* Preserva badges numéricos e bolinha vermelha do Extras sem clipping */
      body #${BOTTOM_DOCK_ID} #ts-extras-badge {
        position: static !important;
        top: auto !important;
        right: auto !important;
        width: 8px !important;
        height: 8px !important;
        flex-shrink: 0 !important;
        border-radius: 50% !important;
        background: #ef4444 !important;
        border: 1px solid #141008 !important;
        margin-left: 1px !important;
      }
      body #${BOTTOM_DOCK_ID} #ts-sv-btn > span:first-child {
        min-width: 0 !important;
        overflow: hidden !important;
        text-overflow: ellipsis !important;
        white-space: nowrap !important;
      }
      body #${BOTTOM_DOCK_ID} #ts-sv-badge {
        position: static !important;
        flex-shrink: 0 !important;
        min-width: 14px !important;
        height: 14px !important;
        padding: 0 3px !important;
        font-size: 8.5px !important;
        line-height: 1 !important;
      }

      /* ===== Espaçamento seguro no container rolável principal ===== */
      main.game-main {
        padding-bottom: var(--ts-main-pad-bottom, calc(138px + env(safe-area-inset-bottom, 0px))) !important;
      }
      body.ts-we-world-active #tab-world {
        padding-bottom: 24px !important;
      }
      #tab-citadel,
      #tab-castles,
      #tab-kingdom,
      #tab-shop {
        padding-bottom: 14px !important;
      }

      /* Mantém eventuais botões auxiliares (ex: VIP/Admin) acima da faixa inferior */
      body #ts-le-fab {
        bottom: calc(var(--ts-nav-h, 64px) + var(--ts-dock-h, 45px) + 12px) !important;
        right: 12px !important;
        z-index: 38 !important;
      }
      body #ts-admin-btn {
        bottom: calc(var(--ts-nav-h, 64px) + var(--ts-dock-h, 45px) + 12px) !important;
        left: 12px !important;
        z-index: 38 !important;
      }

      /* Telas muito estreitas (320px - 390px) */
      @media (max-width: 390px) {
        #${TOP_BAR_ID} { gap: 3px !important; padding-top: 5px !important; margin-top: 5px !important; }
        body #${TOP_BAR_ID} #tdso-fab,
        body #${TOP_BAR_ID} #ts-rg-btn,
        body #${TOP_BAR_ID} #ts-al-btn,
        body #${TOP_BAR_ID} #ts-lo-btn,
        body.ts-we-world-active #${TOP_BAR_ID} #tdso-fab,
        body.ts-we-world-active #${TOP_BAR_ID} #ts-rg-btn,
        body.ts-we-world-active #${TOP_BAR_ID} #ts-al-btn,
        body.ts-we-world-active #${TOP_BAR_ID} #ts-lo-btn {
          height: 28px !important;
          min-height: 28px !important;
          padding: 0 3px !important;
          gap: 2px !important;
          font-size: 9.2px !important;
          border-radius: 8px !important;
        }
        body #${TOP_BAR_ID} .tdso-fab-badge,
        body #${TOP_BAR_ID} #ts-al-badge,
        body #${TOP_BAR_ID} #ts-lo-badge {
          min-width: 12px !important;
          height: 12px !important;
          font-size: 7.5px !important;
          padding: 0 2px !important;
        }
        body #${BOTTOM_DOCK_ID},
        body.ts-tab-world #${BOTTOM_DOCK_ID} {
          gap: 3px !important;
          padding: 5px 6px !important;
        }
        body #${BOTTOM_DOCK_ID} #ts-cr-btn,
        body #${BOTTOM_DOCK_ID} #ts-rx-btn,
        body #${BOTTOM_DOCK_ID} #ts-extras-btn,
        body #${BOTTOM_DOCK_ID} #ts-sv-btn {
          height: 30px !important;
          min-height: 30px !important;
          padding: 0 3px !important;
          gap: 2px !important;
          font-size: 9.3px !important;
          border-radius: 8px !important;
        }
      }

      @media (max-width: 340px) {
        body #${TOP_BAR_ID} #tdso-fab,
        body #${TOP_BAR_ID} #ts-rg-btn,
        body #${TOP_BAR_ID} #ts-al-btn,
        body #${TOP_BAR_ID} #ts-lo-btn,
        body.ts-we-world-active #${TOP_BAR_ID} #tdso-fab,
        body.ts-we-world-active #${TOP_BAR_ID} #ts-rg-btn,
        body.ts-we-world-active #${TOP_BAR_ID} #ts-al-btn,
        body.ts-we-world-active #${TOP_BAR_ID} #ts-lo-btn {
          font-size: 8.4px !important;
          padding: 0 2px !important;
        }
        body #${BOTTOM_DOCK_ID} #ts-cr-btn,
        body #${BOTTOM_DOCK_ID} #ts-rx-btn,
        body #${BOTTOM_DOCK_ID} #ts-extras-btn,
        body #${BOTTOM_DOCK_ID} #ts-sv-btn {
          font-size: 8.6px !important;
          padding: 0 2px !important;
        }
      }
    `;
  }

  function ensureTopBar() {
    const header = document.querySelector('header.hud-top');
    if (!header) return null;
    let bar = document.getElementById(TOP_BAR_ID);
    if (!bar) {
      bar = document.createElement('div');
      bar.id = TOP_BAR_ID;
      bar.setAttribute('role', 'toolbar');
      bar.setAttribute('aria-label', 'Menu online e eventos do reino');
    }
    if (bar.parentElement !== header) {
      header.appendChild(bar);
    }
    return bar;
  }

  function ensureBottomDock() {
    let dock = document.getElementById(BOTTOM_DOCK_ID);
    if (!dock) {
      dock = document.createElement('div');
      dock.id = BOTTOM_DOCK_ID;
      dock.setAttribute('role', 'toolbar');
      dock.setAttribute('aria-label', 'Atalhos do reino');
      document.body.appendChild(dock);
    } else if (dock.parentElement !== document.body) {
      document.body.appendChild(dock);
    }
    return dock;
  }

  function orderInto(container, ids) {
    if (!container) return 0;
    let moved = 0;
    for (let i = 0; i < ids.length; i++) {
      const el = document.getElementById(ids[i]);
      if (!el) continue;
      const expected = container.children[moved] || null;
      if (el.parentElement !== container || el !== expected) {
        container.insertBefore(el, expected);
      }
      moved++;
    }
    return moved;
  }

  function updateMetrics() {
    const root = document.documentElement;
    if (!root || !root.style) return { navH: 0, dockH: 0, headerH: 0, padBottom: 0 };

    const nav = document.querySelector('nav.hud-bottom');
    const dock = document.getElementById(BOTTOM_DOCK_ID);
    const header = document.querySelector('header.hud-top');

    const navH = nav ? Math.ceil(nav.getBoundingClientRect().height) : 64;
    const dockH = dock && dock.children.length > 0 ? Math.ceil(dock.getBoundingClientRect().height) : 44;
    const headerH = header ? Math.ceil(header.getBoundingClientRect().height) : 112;
    const safeNavH = navH > 0 ? navH : 64;
    const safeDockH = dockH > 0 ? dockH : 44;
    const padBottom = safeNavH + safeDockH + 22;

    root.style.setProperty('--ts-nav-h', safeNavH + 'px');
    root.style.setProperty('--ts-dock-h', safeDockH + 'px');
    root.style.setProperty('--ts-dock-bottom', (safeNavH + 6) + 'px');
    root.style.setProperty('--ts-header-h', headerH + 'px');
    root.style.setProperty('--ts-main-pad-bottom', padBottom + 'px');

    if (resizeObs) {
      if (nav && nav !== observedNav) {
        try { if (observedNav) resizeObs.unobserve(observedNav); } catch (_) {}
        try { resizeObs.observe(nav); observedNav = nav; } catch (_) {}
      }
      if (dock && dock !== observedDock) {
        try { if (observedDock) resizeObs.unobserve(observedDock); } catch (_) {}
        try { resizeObs.observe(dock); observedDock = dock; } catch (_) {}
      }
    }

    return { navH: safeNavH, dockH: safeDockH, headerH, padBottom };
  }

  function clearInlinePosition(ids) {
    for (let i = 0; i < ids.length; i++) {
      const el = document.getElementById(ids[i]);
      if (!el || !el.style) continue;
      el.style.removeProperty('top');
      el.style.removeProperty('left');
      el.style.removeProperty('right');
      el.style.removeProperty('bottom');
    }
  }

  function sync() {
    if (!document.body) return;
    ensureStyles();

    const topBar = ensureTopBar();
    const bottomDock = ensureBottomDock();

    orderInto(topBar, TOP_BTN_ORDER);
    // Na Cidadela, os quatro atalhos inferiores são temporariamente hospedados na fileira recolhível.
    // Nas outras abas, a dock global segue com sua ordem e comportamento originais.
    if (!document.body.classList.contains('ts-citadel-quickdock-active')) {
      orderInto(bottomDock, BOTTOM_ITEM_ORDER);
    }

    // Limpa coordenadas inline residuais (ex: drag salvo de online-client ou positionHubBtn)
    clearInlinePosition(TOP_BTN_ORDER);
    clearInlinePosition(['ts-cr-btn', 'ts-rx-btn', 'ts-sv-btn', 'ts-extras-dock']);

    const svBtn = document.getElementById('ts-sv-btn');
    if (svBtn && bottomDock && svBtn.parentElement === bottomDock) {
      svBtn.classList.add('in-dock');
    }

    updateMetrics();
  }

  function scheduleSync() {
    if (scheduled) return;
    scheduled = true;
    const run = () => {
      scheduled = false;
      sync();
    };
    if (typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(run);
    } else {
      setTimeout(run, 16);
    }
  }

  function init() {
    if (!document.body) return;
    sync();

    if (typeof window.ResizeObserver === 'function' && !resizeObs) {
      try {
        resizeObs = new window.ResizeObserver(() => updateMetrics());
      } catch (_) {
        resizeObs = null;
      }
      updateMetrics();
    }

    if (typeof window.MutationObserver === 'function' && !observer) {
      try {
        observer = new window.MutationObserver((mutations) => {
          for (let i = 0; i < mutations.length; i++) {
            const m = mutations[i];
            if (m.type === 'childList' && (m.addedNodes.length > 0 || m.removedNodes.length > 0)) {
              for (let j = 0; j < m.addedNodes.length; j++) {
                const n = m.addedNodes[j];
                if (n && n.nodeType === 1) {
                  const id = n.id || '';
                  if (TOP_BTN_ORDER.indexOf(id) !== -1 || BOTTOM_ITEM_ORDER.indexOf(id) !== -1 || id === BOTTOM_DOCK_ID) {
                    scheduleSync();
                    return;
                  }
                }
              }
            }
          }
        });
        observer.observe(document.body, { childList: true });
      } catch (_) {
        observer = null;
      }
    }

    window.addEventListener('resize', () => {
      clearInlinePosition(TOP_BTN_ORDER);
      clearInlinePosition(['ts-cr-btn', 'ts-rx-btn', 'ts-sv-btn', 'ts-extras-dock']);
      updateMetrics();
    });
    window.addEventListener('orientationchange', () => setTimeout(sync, 120));
    window.addEventListener('load', () => {
      sync();
      setTimeout(sync, 550);
    });

    document.addEventListener('click', (e) => {
      const target = e.target;
      if (target && target.closest && target.closest('.nav-btn')) {
        setTimeout(updateMetrics, 60);
      }
    }, true);

    // Reconciliação curta inicial caso módulos assíncronos injetem estilos ou botões depois.
    setTimeout(sync, 250);
    setTimeout(sync, 800);
    setTimeout(sync, 1800);
  }

  window.TDS_HUD_LAYOUT = {
    version: '1.0.0',
    sync,
    getMetrics: updateMetrics
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
