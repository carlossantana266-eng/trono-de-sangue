(function () {
'use strict';
const SAVE='trono_de_sangue_v2',KEY='trono_ssr_pack_v1',ROTATION_KEY='trono_ssr_rotation_v1';
const OFFER_DURATION_MS=24*60*60*1000; // Ajuste esta constante para acelerar os testes.
const PRICE=900;
const OFFERS=[
{id:'celestial',name:'Pacote SSR Celestial',skin:'palacio-celestial',image:'assets/castle-celestial.png',passive:'Produção Celestial',bonus:'+25% de produção global enquanto o Palácio Celestial estiver equipado.',bonusKey:'celestial-production-25'},
{id:'brasas',name:'Pacote SSR das Brasas',skin:'bastiao-obsidiana',image:'assets/castle-obsidian.png',passive:'Fúria das Brasas',bonus:'+18% de ataque e +25% de dano contra chefes enquanto o Bastião Obsidiana estiver equipado.',bonusKey:'ember-assault-18'},
{id:'glacial',name:'Pacote SSR Glacial',skin:'bastilha-glacial',image:'assets/castle-glacial.png',passive:'Muralha Glacial',bonus:'+12% de defesa e +6% de cura enquanto a Bastilha Glacial estiver equipada.',bonusKey:'glacial-guard-12'}
];
let overlay=null,timer=null,countdownTimer=null,activeIndex=0,expiresAt=0;
const read=()=>{try{return JSON.parse(localStorage.getItem(SAVE)||'{}')}catch(_){return {}}};
const readPack=()=>{try{return JSON.parse(localStorage.getItem(KEY)||'{}')}catch(_){return {}}};
function readRotation(){try{const v=JSON.parse(localStorage.getItem(ROTATION_KEY)||'null');return v&&Number.isInteger(v.index)&&Number.isFinite(v.expiresAt)?v:null}catch(_){return null}}
function persistRotation(){localStorage.setItem(ROTATION_KEY,JSON.stringify({index:activeIndex,expiresAt}))}
function currentOffer(){return OFFERS[activeIndex]||OFFERS[0]}
function ensureRotation(now=Date.now()){
 const saved=readRotation();
 if(!saved){activeIndex=0;expiresAt=now+OFFER_DURATION_MS;persistRotation();return false}
 activeIndex=((saved.index%OFFERS.length)+OFFERS.length)%OFFERS.length;expiresAt=saved.expiresAt;
 if(expiresAt<=now){const steps=Math.floor((now-expiresAt)/OFFER_DURATION_MS)+1;activeIndex=(activeIndex+steps)%OFFERS.length;expiresAt+=steps*OFFER_DURATION_MS;persistRotation();clearFeedback();return true}
 return false;
}
const redeemed=(offer=currentOffer())=>{const pack=readPack(),save=read();return !!(pack.redeemedPacks&&pack.redeemedPacks[offer.id])||(offer.id==='celestial'&&(pack.redeemed===true||save.ssrPackRedeemed===true))};
const gold=()=>window.TDS_GAME&&window.TDS_GAME.getGold?window.TDS_GAME.getGold():0;
function feedback(message,kind){const el=overlay&&overlay.querySelector('[data-ssr-feedback]');if(!el)return;clearTimeout(timer);el.textContent=message;el.dataset.kind=kind||'';timer=setTimeout(()=>{el.textContent='';el.dataset.kind=''},4000)}
function clearFeedback(){clearTimeout(timer);const el=overlay&&overlay.querySelector('[data-ssr-feedback]');if(el){el.textContent='';el.dataset.kind=''}}
function formatRemaining(ms){const s=Math.max(0,Math.ceil(ms/1000)),h=Math.floor(s/3600),m=Math.floor((s%3600)/60),r=s%60;return [h,m,r].map(v=>String(v).padStart(2,'0')).join(':')}
function updateCountdown(){if(!overlay)return;if(ensureRotation()){render();return}const el=overlay.querySelector('[data-ssr-countdown]');if(el)el.textContent='Termina em '+formatRemaining(expiresAt-Date.now())}
function close(){clearFeedback();if(overlay){overlay.hidden=true;overlay.setAttribute('aria-hidden','true')}document.body.classList.remove('ssr-offer-open')}
function render(){
 if(!overlay)return;ensureRotation();const offer=currentOffer(),owned=redeemed(offer),btn=overlay.querySelector('[data-ssr-buy]');
 overlay.dataset.ssrPackId=offer.id;overlay.querySelector('#ssr-title').textContent=offer.name;
 overlay.querySelector('.ssr-art img').src=offer.image;overlay.querySelector('.ssr-art img').alt='Prévia de '+offer.name;
 overlay.querySelector('.ssr-passive strong').textContent=offer.passive;overlay.querySelector('.ssr-passive p').textContent=offer.bonus;
 overlay.querySelector('[data-ssr-owned]').textContent=owned?'Pacote resgatado • '+offer.skin:'Skin exclusiva';
 overlay.querySelector('[data-ssr-limit]').textContent=owned?'Limite vitalício: 1/1 • Resgatado':'Limite Vitalício: 1';
 overlay.querySelector('[data-ssr-price]').textContent=gold().toLocaleString('pt-BR')+' Ouro disponível';
 btn.disabled=false;btn.textContent=owned?'EQUIPAR • RESGATADO ✓':'🪙 COMPRAR POR '+PRICE.toLocaleString('pt-BR')+' OURO';updateCountdown();
}
function open(){ensureRotation();render();overlay.hidden=false;overlay.setAttribute('aria-hidden','false');document.body.classList.add('ssr-offer-open')}
function equip(offer){const save=read();save.equippedCastle=offer.skin;localStorage.setItem(SAVE,JSON.stringify(save));if(window.TDS_GAME?.syncFromSave)window.TDS_GAME.syncFromSave();window.dispatchEvent(new CustomEvent('tds-castle-skin-changed',{detail:{skinId:offer.skin}}));feedback('Pacote resgatado. '+offer.skin+' equipado!','success')}
function buy(){
 const offer=currentOffer();if(redeemed(offer)){equip(offer);render();return}
 if(!window.TDS_GAME||!window.TDS_GAME.spendGold||gold()<PRICE){feedback('Ouro insuficiente. Você precisa de '+PRICE.toLocaleString('pt-BR')+' Ouro.','error');return}
 if(!window.TDS_GAME.spendGold(PRICE)){feedback('Não foi possível concluir: saldo de Ouro insuficiente.','error');return}
 const save=read(),unlocked=Array.isArray(save.unlockedCastles)?save.unlockedCastles:['fortaleza-real'];
 save.unlockedCastles=[...new Set([...unlocked,offer.skin])];save.equippedCastle=offer.skin;save.ssrPassiveBonus=offer.bonusKey;if(offer.id==='celestial')save.ssrPackRedeemed=true;
 localStorage.setItem(SAVE,JSON.stringify(save));const pack=readPack(),redeemedPacks=Object.assign({},pack.redeemedPacks||{});redeemedPacks[offer.id]=true;
 localStorage.setItem(KEY,JSON.stringify({redeemed:offer.id==='celestial'||pack.redeemed===true,redeemedAt:Date.now(),skin:offer.skin,redeemedPacks}));
 if(window.TDS_GAME.syncFromSave)window.TDS_GAME.syncFromSave();if(window.TDS_GAME.addGold)window.TDS_GAME.addGold(500);
 window.dispatchEvent(new CustomEvent('tds-castle-skin-changed',{detail:{skinId:offer.skin}}));window.dispatchEvent(new CustomEvent('tds-ssr-pack-redeemed',{detail:{packId:'pacote-ssr-'+offer.id,skinId:offer.skin}}));
 render();feedback('Pacote SSR resgatado! '+offer.skin+' desbloqueado e equipado.','success');
}
function mount(){
 if(document.getElementById('ts-ssr-offer-card'))return;const host=document.querySelector('#tab-castles .skin-showcase')||document.getElementById('tab-castles');if(!host)return;
 const card=document.createElement('section');card.id='ts-ssr-offer-card';card.className='ssr-offer-card';
 card.innerHTML='<div class="ssr-card-copy"><span class="ssr-eyebrow">OFERTA ESPECIAL • SSR</span><strong data-ssr-card-title>Pacote SSR Celestial</strong><small>Uma relíquia lendária para seu reino.</small><small data-ssr-card-countdown></small></div><button type="button" data-ssr-open>Ver oferta</button>';host.appendChild(card);
 overlay=document.createElement('div');overlay.id='ts-ssr-overlay';overlay.className='ssr-overlay';overlay.hidden=true;overlay.setAttribute('aria-hidden','true');
 overlay.innerHTML='<section class="ssr-modal" role="dialog" aria-modal="true" aria-labelledby="ssr-title"><button class="ssr-close" type="button" data-ssr-close aria-label="Fechar oferta">✕</button><div class="ssr-rarity"><span>SSR</span><b>LENDÁRIO</b></div><div class="ssr-art"><img src="assets/castle-celestial.png?v=48" alt="Prévia do pacote SSR"></div><h2 id="ssr-title">Pacote SSR Celestial</h2><p class="ssr-countdown" data-ssr-countdown aria-live="off">Termina em 24:00:00</p><section class="ssr-passive"><b>✦ BÔNUS PASSIVO</b><strong>Produção Celestial</strong><p>+25% de produção global enquanto o Palácio Celestial estiver equipado.</p></section><div class="ssr-rewards" aria-label="Conteúdo do pacote"><div><span>🏰</span><b>×1</b><small>Skin desbloqueada</small></div><div><span>🪙</span><b>+500</b><small>Ouro bônus</small></div><div><span>🏅</span><b>SSR</b><small>Selo lendário</small></div></div><p class="ssr-owned" data-ssr-owned>Skin exclusiva</p><p class="ssr-limit" data-ssr-limit>Limite Vitalício: 1</p><p class="ssr-wallet" data-ssr-price></p><p class="ssr-feedback" data-ssr-feedback role="status" aria-live="polite"></p><button class="ssr-buy" type="button" data-ssr-buy>🪙 COMPRAR POR 900 OURO</button><small class="ssr-disclaimer">Compra feita exclusivamente com Ouro do jogo. Sem pagamentos reais.</small></section>';document.body.appendChild(overlay);
 card.querySelector('[data-ssr-open]').addEventListener('click',open);overlay.addEventListener('click',e=>{if(e.target===overlay||e.target.closest('[data-ssr-close]'))close()});overlay.querySelector('[data-ssr-buy]').addEventListener('click',buy);
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!overlay.hidden)close()});
 document.addEventListener('click',e=>{if(e.target.closest('.nav-btn')){clearFeedback();if(!overlay.hidden)close()}if(e.target.closest('[data-skin-select],[data-march-select],[data-chat-select]'))clearFeedback();if(e.target.closest('[data-ssr-open]'))clearFeedback()});
 window.addEventListener('storage',render);window.addEventListener('tds-ssr-pack-redeemed',render);render();
 countdownTimer=setInterval(()=>{if(!overlay)return;updateCountdown();const offer=currentOffer(),title=card.querySelector('[data-ssr-card-title]'),countdown=card.querySelector('[data-ssr-card-countdown]');if(title)title.textContent=offer.name;if(countdown)countdown.textContent='Termina em '+formatRemaining(expiresAt-Date.now())},1000);
}
const css='.ssr-offer-card{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:14px 0 18px;padding:14px;border:1px solid #b98b42;border-radius:14px;background:linear-gradient(120deg,#241b35,#111a2b 70%,#33251b);color:#f8e7bc}.ssr-card-copy{display:grid;gap:4px;min-width:0}.ssr-card-copy strong{font:700 14px Cinzel,serif}.ssr-card-copy small{color:#c7bda9;font-size:11px}.ssr-eyebrow{color:#f6cf72;font-size:9px;letter-spacing:2px;font-weight:900}.ssr-offer-card button,.ssr-buy{border:1px solid #f4d27c;border-radius:10px;background:linear-gradient(#f5d77f,#b77b26);color:#251606;font-weight:900;padding:11px 13px;white-space:nowrap}.ssr-overlay{position:fixed;inset:0;z-index:29;display:flex;align-items:center;justify-content:center;padding:14px;background:#050811dc;overflow-y:auto;overscroll-behavior:contain}.ssr-overlay[hidden]{display:none}.ssr-modal{position:relative;width:min(100%,390px);max-height:calc(100dvh - 28px);overflow-y:auto;border:1px solid #b68c48;border-radius:18px;padding:14px;background:radial-gradient(ellipse at 50% 10%,#44335a 0,#1c2035 44%,#101725 100%);box-shadow:0 20px 70px #000b;color:#f8edcf;text-align:center}.ssr-close{position:absolute;right:10px;top:10px;width:32px;height:32px;border:1px solid #ffffff35;border-radius:50%;background:#101725;color:#fff;font-size:17px;z-index:2}.ssr-rarity{display:flex;justify-content:center;align-items:center;gap:8px;margin:2px 0 8px}.ssr-rarity span{font:900 19px Cinzel,serif;color:#ffe58d;text-shadow:0 0 12px #f5b942}.ssr-rarity b{font-size:9px;letter-spacing:2px;color:#f7d4ff;border:1px solid #b78bd0;border-radius:20px;padding:4px 9px}.ssr-art{height:190px;display:flex;align-items:center;justify-content:center;border-radius:13px;background:radial-gradient(ellipse,#a18acb55,#111827 68%);overflow:hidden}.ssr-art img{height:100%;max-width:100%;object-fit:contain;filter:drop-shadow(0 10px 12px #0009)}.ssr-modal h2{font:700 20px Cinzel,serif;color:#ffe8a6;margin:10px 0}.ssr-countdown{font-size:11px;font-weight:900;letter-spacing:.5px;color:#ffdc86;margin:0 0 9px}.ssr-passive{display:grid;gap:4px;text-align:left;padding:10px 12px;border:1px solid #9c7ac2;border-radius:11px;background:#342644}.ssr-passive>b{font-size:9px;letter-spacing:1.5px;color:#e7c5ff}.ssr-passive strong{font-size:13px;color:#ffe6a1}.ssr-passive p{font-size:11px;line-height:1.4;color:#e1d9e9;margin:0}.ssr-rewards{display:flex;gap:8px;margin:10px 0;overflow-x:auto;padding-bottom:3px}.ssr-rewards>div{flex:1 0 0;min-width:0;display:grid;justify-items:center;gap:2px;padding:8px 3px;border:1px solid #ffffff20;border-radius:10px;background:#ffffff0b}.ssr-rewards span{font-size:23px}.ssr-rewards b{font-size:12px;color:#ffdf83}.ssr-rewards small{font-size:9px;color:#c9c1d0;white-space:nowrap}.ssr-owned{font-size:10px;color:#d7c7f0;margin:4px 0}.ssr-limit{font-size:11px;font-weight:800;color:#ffe6a1;margin:5px 0}.ssr-wallet{font-size:10px;color:#c5bdcc;margin:3px 0}.ssr-feedback{min-height:15px;font-size:11px;font-weight:700;margin:4px 0;color:#ffd88a}.ssr-feedback[data-kind=error]{color:#ff9b9b}.ssr-feedback[data-kind=success]{color:#9ff0b3}.ssr-buy{width:100%;padding:13px;font-size:12px}.ssr-disclaimer{display:block;margin-top:8px;font-size:9px;color:#a9a3b1}body.ssr-offer-open{overflow:hidden}@media(max-height:700px){.ssr-modal{padding:10px}.ssr-art{height:145px}.ssr-modal h2{font-size:18px;margin:7px 0}.ssr-passive{padding:8px 10px}.ssr-rewards{margin:7px 0}}';
const style=document.createElement('style');style.textContent=css;document.head.appendChild(style);
function start(){mount();if(!document.getElementById('ts-ssr-offer-card')){const observer=new MutationObserver(()=>{mount();if(document.getElementById('ts-ssr-offer-card'))observer.disconnect()});observer.observe(document.body,{childList:true,subtree:true})}}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',start,{once:true});else start();
window.TDS_SSR_PACK={open,close,render,isRedeemed:redeemed,getState:()=>({index:activeIndex,offer:currentOffer().id,expiresAt,durationMs:OFFER_DURATION_MS})};
})();