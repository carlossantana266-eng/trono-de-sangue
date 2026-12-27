(() => {
  const SAVE_KEY = 'trono_de_sangue_v2';

  const BUILDINGS = {
    fortaleza: {
      name: 'Fortaleza Real',
      desc: 'O coração do seu império. Define o nível máximo dos outros edifícios e amplia a capacidade de marcha.',
      pos: { x: 50, y: 27 },
      baseCost: { food: 120, wood: 140, stone: 130, iron: 60 },
      baseTime: 8,
      stat: (lv) => `Limite de construções: Nv.${lv} • +${lv * 20} cap. marcha`
    },
    fazenda: {
      name: 'Fazenda Real',
      desc: 'Cultiva grãos para sustentar o reino e acelerar o recrutamento de tropas.',
      pos: { x: 16, y: 34 },
      baseCost: { food: 40, wood: 70, stone: 50, iron: 15 },
      baseTime: 5,
      stat: (lv) => `Produção: +${lv * 18} Comida/min`
    },
    serraria: {
      name: 'Serraria',
      desc: 'Corta e prepara madeira nobre para expansões e cercos.',
      pos: { x: 14, y: 67 },
      baseCost: { food: 55, wood: 45, stone: 55, iron: 20 },
      baseTime: 5,
      stat: (lv) => `Produção: +${lv * 18} Madeira/min`
    },
    pedreira: {
      name: 'Pedreira',
      desc: 'Extrai blocos maciços de granito para fortalezas e muralhas.',
      pos: { x: 83, y: 30 },
      baseCost: { food: 60, wood: 80, stone: 40, iron: 25 },
      baseTime: 6,
      stat: (lv) => `Produção: +${lv * 16} Pedra/min`
    },
    mina: {
      name: 'Mina de Ferro',
      desc: 'Funde minério bruto para espadas, pontas de flecha e armaduras pesadas.',
      pos: { x: 87, y: 65 },
      baseCost: { food: 70, wood: 90, stone: 75, iron: 20 },
      baseTime: 6,
      stat: (lv) => `Produção: +${lv * 14} Ferro/min`
    },
    moeda: {
      name: 'Casa da Moeda',
      desc: 'Cunha moedas reais e recolhe impostos das caravanas do vale.',
      pos: { x: 68, y: 63 },
      baseCost: { food: 80, wood: 85, stone: 80, iron: 45 },
      baseTime: 7,
      stat: (lv) => `Tributos: +${lv * 6} Ouro/min`
    },
    quartel: {
      name: 'Quartel',
      desc: 'Treina infantaria, arqueiros e cavalaria para defender a Cidadela e vencer batalhas no Mundo.',
      pos: { x: 30, y: 56 },
      baseCost: { food: 90, wood: 80, stone: 70, iron: 50 },
      baseTime: 7,
      stat: (lv) => `Força do Exército: +${lv * 120} Poder`
    },
    academia: {
      name: 'Academia',
      desc: 'Pesquisa táticas de guerra, engenharia e eficiência de coleta.',
      pos: { x: 73, y: 49 },
      baseCost: { food: 75, wood: 95, stone: 90, iron: 55 },
      baseTime: 7,
      stat: (lv) => `Eficiência Global: +${lv * 4}%`
    },
    forja: {
      name: 'Forja Real',
      desc: 'Tempera aço de alta qualidade para equipamentos de heróis e tropas.',
      pos: { x: 32, y: 66 },
      baseCost: { food: 65, wood: 85, stone: 75, iron: 65 },
      baseTime: 6,
      stat: (lv) => `Ataque das Tropas: +${lv * 5}%`
    },
    muralha: {
      name: 'Muralha & Ponte Sul',
      desc: 'Protege o vale contra invasões e controla a travessia sobre o rio.',
      pos: { x: 48, y: 88 },
      baseCost: { food: 60, wood: 90, stone: 120, iron: 55 },
      baseTime: 7,
      stat: (lv) => `Defesa da Cidadela: +${lv * 150}`
    }
  };

  const TROOPS = [
    { id: 'infantry', name: 'Infantaria Real', power: 14, reqBarracks: 1, cost: { food: 25, wood: 10, iron: 10 }, batch: 5 },
    { id: 'archers', name: 'Arqueiros de Elite', power: 22, reqBarracks: 1, cost: { food: 25, wood: 30, iron: 15 }, batch: 5 },
    { id: 'cavalry', name: 'Cavalaria Pesada', power: 36, reqBarracks: 2, cost: { food: 45, wood: 25, iron: 35 }, batch: 5 }
  ];

  const HEROES = [
    { id: 'aldric', name: 'Sir Aldric, o Baluarte', bonus: '+15% Ataque em Batalha', atkMult: 1.15, lootMult: 1.0, cost: 0 },
    { id: 'lyra', name: 'Lady Lyra, Caçadora', bonus: '+10% Ataque • +35% Saque', atkMult: 1.1, lootMult: 1.35, cost: 90 },
    { id: 'kaelen', name: 'Lorde Kaelen, Sangue Frio', bonus: '+35% Ataque • +20% Saque', atkMult: 1.35, lootMult: 1.2, cost: 180 }
  ];

  const BATTLES = [
    {
      id: 'bandits',
      name: 'Acampamento Bandido',
      desc: 'Saqueadores acampados na estrada sul. Ótimo para testar sua guarda.',
      reqPower: 220,
      reward: { food: 140, wood: 120, stone: 90, iron: 70, gold: 28 }
    },
    {
      id: 'outpost',
      name: 'Posto Avançado Rebelde',
      desc: 'Guarnição armada controlando a ponte do vale.',
      reqPower: 520,
      reward: { food: 260, wood: 240, stone: 200, iron: 160, gold: 55 }
    },
    {
      id: 'bloodfort',
      name: 'Forte de Sangue (Chefe)',
      desc: 'Fortaleza inimiga com tesouro real guardado por cavaleiros negros.',
      reqPower: 1100,
      reward: { food: 500, wood: 480, stone: 420, iron: 340, gold: 120 }
    }
  
