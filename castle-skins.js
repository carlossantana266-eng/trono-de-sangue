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
    if (!SKINS[id]) return { id, opaque: false, transparentPixels: 0, semiTransparentPixels: 0, opaquePixels: 0, totalPixels: 0, skipped: true };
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
    let opaquePixels = 0;
    for (let i = 3; i < pixels.length; i += 4) {
      if (pixels[i] === 0) transparentPixels++;
      else if (pixels[i] < 255) semiTransparentPixels++;
      else opaquePixels++;
    }
    const totalPixels = canvas.width * canvas.height;
    const cornerAlpha = [pixels[3], pixels[(canvas.width - 1) * 4 + 3], pixels[((canvas.height - 1) * canvas.width) * 4 + 3], pixels[(totalPixels - 1) * 4 + 3]];
    const report = { id, width: canvas.width, height: canvas.height, opaque: transparentPixels === 0 && semiTransparentPixels === 0, transparentPixels, semiTransparentPixels, opaquePixels, cornerAlpha, totalPixels };
    ALPHA_CACHE[id] = report;
    if (layer && layer.dataset.skinId === id) applyAlpha(report);
    return report;
  }

  function applyAlpha(report) {
    if (!layer || !report || report.skipped) return;
    layer.dataset.alpha = report.opaque ? 'opaque' : 'transparent';
    // Preservar sempre a silhueta integral; transparência RGBA é tratada no próprio PNG.
    layer.classList.remove('is-opaque-alt');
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
    // A Cidadela mantém a fortaleza-base do cenário sem adesivo flutuante; skins aparecem na vitrine e no Mapa-Mundo.
    const oldLayer = document.getElementById('citadel-castle-skin-layer');
    if (oldLayer) oldLayer.remove();
    layer = null; image = null;
    return !!SKINS[skinId || readEquippedSkin()];
  }

  const SHOWCASE=[
    {id:'fortaleza-real',name:'Fortaleza Real',bonus:'+5% Produção global',cost:0,src:'assets/castle-classic.png'},
    {id:'bastilha-glacial',name:'Bastilha Glacial',bonus:'+12% DEF • +6% Cura',cost:110,src:'assets/castle-glacial.png'},
    {id:'santuario-elfico',name:'Santuário Élfico',bonus:'+18% Produção • +12% Coleta',cost:140,src:'assets/castle-elf.png'},
    {id:'cidadela-solar',name:'Cidadela Solar',bonus:'+20% Ouro • +15% Marcha',cost:180,src:'assets/castle-desert.png'},
    {id:'bastiao-obsidiana',name:'Bastião Obsidiana',bonus:'+18% ATQ • +25% Dano Boss',cost:220,src:'assets/castle-obsidian.png'},
    {id:'palacio-celestial',name:'Palácio Celestial',bonus:'+15% Geral • +20% Obras',cost:300,src:'assets/castle-celestial.png'}
  ];
  let selectedSkin=readEquippedSkin(),selectedMarch=readSave().equippedMarch||'marcha-real',selectedChatBackground=readSave().equippedChatBackground||'pergaminho-real',onlyOwned=false,showcaseTab='castles';
  function readSave(){try{return JSON.parse(localStorage.getItem(SAVE_KEY)||'{}')}catch(_){return {}}}
  const MARCHES=[
    {id:'marcha-real',name:'Marcha Real',bonus:'+2% velocidade de marcha',desc:'Estandarte tradicional da Fortaleza Real, pronto para liderar as tropas do reino.',cost:0,src:'assets/castle-classic.png'},
    {id:'marcha-glacial',name:'Marcha Glacial',bonus:'+5% velocidade de marcha',desc:'Formação de marcha inspirada na Bastilha Glacial, com disciplina e resistência nórdica.',cost:110,src:'assets/castle-glacial.png'},
    {id:'marcha-brasas',name:'Marcha das Brasas',bonus:'+7% velocidade de marcha',desc:'Coluna de guerra envolta em brasas incandescentes, avançando com o ímpeto da Forja Carmesim.',cost:150,src:'assets/castle-obsidian.png'}
  ];
  const CHAT_BACKGROUNDS=[
    {id:'pergaminho-real',name:'Pergaminho Real',desc:'Pergaminho clássico em tons escuros, moldura dourada e detalhes de escribania real.',cost:0,theme:'pergaminho-real'},
    {id:'salao-glacial',name:'Salão Glacial',desc:'Salão de pedra azul-gelo inspirado na Bastilha Glacial, com brilho frio e acabamento nórdico.',cost:110,theme:'salao-glacial'},
    {id:'forja-carmesim',name:'Forja Carmesim',desc:'Salão de forja em tons escuros avermelhados, iluminado por brasas e veios de magma.',cost:150,theme:'forja-carmesim'}
  ];
  function ensureShowcase(){const panel=document.getElementById('tab-castles');if(!panel||panel.querySelector('.skin-showcase'))return;const legacy=document.getElementById('castles-grid');if(legacy)legacy.hidden=true;const ui=document.createElement('div');ui.className='skin-showcase';
    ui.innerHTML='<div class="skin-showcase-head"><button class="skin-back" data-skin-back>‹ Voltar</button><h2>SKINS</h2><span></span></div><div class="skin-stage"><div class="skin-stage-fx"></div><img class="skin-stage-img" id="skin-stage-img" alt="Castelo selecionado"></div><div class="skin-stage-tools"><div><button class="skin-shortcut" data-skin-citadel>Cidadela</button><button class="skin-shortcut" data-skin-mansion>Mansão</button></div><button class="skin-detail-toggle" data-skin-details>Detalhes do Bônus</button></div><h3 class="skin-stage-name" id="skin-stage-name"></h3><div class="skin-bonus" id="skin-bonus"><strong>BÔNUS DE ATIVAÇÃO</strong><span id="skin-bonus-text"></span><p id="skin-bonus-detail" hidden></p></div><div class="skin-tabs" role="tablist"><button class="skin-tab" data-skin-tab="castles" aria-selected="true">Castelos</button><button class="skin-tab" data-skin-tab="marches" aria-selected="false">Marchas</button><button class="skin-tab" data-skin-tab="chat" aria-selected="false">Fundo do Chat</button></div><label class="skin-owned-filter"><input type="checkbox" data-skin-owned> Mostrar Possuídos Apenas</label><div class="skin-grid" id="skin-grid"></div><div class="skin-actions"><p class="skin-purchase-feedback" data-skin-purchase-feedback role="status" aria-live="polite"></p><button data-skin-obtain>Obter</button><button data-skin-equip>Equipar</button></div>';
    const title=panel.querySelector('.section-title');if(title)panel.insertBefore(ui,title);else panel.prepend(ui);ui.addEventListener('click',onShowcaseClick);ui.addEventListener('change',e=>{if(e.target.matches('[data-skin-owned]')){onlyOwned=e.target.checked;renderShowcase()}});renderShowcase();}
  function applyChatBackground(backgroundId){
    const id=CHAT_BACKGROUNDS.some(s=>s.id===backgroundId)?backgroundId:'pergaminho-real',theme='tdso-chat-theme-'+id;
    ['tdso-panel-chat','tdso-chat-box'].forEach(targetId=>{const el=document.getElementById(targetId);if(!el)return;el.classList.remove('tdso-chat-theme-pergaminho-real','tdso-chat-theme-salao-glacial','tdso-chat-theme-forja-carmesim');el.classList.add(theme);el.dataset.chatBackground=id;});
  }
  function renderShowcase(){
    const ui=document.querySelector('#tab-castles .skin-showcase');if(!ui)return;
    const save=readSave(),owned=Array.isArray(save.unlockedCastles)?save.unlockedCastles:['fortaleza-real'],marchOwned=Array.isArray(save.unlockedMarches)?save.unlockedMarches:['marcha-real'],chatOwned=Array.isArray(save.unlockedChatBackgrounds)?save.unlockedChatBackgrounds:['pergaminho-real'];
    const item=showcaseTab==='marches'?(MARCHES.find(s=>s.id===selectedMarch)||MARCHES[0]):showcaseTab==='chat'?(CHAT_BACKGROUNDS.find(s=>s.id===selectedChatBackground)||CHAT_BACKGROUNDS[0]):(SHOWCASE.find(s=>s.id===selectedSkin)||SHOWCASE[0]);
    const img=ui.querySelector('#skin-stage-img'),stage=ui.querySelector('.skin-stage');stage.classList.toggle('skin-stage-chat',showcaseTab==='chat');stage.classList.remove('skin-chat-theme-pergaminho-real','skin-chat-theme-salao-glacial','skin-chat-theme-forja-carmesim');
    if(showcaseTab==='chat'){stage.classList.add('skin-chat-theme-'+item.theme);img.hidden=true;img.removeAttribute('src');img.alt='Prévia do fundo '+item.name;}
    else{img.hidden=false;img.src=item.src.split('?')[0]+'?v=48';img.alt=item.name;}
    ui.querySelector('#skin-stage-name').textContent=item.name;ui.querySelector('#skin-bonus-text').textContent=showcaseTab==='chat'?item.desc:item.bonus;ui.querySelector('#skin-bonus-detail').textContent=item.name+' — '+(item.desc||item.bonus)+'. Custo: '+item.cost+' Ouro.';ui.querySelector('#skin-bonus').hidden=showcaseTab==='chat';
    ui.querySelectorAll('[data-skin-tab]').forEach(b=>b.setAttribute('aria-selected',String(b.dataset.skinTab===showcaseTab)));const grid=ui.querySelector('#skin-grid');
    if(showcaseTab==='castles')grid.innerHTML=SHOWCASE.filter(s=>!onlyOwned||owned.includes(s.id)).map(s=>'<button class="skin-tile" type="button" data-skin-select="'+s.id+'" aria-pressed="'+(s.id===selectedSkin)+'"><span class="skin-state">'+(s.id===save.equippedCastle?'✓':owned.includes(s.id)?'✓':'🔒')+'</span><img src="'+s.src.split('?')[0]+'?v=48" alt="" loading="lazy"><strong>'+s.name+'</strong><small>'+(owned.includes(s.id)?'Permanente':s.cost+' Ouro')+'</small></button>').join('');
    else if(showcaseTab==='marches')grid.innerHTML=MARCHES.filter(s=>!onlyOwned||marchOwned.includes(s.id)).map(s=>'<button class="skin-tile" type="button" data-march-select="'+s.id+'" aria-pressed="'+(s.id===selectedMarch)+'"><span class="skin-state">'+(s.id===(save.equippedMarch||'marcha-real')?'✓':marchOwned.includes(s.id)?'✓':'🔒')+'</span><img src="'+s.src.split('?')[0]+'?v=48" alt="" loading="lazy"><strong>'+s.name+'</strong><small>'+(marchOwned.includes(s.id)?'Permanente':s.cost+' Ouro')+'</small></button>').join('');
    else grid.innerHTML=CHAT_BACKGROUNDS.filter(s=>!onlyOwned||chatOwned.includes(s.id)).map(s=>'<button class="skin-tile skin-chat-tile" type="button" data-chat-select="'+s.id+'" aria-pressed="'+(s.id===selectedChatBackground)+'"><span class="skin-state">'+(s.id===(save.equippedChatBackground||'pergaminho-real')?'✓':chatOwned.includes(s.id)?'✓':'🔒')+'</span><span class="skin-chat-swatch skin-chat-theme-'+s.theme+'" aria-hidden="true"></span><strong>'+s.name+'</strong><small>'+(chatOwned.includes(s.id)?'Permanente':s.cost+' Ouro')+'</small></button>').join('');
    const isMarch=showcaseTab==='marches',isChat=showcaseTab==='chat',itemOwned=isMarch?marchOwned.includes(item.id):isChat?chatOwned.includes(item.id):owned.includes(item.id),equipped=isMarch?(save.equippedMarch||'marcha-real')===item.id:isChat?(save.equippedChatBackground||'pergaminho-real')===item.id:save.equippedCastle===item.id;
    const obtainButton=ui.querySelector('[data-skin-obtain]');obtainButton.hidden=itemOwned;obtainButton.textContent=item.cost>0?'Comprar por '+item.cost+' Ouro':'Obter';ui.querySelector('[data-skin-equip]').hidden=!itemOwned;ui.querySelector('[data-skin-equip]').textContent=equipped?'Equipado':'Equipar';ui.querySelector('[data-skin-equip]').disabled=equipped;
  }
  let purchaseFeedbackTimer=null;
  function clearPurchaseFeedback(){if(purchaseFeedbackTimer!==null){clearTimeout(purchaseFeedbackTimer);purchaseFeedbackTimer=null;}const el=document.querySelector('[data-skin-purchase-feedback]');if(!el)return;el.textContent='';el.classList.remove('is-error');}
  function showPurchaseFeedback(message){const el=document.querySelector('[data-skin-purchase-feedback]');if(!el)return;if(purchaseFeedbackTimer!==null)clearTimeout(purchaseFeedbackTimer);el.textContent=message;el.classList.toggle('is-error',/^Ouro insuficiente/.test(message));purchaseFeedbackTimer=setTimeout(clearPurchaseFeedback,4000);}
  function onShowcaseClick(e){
    const b=e.target.closest('button');if(!b)return;
    if(b.hasAttribute('data-skin-select')){if(selectedSkin!==b.dataset.skinSelect)clearPurchaseFeedback();selectedSkin=b.dataset.skinSelect;renderShowcase()}
    else if(b.hasAttribute('data-march-select')){if(selectedMarch!==b.dataset.marchSelect)clearPurchaseFeedback();selectedMarch=b.dataset.marchSelect;renderShowcase()}
    else if(b.hasAttribute('data-chat-select')){if(selectedChatBackground!==b.dataset.chatSelect)clearPurchaseFeedback();selectedChatBackground=b.dataset.chatSelect;renderShowcase()}
    else if(b.hasAttribute('data-skin-tab')){if(showcaseTab!==b.dataset.skinTab)clearPurchaseFeedback();showcaseTab=b.dataset.skinTab;renderShowcase()}
    else if(b.hasAttribute('data-skin-citadel')||b.hasAttribute('data-skin-back'))document.querySelector('.nav-btn[data-tab="citadel"]')?.click();
    else if(b.hasAttribute('data-skin-mansion'))document.querySelector('.nav-btn[data-tab="kingdom"]')?.click();
    else if(b.hasAttribute('data-skin-details')){const p=document.getElementById('skin-bonus-detail');p.hidden=!p.hidden}
    else if(b.hasAttribute('data-skin-obtain')||b.hasAttribute('data-skin-equip')){
      const save=readSave();
      if(showcaseTab==='marches'){
        const item=MARCHES.find(s=>s.id===selectedMarch),owned=Array.isArray(save.unlockedMarches)?save.unlockedMarches:['marcha-real'];if(!item)return;
        if(b.hasAttribute('data-skin-obtain')){
          if(owned.includes(item.id))return;
          if(!window.TDS_GAME||!window.TDS_GAME.spendGold(item.cost)){showPurchaseFeedback('Ouro insuficiente. São necessários '+item.cost+' Ouro.');return;}
          const latest=readSave(),latestOwned=Array.isArray(latest.unlockedMarches)?latest.unlockedMarches:['marcha-real'];
          latest.unlockedMarches=[...new Set([...latestOwned,item.id])];
          localStorage.setItem(SAVE_KEY,JSON.stringify(latest));
          showPurchaseFeedback('Compra concluída: '+item.name+' desbloqueada.');
        }else{
          const latest=readSave(),latestOwned=Array.isArray(latest.unlockedMarches)?latest.unlockedMarches:['marcha-real'];
          if(!latestOwned.includes(item.id))return;
          latest.equippedMarch=item.id;
          localStorage.setItem(SAVE_KEY,JSON.stringify(latest));
        }
        const equippedSave=readSave();
        window.dispatchEvent(new CustomEvent('tds-march-changed',{detail:{marchId:equippedSave.equippedMarch||'marcha-real'}}));renderShowcase();
      }else if(showcaseTab==='chat'){
        const item=CHAT_BACKGROUNDS.find(s=>s.id===selectedChatBackground),owned=Array.isArray(save.unlockedChatBackgrounds)?save.unlockedChatBackgrounds:['pergaminho-real'];if(!item)return;
        if(b.hasAttribute('data-skin-obtain')){if(owned.includes(item.id))return;if(!window.TDS_GAME||!window.TDS_GAME.spendGold(item.cost)){showPurchaseFeedback('Ouro insuficiente. São necessários '+item.cost+' Ouro.');return;}const latest=readSave(),latestOwned=Array.isArray(latest.unlockedChatBackgrounds)?latest.unlockedChatBackgrounds:['pergaminho-real'];latest.unlockedChatBackgrounds=[...new Set([...latestOwned,item.id])];Object.assign(save,latest);showPurchaseFeedback('Compra concluída: '+item.name+' desbloqueado.');}
        else{if(!owned.includes(item.id))return;save.equippedChatBackground=item.id}
        localStorage.setItem(SAVE_KEY,JSON.stringify(save));applyChatBackground(save.equippedChatBackground||'pergaminho-real');window.dispatchEvent(new CustomEvent('tds-chat-background-changed',{detail:{backgroundId:save.equippedChatBackground||'pergaminho-real'}}));renderShowcase();
      }else{document.querySelector('#castles-grid [data-castle-btn="'+selectedSkin+'"]')?.click();setTimeout(renderShowcase,150)}
    }
  }
  let chatBackgroundObserverStarted=false;
  const chatBackgroundObserver=new MutationObserver(()=>applyChatBackground(readSave().equippedChatBackground||'pergaminho-real'));
  function observeChatBackground(){if(document.body&&!chatBackgroundObserverStarted){chatBackgroundObserverStarted=true;chatBackgroundObserver.observe(document.body,{childList:true,subtree:true});}applyChatBackground(readSave().equippedChatBackground||'pergaminho-real');}
  window.addEventListener('tds-chat-background-changed',e=>applyChatBackground(e.detail&&e.detail.backgroundId));
  document.addEventListener('DOMContentLoaded',observeChatBackground);
  if(document.body)observeChatBackground();
  window.addEventListener('tds-castle-skin-changed',()=>{selectedSkin=readEquippedSkin();renderShowcase()});window.addEventListener('storage',()=>{selectedSkin=readEquippedSkin();renderShowcase()});document.addEventListener('DOMContentLoaded',ensureShowcase);ensureShowcase();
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
