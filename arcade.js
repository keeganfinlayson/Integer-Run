// Shared effects and device-local progress. No timers while the game sleeps.
window.Arcade=(()=>{
 const key='integer-runner-2.1';
 let profile={stars:{},records:{},sound:false,style:0},audio;
 try{Object.assign(profile,JSON.parse(localStorage.getItem(key)||'{}'));}catch{}
 function refresh(){
  try{Object.assign(profile,JSON.parse(localStorage.getItem(key)||'{}'));}catch{}
  caption();
 }
 function save(){try{localStorage.setItem(key,JSON.stringify(profile));}catch{}}
 function record(name,n,low=false){
  const old=profile.records[name];
  if(old==null||(low?n<old:n>old)){profile.records[name]=n;save();}
  return profile.records[name];
 }
 const stars=()=>Object.values(profile.stars).reduce((sum,mask)=>sum+(mask&1)+((mask>>1)&1)+((mask>>2)&1),0);
 function unlock(){
  if(!profile.sound||!window.AudioContext)return;
  try{audio??=new AudioContext();if(audio.state==='suspended')audio.resume().catch(()=>{});}catch{}
 }
 addEventListener('pointerdown',unlock);addEventListener('keydown',unlock);
 let next=0;
 function tone(up,last=false){
  if(!audio||!profile.sound||audio.state!=='running'||audio.currentTime<next)return;
  const t=audio.currentTime;next=t+.07;
  const o=audio.createOscillator(),v=audio.createGain();
  o.frequency.setValueAtTime(last?660:up?330:290,t);
  o.frequency.exponentialRampToValueAtTime(last?990:up?554:120,t+.115);
  v.gain.setValueAtTime(.045,t);v.gain.exponentialRampToValueAtTime(.0001,t+.16);
  o.connect(v).connect(audio.destination);o.start(t);o.stop(t+.17);
 }
 const button=document.getElementById('sound');
 function caption(){button.textContent=profile.sound?'Sound on':'Sound off';button.setAttribute('aria-pressed',profile.sound);}
 button.onclick=()=>{profile.sound=!profile.sound;caption();save();unlock();tone(true);};caption();
 const colors=['#ffdf72','#8dffe4','#ffafd6','#f8faff'];
 const pool=Array.from({length:48},()=>({life:0}));
 let cursor=0;
 function burst(p,up,value){
  const one=Math.abs(value)===1;
  tone(up,one);
  for(let i=0;i<(one?24:12);i++){
   const a=i*2.4,r=22+(i*7)%32;
   Object.assign(pool[cursor++%pool.length],{life:.42,x:p.x,y:p.y-8,dx:r*Math.cos(a),dy:r*Math.sin(a)*.68,
    up:up||one,color:i%2?colors[profile.style]:(up?'#fff':'#ff9286')});
  }
 }
 function draw(g,dt,p,v,t){
  g.save();
  for(const part of pool)if(part.life>0){
   const u=part.life/.42,k=part.up?1-u:u;
   g.fillStyle=part.color;g.globalAlpha=u;
   g.fillRect(part.x+part.dx*k,part.y+part.dy*k-14*(1-u),4,4);
   part.life-=dt;
  }
  g.globalAlpha=1;
  if(Math.abs(v)===1||profile.style){
   g.strokeStyle=colors[profile.style];g.lineWidth=2;
   g.beginPath();g.ellipse(p.x,p.y+1,(20+3*Math.sin(t*6))*p.sc,7*p.sc,0,0,Math.PI*2);g.stroke();
  }
  g.restore();
 }
 return {profile,refresh,save,record,stars,burst,draw,tone,clear:()=>pool.forEach(p=>p.life=0),
  health:[30,40,50,65,80,100,150]};
})();
