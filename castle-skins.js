/* Trono de Sangue — skins da Fortaleza na Cidadela */
(() => {
  'use strict';
  const SAVE_KEY = 'trono_de_sangue_v2';
  const SKINS = {
    'fortaleza-real': { name: 'Fortaleza Real', src: 'assets/castle-classic.png' },
    'bastilha-glacial': { name: 'Bastilha Glacial', src: 'assets/castle-glacial.png' },
    'santuario-elfico': { name: 'Santuário Élfico', src: 'assets/castle-elf.png' },
    'cidadela-solar': { name: 'Cidadela Solar', src: 'assets/castle-desert.png' },
    'bastiao-obsidiana': { name: 'Bastião Obsidiana', src: 'assets/castle-obsidian.png' },
    'palacio-celestial': { name: 'Palácio Celestial', src: 'assets/castle-celestial.png' }
  };
  const ALPHA_CACHE = Object.create(null);
  let image = null;
  let layer = null;

  function readEquippedSkin() {
    try {
      const save = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
      return SKINS[save.equippedCastle] ? save.equippedCastle : 'fortaleza-real';
    } catch (_) { return 'fortaleza-real'; }
  }

  function loadProbe(src) {
    return new Promise((resolve, reject) => {
      const probe = new Image();
      probe.onload = () => resolve(probe);
      probe.onerror = () => reject(new Error('Não foi possível carregar ' + src));
      probe.src = src;
    });
  }

  async function inspectAlpha(id) {
    if (!SKINS[id] || id === 'fortaleza-real') return { id, opaque: false, transparentPixels: 0, semiTransparentPixels: 0, totalPixels: 0, skipped: true };
    if (ALPHA_CACHE[id]) return ALPHA_CACHE[id];
    const probe = await loadProbe(SKINS[id].src + '?alpha-audit=1');
    const canvas = document.createElement('canvas');
    canvas.width = probe.naturalWidth;
    canvas.height = probe.naturalHeight;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    context.drawImage(probe, 0, 0);
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let transparentPixels = 0;
    let semiTransparentPixels = 0;
    for (let i = 3; i < pixels.length; i += 4) {
      if (pixels[i] === 0) transparentPixels++;
      else if (pixels[i] < 255) semiTransparentPixels++;
    }
    const totalPixels = canvas.width * canvas.height;
    const report = { id, width: canvas.width, height: canvas.height, opaque: transparentPixels === 0 && semiTransparentPixels === 0, transparentPixels, semiTransparentPixels, totalPixels };
    ALPHA_CACHE[id] = report;
    if (layer && layer.dataset.skinId === id) applyAlpha(report);
    return report;
  }

  function applyAlpha(report) {
    if (!layer || !report || report.skipped) return;
    layer.dataset.alpha = report.opaque ? 'opaque' : 'transparent';
    // Os PNGs são RGB opacos; a máscara é necessária, mas deve preservar torres e base.
    layer.classList.toggle('is-opaque-alt', report.opaque && layer.dataset.skinId !== 'fortaleza-real');
  }

  function createAmbience() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('class', 'citadel-skin-ambience');
    svg.setAttribute('viewBox', '0 0 240 180');
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.setAttribute('aria-hidden', 'true');
    svg.innerHTML = [
      '<defs><radialGradient id="castle-aura-gradient"><stop offset="0" stop-color="currentColor" stop-opacity=".48"/><stop offset="1" stop-color="currentColor" stop-opacity="0"/></radialGradient></defs>',
      '<ellipse class="castle-aura" cx="120" cy="112" rx="105" ry="62" fill="url(#castle-aura-gradient)"/>',
      '<circle class="castle-particle particle-a" cx="42" cy="108" r="3.1"/>',
      '<circle class="castle-particle particle-b" cx="190" cy="95" r="2.4"/>',
      '<circle class="castle-particle particle-c" cx="78" cy="48" r="2.1"/>',
      '<circle class="castle-particle particle-d" cx="158" cy="42" r="2.8"/>',
      '<circle class="castle-particle particle-e" cx="118" cy="24" r="1.8"/>'
    ].join('');
    return svg;
  }

  function sync(skinId) {
    const id = SKINS[skinId] ? skinId : readEquippedSkin();
    const skin = SKINS[id];
    const map = document.getElementById('citadel-map');
    if (!map || !skin) return false;
    if (!layer || layer.parentElement !== map) {
      layer = document.getElementById('citadel-castle-skin-layer');
      if (!layer) {
        layer = document.createElement('div');
        layer.id = 'citadel-castle-skin-layer';
        layer.className = 'citadel-castle-skin-layer';
        image = document.createElement('img');
        image.id = 'citadel-castle-skin';
        image.className = 'citadel-castle-skin';
        image.draggable = false;
        layer.appendChild(image);
        layer.appendChild(createAmbience());
        map.appendChild(layer);
      } else image = layer.querySelector('#citadel-castle-skin');
    }
    layer.dataset.skinId = id;
    layer.setAttribute('aria-label', skin.name + ' equipada na Cidadela');
    layer.classList.toggle('is-fortaleza-real', id === 'fortaleza-real');
    layer.classList.remove('is-opaque-alt');
    image.src = skin.src + '?v=3';
    image.alt = skin.name;
    image.dataset.skinId = id;
    image.setAttribute('aria-label', skin.name + ' equipada na Cidadela');
    if (id === 'fortaleza-real') {
      layer.dataset.alpha = 'native';
      layer.classList.remove('is-opaque-alt');
    } else {
      const cached = ALPHA_CACHE[id];
      if (cached) applyAlpha(cached);
      else inspectAlpha(id).catch(() => { if (layer && layer.dataset.skinId === id) layer.dataset.alpha = 'unverified'; });
    }
    return true;
  }

  window.addEventListener('tds-castle-skin-changed', event => {
    const skinId = event && event.detail && event.detail.skinId;
    sync(skinId);
  });
  sync(readEquippedSkin());
  window.TDS_CASTLE_SKINS = {
    sync,
    getEquipped: () => layer && layer.dataset.skinId ? layer.dataset.skinId : readEquippedSkin(),
    getElement: () => image,
    getLayer: () => layer,
    inspectAlpha,
    getAlphaReport: () => ({ ...ALPHA_CACHE })
  };
})();
