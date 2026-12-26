(()=>{'use strict';
const c=document.querySelector('canvas');let g=c.getContext('2d');const $=id=>document.getElementById(id),sprite=new Image();const assetRoot='assets/';sprite.src=assetRoot+'dr-fin-poses.webp';const creatures=BlobArt.creatures(),keys=new Set();let s,W,H,half,near,horizon,clock=0,last=0,paused=false,drag=false,held={x:0,z:0};
const params=new URLSearchParams(location.search),entry=Number(params.get('army')),entryArmy=Number.isSafeInteger(entry)&&entry!==0&&Math.abs(entry)<=1000000?entry:12;
const clamp=(n,a,b)=>Math.max(a,Math.min(b,n)),signed=BlobMath.signed;
// One pending frame at most. Idle canvases wake on state changes or resize.
let pending=false;
function schedule(){
 if(!pending){pending=true;requestAnimationFrame(frame);}
}
const widths=new Map(),lights=new Map();
// Four fixed depths. Cache the expensive light, blurred rims and outlined
// text at backing-store density. Only opacity and the inner ring animate.
function lightTile(pad,p,rx,negative,light,fontPx,radiusX){
 const key=pad.z+'|'+pad.label;
 if(lights.has(key))return lights.get(key);
 const d=g.getTransform().a;
 const w=Math.ceil((radiusX*2.25+6)*d),h=Math.ceil((radiusX*1.38+7)*d);
 function surface(){
  const tile=document.createElement('canvas');
  tile.width=w*2;tile.height=h*2;
  const ctx=tile.getContext('2d');
  ctx.setTransform(d,0,0,d*.61,w,h);
  return ctx;
 }
 const fx=surface(),ink=surface();
 const gradient=fx.createRadialGradient(0,0,0,0,0,radiusX*2.25);
 gradient.addColorStop(0,'rgba('+light.inner+',.34)');
 gradient.addColorStop(.24,'rgba('+light.mid+',.4)');
 gradient.addColorStop(.57,'rgba('+light.outer+',.20)');
 gradient.addColorStop(1,'rgba('+light.outer+',0)');
 fx.fillStyle=gradient;
 fx.fillRect(-w/d,-h/d/.61,2*w/d,2*h/d/.61);
 fx.shadowColor=light.shadow;fx.shadowBlur=12;
 fx.strokeStyle='rgba('+light.inner+',.4)';
 fx.lineWidth=Math.max(.8,1.3*p.sc);
 fx.beginPath();fx.ellipse(0,0,radiusX*1.15,rx*.87,0,0,Math.PI*2);fx.stroke();
 ink.scale(1,1.16);
 ink.textAlign='center';ink.textBaseline='middle';ink.font='italic 900 '+fontPx+'px system-ui';
 ink.lineJoin='round';ink.strokeStyle=light.outline;ink.lineWidth=7.2;
 ink.strokeText(pad.label,0,0);
 ink.strokeStyle=negative?'#ef4968':'#208ec5';ink.lineWidth=3.2;
 ink.strokeText(pad.label,0,0);ink.fillStyle=light.ink;ink.fillText(pad.label,0,0);
 const tile={fx:fx.canvas,ink:ink.canvas,w:w/d,h:h/d};
 lights.set(key,tile);return tile;
}
function textWidth(text){
 const key=g.font+'|'+text;
 if(!widths.has(key)){
  if(widths.size>=256)widths.clear();
  widths.set(key,g.measureText(text).width);
 }
 return widths.get(key);
}
const layer=document.createElement('canvas');
let cached=false,previousCamera,previousForward;
sprite.onload=schedule;
function resize(){lights.clear();cached=false;previousCamera=undefined;widths.clear();schedule();const r=c.getBoundingClientRect();W=r.width;H=r.height;const d=Math.min(devicePixelRatio||1,1.5);c.width=W*d;c.height=H*d;g.setTransform(d,0,0,d,0,0);half=Math.min(W*.26,H*.7);near=H*.86;horizon=H*.20;}addEventListener('resize',resize);resize();
function project(x,z){const d=z-s.forward,sc=1/(1+Math.max(-130,d)/510),far=1/(1+1100/510);return {x:W/2+(x-s.camera)*half*sc,y:horizon+(near-horizon)*(sc-far)/(1-far),sc};}
// The bridge extends to x = ±0.45. Even the inner pickup edges stay at ±0.79.
const ARENA={halfW:1.8,nearZ:402,farZ:924,bossZ:864,unitZ:145};
const stations={
 addA:{x:-1.02,z:730},addB:{x:1.02,z:730},
 mul:{x:-1.02,z:520},flip:{x:1.02,z:520}
};
const roles=Object.keys(stations);
const PAD_GLOW_SECONDS=1, PAD_TEXT_FADE=.25, RECHARGE=3;
const mode=params.get('mode')||'practice',survival=mode==='survival';
const level=survival?6:mode==='practice'?5:Math.max(0,Math.min(6,parseInt(params.get('level'),10)||0));
const startHP=Arcade.health[level],waves=level>=2, shelters=level>=3;
const sheltered=()=>shelters&&Math.hypot(Math.abs(s.x)-1.38,(s.z-625)/145)<.255;
const seed=Number(params.get('seed'))||1234;
let rngState;
function roll(){rngState=(Math.imul(1664525,rngState)+1013904223)>>>0;return rngState/4294967296;}
function effect(up){
 s.biggest=Math.max(s.biggest,Math.abs(s.value));
 Arcade.burst(project(s.x,s.z),up,s.value);
}
const random=(a,b)=>a+roll()*(b-a);
const padDistance=p=>Math.hypot((p.x-s.x)/.23,(p.z-s.z)/(ARENA.unitZ*.23));
function bossOperation(value,op){
 // Mathematical ceiling, including negative quotients: −7 ÷ 3 = −2.
 if(op.kind==='div')return Math.ceil(value/op.n);
 return BlobMath.operation(value,op);
}
const crossesZero=(value,op)=>{
 const result=bossOperation(value,op);
 if(op.kind==='add'||op.kind==='sub')
  return result===0||Math.sign(result)!==Math.sign(value);
 return result===0;
};
function additive(delta){
 const op=delta>0?{kind:'add',n:delta}:{kind:'sub',n:-delta};
 return {...op,label:delta>0?'+'+delta:'−'+(-delta)};
}
// Generate an operation once when its light appears. It stays unchanged
// until used, even if a wave or incoming army changes the player's value.
function makeOperation(role,value){
 if(role==='flip')return {kind:'mul',n:-1,label:'×(−1)'};
 if(role==='mul'){
  if(Math.abs(value)===1||(roll()<.12&&Math.abs(value)<1000))return {kind:'mul',n:2,label:'×2'};
  const choices=[2,3,4].filter(d=>d<=Math.abs(value));
  const divisor=choices.length?choices[Math.floor(roll()*choices.length)]:1;
  return {kind:'div',n:divisor,label:'÷'+divisor};
 }
 // Keep a positive and a negative additive, with modest values.
 const sign=role==='addA'?1:-1,mag=Math.abs(value);
 const amounts=[2,4,6,8].filter(n=>sign===Math.sign(value)||n<mag);
 const amount=amounts.length?amounts[Math.floor(roll()*amounts.length)]:Math.max(1,mag-1);
 return additive(sign*amount);
}
function options(value=s.value){
 return s.pads.map(p=>({
  role:p.role,kind:p.op.kind,op:p.op,label:p.label,
  result:bossOperation(value,p.op),safe:!crossesZero(value,p.op)
 }));
}
function nextPad(role){
 const turn=s.padVisits[role]++;
 const operation=makeOperation(role,s.value);
 return {...stations[role],role,id:`${role}-${turn}`,
  op:{kind:operation.kind,n:operation.n},label:operation.label,
  active:true,readyAt:s.arenaClock+PAD_GLOW_SECONDS+PAD_TEXT_FADE,bornAt:s.arenaClock};
}
function syncPads(){
 // Refresh only derived safety/result data. Never rewrite a live spot.
 for(const pad of s.pads){
  pad.result=bossOperation(s.value,pad.op);
  pad.safe=!crossesZero(s.value,pad.op);
 }
}
function updatePads(){
 for(let i=0;i<s.pads.length;i++){
  const pad=s.pads[i];
  if(!pad.active && s.arenaClock>=pad.readyAt-PAD_GLOW_SECONDS-PAD_TEXT_FADE){
   // The reveal is part of the three seconds. Keep this station's deadline.
   const next=nextPad(pad.role);
   next.readyAt=pad.readyAt;
   next.bornAt=pad.readyAt-PAD_GLOW_SECONDS-PAD_TEXT_FADE;
   s.pads[i]=next;
  }
 }
}
function note(text){$('notice').textContent=text;s.log.push(text);if(s.log.length>20)s.log.shift();}
function reset(){
 $('hpTrack').hidden=survival;
 $('retry').blur();rngState=seed;keys.clear();held={x:0,z:0};drag=false;Arcade.clear();clock=0;
 last=0;schedule();paused=false;$('pause').textContent='Pause';s={mode:'battle',forward:330,camera:0,x:0,z:460,tx:0,tz:460,value:entryArmy,hp:startHP,visualHP:startHP,bestHP:startHP,absorbed:0,canceled:0,biggest:Math.abs(entryArmy),healed:0,dash:0,ready:0,pattern:"",dashX:0,dashZ:0,sign:1,nextSign:-1,phase:'warn',timer:2.2,round:0,padVisits:{addA:0,addB:0,mul:0,flip:0},padReady:true,arenaClock:0,pads:[],pulses:[],padGhosts:[],log:[],flip:0,wave:null,hit:0,placeAnim:0,poseMix:0,end:false,contact:0,canceling:false,absorbing:false,visualArmy:Math.abs(entryArmy)};s.pads=roles.map(nextPad);syncPads();beginPhase('warn');$('result').hidden=true;}
function entrySite(i){
 if(s.pattern==='Stampede')return {x:(i-1.5)*.87,z:860};
 if(s.pattern==='Scatter')return {x:(i%2?1:-1)*1.58,z:i<2?568:755};
 return {x:i%2?1.62:-1.62,z:i<2?470:828};
}
// Preview an entire attack, including exact signed values, before it spawns.
function planAttack(){
 const values=[4,8,12,16,20,24];
 for(let i=5;i>0;i--){const j=Math.floor(roll()*(i+1));[values[i],values[j]]=[values[j],values[i]];}
 const side=s.attackSide;
 const signs=s.pattern==='Pincer'?[side,-side,-side,side]:[side,-side,side,-side];
 const count=level<2?2:4;
 if(level<2){
  // A generous counter-sign group and a smaller matching-boss group make the first
  // encounters learnable from either sign. Later encounters keep the full range.
  signs[0]=-s.sign;signs[1]=s.sign;
  values[0]=level===0?24:36;values[1]=level===0?6:8;
 }
 if(s.pattern==='Pursuit'){values[0]=28;signs[0]=-Math.sign(s.value);}
 if(s.pattern==='Reinforcements')signs[0]=s.nextSign;
 const scale=survival?1+Math.floor(s.round/6):1;
 const plan=Array.from({length:count},(_,i)=>({value:signs[i]*values[i]*scale,...entrySite(i),
  reinforce:s.pattern==='Reinforcements'&&i===0,hunter:s.pattern==='Pursuit'&&i===0,delay:0}));
 // Small flanking groups continue the attack while the main formation advances.
 // Openings are gentler; later bosses attack in several overlapping batches.
 const extra=level===0?1:level<=4?2:3;
 for(let batch=1;batch<=extra;batch++){
  const delay=level<2?2.55*batch:1.30*batch;
  const nearSide=(batch+s.round)%2;
  const order=roll()<.5?-1:1;
  for(let j=0;j<2;j++){
   const near=j===nearSide;
   const sign=j===0?order:-order;
   const magnitude=level<2?(sign===-s.sign?8+4*level:4+2*level):4+4*Math.floor(roll()*4);
   plan.push({value:sign*magnitude*scale,x:j===0?-1.61:1.61,
    z:near?580:745,delay,reinforce:false,hunter:false,flank:true});
  }
 }
 // An ID is fixed when the warning is generated and is unique for this cycle.
 return plan.map((site,i)=>({...site,id:i}));
}
function deploy(plan=s.attackPlan.filter(site=>site.delay===0),first=true){
 s.placeAnim=.95;
 if(first){s.attackStarted=s.arenaClock;s.deployed=plan.map(p=>p.id);}
 else for(const site of plan)s.deployed.push(site.id);
 const newPulses=[];
 for(let i=0;i<plan.length;i++){
  const site=plan[i];
  const x=site.x+random(-.055,.055),z=site.z+random(-8,8);
  let targetX=-site.x*.35+random(-.27,.27),targetZ=660+random(-100,100);
  if(!site.flank&&s.pattern==='Crossfire'){targetX=-x;targetZ=1298-z;}
  if(!site.flank&&s.pattern==='Stampede'){targetX=x;targetZ=430;}
  if(!site.flank&&s.pattern==='Pincer'){targetX=s.x;targetZ=s.z;}
  if(site.flank){targetX=-Math.sign(x)*.3;targetZ=z<650?730:555;}
  const dx=targetX-x,dz=(targetZ-z)/ARENA.unitZ,len=Math.hypot(dx,dz)||1;
  const speed=(level===0?.30:level===1?.33:random(.49,.6))
   +(survival?Math.min(1.25,s.round*.055):0)+(s.hp<startHP*.33?.08:0)
   +(survival&&site.hunter?Math.min(.25,s.round*.025):0);
  const value=site.value;
  newPulses.push({id:`${s.round}-${site.id}`,x,z,vx:dx/len*speed,vz:dz/len*speed,
   speed,value,flank:site.flank,reinforce:site.reinforce,hunter:site.hunter,life:20,age:0,offsetX:random(-.48,.48),offsetZ:random(-.45,.45)});
 }
 if(first)s.pulses=newPulses;else s.pulses.push(...newPulses);
}
const formations=['Flanks','Pincer','Crossfire','Scatter','Pursuit','Stampede','Reinforcements'];
function beginPhase(name){
 s.phase=name;s.nextSign=waves?-s.sign:s.sign;
 s.timer={warn:1.9,wave:1.45,attack:3,open:survival?Math.max(1.2,5.8-s.round*.45):5.8,recover:1}[name];
 if(name==='warn'){
  s.attackSide=(level===0||level===1&&!s.round)?-1:roll()<.5?1:-1;
  const options=level+1;
  const offset=level>=4&&s.hp<startHP*.4?2:0;
  s.pattern=formations[(s.round+offset)%options];s.attackPlan=planAttack();s.attackStarted=null;s.deployed=[];
  note(waves?(shelters?'Gold rings block the sign wave. Stay inside to keep your sign.':'The wave reverses both signs. Use ×(−1) to change yours.'):'Collect matching groups. Use ×(−1) on the near right to switch signs.');
 }else if(name==='wave')note('×(−1) wave · Magnitude stays the same.');
 else if(name==='attack')note(survival?'Keep moving. Avoid Dr. Fin.':s.pattern==='Reinforcements'?'Intercept the group heading for Dr. Fin.':'Opposite signs shrink Dr. Fin. Matching signs feed him.');
 else if(name==='open')note(survival?'Shift + direction to dash.':'Retreat early or match his remaining magnitude exactly.');
 else note('Regroup before the next attack.');
}
function pulseResult(v,p){return v*p<0&&Math.abs(v)<=Math.abs(p)?0:v+p;}
function noteOnce(text){if(!s.contactNote){note(text);s.contactNote=true;}}
function stop(win,reason){
 const seconds=s.finishedAt??s.arenaClock;
 Arcade.record('peak',s.biggest);
 if(win&&params.has('embedded'))parent.postMessage({type:'integer-boss-win',value:s.value,seconds,healed:s.healed,biggest:s.biggest},location.origin);
 s.end=true;s.mode=win?'victory':'lost';$('result').hidden=false;
 const best=survival?Arcade.record('survival',seconds):Arcade.record('closest'+level,s.bestHP,true);
 $('outcome').textContent=survival?`Survived ${seconds.toFixed(1)} s`:win?'Dr. Fin defeated!':s.bestHP<=Math.ceil(startHP*.2)?'So close!':`${s.hp} left on Dr. Fin`;
 $('summary').textContent=(reason||(!win?'Your last blob disappeared.':'Complete!'))+' · Largest army '+s.biggest+
  (survival?' · Best '+best.toFixed(1)+' s':' · '+seconds.toFixed(1)+' s · Lowest health '+s.bestHP+' · Personal best '+best)+' · Collected '+s.absorbed+' · Canceled '+s.canceled;
 $('retry').textContent='Retry  ·  R';$('retry').focus();
 note(win?'Arena cleared':reason||'Retreat before your last blob disappears.');
}
function dash(){
 if(paused||s.end||s.mode!=='battle'||s.ready>s.arenaClock)return;
 let x=Number(keys.has('ArrowRight')||keys.has('d'))-Number(keys.has('ArrowLeft')||keys.has('a'));
 let z=Number(keys.has('ArrowUp')||keys.has('w'))-Number(keys.has('ArrowDown')||keys.has('s'));
 if(!x&&!z){x=s.tx-s.x;z=(s.tz-s.z)/145;}
 const length=Math.hypot(x,z);
 if(length<.01)return;
 s.dashX=x/length;s.dashZ=z/length;s.dash=.16;s.ready=s.arenaClock+3;Arcade.tone(true);
}
function step(dt){if(paused||s.end)return;clock+=dt;s.arenaClock+=dt;s.placeAnim=Math.max(0,s.placeAnim-dt);s.hit=Math.max(0,s.hit-dt);s.visualHP+=(s.hp-s.visualHP)*Math.min(1,dt*7);s.visualArmy+=(Math.abs(s.value)-s.visualArmy)*Math.min(1,dt*9);
 if(s.mode==='approach'){s.forward+=150*dt;s.z=s.forward+100;s.tz=s.z;if(s.forward>=330){s.forward=330;s.z=430;s.tz=430;s.mode='battle';beginPhase('place');deploy();}return;}
 if(s.mode==='exit'){s.forward+=150*dt;s.timer-=dt;if(s.timer<=0)stop(true);return;}
 const dx=(keys.has('ArrowRight')||keys.has('d')?1:0)-(keys.has('ArrowLeft')||keys.has('a')?1:0)+held.x,dz=(keys.has('ArrowUp')||keys.has('w')?1:0)-(keys.has('ArrowDown')||keys.has('s')?1:0)+held.z;
 if(keys.has('Shift')&&s.dashRequest>=s.arenaClock)dash();
 const dashing=s.dash>0;
 if(dashing){
  const step=Math.min(dt,s.dash)*5.5;
  s.tx=s.x+s.dashX*step;s.tz=s.z+s.dashZ*step*145;
  s.dash=Math.max(0,s.dash-dt);
 }else if(dx||dz){const l=Math.hypot(dx,dz)||1;s.tx=s.x+dx/l*dt*1.8;s.tz=s.z+dz/l*dt*1.8*ARENA.unitZ;}
 let vx=s.tx-s.x,vz=(s.tz-s.z)/ARENA.unitZ,len=Math.hypot(vx,vz),travel=Math.min(len,dt*(dashing?5.5:1.8));if(len){s.x+=vx/len*travel;s.z+=vz/len*travel*ARENA.unitZ;}
 s.x=clamp(s.x,-ARENA.halfW+.12,ARENA.halfW-.12);s.z=clamp(s.z,ARENA.nearZ+14,ARENA.farZ-18);
 const dist=Math.hypot(s.x,(s.z-ARENA.bossZ)/ARENA.unitZ);
 if(dist<.35){const factor=.35/Math.max(.001,dist);s.x*=factor;s.z=ARENA.bossZ+(s.z-ARENA.bossZ)*factor;}
 s.x=clamp(s.x,-ARENA.halfW+.12,ARENA.halfW-.12);s.z=clamp(s.z,ARENA.nearZ+14,ARENA.farZ-18);
 s.camera+=(s.x*.55-s.camera)*Math.min(1,dt*9);
 updatePads();
 // A newly formed spot must show its operation before it can be used.
 // Standing on an unrevealed glow will not trigger it when the text appears.
 const onAnyLight=s.pads.some(p=>padDistance(p)<1);
 const tile=s.pads.findIndex(p=>p.active&&
  s.arenaClock>=p.readyAt&&padDistance(p)<1);
 if(!onAnyLight)s.padReady=true;
 else if(tile<0)s.padReady=false;
 if(s.padReady&&tile>=0){
  const pad=s.pads[tile],old=s.value,result=bossOperation(old,pad.op);
  s.padReady=false;
  if(crossesZero(old,pad.op)){
   // Crossing zero is a loss even when the signed answer is nonzero.
   // Thus −8 + 16 = +8 loses on the way through zero.
   s.value=0;
   stop(false,`${signed(old)} ${pad.label} would pass through zero. Army lost!`);
   return;
  }
  s.value=result;effect(Math.abs(result)>Math.abs(old));
  if(!s.value){stop(false);return;}
  s.padGhosts.push({...pad,expires:s.arenaClock+.52});
  pad.active=false;
  pad.readyAt=s.arenaClock+RECHARGE;
  const expression=pad.op.kind==='div'&&old%pad.op.n!==0
   ?`⌈${signed(old)} ${pad.label}⌉`:`${signed(old)} ${pad.label}`;
  note(`${expression} = ${signed(s.value)}. This light recharges in 3 seconds.`);
 }


 const contactAllowed=s.phase==='attack'||s.phase==='open';
 s.canceling=!survival&&contactAllowed&&dist<.43&&s.value*s.sign<0;
 s.absorbing=contactAllowed&&dist<.43&&(survival||s.value*s.sign>0);
 if(s.canceling||s.absorbing){
  s.contact+=dt*10;
  const amount=Math.min(Math.floor(s.contact),Math.abs(s.value),s.absorbing?Infinity:s.hp);
  if(amount){
   s.contact-=amount;s.hit=.12;
   if(s.absorbing){s.healed+=amount;if(!survival)s.hp+=amount;}else{s.hp-=amount;s.bestHP=Math.min(s.bestHP,s.hp);}
   s.value=Math.sign(s.value)*(Math.abs(s.value)-amount)||0;
   Arcade.tone(!s.absorbing,Math.abs(s.value)===1);
   if(!s.hp){
    s.mode='exit';s.finishedAt=s.arenaClock;s.timer=1.05;effect(true);
    note(s.value?'Dr. Fin defeated!':'Perfect cancellation!');return;
   }
   if(!s.value){stop(false,s.absorbing?'Dr. Fin absorbed your army.':'Retreat before zero.');return;}
  }
  noteOnce(s.absorbing?'Retreat! Dr. Fin is absorbing your army.':'Both armies are shrinking. Retreat before zero.');
 }else{s.contact=0;s.contactNote=false;}
 s.padGhosts=s.padGhosts.filter(p=>p.expires>s.arenaClock);
 s.timer-=dt;
 if(s.timer<=0){
  const next=!waves&&s.phase==="warn"?"attack":{warn:'wave',wave:'attack',attack:'open',open:'recover',recover:'warn'}[s.phase];
  if(next==='wave'){
   s.sign=-s.sign;s.round++;
   s.wave={z:ARENA.bossZ,hit:false};s.hit=.5;
  }
  beginPhase(next);
  if(next==='attack'){if(!waves)s.round++;deploy();}
 }
 // Additional arrivals overlap the original swarms. A warning appears ahead of each batch.
 if(s.attackStarted!==null&&['attack','open','recover'].includes(s.phase)){
  const elapsed=s.arenaClock-s.attackStarted;
  const due=s.attackPlan.filter(site=>!s.deployed.includes(site.id)&&site.delay<=elapsed);
  if(due.length)deploy(due,false);
 }
 if(s.phase==='wave')s.flip+=dt*9;
 if(s.wave){
  const previous=s.wave.z;
  s.wave.z-=320*dt;
  const crossed=(previous>=s.z&&s.wave.z<=s.z)||Math.abs(s.wave.z-s.z)<15;
  if(!s.wave.hit&&crossed){
   s.wave.hit=true;
   if(sheltered())note('Sheltered · Your sign stayed the same.');
   else{
   s.value=-s.value;syncPads();effect(false);
   note(`Sign wave: ${signed(-s.value)} × (−1) = ${signed(s.value)}. Size unchanged.`);}
  }
  if(s.wave.z<ARENA.nearZ-14)s.wave=null;
 }


 for(const p of s.pulses){
  p.age+=dt;p.life-=dt;
  // The first moment is an independent diagonal arrival, not a beeline at
  // the player's center. Later each group gently homes toward a DIFFERENT
  // offset near the army, so groups do not stack on one another.
  if(p.reinforce){
   const dx=-p.x,dz=(ARENA.bossZ-p.z)/145,len=Math.hypot(dx,dz);
   if(len<.3){if(!survival){s.hp+=Math.abs(p.value);s.healed+=Math.abs(p.value);}p.life=0;continue;}
   p.vx=dx/len*p.speed;p.vz=dz/len*p.speed;
  }else if(p.hunter||p.age>(level<2?2.8:p.flank?1.5:s.pattern==='Stampede'||s.pattern==='Crossfire'?3.5:1.15)){
   const targetX=s.x+(p.hunter?0:p.offsetX),targetZ=s.z+(p.hunter?0:p.offsetZ)*ARENA.unitZ;
   const dx=targetX-p.x,dz=(targetZ-p.z)/ARENA.unitZ,len=Math.hypot(dx,dz)||1;
   const steer=Math.min(1,dt*(p.hunter?4:level<2?.45:.72));
   const vx=p.vx*(1-steer)+(dx/len)*p.speed*steer;
   const vz=p.vz*(1-steer)+(dz/len)*p.speed*steer;
   const norm=Math.hypot(vx,vz)||1;
   p.vx=vx/norm*p.speed;p.vz=vz/norm*p.speed;
  }
  p.x+=p.vx*dt;p.z+=p.vz*ARENA.unitZ*dt;
  if(Math.abs(p.x)>ARENA.halfW-.12){p.x=clamp(p.x,-ARENA.halfW+.12,ARENA.halfW-.12);p.vx=-p.vx*.88;}
  if(p.z<ARENA.nearZ+14||p.z>ARENA.farZ-14){p.z=clamp(p.z,ARENA.nearZ+14,ARENA.farZ-14);p.vz=-p.vz*.88;}
  if(Math.hypot(p.x-s.x,(p.z-s.z)/ARENA.unitZ)<.22&&p.life>0){
   const old=s.value;s.value=pulseResult(old,p.value);if(old*p.value>0)s.absorbed+=Math.abs(p.value);else s.canceled+=Math.min(Math.abs(old),Math.abs(p.value));effect(old*p.value>0);
   const sum=`${signed(old)} + (${signed(p.value)}) = ${signed(old+p.value)}`;
   note(`${sum} ${old*p.value>0?'· absorbed':'· canceled'}`);
   p.life=0;if(!s.value){stop(false,`${sum} · Your army was exhausted.`);return;}
  }
 }
 s.pulses=s.pulses.filter(p=>p.life>0);syncPads();
}
function poly(points,color){g.fillStyle=color;g.beginPath();points.forEach((p,i)=>i?g.lineTo(p.x,p.y):g.moveTo(p.x,p.y));g.closePath();g.fill();}
function label(x,y,text,color,size=15){g.font=`800 ${size}px system-ui`;const w=textWidth(text)+14;g.fillStyle=color;g.beginPath();g.roundRect(x-w/2,y-size*.7,w,size+10,6);g.fill();g.fillStyle='#fff';g.textAlign='center';g.fillText(text,x,y+4);}
function line(points,color,width=1){g.strokeStyle=color;g.lineWidth=width;g.beginPath();points.forEach((p,i)=>i?g.lineTo(p.x,p.y):g.moveTo(p.x,p.y));g.stroke();}
// Fixed distant scenery; only world geometry uses the traveling projection.
function scenery(){
 if(window.RunEnvironment?.background){RunEnvironment.background(g,W,H,level);return;}
 const sky=g.createLinearGradient(0,0,0,H);sky.addColorStop(0,'#b7cbd0');sky.addColorStop(1,'#91adae');
 g.fillStyle=sky;g.fillRect(0,0,W,H);
}
function paving(bounds,start,end,arena=false){
 g.save();g.beginPath();bounds.forEach((p,i)=>i?g.lineTo(p.x,p.y):g.moveTo(p.x,p.y));g.closePath();g.clip();
 g.fillStyle=arena?'#969f9b':'#959e9a';g.fillRect(0,0,W,H);
 const left=arena?-ARENA.halfW:-.45,right=arena?ARENA.halfW:.45,unit=arena?66:72;
 for(let z=Math.floor(start/unit)*unit;z<=end;z+=unit){
  const a=project(left,z),b=project(right,z);
  g.strokeStyle='rgba(55,84,73,.17)';g.lineWidth=Math.max(.7,1.1*a.sc);
  g.beginPath();g.moveTo(a.x,a.y);g.lineTo(b.x,b.y);g.stroke();
  if(Math.floor(z/unit)%2===0){const m=project(0,z),n=project(0,z+unit);
   g.strokeStyle='rgba(60,89,78,.09)';g.beginPath();g.moveTo(m.x,m.y);g.lineTo(n.x,n.y);g.stroke();}
 }
 g.restore();
}
// Map the floor material onto masonry faces with a lightweight affine transform.
function masonryFace(points,tint=0){
 poly(points,'#8d9a94');
 if(tint){g.save();g.globalAlpha=Math.min(.26,tint);poly(points,'#415c52');g.restore();}
}
function pier(x,z,width,depth){const q=project(x,z),w=width*q.sc,h=depth*q.sc,off=w*.42;
 for(let y=0;y<h;y+=22*q.sc){if(q.y+y-4*q.sc>H+2)break;const dh=Math.min(22*q.sc,h-y),t=y/h,flare=1+t*.16;
 const a={x:q.x-w*flare,y:q.y+y},b={x:q.x+w*.3*flare,y:q.y+y},c={x:b.x,y:b.y+dh},d={x:a.x,y:a.y+dh};
 masonryFace([a,b,c,d],.22+t*.20);masonryFace([b,{x:b.x+off,y:b.y-4*q.sc},{x:c.x+off,y:c.y-4*q.sc},c],.45+t*.15);
 line([d,c],'#3e493b66',.8);}
 // Mist follows the silhouette, without rectangular overlays across the scenery.
 g.save();g.globalAlpha=.3;g.strokeStyle='#587347';g.lineWidth=2*q.sc;g.beginPath();g.moveTo(q.x-w*.7,q.y);g.bezierCurveTo(q.x-w*.3,q.y+h*.1,q.x-w*.9,q.y+h*.25,q.x-w*.5,q.y+h*.4);g.stroke();g.restore();}
function supports(){
 for(const x of [-ARENA.halfW+.17,ARENA.halfW-.17])
  for(const z of [ARENA.nearZ+15,ARENA.farZ-15])pier(x,z,26,520);
}
function wallSegment(x1,z1,x2,z2,index,low=false){
 const a=project(x1,z1),b=project(x2,z2),h=low?12:25;
 poly([{x:a.x,y:a.y-h*a.sc},{x:b.x,y:b.y-h*b.sc},b,a],'#7b8c85');
 line([{x:a.x,y:a.y-h*a.sc},{x:b.x,y:b.y-h*b.sc}],'#bdc7ba',Math.max(1,2*a.sc));
}
function bridgeWalls(){for(let z=1440;z>-150;z-=36){if(z>410&&z<950)continue;for(const side of [-1,1])wallSegment(side*.46,z,side*.46,z+36,Math.floor(z/36));}}
function arenaWalls(){
 const w=ARENA.halfW;
 for(const side of [-1,1])for(let z=ARENA.nearZ;z<ARENA.farZ;z+=52)
  wallSegment(side*w,z,side*w,Math.min(ARENA.farZ,z+52),0,false);
 // Bridge entrance and exit openings in the near and far rails.
 for(const edge of [ARENA.nearZ,ARENA.farZ])for(let x=-w;x<w;x+=.24){
  const stop=Math.min(w,x+.24);if(Math.abs((x+stop)/2)<.54)continue;
  wallSegment(x,edge,stop,edge,0,edge===ARENA.nearZ);
 }
}
function drawArchitecture(){scenery();supports();
 const path=[project(-.45,-150),project(.45,-150),project(.45,1500),project(-.45,1500)];poly(path.map(p=>({x:p.x,y:p.y+18*p.sc})),'#514b43');poly(path,'#b5a07a');paving(path,Math.max(-150,s.forward-140),s.forward+1400);
 bridgeWalls();
 const corners=[project(-ARENA.halfW,ARENA.farZ),project(ARENA.halfW,ARENA.farZ),
  project(ARENA.halfW,ARENA.nearZ),project(-ARENA.halfW,ARENA.nearZ)];
 poly(corners.map(p=>({x:p.x,y:p.y+30*p.sc})),'#586c63');
 poly(corners,'#99a39d');paving(corners,ARENA.nearZ,ARENA.farZ,true);
 line([...corners,corners[0]],'#bec7bb',Math.max(1.2,2*corners[2].sc));
 arenaWalls();
}
// Only cache identical projections. Never resample or round a moving camera.
function architecture(){
 if(s.camera!==previousCamera || s.forward!==previousForward){
  previousCamera=s.camera;previousForward=s.forward;cached=false;
  drawArchitecture();
  return;
 }
 if(!cached){
  layer.width=c.width;layer.height=c.height;
  const screen=g;
  try{
   g=layer.getContext('2d');
   g.setTransform(screen.getTransform());
   drawArchitecture();
   cached=true;
  }finally{g=screen;}
 }
 g.save();g.resetTransform();g.drawImage(layer,0,0);g.restore();
}
function draw(){
 architecture();
 // Preview only the imminent arrivals to keep the signed labels readable.
 for(const site of s.attackPlan){
  const opening=(s.phase==='warn'||s.phase==='wave')&&site.delay===0;
  const followUp=s.attackStarted!==null&&['attack','open','recover'].includes(s.phase)&&
   !s.deployed.includes(site.id)&&site.delay-(s.arenaClock-s.attackStarted)<=.85;
  if(!opening&&!followUp)continue;
  const p=project(site.x,site.z);
  label(p.x,p.y+3*Math.sin(clock*6),signed(site.value),site.value>0?'#126caa':'#b93451',17);
 }
 if(shelters&&(s.phase==='warn'||s.wave)){
  for(const x of [-1.38,1.38]){
   const p=project(x,625);
   g.beginPath();g.ellipse(p.x,p.y,half*.255*p.sc,Math.abs(project(x,662).y-p.y),0,0,7);
   g.fillStyle='#feda6466';g.fill();g.lineWidth=3;g.strokeStyle='#ffec92';g.stroke();
   label(p.x,p.y-26,'SAFE','#79561b',12);
  }
 }
 // The operations are glowing words *on* the stone floor, not floating
 // labels or physical button discs. Only the collected light fades.
 if(s.mode!=='approach')for(const pad of [...s.padGhosts,...s.pads]){
  const ghost=pad.expires!==undefined;
  const age=s.arenaClock-pad.bornAt;
  const forming=!ghost&&pad.active&&age<PAD_GLOW_SECONDS;
  if(!ghost&&!pad.active){
   const q=project(pad.x,pad.z);
   g.save();g.font='bold 17px system-ui';g.textAlign='center';g.fillStyle='#263e4b';
   g.fillText((pad.role==='flip'?'×(−1)  ':'')+Math.ceil(pad.readyAt-s.arenaClock)+'s',q.x,q.y);
   g.restore();continue;
  }
  const p=project(pad.x,pad.z),rx=half*.225*p.sc,ry=rx*.50;
  // The sign of the *operation* determines the light color.
  const negative=/[−-]/.test(pad.label);
  const light=negative?{
   inner:'255,215,223',mid:'255,71,111',outer:'255,34,70',
   rim:'255,129,146',shadow:'#ff4969',ink:'#fff7f7',outline:'#52182c'
  }:{
   inner:'215,251,255',mid:'60,206,249',outer:'27,112,229',
   rim:'128,225,255',shadow:'#41cfff',ink:'#f9ffff',outline:'#103957'
  };
  const timeIn=ghost?clamp((pad.expires-s.arenaClock)/.52,0,1):
   clamp(age/PAD_GLOW_SECONDS,0,1);
  const power=timeIn*(.95+.05*Math.sin(clock*6+pad.x*3));
  // Measure the operation so long values like ×(−1) fit within the light.
  const fontPx=Math.max(38,54*p.sc);
  g.save();g.translate(p.x,p.y);g.scale(1,.61);
  g.font=`italic 900 ${fontPx}px system-ui`;
  const radiusX=Math.max(rx,textWidth(pad.label)*.61);
  g.restore();
  const tile=lightTile(pad,p,rx,negative,light,fontPx,radiusX);
  g.save();g.translate(p.x,p.y);
  g.globalAlpha=power;g.globalCompositeOperation='screen';
  g.drawImage(tile.fx,-tile.w,-tile.h,tile.w*2,tile.h*2);
  g.strokeStyle='rgba('+light.rim+',.85)';g.lineWidth=Math.max(1.5,2.6*p.sc);
  g.beginPath();g.ellipse(0,0,radiusX*(.98+.04*Math.sin(clock*5)),rx*.74*.61,0,0,Math.PI*2);g.stroke();
  if(!ghost&&age>=PAD_GLOW_SECONDS){
   g.globalCompositeOperation='source-over';
   g.globalAlpha=power*clamp((age-PAD_GLOW_SECONDS)/PAD_TEXT_FADE,0,1);
   g.drawImage(tile.ink,-tile.w,-tile.h,tile.w*2,tile.h*2);
  }
  g.restore();
  // Brief tongues of energy mark a new spot as it materializes.
  if(forming){
   g.save();g.globalAlpha=power*.95;g.strokeStyle=negative?'#ff9aa8':'#b2f5ff';g.shadowColor=light.shadow;g.shadowBlur=14*power;g.lineWidth=1.8*p.sc;
   g.beginPath();for(let i=0;i<6;i++){
    const a=i*Math.PI/3+clock*2.3,x=Math.cos(a)*rx,y=Math.sin(a)*ry;
    g.moveTo(p.x+x,p.y+y);
    g.lineTo(p.x+x*.92+Math.sin(clock*7+i)*3,p.y+y-8*p.sc);
   }g.stroke();g.restore();
  }
 }


 const boss=project(0,ARENA.bossZ),scale=.4+.6*Math.sqrt(Math.min(1.65*startHP,Math.max(0,s.visualHP))/startHP),h=H*.34*boss.sc*scale,w=h*1.05;
 g.fillStyle='#25332d44';g.beginPath();g.ellipse(boss.x+4,boss.y+2,w*.38,h*.07,0,0,7);g.fill();
 // Transform around the feet, never the canvas origin. Each pose shares a cell baseline.
 const placing=s.placeAnim>0,stomping=s.phase==='warn'||s.phase==='wave',hurting=s.canceling&&s.hit>0;
 const pose=hurting?3:stomping?2:placing?1:0;
 const squash=stomping?1-.07*Math.sin(Math.min(1,s.timer/1.2)*Math.PI):1;
 const twist=s.phase==='wave'?Math.sin(clock*9)*.12:0;
 const wobble=hurting?Math.sin(clock*28)*.045:s.absorbing?Math.sin(clock*10)*.025:Math.sin(clock*(s.hp<startHP*.35?11:4))*(s.hp<startHP*.35?.065:.012);
 g.save();g.translate(boss.x,boss.y);g.rotate(twist+wobble);g.scale(1/squash,squash);
 if(s.mode==='exit'||s.mode==='victory')g.globalAlpha=Math.max(0,s.timer/1.05);
 if(sprite.complete&&sprite.naturalWidth){const cw=sprite.naturalWidth/4,ch=sprite.naturalHeight/2;
 const imageSign=s.sign;
 if(s.renderPose!==pose){s.previousPose=s.renderPose??pose;s.renderPose=pose;s.poseStarted=clock;}
 const blend=Math.min(1,(clock-s.poseStarted)/.14),alpha=g.globalAlpha;
 if(blend<1){g.globalAlpha=alpha*(1-blend);g.drawImage(sprite,s.previousPose*cw+24,imageSign>0?0:ch,cw-48,ch,-w/2,-h,w,h);}
 g.globalAlpha=alpha*blend;g.drawImage(sprite,pose*cw+24,imageSign>0?0:ch,cw-48,ch,-w/2,-h,w,h);
 }else{g.drawImage(creatures[s.sign][pose%4],-w/2,-h,w,h);}g.restore();

 label(boss.x,boss.y-h-20,survival?'AVOID':`${signed(s.sign*s.hp)} BOSS`,s.sign>0?'#126caa':'#b93451',Math.max(12,16*boss.sc));
 if(waves&&s.phase==='warn')label(boss.x,boss.y-h-45,`Turning: ${s.nextSign>0?'+':'−'}`,s.nextSign>0?'#126caa':'#b93451',14);
 if(s.wave){const q=project(0,s.wave.z),swell=.78+.22*Math.sin(clock*10);g.strokeStyle='#dff8ff';g.lineWidth=6;g.beginPath();g.ellipse(q.x,q.y,half*1.32*q.sc,16*q.sc*swell,0,0,7);g.stroke();g.strokeStyle='#7be7ff';g.lineWidth=2.2;g.beginPath();g.ellipse(q.x,q.y,half*1.22*q.sc,10*q.sc*swell,0,0,7);g.stroke();label(q.x,q.y-8,'×(−1)','#794c97',14);}
 if(s.phase==='wave'){g.strokeStyle=s.sign>0?'#7ae7ff':'#ff8eaf';g.lineWidth=4;g.beginPath();g.ellipse(boss.x,boss.y-h*.5,w*.7,h*.55,s.flip*.3,0,Math.PI*1.8);g.stroke();}
 const occupied=s.pads.map(p=>{
  const q=project(p.x,p.z);
  return {x:q.x,y:q.y,w:p.role==='flip'?80:54,h:25};
 });
 const playerPoint=project(s.x,s.z);
 occupied.push({x:playerPoint.x,y:playerPoint.y+19,w:48,h:39},{x:boss.x,y:boss.y-h-20,w:62,h:16});
 for(const p of [...s.pulses].sort((a,b)=>b.z-a.z)){
  const q=project(p.x,p.z),count=Math.min(22,Math.abs(p.value));
  const r=Math.max(4.5,7.4*q.sc),spread=Math.sqrt(count)*r*1.1;
  const sign=p.value<0?-1:1;
  for(let i=0;i<count;i++){
   const a=i*2.399963,d=Math.sqrt((i+.5)/count)*spread;
   const bx=q.x+Math.cos(a)*d,by=q.y+Math.sin(a)*d*.45;
   g.drawImage(creatures[sign][i%4],bx-r,by-r*2+Math.sin(clock*8+i)*r*.18,r*2,r*2);
  }
  let y=q.y-spread*.55-22*r/8;
  for(let j=0;j<7&&occupied.some(o=>Math.abs(o.x-q.x)<o.w+22&&Math.abs(o.y-y)<o.h+10);j++)y-=24;
  if(y<70)y=q.y+spread*.55+18;
  if(Math.abs(y-q.y)>52)line([q,{x:q.x,y}],'#243f5077',1.5);
  occupied.push({x:q.x,y,w:24,h:13});
  label(q.x,y,signed(p.value),sign>0?'#176bb0':'#bb304f',Math.max(11,14*q.sc));
 }
 const player=project(s.x,s.z),n=Math.min(65,Math.max(0,Math.round(s.visualArmy))),r=Math.min(10,H*.016)*player.sc,spread=Math.min(H*.10,Math.sqrt(n)*r*1.1);
 g.fillStyle='#25332d44';g.beginPath();g.ellipse(player.x+3,player.y+2,spread+5,spread*.5,0,0,7);g.fill();
 if(s.dash>0){
  for(let i=1;i<=5;i++){
   const q=project(s.x-i*s.dashX*.09,s.z-i*s.dashZ*13);
   g.globalAlpha=(6-i)*.12;g.drawImage(creatures[s.value<0?-1:1][i%4],q.x-r,q.y-r*2,r*2,r*2);
  }
  g.globalAlpha=1;
 }
 for(let i=0;i<n;i++){const a=i*2.4,d=Math.sqrt((i+.5)/n)*spread,x=player.x+Math.cos(a)*d,y=player.y+Math.sin(a)*d*.45;g.drawImage(creatures[s.value<0?-1:1][i%4],x-r,y-r*2+Math.sin(clock*7+i)*r*.15,r*2,r*2);}
 if(s.canceling||s.absorbing){
  for(let i=0;i<5;i++){
   const k=(clock*2.8+i/5)%1;
   g.drawImage(creatures[s.value<0?-1:1][i%4],player.x+(boss.x-player.x)*k-r,
    player.y+(boss.y-h*.48-player.y)*k-r-14*Math.sin(k*Math.PI),r*2,r*2);
  }
 }
 Arcade.draw(g,paused?0:Math.min(.05,clock-(s.lastDraw??clock)),player,s.value,clock);
 s.lastDraw=clock;
 label(player.x,Math.min(H-76,player.y+spread*.5+23),signed(s.value),s.value>0?'#147bbb':'#c33953',18);
 const phase=s.mode==='exit'?'Victory':paused?'Paused':s.phase==='warn'?`${s.pattern} in ${Math.ceil(s.timer)}s`:
  s.phase==='wave'?'×(−1) wave':s.phase==='recover'?'Recovery':s.pattern+' · '+(survival?'Evade':'Exposed');
 const health=survival?`Survival · ${Math.floor(s.arenaClock)} s`:`Dr. Fin ${level+1} · ${signed(s.sign*s.hp)}`;
 const hint=s.ready>s.arenaClock?'Dash · '+Math.ceil(s.ready-s.arenaClock)+'s':'Shift · Dash';
 if($('dash').textContent!==hint)$('dash').textContent=hint;
 if($('phase').textContent!==phase)$('phase').textContent=phase;
 if($('health').textContent!==health)$('health').textContent=health;
 if(s.drawnHP!==s.hp){
  $('hpFill').style.width=Math.min(100,100*s.hp/startHP)+'%';
  s.drawnHP=s.hp;
 }
}
function frame(t){pending=false;let dt=Math.min(.10,last?(t-last)/1000:0);last=t;while(dt>0&&!paused&&!s.end){const slice=Math.min(dt,1/60);step(slice);dt-=slice;}draw();if(!paused&&!s.end)schedule();}function pointer(e){const r=c.getBoundingClientRect(),px=e.clientX-r.left,py=e.clientY-r.top,far=1/(1+1100/510),sc=clamp(far+(py-horizon)*(1-far)/(near-horizon),.4,1.2);s.tx=(px-W/2)/(half*sc)+s.camera;s.tz=clamp(s.forward+510*(1/sc-1),ARENA.nearZ+14,ARENA.farZ-18);s.tx=clamp(s.tx,-ARENA.halfW+.12,ARENA.halfW-.12);}
c.onpointerdown=e=>{drag=true;c.setPointerCapture(e.pointerId);pointer(e);};c.onpointermove=e=>{if(drag)pointer(e);};c.onpointerup=c.onpointercancel=()=>drag=false;
function pause(){if(s.end)return;keys.clear();last=0;schedule();paused=!paused;$('pause').textContent=paused?'Resume':'Pause';} $('pause').onclick=pause;$('restart').onclick=$('retry').onclick=reset;
$('help').onclick=()=>{if(s.end)return;keys.clear();schedule();paused=true;$('pause').textContent='Resume';$('helpDialog').showModal();};$('closeHelp').onclick=()=>{$('helpDialog').close();};$('helpDialog').onclose=()=>{if(paused)pause();};$('start').onclick=()=>{$('intro').close();reset();};
$('full').onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else if(document.documentElement.requestFullscreen)await document.documentElement.requestFullscreen();else note('Use Safari’s Add to Home Screen for a full-screen view.');}catch(e){note('Fullscreen is unavailable in this browser.');}};
for(const button of document.querySelectorAll('[data-x]')){button.onpointerdown=e=>{e.preventDefault();held={x:+button.dataset.x,z:+button.dataset.z};button.setPointerCapture(e.pointerId);};button.onpointerup=button.onpointercancel=()=>held={x:0,z:0};}
addEventListener('keydown',e=>{if(document.querySelector('dialog[open]'))return;const key=e.key.length===1?e.key.toLowerCase():e.key;if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight',' '].includes(key))e.preventDefault();if(key==='Shift'&&!e.repeat){s.dashRequest=s.arenaClock+.2;dash();}if(key===' '&&!e.repeat)pause();if(key==='r'&&!e.repeat)reset();keys.add(key);});addEventListener('keyup',e=>keys.delete(e.key.length===1?e.key.toLowerCase():e.key));addEventListener('blur',()=>{keys.clear();held={x:0,z:0};if(!s.end){schedule();paused=true;$('pause').textContent='Resume';}});
$('menu').onclick=()=>{if(params.has('embedded'))parent.postMessage({type:'integer-boss-menu'},location.origin);else location.href='./';};
window.BossLab={arena:ARENA,snapshot:()=>JSON.parse(JSON.stringify(s)),project:(x,z)=>project(x,z),options,crossesZero,pulseResult,draw,test:(patch)=>Object.assign(s,patch),step};reset();if(params.has('embedded')||params.has('autostart')){$('intro').close();}else paused=true;
})();
