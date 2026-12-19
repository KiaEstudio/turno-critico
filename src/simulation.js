// All figures and incidents in this game are fictional. The same shipment ID
// always receives the same risk draw, which makes replays comparable.
export const SHIFT_LENGTH = 180;
export const START_BUDGET = 110;
export const STATIONS = [
  { id: 'recebimento', name: 'Recebimento', short: 'Entrada', capacity: 15, risk: .0015, color: '#46c9b3' },
  { id: 'triagem', name: 'Triagem', short: 'Sorter', capacity: 14, risk: .0015, color: '#6394f5' },
  { id: 'conferencia', name: 'Conferência', short: 'Qualidade', capacity: 13, risk: .002, color: '#ac88ed' },
  { id: 'expedicao', name: 'Expedição', short: 'Saída', capacity: 14, risk: .0015, color: '#f3a665' },
  { id: 'transporte', name: 'Transporte', short: 'Rota', capacity: 13, risk: .001, color: '#82b9d5' },
];

export const INCIDENTS = [
  {
    id: 'scanner', at: 12, duration: 38, station: 0,
    eyebrow: 'SINAL 01 / LEITURA', title: 'Leitores fora de ritmo',
    description: 'O recebimento perdeu cadência. Volumes seguem para a triagem com maior risco de rastreabilidade.',
    clue: 'Leituras por minuto caíram 31% · fila da entrada crescendo',
    capacity: -5, risk: .026,
    actions: [
      { id: 'calibrar', title: 'Calibrar leitores', detail: 'Recupera o fluxo e reduz falhas de leitura.', cost: 24, capacity: 5, reduction: .88, tone: 'recommended' },
      { id: 'dupla', title: 'Conferência manual', detail: 'Protege os volumes, mas mantém a entrada mais lenta.', cost: 16, capacity: 1, reduction: .96 },
      { id: 'seguir', title: 'Seguir sem ajuste', detail: 'Economiza verba; a falha continua neste intervalo.', cost: 0, capacity: 0, reduction: 0 },
    ],
  },
  {
    id: 'sorter', at: 51, duration: 43, station: 1,
    eyebrow: 'SINAL 02 / GARGALO', title: 'Sorter perto do limite',
    description: 'O volume de pico se concentra na triagem. O atraso pode atravessar as próximas etapas.',
    clue: 'Volume de entrada +27% · capacidade da triagem em queda',
    capacity: -7, risk: .014,
    actions: [
      { id: 'rebalancear', title: 'Rebalancear esteiras', detail: 'Redistribui o fluxo com menor risco de desvio.', cost: 27, capacity: 6, reduction: .82, tone: 'recommended' },
      { id: 'manual', title: 'Abrir triagem manual', detail: 'Ganha velocidade, mas exige mais conferência depois.', cost: 37, capacity: 9, reduction: .25, secondaryStation: 2, secondaryRisk: .004 },
      { id: 'priorizar', title: 'Priorizar a saída', detail: 'Desafoga o sorter e transfere pressão à qualidade.', cost: 0, capacity: 4, reduction: .10, secondaryStation: 2, secondaryCapacity: -3 },
    ],
  },
  {
    id: 'alto-valor', at: 101, duration: 38, station: 2,
    eyebrow: 'SINAL 03 / ALTO VALOR', title: 'Divergência na conferência',
    description: 'Uma onda de itens de alto valor apresenta leituras inconsistentes. A decisão muda risco e prazo.',
    clue: 'Divergências concentradas na conferência · exposição financeira alta',
    capacity: -3, risk: .038,
    actions: [
      { id: 'dirigida', title: 'Inspeção dirigida', detail: 'Verifica os itens suspeitos sem parar toda a linha.', cost: 22, capacity: 2, reduction: .82, tone: 'recommended' },
      { id: 'total', title: 'Conferir 100% dos itens', detail: 'Minimiza o risco, com impacto maior no prazo.', cost: 34, capacity: -1, reduction: .98 },
      { id: 'padrao', title: 'Manter fluxo padrão', detail: 'Preserva a capacidade; a divergência permanece.', cost: 0, capacity: 0, reduction: 0 },
    ],
  },
  {
    id: 'rota', at: 142, duration: 36, station: 4,
    eyebrow: 'SINAL 04 / ÚLTIMA MILHA', title: 'Janela de transporte apertada',
    description: 'Uma rota perdeu capacidade. A fila final ameaça a promessa de entrega do turno.',
    clue: 'Ocupação da doca 91% · saída abaixo da cadência planejada',
    capacity: -6, risk: .013,
    actions: [
      { id: 'replanejar', title: 'Replanejar carregamento', detail: 'Reorganiza a janela e protege os volumes.', cost: 25, capacity: 5, reduction: .68, tone: 'recommended' },
      { id: 'expresso', title: 'Acionar rota expressa', detail: 'Libera mais volume, com custo elevado.', cost: 42, capacity: 9, reduction: .18 },
      { id: 'aguardar', title: 'Aguardar próxima janela', detail: 'Evita gasto e deixa a fila crescer.', cost: 0, capacity: 0, reduction: 0 },
    ],
  },
];

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

function random01(seed, a, b = 0) {
  let x = (seed ^ Math.imul(a + 1, 0x9e3779b1) ^ Math.imul(b + 1, 0x85ebca6b)) | 0;
  x = Math.imul(x ^ (x >>> 16), 0x7feb352d);
  x = Math.imul(x ^ (x >>> 15), 0x846ca68b);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

export function createGame(seed = 2027) {
  return {
    seed, tick: 0, nextId: 1, arrived: 0, completed: 0, onTime: 0,
    lost: 0, spent: 0, handled: STATIONS.map(() => 0),
    lossByStage: STATIONS.map(() => 0), queues: STATIONS.map(() => []),
    decisions: {}, history: [],
    events: [{ tick: 0, type: 'info', text: 'Turno iniciado. Acompanhe o fluxo entre as etapas.' }],
  };
}

export function getIncident(game) {
  return INCIDENTS.find(i => game.tick >= i.at && game.tick < i.at + i.duration && !(i.id in game.decisions)) || null;
}

export function chooseAction(game, incidentId, actionId) {
  const incident = INCIDENTS.find(i => i.id === incidentId);
  if (!incident || game.tick < incident.at || game.tick >= incident.at + incident.duration || incidentId in game.decisions) return false;
  const action = incident.actions.find(a => a.id === actionId);
  if (!action || game.spent + action.cost > START_BUDGET) return false;
  game.decisions[incidentId] = actionId;
  game.spent += action.cost;
  game.history.push({ tick: game.tick, incident: incidentId, title: incident.title, action: action.title, cost: action.cost });
  game.events.unshift({ tick: game.tick, type: 'action', text: `${action.title} · ${incident.title}` });
  return true;
}

function demand(game) {
  const wave = game.tick >= 50 && game.tick < 91 ? 3 : game.tick >= 101 && game.tick < 125 ? 1 : 0;
  return 8 + Math.floor(random01(game.seed, game.tick, 899) * 4) + wave;
}

function modifiers(game, stageIndex) {
  let capacity = STATIONS[stageIndex].capacity;
  let risk = STATIONS[stageIndex].risk;
  for (const incident of INCIDENTS) {
    if (game.tick < incident.at || game.tick >= incident.at + incident.duration) continue;
    const action = incident.actions.find(a => a.id === game.decisions[incident.id]);
    if (stageIndex === incident.station) {
      capacity += incident.capacity + (action?.capacity || 0);
      risk += incident.risk * (1 - (action?.reduction || 0));
    }
    if (action?.secondaryStation === stageIndex) {
      capacity += action.secondaryCapacity || 0;
      risk += action.secondaryRisk || 0;
    }
  }
  return { capacity: Math.max(1, capacity), risk: clamp(risk, 0, 1) };
}

export function advanceGame(game) {
  if (game.tick >= SHIFT_LENGTH) return false;
  game.tick += 1;
  const newIncident = INCIDENTS.find(i => i.at === game.tick);
  if (newIncident) game.events.unshift({ tick: game.tick, type: 'alert', text: newIncident.title });
  const endedIncident = INCIDENTS.find(i => i.at + i.duration === game.tick && !(i.id in game.decisions));
  if (endedIncident) game.events.unshift({ tick: game.tick, type: 'missed', text: `Ocorrência encerrada sem intervenção · ${endedIncident.title}` });

  const arrivals = demand(game);
  for (let i = 0; i < arrivals; i++) game.queues[0].push({ id: game.nextId++, entered: game.tick });
  game.arrived += arrivals;

  // Process downstream first: a parcel must spend at least one tick in each stage.
  for (let stage = STATIONS.length - 1; stage >= 0; stage--) {
    const { capacity, risk } = modifiers(game, stage);
    const packets = game.queues[stage].splice(0, capacity);
    game.handled[stage] += packets.length;
    for (const packet of packets) {
      if (random01(game.seed, packet.id, stage) < risk) {
        game.lost++;
        game.lossByStage[stage]++;
      } else if (stage === STATIONS.length - 1) {
        game.completed++;
        if (game.tick - packet.entered <= 8) game.onTime++;
      } else {
        game.queues[stage + 1].push(packet);
      }
    }
  }
  if (game.tick === SHIFT_LENGTH) game.events.unshift({ tick: game.tick, type: 'info', text: 'Turno concluído. Relatório pronto para análise.' });
  return true;
}

export function getMetrics(game) {
  const backlog = game.queues.reduce((sum, q) => sum + q.length, 0);
  const service = game.completed ? game.onTime / game.completed * 100 : 0;
  const lossRate = game.arrived ? game.lost / game.arrived * 1000 : 0;
  const efficiency = game.arrived ? game.completed / game.arrived * 100 : 0;
  const serviceScore = clamp(service / 92 * 100, 0, 100);
  const safetyScore = clamp(100 - Math.max(0, lossRate - 10) * 4.5, 0, 100);
  const flowScore = clamp(100 - backlog / 3.5, 0, 100);
  const budgetScore = clamp(100 - game.spent * .35, 0, 100);
  const score = Math.round(serviceScore * .45 + safetyScore * .30 + flowScore * .20 + budgetScore * .05);
  return { backlog, service, lossRate, efficiency, score, budget: START_BUDGET - game.spent };
}

export function getStageSnapshot(game, index) {
  const { capacity, risk } = modifiers(game, index);
  return { queue: game.queues[index].length, handled: game.handled[index], losses: game.lossByStage[index], capacity, risk };
}

export function getGrade(score) {
  return score >= 85 ? 'A' : score >= 72 ? 'B' : score >= 58 ? 'C' : 'D';
}

export function runBaseline(seed = 2027) {
  const game = createGame(seed);
  while (advanceGame(game)) { /* same arrivals and shipment risk draws */ }
  return { game, metrics: getMetrics(game) };
}
