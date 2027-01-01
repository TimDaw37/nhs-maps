// Shared engine for the newer maps. Each page sets window.MAP (measures, wording, framing); data.json holds the series, geo.json the outlines.
const C=window.MAP,get=f=>fetch(f).then(r=>{if(!r.ok)throw Error(f+' '+r.status);return r.json()});
let D,G;try{[D,G]=await Promise.all([get('data.json'),get('geo.json')])}catch(e){document.getElementById('land3d').hidden=false;document.getElementById('land3d').innerHTML='<div class="msg">The figures could not be loaded. Please reload the page.</div>';throw e}
const $=i=>document.getElementById(i), css=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim();
const MON=['January','February','March','April','May','June','July','August','September','October','November','December'];
const lv=(x,m)=>Math.asinh((x-m.std)/m.h0)/Math.asinh(m.mx/m.h0);   // height and colour: minutes from the standard, compressed at the top as in GB Power Flow
const mName=(m,short)=>{if(m.length>7)return m.replace('-',' to ');const [y,k]=m.split('-');return (short?MON[k-1].slice(0,3):MON[k-1])+' '+y};
const fmt=v=>v==null?'no data':cur().f(v);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const OP=C.opts?Object.keys(C.opts):[''],S={meas:Object.keys(C.meas)[0],opt:OP[0],dim:'3d',t:0,sel:null,unit:''};
const key=()=>S.meas+(C.opts?'.'+S.opt:''),cur=()=>C.m[key()],per=()=>D.per[key()],T=()=>S.t,pName=(i,sh)=>mName(per()[i],sh);
S.unit=cur().unit;S.t=per().length-1;
const cache=new Map(),dec=(s,k,id)=>{let x=cache.get(id);if(!x)cache.set(id,x=s.split(',').map(q=>q===''?null:+q/k));return x};
const sv=(o,c)=>dec(D[o][key()][c],cur().div,o+key()+c),serA=c=>sv('v',c),serE=()=>dec(D.nat[key()],cur().div,'nat'+key());
const shaky=c=>+!!(C.shaky&&C.shaky(S.unit,c));
const rows=()=>Object.entries(D.units[S.unit]).map(([c,n])=>({c,n,s:(D.short||{})[c]||n,v:serA(c)[T()],w:shaky(c)}));
const eng=()=>serE()[T()];
function setKey(f){const p=per()[T()];f();const i=per().indexOf(p);S.t=i<0?per().length-1:i;if(S.unit!==cur().unit){S.unit=cur().unit;S.sel=null;$('find').value=''}draw()}

// ---- grid and field (after the landscape view in GB Power Flow)
const VB=G.view, CELL=C.cell||2.5, SIG=C.sigma||12, W=Math.ceil(VB[2]/CELL), H=Math.ceil(VB[3]/CELL), grids={}, P2={};
const path=(k,d)=>P2[k]||(P2[k]=new Path2D(d));
function blur(f,sig){const r=Math.ceil(sig*3),k=[];let ks=0;for(let i=-r;i<=r;i++){const q=Math.exp(-i*i/(2*sig*sig));k.push(q);ks+=q}
  const t=new Float32Array(W*H),o=new Float32Array(W*H);
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){let s=0;for(let d=Math.max(-r,-x);d<=Math.min(r,W-1-x);d++)s+=f[y*W+x+d]*k[d+r];t[y*W+x]=s/ks}
  for(let x=0;x<W;x++)for(let y=0;y<H;y++){let s=0;for(let d=Math.max(-r,-y);d<=Math.min(r,H-1-y);d++)s+=t[(y+d)*W+x]*k[d+r];o[y*W+x]=s/ks}
  return o}
function grid(u){if(grids[u])return grids[u];const cv=document.createElement('canvas');cv.width=W;cv.height=H;const x=cv.getContext('2d',{willReadFrequently:true}),z=new Int16Array(W*H).fill(-1),keys=Object.keys(G[u]),best=new Uint8Array(W*H);
  keys.forEach((c,k)=>{x.setTransform(1,0,0,1,0,0);x.clearRect(0,0,W,H);x.setTransform(1/CELL,0,0,1/CELL,-VB[0]/CELL,-VB[1]/CELL);x.fill(path(u+c,G[u][c]));const a=x.getImageData(0,0,W,H).data;for(let i=0;i<W*H;i++)if(a[i*4+3]>best[i]&&a[i*4+3]>90){best[i]=a[i*4+3];z[i]=k}});
  const cen=keys.map((c,k)=>{let sx=0,sy=0,n=0;for(let i=0;i<W*H;i++)if(z[i]===k){sx+=i%W;sy+=i/W|0;n++}sx/=n;sy/=n;let b=0,bd=1e9;for(let i=0;i<W*H;i++)if(z[i]===k){const d=(i%W-sx)**2+((i/W|0)-sy)**2;if(d<bd){bd=d;b=i}}return b});
  return grids[u]={z,keys,cen}}
function field(){const g=grid(S.unit),m=cur(),val={},f=new Float32Array(W*H),q=new Float32Array(W*H),v=new Float32Array(W*H),on=new Uint8Array(W*H);
  rows().forEach(r=>val[r.c]=r.v);
  for(let i=0;i<W*H;i++){const k=g.z[i],x=k<0?null:val[g.keys[k]];if(x!=null){on[i]=1;q[i]=1;f[i]=lv(x,m)}}
  const a=blur(f,SIG/CELL),b=blur(q,SIG/CELL);for(let i=0;i<W*H;i++)v[i]=on[i]||(g.z[i]>=0&&b[i]>.002)?a[i]/b[i]:0;return {v,on}}   // areas without data sit at their neighbours' height, painted grey
const RAMP=[[-1,[13,43,82]],[-.55,[38,88,150]],[-.2,[103,152,204]],[-.03,[168,198,224]],[0,[206,214,200]],[.03,[186,211,156]],[.2,[146,187,104]],[.45,[216,191,114]],[.7,[154,106,60]],[1,[243,238,230]]];
const col=v=>{v=Math.max(-1,Math.min(1,v));for(let i=1;i<RAMP.length;i++)if(v<=RAMP[i][0]){const [a,c]=RAMP[i-1],[b,d]=RAMP[i],t=(v-a)/(b-a);return c.map((q,k)=>q+(d[k]-q)*t)}return RAMP[9][1]};
function paint({v,on},flat){const cv=document.createElement('canvas');cv.width=W;cv.height=H;const x=cv.getContext('2d'),im=x.createImageData(W,H);
  // colour spreads two cells past the coast, then the outline clips it, so no pale fringe shows
  const src=new Int32Array(W*H).map((_,i)=>on[i]?i:-1);for(let p=0;p<2;p++){const o=src.slice();for(let i=W+1;i<W*H-W-1;i++)if(o[i]<0)for(const d of[1,-1,W,-W,W+1,W-1,-W-1,1-W])if(o[i+d]>=0){src[i]=o[i+d];break}}
  const at=(i,j)=>on[j]?v[j]:v[i];
  for(let i=0;i<W*H;i++){const s=src[i];if(s<0)continue;const nx=-(at(s,s+1)-at(s,s-1))*30,ny=-(at(s,s+W)-at(s,s-W)*1)*30,sh=Math.max(0,(-.6*nx-.6*ny+.53)/Math.hypot(nx,ny,1))/.53,c=col(v[s]),m=flat?1:.62+.42*Math.min(sh,1.35);for(let k=0;k<3;k++)im.data[i*4+k]=Math.min(255,c[k]*m);im.data[i*4+3]=255}
  x.putImageData(im,0,0);return cv}
function contours({v,on}){const m=cur(),X=i=>VB[0]+(i+.5)*CELL,Y=j=>VB[1]+(j+.5)*CELL,out=[];let hi=0,lo=0;for(const q of v){if(q>hi)hi=q;if(q<lo)lo=q}
  for(let n=-40;n<40;n++){const l=lv(m.std+n*m.step,m);if(l<lo||l>hi)continue;let d='';for(let j=0;j<H-1;j++)for(let i=0;i<W-1;i++){const p=j*W+i;if(!on[p]||!on[p+1]||!on[p+W]||!on[p+W+1])continue;const a=v[p]-l,b=v[p+1]-l,c=v[p+W+1]-l,e=v[p+W]-l,t=[];
    if(a>0!==b>0)t.push([X(i)+CELL*a/(a-b),Y(j)]);if(b>0!==c>0)t.push([X(i+1),Y(j)+CELL*b/(b-c)]);if(e>0!==c>0)t.push([X(i)+CELL*e/(e-c),Y(j+1)]);if(a>0!==e>0)t.push([X(i),Y(j)+CELL*a/(a-e)]);
    for(let k=0;k+1<t.length;k+=2)d+=`M${t[k][0].toFixed(1)} ${t[k][1].toFixed(1)}L${t[k+1][0].toFixed(1)} ${t[k+1][1].toFixed(1)}`}if(d)out.push([n,d])}return out}

// one drawn surface serves both views
function surface(F,flat,k){const cv=document.createElement('canvas');cv.width=VB[2]*k;cv.height=VB[3]*k;const x=cv.getContext('2d'),all=new Path2D();if(!flat){x.fillStyle=css('--sea');x.fillRect(0,0,cv.width,cv.height)}x.setTransform(k,0,0,k,-VB[0]*k,-VB[1]*k);
  x.lineJoin='round';x.strokeStyle='rgba(60,60,60,.45)';x.lineWidth=.8;x.fillStyle=css('--abroad');G.other.forEach((d,i)=>{const p=path('o'+i,d);x.stroke(p);x.fill(p)});
  for(const c in G[S.unit])all.addPath(path(S.unit+c,G[S.unit][c]));
  x.strokeStyle=flat?'#857c6e':'rgba(20,20,20,.85)';x.lineWidth=flat?5.6:2.2;x.stroke(all);x.fillStyle=css('--nodata');x.fill(all);x.save();x.clip(all);x.imageSmoothingQuality='high';x.drawImage(paint(F,flat),VB[0],VB[1],W*CELL,H*CELL);x.restore();
  for(const [n,d] of contours(F)){x.lineWidth=n?.6:1.7;x.strokeStyle=n?'rgba(40,30,20,.36)':'rgba(20,20,20,.8)';x.stroke(new Path2D(d))}
  x.lineWidth=.5;x.strokeStyle='rgba(20,20,20,.3)';x.stroke(all);
  if(S.sel&&G[S.unit][S.sel]){x.lineWidth=2.6;x.strokeStyle='#0b0b0b';x.stroke(path(S.unit+S.sel,G[S.unit][S.sel]))}
  return cv}

// ---- 3D
let T3=null,load=null,F=null;const box=$('land3d'),ZK=C.zk||85,V3=Object.assign({h:680,w:860,mh:600,mw:640,ox:-50,mox:38,oz:30},C.view3d);
const three=()=>load||(load=Promise.race([Promise.all([import('three'),import('three/addons/controls/OrbitControls.js')]),new Promise((_,r)=>setTimeout(()=>r(Error('timed out')),20000))]));
async function draw3d(){if(!T3){if(!box.firstChild)box.innerHTML='<div class="msg">Loading 3D view…</div>';let H3,OC,ren;
    try{[H3,{OrbitControls:OC}]=await three();if(T3)return draw3d();ren=new H3.WebGLRenderer({antialias:true})}catch(e){load=null;S.dim='2d';sync();draw();$('note').textContent='The 3D view could not start on this device, so this is the flat view.';return}
    ren.setPixelRatio(Math.min(2,devicePixelRatio));box.innerHTML='';box.appendChild(ren.domElement);
    const sc=new H3.Scene(),cam=new H3.PerspectiveCamera(35,1,5,6000),geo=new H3.PlaneGeometry(W*CELL,H*CELL,W-1,H-1),mat=new H3.MeshLambertMaterial({alphaTest:.5}),mesh=new H3.Mesh(geo,mat);mesh.rotation.x=-Math.PI/2;sc.add(mesh);
    sc.add(new H3.HemisphereLight(0xffffff,0x8a8a80,1.6));const sun=new H3.DirectionalLight(0xffffff,1.7);sun.position.set(-600,600,-500);sc.add(sun);
    const ctl=new OC(cam,ren.domElement);ctl.maxPolarAngle=Math.PI*.46;ctl.minDistance=120;ctl.maxDistance=3200;ctl.screenSpacePanning=false;
    const render=()=>{sc.background=new H3.Color(css('--sea'));ren.render(sc,cam);labels()};ctl.addEventListener('change',render);
    const size=()=>{const r=box.getBoundingClientRect();if(!r.width)return;ren.setSize(r.width,r.height,false);cam.aspect=r.width/r.height;cam.updateProjectionMatrix();if(!size.touched){const wide=innerWidth>900,d=Math.max(wide?V3.h:V3.mh,(wide?V3.w:V3.mw)/cam.aspect)/(2*Math.tan(17.5*Math.PI/180)),t=40*Math.PI/180,ox=wide?V3.ox:V3.mox;cam.position.set(ox,d*Math.cos(t),V3.oz+d*Math.sin(t));ctl.target.set(ox,0,V3.oz);ctl.update()}render()};
    ctl.addEventListener('start',()=>size.touched=1);
    T3={H3,cam,geo,mat,mesh,render,size};new ResizeObserver(size).observe(box)}
  if(S.dim!=='3d')return;const p=T3.geo.attributes.position;for(let i=0;i<p.count;i++)p.setZ(i,Math.max(-1,Math.min(1.5,F.v[i]))*ZK);p.needsUpdate=true;T3.geo.computeVertexNormals();
  if(T3.mat.map)T3.mat.map.dispose();const t=new T3.H3.CanvasTexture(surface(F,true,2.6));t.colorSpace=T3.H3.SRGBColorSpace;t.anisotropy=8;T3.mat.map=t;T3.mat.needsUpdate=true;T3.size()}
function drawFlat(){const s=$('flat');s.setAttribute('viewBox',vb().join(' '));const u=surface(F,false,2.2).toDataURL();s.innerHTML=`<image href="${u}" x="${VB[0]}" y="${VB[1]}" width="${VB[2]}" height="${VB[3]}"/>`;labels()}

// ---- labels, hover, picking
const V2=Object.assign({w:600,cx:368,e:672},C.flat);
function fit2(){const r=$('stage').getBoundingClientRect(),w=r.width||1,h=r.height||1,k=Math.min(w/V2.w,h/VB[3]),cx=innerWidth>900?Math.max(V2.cx-145/k,V2.e-w/2/k):V2.cx;return {k,x:cx-w/2/k,y:VB[1]+VB[3]/2-h/2/k,w:w/k,h:h/k}}
const vb=()=>{const q=fit2();return [q.x,q.y,q.w,q.h]};
function place(c){const g=grid(S.unit),i=g.cen[g.keys.indexOf(c)],gx=i%W,gy=i/W|0,r=$('stage').getBoundingClientRect();
  if(S.dim==='3d'&&T3){const v=new T3.H3.Vector3(-W*CELL/2+gx*CELL,Math.min(1.5,F.v[i])*ZK,-H*CELL/2+gy*CELL).project(T3.cam);return [(v.x+1)/2*r.width,(1-v.y)/2*r.height]}
  const q=fit2();return [(VB[0]+(gx+.5)*CELL-q.x)*q.k,(VB[1]+(gy+.5)*CELL-q.y)*q.k]}
function labels(){const R=rows().filter(r=>r.v!=null&&(!r.w||r.c===S.sel)).sort((a,b)=>b.v-a.v);if(!R.length){$('labels').innerHTML='';return}
  const want=[...new Set([S.sel,R[0].c,R.at(-1).c,...(R.length>3?[R[1].c,R.at(-2).c]:[])])].map(c=>R.find(r=>r.c===c)).filter(Boolean),put=[],L=$('labels'),w=L.clientWidth,wide=innerWidth>900;
  L.innerHTML=want.map(r=>`<div class="${r.c===S.sel?'sel':''}">${esc(r.s)}<br><b>${fmt(r.v)}</b></div>`).join('');
  [...L.children].forEach((e,i)=>{let [x,y]=place(want[i].c);y-=9;const a=e.offsetWidth/2+3,h=e.offsetHeight+10,b=[x-a,y-h,x+a,y];const clash=put.some(q=>b[0]<q[2]&&b[2]>q[0]&&b[1]<q[3]&&b[3]>q[1])||b[0]<(wide&&(y<210||y>L.clientHeight-170)?280:0)||b[2]>w||b[1]<0;if(clash)e.remove();else{put.push(b);e.style.left=x+'px';e.style.top=y+'px'}})}
function hit(e){const r=$('stage').getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;let gx,gy;
  if(S.dim==='3d'){if(!T3)return null;const c=new T3.H3.Raycaster();c.setFromCamera(new T3.H3.Vector2(x/r.width*2-1,1-y/r.height*2),T3.cam);const o=c.ray.origin,d=c.ray.direction;   // march the ray down to the height grid
    for(let t=(ZK*1.65-o.y)/d.y;;t+=2){const p=o.clone().addScaledVector(d,t);gx=Math.round((p.x+W*CELL/2)/CELL);gy=Math.round((p.z+H*CELL/2)/CELL);if(p.y<-80)return null;if(gx<0||gy<0||gx>=W||gy>=H){continue}if(p.y<=Math.min(1.5,F.v[gy*W+gx])*ZK+.5)break}}
  else{const q=fit2();gx=Math.floor((x/q.k+q.x-VB[0])/CELL);gy=Math.floor((y/q.k+q.y-VB[1])/CELL);if(gx<0||gy<0||gx>=W||gy>=H)return null}
  const g=grid(S.unit),k=g.z[gy*W+gx];return k<0?null:g.keys[k]}
let down=null;const st=$('stage');
st.addEventListener('pointerdown',e=>{down=[e.clientX,e.clientY];$('tip').hidden=true});
st.addEventListener('pointerup',e=>{if(down&&Math.hypot(e.clientX-down[0],e.clientY-down[1])<5)select(hit(e));down=null});
st.addEventListener('pointerleave',()=>$('tip').hidden=true);
st.addEventListener('pointermove',e=>{if(down||e.pointerType==='touch')return;const c=hit(e),t=$('tip');if(!c){t.hidden=true;return}const r=rows().find(q=>q.c===c),m=cur(),b=st.getBoundingClientRect();
  t.innerHTML=`<b>${esc(r.n)}</b><br>${r.v==null?'No comparable figure':`${fmt(r.v)}${m.of||''}<br>${m.d(Math.abs(r.v-m.std))} ${r.v>m.std?'above':'below'} ${m.k}`}${rng(c)}`;t.hidden=false;t.style.left=Math.min(e.clientX-b.left+14,b.width-t.offsetWidth-6)+'px';t.style.top=Math.max(4,e.clientY-b.top-t.offsetHeight-10)+'px'});
function rng(c){if(!D.lo)return '';const a=sv('lo',c)[T()],b=sv('hi',c)[T()];return a==null?'':`<br>Likely range ${cur().f(a).replace(' years','')} to ${cur().f(b)}${shaky(c)?'<br>Very uncertain: small population':''}`}
function select(c){S.sel=c===S.sel?null:c;draw()}

// ---- panel
function panel(){const m=cur(),R=rows(),all=R.filter(r=>r.v!=null).sort((a,b)=>b.v-a.v),ok=all.filter(r=>!r.w),e=eng(),met=ok.filter(r=>r.v<=m.std).length,a=ok[0],z=ok.at(-1);
  const q=S.sel&&R.find(r=>r.c===S.sel),tile=[[C.nation,e==null?'no data':fmt(e),e==null?'':Math.abs(e-m.std)<.05?'at sea level':m.d(Math.abs(e-m.std))+(e>m.std?' above ':' below ')+m.k],m.count(met,ok.length,C.noun[S.unit])];
  if(ok.length)tile.push([m.hi||'Highest',fmt(a.v),esc(a.n)],[m.low||'Lowest',fmt(z.v),esc(z.n)]);
  $('tiles').innerHTML=ok.length?tile.map(t=>`<div class="tile"><div class="k">${t[0]}</div><div class="v">${t[1]}</div><div class="n">${t[2]}</div></div>`).join(''):'<p class="hint">No figures for this period.</p>';
  const lo=m.from||0,mx=Math.max(...all.map(r=>r.v),m.std)*(lo?1:1.02),pct=v=>Math.max(0,(v-lo)/(mx-lo)*100);
  $('liT').textContent=C.noun[S.unit][0].toUpperCase()+C.noun[S.unit].slice(1)+', '+m.first;$('liN').textContent=m.n+', '+pName(T())+'. The red line is sea level ('+m.s+').'+(lo?' Bars start at '+m.f(lo)+'.':'')+' Choose an area to follow it.';
  const f=$('find').value.trim().toLowerCase();$('find').hidden=R.length<60;
  $('list').innerHTML=[...all,...R.filter(r=>r.v==null)].filter(r=>!f||r.n.toLowerCase().includes(f)).map(r=>`<button type="button" data-c="${r.c}" class="${r.c===S.sel?'sel':''}" aria-pressed="${r.c===S.sel}"><span>${esc(r.n)}${r.w&&r.v!=null?' <span class="hint">very uncertain</span>':''}</span><span class="t">${r.v==null?'':`<i style="width:${pct(r.v)}%;background:rgb(${col(lv(r.v,m)).map(q=>q*.86|0)})"></i><s style="left:${pct(m.std)}%"></s>`}</span><span class="n">${fmt(r.v).replace(' years','')}</span></button>`).join('')||'<p class="hint">No area with that name.</p>';
  $('hosp').innerHTML=q&&C.detail?C.detail({c:S.sel,n:esc(q.n),D,unit:S.unit,esc}):'';
  chart()}
$('find').oninput=panel;
$('list').onclick=e=>{const b=e.target.closest('button');if(b)select(b.dataset.c)};
let cx=null;
function chart(){const s=$('chart'),w=s.clientWidth,h=170,m=cur(),P=per(),E=serE(),sel=S.sel&&{s:(D.short||{})[S.sel]||D.units[S.unit][S.sel]},A=sel?serA(S.sel):null;if(!w)return;
  const V0=[m.std,...E,...(A||[])].filter(q=>q!=null),big=Math.max(...V0),low=m.from?Math.min(...V0):0,tick=m.tick.find(q=>(big-low)/q<=5)||20,top=Math.ceil(big/tick)*tick,bot=Math.floor(low/tick)*tick,L=36,R=w-8,x=i=>L+(R-L)*i/(P.length-1),y=v=>h-22-(h-34)*(v-bot)/(top-bot);cx={L,R,n:P.length,off:0};
  const line=(V,c,sw)=>{let d='',pen=0;V.forEach((v,i)=>{if(v==null){pen=0;return}d+=(pen?'L':'M')+x(i).toFixed(1)+' '+y(v).toFixed(1);pen=1});return `<path d="${d}" fill="none" stroke="${c}" stroke-width="${sw}" stroke-linejoin="round"/>`};
  let o='';for(let v=bot;v<=top+1e-9;v+=tick)o+=`<path d="M${L} ${y(v)}H${R}" stroke="var(--border)"/><text x="${L-6}" y="${y(v)+4}" text-anchor="end">${v+m.u}</text>`;
  const big9=P[0].length>7;P.forEach((p,i)=>{if(big9?(P.length-1-i)%(P.length>14?5:3)===0:p.endsWith('-01')&&(w>340||+p.slice(0,4)%2===1))o+=`<text x="${x(i)}" y="${h-5}" text-anchor="${i>P.length-1.5&&big9?"end":"middle"}">${p.slice(big9?5:0,big9?9:4)}</text>`});
  o+=`<path d="M${L} ${y(m.std)}H${R}" stroke="var(--std)" stroke-width="1.5" stroke-dasharray="5 4"/>`+line(E,sel?'var(--text-muted)':'var(--text-primary)',2)+(A?line(A,'var(--line)',2.2):'');
  const i=T();if(i>=0){o+=`<path d="M${x(i)} 8V${h-22}" stroke="var(--text-primary)" stroke-opacity=".45"/>`;for(const [V,c] of[[E,sel?'var(--text-muted)':'var(--text-primary)'],[A,'var(--line)']])if(V&&V[i]!=null)o+=`<circle cx="${x(i)}" cy="${y(V[i])}" r="4.5" fill="${c}" stroke="var(--surface-1)" stroke-width="2"/>`}
  s.setAttribute('viewBox',`0 0 ${w} ${h}`);s.innerHTML=o;$('chT').textContent=m.n+(big9?', three years ending':', by month');
  $('keys').innerHTML=`<span><i style="border-color:${sel?'var(--text-muted)':'var(--text-primary)'}"></i>${C.nation}</span>${sel?`<span><i style="border-color:var(--line)"></i>${esc(sel.s||sel.n)}</span>`:''}<span><i style="border-color:var(--std);border-top-style:dashed"></i>Sea level, ${m.s}</span>`}
$('chart').onclick=e=>{const r=$('chart').getBoundingClientRect(),i=Math.round((e.clientX-r.left-cx.L)/(cx.R-cx.L)*(cx.n-1));stop();S.t=Math.max(0,Math.min(cx.n-1,i));draw()};

// ---- controls
function sync(){$('dim').querySelectorAll('button').forEach(b=>{const on=b.dataset.k===S.dim;b.classList.toggle('on',on);b.setAttribute('aria-pressed',on)});
  $('land3d').hidden=S.dim!=='3d';$('flat').style.display=S.dim==='3d'?'none':'';$('meas').value=S.meas;$('tf').value=S.opt;$('tf').hidden=!C.opts;
  const n=per().length-1;$('slide').max=n;$('slide').value=T();$('when').textContent=pName(T());$('prev').disabled=T()===0;$('next').disabled=T()===n;
  $('note').textContent=S.dim==='3d'?'Drag to turn, scroll or pinch to zoom. Tap an area to follow it.':'Point at an area for its figure. Tap to follow it.';if(C.note){const q=C.note(per()[T()],S.meas);if(q)$('note').textContent+=' '+q}
  const m=cur();$('legT').textContent=m.n;const c=$('ramp').getContext('2d'),lo=lv(m.ends[0],m),up=lv(m.ends.at(-1),m);for(let i=0;i<240;i++){c.fillStyle=`rgb(${col(lo+(up-lo)*i/239).map(Math.round)})`;c.fillRect(i,0,1,11)}
  $('ends').innerHTML=m.ends.map((q,i)=>`<span style="left:${Math.min(100,(lv(q,m)-lo)/(up-lo)*100)}%">${q===m.std?`<b>${q+m.u}</b>`:q+m.u+''}</span>`).join('');
  $('legN').textContent=m.leg+' Grey: no figure.'}
function draw(){F=field();sync();if(S.dim==='3d')draw3d();else drawFlat();panel()}
let timer=null;const stop=()=>{clearInterval(timer);timer=null;$('play').textContent='Play'};
const go=d=>{S.t=Math.max(0,Math.min(per().length-1,S.t+d));draw()};
$('meas').innerHTML=Object.entries(C.meas).map(([k,n])=>`<option value="${k}">${n}</option>`).join('');if(C.opts)$('tf').innerHTML=OP.map(k=>`<option value="${k}">${C.opts[k]}</option>`).join('');
$('play').onclick=()=>{if(timer)return stop();if(T()===per().length-1){S.t=0;draw()}$('play').textContent='Pause';timer=setInterval(()=>{go(1);if(T()===per().length-1)stop()},C.pace||320)};
$('prev').onclick=()=>{stop();go(-1)};$('next').onclick=()=>{stop();go(1)};$('slide').oninput=e=>{stop();S.t=+e.target.value;draw()};
$('dim').onclick=e=>{const k=e.target.dataset.k;if(k){S.dim=k;draw()}};
$('meas').onchange=e=>setKey(()=>S.meas=e.target.value);$('tf').onchange=e=>setKey(()=>S.opt=e.target.value);
const ro=new ResizeObserver(()=>{chart();if(S.dim==='2d'){$('flat').setAttribute('viewBox',vb().join(' '));labels()}});ro.observe($('chart'));ro.observe(st);
const mo=new MutationObserver(draw);mo.observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});matchMedia('(prefers-color-scheme:dark)').addEventListener('change',draw);
draw();
