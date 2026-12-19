import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, advanceGame, advanceWindow, moveWorker, hireWorker, buyAction, registerHypothesis, getMetrics, getGrade, getAnalytics, runBaseline, SHIFT_LENGTH, START_CASH, FIXED_DUE, CONTRACT_TARGET, CONTRACT_BONUS } from '../src/simulation.js';

function finish(strategy=()=>{}) {
  const game=createGame();
  strategy(game);
  while(advanceGame(game)) strategy(game);
  return game;
}

test('same seed and no actions reproduce the reference turn',()=>{
  const a=finish(),b=runBaseline().game;
  assert.deepEqual(getMetrics(a),getMetrics(b));
  assert.deepEqual(a.history,b.history);
  assert.equal(a.arrived,2181);
});

test('every shipment has exactly one final state or remains in one queue',()=>{
  const game=finish(g=>{
    if(g.tick===14)buyAction(g,'manutencao',0);
    if(g.tick===29){moveWorker(g,'HC05',0);hireWorker(g,1)}
    if(g.tick===45)buyAction(g,'manutencao',1);
    if(g.tick===68)buyAction(g,'auditoria',2);
  });
  const queued=game.queues.flat();
  assert.equal(game.arrived,game.completed+game.lost+queued.length);
  assert.equal(new Set([...queued,...game.shipments.filter(p=>p.state!=='active')].map(p=>p.id)).size,game.arrived);
  assert.equal(game.tick,SHIFT_LENGTH);
  assert.equal(advanceGame(game),false);
  assert.equal(getMetrics(game).cash,START_CASH+getMetrics(game).profit);
});

test('a targeted strategy can recover service and profit from the baseline deficit',()=>{
  const baseline=getMetrics(finish());
  const managed=getMetrics(finish(g=>{
    if(g.tick===14)buyAction(g,'manutencao',0);
    if(g.tick===29){moveWorker(g,'HC05',0);hireWorker(g,1)}
    if(g.tick===45)buyAction(g,'manutencao',1);
    if(g.tick===68)buyAction(g,'auditoria',2);
  }));
  assert.ok(baseline.profit<0);
  assert.equal(getGrade(baseline),'D');
  assert.ok(managed.profit>0);
  assert.ok(managed.completed>baseline.completed+300);
  assert.ok(managed.service>baseline.service+40);
  assert.ok(managed.lossRate<baseline.lossRate);
  assert.equal(getGrade(managed),'A');
});

test('costs and activation delays matter; unavailable money and workers are rejected',()=>{
  const game=createGame();
  assert.equal(game.workers.length,10);
  assert.equal(hireWorker(game,2),true);
  assert.equal(game.cash,START_CASH-2200);
  assert.equal(game.workers.at(-1).availableAt,5);
  assert.equal(moveWorker(game,'HC11',0),false);
  assert.equal(buyAction(game,'upgrade',0),true);
  assert.equal(game.cash,START_CASH-2200-4800);
  assert.equal(game.upgrades[0],0);
  assert.equal(buyAction(game,'upgrade',0),false);
  for(let i=0;i<5;i++)advanceGame(game);
  assert.equal(game.upgrades[0],1);
  assert.equal(game.workers.at(-1).availableAt,5);
  assert.equal(game.wages,5*(10*12+17));
  assert.equal(moveWorker(game,'HC01',1),true);
  assert.equal(moveWorker(game,'HC02',1),false);
  game.cash=0;
  assert.equal(hireWorker(game,0),false);
  assert.equal(buyAction(game,'manutencao',0),false);
});

test('windows stop on new signals; hypotheses remain private until the report',()=>{
  const game=createGame();
  assert.equal(registerHypothesis(game,'scanner','equipamento'),false);
  assert.equal(advanceWindow(game,20),14);
  assert.equal(game.tick,14);
  assert.equal(registerHypothesis(game,'scanner','equipamento'),true);
  assert.equal(game.hypotheses.scanner,'equipamento');
  assert.equal(advanceWindow(game,20),15);
  assert.equal(game.tick,29);
  assert.equal(registerHypothesis(game,'pico','qualidade'),true);
  assert.equal(game.hypotheses.pico,'qualidade');
});

test('data windows and financial ledger reconcile',()=>{
  const game=createGame();
  while(game.tick<30)advanceGame(game);
  const rows=getAnalytics(game,10),slice=game.history.slice(-10);
  assert.equal(rows[0].arrived,slice.reduce((n,r)=>n+r.arrivals,0));
  assert.equal(rows[1].arrived,rows[0].processed);
  assert.equal(rows[4].queue,game.queues[4].length);
  const m=getMetrics(game);
  assert.equal(m.profit,m.revenue+m.bonus-m.wages-m.actionCost-m.lossCost-FIXED_DUE-m.backlogCost);
  assert.equal(m.cash,START_CASH+m.revenue+m.bonus-m.wages-m.actionCost-m.lossCost);
});

test('the throughput contract pays only on minutes that reach the target',()=>{
  const game=finish();
  const qualifying=game.history.filter(row=>row.out[4]>=CONTRACT_TARGET);
  assert.ok(qualifying.length>0);
  assert.ok(qualifying.length<SHIFT_LENGTH);
  assert.equal(game.bonus,qualifying.length*CONTRACT_BONUS);
  assert.ok(game.history.every(row=>row.bonus===(row.out[4]>=CONTRACT_TARGET?CONTRACT_BONUS:0)));
});
