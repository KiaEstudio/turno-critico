import test from 'node:test';
import assert from 'node:assert/strict';
import { createGame, advanceGame, chooseAction, getMetrics, runBaseline, getIncident, INCIDENTS, SHIFT_LENGTH, START_BUDGET } from '../src/simulation.js';

function finish(choices = {}) {
  const game = createGame();
  while (advanceGame(game)) {
    for (const incident of INCIDENTS) {
      if (game.tick === incident.at && choices[incident.id]) chooseAction(game, incident.id, choices[incident.id]);
    }
  }
  return game;
}

test('the same mission produces the same demand, losses and baseline', () => {
  const a = finish(), b = runBaseline().game;
  assert.deepEqual(getMetrics(a), getMetrics(b));
  assert.deepEqual(a.lossByStage, b.lossByStage);
  assert.equal(a.arrived, b.arrived);
});

test('every shipment is either completed, lost or still in one queue', () => {
  const game = finish({ scanner: 'calibrar', sorter: 'rebalancear', 'alto-valor': 'dirigida', rota: 'replanejar' });
  const queue = game.queues.reduce((total, stage) => total + stage.length, 0);
  assert.equal(game.arrived, game.completed + game.lost + queue);
  assert.equal(game.tick, SHIFT_LENGTH);
  assert.equal(advanceGame(game), false);
  assert.ok(game.queues.every(stage => stage.every(packet => packet.id > 0)));
  assert.ok(game.spent <= START_BUDGET);
});

test('decisions change the outcome and reduce loss and delay in the designed mission', () => {
  const managed = getMetrics(finish({ scanner: 'calibrar', sorter: 'rebalancear', 'alto-valor': 'dirigida', rota: 'replanejar' }));
  const baseline = getMetrics(finish());
  assert.ok(managed.service > baseline.service + 30);
  assert.ok(managed.lossRate < baseline.lossRate);
  assert.ok(managed.backlog < baseline.backlog);
  assert.ok(managed.score > baseline.score);
});

test('a choice can only be made during its window and within budget', () => {
  const game = createGame();
  assert.equal(chooseAction(game, 'scanner', 'calibrar'), false);
  while (game.tick < INCIDENTS[0].at) advanceGame(game);
  assert.equal(getIncident(game).id, 'scanner');
  assert.equal(chooseAction(game, 'scanner', 'calibrar'), true);
  assert.equal(chooseAction(game, 'scanner', 'dupla'), false);
  assert.equal(game.spent, 24);
  assert.equal(getIncident(game), null);
  while (game.tick < 52) advanceGame(game);
  assert.equal(chooseAction(game, 'scanner', 'dupla'), false);
  assert.equal(chooseAction(game, 'sorter', 'unknown'), false);
});
