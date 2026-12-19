export const SHIFT_LENGTH = 90;
export const START_CASH = 20000; // centavos
export const FIXED_DUE = 8000;
export const CONTRACT_TARGET = 26;
export const CONTRACT_BONUS = 80;
export const STATIONS = [
  { id: 'recebimento', name: 'Recebimento', short: 'Recebimento', color: '#1abf9c', machine: 37 },
  { id: 'triagem', name: 'Triagem', short: 'Triagem', color: '#5b83e6', machine: 39 },
  { id: 'qualidade', name: 'Qualidade', short: 'Qualidade', color: '#ac8cec', machine: 33 },
  { id: 'expedicao', name: 'Expedição', short: 'Expedição', color: '#efaa79', machine: 39 },
  { id: 'rota', name: 'Rota', short: 'Rota', color: '#7db8d5', machine: 35 },
];
export const STAFF = [
  ['Ana',0],['Breno',0],['Cris',1],['Davi',1],['Eli',1],
  ['Fabi',2],['Gui',2],['Helo',3],['Ivo',3],['Jade',3],
];
export const SIGNALS = [
  { id:'scanner', at:14, station:0, until:51, title:'Leituras incompletas na entrada', detail:'Volumes sem identificação aparecem nos registros. Compare vazão, capacidade e cobertura de scan.', cause:'equipamento' },
  { id:'pico', at:29, station:0, until:56, title:'Entrada acima do plano', detail:'O perfil de chegada mudou. Observe a vazão em todas as etapas antes de distribuir os HCs.', cause:'demanda' },
  { id:'sorter', at:45, station:1, until:76, title:'Vazão irregular na triagem', detail:'A fila cresce mesmo com pessoas na área. Verifique o limite humano e o limite do equipamento.', cause:'equipamento' },
  { id:'divergencia', at:68, station:2, until:90, title:'Divergências em itens sensíveis', detail:'As baixas começam a se concentrar em um perfil de volume. Investigue a amostra e a taxa de perdas.', cause:'qualidade' },
];
export const ACTIONS = {
  manutencao: { label:'Manutenção direcionada', cost:1600, delay:2, stationLimit:[0,1], description:'Libera um equipamento em 2 min. A área opera com 40% da capacidade durante a intervenção.' },
  upgrade: { label:'Upgrade de máquina', cost:4800, delay:5, stationLimit:[0,1,2,3], description:'Eleva o teto da máquina em 12 vol/min após 5 min de instalação. Falhas também são corrigidas.' },
  auditoria: { label:'Auditoria dirigida', cost:1300, delay:1, stationLimit:[0,1,2,3], description:'Reduz o risco de perda por 22 min; retira 2 vol/min da capacidade da área.' },
};

const random = (seed, a, b=0) => {
  let x = (seed ^ Math.imul(a+1,0x9e3779b1) ^ Math.imul(b+7,0x85ebca6b)) >>> 0;
  x ^= x >>> 16; x = Math.imul(x,0x7feb352d); x ^= x >>> 15;
  x = Math.imul(x,0x846ca68b); x ^= x >>> 16;
  return (x >>> 0) / 4294967296;
};
const event = (game, text, type='info') => game.events.unshift({ tick:game.tick, text, type });
const workerCount = (game, station) => game.workers.filter(w=>w.station===station && w.availableAt<=game.tick).length;
const status = (game, station) => {
  const scanner = station===0 && game.tick>=12 && game.tick<51 && !game.repairs.scanner;
  const sorter = station===1 && game.tick>=43 && game.tick<76 && !game.repairs.sorter;
  const audits = game.effects.filter(e=>e.kind==='auditoria' && e.station===station && e.start<=game.tick && e.end>game.tick).length;
  const installing = game.effects.some(e=>e.station===station && e.kind!=='auditoria' && e.start>game.tick && e.orderedAt<=game.tick);
  const people = game.workers.filter(w=>w.station===station && w.availableAt<=game.tick);
  const staffCap = station===4 ? 35 : people.reduce((sum,w)=>sum+12+(w.specialty===station?2:0),0);
  let machineCap = STATIONS[station].machine + (game.upgrades[station]||0)*12;
  if(scanner) machineCap=Math.min(machineCap,16);
  if(sorter) machineCap=Math.min(machineCap,19);
  const cap=Math.max(0,Math.min(staffCap,machineCap) - (audits?2:0));
  return { staffCap, machineCap, cap:installing?Math.floor(cap*.4):cap, headcount:people.length, scanner, sorter, audits, installing };
};

export function createGame(seed=2027) {
  return {
    seed, tick:0, cash:START_CASH, revenue:0, bonus:0, wages:0, actionCost:0, lossCost:0, backlogCost:0,
    arrived:0, completed:0, onTime:0, lost:0, highValueLost:0, completionsByStage:[0,0,0,0,0],
    lossesByStage:[0,0,0,0,0], queues:Array.from({length:5},()=>[]), history:[], shipments:[],
    workers:STAFF.map(([name,specialty],i)=>({id:`HC${String(i+1).padStart(2,'0')}`,name,specialty,station:specialty,availableAt:0,hired:false})),
    repairs:{scanner:false,sorter:false}, upgrades:[0,0,0,0,0], effects:[],
    decisions:[], hypotheses:{}, events:[{tick:0,text:'Turno iniciado com 10 HCs e R$ 200,00 de caixa.',type:'info'}], settled:false,
  };
}

function demand(game, minute) {
  return 18 + Math.floor(random(game.seed,minute,88)*5) + (minute>=27 && minute<56 ? 11 : 0) + (minute>=70 && minute<81 ? 6 : 0);
}

function lossProbability(game, packet, stage, current) {
  let chance = [.002,.003,.006,.002,.001][stage];
  if(current.scanner) chance += .040;
  if(current.sorter) chance += .025;
  if(stage===2 && game.tick>=65 && game.tick<90) chance += packet.highValue ? .090 : .018;
  if(current.audits) chance *= .26;
  return chance;
}

function processMinute(game) {
  const step = { tick:game.tick, arrivals:0, in:[0,0,0,0,0], out:[0,0,0,0,0], losses:[0,0,0,0,0], queue:[0,0,0,0,0], capacity:[0,0,0,0,0], staff:[0,0,0,0,0], machine:[0,0,0,0,0], scan:100, revenue:0, bonus:0, wages:0, lossCost:0 };
  // Process downstream first: a volume moves at most one stage each simulated minute.
  for(let stage=4;stage>=0;stage--) {
    const current=status(game,stage), take=Math.min(game.queues[stage].length,current.cap);
    step.capacity[stage]=current.cap; step.staff[stage]=current.staffCap; step.machine[stage]=current.machineCap;
    step.in[stage]=game.queues[stage].length;
    for(let i=0;i<take;i++) {
      const packet=game.queues[stage].shift();
      if(random(game.seed,packet.num,stage+100)<lossProbability(game,packet,stage,current)) {
        game.lost++; game.lossesByStage[stage]++; step.losses[stage]++;
        const penalty=packet.highValue?350:85;
        game.lossCost+=penalty; game.cash-=penalty; step.lossCost+=penalty;
        packet.state='lost'; packet.history.push({tick:game.tick,stage,event:'Perda registrada'});
        continue;
      }
      game.completionsByStage[stage]++; step.out[stage]++;
      packet.history.push({tick:game.tick,stage,event:'Processado'});
      if(stage===4) {
        game.completed++; packet.state='completed';
        const timely=game.tick-packet.entered<=12;
        if(timely) game.onTime++;
        const income=timely?(packet.highValue?31:24):9;
        game.revenue+=income; game.cash+=income; step.revenue+=income;
      } else game.queues[stage+1].push(packet);
    }
  }
  const count=demand(game,game.tick);
  step.arrivals=count;
  for(let i=0;i<count;i++) {
    const num=++game.arrived;
    const packet={num,id:`AUR-${String(num).padStart(5,'0')}`,entered:game.tick,highValue:random(game.seed,num,65)<.13,state:'active',history:[{tick:game.tick,stage:0,event:'Entrada'}]};
    game.shipments.push(packet); game.queues[0].push(packet);
  }
  for(let s=0;s<5;s++) step.queue[s]=game.queues[s].length;
  step.scan=status(game,0).scanner?72:98;
  if(step.out[4]>=CONTRACT_TARGET) {
    game.bonus+=CONTRACT_BONUS; game.cash+=CONTRACT_BONUS; step.bonus=CONTRACT_BONUS;
  }
  const wages=game.workers.reduce((sum,w)=>sum+(w.hired?17:12),0);
  game.wages+=wages; game.cash-=wages; step.wages=wages;
  game.history.push(step);
}

export function advanceGame(game) {
  if(game.tick>=SHIFT_LENGTH) return false;
  game.tick++;
  for(const effect of game.effects.filter(e=>e.start===game.tick)) {
    if(effect.kind==='manutencao') game.repairs[effect.station===0?'scanner':'sorter']=true;
    if(effect.kind==='upgrade') { game.upgrades[effect.station]++; if(effect.station===0) game.repairs.scanner=true; if(effect.station===1) game.repairs.sorter=true; }
    event(game,`${ACTIONS[effect.kind].label} concluída em ${STATIONS[effect.station].name}.`,'done');
  }
  for(const w of game.workers.filter(w=>w.availableAt===game.tick)) event(game,`${w.name} disponível em ${STATIONS[w.station].name}.`,'done');
  for(const s of SIGNALS.filter(x=>x.at===game.tick)) event(game,`SINAL · ${s.title}`,'alert');
  processMinute(game);
  if(game.tick===SHIFT_LENGTH) {
    game.backlogCost=game.queues.reduce((sum,q)=>sum+q.length,0)*12;
    game.cash-=FIXED_DUE+game.backlogCost;
    game.settled=true;
    event(game,'Turno encerrado. Custos fixos e pendências debitados.','done');
  }
  return true;
}

export function advanceWindow(game,minutes=5) {
  const target=Math.min(SHIFT_LENGTH,game.tick+minutes);
  let steps=0;
  while(game.tick<target) {
    advanceGame(game); steps++;
    if(SIGNALS.some(s=>s.at===game.tick)) break;
  }
  return steps;
}

export function moveWorker(game,workerId,station) {
  if(game.tick>=SHIFT_LENGTH || !Number.isInteger(station) || station<0 || station>3) return false;
  const worker=game.workers.find(w=>w.id===workerId);
  if(!worker || worker.availableAt>game.tick || worker.station===station || worker.station>3) return false;
  if(workerCount(game,worker.station)<=1) return false;
  const from=worker.station;
  worker.station=station; worker.availableAt=game.tick+2;
  game.decisions.push({tick:game.tick,type:'movimento',station,detail:`${worker.name}: ${STATIONS[from].name} → ${STATIONS[station].name}`});
  event(game,`${worker.name} deslocado(a) para ${STATIONS[station].name}; disponível em 2 min.`,'action');
  return true;
}

export function hireWorker(game,station) {
  if(game.tick>=SHIFT_LENGTH || !Number.isInteger(station) || station<0 || station>3 || game.workers.length>=12 || game.cash<2200) return false;
  const number=game.workers.length+1;
  game.cash-=2200; game.actionCost+=2200;
  game.workers.push({id:`HC${String(number).padStart(2,'0')}`,name:`Novo HC ${number}`,specialty:station,station,availableAt:game.tick+5,hired:true});
  game.decisions.push({tick:game.tick,type:'contratação',station,detail:`HC ${number} em ${STATIONS[station].name}`});
  event(game,`HC ${number} contratado para ${STATIONS[station].name}; integração de 5 min.`,'action');
  return true;
}

export function buyAction(game,kind,station) {
  const action=ACTIONS[kind];
  if(!action || game.tick>=SHIFT_LENGTH || !Number.isInteger(station) || !action.stationLimit.includes(station) || game.cash<action.cost) return false;
  if(kind==='upgrade' && game.upgrades[station]>=2) return false;
  if(game.effects.some(e=>e.station===station && e.kind===kind && (e.start>game.tick || (kind==='auditoria' && e.end>game.tick)))) return false;
  game.cash-=action.cost; game.actionCost+=action.cost;
  game.effects.push({kind,station,orderedAt:game.tick,start:game.tick+action.delay,end:kind==='auditoria'?game.tick+action.delay+22:Infinity});
  game.decisions.push({tick:game.tick,type:kind,station,detail:`${action.label} em ${STATIONS[station].name}`});
  event(game,`${action.label} solicitada para ${STATIONS[station].name} · −R$ ${(action.cost/100).toLocaleString('pt-BR',{minimumFractionDigits:2})}.`,'action');
  return true;
}

export function registerHypothesis(game,signalId,cause) {
  const signal=SIGNALS.find(s=>s.id===signalId);
  if(!signal || game.tick<signal.at || game.tick>=SHIFT_LENGTH || !['demanda','equipe','equipamento','qualidade'].includes(cause)) return false;
  game.hypotheses[signalId]=cause;
  event(game,`Hipótese registrada: ${signal.title} · ${cause}.`,'info');
  return true;
}

export function getStageSnapshot(game,station) {
  const current=status(game,station), queue=game.queues[station];
  return { ...current, queue:queue.length, oldest:queue.length?game.tick-queue[0].entered:0,
    handled:game.completionsByStage[station], losses:game.lossesByStage[station], upgrades:game.upgrades[station]||0 };
}

export function getMetrics(game) {
  const backlog=game.queues.reduce((sum,q)=>sum+q.length,0);
  const service=game.completed?100*game.onTime/game.completed:0;
  const lossRate=game.arrived?1000*game.lost/game.arrived:0;
  const profit=game.revenue+game.bonus-game.wages-game.actionCost-game.lossCost-FIXED_DUE-(game.settled?game.backlogCost:backlog*12);
  const score=Math.max(0,Math.min(100,Math.round(40+profit/700+service*.38-lossRate*.40-backlog*.025)));
  return {cash:game.cash,profit,revenue:game.revenue,bonus:game.bonus,wages:game.wages,actionCost:game.actionCost,
    lossCost:game.lossCost,fixedDue:FIXED_DUE,backlogCost:game.settled?game.backlogCost:backlog*12,
    arrived:game.arrived,completed:game.completed,onTime:game.onTime,lost:game.lost,
    service,lossRate,backlog,score};
}

export function getGrade(metrics) {
  if(metrics.profit<=0) return 'D';
  if(metrics.score>=85 && metrics.service>=85 && metrics.lossRate<=25) return 'A';
  if(metrics.score>=68 && metrics.service>=70) return 'B';
  return 'C';
}

export function getAnalytics(game,window=10) {
  const recent=game.history.slice(-window);
  const sum=(key,stage)=>recent.reduce((s,row)=>s+(stage===undefined?row[key]:row[key][stage]),0);
  return STATIONS.map((station,i)=>({
    station:station.name, headcount:getStageSnapshot(game,i).headcount,
    arrived:i===0?sum('arrivals'):sum('out',i-1),
    processed:sum('out',i), losses:sum('losses',i),
    capacity:recent.length?Math.round(sum('capacity',i)/recent.length):getStageSnapshot(game,i).cap,
    queue:getStageSnapshot(game,i).queue,
    queueDelta:recent.length?recent.at(-1).queue[i]-(game.history[game.history.length-recent.length-1]?.queue[i]||0):0,
    oldest:getStageSnapshot(game,i).oldest,
  }));
}

export function runBaseline(seed=2027) {
  const game=createGame(seed);
  while(advanceGame(game)) {}
  return {game,metrics:getMetrics(game)};
}
