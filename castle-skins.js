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

  const SHOWCASE = [
    {id:'fortaleza-real',name:'Fortaleza Real',bonus:'+5% Produção global',cost:0,src:'assets/castle-classic.png'},
    {id:'bastilha-glacial',name:'Bastilha Glacial',bonus:'+12% DEF • +6% Cura',cost:110,src:'assets/castle-glacial.png'},
    {id:'santuario-elfico',name:'Santuário Élfico',bonus:'+18% Produção • +12% Coleta',cost:140,src:'assets/castle-elf.png'},
    {id:'cidadela-solar',name:'Cidadela Solar',bonus:'+20% Ouro • +15% Marcha',cost:180,src:'assets/castle-desert.png'},
    {id:'bastiao-obsidiana',name:'Bastião Obsidiana',bonus:'+18% ATQ • +25% Dano Boss',cost:220,src:'assets/castle-obsidian.png'},
    {id:'palacio-celestial',name:'Palácio Celestial',bonus:'+15% Geral • +20% Obras',cost:300,src:'assets/castle-celestial.png'}
  ];
  let selectedSkin = readEquippedSkin(), onlyOwned = false, showcaseTab = 'castles';
  function readSave(){try{return JSON.parse(localStorage.getItem(SAVE_KEY)||'{}')}catch(_){return {}}}
  function ensureShowcase(){
    const panel=document.getElementById('tab-castles'); if(!panel||panel.querySelector('.skin-showcase')) return;
    const legacyGrid=document.getElementById('castles-grid'); if(legacyGrid) legacyGrid.hidden=true;
    const ui=document.createElement('div'); ui.className='skin-showcase';
    ui.innerHTML='<div class="skin-showcase-head"><button class="skin-back" data-skin-back>‹ Voltar</button><h2>SKINS</h2><span></span></div>'+
      '<div class="skin-stage" id="skin-stage"><div class="skin-stage-fx"></div><img class="skin-stage-img" id="skin-stage-img" alt="Castelo selecionado"></div>'+
      '<div class="skin-stage-tools"><div><button class="skin-shortcut" data-skin-citadel>Cidadela</button><button class="skin-shortcut" data-skin-mansion>Mansão</button></div><button class="skin-detail-toggle" data-skin-details>Detalhes do Bônus</button></div>'+
      '<h3 class="skin-stage-name" id="skin-stage-name"></h3><div class="skin-bonus" id="skin-bonus"><strong>BÔNUS DE ATIVAÇÃO</strong><span id="skin-bonus-text"></span><p id="skin-bonus-detail" hidden></p></div>'+
      '<div class="skin-tabs" role="tablist"><button class="skin-tab" data-skin-tab="castles" aria-selected="true">Castelos</button><button class="skin-tab" data-skin-tab="marches" aria-selected="false">Marchas</button><button class="skin-tab" data-skin-tab="chat" aria-selected="false">Fundo do Chat</button></div>'+
      '<label class="skin-owned-filter"><input type="checkbox" data-skin-owned> Mostrar Possuídos Apenas</label><div class="skin-grid" id="skin-grid"></div>'+
      '<div class="skin-actions"><button data-skin-obtain>Obter</button><button data-skin-equip>Equipar</button></div>';
    const title=panel.querySelector('.section-title'); if(title) panel.insertBefore(ui,title); else panel.prepend(ui);
    ui.addEventListener('click',onShowcaseClick); ui.addEventListener('change',e=>{if(e.target.matches('[data-skin-owned]')){onlyOwned=e.target.checked;renderShowcase()}}); renderShowcase();
  }
  function renderShowcase(){
    const ui=document.querySelector('#tab-castles .skin-showcase'); if(!ui)return;
    const save=readSave(), owned=Array.isArray(save.unlockedCastles)?save.unlockedCastles:['fortaleza-real'];
    const item=SHOWCASE.find(s=>s.id===selectedSkin)||SHOWCASE[0]; const img=ui.querySelector('#skin-stage-img');
    img.src=item.src+'?v=40'; img.alt=item.name; ui.querySelector('#skin-stage-name').textContent=item.name;
    ui.querySelector('#skin-bonus-text').textContent=item.bonus; ui.querySelector('#skin-bonus-detail').textContent=item.name+' — '+item.bonus+'. Custo de desbloqueio: '+item.cost+' Ouro.';
    ui.querySelectorAll('[data-skin-tab]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.skinTab===showcaseTab)));
    ui.querySelector('#skin-bonus').hidden=showcaseTab!=='castles'; const grid=ui.querySelector('#skin-grid');
    if(showcaseTab!=='castles'){grid.innerHTML='<div class="skin-placeholder" style="grid-column:1/-1">Esta categoria ainda não possui itens cadastrados.</div>';}
    else{grid.innerHTML=SHOWCASE.filter(s=>!onlyOwned||owned.includes(s.id)).map(s=>'<button type="button" class="skin-tile" data-skin-select="'+s.id+'" aria-pressed="'+(s.id===selectedSkin)+'"><span class="skin-state">'+(s.id===save.equippedCastle?'✓':owned.includes(s.id)?'✓':'🔒')+'</span><img src="'+s.src+'?v=40" alt="" loading="lazy"><strong>'+s.name+'</strong><small>'+(owned.includes(s.id)?'Permanente':s.cost+' Ouro')+'</small></button>').join('')}
    const equipped=save.equippedCastle===item.id; ui.querySelector('[data-skin-obtain]').hidden=owned.includes(item.id);
    ui.querySelector('[data-skin-equip]').hidden=!owned.includes(item.id); ui.querySelector('[data-skin-equip]').textContent=equipped?'Equipada':'Equipar'; ui.querySelector('[data-skin-equip]').disabled=equipped;
  }
  function onShowcaseClick(event){
    const b=event.target.closest('button'); if(!b)return;
    if(b.hasAttribute('data-skin-select')){selectedSkin=b.dataset.skinSelect;renderShowcase()}
    else if(b.hasAttribute('data-skin-tab')){showcaseTab=b.dataset.skinTab;renderShowcase()}
    else if(b.hasAttribute('data-skin-citadel')||b.hasAttribute('data-skin-back')){document.querySelector('.nav-btn[data-tab="citadel"]')?.click()}
    else if(b.hasAttribute('data-skin-mansion')){document.querySelector('.nav-btn[data-tab="kingdom"]')?.click()}
    else if(b.hasAttribute('data-skin-details')){const d=document.getElementById('skin-bonus-detail');d.hidden=!d.hidden}
    else if(b.hasAttribute('data-skin-obtain')||b.hasAttribute('data-skin-equip')){const action=document.querySelector('#castles-grid [data-castle-btn="'+selectedSkin+'"]');if(action)action.click();setTimeout(renderShowcase,160)}
  }
  window.addEventListener('tds-castle-skin-changed',()=>{selectedSkin=readEquippedSkin();renderShowcase()});
  window.addEventListener('storage',()=>{selectedSkin=readEquippedSkin();renderShowcase()});
  document.addEventListener('DOMContentLoaded',ensureShowcase); ensureShowcase();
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
