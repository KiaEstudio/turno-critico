import { createGame, advanceWindow, moveWorker, hireWorker, buyAction, registerHypothesis, getMetrics, getGrade, getStageSnapshot, getAnalytics, runBaseline, STATIONS, SIGNALS, ACTIONS, SHIFT_LENGTH, CONTRACT_TARGET } from './simulation.js';
import { SceneRenderer } from './scene.js';

const $=id=>document.getElementById(id);
const fmt=(n,d=0)=>Number(n).toLocaleString('pt-BR',{minimumFractionDigits:d,maximumFractionDigits:d});
const money=c=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(c/100);
const clock=t=>`${String(Math.floor(t/60)).padStart(2,'0')}:${String(t%60).padStart(2,'0')}`;
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const baseline=runBaseline();
let game=createGame(), started=false, selected=0, selectedWorker=null, tab='fluxo', traceQuery='';
const renderer=new SceneRenderer($('scene'),$('scene-wrap'),index=>selectStage(index));
renderer.setGame(game);

function selectStage(index) {
  selected=index; renderer.setSelected(index); renderControls(); renderData();
}
function setFeedback(message) {
  $('action-feedback').textContent=message;
}
function renderSignals() {
  const visible=SIGNALS.filter(s=>game.tick>=s.at);
  $('signal-count').textContent=visible.length;
  $('signal-list').innerHTML=visible.length?visible.map(s=>{
    const hypothesis=game.hypotheses[s.id];
    const active=game.tick<s.until && !(s.id==='scanner'&&game.repairs.scanner) && !(s.id==='sorter'&&game.repairs.sorter);
    return `<article class="signal ${active?'':'resolved'}"><div class="signal-top"><span class="signal-time">${clock(s.at)} · ${STATIONS[s.station].name.toUpperCase()}</span><span class="signal-status">${active?'SINAL ATIVO':'HISTÓRICO'}</span></div><h3>${s.title}</h3><p>${s.detail}</p><div class="hypothesis"><label for="hyp-${s.id}">SUA HIPÓTESE</label><select id="hyp-${s.id}" data-hypothesis="${s.id}" ${!started||game.tick===SHIFT_LENGTH?'disabled':''}><option value="">Selecione após investigar</option>${[['demanda','Demanda'],['equipe','Equipe'],['equipamento','Equipamento'],['qualidade','Qualidade']].map(([id,label])=>`<option value="${id}" ${hypothesis===id?'selected':''}>${label}</option>`).join('')}</select></div></article>`;
  }).join(''):`<div class="signal-empty"><span>✳</span><div><strong>Nenhum sinal ainda.</strong><p>Avance o turno para observar o comportamento inicial da operação.</p></div><span class="empty-index">00 / 04</span></div>`;
}
function renderControls() {
  const snapshot=getStageSnapshot(game,selected), station=STATIONS[selected], m=getMetrics(game);
  $('selected-name').textContent=station.name;
  $('selected-stats').innerHTML=`<div><strong>${fmt(snapshot.queue)}</strong><span>NA FILA</span></div><div><strong>${fmt(snapshot.cap)}</strong><span>CAP / MIN</span></div><div><strong>${selected===4?'—':snapshot.headcount}</strong><span>HCs ATIVOS</span></div><div><strong>${fmt(snapshot.losses)}</strong><span>PERDAS</span></div>`;
  $('staff-count').textContent=`${game.workers.length} pessoas · ${money(game.workers.reduce((sum,w)=>sum+(w.hired?17:12),0))}/min`;
  $('worker-list').innerHTML=game.workers.map(w=>{
    const transit=w.availableAt>game.tick;
    return `<button type="button" class="worker ${w.id===selectedWorker?'selected':''} ${transit?'transit':''}" data-worker="${w.id}" aria-pressed="${w.id===selectedWorker}" title="${w.name} · ${STATIONS[w.station].name}"><span class="worker-badge">${w.id.slice(2)}</span><span><strong>${w.name}</strong><small>${transit?`Em ${w.availableAt-game.tick} min`:STATIONS[w.station].short}</small></span></button>`;
  }).join('');
  const worker=game.workers.find(w=>w.id===selectedWorker);
  $('move-controls').innerHTML=worker?`<div class="move-heading">MOVER ${escape(worker.name.toUpperCase())} PARA</div><div class="move-targets">${STATIONS.slice(0,4).map((s,i)=>`<button type="button" data-move="${i}" ${!started||game.tick===SHIFT_LENGTH||worker.availableAt>game.tick||worker.station===i||game.workers.filter(w=>w.station===worker.station&&w.availableAt<=game.tick).length<=1?'disabled':''}>${s.name}</button>`).join('')}</div>`:'<p class="move-placeholder">Selecione um HC para ver os destinos.</p>';
  $('hire-button').disabled=!started||game.tick===SHIFT_LENGTH||selected===4||game.workers.length>=12||m.cash<2200;
  $('action-list').innerHTML=Object.entries(ACTIONS).map(([id,a])=>{
    const allowed=a.stationLimit.includes(selected);
    const pending=game.effects.some(e=>e.station===selected&&e.kind===id&&(e.start>game.tick||(id==='auditoria'&&e.end>game.tick)));
    const limit=id==='upgrade'&&snapshot.upgrades>=2;
    return `<button type="button" class="action" data-action="${id}" ${!started||game.tick===SHIFT_LENGTH||!allowed||pending||limit||m.cash<a.cost?'disabled':''}><span><strong>${a.label}</strong><small>${a.description}</small></span><b>${money(a.cost)} <i>↗</i></b></button>`;
  }).join('');
}
function chart(series,color,max) {
  if(!series.length) return '<div class="chart-empty">Avance o turno para formar a série temporal.</div>';
  const top=Math.max(1,max||Math.max(...series)),width=600,height=130;
  const points=series.map((v,i)=>`${12+(i/(Math.max(1,series.length-1)))*(width-24)},${height-12-v/top*(height-24)}`).join(' ');
  return `<svg viewBox="0 0 600 130" role="img" aria-label="Evolução dos últimos ${series.length} minutos"><path d="M12 118 H588 M12 65 H588 M12 12 H588" class="chart-grid"/><polyline points="${points}" fill="none" stroke="${color}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round"/>${series.map((v,i)=>`<circle cx="${12+(i/(Math.max(1,series.length-1)))*(width-24)}" cy="${height-12-v/top*(height-24)}" r="2.5" fill="${color}"/>`).join('')}</svg>`;
}
function renderFlow() {
  const window=Number($('window-size').value),rows=getAnalytics(game,window),series=game.history.slice(-window);
  const s=getStageSnapshot(game,selected);
  $('data-content').innerHTML=`<div class="data-intro"><div><span class="data-kicker">FLUXO / ÚLTIMOS ${window} MIN</span><h3>Onde a fila realmente nasce?</h3><p>Compare capacidade da equipe, limite da máquina e vazão processada. A entrada de uma etapa é a saída da anterior.</p></div><div class="focus-chip"><i style="background:${STATIONS[selected].color}"></i> FOCO: ${STATIONS[selected].name.toUpperCase()}</div></div>
  <div class="chart-card"><div class="chart-heading"><strong>Fila em ${STATIONS[selected].name}</strong><span>${fmt(s.queue)} VOLUMES AGORA · MAIS ANTIGO: ${s.oldest} MIN</span></div>${chart(series.map(r=>r.queue[selected]),STATIONS[selected].color)}</div>
  <div class="table-wrap"><table class="flow-table"><thead><tr><th>ETAPA</th><th>HCs</th><th>ENTRADAS</th><th>PROCESSADOS</th><th>HC / MIN</th><th>MÁQ / MIN</th><th>FILA</th><th>Δ FILA</th><th>PERDAS</th></tr></thead><tbody>${rows.map((r,i)=>{const x=getStageSnapshot(game,i);return `<tr class="${i===selected?'focus':''}"><td><button type="button" data-stage="${i}"><i style="background:${STATIONS[i].color}"></i>${r.station} ↗</button></td><td>${i===4?'—':r.headcount}</td><td>${fmt(r.arrived)}</td><td>${fmt(r.processed)}</td><td>${i===4?'—':x.staffCap}</td><td>${x.machineCap}</td><td><strong>${fmt(r.queue)}</strong></td><td class="${r.queueDelta>0?'negative':''}">${r.queueDelta>0?'+':''}${r.queueDelta}</td><td>${r.losses}</td></tr>`}).join('')}</tbody></table></div><p class="table-note">HC/min e máquina/min mostram o limite atual. Processados, entradas e perdas mostram a janela selecionada; a fila mostra o estado atual.</p>`;
}
function renderQuality() {
  const window=Number($('window-size').value),recent=game.history.slice(-window);
  const sum=(stage)=>recent.reduce((n,r)=>n+r.losses[stage],0);
  const sample=game.shipments.filter(p=>p.state==='lost'&&p.history.at(-1).tick>game.tick-window).slice(-8).reverse();
  const scanner=recent.length?Math.round(recent.reduce((n,r)=>n+r.scan,0)/recent.length):98;
  const highLost=sample.filter(p=>p.highValue).length;
  $('data-content').innerHTML=`<div class="data-intro"><div><span class="data-kicker">QUALIDADE / ÚLTIMOS ${window} MIN</span><h3>A perda tem endereço.</h3><p>Rastreie o estágio e o perfil dos volumes. A amostra abaixo é real dentro da simulação, não uma dica de resposta.</p></div><div class="focus-chip">LEITURA NO RECEBIMENTO · ${scanner}%</div></div><div class="quality-grid"><div class="quality-feature"><small>PERDAS NESTA JANELA</small><strong>${recent.reduce((n,r)=>n+r.losses.reduce((a,b)=>a+b,0),0)}</strong><span>${fmt(getMetrics(game).lossRate,1)} por mil no turno</span></div><div class="quality-feature"><small>AMOSTRA DE ALTO VALOR</small><strong>${highLost}/${sample.length}</strong><span>Perdas recentes exibidas abaixo</span></div><div class="quality-feature"><small>COBERTURA DE SCAN</small><strong>${scanner}%</strong><span>Média no recebimento nesta janela</span></div></div><div class="loss-bars">${STATIONS.map((s,i)=>`<div><span>${s.name}</span><div class="loss-track"><i style="width:${sum(i)?Math.max(5,100*sum(i)/Math.max(1,...STATIONS.map((_,j)=>sum(j)))):0}%;background:${s.color}"></i></div><b>${sum(i)}</b></div>`).join('')}</div><h4>Amostra recente de perdas</h4><div class="table-wrap"><table class="flow-table"><thead><tr><th>ID DO VOLUME</th><th>PERFIL</th><th>ÚLTIMA ETAPA</th><th>MINUTO</th></tr></thead><tbody>${sample.length?sample.map(p=>`<tr><td>${p.id}</td><td>${p.highValue?'Alto valor':'Padrão'}</td><td>${STATIONS[p.history.at(-1).stage].name}</td><td>${clock(p.history.at(-1).tick)}</td></tr>`).join(''):'<tr><td colspan="4">Sem perdas na janela. Avance ou amplie o período.</td></tr>'}</tbody></table></div>`;
}
function renderCash() {
  const m=getMetrics(game),rows=[
    ['Receita por volumes entregues',m.revenue,'positive'],['Bônus de contrato ≥ 26/min',m.bonus,'positive'],['Salários acumulados',-m.wages,'negative'],['Intervenções e contratações',-m.actionCost,'negative'],['Custo de perdas',-m.lossCost,'negative'],['Obrigação fixa do turno',-m.fixedDue,'negative'],['Pendências se fechar agora',-m.backlogCost,'negative']
  ];
  $('data-content').innerHTML=`<div class="data-intro"><div><span class="data-kicker">CAIXA / RESULTADO</span><h3>O custo de cada minuto.</h3><p>R$ 200 é capital inicial. Resultado é o que a operação gerou depois de todas as despesas.</p></div><div class="focus-chip">CAIXA ATUAL · ${money(m.cash)}</div></div><div class="finance-layout"><div class="ledger"><div class="ledger-head"><span>DEMONSTRATIVO</span><span>VALOR</span></div>${rows.map(([name,value,tone])=>`<div class="ledger-row"><span>${name}</span><b class="${tone}">${value>0?'+':''}${money(value===0?0:value)}</b></div>`).join('')}<div class="ledger-total"><span>RESULTADO ${game.settled?'FINAL':'SE FECHAR AGORA'}</span><strong class="${m.profit>=0?'positive':'negative'}">${money(m.profit)}</strong></div></div><div class="finance-aside"><span>COMO A RECEITA ENTRA</span><p>Volume no prazo: R$ 0,24 (alto valor: R$ 0,31). Atrasado: R$ 0,09. Bônus: R$ 0,80 ao concluir ao menos 26 volumes em um minuto. Perda: R$ 0,85 (alto valor: R$ 3,50). HC inicial: R$ 0,12/min; contratado: R$ 0,17/min.</p><b>${fmt(game.completed)} ENTREGAS · ${fmt(game.lost)} PERDAS</b></div></div><h4>Decisões registradas</h4><div class="decision-log">${game.decisions.length?game.decisions.slice().reverse().map(d=>`<div><time>${clock(d.tick)}</time><span>${escape(d.detail)}</span></div>`).join(''):'<p>Nenhuma intervenção registrada até aqui.</p>'}</div>`;
}
function traceResults() {
  const term=traceQuery.trim().toUpperCase();
  const list=term?game.shipments.filter(p=>p.id.includes(term)).slice(-8).reverse():game.shipments.slice(-8).reverse();
  return `<div class="table-wrap"><table class="flow-table"><thead><tr><th>ID</th><th>PERFIL</th><th>STATUS</th><th>ENTRADA</th><th>ÚLTIMO REGISTRO</th></tr></thead><tbody>${list.length?list.map(p=>`<tr><td><button data-trace="${p.id}" type="button" class="trace-link">${p.id} ↗</button></td><td>${p.highValue?'Alto valor':'Padrão'}</td><td>${p.state==='active'?'Em fluxo':p.state==='lost'?'Perda':'Concluído'}</td><td>${clock(p.entered)}</td><td>${STATIONS[p.history.at(-1).stage].name} · ${clock(p.history.at(-1).tick)}</td></tr>`).join(''):'<tr><td colspan="5">Nenhum volume encontrado.</td></tr>'}</tbody></table></div>`;
}
function renderTrace() {
  $('data-content').innerHTML=`<div class="data-intro"><div><span class="data-kicker">RASTREIO / AMOSTRA</span><h3>Do volume à causa.</h3><p>Pesquise um ID e acompanhe cada passagem. As primeiras entradas aparecem ao avançar o turno.</p></div></div><div class="trace-search"><label for="trace-input">BUSCAR VOLUME</label><input id="trace-input" type="search" placeholder="Ex.: AUR-00042" value="${escape(traceQuery)}" autocomplete="off"></div><div id="trace-results">${traceResults()}</div><div id="trace-detail" class="trace-detail"></div>`;
}
function renderData() {
  if(tab==='fluxo') renderFlow();
  else if(tab==='qualidade') renderQuality();
  else if(tab==='caixa') renderCash();
  else renderTrace();
}
function renderEvents() {
  $('event-feed').innerHTML=game.events.slice(0,8).map(e=>`<li class="${e.type}"><time>${clock(e.tick)}</time><span>${escape(e.text)}</span></li>`).join('');
}
function renderHUD() {
  const m=getMetrics(game);
  $('kpi-profit-label').textContent=game.settled?'01 / RESULTADO FINAL':'01 / RESULTADO PROJETADO';
  $('kpi-profit').textContent=game.tick?money(m.profit):'—';
  $('kpi-profit').classList.toggle('negative',m.profit<0&&game.tick>0);
  $('kpi-cash').textContent=money(m.cash);
  $('kpi-service').textContent=game.completed?`${fmt(m.service,1)}%`:'—';
  $('kpi-loss').textContent=game.arrived?fmt(m.lossRate,1):'—';
  $('kpi-backlog').textContent=fmt(m.backlog);
  $('shift-clock').innerHTML=`${clock(game.tick)} <small>/ 01:30</small>`;
  $('timeline-fill').style.width=`${game.tick/SHIFT_LENGTH*100}%`;
  $('contract-rule').textContent=`META ${CONTRACT_TARGET}/MIN · ÚLTIMO MINUTO: ${game.history.at(-1)?.out[4]||0} · BÔNUS: ${money(m.bonus)}`;
  $('clock-label').textContent=!started?'PRONTO PARA COMEÇAR':game.tick===SHIFT_LENGTH?'TURNO FINALIZADO':`${SHIFT_LENGTH-game.tick} MIN RESTANTES`;
  $('advance-button').disabled=!started;
  $('advance-button').innerHTML=game.tick===SHIFT_LENGTH?'VER FECHAMENTO ↗':`AVANÇAR ${Math.min(5,SHIFT_LENGTH-game.tick)} MIN ↗`;
  renderSignals();renderControls();renderData();renderEvents();
}
function showResult() {
  const m=getMetrics(game),b=baseline.metrics,grade=getGrade(m);
  $('result-grade').textContent=grade;
  $('result-score').textContent=`${m.score} / 100 PONTOS`;
  $('result-title').innerHTML=m.profit>0?'A operação<br><em>fechou no azul.</em>':'A operação<br><em>fechou no vermelho.</em>';
  $('result-summary').textContent=`${m.profit>0?'Lucro':'Déficit'} de ${money(Math.abs(m.profit))}. Você tomou ${game.decisions.length} decisões; ${game.completed} volumes concluídos e ${game.queues.reduce((n,q)=>n+q.length,0)} pendentes no fim.`;
  const rows=[
    ['Resultado líquido',money(m.profit),money(b.profit)],
    ['Caixa final',money(m.cash),money(b.cash)],
    ['Concluídos',fmt(m.completed),fmt(b.completed)],
    ['No prazo',`${fmt(m.service,1)}%`,`${fmt(b.service,1)}%`],
    ['Perdas / mil',fmt(m.lossRate,1),fmt(b.lossRate,1)],
    ['Pendentes',fmt(m.backlog),fmt(b.backlog)],
    ['Nota',String(m.score),String(b.score)]
  ];
  $('result-rows').innerHTML=rows.map(([label,actual,reference])=>`<div class="result-row"><span>${label}</span><strong>${actual}</strong><small>${reference}</small></div>`).join('');
  $('result-hypotheses').innerHTML=SIGNALS.map(s=>`<div class="cause-row"><span>${s.title}</span><b>Sua hipótese: ${game.hypotheses[s.id]||'não registrada'}</b><strong>Causa: ${s.cause}</strong></div>`).join('');
  $('result-overlay').hidden=false; $('play-again').focus();
}
function restart() {
  game=createGame(); started=false; selected=0;selectedWorker=null;tab='fluxo';traceQuery='';
  renderer.setGame(game);renderer.setSelected(0);renderer.resetCamera();
  $('result-overlay').hidden=true;$('help-overlay').hidden=true;$('start-overlay').hidden=false;
  document.querySelectorAll('.tab').forEach(t=>{const active=t.dataset.tab==='fluxo';t.classList.toggle('active',active);t.setAttribute('aria-selected',String(active))});
  setFeedback('');renderHUD();$('start-button').focus();
}
function act(result,success) {
  setFeedback(result?success:'Não foi possível executar. Confira caixa, limite e disponibilidade.');
  if(result) renderHUD();
}
$('start-button').addEventListener('click',()=>{started=true;$('start-overlay').hidden=true;renderHUD();document.querySelector('.kpis').scrollIntoView({behavior:'smooth'})});
$('advance-button').addEventListener('click',()=>{if(!started||game.tick>=SHIFT_LENGTH){if(game.tick===SHIFT_LENGTH)showResult();return}advanceWindow(game,5);renderHUD();if(game.tick===SHIFT_LENGTH)showResult()});
$('restart-button').addEventListener('click',restart);
$('play-again').addEventListener('click',restart);
$('close-result').addEventListener('click',()=>{$('result-overlay').hidden=true;$('data-workbench').scrollIntoView({behavior:'smooth'})});
$('help-button').addEventListener('click',()=>{$('help-overlay').hidden=false;$('close-help').focus()});
for(const id of ['close-help','help-ok']) $(id).addEventListener('click',()=>{$('help-overlay').hidden=true;$('help-button').focus()});
$('signal-list').addEventListener('change',e=>{if(e.target.matches('[data-hypothesis]')) registerHypothesis(game,e.target.dataset.hypothesis,e.target.value)});
$('worker-list').addEventListener('click',e=>{const button=e.target.closest('[data-worker]');if(button){selectedWorker=selectedWorker===button.dataset.worker?null:button.dataset.worker;renderControls()}});
$('move-controls').addEventListener('click',e=>{const button=e.target.closest('[data-move]');if(!button)return;const worker=game.workers.find(w=>w.id===selectedWorker);const moved=moveWorker(game,selectedWorker,Number(button.dataset.move));if(moved)selectedWorker=null;act(moved,`${worker?.name||'HC'} em deslocamento. Chegada em 2 min.`)});
$('hire-button').addEventListener('click',()=>act(hireWorker(game,selected),`HC contratado para ${STATIONS[selected].name}. Disponível em 5 min.`));
$('action-list').addEventListener('click',e=>{const button=e.target.closest('[data-action]');if(button)act(buyAction(game,button.dataset.action,selected),`${ACTIONS[button.dataset.action].label} solicitada para ${STATIONS[selected].name}.`)});
$('window-size').addEventListener('change',renderData);
document.querySelector('.data-tabs').addEventListener('click',e=>{const button=e.target.closest('[data-tab]');if(!button)return;tab=button.dataset.tab;document.querySelectorAll('.tab').forEach(t=>{const active=t===button;t.classList.toggle('active',active);t.setAttribute('aria-selected',String(active))});renderData()});
$('data-content').addEventListener('click',e=>{const stage=e.target.closest('[data-stage]');if(stage){selectStage(Number(stage.dataset.stage));return}const volume=e.target.closest('[data-trace]');if(volume){const p=game.shipments.find(x=>x.id===volume.dataset.trace);if(p)$('trace-detail').innerHTML=`<h4>${p.id} · ${p.highValue?'Alto valor':'Padrão'}</h4><ol>${p.history.map(x=>`<li><time>${clock(x.tick)}</time><span>${STATIONS[x.stage].name} · ${x.event}</span></li>`).join('')}</ol>`;}});
$('data-content').addEventListener('input',e=>{if(e.target.id==='trace-input'){traceQuery=e.target.value;$('trace-results').innerHTML=traceResults();$('trace-detail').innerHTML=''}});
$('zoom-in').addEventListener('click',()=>renderer.adjustZoom(.1));
$('zoom-out').addEventListener('click',()=>renderer.adjustZoom(-.1));
$('reset-camera').addEventListener('click',()=>renderer.resetCamera());
$('scene').addEventListener('keydown',e=>{if(['ArrowRight','ArrowDown','ArrowLeft','ArrowUp'].includes(e.key)){e.preventDefault();selectStage((selected+(['ArrowRight','ArrowDown'].includes(e.key)?1:STATIONS.length-1))%STATIONS.length)}});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('help-overlay').hidden){$('help-overlay').hidden=true;$('help-button').focus()}});
renderHUD();
