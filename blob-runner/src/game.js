/* Canvas renderer and fixed-step controller. No external assets or network. */
(()=>{
'use strict';
const {operation,encounter,cancellation,signed,fits,signAllowed,LEVELS,DIFFICULTIES,makeLevel}=BlobMath;
let LEVEL=makeLevel(),selectedLevel=0,difficulty='standard',runSeed=1;
const $=id=>document.getElementById(id), canvas=$('game'),ctx=canvas.getContext('2d',{alpha:false});
const ui={notice:$('notice'),progress:$('progress')};
let W=0,H=0,dpr=1,half=0,horizon=0,near=0,unit=1;
const keys=new Set();let held=0,dragging=false,helpWasRunning=false;
let cameraX=0,dragCameraX=0;
let s,accumulator=0,last=0,time=0,draws=0,budget=180;
const timings=[],frameIntervals=[];
const spriteFrames=BlobArt.creatures(),sprites={1:spriteFrames[1][0],'-1':spriteFrames[-1][0]};
const formations=new Map();let visualDt=0;let armyBounds=[],armyLabels=[],placedLabels=[],decisionBounds=[];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const mix=(a,b,t)=>a+(b-a)*t;
function footprint(n,sc=1){const r=Math.max(2,Math.min(12,half*.033)*sc),cap=half*.76*sc;return {r,spread:cap*(1-Math.exp(-r*Math.sqrt(Math.max(0,n))*1.3/cap))};}
// Large armies share one lightweight shadow, not a second opaque blob swarm.
// Each rendered character is a single distinct unit.
// One pending frame at most. Idle canvases wake on state changes or resize.
let pending=false;
function schedule(){
 if(!pending){pending=true;requestAnimationFrame(frame);}
}
const widths=new Map();
function textWidth(text){
 const key=ctx.font+'|'+text;
 if(!widths.has(key)){
  if(widths.size>=256)widths.clear();
  widths.set(key,ctx.measureText(text).width);
 }
 return widths.get(key);
}
function resize(){widths.clear();schedule();const bounds=$('stage').getBoundingClientRect();W=bounds.width;H=bounds.height;dpr=Math.min(devicePixelRatio||1,1.5);canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);ctx.setTransform(dpr,0,0,dpr,0,0);half=Math.min(W*.30,H*.55);horizon=H*.22;near=H*.78;unit=Math.min(W/440,H/700,1.3);}
addEventListener('resize',resize);resize();
function project(x,d){const sc=1/(1+Math.max(-160,d)/510),far=1/(1+1670/510);return {x:W/2+(x-cameraX)*half*sc,y:horizon+(near-horizon)*(sc-far)/(1-far),sc};}
function round(x,y,w,h,r){ctx.beginPath();ctx.roundRect(x,y,w,h,r);}
function tag(x,y,text,color='#245d69',size=16,reserve=false){ctx.font=`800 ${size}px system-ui`;const width=textWidth(text)+18,height=size+13;if(reserve)decisionBounds.push({x1:x-width/2,y1:y-height/2,x2:x+width/2,y2:y+height/2});ctx.fillStyle='#17364820';round(x-width/2,y-height/2+3,width,height,7);ctx.fill();ctx.fillStyle=color;round(x-width/2,y-height/2,width,height,7);ctx.fill();ctx.strokeStyle='#ffffffdd';ctx.lineWidth=1.5;ctx.stroke();ctx.fillStyle='white';ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(text,x,y);}
function message(text){ui.notice.textContent=text;}
let gameMode='adventure',lap=0,firstSeed=1,entryLevel=0,peak=0,rushTime=0;
const stats=Arcade.profile;
const isCourse=()=>gameMode==='adventure'||gameMode==='endless';
function rememberPeak(){
 if(isCourse()&&s.mode==="running")peak=Math.max(peak,Math.abs(s.value));
}
const checkpointKey='integer-runner-v2-boss-checkpoint';let bossFrame=null;
function bossURL(){const url=new URL('boss.html',location.href);url.searchParams.set('v','2.1.4');return url;}
function saveCheckpoint(cp){try{localStorage.setItem(checkpointKey,JSON.stringify(cp));}catch(e){}}
function readCheckpoint(){try{const cp=JSON.parse(localStorage.getItem(checkpointKey));return cp&&Number.isSafeInteger(cp.value)&&cp.value!==0&&Math.abs(cp.value)<=1000000?cp:null;}catch(e){return null;}}
function launchBoss(value,only=false){
 peak=Math.max(peak,Math.abs(value));
 const cp={value,only,level:selectedLevel,difficulty,seed:runSeed,mode:gameMode,peak,rushTime};
 Arcade.record('peak',peak);
 if(gameMode==='adventure'||gameMode==='rush')saveCheckpoint(cp);s.mode='boss';keys.clear();held=0;
 const url=bossURL();url.searchParams.set('army',value);url.searchParams.set('embedded','1');
 url.searchParams.set('mode',gameMode);
 url.searchParams.set('level',selectedLevel);
 url.searchParams.set('seed',runSeed);
 bossFrame=document.createElement('iframe');
 bossFrame.onload=()=>bossFrame?.contentWindow.focus();bossFrame.src=url.href;bossFrame.title='Dr. Fin boss arena';bossFrame.allow='fullscreen';bossFrame.style.cssText='position:absolute;inset:0;width:100%;height:100%;border:0;z-index:30;background:#172d2c';$('stage').append(bossFrame);}
addEventListener('message',e=>{if(!bossFrame||e.source!==bossFrame.contentWindow||e.origin!==location.origin)return;
 if(!['integer-boss-menu','integer-boss-win'].includes(e.data?.type))return;
 bossFrame.remove();bossFrame=null;Arcade.refresh();canvas.focus();
 if(e.data.type==='integer-boss-menu'){reset();openMenu();return;}
 if(gameMode==='adventure'||gameMode==='rush')try{localStorage.removeItem(checkpointKey);}catch{}
 const {value,seconds,healed,biggest}=e.data;
 peak=Math.max(peak,biggest);Arcade.record('peak',peak);
 const best=Arcade.record(gameMode+selectedLevel,seconds,true);
 const badge=1|(!healed?2:0)|(seconds<=40?4:0);
 if(gameMode==='adventure'){
  stats.stars[selectedLevel]=(stats.stars[selectedLevel]||0)|badge;Arcade.save();
 }
 if(gameMode==='rush'){
  rushTime+=seconds;Arcade.record('rushCleared',selectedLevel+1);
  if(selectedLevel<6){selectedLevel++;launchBoss(12,true);return;}
 }
 const rating=gameMode==='adventure'?showStars(badge)+'  ·  ':'';
 stop(gameMode==='rush'?'Boss Rush complete!':value===0?'Perfect cancellation!':'Dr. Fin defeated!',
  gameMode==='rush'?'Seven bosses cleared · Successful fight time '+rushTime.toFixed(1)+' s · Best '+Arcade.record('rushTotal',rushTime,true).toFixed(1)+' s':rating+signed(value)+' remaining · Fight '+seconds.toFixed(1)+' s · Best '+best.toFixed(1)+' s'+(gameMode==='adventure'?' · '+(healed?'Fed Dr. Fin':'No healing'):' '),true);
});
 
function reset(start=false){
 last=0;accumulator=0;schedule();
 Arcade.clear();formations.clear();cameraX=0;dragCameraX=0;keys.clear();held=0;dragging=false;s={mode:start?'running':'ready',position:0,value:LEVEL.start,x:0,target:0,next:0,incoming:LEVEL.raiders.map(it=>({...it,z:it.meetZ*1.42+contactGap(LEVEL.start,it.v),original:it.v,optional:true,done:false})),spawned:[],passed:[],contacts:[],cancel:null,log:[],flash:0,end:false,won:false};
 $('pause').textContent='Pause';$('pauseVeil').hidden=true;ui.progress.style.width='0%';message(LEVEL.rows[0].title);rememberPeak();$('levelHud').textContent=gameMode==='endless'?`Bridge ${lap+1}`:`${selectedLevel+1} / ${LEVELS.length}`;sync();
}
function sync(){rememberPeak();canvas.setAttribute('aria-label',`Signed integer runner. Current army ${signed(s.value)}. Use left/right arrows or drag to steer.`);}
function stop(title,text,won=false){schedule();Arcade.record('peak',peak);
 if(gameMode==='endless'){
  const best=Arcade.record('bridges',lap);
  text+=' · Bridges cleared '+lap+' · Best '+best;
 }
 $('again').textContent=isCourse()?'Retry this layout  ·  R':'Play again  ·  R';
 s.mode='ended';s.end=true;s.won=won;$('nextLevel').hidden=gameMode!=="adventure"||!won||selectedLevel>=LEVELS.length-1;$('resultTag').textContent=won?'Level complete':'Run ended';$('resultTitle').textContent=title;$('resultText').textContent=text;$('history').parentElement.open=false;$('history').replaceChildren(...s.log.map(text=>{const d=document.createElement('div');d.textContent=text;return d;}));$('result').showModal();$('history').scrollTop=$('history').scrollHeight;($('nextLevel').hidden?$('again'):$('nextLevel')).focus();}
function pause(){last=0;schedule();if(s.mode==='running'){s.mode='paused';keys.clear();held=0;}else if(s.mode==='paused')s.mode='running';$('pause').textContent=s.mode==='paused'?'Resume':'Pause';$('pauseVeil').hidden=s.mode!=='paused';}
function log(text){s.log.push(text);message(text);}
function contactGap(a,b){return 20+Math.min(36,(Math.sqrt(Math.abs(a))+Math.sqrt(Math.abs(b)))*1.4);}
function finishContact(enemy){
 if(enemy.optional){enemy.done=true;s.contacts.push(enemy.id);formations.delete(enemy.id);return;}
 if(LEVEL.rows[enemy.row]?.type==='incoming')for(const other of s.incoming)if(other.row===enemy.row)other.done=true;
 enemy.done=true;s.branch=null;s.contacts.push(enemy.id);
 if(s.incoming.filter(e=>e.row===s.next).every(e=>e.done)){s.next++;}
}
function spawnCurrent(){
 const row=LEVEL.rows[s.next];if(!row||!['incoming','swarm'].includes(row.type)||s.spawned.includes(s.next))return;
 const items=row.type==='incoming'?row.items:[{id:row.id,x:0,v:row.v}];
 for(const it of items)s.incoming.push({...it,id:row.id+'-'+it.id,row:s.next,z:row.z,original:it.v,done:false});
 s.spawned.push(s.next);message(row.title);
}
function meet(enemy){
 const a=s.value,b=enemy.v;Arcade.burst(project(s.x,0),a*b>0,a+b);
 if(a*b>0){s.value=encounter(a,b);finishContact(enemy);log(`${signed(a)} joins ${signed(b)} → ${signed(s.value)}`);sync();return;}
 s.cancel={a,b,x:s.x,enemyId:enemy.id,elapsed:0,duration:difficulty==='fast'?.25:difficulty==='relaxed'?.43:.32,result:encounter(a,b),gap:enemy.z-s.position};
 log(`${signed(a)} meets ${signed(b)} · canceling at front contact`);
}
function updateIncoming(dt,forwardStep=0){
 const active=LEVEL.rows[s.next]?.type,row=LEVEL.rows[s.next];
 if(active==='incoming'&&s.position>=row.z-160&&!s.branch){s.branch=s.x<0?-1:1;s.target=s.branch*.52;}
 if(active==='incoming'&&s.branch){s.x=s.branch*Math.max(.38,Math.abs(s.x));s.target=s.branch*Math.max(.38,Math.abs(s.target));}
 for(const enemy of s.incoming){
  if(active==='incoming'&&(!s.branch||Math.sign(enemy.x)!==s.branch))continue;
  if(enemy.optional||enemy.done||!['incoming','swarm'].includes(active)||enemy.row!==s.next||s.cancel?.enemyId===enemy.id)continue;
  const d=enemy.z-s.position;
  if(d>LEVEL.view)continue;
  const gap=contactGap(s.value,enemy.v);
  // Direct route to the nearest part of the player's front, from this army's
  // own position. No road-center waypoint or separate lateral approach phase.
  const frontHalf=footprint(s.value).spread/half*.65;
  const targetX=clamp(enemy.x,s.x-frontHalf,s.x+frontHalf);
  const dx=(targetX-enemy.x)*180,dz=gap-(enemy.z-s.position+forwardStep);
  const length=Math.hypot(dx,dz),travel=Math.min(length,(LEVEL.speed*.42)*dt+forwardStep);
  if(length>.001){enemy.x+=dx/length*travel/180;enemy.z=s.position+Math.max(gap,enemy.z-s.position+forwardStep+dz/length*travel);}

 }
 if(s.cancel)return;
 const candidates=s.incoming.filter(enemy=>!enemy.optional&&!enemy.done&&enemy.row===s.next&&enemy.z-s.position<=contactGap(s.value,enemy.v)+.9)
 .filter(enemy=>Math.abs(enemy.x-s.x)<Math.min(.65,(footprint(s.value).spread+footprint(enemy.v).spread)/half+.035))
 .sort((a,b)=>(a.z-s.position)-(b.z-s.position)||Math.abs(a.x-s.x)-Math.abs(b.x-s.x));
 if(candidates.length)meet(candidates[0]);
}
// Flank groups advance toward the player as the bridge scrolls. Their
// fixed interception points leave time for steering before the next pad.
function updateRaiders(previousPosition){
 for(const enemy of s.incoming){
  if(!enemy.optional||enemy.done)continue;
  const remaining=enemy.meetZ-s.position;
  enemy.z=enemy.meetZ+contactGap(s.value,enemy.v)+remaining*.42;
  if(enemy.missed){
   if(enemy.z<s.position-80){enemy.done=true;formations.delete(enemy.id);}
   continue;
  }
  if(remaining>0||s.cancel?.enemyId===enemy.id)continue;
  if(s.cancel||s.end){enemy.missed=true;continue;}
  if(previousPosition<=enemy.meetZ&&Math.abs(s.x-enemy.x)<=.28){
   enemy.z=s.position+contactGap(s.value,enemy.v);
   meet(enemy);
  }else enemy.missed=true;
 }
}
function resolve(row){
 if(row.type==='gate'){
  const magnitude=Math.abs(s.value);log(`Gate: |${signed(s.value)}| = ${magnitude}; requires < ${row.capacity}`);
  if(fits(s.value,row.capacity)){
   if(gameMode==='endless'){
    lap++;Arcade.record('bridges',lap);
    loadTrack((entryLevel+lap)%LEVELS.length,(firstSeed+lap*1337)>>>0);
    Arcade.tone(true,true);
   }else launchBoss(s.value);
  }
  else stop('Too large to pass.',`|${signed(s.value)}| = ${magnitude}, which is not less than ${row.capacity}. The entire swarm stops. Revisit your earlier choices.`);
 }else if(row.type==='signGate'){
  const word=row.sign>0?'positive':'negative';
  if(!signAllowed(s.value,row.sign)){log(`${row.title}: ${signed(s.value)} blocked`);stop('Wrong sign at the gate.',`This gate requires a ${word} swarm. You arrived with ${signed(s.value)}. Use an earlier operation to change your sign.`);}
  else{s.passed.push(row.id);Arcade.burst(project(s.x,0),true,s.value);log(`${row.title}: ${signed(s.value)} passes`);}
 }else if(row.type==='pads'){
  // The space between the two pads is a genuine neutral lane.
  if(Math.abs(s.x)<.24)return;
  const item=row.items.reduce((best,it)=>Math.abs(it.x-s.x)<Math.abs(best.x-s.x)?it:best);
  const old=s.value;
  try{s.value=operation(old,item.op);}catch(e){stop('No whole-number swarm.',e.message);return;}
  Arcade.burst(project(s.x,0),Math.abs(s.value)>Math.abs(old),s.value);s.flash=.65;log(`${signed(old)} ${item.label} → ${signed(s.value)}`);sync();
  if(s.value===0)stop('Zero: no swarm left.','This operation made zero. Restart and keep a nonzero swarm.');
 }
}
function step(dt){
 if(s.mode!=='running')return;

 if(s.value===0&&!s.cancel){stop('Zero: no army left.','Your army reached zero. Restart to try another route.');return;}
 s.flash=Math.max(0,s.flash-dt);
 if(s.cancel){
  const c=s.cancel,enemy=s.incoming.find(e=>e.id===c.enemyId);c.elapsed+=dt;
  const q=cancellation(c.a,c.b,c.elapsed/c.duration);s.value=q.a;enemy.v=q.b;sync();
  if(s.value===0){s.cancel=null;formations.delete('player');log(`${signed(c.a)} + (${signed(c.b)}) = ${signed(c.result)} · Your army was exhausted.`);stop('Zero: no army left.','Your army reached zero at the impact point. The run ends even if the opposing army has survivors.');return;}
  // The impact is local: the other swarm still moves toward the group.
  updateIncoming(dt);
  if(c.elapsed>=c.duration){s.value=c.result;s.cancel=null;finishContact(enemy);sync();log(`${signed(c.a)} + (${signed(c.b)}) = ${signed(s.value)}`);if(s.value===0)stop('Zero: no swarm left.','Equal opposite quantities canceled completely. Steer toward the other approaching swarm on your next run.');}
  return;
 }
 const dir=(keys.has('ArrowRight')||keys.has('d')||keys.has('D')?1:0)-(keys.has('ArrowLeft')||keys.has('a')||keys.has('A')?1:0)+held;
 if(dir)s.target=clamp(s.target+dir*dt*2.4,-.76,.76);
 s.x+=(s.target-s.x)*Math.min(1,dt*16);
 const row=LEVEL.rows[s.next];
 if(row?.type==='gate'){s.target=0;s.x+=(0-s.x)*Math.min(1,dt*6);}
 spawnCurrent();
 const previousPosition=s.position;
 s.position+=LEVEL.speed*dt;
 // Keep the next operation ahead while homing swarms finish closing the gap.
 if(row&&['incoming','swarm'].includes(row.type))s.position=Math.min(s.position,row.hold);
 updateIncoming(dt,s.position-previousPosition);
 if(s.cancel||s.end)return;
 updateRaiders(previousPosition);
 if(s.cancel||s.end)return;
 for(const item of LEVEL.pickups){
  if(previousPosition<item.z&&s.position>=item.z&&Math.abs(s.x-item.x)<.1){
   const old=s.value,sum=old+item.v;
   Arcade.burst(project(s.x,0),old*item.v>0,sum);
   log(`${signed(old)} + (${signed(item.v)}) = ${signed(sum)}`);
   if(old*sum<=0){s.value=0;stop('Army exhausted',s.log.at(-1));return;}
   s.value=sum;sync();
  }
 }
 const next=LEVEL.rows[s.next];
 if(next&&['pads','gate','signGate'].includes(next.type)&&s.position>=next.z){s.position=next.z;s.next++;resolve(next);}
 ui.progress.style.width=`${Math.min(100,s.position/LEVEL.length*100)}%`;
}

function polygon(points,color){ctx.fillStyle=color;ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.fill();}
function scene(){RunEnvironment.draw(ctx,{W,H,theme:LEVEL.theme,project:(x,z)=>project(x,z-s.position),position:s.position,pair:LEVEL.rows.find(r=>r.type==='incoming')});}
// A stable disk of light visual particles, with no collision or pairwise physics.
// Local coordinates survive resize. Existing members keep their identities as the
// crowd grows; a delayed follow response creates a soft tail when steering.
function intersects(a,b,gap=5){return a.x1<b.x2+gap&&a.x2>b.x1-gap&&a.y1<b.y2+gap&&a.y2>b.y1-gap;}
function renderArmyLabels(){
 placedLabels=[];
 // Nearest groups are most important. Keep the player's value next to its
 // formation, then try compact local placements for oncoming groups.
 for(const label of armyLabels.sort((a,b)=>(a.key==='player'?-1:b.key==='player'?1:b.bounds.y2-a.bounds.y2))){
  ctx.font=`800 ${label.size}px system-ui`;const w=textWidth(label.text)+18,h=label.size+13;
  const x=clamp(label.x,w/2+5,W-w/2-5),above=label.bounds.y1-7-h/2,below=label.bounds.y2+7+h/2;
  const first=label.below?below:above,second=label.below?above:below;
  let box=null;
  for(const cy of [first,second,first-h-5,second+h+5]){
   for(const dx of [0,-w*.65,w*.65]){
    const cx=clamp(x+dx,w/2+5,W-w/2-5),candidate={x1:cx-w/2,x2:cx+w/2,y1:cy-h/2,y2:cy+h/2};
    if(candidate.y1<46||candidate.y2>H-12)continue;
    if(armyBounds.some(b=>intersects(candidate,b,3))||placedLabels.some(b=>intersects(candidate,b,3))||decisionBounds.some(b=>intersects(candidate,b,3)))continue;
    box=candidate;break;
   }
   if(box)break;
  }
  if(!box)continue;
  const cx=(box.x1+box.x2)/2,cy=(box.y1+box.y2)/2;
  tag(cx,cy,label.text,label.color,label.size);placedLabels.push({...box,key:label.key});
 }
}
// Geometry and depth order depend only on the visible unit count.
const layouts=new Map();
function formationLayout(count){
 if(layouts.has(count))return layouts.get(count);
 const points=Array.from({length:count},(_,i)=>{
  const theta=i*2.399963,rad=Math.sqrt((i+.5)/count);
  return {i,ux:Math.cos(theta)*rad,uy:Math.sin(theta)*rad,
   depth:Math.sin(theta)*Math.sqrt(i+.5),jitter:Math.sin(i*91.73)*.045,
   frequency:6.8+Math.sin(i*7.3)*.7};
 }).sort((a,b)=>a.depth-b.depth);
 layouts.set(count,points);
 return points;
}
function crowd(x,y,sc,value,cap=budget,label=true,feed=null,key='player'){
 const n=Math.abs(value),sign=value<0?-1:1,targetX=(x-W/2)/(half*sc)+cameraX;
 let v=formations.get(key);const fresh=!v;
 if(!v){v={mag:n,cx:targetX,particles:[],order:[],count:0};formations.set(key,v);}
 const dt=fresh?1:visualDt,blend=1-Math.exp(-dt*7);
 v.mag=mix(v.mag,n,blend);if(Math.abs(v.mag-n)<.02)v.mag=n;
 v.cx=mix(v.cx,targetX,1-Math.exp(-dt*15));
 const {r,spread}=footprint(v.mag,sc),count=Math.min(cap,Math.max(n?1:0,Math.round(v.mag)));
 const margin=clamp(1-(spread+r)/(half*sc),.08,.95),cx=clamp(v.cx,-margin,margin);
 if(n===0)return;
 const bounds={x1:Infinity,x2:-Infinity,y1:Infinity,y2:-Infinity,key};
 if(count!==v.count){v.count=count;v.order=formationLayout(count);}
 // Shared shadow helps a dense group read as grounded without doubling sprites.
 if(!feed && count>8){
  ctx.save();ctx.fillStyle='#17394125';ctx.beginPath();
  ctx.ellipse(W/2+(cx-cameraX)*half*sc,y+spread*.28,spread*.93,spread*.37,0,0,Math.PI*2);
  ctx.fill();ctx.restore();
 }
 let sumX=0,active=0;
 const followY=1-Math.exp(-dt*10),fade=1-Math.exp(-dt*12);
 for(const {i,ux,uy,jitter} of v.order){
  const tx=cx+(ux+jitter)*spread/(half*sc);
  let particle=v.particles[i];
  if(!particle){
   const lag=.76+(Math.sin(i*13.7)*.5+.5)*.59;
   particle={x:cx+(ux+jitter)*spread/(half*sc)*.78,vy:uy,alpha:0,
     lag,tail:(Math.sin(i*21.17)*.5+.5)<.15,phase:i*1.83};
   v.particles[i]=particle;
  }
  // Visual followers have varied delays; their center is corrected below.
  // None of these decorative positions affect gameplay collision checks.
  const follow=(particle.tail?8:14)*particle.lag;
  particle.x=mix(particle.x,tx,1-Math.exp(-dt*follow));
  particle.vy=mix(particle.vy,uy,followY);
  particle.alpha=mix(particle.alpha,1,fade);
  sumX+=particle.x;active++;
 }
 const shift=active?cx-sumX/active:0;
 // Draw the farthest units first, retaining original persistent particle IDs.
 for(const {i,ux,uy,frequency} of v.order){
  const particle=v.particles[i];
  particle.x+=shift;
  const bob=Math.sin(time*frequency+particle.phase)*r*.13;
  let px=W/2+(clamp(particle.x,-1+r/(half*sc),1-r/(half*sc))-cameraX)*half*sc;
  let py=y+particle.vy*spread*.57;
  if(feed){const f=(i*.618033+time*1.55)%1;
   py=mix(feed.from,feed.to,f)+uy*r*1.2;
   px=mix(px,W/2+(cx-cameraX)*half*sc+ux*spread*.9,f);
  }
  ctx.globalAlpha=clamp(particle.alpha,0,1);
  ctx.drawImage(spriteFrames[sign][i%4],px-r,py-r*1.85+bob,r*2,r*2);draws++;
  bounds.x1=Math.min(bounds.x1,px-r);bounds.x2=Math.max(bounds.x2,px+r);
  bounds.y1=Math.min(bounds.y1,py-r*1.85+bob);bounds.y2=Math.max(bounds.y2,py+r*.15+bob);
 }
 ctx.globalAlpha=1;
 armyBounds.push(bounds);
 if(label)armyLabels.push({x:W/2+(cx-cameraX)*half*sc,text:signed(value),color:sign>0?'#087dcc':'#cc3654',size:Math.max(13,22*sc*unit),below:key==='player',bounds,key});
}
function pad(item,d,selected,showLabel=true){
 // Operations lie in the stone as light, using the boss arena's sign palette.
 const p=project(item.x,d),negative=/[−-]/.test(item.label);
 const color=negative?{glow:'255,76,110',edge:'#ff93a8',ink:'#fff3f5',outline:'#572234'}
   :{glow:'51,197,244',edge:'#a8edff',ink:'#f8ffff',outline:'#173e5a'};
 const rx=Math.max(24,half*.235*p.sc);
 const pulse=1+.045*Math.sin(time*5+item.x*4);
 ctx.save();ctx.translate(p.x,p.y);ctx.scale(1,.60);
 ctx.globalCompositeOperation='screen';
 const light=ctx.createRadialGradient(0,0,0,0,0,rx*1.95);
 const power=selected?.47:.34;
 light.addColorStop(0,`rgba(${color.glow},${power+.06})`);
 light.addColorStop(.42,`rgba(${color.glow},${power*.70})`);
 light.addColorStop(1,`rgba(${color.glow},0)`);
 ctx.fillStyle=light;ctx.beginPath();ctx.arc(0,0,rx*1.95,0,Math.PI*2);ctx.fill();
 ctx.strokeStyle=color.edge;ctx.globalAlpha=selected?.95:.68;
 ctx.lineWidth=selected?2.5:1.7;
 ctx.beginPath();ctx.ellipse(0,0,rx*pulse,rx*.66,0,0,Math.PI*2);ctx.stroke();
 ctx.restore();
 if(!showLabel)return;
 ctx.save();ctx.translate(p.x,p.y);ctx.scale(1,.72);
 ctx.globalCompositeOperation='source-over';
 ctx.font=`italic 850 ${Math.max(19,Math.min(34,35*p.sc*unit))}px system-ui`;
 const textW=textWidth(item.label)+12,textH=Math.max(19,Math.min(34,35*p.sc*unit))*.72+10;
 decisionBounds.push({x1:p.x-textW/2,x2:p.x+textW/2,y1:p.y-textH/2,y2:p.y+textH/2});
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
 ctx.strokeStyle=color.outline;ctx.lineWidth=5.5;ctx.strokeText(item.label,0,0);
 ctx.strokeStyle=negative?'#c5425e':'#2388b9';ctx.lineWidth=2.5;ctx.strokeText(item.label,0,0);
 ctx.fillStyle=color.ink;ctx.fillText(item.label,0,0);
 ctx.restore();
}
// One physical roadside sign ahead of each relevant math choice.
// Its position is based on the preceding operation choice, not a screen HUD.
function roadSignDistance(row,index){
 const choice=LEVEL.rows.slice(0,index).reverse().find(r=>r.type==='pads');
 return choice?Math.max(80,Math.min(row.z-220,choice.z-280)):row.z-570;
}
function drawRoadWarning(row,d){
 const isSize=row.type==='gate',label=isSize?'|n| < '+row.capacity:row.sign>0?'+':'−';
 const accent=isSize?'#c4e6d5':row.sign>0?'#7bd5ff':'#ff97ae';
 const p=project(1.27,d),sc=p.sc;
 const width=(isSize?155:86)*sc,height=65*sc,by=p.y-160*sc,bx=p.x-width*.62;
 ctx.save();ctx.globalAlpha=clamp((LEVEL.view-d)/170,0,1);
 ctx.fillStyle='#63786f';ctx.fillRect(p.x-5*sc,by+height,10*sc,p.y-by-height);
 ctx.fillStyle='#253e44';ctx.fillRect(bx,by,width,height);
 ctx.strokeStyle=accent;ctx.lineWidth=Math.max(1.5,3*sc);ctx.strokeRect(bx,by,width,height);
 ctx.fillStyle=accent;ctx.font=`850 ${Math.max(15,(isSize?29:49)*sc)}px system-ui`;
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(label,bx+width/2,by+height/2,width-8*sc);
 ctx.restore();
}
function gate(d,showLabel=true){
 const p=project(0,d),roadHalf=half*p.sc,gateHeight=170*p.sc*unit;
 // Opening follows the same radius-to-quantity mapping as the visible swarm.
 const depth=12*p.sc*unit;
 polygon([{x:p.x+roadHalf,y:p.y},{x:p.x+roadHalf+depth,y:p.y-depth},{x:p.x+roadHalf+depth,y:p.y-gateHeight-depth},{x:p.x+roadHalf,y:p.y-gateHeight}],'#405958');
 polygon([{x:p.x-roadHalf,y:p.y-gateHeight},{x:p.x+roadHalf,y:p.y-gateHeight},{x:p.x+roadHalf+depth,y:p.y-gateHeight-depth},{x:p.x-roadHalf+depth,y:p.y-gateHeight-depth}],'#b2b9a6');
 const gateFootprint=footprint(LEVEL.capacity,p.sc);
 const aperture=gateFootprint.spread+gateFootprint.r;
 ctx.fillStyle='#486b67';ctx.fillRect(p.x-roadHalf,p.y-gateHeight,roadHalf-aperture,gateHeight);ctx.fillRect(p.x+aperture,p.y-gateHeight,roadHalf-aperture,gateHeight);
 for(const side of [-1,1]){const wing=roadHalf-aperture,x=side<0?p.x-roadHalf:p.x+aperture;for(let row=0;row<4;row++)for(let col=0;col<3;col++)BlobArt.block(ctx,x+col*wing/3,p.y-gateHeight+row*gateHeight/4,wing/3,gateHeight/4,'#788b85','#b2bdae','#4e6565');}
 for(let j=0;j<8;j++)BlobArt.block(ctx,p.x-roadHalf+j*roadHalf/4,p.y-gateHeight-15*p.sc,roadHalf/4,18*p.sc,'#8a9a8b','#cbd0b2','#50656a');
 const glow=ctx.createLinearGradient(p.x-aperture,0,p.x+aperture,0);glow.addColorStop(0,'#93e6c388');glow.addColorStop(.5,'#c9f8d522');glow.addColorStop(1,'#93e6c388');ctx.fillStyle=glow;ctx.fillRect(p.x-aperture,p.y-gateHeight,aperture*2,gateHeight);
 ctx.strokeStyle='#c1f4d0';ctx.lineWidth=3;ctx.strokeRect(p.x-aperture,p.y-gateHeight,aperture*2,gateHeight);
 if(showLabel)tag(p.x,p.y-gateHeight-33*p.sc,`|n| < ${LEVEL.capacity}`,'#214f4a',Math.max(14,22*p.sc*unit),true);
}
function drawSignField(d,row,showLabel=true){
 const p=project(0,d),width=half*p.sc,height=Math.max(38,125*p.sc*unit),top=p.y-height,pillar=Math.max(9,26*p.sc*unit);
 const stone=row.sign>0?'#4e83aa':'#ad5669',light=row.sign>0?'#94bad4':'#dba0ab',shade=row.sign>0?'#2f526f':'#743849';
 ctx.fillStyle='#142f492b';ctx.beginPath();ctx.ellipse(p.x,p.y+2*p.sc,width,pillar*.4,0,0,7);ctx.fill();
 for(const side of [-1,1]){const x=side<0?p.x-width:p.x+width-pillar;for(let j=0;j<5;j++)BlobArt.block(ctx,x,top+j*height/5,pillar,height/5,stone,light,shade);BlobArt.block(ctx,x-pillar*.08,top-pillar*.15,pillar*1.16,pillar*.32,light,'#b5cbd7',shade);BlobArt.block(ctx,x-pillar*.12,p.y-pillar*.2,pillar*1.24,pillar*.32,stone,light,shade);}
 const blocks=8;for(let j=0;j<blocks;j++)BlobArt.block(ctx,p.x-width+j*width*2/blocks,top-pillar,width*2/blocks,pillar,stone,light,shade);
 if(showLabel)tag(p.x,top-pillar-18*p.sc,row.sign>0?'+':'−',row.sign>0?'#086cb0':'#b92c46',Math.max(18,32*p.sc*unit),true);
}
function drawImpact(){
 if(!s.cancel)return;
 const enemy=s.incoming.find(e=>e.id===s.cancel.enemyId),p=project(enemy.x,enemy.z-s.position),player=project(s.x,0);
 const x=(p.x+player.x)/2,y=(p.y+player.y)/2,width=Math.max(12,Math.min(footprint(s.cancel.a).spread,footprint(s.cancel.b).spread));
 // Small stationary contact seam; no separate battle layout or whole-screen animation.
 const glow=ctx.createLinearGradient(0,y-10*unit,0,y+9*unit);glow.addColorStop(0,'#c5f4ff00');glow.addColorStop(.5,'#ffffffdd');glow.addColorStop(1,'#ffc0d000');
 ctx.fillStyle=glow;ctx.fillRect(x-width,y-10*unit,width*2,19*unit);
 for(let i=0;i<12;i++){const f=(time*1.8+i*.618)%1;ctx.fillStyle='#ffffffb0';ctx.beginPath();ctx.arc(x+Math.sin(i*7.3)*width,y-f*15*unit,1+f,0,7);ctx.fill();}
}
function draw(){
 // Follow the visual formation's center, including its elastic steering lag.
 // Projection alone changes: arithmetic, contact checks, and steering lanes stay in world space.
 const v=formations.get('player'),dt=visualDt;
 const mag=mix(v?v.mag:Math.abs(s.value),Math.abs(s.value),1-Math.exp(-dt*7));
 const fp=footprint(mag),margin=clamp(1-(fp.spread+fp.r)/half,.08,.95);
 cameraX=clamp(mix(v?v.cx:s.x,s.x,1-Math.exp(-dt*12)),-margin,margin);
 draws=0;armyBounds=[];armyLabels=[];decisionBounds=[];scene();
 // One compact upcoming gate sign, not a stack of distant instructions.
 const upcomingGate=LEVEL.rows.findIndex((r,i)=>i>=s.next&&(r.type==='signGate'||r.type==='gate'));
 const labelRange=Math.max(440,LEVEL.speed*3.15);
 const nextPad=LEVEL.rows.findIndex((r,i)=>i>=s.next&&r.type==='pads');
 if(upcomingGate>=0){
  const row=LEVEL.rows[upcomingGate],d=roadSignDistance(row,upcomingGate)-s.position;
  if(d>=0&&d<=LEVEL.view&&row.z-s.position>LEVEL.view)drawRoadWarning(row,d);
 }
 for(let i=LEVEL.rows.length-1;i>=s.next;i--){
  const row=LEVEL.rows[i],d=row.z-s.position;if(d>LEVEL.view||d<0)continue;
  if(row.type==='gate')gate(d,i===upcomingGate);
  else if(row.type==='signGate')drawSignField(d,row,i===upcomingGate);
  else if(row.type==='pads')for(const item of row.items)pad(item,d,i===nextPad&&Math.abs(s.x-item.x)<.29,i===nextPad);
  else if(['incoming','swarm'].includes(row.type)&&!s.spawned.includes(i)){
   const items=row.items||[{id:row.id,x:0,v:row.v}];for(const it of items){const p=project(it.x,d);crowd(p.x,p.y,p.sc,it.v,60,d<=labelRange,null,'preview-'+row.id+'-'+it.id);}
  }
 }
 for(const item of LEVEL.pickups){
  const d=item.z-s.position;if(d<0||d>LEVEL.view)continue;
  const q=project(item.x,d),r=10*q.sc;
  for(let i=0;i<4;i++)ctx.drawImage(spriteFrames[Math.sign(item.v)][i],q.x+(i-2)*r,q.y-2*r+Math.sin(time*7+i)*2,2*r,2*r);
  if(d<=labelRange)tag(q.x,q.y-3*r-9,signed(item.v),item.v>0?'#106cb0':'#b93451',14,true);
 }
 const visible=s.incoming.filter(e=>!e.done&&e.z-s.position<=LEVEL.view&&e.z>=s.position-80).sort((a,b)=>b.z-a.z);
 for(const enemy of visible){const p=project(enemy.x,enemy.z-s.position);crowd(p.x,p.y,p.sc,enemy.v,60,enemy.z-s.position<=labelRange&&enemy.z>=s.position-9&&!enemy.missed,null,enemy.id);}
 const p=project(s.x,0);crowd(p.x,p.y,1,s.value);drawImpact();Arcade.draw(ctx,visualDt,p,s.value,time);renderArmyLabels();
}
function frame(ms){
 pending=false;
 if(bossFrame)return;
 if(s.mode!=='running'){visualDt=0;draw();return;}
 const raw=last?(ms-last)/1000:0;last=ms;const elapsed=Math.min(.1,raw);if(s.mode==='running')time+=elapsed;accumulator+=elapsed;
 while(accumulator>=1/60 && s.mode==='running'){step(1/60);accumulator-=1/60;}
 if(bossFrame)return;
 visualDt=s.mode==='running'?elapsed:0;
 const begin=performance.now();draw();timings.push(performance.now()-begin);if(timings.length>300)timings.shift();
 if(raw>0){frameIntervals.push(raw*1000);if(frameIntervals.length>120)frameIntervals.shift();}
 // Keep full resolution and the original full-detail sprite budget at every pace.
 if(s.mode==='running')schedule();
}
function steer(e){const rect=canvas.getBoundingClientRect();const screenX=e.clientX-rect.left;s.target=Math.max(-.76,Math.min(.76,dragCameraX+(screenX-W/2)/half));}
canvas.addEventListener('pointerdown',e=>{if(s.mode!=='running')return;dragging=true;dragCameraX=cameraX;canvas.setPointerCapture(e.pointerId);steer(e);});
canvas.addEventListener('pointermove',e=>{if(dragging)steer(e);});
canvas.addEventListener('pointerup',()=>dragging=false);canvas.addEventListener('pointercancel',()=>dragging=false);
for(const [id,dir] of [['left',-1],['right',1]]){
 const button=$(id);button.addEventListener('pointerdown',e=>{e.preventDefault();held=dir;button.setPointerCapture(e.pointerId);});
 for(const type of ['pointerup','pointercancel','lostpointercapture'])button.addEventListener(type,()=>held=0);
 // Keyboard and assistive click activation moves toward the selected lane.
 button.addEventListener('click',e=>{if(e.detail===0)s.target=dir*.65;});
}
addEventListener('keydown',e=>{
 if(bossFrame)return;
 if($('result').open&&e.key.toLowerCase()==='r'&&!e.repeat){$('again').click();return;}
 if(document.querySelector('dialog[open]'))return;
 if(['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','w','W','s','S','a','A','d','D',' '].includes(e.key))e.preventDefault();
 if(e.key===' '&&!e.repeat)pause();
 if((e.key==='r'||e.key==='R')&&!e.repeat)retryRun();
 keys.add(e.key);
});
addEventListener('keyup',e=>keys.delete(e.key));
addEventListener('blur',()=>{keys.clear();held=0;dragging=false;if(s.mode==='running')pause();});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&s.mode==='running')pause();last=0;accumulator=0;});
function showStars(mask){return [1,2,4].map(bit=>mask&bit?'★':'☆').join('');}
function loadTrack(index,seed){
 selectedLevel=index;runSeed=seed;LEVEL=makeLevel(index,seed,difficulty);
 if(gameMode==='endless')LEVEL.speed=Math.min(205,LEVEL.speed+lap*5);
 reset(true);
}
function newRun(index,pace,seed){
 peak=0;lap=0;rushTime=0;firstSeed=seed;entryLevel=index;difficulty=pace;
 loadTrack(index,seed);
 if(!isCourse())launchBoss(12,true);
}
function retryRun(){newRun(entryLevel,difficulty,firstSeed);}
function describe(){
 const mode=$('mode').value,i=Number($('levelSelect').value);
 $('courseRow').hidden=mode!=='adventure';
 $('paceRow').hidden=!['adventure','endless'].includes(mode);
 $('brief').textContent={
  adventure:`Steer with ← → or A/D. Dodge or intercept oncoming groups. Reach the gate with 1–4 blobs. Dr. Fin starts at +${Arcade.health[i]}. Stars for victory, no healing and a fight within 40 s.`,
  endless:'Clear as many bridges as possible. Each new bridge resets your army and increases the pace up to the speed limit.',
  rush:'Defeat seven versions of Dr. Fin. Start each fight with +12. Retry from your current boss. Times add across successful fights.',
  practice:'Start in the arena at +12 against Dr. Fin at +100. Shift dashes. The near right light flips your sign.',
  survival:'Stay alive against accelerating waves of swarms. The professor drains any army that gets too close.'
 }[mode];
 const r=stats.records,best=r[mode+i];
 $('records').textContent=`★ ${Arcade.stars()} / 21   ·   Largest army ${r.peak||0}   ·   Bridges ${r.bridges||0}   ·   Survival ${Math.floor(r.survival||0)} s`+(mode==='rush'?'   ·   Bosses cleared '+(r.rushCleared||0)+'/7'+(r.rushTotal?' · '+r.rushTotal.toFixed(1)+' s best':''):'')+(mode==='adventure'&&best?'   ·   Best fight '+best.toFixed(1)+' s':'');
}
function menu(){
 Arcade.refresh();
 $('mode').value=gameMode;
 $('levelSelect').replaceChildren(...LEVELS.map((l,i)=>new Option(`${i+1}. ${l.name}   ${showStars(stats.stars[i])}`,i)));
 $('levelSelect').value=selectedLevel;$('difficultySelect').value=difficulty;
 $('style').replaceChildren(...['Sun gold','Mint','Rose','Frost'].map((name,i)=>{
  const need=[0,1,4,9][i],locked=Arcade.stars()<need;
  const o=new Option(name+(locked?' · unlock at '+need+' ★':''),i);o.disabled=locked;return o;
 }));
 $('style').value=stats.style;
 const cp=readCheckpoint();$('resumeBoss').hidden=!cp;
 if(cp)$('resumeBoss').textContent='Resume '+(cp.mode==='rush'?'Boss Rush':LEVELS[cp.level]?.name||'practice')+' · '+signed(cp.value);
 describe();$('intro').showModal();
}
function openMenu(){if(s.mode==='running')pause();menu();}
$('style').onchange=()=>{stats.style=+$('style').value;Arcade.save();};
$('mode').onchange=$('levelSelect').onchange=describe;
$('begin').onclick=()=>{
 $('intro').close();gameMode=$('mode').value;
 newRun(gameMode==='adventure'?+$('levelSelect').value:gameMode==='practice'?5:0,$('difficultySelect').value,(Date.now()^Math.floor(Math.random()*0x7fffffff))>>>0);
};
$('resumeBoss').onclick=()=>{
 const cp=readCheckpoint();if(!cp)return;
 $('intro').close();gameMode=cp.mode||(cp.only?'practice':'adventure');
 difficulty=cp.difficulty;firstSeed=cp.seed;entryLevel=gameMode==='rush'?0:cp.level;peak=cp.peak||0;rushTime=cp.rushTime||0;
 loadTrack(cp.level,cp.seed);launchBoss(cp.value,cp.only);
};
$('levels').onclick=openMenu;$('chooseLevel').onclick=()=>{$('result').close();openMenu();};
$('nextLevel').onclick=()=>{$('result').close();newRun(selectedLevel+1,difficulty,(runSeed+1337)>>>0);};
$('restart').onclick=retryRun;$('again').onclick=()=>{$('result').close();retryRun();};$('pause').onclick=pause;$('continueRun').onclick=()=>{pause();canvas.focus();};
$('help').onclick=()=>{helpWasRunning=s.mode==='running';if(helpWasRunning)pause();$('helpDialog').showModal();};
function resumeHelp(){if(helpWasRunning&&s.mode==='paused')pause();helpWasRunning=false;}
$('closeHelp').onclick=()=>{$('helpDialog').close();resumeHelp();};$('helpDialog').addEventListener('close',resumeHelp);
$('result').addEventListener('cancel',e=>e.preventDefault());$('intro').addEventListener('cancel',e=>e.preventDefault());
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else message('Fullscreen is unavailable here. Open the HTML directly in your browser.');}catch(e){message('Fullscreen is blocked here. Open the HTML directly in your browser.');}};
document.addEventListener('fullscreenchange',()=>{$('full').textContent=document.fullscreenElement?'Exit full':'Fullscreen';resize();});
// Read-only diagnostics used by the verification harness.
window.BlobRunner={course:()=>JSON.parse(JSON.stringify(LEVEL)),cameraSnapshot:()=>({x:cameraX,width:W,roadNear:project(0,0),roadFar:project(0,LEVEL.view),player:project(s.x,0)}),labelSnapshot:()=>({armies:armyBounds,labels:placedLabels,decisions:decisionBounds}),resetMetrics:()=>{timings.length=0;frameIntervals.length=0;},visualSnapshot:()=>{const v=formations.get('player');return v?{magnitude:v.mag,center:v.cx,particleX:v.particles.slice(0,24).map(p=>p.x),...footprint(v.mag)}:null;},snapshot:()=>JSON.parse(JSON.stringify(s)),metrics:()=>({spriteBudget:budget,drawnSprites:draws,drawMsMean:timings.length?timings.reduce((a,b)=>a+b,0)/timings.length:0,drawMsMax:Math.max(0,...timings),frameMsMean:frameIntervals.length?frameIntervals.reduce((a,b)=>a+b,0)/frameIntervals.length:0,canvasWidth:canvas.width,canvasHeight:canvas.height,dpr})};
reset();menu();
})();
