/* Trono de Sangue — Módulo Isolado de Animações e Game Juice (visual-juice.js)
 * 100% isolado: não altera game.js, extras.js ou outros módulos.
 * Foco em performance mobile: apenas transform e opacity (GPU), listeners passivos,
 * pausa automática fora da aba/em segundo plano e suporte a prefers-reduced-motion.
 */
(function () {
  'use strict';

  if (window.TDS_JUICE && window.TDS_JUICE.__initialized) return;

  const STYLE_ID = 'ts-vj-styles';
  const AMBIENT_ID = 'ts-vj-citadel-ambient';
  const FX_LAYER_ID = 'ts-vj-fx-layer';

  const MAX_FLY_PARTICLES = 28;
  const MAX_SPARKS = 26;
  const MAX_FLOATS = 12;
  const SHAKE_COOLDOWN_MS = 320;
  const HARVEST_COOLDOWN_MS = 120;

  let enabled = true;
  let fxLayer = null;
  let ambientLayer = null;
  let tabObserver = null;
  let resObserver = null;
  let battleLogObserver = null;
  let bodyClassObserver = null;
  let activeFlyCount = 0;
  let activeSparkCount = 0;
  let activeFloatCount = 0;
  let lastShakeAt = 0;
  let lastClickFxAt = 0;
  let lastBattleLogText = '';
  let lastResValues = Object.create(null);
  let sheenScanTimer = null;
  let pressTimer = null;
  let activePressedEl = null;

  const reducedMotionMq = (typeof window.matchMedia === 'function')
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;

  function prefersReducedMotion() {
    return !!(reducedMotionMq && reducedMotionMq.matches);
  }

  function isActive() {
    return enabled && !prefersReducedMotion();
  }

  const RESOURCE_META = {
    food:  { id: 'res-food',  pill: '.res-pill[data-res="food"]',  icon: '🌾', color: '#facc15', glow: '#fde047', label: '+ Comida!' },
    wood:  { id: 'res-wood',  pill: '.res-pill[data-res="wood"]',  icon: '🪵', color: '#fbbf24', glow: '#fde68a', label: '+ Madeira!' },
    stone: { id: 'res-stone', pill: '.res-pill[data-res="stone"]', icon: '🪨', color: '#cbd5e1', glow: '#e2e8f0', label: '+ Pedra!' },
    iron:  { id: 'res-iron',  pill: '.res-pill[data-res="iron"]',  icon: '⛓️', color: '#93c5fd', glow: '#dbeafe', label: '+ Ferro!' },
    gold:  { id: 'res-gold',  pill: '.res-pill[data-res="gold"]',  icon: '🪙', color: '#fde047', glow: '#fef08a', label: '+ Ouro!' },
    any:   { id: 'res-gold',  pill: '.res-pill[data-res="gold"]',  icon: '✨', color: '#fde68a', glow: '#fef08a', label: '+ Recursos!' }
  };

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = [
      /* 1. Camada ambiente na Cidadela (brasas/pó dourado + sombra de nuvem) */
      '#' + AMBIENT_ID + ' {',
      '  position: absolute; inset: 0; z-index: 15; pointer-events: none;',
      '  overflow: hidden; border-radius: inherit; contain: layout style paint;',
      '}',
      '.ts-vj-cloud {',
      '  position: absolute; top: -12%; left: -55%; width: 78%; height: 64%;',
      '  border-radius: 50%; pointer-events: none;',
      '  background: radial-gradient(ellipse at center, rgba(6, 12, 26, 0.24) 0%, rgba(10, 18, 34, 0.12) 45%, rgba(10, 18, 34, 0) 74%);',
      '  transform: translate3d(0, 0, 0);',
      '  will-change: transform, opacity;',
      '  animation: tsVjCloudDrift 28s linear infinite;',
      '}',
      '.ts-vj-cloud-2 {',
      '  top: 34%; left: -65%; width: 88%; height: 58%;',
      '  background: radial-gradient(ellipse at center, rgba(5, 10, 22, 0.18) 0%, rgba(10, 18, 34, 0.08) 48%, rgba(10, 18, 34, 0) 75%);',
      '  animation: tsVjCloudDrift 40s linear infinite -16s;',
      '}',
      '.ts-vj-mote {',
      '  position: absolute; border-radius: 50%; pointer-events: none;',
      '  background: radial-gradient(circle, #fef08a 0%, rgba(251, 191, 36, 0.85) 48%, rgba(251, 146, 60, 0) 100%);',
      '  opacity: 0; transform: translate3d(0, 0, 0) scale(0.8);',
      '  will-change: transform, opacity;',
      '  animation-name: tsVjMoteFloat;',
      '  animation-timing-function: ease-in-out;',
      '  animation-iteration-count: infinite;',
      '}',
      '.ts-vj-mote.ember {',
      '  background: radial-gradient(circle, #fed7aa 0%, rgba(249, 115, 22, 0.92) 45%, rgba(220, 38, 38, 0) 100%);',
      '}',
      '@keyframes tsVjCloudDrift {',
      '  0%   { transform: translate3d(-10%, 0, 0); opacity: 0; }',
      '  12%  { opacity: 1; }',
      '  88%  { opacity: 1; }',
      '  100% { transform: translate3d(215%, 4%, 0); opacity: 0; }',
      '}',
      '@keyframes tsVjMoteFloat {',
      '  0%   { transform: translate3d(0, 14px, 0) scale(0.65); opacity: 0; }',
      '  18%  { opacity: 0.85; }',
      '  55%  { transform: translate3d(var(--vj-dx, 10px), -34px, 0) scale(1.08); opacity: 0.78; }',
      '  82%  { opacity: 0.45; }',
      '  100% { transform: translate3d(calc(var(--vj-dx, 10px) * -0.5), -82px, 0) scale(0.45); opacity: 0; }',
      '}',

      /* Pausa limpa fora da aba Cidadela ou com app em segundo plano */
      '#' + AMBIENT_ID + '.ts-vj-paused .ts-vj-cloud,',
      '#' + AMBIENT_ID + '.ts-vj-paused .ts-vj-mote,',
      'body.ts-vj-doc-hidden .ts-vj-cloud,',
      'body.ts-vj-doc-hidden .ts-vj-mote,',
      'body.ts-vj-doc-hidden .map-pin::after,',
      'body.ts-vj-doc-hidden #ts-rg-btn::after,',
      'body.ts-vj-doc-hidden #ts-lo-btn::after,',
      'body.ts-vj-doc-hidden #ts-al-btn::after,',
      'body.ts-vj-doc-hidden #ts-le-fab::after,',
      'body.ts-vj-doc-hidden #ts-le-header-badge::after,',
      'body.ts-vj-doc-hidden #tdso-fab::after,',
      'body.ts-vj-doc-hidden #ts-bottom-dock #ts-sv-btn::after,',
      'body.ts-vj-doc-hidden .primary-btn::after,',
      'body.ts-vj-doc-hidden .ts-le-tab::after,',
      'body.ts-vj-doc-hidden .ts-vj-sheen::after {',
      '  animation-play-state: paused !important;',
      '}',

      /* Respiração/brilho suave nas placas dos prédios (sem alterar transform do botão) */
      '.map-pin::after {',
      '  content: ""; position: absolute; inset: -3px; border-radius: inherit;',
      '  border: 1.2px solid rgba(254, 240, 138, 0.56);',
      '  box-shadow: 0 0 10px rgba(250, 204, 21, 0.34);',
      '  pointer-events: none; z-index: -1;',
      '  opacity: 0.16; transform: scale(0.98);',
      '  will-change: transform, opacity;',
      '  animation: tsVjPinGlow 3.6s ease-in-out infinite;',
      '}',
      '.map-pin.pin-castle::after {',
      '  inset: -4px; border-width: 1.5px;',
      '  border-color: rgba(255, 243, 194, 0.85);',
      '  box-shadow: 0 0 15px rgba(250, 204, 21, 0.56);',
      '  animation-duration: 2.9s;',
      '}',
      '.map-pin:nth-of-type(2)::after { animation-delay: 0.35s; }',
      '.map-pin:nth-of-type(3)::after { animation-delay: 0.85s; }',
      '.map-pin:nth-of-type(4)::after { animation-delay: 1.25s; }',
      '.map-pin:nth-of-type(5)::after { animation-delay: 1.75s; }',
      '.map-pin:nth-of-type(6)::after { animation-delay: 2.15s; }',
      '.map-pin:nth-of-type(7)::after { animation-delay: 2.6s; }',
      '.map-pin:nth-of-type(8)::after { animation-delay: 3.0s; }',
      '.map-pin:nth-of-type(9)::after { animation-delay: 0.6s; }',
      '.map-pin:nth-of-type(10)::after { animation-delay: 1.55s; }',
      '@keyframes tsVjPinGlow {',
      '  0%, 100% { opacity: 0.14; transform: scale(0.97); }',
      '  50%      { opacity: 0.82; transform: scale(1.06); }',
      '}',

      /* Reflexo metálico periódico nos botões principais (VIP, Ranking, Eventos, etc.) */
      '#ts-rg-btn, #ts-lo-btn, #ts-al-btn, #ts-le-fab, #ts-le-header-badge, #tdso-fab {',
      '  overflow: hidden;',
      '}',
      '.primary-btn, .ts-le-tab, .ts-vj-sheen {',
      '  position: relative; overflow: hidden;',
      '}',
      '#ts-bottom-dock #ts-sv-btn {',
      '  position: relative !important; inset: auto !important; overflow: hidden;',
      '}',
      '#ts-rg-btn::after, #ts-lo-btn::after, #ts-al-btn::after, #ts-le-fab::after,',
      '#ts-le-header-badge::after, #tdso-fab::after, #ts-bottom-dock #ts-sv-btn::after,',
      '.primary-btn::after, .ts-le-tab::after, .ts-vj-sheen::after {',
      '  content: ""; position: absolute; top: -25%; bottom: -25%; left: 0; width: 48%;',
      '  pointer-events: none; z-index: 1;',
      '  background: linear-gradient(105deg, rgba(255,255,255,0) 0%, rgba(255,248,210,0.34) 48%, rgba(255,255,255,0.5) 52%, rgba(255,255,255,0) 100%);',
      '  opacity: 0; transform: translate3d(-165%, 0, 0) skewX(-22deg);',
      '  will-change: transform, opacity;',
      '  animation: tsVjSheen 5.8s cubic-bezier(0.3, 0, 0.2, 1) infinite;',
      '}',
      '#ts-rg-btn::after { animation-delay: 0.4s; animation-duration: 5.4s; }',
      '#ts-lo-btn::after { animation-delay: 1.9s; animation-duration: 5.8s; }',
      '#ts-al-btn::after { animation-delay: 3.4s; animation-duration: 6.2s; }',
      '#ts-le-fab::after, #ts-le-header-badge::after { animation-delay: 1.1s; animation-duration: 5.2s; }',
      '#tdso-fab::after { animation-delay: 2.7s; animation-duration: 6.8s; }',
      '#ts-bottom-dock #ts-sv-btn::after { animation-delay: 4.1s; animation-duration: 6.4s; }',
      '.primary-btn::after { animation-delay: 0.9s; animation-duration: 6.2s; }',
      '.ts-vj-sheen::after { animation-delay: 1.5s; animation-duration: 5.5s; }',
      '@keyframes tsVjSheen {',
      '  0%, 72% { transform: translate3d(-165%, 0, 0) skewX(-22deg); opacity: 0; }',
      '  76%     { opacity: 1; }',
      '  90%     { opacity: 0.9; }',
      '  94%, 100% { transform: translate3d(340%, 0, 0) skewX(-22deg); opacity: 0; }',
      '}',

      /* 2. Camada global fixa de partículas e textos flutuantes */
      '#' + FX_LAYER_ID + ' {',
      '  position: fixed; inset: 0; z-index: 2147483500;',
      '  pointer-events: none; overflow: hidden; contain: layout style size;',
      '}',
      '.ts-vj-fly {',
      '  position: fixed; left: 0; top: 0; width: 20px; height: 20px;',
      '  margin: -10px 0 0 -10px; display: flex; align-items: center; justify-content: center;',
      '  font-size: 15px; line-height: 1; pointer-events: none;',
      '  will-change: transform, opacity; user-select: none;',
      '  text-shadow: 0 2px 6px rgba(0, 0, 0, 0.72);',
      '}',
      '.ts-vj-spark {',
      '  position: fixed; left: 0; top: 0; width: 10px; height: 3px;',
      '  margin: -1.5px 0 0 -5px; border-radius: 999px; pointer-events: none;',
      '  will-change: transform, opacity;',
      '}',
      '.ts-vj-float {',
      '  position: fixed; left: 0; top: 0; pointer-events: none;',
      '  will-change: transform, opacity; white-space: nowrap; user-select: none;',
      '}',
      '.ts-vj-float > span {',
      '  display: inline-block; transform: translateX(-50%);',
      '  font: 800 13px/1.1 "Inter", system-ui, -apple-system, sans-serif;',
      '  letter-spacing: 0.01em; padding: 3px 8px; border-radius: 999px;',
      '  background: rgba(12, 18, 32, 0.86);',
      '  border: 1px solid rgba(254, 240, 138, 0.55);',
      '  text-shadow: 0 2px 6px rgba(0, 0, 0, 0.9);',
      '}',

      /* Pulse dourado nos contadores de recursos */
      '.res-pill {',
      '  position: relative; will-change: transform;',
      '}',
      '.res-pill::after {',
      '  content: ""; position: absolute; inset: -2px; border-radius: inherit;',
      '  border: 1.5px solid #fde047;',
      '  box-shadow: 0 0 12px rgba(250, 204, 21, 0.65);',
      '  pointer-events: none; opacity: 0; transform: scale(0.95);',
      '  will-change: transform, opacity;',
      '}',
      '.res-pill.ts-vj-pulse-a { animation: tsVjResPulseA 0.34s cubic-bezier(0.22, 1, 0.36, 1); }',
      '.res-pill.ts-vj-pulse-b { animation: tsVjResPulseB 0.34s cubic-bezier(0.22, 1, 0.36, 1); }',
      '.res-pill.ts-vj-pulse-a::after { animation: tsVjResRingA 0.42s ease-out; }',
      '.res-pill.ts-vj-pulse-b::after { animation: tsVjResRingB 0.42s ease-out; }',
      '.res-pill.ts-vj-spend-a { animation: tsVjResSpendA 0.24s ease-out; }',
      '.res-pill.ts-vj-spend-b { animation: tsVjResSpendB 0.24s ease-out; }',
      '@keyframes tsVjResPulseA {',
      '  0%   { transform: scale(1); }',
      '  40%  { transform: scale(1.16); }',
      '  100% { transform: scale(1); }',
      '}',
      '@keyframes tsVjResPulseB {',
      '  0%   { transform: scale(1); }',
      '  40%  { transform: scale(1.16); }',
      '  100% { transform: scale(1); }',
      '}',
      '@keyframes tsVjResRingA {',
      '  0%   { opacity: 0.95; transform: scale(0.96); }',
      '  100% { opacity: 0; transform: scale(1.24); }',
      '}',
      '@keyframes tsVjResRingB {',
      '  0%   { opacity: 0.95; transform: scale(0.96); }',
      '  100% { opacity: 0; transform: scale(1.24); }',
      '}',
      '@keyframes tsVjResSpendA {',
      '  0%   { transform: scale(1); }',
      '  45%  { transform: scale(0.92); }',
      '  100% { transform: scale(1); }',
      '}',
      '@keyframes tsVjResSpendB {',
      '  0%   { transform: scale(1); }',
      '  45%  { transform: scale(0.92); }',
      '  100% { transform: scale(1); }',
      '}',

      /* 3. Tremor de tela leve (200ms) no container seguro (nunca no body!) */
      '.ts-vj-shake-a { animation: tsVjShakeA 0.2s ease-out; }',
      '.ts-vj-shake-b { animation: tsVjShakeB 0.2s ease-out; }',
      '@keyframes tsVjShakeA {',
      '  0%, 100% { transform: translate3d(0, 0, 0); }',
      '  18% { transform: translate3d(-4px, 2px, 0); }',
      '  38% { transform: translate3d(4px, -2px, 0); }',
      '  58% { transform: translate3d(-3px, -2px, 0); }',
      '  78% { transform: translate3d(2px, 1px, 0); }',
      '}',
      '@keyframes tsVjShakeB {',
      '  0%, 100% { transform: translate3d(0, 0, 0); }',
      '  18% { transform: translate3d(4px, -2px, 0); }',
      '  38% { transform: translate3d(-4px, 2px, 0); }',
      '  58% { transform: translate3d(3px, 1px, 0); }',
      '  78% { transform: translate3d(-2px, -1px, 0); }',
      '}',

      /* 4. Toque tátil elástico scale(0.95) preservando translate(-50%,-50%) */
      'button:not(.map-pin):not(.ts-mg-enemy):not(:disabled),',
      '[role="button"]:not(.map-pin):not(.ts-mg-enemy):not([aria-disabled="true"]) {',
      '  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1);',
      '}',
      'button:not(.map-pin):not(.ts-mg-enemy):not(:disabled):active,',
      '[role="button"]:not(.map-pin):not(.ts-mg-enemy):not([aria-disabled="true"]):active,',
      '.ts-vj-pressed:not(.map-pin):not(.ts-mg-enemy) {',
      '  transform: scale(0.95) !important;',
      '}',
      '.map-pin:not(:disabled) {',
      '  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.2s ease;',
      '}',
      '.map-pin:not(:disabled):active,',
      '.map-pin.ts-vj-pressed {',
      '  transform: translate(-50%, -50%) scale(0.95) !important;',
      '}',
      '.ts-mg-enemy:active,',
      '.ts-mg-enemy.ts-vj-pressed {',
      '  transform: translate(-50%, -50%) scale(0.95) !important;',
      '}',

      /* Entrada suave (fade + zoom leve) nos modais e gaveta inferior */
      '#sheet-backdrop, #ts-extras-overlay, #ts-offline-overlay, #ts-rx-overlay,',
      '#ts-cr-overlay, #ts-sv-overlay, #ts-lo-overlay, #ts-al-overlay,',
      '#ts-rg-overlay, #ts-le-modal, #ts-admin-overlay, #tdso-overlay.open {',
      '  animation: tsVjFadeIn 0.2s ease-out;',
      '}',
      '.ts-ex-card, .ts-rx-card, .ts-cr-card, .ts-sv-card, .ts-lo-card,',
      '.ts-al-card, .ts-rg-card, #ts-le-modal-inner, #tdso-modal {',
      '  animation: tsVjModalPop 0.24s cubic-bezier(0.16, 1, 0.3, 1);',
      '}',
      '#sheet-backdrop .bottom-sheet {',
      '  animation: tsVjSheetPop 0.26s cubic-bezier(0.16, 1, 0.3, 1);',
      '}',
      '@keyframes tsVjFadeIn {',
      '  0%   { opacity: 0; }',
      '  100% { opacity: 1; }',
      '}',
      '@keyframes tsVjModalPop {',
      '  0%   { opacity: 0; transform: translate3d(0, 12px, 0) scale(0.94); }',
      '  100% { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }',
      '}',
      '@keyframes tsVjSheetPop {',
      '  0%   { opacity: 0; transform: translate3d(0, 26px, 0) scale(0.97); }',
      '  100% { opacity: 1; transform: translate3d(0, 0, 0) scale(1); }',
      '}',

      /* Respeito total à acessibilidade de movimento reduzido */
      '@media (prefers-reduced-motion: reduce) {',
      '  #' + AMBIENT_ID + ' { display: none !important; }',
      '  .map-pin::after, #ts-rg-btn::after, #ts-lo-btn::after, #ts-al-btn::after,',
      '  #ts-le-fab::after, #ts-le-header-badge::after, #tdso-fab::after,',
      '  #ts-bottom-dock #ts-sv-btn::after, .primary-btn::after, .ts-le-tab::after,',
      '  .ts-vj-sheen::after, .res-pill::after {',
      '    animation: none !important; display: none !important;',
      '  }',
      '  #sheet-backdrop, #ts-extras-overlay, #ts-offline-overlay, #ts-rx-overlay,',
      '  #ts-cr-overlay, #ts-sv-overlay, #ts-lo-overlay, #ts-al-overlay,',
      '  #ts-rg-overlay, #ts-le-modal, #ts-admin-overlay, #tdso-overlay.open,',
      '  .ts-ex-card, .ts-rx-card, .ts-cr-card, .ts-sv-card, .ts-lo-card,',
      '  .ts-al-card, .ts-rg-card, #ts-le-modal-inner, #tdso-modal,',
      '  #sheet-backdrop .bottom-sheet, .ts-vj-shake-a, .ts-vj-shake-b,',
      '  .res-pill.ts-vj-pulse-a, .res-pill.ts-vj-pulse-b {',
      '    animation: none !important;',
      '  }',
      '}',
      'body.ts-vj-disabled #' + AMBIENT_ID + ' { display: none !important; }'
    ].join('\n');
    (document.head || document.documentElement).appendChild(style);
  }

  function ensureFxLayer() {
    if (fxLayer && fxLayer.isConnected) return fxLayer;
    let existing = document.getElementById(FX_LAYER_ID);
    if (!existing) {
      existing = document.createElement('div');
      existing.id = FX_LAYER_ID;
      existing.setAttribute('aria-hidden', 'true');
      document.body.appendChild(existing);
    }
    fxLayer = existing;
    return fxLayer;
  }

  function mountCitadelAmbient() {
    const map = document.getElementById('citadel-map');
    if (!map) return;
    const existing = document.getElementById(AMBIENT_ID);
    if (existing) {
      ambientLayer = existing;
      syncAmbientPause();
      return;
    }

    const layer = document.createElement('div');
    layer.id = AMBIENT_ID;
    layer.setAttribute('aria-hidden', 'true');

    const cloud1 = document.createElement('div');
    cloud1.className = 'ts-vj-cloud';
    const cloud2 = document.createElement('div');
    cloud2.className = 'ts-vj-cloud ts-vj-cloud-2';
    layer.appendChild(cloud1);
    layer.appendChild(cloud2);

    // 14 partículas leves (pó dourado / brasas) distribuídas pelo cenário
    const motes = [
      { l: 11, t: 38, s: 4, d: 8.5, dl: -1.2, dx: 12, ember: false },
      { l: 22, t: 62, s: 3, d: 9.8, dl: -4.1, dx: -9, ember: true },
      { l: 31, t: 48, s: 5, d: 10.6, dl: -2.4, dx: 14, ember: false },
      { l: 39, t: 74, s: 4, d: 7.9, dl: -5.3, dx: 8, ember: true },
      { l: 46, t: 39, s: 5, d: 11.4, dl: -0.7, dx: -11, ember: false },
      { l: 52, t: 56, s: 3, d: 8.2, dl: -3.5, dx: 10, ember: true },
      { l: 58, t: 29, s: 4, d: 12.1, dl: -6.2, dx: -8, ember: false },
      { l: 64, t: 69, s: 5, d: 9.1, dl: -1.8, dx: 13, ember: false },
      { l: 72, t: 44, s: 3, d: 7.6, dl: -4.7, dx: -12, ember: true },
      { l: 79, t: 59, s: 4, d: 10.2, dl: -2.9, dx: 9, ember: false },
      { l: 86, t: 36, s: 3, d: 9.4, dl: -5.8, dx: -10, ember: true },
      { l: 17, t: 81, s: 4, d: 10.8, dl: -7.1, dx: 11, ember: false },
      { l: 48, t: 86, s: 3, d: 8.7, dl: -3.1, dx: -7, ember: true },
      { l: 76, t: 80, s: 4, d: 11.2, dl: -0.4, dx: 12, ember: false }
    ];

    const frag = document.createDocumentFragment();
    for (let i = 0; i < motes.length; i++) {
      const m = motes[i];
      const dot = document.createElement('span');
      dot.className = 'ts-vj-mote' + (m.ember ? ' ember' : '');
      dot.style.left = m.l + '%';
      dot.style.top = m.t + '%';
      dot.style.width = m.s + 'px';
      dot.style.height = m.s + 'px';
      dot.style.animationDuration = m.d + 's';
      dot.style.animationDelay = m.dl + 's';
      dot.style.setProperty('--vj-dx', m.dx + 'px');
      frag.appendChild(dot);
    }
    layer.appendChild(frag);
    map.appendChild(layer);
    ambientLayer = layer;
    syncAmbientPause();
  }

  function syncAmbientPause() {
    const docHidden = !!document.hidden;
    if (document.body) {
      document.body.classList.toggle('ts-vj-doc-hidden', docHidden);
    }
    if (!ambientLayer) return;
    const citadelTab = document.getElementById('tab-citadel');
    const tabActive = !citadelTab || citadelTab.classList.contains('active');
    ambientLayer.classList.toggle('ts-vj-paused', docHidden || !tabActive);
  }

  function parseNumeric(text) {
    const cleaned = String(text || '').replace(/[^\d-]/g, '');
    if (!cleaned) return NaN;
    const num = Number(cleaned);
    return Number.isFinite(num) ? num : NaN;
  }

  function pulsePill(pill, isGain) {
    if (!pill || !isActive()) return;
    const prev = pill.getAttribute('data-vj-pt') === 'a' ? 'b' : 'a';
    pill.setAttribute('data-vj-pt', prev);
    pill.classList.remove('ts-vj-pulse-a', 'ts-vj-pulse-b', 'ts-vj-spend-a', 'ts-vj-spend-b');
    const cls = (isGain ? 'ts-vj-pulse-' : 'ts-vj-spend-') + prev;
    if (typeof window.requestAnimationFrame === 'function') {
      window.requestAnimationFrame(() => {
        pill.classList.add(cls);
      });
    } else {
      pill.classList.add(cls);
    }
  }

  function pulseResource(key, isGain) {
    const meta = RESOURCE_META[key] || RESOURCE_META.gold;
    const pill = document.querySelector(meta.pill) || document.querySelector('.res-pill[data-res="gold"]');
    pulsePill(pill, isGain !== false);
  }

  function watchResources() {
    const keys = ['food', 'wood', 'stone', 'iron', 'gold'];
    keys.forEach((k) => {
      const el = document.getElementById(RESOURCE_META[k].id);
      if (!el) return;
      lastResValues[k] = parseNumeric(el.textContent);
    });

    if (typeof MutationObserver !== 'function') return;
    if (resObserver) resObserver.disconnect();
    resObserver = new MutationObserver(() => {
      if (!isActive()) return;
      for (let i = 0; i < keys.length; i++) {
        const k = keys[i];
        const el = document.getElementById(RESOURCE_META[k].id);
        if (!el) continue;
        const val = parseNumeric(el.textContent);
        const prev = lastResValues[k];
        if (!Number.isNaN(val) && !Number.isNaN(prev) && val !== prev) {
          lastResValues[k] = val;
          pulsePill(el.closest('.res-pill'), val > prev);
        } else if (!Number.isNaN(val)) {
          lastResValues[k] = val;
        }
      }
    });

    keys.forEach((k) => {
      const el = document.getElementById(RESOURCE_META[k].id);
      if (el) {
        resObserver.observe(el, { characterData: true, childList: true, subtree: true });
      }
    });
  }

  function animateElement(el, keyframes, options, onDone) {
    let cleaned = false;
    const finish = () => {
      if (cleaned) return;
      cleaned = true;
      if (el.parentNode) el.parentNode.removeChild(el);
      if (onDone) onDone();
    };

    const duration = (options && options.duration) || 600;
    const delay = (options && options.delay) || 0;

    if (typeof el.animate === 'function') {
      try {
        const anim = el.animate(keyframes, options);
        anim.onfinish = finish;
        anim.oncancel = finish;
        setTimeout(finish, duration + delay + 180);
        return;
      } catch (_) {}
    }

    // Fallback leve caso Web Animations API não esteja disponível
    const first = keyframes[0];
    const last = keyframes[keyframes.length - 1];
    el.style.transform = first.transform;
    el.style.opacity = String(first.opacity == null ? 1 : first.opacity);
    setTimeout(() => {
      el.style.transition = 'transform ' + duration + 'ms cubic-bezier(0.22, 1, 0.36, 1), opacity ' + duration + 'ms ease-out';
      el.style.transform = last.transform;
      el.style.opacity = String(last.opacity == null ? 0 : last.opacity);
    }, Math.max(16, delay));
    setTimeout(finish, duration + delay + 140);
  }

  function spawnFloatText(x, y, text, color) {
    if (!isActive() || activeFloatCount >= MAX_FLOATS) return;
    const layer = ensureFxLayer();
    activeFloatCount++;

    const wrap = document.createElement('div');
    wrap.className = 'ts-vj-float';
    const inner = document.createElement('span');
    inner.textContent = String(text || '+ Recursos!');
    inner.style.color = color || '#fde68a';
    if (color) inner.style.borderColor = color;
    wrap.appendChild(inner);
    layer.appendChild(wrap);

    const sx = Math.round(x);
    const sy = Math.round(y - 12);
    animateElement(
      wrap,
      [
        { transform: 'translate3d(' + sx + 'px,' + sy + 'px,0) scale(0.72)', opacity: 0, offset: 0 },
        { transform: 'translate3d(' + sx + 'px,' + (sy - 20) + 'px,0) scale(1.08)', opacity: 1, offset: 0.2 },
        { transform: 'translate3d(' + sx + 'px,' + (sy - 72) + 'px,0) scale(0.96)', opacity: 0, offset: 1 }
      ],
      { duration: 920, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' },
      () => { activeFloatCount = Math.max(0, activeFloatCount - 1); }
    );
  }

  function getTargetCoords(resKey) {
    const meta = RESOURCE_META[resKey] || RESOURCE_META.gold;
    const targetEl = document.querySelector(meta.pill) || document.querySelector('.resource-bar') || document.querySelector('.hud-top');
    if (targetEl && typeof targetEl.getBoundingClientRect === 'function') {
      const r = targetEl.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        return { x: r.left + r.width / 2, y: r.top + r.height / 2, el: targetEl };
      }
    }
    const w = window.innerWidth || 360;
    return { x: w * 0.78, y: 58, el: null };
  }

  function spawnFlyingParticles(x, y, resKey, count) {
    if (!isActive()) return;
    const meta = RESOURCE_META[resKey] || RESOURCE_META.any;
    const target = getTargetCoords(resKey);
    const avail = MAX_FLY_PARTICLES - activeFlyCount;
    if (avail <= 0) return;
    const total = Math.min(Math.max(1, count || 6), avail);

    const layer = ensureFxLayer();
    const frag = document.createDocumentFragment();
    const nodes = [];

    for (let i = 0; i < total; i++) {
      activeFlyCount++;
      const el = document.createElement('span');
      el.className = 'ts-vj-fly';
      el.textContent = (i % 3 === 0 && resKey === 'any') ? '🪙' : meta.icon;
      frag.appendChild(el);
      nodes.push(el);
    }
    layer.appendChild(frag);

    for (let i = 0; i < nodes.length; i++) {
      const el = nodes[i];
      const angle = (Math.PI * 2 * i) / nodes.length + (Math.random() - 0.5) * 0.55;
      const spread = 24 + Math.random() * 28;
      const sx = x + Math.cos(angle) * spread;
      const sy = y + Math.sin(angle) * spread;
      const fan = (i - (nodes.length - 1) / 2) * 32;
      const mx = (sx + target.x) * 0.5 + fan + (Math.random() - 0.5) * 34;
      const my = Math.min(sy, target.y) + (Math.random() * 55 - 25);
      const duration = 560 + Math.floor(Math.random() * 200);
      const delay = i * 38;
      const isLast = (i === nodes.length - 1);

      animateElement(
        el,
        [
          { transform: 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) scale(0.3)', opacity: 0, offset: 0 },
          { transform: 'translate3d(' + sx.toFixed(1) + 'px,' + sy.toFixed(1) + 'px,0) scale(1.12)', opacity: 1, offset: 0.2 },
          { transform: 'translate3d(' + mx.toFixed(1) + 'px,' + my.toFixed(1) + 'px,0) scale(0.95)', opacity: 1, offset: 0.58 },
          { transform: 'translate3d(' + target.x.toFixed(1) + 'px,' + target.y.toFixed(1) + 'px,0) scale(0.45)', opacity: 0.12, offset: 1 }
        ],
        { duration: duration, delay: delay, easing: 'cubic-bezier(0.25, 0.85, 0.35, 1)', fill: 'forwards' },
        () => {
          activeFlyCount = Math.max(0, activeFlyCount - 1);
          if (isLast && target.el && target.el.classList && target.el.classList.contains('res-pill')) {
            pulsePill(target.el, true);
          }
        }
      );
    }
  }

  function spawnSparkBurst(x, y, palette, count) {
    if (!isActive()) return;
    const avail = MAX_SPARKS - activeSparkCount;
    if (avail <= 0) return;
    const total = Math.min(Math.max(1, count || 12), avail);

    const colors = palette || ['#fde047', '#fb923c', '#f87171', '#ffffff'];
    const layer = ensureFxLayer();
    const frag = document.createDocumentFragment();
    const nodes = [];

    for (let i = 0; i < total; i++) {
      activeSparkCount++;
      const sp = document.createElement('span');
      sp.className = 'ts-vj-spark';
      sp.style.background = colors[i % colors.length];
      sp.style.boxShadow = '0 0 6px ' + colors[i % colors.length];
      frag.appendChild(sp);
      nodes.push(sp);
    }
    layer.appendChild(frag);

    for (let i = 0; i < nodes.length; i++) {
      const sp = nodes[i];
      const angle = (Math.PI * 2 * i) / nodes.length + (Math.random() - 0.5) * 0.38;
      const dist = 42 + Math.random() * 58;
      const deg = (angle * 180) / Math.PI;
      const ex = x + Math.cos(angle) * dist;
      const ey = y + Math.sin(angle) * dist;
      const dur = 360 + Math.floor(Math.random() * 190);

      animateElement(
        sp,
        [
          { transform: 'translate3d(' + x.toFixed(1) + 'px,' + y.toFixed(1) + 'px,0) rotate(' + deg.toFixed(1) + 'deg) scaleX(0.6)', opacity: 1, offset: 0 },
          { transform: 'translate3d(' + ex.toFixed(1) + 'px,' + ey.toFixed(1) + 'px,0) rotate(' + deg.toFixed(1) + 'deg) scaleX(1.35)', opacity: 0.9, offset: 0.55 },
          { transform: 'translate3d(' + (ex + Math.cos(angle) * 14).toFixed(1) + 'px,' + (ey + Math.sin(angle) * 14).toFixed(1) + 'px,0) rotate(' + deg.toFixed(1) + 'deg) scaleX(0.2)', opacity: 0, offset: 1 }
        ],
        { duration: dur, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' },
        () => { activeSparkCount = Math.max(0, activeSparkCount - 1); }
      );
    }
  }

  function findVisibleModalCard() {
    const pairs = [
      ['#tdso-overlay.open', '#tdso-modal'],
      ['#ts-rg-overlay', '.ts-rg-card'],
      ['#ts-al-overlay', '.ts-al-card'],
      ['#ts-lo-overlay', '.ts-lo-card'],
      ['#ts-sv-overlay', '.ts-sv-card'],
      ['#ts-cr-overlay', '.ts-cr-card'],
      ['#ts-rx-overlay', '.ts-rx-card'],
      ['#ts-extras-overlay', '.ts-ex-card'],
      ['#ts-offline-overlay', '.ts-ex-card'],
      ['#ts-le-modal', '#ts-le-modal-inner'],
      ['#sheet-backdrop', '.bottom-sheet']
    ];
    for (let i = 0; i < pairs.length; i++) {
      const ov = document.querySelector(pairs[i][0]);
      if (!ov || ov.hidden) continue;
      if (ov.id === 'tdso-overlay' || (ov.style && ov.style.display === 'flex') || (ov.id === 'sheet-backdrop' && !ov.hidden)) {
        const card = ov.querySelector(pairs[i][1]);
        if (card) return card;
      }
    }
    return null;
  }

  function triggerShake(targetEl) {
    if (!isActive()) return;
    const now = Date.now();
    if (now - lastShakeAt < SHAKE_COOLDOWN_MS) return;
    lastShakeAt = now;

    // Nunca aplica transform no body/html (preserva position: fixed dos modais e botões)
    const el = targetEl || findVisibleModalCard() || document.querySelector('.game-main');
    if (!el) return;

    if (typeof el.animate === 'function') {
      try {
        el.animate(
          [
            { transform: 'translate3d(0, 0, 0)' },
            { transform: 'translate3d(-4px, 2px, 0)', offset: 0.18 },
            { transform: 'translate3d(4px, -2px, 0)', offset: 0.38 },
            { transform: 'translate3d(-3px, -2px, 0)', offset: 0.58 },
            { transform: 'translate3d(2px, 1px, 0)', offset: 0.78 },
            { transform: 'translate3d(0, 0, 0)' }
          ],
          { duration: 200, easing: 'ease-out' }
        );
        return;
      } catch (_) {}
    }

    if (el.classList && el.classList.contains('game-main')) {
      const next = el.getAttribute('data-vj-sh') === 'a' ? 'b' : 'a';
      el.setAttribute('data-vj-sh', next);
      el.classList.remove('ts-vj-shake-a', 'ts-vj-shake-b');
      const cls = 'ts-vj-shake-' + next;
      if (typeof window.requestAnimationFrame === 'function') {
        window.requestAnimationFrame(() => el.classList.add(cls));
      } else {
        el.classList.add(cls);
      }
      setTimeout(() => el.classList.remove('ts-vj-shake-a', 'ts-vj-shake-b'), 240);
    }
  }

  function triggerImpact(x, y, label, palette) {
    const cx = Number.isFinite(x) ? x : (window.innerWidth || 360) * 0.5;
    const cy = Number.isFinite(y) ? y : (window.innerHeight || 640) * 0.45;
    triggerShake();
    spawnSparkBurst(cx, cy, palette, 12);
    if (label) spawnFloatText(cx, cy, label, '#fde047');
  }

  function getEventPoint(e, el) {
    if (e && typeof e.clientX === 'number' && typeof e.clientY === 'number' && (e.clientX > 0 || e.clientY > 0)) {
      return { x: e.clientX, y: e.clientY };
    }
    if (el && typeof el.getBoundingClientRect === 'function') {
      const r = el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }
    return { x: (window.innerWidth || 360) * 0.5, y: (window.innerHeight || 640) * 0.5 };
  }

  function detectResourceKey(btn, text) {
    const dc = btn.getAttribute('data-collect');
    if (dc && RESOURCE_META[dc]) return dc;
    if (/fazenda|comida|trigo|food/.test(text)) return 'food';
    if (/serraria|madeira|lenha|wood/.test(text)) return 'wood';
    if (/pedreira|pedra|stone/.test(text)) return 'stone';
    if (/mina|ferro|iron/.test(text)) return 'iron';
    if (/ouro|gold|caravana|bônus|bonus|recompensa|resgatar|aplicar ao reino/.test(text)) return 'gold';
    return 'any';
  }

  function handleClick(e) {
    if (!isActive() || !e.target || typeof e.target.closest !== 'function') return;
    const btn = e.target.closest('button, [role="button"], .map-pin, .squad-slot');
    if (!btn || btn.disabled || btn.getAttribute('aria-disabled') === 'true') return;

    const now = Date.now();
    if (now - lastClickFxAt < HARVEST_COOLDOWN_MS) return;

    const id = btn.id || '';
    const text = (btn.textContent || '').replace(/\s+/g, ' ').trim().toLowerCase();
    const cls = typeof btn.className === 'string' ? btn.className : '';
    const pt = getEventPoint(e, btn);

    // A) Combate / Rally / Conquista / Resgate com tremor + explosão de faíscas
    const isCombat =
      id === 'btn-attack-boss' ||
      id === 'ts-al-create-rally' ||
      id === 'tdso-t-attack' ||
      id === 'tdso-ps-atk' ||
      btn.hasAttribute('data-cb-attack') ||
      btn.hasAttribute('data-al-join') ||
      /\b(atacar|iniciar incursão|convocar rally|entrar no rally|disputar|conquistar)\b/.test(text);

    if (isCombat) {
      lastClickFxAt = now;
      const isRally = /rally/.test(text) || id === 'ts-al-create-rally' || btn.hasAttribute('data-al-join');
      triggerImpact(pt.x, pt.y, isRally ? '🔥 Rally!' : '⚔️ Ataque!', ['#fef08a', '#fb923c', '#ef4444', '#ffffff']);
      return;
    }

    // B) Colheita / Coleta / Resgate de recompensas -> texto flutuante + 6-8 partículas até o topo
    const isClaim =
      btn.hasAttribute('data-collect') ||
      btn.hasAttribute('data-lo-claim') ||
      btn.hasAttribute('data-cb-sync') ||
      id === 'ts-daily-claim' ||
      id === 'ts-event-claim' ||
      id === 'ts-off-claim' ||
      id === 'ts-sv-sync-btn' ||
      id === 'ts-lo-apply-gold' ||
      id === 'tdso-t-collect' ||
      id === 'tdso-t-collect-all' ||
      /colher|coletar|resgatar|aplicar ao reino|enviar ao pátio/.test(text);

    if (isClaim) {
      lastClickFxAt = now;
      const resKey = detectResourceKey(btn, text);
      const meta = RESOURCE_META[resKey] || RESOURCE_META.any;
      const isBigReward = /resgatar|coletar tudo|aplicar|bônus|bonus|baú|bau|evento|caravana/.test(text) ||
        btn.hasAttribute('data-lo-claim') || id === 'ts-daily-claim' || id === 'ts-off-claim';
      const particleCount = 6 + Math.floor(Math.random() * 3); // 6 a 8 partículas
      spawnFlyingParticles(pt.x, pt.y, resKey, particleCount);
      spawnFloatText(pt.x, pt.y, isBigReward ? '🏆 ' + meta.label : meta.label, meta.glow);
      if (isBigReward) {
        triggerShake();
        spawnSparkBurst(pt.x, pt.y, ['#fef08a', '#4ade80', '#fbbf24', '#ffffff'], 10);
      }
      return;
    }

    // C) Botões de ação / upgrade / forja / recrutamento / envio
    const isAction =
      id === 'sheet-upgrade' ||
      id === 'btn-scout' ||
      id === 'btn-use-speedup15' ||
      id === 'btn-use-finish' ||
      id === 'tdso-c-wall' ||
      btn.hasAttribute('data-cb-equip') ||
      btn.hasAttribute('data-upgrade') ||
      /\bprimary-btn\b|\baction-btn\b|\bmini-gold-btn\b/.test(cls) ||
      /melhorar|upar|recrutar|pesquisar|restaurar|desmontar|forjar|equipar|evoluir|expedição|enviar|ativar|comprar|girar|acelerar|concluir/.test(text);

    if (isAction) {
      lastClickFxAt = now;
      const isForge = /desmontar|restaurar|forjar|equipar/.test(text) || btn.hasAttribute('data-cb-equip');
      const isUpgrade = /melhorar|upar|evoluir|pesquisar|acelerar|concluir/.test(text) || id === 'sheet-upgrade' || id === 'tdso-c-wall';
      const isSpinOrBuy = /comprar|girar|baú|bau|vip|ativar/.test(text);

      const label = isForge ? '⚒️' : (isUpgrade ? '⬆️ ✨' : (isSpinOrBuy ? '✨' : '⚔️'));
      spawnFloatText(pt.x, pt.y, label, '#fde68a');
      spawnFlyingParticles(pt.x, pt.y, isSpinOrBuy ? 'gold' : 'any', 5);
      if (isUpgrade || isSpinOrBuy) {
        spawnSparkBurst(pt.x, pt.y, ['#fde047', '#f59e0b', '#ffffff'], 7);
      }
      return;
    }

    if (/\b(nav-btn|ts-le-tab|ts-cr-tab|ts-ex-tab|ts-rx-tab|ts-sv-tab)\b/.test(cls)) {
      scheduleSheenScan();
    }
  }

  function watchBattleLog() {
    const log = document.getElementById('battle-log');
    if (!log || typeof MutationObserver !== 'function') return;
    lastBattleLogText = (log.textContent || '').trim();
    if (battleLogObserver) battleLogObserver.disconnect();
    battleLogObserver = new MutationObserver(() => {
      if (!isActive()) return;
      const txt = (log.textContent || '').trim();
      if (!log.hidden && txt && txt !== lastBattleLogText) {
        lastBattleLogText = txt;
        const r = (typeof log.getBoundingClientRect === 'function') ? log.getBoundingClientRect() : null;
        const cx = r && r.width > 0 ? r.left + r.width / 2 : (window.innerWidth || 360) * 0.5;
        const cy = r && r.height > 0 ? Math.max(90, r.top + Math.min(40, r.height / 2)) : (window.innerHeight || 640) * 0.48;
        if (/vitória|venceu|derrot|recompensa|saque|dano/i.test(txt)) {
          triggerImpact(cx, cy, /vitória|venceu/i.test(txt) ? '🏆 Vitória!' : '⚔️ Impacto!', ['#fde047', '#fb923c', '#f87171', '#ffffff']);
        }
      }
    });
    battleLogObserver.observe(log, { childList: true, characterData: true, subtree: true, attributes: true, attributeFilter: ['hidden'] });
  }

  function markVipSheenButtons() {
    const candidates = document.querySelectorAll('button:not(.ts-vj-sheen):not(#ts-extras-btn)');
    for (let i = 0; i < candidates.length; i++) {
      const b = candidates[i];
      if (b.id === 'ts-rg-btn' || b.id === 'ts-lo-btn' || b.id === 'ts-al-btn' || b.id === 'ts-sv-btn' || b.id === 'ts-le-fab' || b.id === 'tdso-fab') continue;
      if (b.classList.contains('primary-btn') || b.classList.contains('ts-le-tab') || b.classList.contains('map-pin')) continue;
      const txt = (b.textContent || '').trim();
      if (txt.length <= 36 && /\bvip\b/i.test(txt)) {
        b.classList.add('ts-vj-sheen');
      }
    }
  }

  function scheduleSheenScan() {
    clearTimeout(sheenScanTimer);
    sheenScanTimer = setTimeout(markVipSheenButtons, 320);
  }

  function handlePointerDown(e) {
    if (!e.target || typeof e.target.closest !== 'function') return;
    const el = e.target.closest('button, [role="button"], .map-pin, .ts-mg-enemy');
    if (!el || el.disabled || el.getAttribute('aria-disabled') === 'true') return;
    if (activePressedEl && activePressedEl !== el) activePressedEl.classList.remove('ts-vj-pressed');
    activePressedEl = el;
    el.classList.add('ts-vj-pressed');
    clearTimeout(pressTimer);
    pressTimer = setTimeout(clearPressed, 240);
  }

  function clearPressed() {
    if (activePressedEl) {
      activePressedEl.classList.remove('ts-vj-pressed');
      activePressedEl = null;
    }
    clearTimeout(pressTimer);
  }

  function watchCitadelTab() {
    const citadelTab = document.getElementById('tab-citadel');
    if (!citadelTab || typeof MutationObserver !== 'function') return;
    if (tabObserver) tabObserver.disconnect();
    tabObserver = new MutationObserver(syncAmbientPause);
    tabObserver.observe(citadelTab, { attributes: true, attributeFilter: ['class'] });
  }

  function watchBodyModals() {
    if (!document.body || typeof MutationObserver !== 'function') return;
    if (bodyClassObserver) bodyClassObserver.disconnect();
    bodyClassObserver = new MutationObserver(() => {
      syncAmbientPause();
      scheduleSheenScan();
    });
    bodyClassObserver.observe(document.body, { childList: true });
  }

  function setEnabled(flag) {
    enabled = !!flag;
    if (document.body) {
      document.body.classList.toggle('ts-vj-disabled', !enabled);
    }
    syncAmbientPause();
  }

  function init() {
    injectStyles();
    ensureFxLayer();
    mountCitadelAmbient();
    watchCitadelTab();
    watchResources();
    watchBattleLog();
    watchBodyModals();
    markVipSheenButtons();

    document.addEventListener('click', handleClick, { passive: true, capture: true });
    document.addEventListener('pointerdown', handlePointerDown, { passive: true, capture: true });
    document.addEventListener('pointerup', clearPressed, { passive: true, capture: true });
    document.addEventListener('pointercancel', clearPressed, { passive: true, capture: true });
    document.addEventListener('visibilitychange', syncAmbientPause);
  }

  window.TDS_JUICE = {
    __initialized: true,
    burst: spawnFlyingParticles,
    sparks: spawnSparkBurst,
    floatText: spawnFloatText,
    shake: triggerShake,
    triggerImpact: triggerImpact,
    pulseResource: pulseResource,
    setEnabled: setEnabled,
    isEnabled: () => isActive()
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }
})();
