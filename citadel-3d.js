/*
 * Trono de Sangue — Cidadela 3D Low-Poly Medieval (Three.js)
 * Arquivo isolado: citadel-3d.js
 *
 * Requisitos atendidos:
 * - Carrega via window.THREE (lib/three.min.js local, 100% offline no APK).
 * - Substitui apenas o visual da aba "Cidadela" (#citadel-map) mantendo
 *   fallback automático para o mapa 2D original se Three.js/WebGL falhar.
 * - 60 FPS com devicePixelRatio limitado a 2, sombras suaves PCFSoftShadowMap
 *   e pausa automática quando a aba Cidadela não está ativa ou o app está oculto.
 * - Terreno 3D com relevo, muralha de pedra com ameias e torres, portão sul com
 *   ponte de pedra sobre rio azul animado, árvores low-poly, nuvens e pássaros.
 * - Todos os 10 edifícios 3D com animações sutis:
 *   Fortaleza (bandeiras tremulando), Fazenda (moinho girando), Pedreira
 *   (guindaste balançando), Quartel (guardas patrulhando), Academia (astrolábio
 *   girando), Serraria (serra girando), Forja (brilho de fornalha + fumaça),
 *   Casa Moeda (coroa dourada girando), Mina (vagoneta em movimento), Muralha.
 * - Câmera isométrica 3D interativa (arrastar 1 dedo para girar/inclinar com
 *   inércia, pinça/wheel ou botões + / - / Centralizar para zoom).
 * - Raycaster 3D + rótulos flutuantes sincronizados ao nível real de cada
 *   .map-pin do jogo (tocar no prédio ou rótulo dispara pin.click() original).
 */
(() => {
  'use strict';

  const STYLE_ID = 'ts-c3d-styles';
  const STAGE_ID = 'ts-c3d-stage';
  const CANVAS_ID = 'ts-c3d-canvas';
  const LABELS_ID = 'ts-c3d-labels';
  const CONTROLS_ID = 'ts-c3d-controls';
  const ACTIVE_CLS = 'ts-c3d-active';

  const BUILDING_META = {
    fortaleza: { label: 'Fortaleza',  x: 0.0,  y: 1.05, z: -2.0, anchorY: 7.55, hit: [5.4, 6.2, 5.4], royal: true },
    fazenda:   { label: 'Fazenda',    x: -7.2, y: 0.12, z: -5.0, anchorY: 4.95, hit: [4.6, 4.2, 4.6] },
    pedreira:  { label: 'Pedreira',   x: 7.4,  y: 0.18, z: -5.4, anchorY: 4.45, hit: [4.8, 3.8, 4.6] },
    quartel:   { label: 'Quartel',    x: -5.6, y: 0.15, z: 1.6,  anchorY: 3.95, hit: [4.4, 3.4, 4.4] },
    academia:  { label: 'Academia',   x: 5.8,  y: 0.15, z: 1.2,  anchorY: 5.15, hit: [4.2, 4.8, 4.2] },
    serraria:  { label: 'Serraria',   x: -8.0, y: 0.08, z: 5.2,  anchorY: 3.65, hit: [4.2, 3.2, 4.2] },
    forja:     { label: 'Forja',      x: -4.2, y: 0.14, z: 6.2,  anchorY: 4.15, hit: [4.0, 3.6, 4.0] },
    moeda:     { label: 'Casa Moeda', x: 4.3,  y: 0.14, z: 6.2,  anchorY: 4.35, hit: [4.0, 3.8, 4.0] },
    mina:      { label: 'Mina',       x: 8.0,  y: 0.18, z: 5.2,  anchorY: 4.05, hit: [4.4, 3.6, 4.4] },
    muralha:   { label: 'Muralha',    x: 0.0,  y: 0.08, z: 10.6, anchorY: 4.55, hit: [5.4, 4.0, 3.2] }
  };
  const BUILDING_IDS = Object.keys(BUILDING_META);

  const WALL_HALF_X = 11.4;
  const WALL_NORTH_Z = -9.6;
  const WALL_SOUTH_Z = 10.6;

  // Estado geral do motor 3D
  let THREE = null;
  let mapEl = null;
  let stageEl = null;
  let canvasEl = null;
  let labelsEl = null;
  let controlsEl = null;
  let renderer = null;
  let scene = null;
  let camera = null;
  let raycaster = null;
  let resizeObs = null;
  let pinObs = null;
  let tabObs = null;
  let status = 'idle';

  let rafId = 0;
  let running = false;
  let lastTime = 0;
  let simTime = 0;
  let contextLost = false;
  let width = 0;
  let height = 0;

  // Coleções de objetos para animação e picking
  const pickTargets = [];
  const labelNodes = {};
  const labelAnchors = {};
  const labelLastXY = {};
  const buildingGroups = {};
  const upgradeRings = {};
  const buildingLevel = {};
  const buildingUpgrading = {};
  const animated = {
    banners: [],
    windmillBlades: null,
    sawWheel: null,
    astrolabe: [],
    crown: null,
    craneArm: null,
    guards: [],
    forgeGlows: [],
    forgeLight: null,
    smokePuffs: [],
    mineCart: null,
    caravan: null,
    torchFlames: [],
    riverGeo: null,
    riverBaseY: null,
    riverGlints: [],
    clouds: [],
    birds: [],
    dustMotes: []
  };

  // Câmera isométrica esférica com amortecimento suave
  const CAM_HOME = { theta: 0.24, phi: 0.87, dist: 35.5, tx: 0, ty: 1.0, tz: 2.1 };
  const cam = {
    theta: CAM_HOME.theta,
    phi: CAM_HOME.phi,
    dist: CAM_HOME.dist,
    targetTheta: CAM_HOME.theta,
    targetPhi: CAM_HOME.phi,
    targetDist: CAM_HOME.dist,
    velTheta: 0,
    velPhi: 0,
    tx: CAM_HOME.tx,
    ty: CAM_HOME.ty,
    tz: CAM_HOME.tz,
    targetTx: CAM_HOME.tx,
    targetTy: CAM_HOME.ty,
    targetTz: CAM_HOME.tz
  };

  // Controle de gestos (1 dedo = girar/inclinar, 2 dedos = pinça zoom)
  const pointers = new Map();
  let dragMoved = 0;
  let lastSingleX = 0;
  let lastSingleY = 0;
  let pinchStartDist = 0;
  let pinchStartCamDist = 0;
  let hadPinch = false;

  // Cache de materiais comuns e vetores auxiliares
  let projVec = null;
  let ndcVec = null;
  const matCache = {};

  function seededRand(seed) {
    let s = seed >>> 0;
    return () => {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function clamp(v, lo, hi) {
    return v < lo ? lo : (v > hi ? hi : v);
  }

  function riverZ(x) {
    return 15.2 + Math.sin(x * 0.145) * 1.15;
  }

  function terrainHeight(x, z) {
    const rz = riverZ(x);
    const distRiver = Math.abs(z - rz);
    const insideWall = Math.abs(x) < WALL_HALF_X + 0.6 && z > WALL_NORTH_Z - 0.6 && z < WALL_SOUTH_Z + 0.6;
    const distCenter = Math.hypot(x, z + 2.0);
    const onRoad = (Math.abs(x) < 1.9 && z > -2.5 && z < 23.0);

    if (onRoad && z > WALL_SOUTH_Z - 0.5 && z < rz + 4.8) return 0.14;
    if (distRiver < 2.95) {
      const t = distRiver / 2.95;
      return -1.45 * (1 - t * t) - 0.18;
    }
    if (insideWall) {
      if (distCenter < 3.9) return 1.05;
      if (distCenter < 5.0) return 1.05 * (1 - (distCenter - 3.9) / 1.1) + 0.12;
      return 0.12 + Math.sin(x * 0.45) * 0.03 + Math.cos(z * 0.45) * 0.03;
    }

    // Relevo suave nas bordas do vale medieval
    const edgeX = Math.max(0, Math.abs(x) - 13.5);
    const edgeN = Math.max(0, WALL_NORTH_Z - 2.6 - z);
    const edgeS = Math.max(0, z - (rz + 4.6));
    const hill = (edgeX * 0.17) + (edgeN * 0.24) + (edgeS * 0.11);
    const wave = Math.sin(x * 0.26) * Math.cos(z * 0.22) * 0.42 + Math.sin((x + z) * 0.15) * 0.26;
    return clamp(0.06 + hill + Math.max(0, wave) * (0.28 + Math.min(1, hill * 0.4)), -0.1, 4.6);
  }

  function injectStyles() {
    if (document.getElementById(STYLE_ID)) return;
    const style = document.createElement('style');
    style.id = STYLE_ID;
    style.textContent = `
      #citadel-map.${ACTIVE_CLS} {
        position: relative !important;
        overflow: hidden !important;
        background: #1a2d46 !important;
        border-color: rgba(217, 178, 74, 0.65) !important;
        box-shadow: 0 14px 36px rgba(0, 0, 0, 0.65), inset 0 0 0 1px rgba(255, 255, 255, 0.08) !important;
      }
      #citadel-map.${ACTIVE_CLS} > .map-bg,
      #citadel-map.${ACTIVE_CLS} > #citadel-fx-canvas,
      #citadel-map.${ACTIVE_CLS} > .map-pin,
      #citadel-map.${ACTIVE_CLS} > #ts-vj-ambient {
        display: none !important;
        visibility: hidden !important;
        opacity: 0 !important;
        pointer-events: none !important;
      }
      #citadel-map.${ACTIVE_CLS} > #floating-layer {
        z-index: 28 !important;
        pointer-events: none !important;
      }

      #${STAGE_ID} {
        position: absolute;
        inset: 0;
        z-index: 10;
        border-radius: inherit;
        overflow: hidden;
        user-select: none;
        -webkit-user-select: none;
      }
      #${CANVAS_ID} {
        display: block;
        width: 100%;
        height: 100%;
        touch-action: none;
        cursor: grab;
      }
      #${CANVAS_ID}:active {
        cursor: grabbing;
      }

      /* Rótulos 3D flutuantes sincronizados */
      #${LABELS_ID} {
        position: absolute;
        inset: 0;
        z-index: 18;
        pointer-events: none;
        overflow: hidden;
      }
      .ts-c3d-anchor {
        position: absolute;
        left: 0;
        top: 0;
        pointer-events: none;
        transform: translate3d(-999px, -999px, 0);
        will-change: transform;
      }
      .ts-c3d-label {
        position: relative;
        pointer-events: auto;
        display: inline-flex;
        align-items: center;
        gap: 4px;
        padding: 2px 5px 2px 7px;
        border-radius: 999px;
        border: 1px solid rgba(234, 198, 92, 0.78);
        background: linear-gradient(180deg, rgba(17, 25, 42, 0.90) 0%, rgba(9, 14, 24, 0.94) 100%);
        color: #f8fafc;
        font: 700 10px/1.1 'Inter', system-ui, -apple-system, sans-serif;
        white-space: nowrap;
        cursor: pointer;
        box-shadow: 0 3px 10px rgba(0, 0, 0, 0.56), inset 0 1px 0 rgba(255, 255, 255, 0.14);
        transition: border-color 0.18s ease, box-shadow 0.18s ease;
      }
      .ts-c3d-label:active {
        filter: brightness(1.18);
      }
      .ts-c3d-label.royal {
        background: linear-gradient(180deg, #b88721 0%, #784f0f 100%);
        border-color: #fef08a;
        color: #fffbeb;
        padding: 3px 6px 3px 8px;
        font-size: 10.5px;
      }
      .ts-c3d-label.upgrading {
        border-color: #fde047;
        box-shadow: 0 0 12px rgba(250, 204, 21, 0.85), 0 3px 10px rgba(0, 0, 0, 0.62);
        animation: tsC3dPulse 0.95s ease-in-out infinite alternate;
      }
      @keyframes tsC3dPulse {
        from { filter: brightness(1); }
        to   { filter: brightness(1.25); }
      }
      .ts-c3d-lv {
        display: inline-grid;
        place-items: center;
        min-width: 16px;
        height: 16px;
        padding: 0 3px;
        border-radius: 999px;
        background: rgba(250, 204, 21, 0.25);
        border: 1px solid rgba(254, 240, 138, 0.42);
        color: #fef08a;
        font-size: 9px;
        font-weight: 800;
        font-variant-numeric: tabular-nums;
      }
      .ts-c3d-label.royal .ts-c3d-lv {
        background: rgba(18, 12, 4, 0.48);
        border-color: rgba(255, 243, 196, 0.65);
      }
      .ts-c3d-tag {
        position: absolute;
        top: 8px;
        left: 8px;
        z-index: 22;
        padding: 3px 8px;
        border-radius: 999px;
        background: rgba(11, 18, 32, 0.72);
        border: 1px solid rgba(217, 178, 74, 0.46);
        color: #f8e5a8;
        font: 700 9.5px/1.1 'Inter', system-ui, sans-serif;
        letter-spacing: 0.02em;
        pointer-events: none;
        backdrop-filter: blur(4px);
      }

      /* Botões compactos de zoom e centralização */
      #${CONTROLS_ID} {
        position: absolute;
        top: 8px;
        right: 8px;
        z-index: 24;
        display: flex;
        flex-direction: column;
        gap: 5px;
      }
      .ts-c3d-btn {
        width: 30px;
        height: 30px;
        border-radius: 9px;
        padding: 0;
        display: grid;
        place-items: center;
        cursor: pointer;
        border: 1px solid rgba(217, 178, 74, 0.65);
        background: rgba(11, 18, 32, 0.86);
        color: #fef3c7;
        font: 700 15px/1 system-ui, sans-serif;
        box-shadow: 0 3px 10px rgba(0, 0, 0, 0.5);
        backdrop-filter: blur(4px);
        touch-action: manipulation;
      }
      .ts-c3d-btn:active {
        transform: scale(0.91);
      }

      @media (max-width: 380px) {
        .ts-c3d-label { font-size: 9px; padding: 2px 4px 2px 6px; gap: 3px; }
        .ts-c3d-label.royal { font-size: 9.5px; }
        .ts-c3d-lv { min-width: 14px; height: 14px; font-size: 8px; }
        .ts-c3d-btn { width: 28px; height: 28px; font-size: 14px; }
      }
    `;
    (document.head || document.documentElement).appendChild(style);
  }

  function mat(color, opts) {
    const o = opts || {};
    const key = color + '|' + (o.roughness ?? 0.85) + '|' + (o.metalness ?? 0.05) + '|' + (o.emissive ?? 0) + '|' + (o.ei ?? 0) + '|' + (o.opacity ?? 1) + '|' + (o.ds ? 1 : 0) + '|' + (o.basic ? 1 : 0);
    if (!matCache[key]) {
      if (o.basic) {
        matCache[key] = new THREE.MeshBasicMaterial({
          color,
          transparent: (o.opacity ?? 1) < 1,
          opacity: o.opacity ?? 1,
          side: o.ds ? THREE.DoubleSide : THREE.FrontSide
        });
      } else {
        const params = {
          color,
          flatShading: true,
          roughness: o.roughness ?? 0.86,
          metalness: o.metalness ?? 0.04
        };
        if (o.emissive !== undefined) {
          params.emissive = o.emissive;
          params.emissiveIntensity = o.ei ?? 0.6;
        }
        if ((o.opacity ?? 1) < 1) {
          params.transparent = true;
          params.opacity = o.opacity;
        }
        if (o.ds) params.side = THREE.DoubleSide;
        matCache[key] = new THREE.MeshStandardMaterial(params);
      }
    }
    return matCache[key];
  }

  function tagBuilding(obj, id) {
    obj.traverse((child) => {
      if (child.isMesh) {
        child.userData.buildingId = id;
        if (child.userData.noShadow) {
          child.castShadow = false;
        }
      }
    });
  }

  function addHitBox(group, id, sx, sy, sz, cy) {
    const geo = new THREE.BoxGeometry(sx, sy, sz);
    const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({
      visible: false,
      transparent: true,
      opacity: 0
    }));
    m.position.set(0, cy, 0);
    m.userData.buildingId = id;
    m.userData.isHitBox = true;
    m.userData.noShadow = true;
    group.add(m);
    pickTargets.push(m);
  }

  function addMesh(parent, geo, material, x, y, z, rx, ry, rz, cast = true, recv = true) {
    const m = new THREE.Mesh(geo, material);
    m.position.set(x || 0, y || 0, z || 0);
    if (rx || ry || rz) m.rotation.set(rx || 0, ry || 0, rz || 0);
    m.castShadow = !!cast;
    m.receiveShadow = !!recv;
    parent.add(m);
    return m;
  }

  function createBanner(x, y, z, color, height) {
    const poleH = height || 2.1;
    const g = new THREE.Group();
    g.position.set(x, y, z);
    addMesh(g, new THREE.CylinderGeometry(0.04, 0.05, poleH, 5), mat(0x5c3c24), 0, poleH * 0.5, 0);
    addMesh(g, new THREE.OctahedronGeometry(0.11, 0), mat(0xfacc15, { metalness: 0.7, roughness: 0.3 }), 0, poleH + 0.08, 0);

    const pivot = new THREE.Group();
    pivot.position.set(0, poleH - 0.14, 0);
    const flagGeo = new THREE.BoxGeometry(0.95, 0.42, 0.05);
    flagGeo.translate(0.47, -0.05, 0);
    const flag = addMesh(pivot, flagGeo, mat(color, { roughness: 0.65, ds: true }), 0, 0, 0, 0, 0, 0, true, false);
    const trimGeo = new THREE.BoxGeometry(0.32, 0.14, 0.07);
    trimGeo.translate(0.34, -0.05, 0);
    addMesh(pivot, trimGeo, mat(0xfde047, { metalness: 0.45, roughness: 0.4 }), 0, 0, 0, 0, 0, 0, false, false);
    g.add(pivot);
    animated.banners.push({ pivot, flag, phase: Math.random() * Math.PI * 2 });
    return g;
  }

  function createTorch(x, y, z) {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    addMesh(g, new THREE.CylinderGeometry(0.05, 0.06, 0.55, 5), mat(0x4b2f1b), 0, 0.25, 0, 0, 0, 0, false, false);
    const flame = addMesh(
      g,
      new THREE.OctahedronGeometry(0.14, 0),
      mat(0xffa928, { emissive: 0xff6b00, ei: 1.4, roughness: 0.3 }),
      0, 0.58, 0, 0, 0, 0, false, false
    );
    flame.userData.noShadow = true;
    animated.torchFlames.push({ mesh: flame, baseY: 0.58, phase: Math.random() * 6.28 });
    return g;
  }

  // ===== Construção do Terreno 3D com relevo e cores por bioma =====
  function buildTerrain() {
    const size = 60;
    const seg = 38;
    const geo = new THREE.PlaneGeometry(size, size, seg, seg);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position;
    const colors = new Float32Array(pos.count * 3);
    const c = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const h = terrainHeight(x, z);
      pos.setY(i, h);

      const rz = riverZ(x);
      const dr = Math.abs(z - rz);
      const inside = Math.abs(x) < WALL_HALF_X + 0.3 && z > WALL_NORTH_Z - 0.2 && z < WALL_SOUTH_Z + 0.2;
      const distCenter = Math.hypot(x, z + 2.0);
      const edgeNoise = Math.sin(x * 0.53 + z * 0.41) * 0.04;

      if (dr < 2.25) {
        c.setHex(0x1f4f75);
      } else if (dr < 3.45) {
        c.setHex(0x8e7c58); // margem arenosa
      } else if (inside && distCenter < 4.35) {
        c.setHex(0x7e8792); // platô de pedra da Fortaleza
      } else if (inside && (Math.hypot(x - 7.4, z + 5.4) < 3.1 || Math.hypot(x - 8.0, z - 5.2) < 2.8)) {
        c.setHex(0x6e737b); // solo rochoso (Pedreira / Mina)
      } else if (inside && Math.hypot(x + 7.2, z + 5.0) < 3.0) {
        c.setHex(0x877b3d); // terra fértil / dourada da Fazenda
      } else if (inside) {
        c.setHex(0x4d7441).offsetHSL(0, 0, edgeNoise);
      } else if (h > 1.8) {
        c.setHex(0x526163).offsetHSL(0, 0, edgeNoise);
      } else if (h > 0.95) {
        c.setHex(0x3b6036).offsetHSL(0, 0, edgeNoise);
      } else {
        c.setHex(0x3f6a37).offsetHSL(0, 0, edgeNoise);
      }

      colors[i * 3] = c.r;
      colors[i * 3 + 1] = c.g;
      colors[i * 3 + 2] = c.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      roughness: 0.93,
      metalness: 0.02
    });
    const terrain = new THREE.Mesh(geo, terrainMat);
    terrain.receiveShadow = true;
    terrain.castShadow = false;
    scene.add(terrain);

    // Base sólida escura (saia) para não vazar fundo ao girar a câmera
    const skirt = new THREE.Mesh(
      new THREE.CylinderGeometry(42, 46, 8, 12),
      mat(0x1f2833, { roughness: 1 })
    );
    skirt.position.y = -4.25;
    skirt.receiveShadow = false;
    scene.add(skirt);

    // Terraço octagonal elevado da Fortaleza + degraus
    const plateau = addMesh(
      scene,
      new THREE.CylinderGeometry(4.55, 5.15, 1.05, 8),
      mat(0x7c8490, { roughness: 0.9 }),
      0, 0.525, -2.0, 0, Math.PI / 8, 0, true, true
    );
    plateau.castShadow = false;
    addMesh(scene, new THREE.CylinderGeometry(4.7, 4.78, 0.14, 8), mat(0xa8b0bc, { roughness: 0.85 }), 0, 1.02, -2.0, 0, Math.PI / 8, 0, false, true);

    // Estradas e praça de paralelepípedos conectando os 10 prédios
    const roadMat = mat(0x9a896d, { roughness: 0.95 });
    const cobbleMat = mat(0x88909c, { roughness: 0.92 });
    const addRoad = (x1, z1, x2, z2, w, material, y = 0.16) => {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, 0.09, len + 0.3), material || roadMat);
      mesh.position.set((x1 + x2) / 2, y, (z1 + z2) / 2);
      mesh.rotation.y = Math.atan2(dx, dz);
      mesh.receiveShadow = true;
      mesh.castShadow = false;
      scene.add(mesh);
    };

    // Praça circular central
    addMesh(scene, new THREE.CylinderGeometry(2.85, 3.0, 0.1, 14), cobbleMat, 0, 0.15, 3.4, 0, 0, 0, false, true);
    // Estrada principal Sul → Fortaleza
    addRoad(0, 2.2, 0, 12.6, 2.05, cobbleMat, 0.15);
    addRoad(0, 17.8, 0, 24.5, 2.0, roadMat, 0.14);
    // Ramais para cada edifício
    addRoad(0, 3.4, -5.6, 1.6, 1.05, roadMat, 0.14);
    addRoad(0, 3.4, 5.8, 1.2, 1.05, roadMat, 0.14);
    addRoad(-5.6, 1.6, -7.2, -5.0, 0.9, roadMat, 0.13);
    addRoad(5.8, 1.2, 7.4, -5.4, 0.9, roadMat, 0.13);
    addRoad(-5.6, 1.6, -8.0, 5.2, 0.85, roadMat, 0.13);
    addRoad(0, 3.4, -4.2, 6.2, 0.9, roadMat, 0.13);
    addRoad(0, 3.4, 4.3, 6.2, 0.9, roadMat, 0.13);
    addRoad(5.8, 1.2, 8.0, 5.2, 0.85, roadMat, 0.13);
    // Estrada seca do flanco direito: Fortaleza ↔ Pedreira ↔ Academia.
    addRoad(7.4, -5.4, 3.1, -2.2, 0.95, roadMat, 0.14);
    addRoad(3.1, -2.2, 5.8, 1.2, 0.95, roadMat, 0.14);
  }

  // Carroça ilustrada com sprite real; percorre somente a estrada seca do flanco direito.
  function buildCaravanPatrol() {
    const texture = new THREE.TextureLoader().load('assets/world/caravana_dourada.png');
    if (THREE.SRGBColorSpace) texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.SpriteMaterial({ map: texture, transparent: true, alphaTest: 0.08, depthTest: true, depthWrite: false });
    const sprite = new THREE.Sprite(material);
    const baseScaleX = 1.75;
    const baseScaleY = 1.32;
    sprite.scale.set(baseScaleX, baseScaleY, 1);
    sprite.position.set(7.4, 0.82, -5.4);
    sprite.renderOrder = 2; // selos DOM (z-index 18) permanecem acima do canvas/sprite.
    scene.add(sprite);
    animated.caravan = {
      mesh: sprite,
      waypoints: [
        { x: 7.4, z: -5.4 }, // Pedreira
        { x: 5.8, z: 1.2 },  // Academia
        { x: 3.1, z: -2.2 }, // Fortaleza (flanco direito)
        { x: 7.4, z: -5.4 }
      ],
      waypointIndex: 1,
      speed: 0.24,
      pause: 1.25,
      direction: -1,
      baseScaleX,
      baseScaleY
    };
  }

  // ===== Rio Azul Animado & Ponte de Pedra =====
  function buildRiverAndBridge() {
    const rGeo = new THREE.PlaneGeometry(60, 5.8, 36, 5);
    rGeo.rotateX(-Math.PI / 2);
    const rPos = rGeo.attributes.position;
    const baseY = new Float32Array(rPos.count);
    for (let i = 0; i < rPos.count; i++) {
      const x = rPos.getX(i);
      const localZ = rPos.getZ(i);
      rPos.setZ(i, riverZ(x) + localZ);
      rPos.setY(i, -0.34);
      baseY[i] = -0.34;
    }
    rGeo.computeVertexNormals();
    animated.riverGeo = rGeo;
    animated.riverBaseY = baseY;

    const riverMat = new THREE.MeshStandardMaterial({
      color: 0x2589d6,
      emissive: 0x0b3963,
      emissiveIntensity: 0.25,
      flatShading: true,
      roughness: 0.18,
      metalness: 0.22,
      transparent: true,
      opacity: 0.88
    });
    const river = new THREE.Mesh(rGeo, riverMat);
    river.receiveShadow = true;
    river.castShadow = false;
    scene.add(river);

    // Reflexos cintilantes deslizando no rio
    const rand = seededRand(7721);
    const glintGeo = new THREE.BoxGeometry(1.1, 0.04, 0.22);
    const glintMat = mat(0xdbf2ff, { basic: true, opacity: 0.58 });
    for (let i = 0; i < 18; i++) {
      const g = new THREE.Mesh(glintGeo, glintMat);
      const startX = -26 + rand() * 52;
      const offsetZ = (rand() - 0.5) * 3.8;
      const spd = 1.6 + rand() * 1.4;
      g.position.set(startX, -0.25, riverZ(startX) + offsetZ);
      scene.add(g);
      animated.riverGlints.push({ mesh: g, x: startX, oz: offsetZ, spd, scale: 0.6 + rand() * 0.9 });
    }

    // Ponte de pedra arqueada sobre o rio na frente do Portão Sul
    const bridge = new THREE.Group();
    const bridgeZ = riverZ(0);
    bridge.position.set(0, 0, bridgeZ);

    const stoneDark = mat(0x5e6773, { roughness: 0.92 });
    const stoneLight = mat(0x9ca4b0, { roughness: 0.84 });
    const wood = mat(0x6b4728, { roughness: 0.9 });

    // Arco / tabuleiro com leve curvatura
    const deckSegs = 7;
    for (let i = 0; i < deckSegs; i++) {
      const t = (i / (deckSegs - 1)) * 2 - 1;
      const bz = t * 2.8;
      const by = 0.24 + (1 - t * t) * 0.42;
      addMesh(bridge, new THREE.BoxGeometry(2.8, 0.36, 1.08), stoneLight, 0, by, bz, t * 0.16, 0, 0);
      // Parapeitos laterais
      addMesh(bridge, new THREE.BoxGeometry(0.28, 0.55, 1.05), stoneDark, -1.28, by + 0.36, bz, t * 0.16, 0, 0);
      addMesh(bridge, new THREE.BoxGeometry(0.28, 0.55, 1.05), stoneDark, 1.28, by + 0.36, bz, t * 0.16, 0, 0);
    }
    // Pilares no leito do rio
    addMesh(bridge, new THREE.BoxGeometry(3.15, 1.6, 0.72), stoneDark, 0, -0.35, -1.7);
    addMesh(bridge, new THREE.BoxGeometry(3.15, 1.6, 0.72), stoneDark, 0, -0.35, 1.7);
    // Lanternas nos extremos da ponte
    bridge.add(createTorch(-1.28, 0.62, 2.95));
    bridge.add(createTorch(1.28, 0.62, 2.95));
    bridge.add(createTorch(-1.28, 0.62, -2.95));
    bridge.add(createTorch(1.28, 0.62, -2.95));
    // Guardas da ponte (troncos de madeira decorativos)
    addMesh(bridge, new THREE.BoxGeometry(0.18, 0.9, 0.18), wood, -1.28, 0.5, 0);
    addMesh(bridge, new THREE.BoxGeometry(0.18, 0.9, 0.18), wood, 1.28, 0.5, 0);

    scene.add(bridge);
  }

  // ===== Muralha e Portão Sul (clicável como 'muralha') =====
  function buildMuralha() {
    const group = new THREE.Group();
    const stone = mat(0x7c8593, { roughness: 0.9 });
    const stoneDark = mat(0x555d69, { roughness: 0.92 });
    const roofBlue = mat(0x284366, { roughness: 0.72 });
    const wood = mat(0x5a361d, { roughness: 0.88 });
    const gold = mat(0xfacc15, { metalness: 0.65, roughness: 0.3 });

    const addWallRun = (x1, z1, x2, z2) => {
      const dx = x2 - x1;
      const dz = z2 - z1;
      const len = Math.hypot(dx, dz);
      const wg = new THREE.Group();
      wg.position.set((x1 + x2) / 2, 0.08, (z1 + z2) / 2);
      wg.rotation.y = Math.atan2(dx, dz);

      addMesh(wg, new THREE.BoxGeometry(1.15, 2.0, len), stone, 0, 1.0, 0);
      addMesh(wg, new THREE.BoxGeometry(1.38, 0.24, len + 0.08), stoneDark, 0, 2.02, 0);
      const merlonCount = Math.max(2, Math.floor(len / 1.15));
      for (let i = 0; i < merlonCount; i++) {
        const mz = -len / 2 + 0.5 + (i * (len - 1.0) / Math.max(1, merlonCount - 1));
        addMesh(wg, new THREE.BoxGeometry(0.32, 0.48, 0.55), stone, -0.42, 2.34, mz);
        addMesh(wg, new THREE.BoxGeometry(0.32, 0.48, 0.55), stone, 0.42, 2.34, mz);
      }
      group.add(wg);
    };

    // Pano completo ao redor da cidadela (com abertura sul para o portão)
    addWallRun(-WALL_HALF_X, WALL_NORTH_Z, WALL_HALF_X, WALL_NORTH_Z);
    addWallRun(-WALL_HALF_X, WALL_NORTH_Z, -WALL_HALF_X, WALL_SOUTH_Z);
    addWallRun(WALL_HALF_X, WALL_NORTH_Z, WALL_HALF_X, WALL_SOUTH_Z);
    addWallRun(-WALL_HALF_X, WALL_SOUTH_Z, -2.55, WALL_SOUTH_Z);
    addWallRun(2.55, WALL_SOUTH_Z, WALL_HALF_X, WALL_SOUTH_Z);

    // 4 torres de canto com telhado cônico
    const corners = [
      [-WALL_HALF_X, WALL_NORTH_Z],
      [WALL_HALF_X, WALL_NORTH_Z],
      [-WALL_HALF_X, WALL_SOUTH_Z],
      [WALL_HALF_X, WALL_SOUTH_Z]
    ];
    for (const [cx, cz] of corners) {
      const tw = new THREE.Group();
      tw.position.set(cx, 0.08, cz);
      addMesh(tw, new THREE.CylinderGeometry(1.18, 1.38, 3.25, 8), stone, 0, 1.62, 0);
      addMesh(tw, new THREE.CylinderGeometry(1.42, 1.24, 0.34, 8), stoneDark, 0, 3.26, 0);
      addMesh(tw, new THREE.ConeGeometry(1.58, 1.65, 8), roofBlue, 0, 4.22, 0);
      addMesh(tw, new THREE.OctahedronGeometry(0.16, 0), gold, 0, 5.1, 0);
      group.add(tw);
    }

    // Grandiosa Portaria Sul (Gatehouse)
    const gate = new THREE.Group();
    gate.position.set(0, 0.08, WALL_SOUTH_Z);
    for (const side of [-1.95, 1.95]) {
      addMesh(gate, new THREE.CylinderGeometry(1.12, 1.3, 3.45, 8), stone, side, 1.72, 0);
      addMesh(gate, new THREE.CylinderGeometry(1.36, 1.18, 0.34, 8), stoneDark, side, 3.5, 0);
      addMesh(gate, new THREE.ConeGeometry(1.45, 1.65, 8), mat(0x8e242c, { roughness: 0.72 }), side, 4.44, 0);
      addMesh(gate, new THREE.OctahedronGeometry(0.15, 0), gold, side, 5.32, 0);
      gate.add(createTorch(side * 0.65, 1.35, 1.18));
    }
    // Arco superior + grade de madeira/ferro
    addMesh(gate, new THREE.BoxGeometry(3.4, 1.35, 1.65), stone, 0, 2.75, 0);
    addMesh(gate, new THREE.BoxGeometry(3.75, 0.28, 1.92), stoneDark, 0, 3.52, 0);
    addMesh(gate, new THREE.BoxGeometry(2.15, 2.05, 0.22), wood, 0, 1.05, -0.1);
    for (let gx = -0.8; gx <= 0.81; gx += 0.4) {
      addMesh(gate, new THREE.BoxGeometry(0.08, 2.0, 0.32), mat(0x2d323a, { metalness: 0.65, roughness: 0.4 }), gx, 1.08, 0.05);
    }
    // Brasão dourado sobre o portão
    addMesh(gate, new THREE.OctahedronGeometry(0.42, 0), gold, 0, 2.8, 0.92, 0, 0, Math.PI / 4);
    gate.add(createBanner(0, 3.65, 0.1, 0xb91c1c, 1.7));

    group.add(gate);
    tagBuilding(group, 'muralha');

    // Hitboxes extras no portão (e nos panos frontais)
    const gateHit = new THREE.Mesh(
      new THREE.BoxGeometry(5.6, 4.2, 3.2),
      new THREE.MeshBasicMaterial({ visible: false, transparent: true, opacity: 0 })
    );
    gateHit.position.set(0, 2.1, WALL_SOUTH_Z);
    gateHit.userData.buildingId = 'muralha';
    gateHit.userData.noShadow = true;
    group.add(gateHit);
    pickTargets.push(gateHit);

    // Permite clicar também nas seções visíveis da muralha
    group.traverse((ch) => {
      if (ch.isMesh && !ch.userData.noShadow) {
        pickTargets.push(ch);
      }
    });

    buildingGroups.muralha = group;
    addUpgradeRing('muralha', 0, 0.14, WALL_SOUTH_Z, 2.8);
    scene.add(group);
  }

  // ===== Construção dos 9 Edifícios Internos =====
  function addUpgradeRing(id, x, y, z, radius) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(radius * 0.85, radius * 1.06, 20),
      new THREE.MeshBasicMaterial({ color: 0xfde047, transparent: true, opacity: 0.78, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(x, y + 0.12, z);
    ring.visible = false;
    ring.userData.noShadow = true;
    scene.add(ring);
    upgradeRings[id] = ring;
  }

  function createBuildingGroup(id) {
    const m = BUILDING_META[id];
    const g = new THREE.Group();
    g.position.set(m.x, m.y, m.z);
    buildingGroups[id] = g;
    addUpgradeRing(id, m.x, m.y, m.z, Math.max(m.hit[0], m.hit[2]) * 0.56);
    scene.add(g);
    return g;
  }

  function finalizeBuilding(id, group) {
    const m = BUILDING_META[id];
    tagBuilding(group, id);
    addHitBox(group, id, m.hit[0], m.hit[1], m.hit[2], m.hit[1] * 0.45);
  }

  function buildFortaleza() {
    const g = createBuildingGroup('fortaleza');
    const stone = mat(0xbfc7d2, { roughness: 0.82 });
    const stoneDark = mat(0x6b7482, { roughness: 0.88 });
    const roofRed = mat(0x9b2226, { roughness: 0.68 });
    const roofGold = mat(0xd4a428, { metalness: 0.55, roughness: 0.35 });
    const winGlow = mat(0xffd166, { emissive: 0xff9f1c, ei: 1.0, roughness: 0.25 });

    // Base escalonada
    addMesh(g, new THREE.BoxGeometry(4.4, 1.35, 3.8), stoneDark, 0, 0.67, 0);
    addMesh(g, new THREE.BoxGeometry(3.85, 2.35, 3.25), stone, 0, 2.15, 0);
    // Grande porta iluminada virada para o sul
    addMesh(g, new THREE.BoxGeometry(1.1, 1.3, 0.28), mat(0x4b2a14), 0, 0.65, 1.9);
    addMesh(g, new THREE.BoxGeometry(1.4, 0.28, 0.4), stoneDark, 0, 1.38, 1.9);
    g.add(createTorch(-0.85, 0.9, 2.02));
    g.add(createTorch(0.85, 0.9, 2.02));

    // Torre central majestosa (Keep)
    addMesh(g, new THREE.BoxGeometry(2.1, 2.3, 1.95), stone, 0, 4.15, -0.15);
    addMesh(g, new THREE.BoxGeometry(2.38, 0.28, 2.2), stoneDark, 0, 5.26, -0.15);
    addMesh(g, new THREE.ConeGeometry(1.75, 1.85, 4), roofRed, 0, 6.22, -0.15, 0, Math.PI / 4, 0);
    addMesh(g, new THREE.OctahedronGeometry(0.24, 0), roofGold, 0, 7.22, -0.15);

    // Janelas brilhantes
    for (const wx of [-0.55, 0.55]) {
      addMesh(g, new THREE.BoxGeometry(0.28, 0.56, 0.14), winGlow, wx, 4.15, 0.84, 0, 0, 0, false, false);
      addMesh(g, new THREE.BoxGeometry(0.32, 0.62, 0.14), winGlow, wx * 2.0, 2.45, 1.62, 0, 0, 0, false, false);
    }

    // 4 torres de canto com pontas douradas
    const tur = [[-1.85, -1.55], [1.85, -1.55], [-1.85, 1.55], [1.85, 1.55]];
    for (const [tx, tz] of tur) {
      addMesh(g, new THREE.CylinderGeometry(0.68, 0.82, 4.2, 7), stone, tx, 2.1, tz);
      addMesh(g, new THREE.CylinderGeometry(0.86, 0.72, 0.26, 7), stoneDark, tx, 4.22, tz);
      addMesh(g, new THREE.ConeGeometry(0.95, 1.38, 7), roofRed, tx, 5.02, tz);
      addMesh(g, new THREE.OctahedronGeometry(0.14, 0), roofGold, tx, 5.76, tz);
    }

    // Bandeiras reais tremulando no topo
    g.add(createBanner(-1.85, 4.35, 1.55, 0xc81e1e, 1.55));
    g.add(createBanner(1.85, 4.35, 1.55, 0xc81e1e, 1.55));
    g.add(createBanner(0, 6.75, -0.15, 0x991b1b, 1.35));

    finalizeBuilding('fortaleza', g);
  }

  function buildFazenda() {
    const g = createBuildingGroup('fazenda');
    const wood = mat(0x7c502b, { roughness: 0.9 });
    const thatch = mat(0xe3b34c, { roughness: 0.9 });
    const wheat = mat(0xdeb338, { roughness: 0.95 });
    const cream = mat(0xe8dec8, { roughness: 0.86 });

    // Campos de trigo dourado + cercas
    for (let i = 0; i < 4; i++) {
      addMesh(g, new THREE.BoxGeometry(2.55, 0.16, 0.42), wheat, -0.55, 0.08, -1.35 + i * 0.62, 0, 0, 0, false, true);
    }
    addMesh(g, new THREE.BoxGeometry(2.9, 0.24, 0.1), wood, -0.55, 0.22, -1.78);
    addMesh(g, new THREE.BoxGeometry(2.9, 0.24, 0.1), wood, -0.55, 0.22, 0.98);
    addMesh(g, new THREE.BoxGeometry(0.1, 0.24, 2.86), wood, -2.0, 0.22, -0.4);

    // Celeiro pequeno
    addMesh(g, new THREE.BoxGeometry(1.75, 1.05, 1.3), mat(0xa84b36, { roughness: 0.85 }), -0.7, 0.52, 1.35);
    addMesh(g, new THREE.ConeGeometry(1.4, 0.95, 4), thatch, -0.7, 1.48, 1.35, 0, Math.PI / 4, 0);

    // Moinho medieval com pás giratórias
    const mill = new THREE.Group();
    mill.position.set(1.2, 0, -0.2);
    addMesh(mill, new THREE.CylinderGeometry(0.76, 1.15, 2.85, 7), cream, 0, 1.42, 0);
    addMesh(mill, new THREE.ConeGeometry(1.02, 1.05, 7), mat(0x7c3f24), 0, 3.32, 0);
    addMesh(mill, new THREE.BoxGeometry(0.55, 0.82, 0.2), wood, 0, 0.42, 1.0);

    const blades = new THREE.Group();
    blades.position.set(0, 2.45, 0.95);
    addMesh(blades, new THREE.CylinderGeometry(0.14, 0.14, 0.35, 6), wood, 0, 0, 0, Math.PI / 2, 0, 0);
    for (let i = 0; i < 4; i++) {
      const arm = new THREE.Group();
      arm.rotation.z = (i * Math.PI) / 2;
      addMesh(arm, new THREE.BoxGeometry(0.12, 1.85, 0.08), wood, 0, 0.95, 0.06);
      addMesh(arm, new THREE.BoxGeometry(0.52, 1.38, 0.04), mat(0xf6eed6, { roughness: 0.8, ds: true }), 0.26, 1.12, 0.1);
      blades.add(arm);
    }
    mill.add(blades);
    animated.windmillBlades = blades;
    g.add(mill);

    finalizeBuilding('fazenda', g);
  }

  function buildPedreira() {
    const g = createBuildingGroup('pedreira');
    const rock = mat(0x88919e, { roughness: 0.93 });
    const rockDark = mat(0x5b6370, { roughness: 0.95 });
    const rockLight = mat(0xb8c0cc, { roughness: 0.88 });
    const wood = mat(0x734b29, { roughness: 0.88 });

    // Bancadas escalonadas de pedra
    addMesh(g, new THREE.BoxGeometry(3.8, 0.65, 3.3), rockDark, 0.2, 0.32, -0.35);
    addMesh(g, new THREE.BoxGeometry(2.8, 0.9, 2.0), rock, 0.75, 1.0, -0.85);
    addMesh(g, new THREE.BoxGeometry(1.8, 0.85, 1.3), rockLight, 1.15, 1.78, -1.15);

    // Pilhas de blocos cortados
    for (let i = 0; i < 3; i++) {
      addMesh(g, new THREE.BoxGeometry(0.68, 0.48, 0.56), rockLight, -1.25 + (i % 2) * 0.72, 0.24 + (i > 1 ? 0.48 : 0), 0.75);
    }

    // Cabana do mestre canteiro
    addMesh(g, new THREE.BoxGeometry(1.4, 0.95, 1.15), wood, -1.05, 0.48, -0.75);
    addMesh(g, new THREE.ConeGeometry(1.18, 0.72, 4), mat(0x475569), -1.05, 1.28, -0.75, 0, Math.PI / 4, 0);

    // Guindaste de madeira animado
    const crane = new THREE.Group();
    crane.position.set(0.25, 0.65, 0.65);
    addMesh(crane, new THREE.CylinderGeometry(0.11, 0.14, 2.8, 6), wood, 0, 1.4, 0);
    const arm = new THREE.Group();
    arm.position.set(0, 2.65, 0);
    addMesh(arm, new THREE.BoxGeometry(2.15, 0.14, 0.14), wood, 0.78, 0, 0);
    addMesh(arm, new THREE.BoxGeometry(0.05, 1.35, 0.05), mat(0xd1c7b2), 1.65, -0.68, 0, 0, 0, 0, false, false);
    addMesh(arm, new THREE.BoxGeometry(0.55, 0.45, 0.5), rockLight, 1.65, -1.4, 0);
    crane.add(arm);
    animated.craneArm = arm;
    g.add(crane);

    finalizeBuilding('pedreira', g);
  }

  function buildQuartel() {
    const g = createBuildingGroup('quartel');
    const stone = mat(0x8a93a0, { roughness: 0.88 });
    const redRoof = mat(0xb22c2c, { roughness: 0.7 });
    const wood = mat(0x6b4423, { roughness: 0.88 });
    const gold = mat(0xfacc15, { metalness: 0.6, roughness: 0.35 });

    // Salão principal do Quartel
    addMesh(g, new THREE.BoxGeometry(2.9, 1.6, 2.1), stone, -0.2, 0.8, -0.45);
    addMesh(g, new THREE.ConeGeometry(2.45, 1.28, 4), redRoof, -0.2, 2.22, -0.45, 0, Math.PI / 4, 0);
    addMesh(g, new THREE.BoxGeometry(0.75, 1.0, 0.18), wood, -0.2, 0.5, 0.6);
    addMesh(g, new THREE.BoxGeometry(0.36, 0.36, 0.12), gold, -0.95, 1.05, 0.62);
    addMesh(g, new THREE.BoxGeometry(0.36, 0.36, 0.12), gold, 0.55, 1.05, 0.62);

    // Pátio de treino e boneco de madeira
    addMesh(g, new THREE.CylinderGeometry(1.35, 1.45, 0.08, 10), mat(0xa18661, { roughness: 0.96 }), 0.75, 0.04, 1.25, 0, 0, 0, false, true);
    addMesh(g, new THREE.CylinderGeometry(0.08, 0.09, 1.15, 5), wood, 1.45, 0.58, 0.75);
    addMesh(g, new THREE.BoxGeometry(0.7, 0.12, 0.12), wood, 1.45, 0.88, 0.75);
    g.add(createBanner(-1.5, 0, 0.8, 0xdc2626, 2.1));

    // 2 guardas low-poly patrulhando o pátio
    const makeGuard = (x0, x1, zPos, phase) => {
      const soldier = new THREE.Group();
      soldier.userData.isDecorativeGuard = true; // visual decorativo: não participa do picking de prédios
      soldier.scale.setScalar(0.84); // altura proporcional aos demais elementos humanos do pátio
      soldier.position.set(x0, 0.06, zPos);
      // Corpo + túnica + cabeça + elmo + escudo + lança
      addMesh(soldier, new THREE.CylinderGeometry(0.16, 0.22, 0.52, 6), mat(0x991b1b), 0, 0.44, 0);
      addMesh(soldier, new THREE.SphereGeometry(0.15, 6, 5), mat(0xf3d1b0), 0, 0.82, 0);
      addMesh(soldier, new THREE.ConeGeometry(0.17, 0.24, 6), mat(0xcbd5e1, { metalness: 0.6, roughness: 0.35 }), 0, 0.98, 0);
      addMesh(soldier, new THREE.BoxGeometry(0.24, 0.34, 0.06), mat(0xfacc15, { metalness: 0.5, roughness: 0.35 }), 0.18, 0.48, 0.14);
      addMesh(soldier, new THREE.CylinderGeometry(0.025, 0.025, 1.05, 4), mat(0x6b4423), -0.2, 0.62, 0.08);
      addMesh(soldier, new THREE.ConeGeometry(0.06, 0.2, 4), mat(0xe2e8f0, { metalness: 0.75, roughness: 0.25 }), -0.2, 1.18, 0.08);
      g.add(soldier);
      // Limites locais do pátio do Quartel: nunca alcançar a muralha ou os corredores laterais.
      x0 = clamp(x0, -1.05, 1.35);
      x1 = clamp(x1, -1.05, 1.35);
      zPos = clamp(zPos, 0.85, 1.6);
      soldier.position.set(x0, 0.06, zPos);
      const direction = x1 >= x0 ? 1 : -1;
      soldier.scale.x = direction * 0.84;
      animated.guards.push({ mesh: soldier, x0, x1, z: zPos, phase, speed: 0.34 + Math.random() * 0.08, targetX: x1, direction, baseScale: 0.84, pause: 0.8 + Math.random() * 1.2 });
    };
    makeGuard(-0.95, 1.25, 1.45, 0.0);
    makeGuard(1.15, -0.75, 1.05, 2.4);

    finalizeBuilding('quartel', g);
  }

  // Herói low-poly visível no modo Cidadela 3D: rota no corredor central sem cruzar footprints de prédios.
  function buildHeroPatrol() {
    const hero = new THREE.Group();
    hero.userData.isDecorativeHero = true; // não é alvo do raycaster de construções
    const armor = mat(0x1d4ed8, { roughness: 0.68, metalness: 0.12 });
    const armorLight = mat(0x60a5fa, { roughness: 0.52, metalness: 0.2 });
    const gold = mat(0xfacc15, { roughness: 0.32, metalness: 0.62 });
    const skin = mat(0xf3d1b0, { roughness: 0.9 });
    const cape = mat(0x991b1b, { roughness: 0.86 });
    const steel = mat(0xcbd5e1, { roughness: 0.3, metalness: 0.72 });
    const boots = mat(0x334155, { roughness: 0.82 });
    // Base local em y=0.06: botas e pernas explícitas mantêm a sola alinhada ao terreno.
    addMesh(hero, new THREE.BoxGeometry(0.18, 0.12, 0.24), boots, -0.09, 0.07, 0.03);
    addMesh(hero, new THREE.BoxGeometry(0.18, 0.12, 0.24), boots, 0.09, 0.07, 0.03);
    addMesh(hero, new THREE.CylinderGeometry(0.075, 0.085, 0.32, 5), armorLight, -0.09, 0.22, 0);
    addMesh(hero, new THREE.CylinderGeometry(0.075, 0.085, 0.32, 5), armorLight, 0.09, 0.22, 0);
    addMesh(hero, new THREE.CylinderGeometry(0.16, 0.22, 0.5, 6), armor, 0, 0.48, 0);
    addMesh(hero, new THREE.BoxGeometry(0.32, 0.12, 0.25), gold, 0, 0.7, 0.02);
    addMesh(hero, new THREE.SphereGeometry(0.15, 7, 6), skin, 0, 0.83, 0);
    addMesh(hero, new THREE.ConeGeometry(0.18, 0.25, 6), steel, 0, 1.03, 0);
    addMesh(hero, new THREE.ConeGeometry(0.055, 0.22, 4), gold, 0, 1.23, 0);
    addMesh(hero, new THREE.BoxGeometry(0.12, 0.43, 0.07), cape, -0.2, 0.47, -0.12);
    addMesh(hero, new THREE.BoxGeometry(0.22, 0.32, 0.07), gold, 0.22, 0.48, 0.16);
    addMesh(hero, new THREE.BoxGeometry(0.07, 0.58, 0.07), steel, 0.36, 0.55, 0.04);
    addMesh(hero, new THREE.ConeGeometry(0.055, 0.18, 4), steel, 0.36, 0.91, 0.04);
    hero.scale.setScalar(0.88);
    hero.position.set(-1.55, 0.06, 1.1);
    scene.add(hero);
    animated.hero = {
      mesh: hero,
      waypoints: [
        { x: -1.55, z: 1.1 }, { x: 1.55, z: 1.1 },
        { x: 1.55, z: 3.35 }, { x: -1.55, z: 3.35 }
      ],
      waypointIndex: 1,
      speed: 0.68 + Math.random() * 0.28,
      pause: 0.7 + Math.random() * 1.1,
      phase: Math.random() * Math.PI * 2,
      direction: 1,
      baseScale: 0.88
    };
  }

  function buildAcademia() {
    const g = createBuildingGroup('academia');
    const marble = mat(0xe2e8f0, { roughness: 0.72 });
    const slate = mat(0x64748b, { roughness: 0.85 });
    const domeBlue = mat(0x1e6091, { roughness: 0.48, metalness: 0.28 });
    const gold = mat(0xfbbf24, { metalness: 0.75, roughness: 0.28 });

    // Base e salão com colunas
    addMesh(g, new THREE.BoxGeometry(3.0, 0.35, 2.6), slate, 0, 0.18, 0);
    addMesh(g, new THREE.BoxGeometry(2.55, 1.65, 2.15), marble, 0, 1.12, 0);
    for (const px of [-0.95, -0.32, 0.32, 0.95]) {
      addMesh(g, new THREE.CylinderGeometry(0.11, 0.12, 1.55, 6), marble, px, 1.1, 1.12);
    }
    addMesh(g, new THREE.CylinderGeometry(1.15, 1.28, 0.5, 10), slate, 0, 2.18, 0);
    addMesh(g, new THREE.SphereGeometry(1.12, 10, 7, 0, Math.PI * 2, 0, Math.PI / 2), domeBlue, 0, 2.42, 0);

    // Torre do astrolábio dourado animado
    addMesh(g, new THREE.CylinderGeometry(0.45, 0.52, 1.6, 8), marble, 1.05, 1.8, -0.72);
    addMesh(g, new THREE.ConeGeometry(0.62, 0.8, 8), domeBlue, 1.05, 2.92, -0.72);

    const astro1 = addMesh(
      g, new THREE.TorusGeometry(0.55, 0.055, 5, 14), gold, 0, 3.85, 0, Math.PI / 4, 0, 0
    );
    const astro2 = addMesh(
      g, new THREE.TorusGeometry(0.38, 0.045, 5, 12), mat(0x93c5fd, { emissive: 0x3b82f6, ei: 0.6 }), 0, 3.85, 0, 0, Math.PI / 3, 0
    );
    animated.astrolabe.push({ mesh: astro1, rx: 0.65, ry: 0.9 });
    animated.astrolabe.push({ mesh: astro2, rx: -0.95, ry: 1.25 });

    finalizeBuilding('academia', g);
  }

  function buildSerraria() {
    const g = createBuildingGroup('serraria');
    const wood = mat(0x7c4a24, { roughness: 0.9 });
    const logMat = mat(0x5c361a, { roughness: 0.92 });
    const cutMat = mat(0xe6c38d, { roughness: 0.85 });
    const roofGreen = mat(0x2f5e42, { roughness: 0.8 });

    // Galpão principal da serraria
    addMesh(g, new THREE.BoxGeometry(2.6, 1.3, 1.75), wood, -0.35, 0.65, -0.35);
    addMesh(g, new THREE.ConeGeometry(2.15, 1.05, 4), roofGreen, -0.35, 1.8, -0.35, 0, Math.PI / 4, 0);

    // Pilhas de toras
    for (let row = 0; row < 2; row++) {
      for (let col = 0; col < 3 - row; col++) {
        const log = addMesh(g, new THREE.CylinderGeometry(0.22, 0.22, 1.45, 6), logMat, 0.72 + col * 0.44 + row * 0.22, 0.22 + row * 0.36, 0.9, Math.PI / 2, 0, 0);
        addMesh(log, new THREE.CylinderGeometry(0.18, 0.18, 0.04, 6), cutMat, 0, 0.73, 0, 0, 0, 0, false, false);
      }
    }

    // Tocos cortados
    addMesh(g, new THREE.CylinderGeometry(0.25, 0.32, 0.34, 6), logMat, -1.35, 0.17, 1.15);
    addMesh(g, new THREE.CylinderGeometry(0.22, 0.22, 0.05, 6), cutMat, -1.35, 0.34, 1.15, 0, 0, 0, false, false);

    // Serra circular giratória na lateral
    const sawWheel = new THREE.Group();
    sawWheel.position.set(1.06, 0.9, -0.35);
    addMesh(sawWheel, new THREE.CylinderGeometry(0.72, 0.72, 0.08, 12), mat(0xcbd5e1, { metalness: 0.75, roughness: 0.28 }), 0, 0, 0, 0, 0, Math.PI / 2);
    addMesh(sawWheel, new THREE.BoxGeometry(0.14, 1.25, 0.14), wood, 0, 0, 0);
    addMesh(sawWheel, new THREE.BoxGeometry(0.14, 0.14, 1.25), wood, 0, 0, 0);
    animated.sawWheel = sawWheel;
    g.add(sawWheel);

    finalizeBuilding('serraria', g);
  }

  function buildForja() {
    const g = createBuildingGroup('forja');
    const stone = mat(0x565f6b, { roughness: 0.9 });
    const brick = mat(0x7a342a, { roughness: 0.92 });
    const slate = mat(0x28313e, { roughness: 0.78 });
    const ember = mat(0xff7b00, { emissive: 0xff4500, ei: 1.5, roughness: 0.25 });

    // Corpo da forja + telhado escuro
    addMesh(g, new THREE.BoxGeometry(2.45, 1.45, 1.95), stone, -0.15, 0.72, 0);
    addMesh(g, new THREE.ConeGeometry(2.05, 1.05, 4), slate, -0.15, 1.95, 0, 0, Math.PI / 4, 0);

    // Chaminé de tijolos
    addMesh(g, new THREE.BoxGeometry(0.72, 2.65, 0.72), brick, 0.72, 1.85, -0.52);
    addMesh(g, new THREE.BoxGeometry(0.9, 0.24, 0.9), stone, 0.72, 3.22, -0.52);

    // Boca da fornalha brilhante e pulsante
    const furnace = addMesh(g, new THREE.BoxGeometry(0.86, 0.72, 0.22), ember, -0.35, 0.5, 0.94, 0, 0, 0, false, false);
    const lavaPool = addMesh(g, new THREE.CylinderGeometry(0.42, 0.48, 0.08, 7), ember, 0.92, 0.06, 0.85, 0, 0, 0, false, false);
    animated.forgeGlows.push(furnace.material, lavaPool.material);

    // Bigorna no pátio
    addMesh(g, new THREE.BoxGeometry(0.56, 0.22, 0.28), mat(0x2a3038, { metalness: 0.75, roughness: 0.35 }), -1.15, 0.42, 1.12);
    addMesh(g, new THREE.BoxGeometry(0.32, 0.3, 0.22), mat(0x374151, { metalness: 0.65, roughness: 0.4 }), -1.15, 0.16, 1.12);

    // Luz quente local (barata, sem shadow map)
    if (typeof THREE.PointLight === 'function') {
      const pLight = new THREE.PointLight(0xff7722, 1.1, 6.5);
      pLight.position.set(0, 1.25, 1.45);
      g.add(pLight);
      animated.forgeLight = pLight;
    }

    // Fumaça 3D low-poly subindo da chaminé
    const puffGeo = new THREE.DodecahedronGeometry(0.28, 0);
    for (let i = 0; i < 6; i++) {
      const pMat = new THREE.MeshStandardMaterial({
        color: 0xd1d5db, flatShading: true, roughness: 1, transparent: true, opacity: 0.62
      });
      const puff = new THREE.Mesh(puffGeo, pMat);
      puff.userData.noShadow = true;
      puff.position.set(0.72, 3.45 + i * 0.45, -0.52);
      g.add(puff);
      animated.smokePuffs.push({ mesh: puff, t: i / 6, baseX: 0.72, baseY: 3.4, baseZ: -0.52 });
    }

    finalizeBuilding('forja', g);
  }

  function buildMoeda() {
    const g = createBuildingGroup('moeda');
    const cream = mat(0xf3ebd8, { roughness: 0.72 });
    const gold = mat(0xfacc15, { metalness: 0.78, roughness: 0.24 });
    const bronze = mat(0xa16207, { metalness: 0.55, roughness: 0.4 });

    addMesh(g, new THREE.BoxGeometry(2.65, 0.32, 2.25), bronze, 0, 0.16, 0);
    addMesh(g, new THREE.BoxGeometry(2.25, 1.55, 1.85), cream, 0, 1.08, 0);
    for (const px of [-0.75, 0.75]) {
      addMesh(g, new THREE.CylinderGeometry(0.14, 0.16, 1.52, 6), gold, px, 1.08, 0.98);
    }
    addMesh(g, new THREE.CylinderGeometry(0.95, 1.15, 0.42, 8), bronze, 0, 2.04, 0);
    addMesh(g, new THREE.SphereGeometry(0.92, 9, 7, 0, Math.PI * 2, 0, Math.PI / 2), gold, 0, 2.24, 0);

    // Cofre & montes de moedas douradas
    addMesh(g, new THREE.BoxGeometry(0.66, 0.95, 0.18), mat(0x3f2d14, { metalness: 0.5, roughness: 0.4 }), 0, 0.76, 0.96);
    addMesh(g, new THREE.CylinderGeometry(0.32, 0.46, 0.28, 7), gold, -1.15, 0.16, 1.15);
    addMesh(g, new THREE.CylinderGeometry(0.24, 0.34, 0.22, 7), gold, 1.12, 0.13, 1.15);

    // Coroa dourada girando suavemente acima da cúpula
    const crown = new THREE.Group();
    crown.position.set(0, 3.52, 0);
    addMesh(crown, new THREE.TorusGeometry(0.36, 0.08, 5, 10), gold, 0, 0, 0, Math.PI / 2, 0, 0);
    for (let i = 0; i < 4; i++) {
      const a = (i * Math.PI) / 2;
      addMesh(crown, new THREE.ConeGeometry(0.11, 0.32, 4), gold, Math.cos(a) * 0.34, 0.18, Math.sin(a) * 0.34);
    }
    animated.crown = crown;
    g.add(crown);

    finalizeBuilding('moeda', g);
  }

  function buildMina() {
    const g = createBuildingGroup('mina');
    const rock = mat(0x525a66, { roughness: 0.94 });
    const rockDark = mat(0x333a44, { roughness: 0.96 });
    const wood = mat(0x6b4423, { roughness: 0.88 });
    const iron = mat(0x94a3b8, { metalness: 0.65, roughness: 0.38 });

    // Morrinho rochoso com entrada da galeria
    addMesh(g, new THREE.DodecahedronGeometry(1.75, 0), rock, 0.25, 1.05, -0.55);
    addMesh(g, new THREE.DodecahedronGeometry(1.25, 0), rockDark, -0.75, 0.72, -0.68);
    addMesh(g, new THREE.DodecahedronGeometry(1.05, 0), rock, 1.25, 0.65, -0.15);

    // Portal de madeira e boca escura do túnel
    addMesh(g, new THREE.BoxGeometry(1.1, 1.25, 0.75), mat(0x111827), -0.05, 0.62, 0.68);
    addMesh(g, new THREE.BoxGeometry(0.22, 1.4, 0.24), wood, -0.68, 0.7, 0.96);
    addMesh(g, new THREE.BoxGeometry(0.22, 1.4, 0.24), wood, 0.58, 0.7, 0.96);
    addMesh(g, new THREE.BoxGeometry(1.62, 0.24, 0.34), wood, -0.05, 1.42, 0.96);
    g.add(createTorch(-0.88, 0.4, 1.12));

    // Trilhos e vagoneta de ferro em movimento suave
    addMesh(g, new THREE.BoxGeometry(0.08, 0.06, 2.25), iron, -0.35, 0.05, 1.55);
    addMesh(g, new THREE.BoxGeometry(0.08, 0.06, 2.25), iron, 0.25, 0.05, 1.55);
    const cart = new THREE.Group();
    cart.position.set(-0.05, 0.32, 1.55);
    addMesh(cart, new THREE.BoxGeometry(0.68, 0.38, 0.85), mat(0x374151, { metalness: 0.55, roughness: 0.45 }), 0, 0, 0);
    addMesh(cart, new THREE.DodecahedronGeometry(0.28, 0), iron, 0, 0.22, 0);
    addMesh(cart, new THREE.CylinderGeometry(0.11, 0.11, 0.74, 6), mat(0x1e293b), 0, -0.18, 0.25, 0, 0, Math.PI / 2);
    addMesh(cart, new THREE.CylinderGeometry(0.11, 0.11, 0.74, 6), mat(0x1e293b), 0, -0.18, -0.25, 0, 0, Math.PI / 2);
    animated.mineCart = cart;
    g.add(cart);

    finalizeBuilding('mina', g);
  }

  // ===== Árvores Low-Poly, Rochas, Nuvens e Pássaros =====
  function buildNature() {
    const rand = seededRand(4207);
    const trunkGeo = new THREE.CylinderGeometry(0.14, 0.22, 0.9, 5);
    const pine1Geo = new THREE.ConeGeometry(0.95, 1.55, 6);
    const pine2Geo = new THREE.ConeGeometry(0.7, 1.35, 6);
    const oakGeo = new THREE.DodecahedronGeometry(0.9, 0);
    const rockGeo = new THREE.DodecahedronGeometry(0.65, 0);

    const trunkMat = mat(0x5c3c24, { roughness: 0.95 });
    const leafMats = [
      mat(0x2d6a3e, { roughness: 0.9 }),
      mat(0x3a7d44, { roughness: 0.88 }),
      mat(0x255936, { roughness: 0.92 })
    ];
    const rockMat = mat(0x6b7280, { roughness: 0.95 });

    const placeTree = (x, z, scale) => {
      const y = terrainHeight(x, z);
      if (y < -0.05) return;
      const t = new THREE.Group();
      t.position.set(x, y, z);
      t.scale.setScalar(scale);
      t.rotation.y = rand() * Math.PI * 2;
      addMesh(t, trunkGeo, trunkMat, 0, 0.45, 0);
      const lm = leafMats[Math.floor(rand() * leafMats.length)];
      if (rand() < 0.68) {
        addMesh(t, pine1Geo, lm, 0, 1.45, 0);
        addMesh(t, pine2Geo, lm, 0, 2.35, 0);
      } else {
        addMesh(t, oakGeo, lm, 0, 1.55, 0);
      }
      scene.add(t);
    };

    // Anel florestal ao redor da cidadela e nas margens do rio
    for (let i = 0; i < 68; i++) {
      const x = (rand() - 0.5) * 46;
      const z = (rand() - 0.5) * 46;
      const insideWall = Math.abs(x) < WALL_HALF_X + 2.2 && z > WALL_NORTH_Z - 2.0 && z < WALL_SOUTH_Z + 2.2;
      const onRiver = Math.abs(z - riverZ(x)) < 3.6;
      const onRoad = Math.abs(x) < 2.8 && z > WALL_SOUTH_Z;
      if (insideWall || onRiver || onRoad) continue;
      placeTree(x, z, 0.78 + rand() * 0.62);
    }

    // Algumas árvores decorativas perto da Serraria dentro do muro
    placeTree(-10.1, 7.6, 0.68);
    placeTree(-9.9, -2.5, 0.7);
    placeTree(10.0, -2.0, 0.72);
    placeTree(9.9, 8.2, 0.66);

    // Rochas baixas fora das muralhas
    for (let i = 0; i < 18; i++) {
      const x = (rand() - 0.5) * 42;
      const z = (rand() - 0.5) * 40;
      const insideWall = Math.abs(x) < WALL_HALF_X + 1.8 && z > WALL_NORTH_Z - 1.5 && z < WALL_SOUTH_Z + 1.8;
      if (insideWall) continue;
      const y = terrainHeight(x, z);
      const rk = addMesh(scene, rockGeo, rockMat, x, y + 0.16, z, rand(), rand(), rand());
      rk.scale.set(0.6 + rand() * 1.1, 0.5 + rand() * 0.7, 0.6 + rand() * 1.0);
    }

    // 3 nuvens low-poly leves flutuando no céu
    const cloudMat = mat(0xeff6ff, { basic: true, opacity: 0.72 });
    const puff = new THREE.DodecahedronGeometry(1.5, 0);
    for (let i = 0; i < 3; i++) {
      const cg = new THREE.Group();
      addMesh(cg, puff, cloudMat, 0, 0, 0, 0, 0, 0, false, false).scale.set(1.4, 0.55, 0.9);
      addMesh(cg, puff, cloudMat, -1.4, -0.15, 0.2, 0, 0, 0, false, false).scale.set(0.95, 0.45, 0.7);
      addMesh(cg, puff, cloudMat, 1.45, -0.1, -0.15, 0, 0, 0, false, false).scale.set(1.05, 0.48, 0.75);
      cg.position.set(-22 + i * 20, 12.2 + i * 1.1, -12 + i * 7);
      scene.add(cg);
      animated.clouds.push({ mesh: cg, spd: 0.55 + i * 0.18, y: cg.position.y, z: cg.position.z });
    }

    // 3 pássaros low-poly circulando suavemente sobre o vale
    const wingGeo = new THREE.BoxGeometry(0.45, 0.04, 0.18);
    const birdMat = mat(0x1e293b, { basic: true });
    for (let i = 0; i < 3; i++) {
      const bg = new THREE.Group();
      const lw = addMesh(bg, wingGeo, birdMat, -0.22, 0, 0, 0, 0, 0, false, false);
      const rw = addMesh(bg, wingGeo, birdMat, 0.22, 0, 0, 0, 0, 0, false, false);
      scene.add(bg);
      animated.birds.push({
        group: bg, lw, rw,
        angle: i * 2.1, radius: 7.5 + i * 2.6, height: 8.6 + i * 0.85,
        speed: 0.28 + i * 0.04, flap: i * 1.8
      });
    }

    // Partículas douradas sutis flutuando perto da Fortaleza
    const dustGeo = new THREE.OctahedronGeometry(0.11, 0);
    const dustMat = mat(0xfef08a, { basic: true, opacity: 0.65 });
    for (let i = 0; i < 12; i++) {
      const d = new THREE.Mesh(dustGeo, dustMat);
      d.userData.noShadow = true;
      const rx = (rand() - 0.5) * 18;
      const rz = (rand() - 0.5) * 16;
      const ry = 2.0 + rand() * 5.0;
      d.position.set(rx, ry, rz);
      scene.add(d);
      animated.dustMotes.push({ mesh: d, bx: rx, by: ry, bz: rz, phase: rand() * 6.28, spd: 0.6 + rand() * 0.6 });
    }
  }

  // ===== Iluminação Medieval Dourada com Sombras Suaves =====
  function buildLights() {
    const hemi = new THREE.HemisphereLight(0xa5cdfa, 0x3b4e2f, 0.78);
    scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffe9c2, 1.38);
    sun.position.set(17, 29, 15);
    sun.castShadow = true;
    if (sun.shadow) {
      sun.shadow.mapSize.width = 1024;
      sun.shadow.mapSize.height = 1024;
      sun.shadow.camera.near = 6;
      sun.shadow.camera.far = 68;
      sun.shadow.camera.left = -20;
      sun.shadow.camera.right = 20;
      sun.shadow.camera.top = 20;
      sun.shadow.camera.bottom = -20;
      sun.shadow.bias = -0.0008;
      if ('normalBias' in sun.shadow) sun.shadow.normalBias = 0.03;
    }
    scene.add(sun);

    const fill = new THREE.DirectionalLight(0x7aa7e8, 0.36);
    fill.position.set(-16, 13, -14);
    scene.add(fill);
  }

  // ===== Rótulos flutuantes sincronizados com game.js (.map-pin) =====
  function buildLabels() {
    labelsEl.innerHTML = '';
    for (let i = 0; i < BUILDING_IDS.length; i++) {
      const id = BUILDING_IDS[i];
      const meta = BUILDING_META[id];
      const wrap = document.createElement('div');
      wrap.className = 'ts-c3d-anchor';
      wrap.dataset.building = id;
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'ts-c3d-label' + (meta.royal ? ' royal' : '');
      btn.dataset.building = id;
      btn.innerHTML = '<span class="ts-c3d-name">' + meta.label + '</span><span class="ts-c3d-lv">1</span>';
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        triggerOriginalBuildingClick(id);
      });
      wrap.appendChild(btn);
      labelsEl.appendChild(wrap);
      labelNodes[id] = { wrap, btn };
      labelAnchors[id] = new THREE.Vector3(meta.x, meta.y + meta.anchorY, meta.z);
      labelLastXY[id] = { x: -9999, y: -9999, vis: false };
    }
    syncLevelsFromDom();
  }

  function syncLevelsFromDom() {
    if (!mapEl) return;
    for (let i = 0; i < BUILDING_IDS.length; i++) {
      const id = BUILDING_IDS[i];
      const pin = mapEl.querySelector('.map-pin[data-building="' + id + '"]');
      const node = labelNodes[id];
      if (!pin || !node) continue;
      const lvSpan = pin.querySelector('.pin-lv');
      const lvText = lvSpan ? lvSpan.textContent.trim() : '1';
      const upgrading = pin.classList.contains('is-upgrading');

      if (buildingLevel[id] !== lvText) {
        buildingLevel[id] = lvText;
        const targetLv = node.btn.querySelector('.ts-c3d-lv');
        if (targetLv) targetLv.textContent = lvText || '1';
      }
      if (buildingUpgrading[id] !== upgrading) {
        buildingUpgrading[id] = upgrading;
        node.btn.classList.toggle('upgrading', upgrading);
        if (upgradeRings[id]) upgradeRings[id].visible = upgrading;
      }
    }
  }

  function triggerOriginalBuildingClick(id) {
    if (!mapEl || !id) return;
    const pin = mapEl.querySelector('.map-pin[data-building="' + id + '"]');
    if (pin && typeof pin.click === 'function') {
      pin.click();
    }
  }

  function updateLabelsProjection() {
    if (!camera || !width || !height || !projVec) return;
    for (let i = 0; i < BUILDING_IDS.length; i++) {
      const id = BUILDING_IDS[i];
      const node = labelNodes[id];
      const anchor = labelAnchors[id];
      if (!node || !anchor) continue;

      projVec.copy(anchor).project(camera);
      const vis = projVec.z >= -1 && projVec.z <= 1;
      const px = clamp((projVec.x * 0.5 + 0.5) * width, 34, Math.max(34, width - 34));
      const py = clamp((-projVec.y * 0.5 + 0.5) * height, 42, Math.max(42, height - 10));
      const last = labelLastXY[id];

      if (last.vis !== vis) {
        node.wrap.style.visibility = vis ? 'visible' : 'hidden';
        last.vis = vis;
      }
      if (vis && (Math.abs(px - last.x) >= 0.35 || Math.abs(py - last.y) >= 0.35)) {
        node.wrap.style.transform = 'translate3d(' + px.toFixed(1) + 'px,' + py.toFixed(1) + 'px,0) translate(-50%,-100%)';
        last.x = px;
        last.y = py;
      }
    }
  }

  // ===== Câmera Isométrica + Raycaster =====
  function applyCamera() {
    if (!camera) return;
    const sinPhi = Math.sin(cam.phi);
    const x = cam.tx + cam.dist * sinPhi * Math.sin(cam.theta);
    const y = cam.ty + cam.dist * Math.cos(cam.phi);
    const z = cam.tz + cam.dist * sinPhi * Math.cos(cam.theta);
    camera.position.set(x, y, z);
    camera.lookAt(cam.tx, cam.ty, cam.tz);
  }

  function centerCamera() {
    cam.targetTheta = CAM_HOME.theta;
    cam.targetPhi = CAM_HOME.phi;
    cam.targetDist = CAM_HOME.dist;
    cam.targetTx = CAM_HOME.tx;
    cam.targetTy = CAM_HOME.ty;
    cam.targetTz = CAM_HOME.tz;
    cam.velTheta = 0;
    cam.velPhi = 0;
  }

  function zoomBy(delta) {
    cam.targetDist = clamp(cam.targetDist + delta, 17, 50);
  }

  function performRaycast(clientX, clientY) {
    if (!canvasEl || !camera || !raycaster || !ndcVec) return null;
    const rect = canvasEl.getBoundingClientRect();
    if (!rect || rect.width < 10 || rect.height < 10) return null;
    ndcVec.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndcVec.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndcVec, camera);
    const hits = raycaster.intersectObjects(pickTargets, true);
    for (let i = 0; i < hits.length; i++) {
      let cur = hits[i].object;
      let decorativeGuard = false;
      // Guardas são sprites 3D decorativos: ignorar o mesh e todos os seus ancestrais na seleção.
      while (cur) {
        if (cur.userData && (cur.userData.isDecorativeGuard || cur.userData.isDecorativeHero)) decorativeGuard = true;
        cur = cur.parent;
      }
      if (decorativeGuard) continue;
      cur = hits[i].object;
      while (cur) {
        if (cur.userData && cur.userData.buildingId) return cur.userData.buildingId;
        cur = cur.parent;
      }
    }
    return null;
  }

  function attachControls() {
    canvasEl.addEventListener('pointerdown', (e) => {
      if (e.button !== undefined && e.button !== 0 && e.pointerType === 'mouse') return;
      try { canvasEl.setPointerCapture(e.pointerId); } catch (_) {}
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1) {
        dragMoved = 0;
        hadPinch = false;
        lastSingleX = e.clientX;
        lastSingleY = e.clientY;
        cam.velTheta = 0;
        cam.velPhi = 0;
      } else if (pointers.size === 2) {
        hadPinch = true;
        const pts = Array.from(pointers.values());
        pinchStartDist = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
        pinchStartCamDist = cam.targetDist;
      }
    });

    canvasEl.addEventListener('pointermove', (e) => {
      if (!pointers.has(e.pointerId)) return;
      pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pointers.size === 1 && !hadPinch) {
        const dx = e.clientX - lastSingleX;
        const dy = e.clientY - lastSingleY;
        lastSingleX = e.clientX;
        lastSingleY = e.clientY;
        dragMoved += Math.hypot(dx, dy);
        const dtYaw = -dx * 0.0072;
        const dtPitch = -dy * 0.0052;
        cam.targetTheta += dtYaw;
        cam.targetPhi = clamp(cam.targetPhi + dtPitch, 0.56, 1.12);
        cam.velTheta = dtYaw * 0.55;
        cam.velPhi = dtPitch * 0.35;
      } else if (pointers.size === 2) {
        const pts = Array.from(pointers.values());
        const d = Math.hypot(pts[1].x - pts[0].x, pts[1].y - pts[0].y) || 1;
        cam.targetDist = clamp(pinchStartCamDist * (pinchStartDist / d), 17, 50);
      }
    });

    const onEnd = (e) => {
      const wasTracked = pointers.has(e.pointerId);
      pointers.delete(e.pointerId);
      try { canvasEl.releasePointerCapture(e.pointerId); } catch (_) {}
      if (wasTracked && pointers.size === 0 && !hadPinch && dragMoved < 10) {
        const hitId = performRaycast(e.clientX, e.clientY);
        if (hitId) triggerOriginalBuildingClick(hitId);
      }
    };
    canvasEl.addEventListener('pointerup', onEnd);
    canvasEl.addEventListener('pointercancel', onEnd);

    canvasEl.addEventListener('wheel', (e) => {
      e.preventDefault();
      zoomBy(Math.sign(e.deltaY) * 2.4);
    }, { passive: false });
  }

  // ===== Atualização de Animações a 60 FPS =====
  function stepAnimations(dt) {
    simTime += dt;

    // Câmera suave + inércia leve após soltar o dedo
    if (pointers.size === 0) {
      cam.targetTheta += cam.velTheta;
      cam.targetPhi = clamp(cam.targetPhi + cam.velPhi, 0.56, 1.12);
      const damp = Math.pow(0.88, dt * 60);
      cam.velTheta *= damp;
      cam.velPhi *= damp;
    }
    const lerpK = 1 - Math.pow(0.001, dt);
    cam.theta += (cam.targetTheta - cam.theta) * lerpK;
    cam.phi += (cam.targetPhi - cam.phi) * lerpK;
    cam.dist += (cam.targetDist - cam.dist) * lerpK;
    cam.tx += (cam.targetTx - cam.tx) * lerpK;
    cam.ty += (cam.targetTy - cam.ty) * lerpK;
    cam.tz += (cam.targetTz - cam.tz) * lerpK;
    applyCamera();

    // Bandeiras tremulando
    for (let i = 0; i < animated.banners.length; i++) {
      const b = animated.banners[i];
      b.pivot.rotation.y = Math.sin(simTime * 3.8 + b.phase) * 0.24 + 0.14;
      b.flag.rotation.x = Math.sin(simTime * 5.2 + b.phase) * 0.08;
    }

    // Moinho da Fazenda
    if (animated.windmillBlades) {
      animated.windmillBlades.rotation.z -= dt * 0.95;
    }

    // Serra circular da Serraria
    if (animated.sawWheel) {
      animated.sawWheel.rotation.x += dt * 3.2;
    }

    // Guindaste da Pedreira
    if (animated.craneArm) {
      animated.craneArm.rotation.y = Math.sin(simTime * 0.72) * 0.42;
    }

    // Astrolábio da Academia
    for (let i = 0; i < animated.astrolabe.length; i++) {
      const a = animated.astrolabe[i];
      a.mesh.rotation.x += dt * a.rx;
      a.mesh.rotation.y += dt * a.ry;
    }

    // Coroa dourada da Casa da Moeda
    if (animated.crown) {
      animated.crown.rotation.y += dt * 1.15;
      animated.crown.position.y = 3.52 + Math.sin(simTime * 2.2) * 0.14;
    }

    // Vagoneta da Mina
    if (animated.mineCart) {
      animated.mineCart.position.z = 1.48 + Math.sin(simTime * 0.95) * 0.56;
    }

    // Carroça: deslocamento linear lento, pausa curta nas pontas e espelhamento ao voltar.
    if (animated.caravan) {
      const c = animated.caravan;
      if (c.pause > 0) {
        c.pause = Math.max(0, c.pause - dt);
      } else {
        const target = c.waypoints[c.waypointIndex];
        const dx = target.x - c.mesh.position.x;
        const dz = target.z - c.mesh.position.z;
        const dist = Math.hypot(dx, dz);
        const step = c.speed * dt;
        if (dist <= step + 0.001) {
          c.mesh.position.set(target.x, 0.82, target.z);
          c.waypointIndex = (c.waypointIndex + 1) % c.waypoints.length;
          c.pause = 1.25;
        } else if (dist > 0.001) {
          c.mesh.position.x += (dx / dist) * step;
          c.mesh.position.z += (dz / dist) * step;
          c.direction = dx > 0 ? 1 : -1;
          c.mesh.scale.x = c.direction > 0 ? -c.baseScaleX : c.baseScaleX;
        }
      }
    }

    // Herói percorre a faixa interna livre entre Fortaleza, Quartéis, Academia e edifícios de produção.
    if (animated.hero) {
      const h = animated.hero;
      const target = h.waypoints[h.waypointIndex];
      if (h.pause > 0) {
        h.pause = Math.max(0, h.pause - dt);
      } else {
        const dx = target.x - h.mesh.position.x;
        const dz = target.z - h.mesh.position.z;
        const dist = Math.hypot(dx, dz);
        const step = Math.max(0, h.speed * dt);
        if (dist <= step + 0.001) {
          h.mesh.position.x = target.x;
          h.mesh.position.z = target.z;
          h.waypointIndex = (h.waypointIndex + 1) % h.waypoints.length;
          h.speed = 0.62 + Math.random() * 0.34;
          h.pause = 0.65 + Math.random() * 1.35;
        } else if (dist > 0.001) {
          h.mesh.position.x += (dx / dist) * step;
          h.mesh.position.z += (dz / dist) * step;
          h.direction = dx >= 0 ? 1 : -1;
          h.mesh.rotation.y = Math.atan2(dx, dz);
        }
      }
      h.mesh.position.y = 0.06 + Math.abs(Math.sin(simTime * 7.1 + h.phase)) * (h.pause > 0 ? 0.025 : 0.055);
      // Face espelhada conforme direção horizontal, sem distorcer altura/largura do modelo.
      h.mesh.scale.x = h.direction >= 0 ? h.baseScale : -h.baseScale;
    }

    // Guardas: passos lineares muito lentos; aguardam 6–10s antes de espelhar e voltar.
    // Permanecem nas duas faixas de terra seca do pátio do Quartel, longe da muralha e da água.
    for (let i = 0; i < animated.guards.length; i++) {
      const gr = animated.guards[i];
      if (gr.pause > 0) {
        gr.pause = Math.max(0, gr.pause - dt);
        if (gr.pause === 0) {
          gr.direction = Math.sign(gr.targetX - gr.mesh.position.x) || gr.direction;
          gr.mesh.scale.x = gr.direction * gr.baseScale;
        }
      } else {
        const dx = gr.targetX - gr.mesh.position.x;
        const step = Math.max(0, gr.speed * dt);
        if (Math.abs(dx) <= step + 0.001) {
          gr.mesh.position.x = gr.targetX;
          gr.targetX = Math.abs(gr.targetX - gr.x0) < 0.001 ? gr.x1 : gr.x0;
          gr.pause = 0.8 + Math.random() * 1.2;
        } else {
          gr.mesh.position.x += Math.sign(dx) * step;
        }
      }
      // Mesmo durante a pausa, a oscilação sutil mantém o guarda visualmente vivo.
      gr.mesh.position.x = clamp(gr.mesh.position.x, Math.min(gr.x0, gr.x1), Math.max(gr.x0, gr.x1));
      gr.mesh.position.z = gr.z;
      gr.mesh.position.y = 0.06 + Math.abs(Math.sin(simTime * 7.2 + gr.phase)) * (gr.pause > 0 ? 0.018 : 0.045);
      gr.mesh.scale.y = gr.baseScale * (1 + Math.sin(simTime * 1.15 + gr.phase) * 0.006);
      gr.mesh.scale.z = gr.baseScale;
      gr.mesh.rotation.y = 0;
    }

    // Brilho pulsante da Forja + tochas
    const pulse = 1.15 + Math.sin(simTime * 4.8) * 0.35;
    for (let i = 0; i < animated.forgeGlows.length; i++) {
      animated.forgeGlows[i].emissiveIntensity = pulse;
    }
    if (animated.forgeLight) animated.forgeLight.intensity = 0.95 + Math.sin(simTime * 5.3) * 0.25;
    for (let i = 0; i < animated.torchFlames.length; i++) {
      const tf = animated.torchFlames[i];
      const s = 0.85 + Math.sin(simTime * 11 + tf.phase) * 0.22;
      tf.mesh.scale.set(s, s * 1.18, s);
      tf.mesh.position.y = tf.baseY + Math.sin(simTime * 9 + tf.phase) * 0.03;
    }

    // Fumaça subindo da chaminé da Forja
    for (let i = 0; i < animated.smokePuffs.length; i++) {
      const sp = animated.smokePuffs[i];
      sp.t = (sp.t + dt * 0.34) % 1;
      sp.mesh.position.set(
        sp.baseX + Math.sin(simTime * 1.5 + i) * 0.16 + sp.t * 0.72,
        sp.baseY + sp.t * 2.5,
        sp.baseZ - sp.t * 0.28
      );
      const sc = 0.55 + sp.t * 1.35;
      sp.mesh.scale.setScalar(sc);
      sp.mesh.material.opacity = (1 - sp.t) * 0.56;
    }

    // Anel dourado pulsante nos prédios em obra
    for (let i = 0; i < BUILDING_IDS.length; i++) {
      const id = BUILDING_IDS[i];
      const ring = upgradeRings[id];
      if (ring && ring.visible) {
        const sc = 1 + Math.sin(simTime * 5.2) * 0.07;
        ring.scale.set(sc, sc, 1);
        ring.material.opacity = 0.48 + Math.sin(simTime * 5.2) * 0.3;
      }
    }

    // Ondas suaves no rio azul + reflexos deslizando
    if (animated.riverGeo && animated.riverBaseY) {
      const rp = animated.riverGeo.attributes.position;
      for (let i = 0; i < rp.count; i++) {
        const rx = rp.getX(i);
        const rz = rp.getZ(i);
        rp.setY(i, animated.riverBaseY[i] + Math.sin(rx * 0.55 - simTime * 2.6 + rz * 0.4) * 0.075);
      }
      rp.needsUpdate = true;
    }
    for (let i = 0; i < animated.riverGlints.length; i++) {
      const gl = animated.riverGlints[i];
      gl.x += dt * gl.spd;
      if (gl.x > 27) gl.x = -27;
      gl.mesh.position.set(gl.x, -0.24, riverZ(gl.x) + gl.oz);
      gl.mesh.rotation.y = -Math.atan(Math.cos(gl.x * 0.145) * 1.15 * 0.145);
      gl.mesh.scale.set(gl.scale * (0.7 + Math.sin(simTime * 3.5 + i) * 0.3), 1, 1);
    }

    // Nuvens, pássaros e poeira dourada
    for (let i = 0; i < animated.clouds.length; i++) {
      const cl = animated.clouds[i];
      cl.mesh.position.x += dt * cl.spd;
      if (cl.mesh.position.x > 30) cl.mesh.position.x = -30;
    }
    for (let i = 0; i < animated.birds.length; i++) {
      const bd = animated.birds[i];
      bd.angle += dt * bd.speed;
      bd.flap += dt * 10.5;
      const bx = Math.cos(bd.angle) * bd.radius;
      const bz = Math.sin(bd.angle) * bd.radius - 1.0;
      bd.group.position.set(bx, bd.height + Math.sin(simTime * 1.4 + i) * 0.35, bz);
      bd.group.rotation.y = -bd.angle;
      const wa = Math.sin(bd.flap) * 0.58;
      bd.lw.rotation.z = wa;
      bd.rw.rotation.z = -wa;
    }
    for (let i = 0; i < animated.dustMotes.length; i++) {
      const dm = animated.dustMotes[i];
      dm.mesh.position.y = dm.by + Math.sin(simTime * dm.spd + dm.phase) * 0.45;
      dm.mesh.position.x = dm.bx + Math.cos(simTime * dm.spd * 0.7 + dm.phase) * 0.25;
      dm.mesh.rotation.y += dt * 0.8;
    }
  }

  function resizeRenderer() {
    if (!renderer || !camera || !stageEl) return;
    const rect = stageEl.getBoundingClientRect();
    const w = Math.floor(rect.width);
    const h = Math.floor(rect.height);
    if (w < 10 || h < 10) return;
    if (w === width && h === height) return;
    width = w;
    height = h;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    for (let i = 0; i < BUILDING_IDS.length; i++) {
      labelLastXY[BUILDING_IDS[i]].x = -9999;
    }
    updateLabelsProjection();
  }

  function isCitadelVisible() {
    const tab = document.getElementById('tab-citadel');
    return !!(tab && tab.classList.contains('active') && !document.hidden && !contextLost);
  }

  function frame(ts) {
    if (!running) return;
    rafId = window.requestAnimationFrame(frame);
    if (!isCitadelVisible()) {
      stopLoop();
      return;
    }
    if (!lastTime) lastTime = ts;
    const reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTime) / 1000)) * (reduceMotion ? 0.45 : 1);
    lastTime = ts;

    stepAnimations(dt);
    renderer.render(scene, camera);
    updateLabelsProjection();
  }

  function startLoop() {
    if (running || !renderer || !isCitadelVisible()) return;
    running = true;
    lastTime = 0;
    resizeRenderer();
    rafId = window.requestAnimationFrame(frame);
  }

  function stopLoop() {
    running = false;
    if (rafId) {
      window.cancelAnimationFrame(rafId);
      rafId = 0;
    }
  }

  function syncVisibility() {
    if (!renderer) return;
    if (isCitadelVisible()) {
      syncLevelsFromDom();
      resizeRenderer();
      startLoop();
    } else {
      stopLoop();
    }
  }

  function fallbackTo2D(reason, err) {
    status = reason;
    stopLoop();
    if (mapEl) mapEl.classList.remove(ACTIVE_CLS);
    if (stageEl && stageEl.parentElement) stageEl.parentElement.removeChild(stageEl);
    if (labelsEl && labelsEl.parentElement) labelsEl.parentElement.removeChild(labelsEl);
    if (controlsEl && controlsEl.parentElement) controlsEl.parentElement.removeChild(controlsEl);
    if (err) {
      try { console.warn('[citadel-3d] Fallback 2D:', reason, err); } catch (_) {}
    } else {
      try { console.warn('[citadel-3d] Fallback 2D:', reason); } catch (_) {}
    }
  }

  function testWebGL() {
    try {
      const c = document.createElement('canvas');
      return !!(window.WebGLRenderingContext && (c.getContext('webgl2') || c.getContext('webgl') || c.getContext('experimental-webgl')));
    } catch (_) {
      return false;
    }
  }

  function mount() {
    mapEl = document.getElementById('citadel-map');
    if (!mapEl) {
      status = 'fallback-no-map';
      return;
    }

    THREE = window.THREE;
    if (!THREE || !THREE.WebGLRenderer || !THREE.Scene || !THREE.PerspectiveCamera) {
      fallbackTo2D('fallback-no-three');
      return;
    }
    if (!testWebGL()) {
      fallbackTo2D('fallback-no-webgl');
      return;
    }

    injectStyles();

    stageEl = document.createElement('div');
    stageEl.id = STAGE_ID;
    canvasEl = document.createElement('canvas');
    canvasEl.id = CANVAS_ID;
    canvasEl.setAttribute('aria-label', 'Cidadela 3D Interativa');
    stageEl.appendChild(canvasEl);

    labelsEl = document.createElement('div');
    labelsEl.id = LABELS_ID;

    controlsEl = document.createElement('div');
    controlsEl.id = CONTROLS_ID;
    controlsEl.innerHTML =
      '<button type="button" class="ts-c3d-btn" id="ts-c3d-zin" aria-label="Aproximar">+</button>' +
      '<button type="button" class="ts-c3d-btn" id="ts-c3d-zout" aria-label="Afastar">−</button>' +
      '<button type="button" class="ts-c3d-btn" id="ts-c3d-home" aria-label="Centralizar câmera">⌂</button>';

    const tagEl = document.createElement('div');
    tagEl.className = 'ts-c3d-tag';
    tagEl.textContent = '3D • Arraste p/ girar';
    stageEl.appendChild(tagEl);

    mapEl.appendChild(stageEl);
    mapEl.appendChild(labelsEl);
    mapEl.appendChild(controlsEl);

    try {
      renderer = new THREE.WebGLRenderer({
        canvas: canvasEl,
        antialias: true,
        alpha: false,
        powerPreference: 'high-performance'
      });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      if (renderer.shadowMap) {
        renderer.shadowMap.enabled = true;
        if (THREE.PCFSoftShadowMap !== undefined) renderer.shadowMap.type = THREE.PCFSoftShadowMap;
      }
      if ('useLegacyLights' in renderer) renderer.useLegacyLights = true;
      if ('outputColorSpace' in renderer && THREE.SRGBColorSpace) {
        renderer.outputColorSpace = THREE.SRGBColorSpace;
      } else if ('outputEncoding' in renderer && THREE.sRGBEncoding) {
        renderer.outputEncoding = THREE.sRGBEncoding;
      }
      if (THREE.ACESFilmicToneMapping !== undefined && 'toneMapping' in renderer) {
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.06;
      }

      scene = new THREE.Scene();
      scene.background = new THREE.Color(0x28476a);
      if (THREE.FogExp2) scene.fog = new THREE.FogExp2(0x315275, 0.0125);

      camera = new THREE.PerspectiveCamera(38, 0.75, 0.5, 160);
      raycaster = new THREE.Raycaster();
      projVec = new THREE.Vector3();
      ndcVec = new THREE.Vector2();

      buildLights();
      buildTerrain();
      buildCaravanPatrol();
      buildRiverAndBridge();
      buildMuralha();
      buildFortaleza();
      buildFazenda();
      buildPedreira();
      buildQuartel();
      buildHeroPatrol();
      buildAcademia();
      buildSerraria();
      buildForja();
      buildMoeda();
      buildMina();
      buildNature();
      buildLabels();

      applyCamera();
      attachControls();

      controlsEl.querySelector('#ts-c3d-zin').addEventListener('click', (e) => {
        e.stopPropagation();
        zoomBy(-4.5);
      });
      controlsEl.querySelector('#ts-c3d-zout').addEventListener('click', (e) => {
        e.stopPropagation();
        zoomBy(4.5);
      });
      controlsEl.querySelector('#ts-c3d-home').addEventListener('click', (e) => {
        e.stopPropagation();
        centerCamera();
      });

      canvasEl.addEventListener('webglcontextlost', (e) => {
        if (e && e.preventDefault) e.preventDefault();
        contextLost = true;
        fallbackTo2D('fallback-context-lost');
      });
      canvasEl.addEventListener('webglcontextrestored', () => {
        contextLost = false;
      });

      // Só oculta o mapa 2D depois que o 1º frame 3D renderizou sem erros!
      mapEl.classList.add(ACTIVE_CLS);
      resizeRenderer();
      renderer.render(scene, camera);
      updateLabelsProjection();
      status = 'active';

      // Observa mudanças de nível / obra nos .map-pin originais
      if (typeof window.MutationObserver === 'function') {
        pinObs = new window.MutationObserver(() => syncLevelsFromDom());
        mapEl.querySelectorAll('.map-pin').forEach((pin) => {
          try {
            pinObs.observe(pin, { attributes: true, childList: true, subtree: true, characterData: true });
          } catch (_) {}
        });

        const tabCitadel = document.getElementById('tab-citadel');
        if (tabCitadel) {
          tabObs = new window.MutationObserver(() => syncVisibility());
          try { tabObs.observe(tabCitadel, { attributes: true, attributeFilter: ['class'] }); } catch (_) {}
        }
      }

      if (typeof window.ResizeObserver === 'function') {
        resizeObs = new window.ResizeObserver(() => {
          if (isCitadelVisible()) resizeRenderer();
        });
        try { resizeObs.observe(mapEl); } catch (_) {}
      }

      window.addEventListener('resize', () => {
        if (isCitadelVisible()) resizeRenderer();
      });
      document.addEventListener('visibilitychange', syncVisibility);
      document.addEventListener('click', (e) => {
        if (e.target && e.target.closest && e.target.closest('.nav-btn')) {
          setTimeout(syncVisibility, 30);
        }
      }, true);

      syncVisibility();
    } catch (err) {
      fallbackTo2D('fallback-init-error', err);
    }
  }

  window.TDS_CITADEL_3D = {
    version: '1.0.0',
    getStatus: () => status,
    isRunning: () => running,
    getGuardStatus: () => ({ count: animated.guards.length, running, visible: isCitadelVisible(), guards: animated.guards.map(g => ({ x: g.mesh.position.x, z: g.mesh.position.z, targetX: g.targetX, pause: g.pause })) }),
    centerCamera,
    zoomIn: () => zoomBy(-4.5),
    zoomOut: () => zoomBy(4.5),
    syncLevels: syncLevelsFromDom,
    getBuildingIds: () => BUILDING_IDS.slice()
  };

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mount);
  } else {
    mount();
  }
})();
