/* Trono de Sangue — skin visual da Fortaleza na Cidadela */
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
  let image = null;

  function readEquippedSkin() {
    try {
      const save = JSON.parse(localStorage.getItem(SAVE_KEY) || '{}');
      return SKINS[save.equippedCastle] ? save.equippedCastle : 'fortaleza-real';
    } catch (_) {
      return 'fortaleza-real';
    }
  }

  function sync(skinId) {
    const id = SKINS[skinId] ? skinId : readEquippedSkin();
    const skin = SKINS[id];
    const map = document.getElementById('citadel-map');
    if (!map || !skin) return false;
    if (!image || image.parentElement !== map) {
      image = document.getElementById('citadel-castle-skin');
      if (!image) {
        image = document.createElement('img');
        image.id = 'citadel-castle-skin';
        image.className = 'citadel-castle-skin';
        image.draggable = false;
        map.appendChild(image);
      }
    }
    image.src = skin.src + '?v=1';
    image.alt = skin.name;
    image.dataset.skinId = id;
    image.setAttribute('aria-label', skin.name + ' equipada na Cidadela');
    return true;
  }

  window.addEventListener('tds-castle-skin-changed', (event) => {
    const skinId = event && event.detail && event.detail.skinId;
    sync(skinId);
  });

  sync(readEquippedSkin());
  window.TDS_CASTLE_SKINS = {
    sync,
    getEquipped: () => image && image.dataset.skinId ? image.dataset.skinId : readEquippedSkin(),
    getElement: () => image
  };
})();
