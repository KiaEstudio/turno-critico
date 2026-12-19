import { createGame, advanceGame, chooseAction, getIncident, getMetrics, getGrade, getStageSnapshot, runBaseline, SHIFT_LENGTH, START_BUDGET, INCIDENTS, STATIONS } from './simulation.js';
import { SceneRenderer } from './scene.js';

const $ = id => document.getElementById(id);
const fmt = (n, digits = 0) => n.toLocaleString('pt-BR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const clock = tick => `${String(Math.floor(tick / 60)).padStart(2, '0')}:${String(tick % 60).padStart(2, '0')}`;
const baseline = runBaseline();
let game = createGame();
let started = false;
let paused = false;
let helpWasPaused = false;
let selected = 0;

const renderer = new SceneRenderer($('scene'), $('scene-wrap'), index => {
  selected = index;
  renderer.setSelected(index);
  renderStage();
});
renderer.setGame(game);

function updateBadge(type, text) {
  const el = $('ops-badge');
  el.className = `ops-badge ${type}`;
  el.innerHTML = `<span class="pulse-dot"></span> ${text}`;
}

function renderStage() {
  const station = STATIONS[selected];
  const { queue, handled, losses, capacity } = getStageSnapshot(game, selected);
  $('stage-insight').innerHTML = `
    <div class="stage-insight-top"><div class="stage-insight-icon" style="--stage-color:${station.color}">↗</div><span class="stage-insight-name">${station.name}</span></div>
    <div class="stage-stats"><div class="stage-stat"><strong>${fmt(queue)}</strong><small>NA FILA</small></div><div class="stage-stat"><strong>${fmt(capacity)}</strong><small>CAP. / MIN</small></div><div class="stage-stat"><strong>${fmt(losses)}</strong><small>PERDAS</small></div></div>
    <div class="stage-note">${fmt(handled)} volumes passaram por esta etapa no turno. Selecione outras estruturas no mapa para comparar o fluxo.</div>`;
}

function renderDecision() {
  const incident = started ? getIncident(game) : null;
  if (incident) {
    updateBadge('alert', paused ? 'SINAL EM PAUSA' : 'SINAL EXIGE DECISÃO');
    $('decision-content').innerHTML = `
      <div class="decision-active"><h2 class="decision-title">${incident.title}</h2><p class="decision-desc">${incident.description}</p>
      <div class="decision-clue"><b>↗</b><span>${incident.clue}</span></div>
      <div class="action-list">${incident.actions.map(a => `<button type="button" class="action-card ${a.tone || ''}" data-incident="${incident.id}" data-action="${a.id}" ${a.cost > START_BUDGET - game.spent ? 'disabled' : ''}><strong>${a.title}</strong><span class="action-cost">${a.cost ? `−${a.cost} PTS` : 'SEM CUSTO'}</span><small>${a.detail}</small></button>`).join('')}</div></div>`;
    return;
  }
  const future = INCIDENTS.find(i => i.at > game.tick);
  if (!started) updateBadge('', 'CENTRAL PRONTA');
  else if (paused) updateBadge('done', 'TURNO PAUSADO');
  else if (game.tick >= SHIFT_LENGTH) updateBadge('done', 'TURNO CONCLUÍDO');
  else updateBadge('', 'MONITORAMENTO ATIVO');
  let heading = 'A operação está em movimento.';
  let description = 'Observe o mapa. Os sinais aparecem aqui quando os indicadores pedirem uma decisão.';
  if (paused) { heading = 'Tempo para analisar.'; description = 'O turno está pausado. Retome quando estiver pronto para acompanhar a operação.'; }
  else if (game.tick >= SHIFT_LENGTH) { heading = 'O turno terminou.'; description = 'Abra o relatório para revisar os efeitos das suas escolhas.'; }
  else if (started && future) { description = `Próxima janela de análise em ${future.at - game.tick} minutos simulados. Use o mapa para investigar as etapas.`; }
  else if (started) { heading = 'Últimos minutos.'; description = 'Acompanhe a fila final e confira o efeito das suas decisões no relatório.'; }
  $('decision-content').innerHTML = `<div class="quiet-state"><div class="quiet-symbol">✳</div><h3>${heading}</h3><p>${description}</p>${game.tick >= SHIFT_LENGTH ? '<button type="button" id="show-report" class="text-button" style="padding-left:0;margin-top:15px">ABRIR RELATÓRIO ↗</button>' : ''}</div>`;
}

function renderEvents() {
  $('event-feed').innerHTML = game.events.slice(0, 4).map(e => `<li class="${e.type}"><time>${clock(e.tick)}</time><span>${e.text}</span></li>`).join('');
}

function renderHUD() {
  const m = getMetrics(game);
  const incident = started ? getIncident(game) : null;
  $('alert-jump').hidden = !incident;
  if (incident) $('alert-jump').firstChild.textContent = `${incident.eyebrow}  `;
  $('kpi-service').textContent = game.completed ? `${fmt(m.service, 1)}%` : '—';
  $('kpi-loss').textContent = game.arrived ? fmt(m.lossRate, 1) : '—';
  $('kpi-backlog').textContent = fmt(m.backlog);
  $('kpi-budget').innerHTML = `${m.budget} <sup>pts</sup>`;
  $('bar-service').style.width = `${Math.min(m.service, 100)}%`;
  $('bar-loss').style.width = `${game.arrived ? Math.max(5, 100 - m.lossRate * 5) : 0}%`;
  $('bar-backlog').style.width = `${Math.min(100, m.backlog / 2)}%`;
  $('bar-budget').style.width = `${m.budget / START_BUDGET * 100}%`;
  $('shift-clock').textContent = clock(game.tick);
  $('clock-label').textContent = !started ? 'PRONTO PARA COMEÇAR' : paused ? 'TURNO PAUSADO' : game.tick >= SHIFT_LENGTH ? 'TURNO FINALIZADO' : 'TURNO EM ANDAMENTO';
  $('timeline-fill').style.width = `${game.tick / SHIFT_LENGTH * 100}%`;
  $('pause-button').disabled = !started || game.tick >= SHIFT_LENGTH;
  $('pause-button').innerHTML = paused ? '▶ &nbsp; RETOMAR' : 'Ⅱ &nbsp; PAUSAR';
  renderDecision();
  renderStage();
  renderEvents();
}

function showResult() {
  const m = getMetrics(game), b = baseline.metrics;
  $('result-grade').textContent = getGrade(m.score);
  $('result-score').textContent = `${m.score} PONTOS`;
  const delta = m.score - b.score;
  const prefix = delta > 0 ? `Você ganhou ${delta} pontos em relação ao turno sem intervenção.` : delta === 0 ? 'Sua pontuação ficou igual à do turno sem intervenção.' : `Sua pontuação ficou ${-delta} pontos abaixo do turno sem intervenção.`;
  $('result-summary').textContent = `${prefix} ${Object.keys(game.decisions).length} de ${INCIDENTS.length} ocorrências receberam uma decisão.`;
  const rows = [
    ['Volumes concluídos', fmt(game.completed), fmt(baseline.game.completed)],
    ['Entregas no prazo', `${fmt(m.service, 1)}%`, `${fmt(b.service, 1)}%`],
    ['Perdas por mil', fmt(m.lossRate, 1), fmt(b.lossRate, 1)],
    ['Fila no encerramento', fmt(m.backlog), fmt(b.backlog)],
    ['Pontuação geral', fmt(m.score), fmt(b.score)],
  ];
  $('result-rows').innerHTML = rows.map(([label, actual, reference]) => `<div class="result-row"><span>${label}</span><strong>${actual}</strong><small>${reference}</small></div>`).join('');
  $('result-overlay').hidden = false;
  $('play-again').focus();
}

function doTick() {
  if (!started || paused || game.tick >= SHIFT_LENGTH) return;
  advanceGame(game);
  const newIncident = INCIDENTS.find(i => i.at === game.tick);
  if (newIncident) { selected = newIncident.station; renderer.setSelected(selected); }
  renderHUD();
  if (game.tick === SHIFT_LENGTH) showResult();
}

function start() {
  $('start-overlay').hidden = true;
  started = true; paused = false;
  $('pause-button').disabled = false;
  renderHUD();
  (window.innerWidth < 700 ? document.querySelector('.play-area') : document.querySelector('.kpi-grid')).scrollIntoView({ behavior: 'smooth', block: 'start' });
}

function restart() {
  game = createGame();
  renderer.setGame(game);
  selected = 0; renderer.setSelected(0); renderer.resetCamera();
  started = false; paused = false;
  $('result-overlay').hidden = true;
  $('help-overlay').hidden = true;
  $('start-overlay').hidden = false;
  renderHUD();
  $('start-button').focus();
}

function closeHelp() {
  $('help-overlay').hidden = true;
  paused = helpWasPaused;
  renderHUD();
  $('help-button').focus();
}

$('start-button').addEventListener('click', start);
$('restart-button').addEventListener('click', restart);
$('play-again').addEventListener('click', restart);
$('close-result').addEventListener('click', () => { $('result-overlay').hidden = true; });
$('pause-button').addEventListener('click', () => { paused = !paused; renderHUD(); });
$('help-button').addEventListener('click', () => {
  helpWasPaused = paused;
  paused = true;
  $('help-overlay').hidden = false;
  renderHUD();
  $('close-help').focus();
});
$('close-help').addEventListener('click', closeHelp);
$('help-ok').addEventListener('click', closeHelp);
$('decision-content').addEventListener('click', event => {
  if (event.target.closest('#show-report')) { showResult(); return; }
  const button = event.target.closest('[data-action]');
  if (!button) return;
  if (chooseAction(game, button.dataset.incident, button.dataset.action)) renderHUD();
});
$('zoom-in').addEventListener('click', () => renderer.adjustZoom(.10));
$('zoom-out').addEventListener('click', () => renderer.adjustZoom(-.10));
$('reset-camera').addEventListener('click', () => renderer.resetCamera());
$('alert-jump').addEventListener('click', () => $('decision-content').scrollIntoView({ behavior: 'smooth', block: 'center' }));
$('scene').addEventListener('keydown', event => {
  if (event.key === 'ArrowRight' || event.key === 'ArrowDown') { selected = (selected + 1) % STATIONS.length; event.preventDefault(); }
  else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') { selected = (selected + STATIONS.length - 1) % STATIONS.length; event.preventDefault(); }
  else return;
  renderer.setSelected(selected); renderStage();
});
document.addEventListener('visibilitychange', () => { if (document.hidden && started && game.tick < SHIFT_LENGTH) { paused = true; renderHUD(); } });
document.addEventListener('keydown', event => { if (event.key === 'Escape' && !$('help-overlay').hidden) closeHelp(); });
setInterval(doTick, 1000);
renderHUD();

// Local-only test hook: production GitHub Pages never exposes simulation controls.
if (['localhost', '127.0.0.1'].includes(location.hostname)) {
  window.__turnoTest = { tick: doTick, get state() { return game; }, get metrics() { return getMetrics(game); } };
}
