import { STATIONS, getStageSnapshot } from './simulation.js';

const LOCATIONS = [
  { x: -4.3, y: -2.4, w: 2.4, d: 1.8, h: 1.18, id: '01' },
  { x: -1.55, y: -2.35, w: 2.5, d: 2.0, h: 1.58, id: '02' },
  { x: 1.38, y: -1.75, w: 2.2, d: 2.0, h: 1.30, id: '03' },
  { x: 3.23, y: 1.06, w: 2.55, d: 2.15, h: 1.35, id: '04' },
  { x: -.08, y: 2.55, w: 2.45, d: 1.85, h: 1.13, id: '05' },
];
const COLORS = [
  { top: '#d4f3e8', left: '#b1d6cf', front: '#e7faf3', accent: '#4dcbb1' },
  { top: '#dce7ff', left: '#b4c8e9', front: '#ebf1ff', accent: '#6d9af1' },
  { top: '#e9e0ff', left: '#c9bde7', front: '#f1eaff', accent: '#ac8cec' },
  { top: '#ffeadc', left: '#e2c6b1', front: '#fff2e9', accent: '#eea576' },
  { top: '#deeff7', left: '#b4d1de', front: '#f0f8fb', accent: '#7db8d5' },
];

export class SceneRenderer {
  constructor(canvas, wrap, onSelect) {
    this.canvas = canvas;
    this.wrap = wrap;
    this.ctx = canvas.getContext('2d');
    this.onSelect = onSelect;
    this.yaw = -.76;
    this.pitch = .72;
    this.zoom = 1;
    this.selected = 0;
    this.hover = -1;
    this.labels = [];
    this.drag = null;
    this.game = null;
    this.frame = this.frame.bind(this);
    this.resize = this.resize.bind(this);
    this.observer = new ResizeObserver(this.resize);
    this.observer.observe(wrap);
    this.attachEvents();
    this.resize();
    requestAnimationFrame(this.frame);
  }

  setGame(game) { this.game = game; }
  setSelected(index) { this.selected = index; }
  rotate(deltaX, deltaY) {
    this.yaw = Math.max(-1.24, Math.min(-.30, this.yaw + deltaX * .005));
    this.pitch = Math.max(.48, Math.min(.99, this.pitch + deltaY * .003));
  }
  adjustZoom(delta) { this.zoom = Math.max(.74, Math.min(1.55, this.zoom + delta)); }
  resetCamera() { this.yaw = -.76; this.pitch = .72; this.zoom = 1; }

  resize() {
    const rect = this.wrap.getBoundingClientRect();
    this.width = Math.max(1, rect.width);
    this.height = Math.max(1, rect.height);
    this.dpr = Math.min(window.devicePixelRatio || 1, 2);
    this.canvas.width = Math.round(this.width * this.dpr);
    this.canvas.height = Math.round(this.height * this.dpr);
  }

  attachEvents() {
    const tooltip = document.getElementById('stage-tooltip');
    this.canvas.addEventListener('pointerdown', e => {
      this.canvas.setPointerCapture(e.pointerId);
      this.drag = { x: e.clientX, y: e.clientY, moved: false };
    });
    this.canvas.addEventListener('pointermove', e => {
      const box = this.canvas.getBoundingClientRect();
      if (this.drag) {
        const dx = e.clientX - this.drag.x;
        const dy = e.clientY - this.drag.y;
        if (Math.abs(dx) + Math.abs(dy) > 2) this.drag.moved = true;
        if (this.drag.moved) this.rotate(dx, dy);
        this.drag.x = e.clientX;
        this.drag.y = e.clientY;
        tooltip.hidden = true;
      } else {
        this.hover = this.hitTest(e.clientX - box.left, e.clientY - box.top);
        this.canvas.style.cursor = this.hover >= 0 ? 'pointer' : 'grab';
        if (this.hover >= 0) {
          tooltip.hidden = false;
          tooltip.textContent = STATIONS[this.hover].name + ' ↗';
          tooltip.style.transform = `translate(${Math.min(this.width - 130, e.clientX - box.left + 12)}px, ${Math.max(8, e.clientY - box.top - 33)}px)`;
        } else tooltip.hidden = true;
      }
    });
    this.canvas.addEventListener('pointerup', e => {
      if (this.drag && !this.drag.moved) {
        const box = this.canvas.getBoundingClientRect();
        const hit = this.hitTest(e.clientX - box.left, e.clientY - box.top);
        if (hit >= 0) this.onSelect(hit);
      }
      this.drag = null;
    });
    this.canvas.addEventListener('pointercancel', () => { this.drag = null; });
    this.canvas.addEventListener('pointerleave', () => { this.hover = -1; tooltip.hidden = true; });
    this.canvas.addEventListener('wheel', e => { e.preventDefault(); this.adjustZoom(e.deltaY < 0 ? .07 : -.07); }, { passive: false });
  }

  hitTest(x, y) {
    for (let i = this.labels.length - 1; i >= 0; i--) {
      const item = this.labels[i];
      if (x > item.left && x < item.right && y > item.top && y < item.bottom) return item.index;
    }
    // The entire building remains a usable target when labels are compact on phones.
    for (let i = LOCATIONS.length - 1; i >= 0; i--) {
      const loc = LOCATIONS[i], center = this.point(loc.x, loc.y, loc.h * .5);
      const reach = this.width < 540 ? 28 : 51;
      if (Math.abs(x - center.x) < reach && Math.abs(y - center.y) < reach * .7) return i;
    }
    return -1;
  }

  point(x, y, z = 0) {
    const scale = Math.min(this.width / 15.8, this.height / 11.9) * this.zoom;
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    const rx = x * c - y * s;
    const ry = x * s + y * c;
    return { x: this.width * .51 + rx * scale, y: this.height * .55 + ry * Math.sin(this.pitch) * scale - z * Math.cos(this.pitch) * scale };
  }

  polygon(points, fill, stroke, lineWidth = 1) {
    const c = this.ctx;
    c.beginPath();
    points.forEach((p, i) => i ? c.lineTo(p.x, p.y) : c.moveTo(p.x, p.y));
    c.closePath();
    if (fill) { c.fillStyle = fill; c.fill(); }
    if (stroke) { c.strokeStyle = stroke; c.lineWidth = lineWidth; c.stroke(); }
  }

  box(x, y, z, w, d, h, colors, shadow = false) {
    const p = (dx, dy, dz) => this.point(x + dx * w / 2, y + dy * d / 2, z + dz);
    const a = p(-1, -1, 0), b = p(1, -1, 0), cc = p(1, 1, 0), d0 = p(-1, 1, 0);
    const at = p(-1, -1, h), bt = p(1, -1, h), ct = p(1, 1, h), dt = p(-1, 1, h);
    if (shadow) {
      const sc = this.ctx; sc.save(); sc.globalAlpha = .10; sc.filter = 'blur(10px)';
      this.polygon([this.point(x-w*.56,y-d*.56,.01),this.point(x+w*.60,y-d*.56,.01),this.point(x+w*.60,y+d*.60,.01),this.point(x-w*.56,y+d*.60,.01)], '#35547c');
      sc.restore();
    }
    this.polygon([a,d0,dt,at], colors.left, '#b7cad51c');
    this.polygon([d0,cc,ct,dt], colors.front, '#b7cad521');
    this.polygon([at,bt,ct,dt], colors.top, '#ffffff8c');
    return { a, b, cc, d0, at, bt, ct, dt };
  }

  line(a, b, color, width = 1, dash) {
    const c = this.ctx; c.beginPath(); c.moveTo(a.x,a.y); c.lineTo(b.x,b.y);
    c.strokeStyle = color; c.lineWidth = width; c.lineCap = 'round'; c.setLineDash(dash || []); c.stroke(); c.setLineDash([]);
  }

  drawGround(time) {
    const c = this.ctx;
    const grad = c.createLinearGradient(0,0,this.width,this.height);
    grad.addColorStop(0,'#e6f2f4'); grad.addColorStop(.55,'#edf4f4'); grad.addColorStop(1,'#f5f1e9');
    c.fillStyle = grad; c.fillRect(0,0,this.width,this.height);
    c.save(); c.globalAlpha = .13;
    for(let n=0;n<18;n++) {
      const x=(n*131+71)%this.width, y=(n*107+37)%this.height;
      c.beginPath(); c.arc(x,y,n%3===0?2.1:1.3,0,Math.PI*2); c.fillStyle='#5c85b8'; c.fill();
    }
    c.restore();
    this.box(0,0,-.22,15,11.2,.22,{top:'#f9fcfb',left:'#c7d9dc',front:'#d8e7e6'},true);
    for (let x=-7;x<=7;x++) this.line(this.point(x,-5.5,.015),this.point(x,5.5,.015),'#b5c9d329',.7);
    for (let y=-5;y<=5;y++) this.line(this.point(-7.5,y,.015),this.point(7.5,y,.015),'#b5c9d329',.7);
    // Street, loading bays and perimeter elements keep the map readable as a place.
    this.polygon([this.point(-6.9,4.0,.02),this.point(6.9,4.0,.02),this.point(6.9,4.75,.02),this.point(-6.9,4.75,.02)],'#e8eef1');
    this.line(this.point(-6.8,4.38,.03),this.point(6.8,4.38,.03),'#b7cadb',2,[10,13]);
    const small = [ [-6.4,-4.4],[-5.8,2.9],[5.3,-3.6],[5.7,3.7],[-4.6,3.8],[.25,-4.3] ];
    small.forEach(([x,y],i)=>{
      this.box(x,y,0,.35,.35,.22,{top:i%2?'#d7f2e4':'#d7e8f5',left:'#bed1d1',front:'#cce1dc'});
      const top=this.point(x,y,.36); c.beginPath(); c.arc(top.x,top.y,5,0,Math.PI*2); c.fillStyle=i%2?'#a2d7be':'#9cc6d8'; c.fill();
    });
    // Small moving vehicles on the front access lane.
    const vX=-6.8+(time*.00072%1)*13.6;
    this.box(vX,4.39,.04,.65,.39,.20,{top:'#6f9fe9',left:'#416abd',front:'#b4d2f8'});
    this.box(vX-.18,4.39,.23,.21,.32,.20,{top:'#d6effb',left:'#a1c4d7',front:'#e5f6fa'});
  }

  drawConnections(time) {
    const c=this.ctx;
    for(let i=0;i<LOCATIONS.length-1;i++) {
      const from=LOCATIONS[i],to=LOCATIONS[i+1];
      const a=this.point(from.x,from.y,.04),b=this.point(to.x,to.y,.04);
      c.save(); c.shadowColor='#8bb7d7'; c.shadowBlur=12;
      this.line(a,b,'#d6e3e8',21); c.restore();
      this.line(a,b,'#f7faf9',13);
      this.line(a,b,'#98b8cc',1,[5,8]);
      for(let k=0;k<3;k++) {
        const t=((time*.00019+k/3-i*.13)%1+1)%1;
        const x=from.x+(to.x-from.x)*t, y=from.y+(to.y-from.y)*t;
        this.box(x,y,.08,.23,.23,.20,{top:k===1?'#efaa79':'#5d83e6',left:'#5278c4',front:'#b7c8ef'});
      }
    }
  }

  drawBuilding(index,time) {
    const loc=LOCATIONS[index],palette=COLORS[index],station=STATIONS[index],game=this.game;
    const snapshot=game?getStageSnapshot(game,index):null;
    const active=!!snapshot && (snapshot.queue>Math.max(45,snapshot.cap*2) || snapshot.scanner || snapshot.sorter);
    const selected=this.selected===index;
    const c=this.ctx;
    if(active||selected) {
      const halo=this.point(loc.x,loc.y,.04);
      c.save(); c.globalAlpha=active?.25+.07*Math.sin(time/400):.16;
      c.beginPath(); c.ellipse(halo.x,halo.y,76,35,.35,0,Math.PI*2);
      c.fillStyle=active?'#ee9c65':'#4875f4'; c.filter='blur(12px)';c.fill();c.restore();
    }
    const main=this.box(loc.x,loc.y,.03,loc.w,loc.d,loc.h,palette,true);
    // A roof line, skylights and a raised functional block make each station distinct.
    this.line(main.at,main.bt,'#ffffffba',2);
    this.line(main.bt,main.ct,'#ffffff8a',1);
    this.box(loc.x-.31,loc.y-.12,loc.h+.04,.62,.57,index===1?.23:.16,{top:'#f8fcff',left:'#b7d2df',front:'#d8eafa'});
    if(index===1) {
      this.box(loc.x+.5,loc.y-.1,loc.h+.04,.33,.82,.25,{top:'#7d9cef',left:'#5777c7',front:'#9db4f1'});
      this.box(loc.x+.5,loc.y+.43,loc.h+.04,.33,.32,.25,{top:'#7d9cef',left:'#5777c7',front:'#9db4f1'});
    }
    if(index===4) {
      this.box(loc.x+.52,loc.y-.13,loc.h+.04,.42,.82,.31,{top:'#a8d2e3',left:'#7ba7ba',front:'#c5e5ee'});
    }
    // Bays on the near-facing wall.
    for(let n=-1;n<=1;n++) {
      const cx=loc.x+n*loc.w*.28, yy=loc.y+loc.d/2+.008;
      this.polygon([this.point(cx-.24,yy,.12),this.point(cx+.24,yy,.12),this.point(cx+.24,yy,.56),this.point(cx-.24,yy,.56)],'#bfd6e5','#ffffffad');
      this.line(this.point(cx-.18,yy,.33),this.point(cx+.18,yy,.33),'#ffffffac',1);
    }
    // Low equipment in front of the station.
    if(index===0||index===3) {
      for(let j=0;j<2;j++) this.box(loc.x-.45+j*.68,loc.y+loc.d/2+.5,.01,.43,.43,.43,{top:'#edc89b',left:'#c4a078',front:'#e0b78a'});
    }
    if(index===2) {
      for(let j=0;j<3;j++) this.box(loc.x-.65+j*.52,loc.y+loc.d/2+.4,.02,.34,.34,.18,{top:'#e2cfff',left:'#b7a0dd',front:'#d2bef1'});
    }
    // Each HC currently available at the station appears as a small worker on the apron.
    if(game && index<4) {
      const workers=game.workers.filter(w=>w.station===index&&w.availableAt<=game.tick);
      workers.forEach((worker,j)=>{
        const x=loc.x-.53+(j%4)*.35,y=loc.y+loc.d/2+.87+Math.floor(j/4)*.28;
        const feet=this.point(x,y,.03),head=this.point(x,y,.34);
        this.line(feet,head,worker.hired?'#286baf':'#308f86',3.5);
        c.beginPath();c.arc(head.x,head.y,3.2,0,Math.PI*2);
        c.fillStyle=worker.hired?'#5b83e6':'#4dcbb1';c.fill();
      });
    }
    const roof=this.point(loc.x,loc.y,loc.h+.17);
    c.save(); c.shadowColor=active?'#f09257':'#829abd';c.shadowBlur=active?24:11;
    c.beginPath();c.arc(roof.x,roof.y,active?9:6,0,Math.PI*2);c.fillStyle=active?'#f69d60':palette.accent;c.fill();c.restore();
    const compact=this.width<540;
    const labelW=compact?54:124;
    const labelY=roof.y-(compact&&(index===1||index===3)?72:50);
    this.labels.push({index,left:roof.x-labelW/2,right:roof.x+labelW/2,top:labelY,bottom:labelY+30});
    c.save(); c.shadowColor='#5c718b33';c.shadowBlur=12;c.shadowOffsetY=4;
    c.fillStyle=active?'#fff4e9':selected?'#eaf0ff':'#ffffffed';
    c.strokeStyle=active?'#efb37f':selected?'#8cacfb':'#cfdee6';c.lineWidth=1;
    c.beginPath();c.roundRect(roof.x-labelW/2,labelY,labelW,30,7);c.fill();c.stroke();c.restore();
    c.fillStyle=active?'#e88a4d':palette.accent;c.beginPath();c.arc(roof.x-labelW/2+(compact?8:12),labelY+15,compact?3:4,0,Math.PI*2);c.fill();
    c.font=`700 ${compact?7.5:10}px system-ui, sans-serif`;c.fillStyle='#273c5d';c.textAlign='left';
    const mobileNames=['ENTR.','SORT.','QUAL.','SAÍDA','ROTA'];
    c.fillText(compact?mobileNames[index]:station.short.toUpperCase(),roof.x-labelW/2+(compact?13:22),labelY+18);
    const count=game?.queues[index].length||0;
    if(!compact) { c.font='700 9px ui-monospace, monospace';c.fillStyle=active?'#b96e43':'#8a9ab0';c.textAlign='right';c.fillText(String(count).padStart(2,'0'),roof.x+labelW/2-9,labelY+18); }
  }

  frame(time) {
    const c=this.ctx;
    c.setTransform(this.dpr,0,0,this.dpr,0,0);
    c.clearRect(0,0,this.width,this.height);
    this.labels=[];
    this.drawGround(time);
    this.drawConnections(time);
    const order=LOCATIONS.map((l,i)=>({i,depth:l.x*Math.sin(this.yaw)+l.y*Math.cos(this.yaw)})).sort((a,b)=>a.depth-b.depth);
    order.forEach(({i})=>this.drawBuilding(i,time));
    requestAnimationFrame(this.frame);
  }
}
