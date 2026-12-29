<!DOCTYPE html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>Trono de Sangue — Crônicas do Rei</title>
  <link rel="preconnect" href="https://fonts.googleapis.com" />
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
  <link href="https://fonts.googleapis.com/css2?family=Cinzel:wght@600;700&family=Inter:wght@400;500;600;700;800&display=swap" rel="stylesheet" />
  <link rel="stylesheet" href="style.css?v=16" />
</head>
<body>

  <!-- Barra de Recursos Fixa (Topo) -->
  <header class="hud-top">
    <div class="hud-brand">
      <span class="kingdom-title">Trono de Sangue</span>
      <button id="btn-sound" class="icon-btn" aria-label="Alternar som" title="Som">
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M11 5L6 9H2v6h4l5 4V5z"></path>
          <path d="M15.54 8.46a5 5 0 0 1 0 7.07"></path>
        </svg>
      </button>
    </div>

    <div class="resource-bar">
      <div class="res-pill" data-res="food" title="Comida">
        <svg class="res-ico" viewBox="0 0 24 24" aria-hidden="true">
          <path d="M12 21V6M12 8C9 8 7 6 7 4c2 0 4 1.5 5 4Zm0 0c3 0 5-2 5-4-2 0-4 1.5-5 4Zm0 4c-3.2 0-5.2-2-5.2-4 2.2 0 4.2 1.5 5.2 4Zm0 0c3.2 0 5.2-2 5.2-4-2.2 0-4.2 1.5-5.2 4Zm0 4c-3.2 0-5.2-2-5.2-4 2.2 0 4.2 1.5 5.2 4Zm0 0c3.2 0 5.2-2 5.2-4-2.2 0-4.2 1.5-5.2 4Z" fill="#facc15" stroke="#a16207" stroke-width="1.2" stroke-linejoin="round"/>
        </svg>
        <span class="res-val" id="res-food">450</span>
      </div>
      <div class="res-pill" data-res="wood" title="Madeira">
        <svg class="res-ico" viewBox="0 0 24 24" aria-hidden="true">
          <rect x="4" y="13" width="16" height="5.5" rx="2.5" fill="#92400e" stroke="#451a03" stroke-width="1.2"/>
          <ellipse cx="18.2" cy="15.75" rx="1.8" ry="2.4" fill="#fde68a"/>
          <rect x="5.5" y="7" width="14" height="5.5" rx="2.5" fill="#b45309" stroke="#451a03" stroke-width="1.2"/>
          <ellipse cx="17.8" cy="9.75" rx="1.6" ry="2.3" fill="#fef08a"/>
        </svg>
        <span class="res-val" id="res-wood">420</span>
      </div>
      <div class="res-pill" data-res="stone" title="Pedra">
        <svg class="res-ico" viewBox="0 0 24 24" aria-hidden="true">
          <polygon points="4,15 8,7 16,6 20,12 18,19 7,19" fill="#94a3b8" stroke="#334155" stroke-width="1.3" stroke-linejoin="round"/>
          <polygon points="8,7 16,6 13,12 6,13" fill="#cbd5e1"/>
          <polygon points="13,12 20,12 18,19 11,19" fill="#64748b"/>
        </svg>
        <span class="res-val" id="res-stone">360</span>
      </div>
      <div class="res-pill" data-res="iron" title="Ferro">
        <svg class="res-ico" viewBox="0 0 24 24" aria-hidden="true">
          <polygon points="4,17 7.5,9 16.5,9 20,17" fill="#64748b" stroke="#1e293b" stroke-width="1.2" stroke-linejoin="round"/>
          <polygon points="7.5,9 12,11 16.5,9 14.5,7 9.5,7" fill="#cbd5e1"/>
          <polygon points="12,11 16.5,9 20,17 12,17" fill="#475569"/>
        </svg>
        <span class="res-val" id="res-iron">210</span>
      </div>
      <div class="res-pill gold-pill" data-res="gold" title="Ouro">
        <svg class="res-ico" viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="8.2" fill="#facc15" stroke="#a16207" stroke-width="1.5"/>
          <circle cx="12" cy="12" r="5.6" fill="#fde047" stroke="#ca8a04" stroke-width="0.9"/>
          <path d="M12 8.2L13.2 10.7L16 11L13.9 12.9L14.5 15.6L12 14.2L9.5 15.6L10.1 12.9L8 11L10.8 10.7Z" fill="#b45309"/>
        </svg>
        <span class="res-val" id="res-gold">150</span>
      </div>
    </div>
  </header>

  <!-- Conteúdo Principal -->
  <main class="game-main">

    <!-- ABA 1: CIDADELA -->
    <section id="tab-citadel" class="tab-panel active">
      <div class="status-strip">
        <span>Fortaleza <strong id="hud-castle-lv">Nv. 1</strong> • <strong id="hud-castle-name">Fortaleza Real</strong></span>
        <span class="queue-badge" id="hud-queue">Obras: 0/1</span>
      </div>

      <!-- Mapa 3D Isométrico da Cidadela -->
      <div class="citadel-map" id="citadel-map">
        <img src="assets/cidadela-bg.webp?v=15" alt="Vale da Cidadela" class="map-bg" data-fallback-base="assets/cidadela-bg" />

        <!-- Camada de Animações Suaves (heróis, aura dourada, coleta, água, pássaros e fumaça) -->
        <canvas id="citadel-fx-canvas" class="fx-canvas"></canvas>

        <!-- Pinos calibrados para o mapa 3:4 isométrico -->
        <button class="map-pin pin-castle" data-building="fortaleza" style="left: 50%; top: 34%;">
          <span class="pin-name">Fortaleza</span><span class="pin-lv">1</span>
        </button>
        <button class="map-pin" data-building="fazenda" style="left: 15%; top: 31%;">
          <span class="pin-name">Fazenda</span><span class="pin-lv">1</span>
        </button>
        <button class="map-pin" data-building="pedreira" style="left: 83%; top: 29%;">
          <span class="pin-name">Pedreira</span><span class="pin-lv">1</span>
        </button>
        <button class="map-pin" data-building="quartel" style="left: 28%; top: 51%;">
          <span class="pin-name">Quartel</span><span class="pin-lv">1</span>
        </button>
        <button class="map-pin" data-building="academia" style="left: 72%; top: 49%;">
          <span class="pin-name">Academia</span><span class="pin-lv">1</span>
        </button>
        <button class="map-pin" data-building="serraria" style="left: 14%; top: 62%;">
          <span class="pin-name">Serraria</span><span class="pin-lv">1</span>
        </button>
        <button class="map-pin" data-building="forja" style="left: 33%; top: 71%;">
          <span class="pin-name">Forja</span><span class="pin-lv">1</span>
        </button>
        <button class="map-pin" data-building="moeda" style="left: 67%; top: 72%;">
          <span class="pin-name">Casa Moeda</span><span class="pin-lv">1</span>
        </button>
        <button class="map-pin" data-building="mina" style="left: 87%; top: 63%;">
          <span class="pin-name">Mina</span><span class="pin-lv">1</span>
        </button>
        <button class="map-pin" data-building="muralha" style="left: 50%; top: 86%;">
          <span class="pin-name">Muralha</span><span class="pin-lv">1</span>
        </button>

        <div id="floating-layer" class="floating-layer"></div>
      </div>

      <!-- Ações Rápidas de Coleta -->
      <div class="quick-actions">
        <button class="action-btn" data-collect="food">Colher Fazenda</button>
        <button class="action-btn" data-collect="wood">Colher Serraria</button>
        <button class="action-btn" data-collect="stone">Colher Pedreira</button>
        <button class="action-btn" data-collect="iron">Colher Mina</button>
      </div>

      <!-- Painel de Poder, Exército & Progresso de Obra -->
      <div class="kingdom-dashboard">
        <div class="stat-grid">
          <div class="stat-card">
            <span class="stat-label">Poder do Reino</span>
            <strong class="stat-value" id="hud-power">1.200</strong>
          </div>
          <div class="stat-card">
            <span class="stat-label">Exército / Marcha</span>
            <strong class="stat-value" id="hud-march">15 / 20</strong>
          </div>
        </div>

        <div class="build-progress-card">
          <div class="progress-header">
            <span id="progress-title">Fila de Construção Livre</span>
            <span id="progress-time" class="progress-time">Pronto</span>
          </div>
          <div class="progress-track">
            <div id="progress-fill" class="progress-fill" style="width: 0%;"></div>
          </div>
          <div id="speedup-bar" class="speedup-bar" hidden>
            <button id="btn-use-speedup15" class="mini-gold-btn">Acelerar -15s (<span id="inv-speedup15">0</span>)</button>
            <button id="btn-use-finish" class="mini-gold-btn">Concluir Agora (<span id="inv-finish">0</span>)</button>
            <button id="btn-open-speedups" class="mini-gold-btn" style="grid-column: 1 / -1; background: linear-gradient(180deg,#facc15,#ca8a04); color:#1a1203; font-weight:800;">⚡ Acelerar Obra (Mochila)</button>
          </div>
        </div>
      </div>
    </section>

    <!-- ABA 2: CASTELOS & BIOMAS -->
    <section id="tab-castles" class="tab-panel">
      <h2 class="section-title">Castelos &amp; Biomas do Reino</h2>
      <div id="castles-grid" class="castles-grid"></div>
    </section>

    <!-- ABA 3: MAPA DO MUNDO (CHEFE MUNDIAL, HERÓIS & BATALHAS) -->
    <section id="tab-world" class="tab-panel">
      <h2 class="section-title">Terras Fronteiriças</h2>
      <div class="world-frame" id="world-frame">
        <img src="assets/mapa-mundo-bg.webp?v=15" alt="Mapa do Mundo" class="map-bg" data-fallback-base="assets/mapa-mundo-bg" />
        <!-- Camada de Animações Suaves (combate, dragão, bandidos, cortes, rio e moedas) -->
        <canvas id="world-fx-canvas" class="fx-canvas"></canvas>
      </div>

      <div class="world-summary">
        <div><span class="stat-label">Poder de Ataque</span><strong class="stat-value" id="world-atk">0</strong></div>
        <div><span class="stat-label">Tropas Prontas</span><strong class="stat-value" id="world-troops">0</strong></div>
      </div>

      <button class="action-btn full-btn" id="btn-scout">Enviar Reconhecimento (Ponte Sul)</button>
      <p class="muted-note" id="scout-log">Nenhum batedor em campo no momento.</p>

      <!-- Prévia de Esquadrão (Estilo SLG) -->
      <div id="squad-preview" class="squad-preview"></div>

      <!-- Evento: Chefe Mundial -->
      <h3 class="sub-title">Evento: Chefe Mundial</h3>
      <div id="boss-card" class="feature-card boss-card"></div>

      <h3 class="sub-title">Comandante de Marcha (Heróis)</h3>
      <div id="heroes-grid" class="heroes-grid"></div>

      <h3 class="sub-title">Alvos de Batalha</h3>
      <div id="battles-grid" class="battles-grid"></div>
      <div id="battle-log" class="battle-log" hidden></div>
    </section>

    <!-- ABA 4: REINO (MISSÕES, CLÃ & RANKING) -->
    <section id="tab-kingdom" class="tab-panel">
      <h2 class="section-title">Missões &amp; Conquistas</h2>
      <div id="missions-grid" class="missions-grid"></div>

      <h3 class="sub-title">Aliança / Clã</h3>
      <div id="clan-box" class="clan-box"></div>

      <h3 class="sub-title">Ranking de Poder do Reino</h3>
      <div id="ranking-list" class="ranking-list"></div>
    </section>

    <!-- ABA 5: LOJA REAL -->
    <section id="tab-shop" class="tab-panel">
      <h2 class="section-title">Loja Real &amp; Aceleradores</h2>
      <div class="inventory-strip" id="shop-inventory"></div>
      <div id="shop-grid" class="shop-grid"></div>
    </section>

  </main>

  <!-- Gaveta Inferior (Edifício + Quartel + Academia) -->
  <div id="sheet-backdrop" class="sheet-backdrop" hidden>
    <div class="bottom-sheet" role="dialog" aria-modal="true">
      <div class="sheet-handle"></div>
      <div class="sheet-header">
        <div>
          <h3 id="sheet-title" class="sheet-title">Fortaleza Real</h3>
          <span id="sheet-level" class="sheet-badge">Nv. 1 / 15</span>
        </div>
        <button id="sheet-close" class="icon-btn" aria-label="Fechar">✕</button>
      </div>
      <p id="sheet-desc" class="sheet-desc"></p>
      <div id="sheet-stats" class="sheet-stats"></div>
      <div id="sheet-costs" class="sheet-costs"></div>
      <button id="sheet-upgrade" class="primary-btn full-btn">Melhorar Estrutura</button>

      <!-- Painel do Quartel -->
      <div id="barracks-panel" class="barracks-panel" hidden>
        <h4 class="sub-title" style="margin-top:14px;">Recrutar Tropas</h4>
        <div id="troop-list" class="troop-list"></div>
      </div>

      <!-- Painel da Academia (Tecnologias) -->
      <div id="academy-panel" class="academy-panel" hidden>
        <h4 class="sub-title" style="margin-top:14px;">Pesquisas Tecnológicas</h4>
        <div id="tech-list" class="troop-list"></div>
      </div>
    </div>
  </div>

  <!-- Navegação Inferior Fixa (5 abas com ícones SVG) -->
  <nav class="hud-bottom">
    <button class="nav-btn active" data-tab="citadel">
      <svg class="nav-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20V10h3V6h2v4h2V5l1-2 1 2v5h2V6h2v4h3v10H4Zm6 0v-4a2 2 0 1 1 4 0v4" fill="currentColor"/></svg>
      <span>Cidadela</span>
    </button>
    <button class="nav-btn" data-tab="castles">
      <svg class="nav-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 20V7h2V4h2v3h6V4h2v3h2v13h-5v-4a2 2 0 0 0-4 0v4H5Zm4-10v2h2v-2H9Zm4 0v2h2v-2h-2Z" fill="currentColor"/></svg>
      <span>Castelos</span>
    </button>
    <button class="nav-btn" data-tab="world">
      <svg class="nav-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2a10 10 0 1 0 0 20 10 10 0 0 0 0-20Zm7.9 9h-3.1a14.4 14.4 0 0 0-1.4-5.1A8 8 0 0 1 19.9 11ZM12 4.1c1 1.4 1.8 3.8 2 6.9h-4c.2-3.1 1-5.5 2-6.9ZM8.6 5.9A14.4 14.4 0 0 0 7.2 11H4.1a8 8 0 0 1 4.5-5.1ZM4.1 13h3.1c.2 1.8.7 3.6 1.4 5.1A8 8 0 0 1 4.1 13Zm7.9 6.9c-1-1.4-1.8-3.8-2-6.9h4c-.2 3.1-1 5.5-2 6.9Zm3.4-1.8c.7-1.5 1.2-3.3 1.4-5.1h3.1a8 8 0 0 1-4.5 5.1Z" fill="currentColor"/></svg>
      <span>Mundo</span>
    </button>
    <button class="nav-btn" data-tab="kingdom">
      <svg class="nav-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2 4 5.5v6c0 5.1 3.4 9.7 8 11 4.6-1.3 8-5.9 8-11v-6L12 2Zm0 4 4 1.8v3.7c0 3.2-1.8 6.1-4 7.2-2.2-1.1-4-4-4-7.2V7.8L12 6Z" fill="currentColor"/></svg>
      <span>Reino</span>
    </button>
    <button class="nav-btn" data-tab="shop">
      <svg class="nav-ico" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16l1 5a3 3 0 0 1-2.5 2.9V20H5.5v-8.1A3 3 0 0 1 3 9l1-5Zm3.5 14h9v-6h-9v6Zm1.5-2v-2h6v2H9Z" fill="currentColor"/></svg>
      <span>Loja</span>
    </button>
  </nav>

  <script src="game.js?v=16"></script>
  <script src="extras.js?v=5"></script>
  <script src="loja-extra.js?v=1"></script>
  <script src="reino-expansao.js?v=2"></script>
<script src="cronicas-pack.js?v=2"></script>
  <script src="salvage-system.js?v=2"></script>
  <script src="speedups.js?v=1"></script>
 <script>
  window.TDS_SUPABASE_URL = "https://wvlughonfwgptxhnwycr.supabase.co";
  window.TDS_SUPABASE_ANON_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Ind2bHVnaG9uZndncHR4aG53eWNyIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTg0MjcxMDcsImV4cCI6MjExNDAwMzEwN30.69SdoQEhLkgwThrrSrpvqYMEZL7NjgRu2Rupt01P7qE";
</script>
  <script src="liveops-events.js?v=1"></script>
  <script src="realtime-alliance.js?v=1"></script>
  <script src="ranking-global.js?v=2"></script> 
  <script src="visual-juice.js?v=1"></script>
  <script src="world-expeditions.js?v=15"></script>
  <script src="salvage-combat.js?v=1"></script>
  <script src="online-client.js?v=7"></script>
<script src="ui-hud-layout.js?v=1"></script>
<script src="citadel-live.js?v=3"></script>
<script src="citadel-systems.js?v=3"></script>
  <script> 
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js').catch(function () {});
    }
  </script>
</body>
</html>
