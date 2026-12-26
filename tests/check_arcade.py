"""Run with Python Playwright and installed Chromium. No network required."""
import os
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright

root = Path(__file__).resolve().parents[1]
p = sync_playwright().start()
b = p.chromium.launch(executable_path=os.getenv('CHROMIUM'))
url = 'http://runner.local/'
errors = []

def open_page():
    page = b.new_page(viewport={'width': 1366, 'height': 768})
    page.on('pageerror', lambda error: errors.append(str(error)))
    def local(route):
        if route.request.url.startswith(url):
            route.fulfill(path=root / urlparse(route.request.url).path.lstrip('/'))
        else:
            route.abort()
    page.route('**/*', local)
    return page

# Replay solver choices with keyboard events and fixed ticks. Replace only
# the outbound transition, so the entire matrix can run in a single page.
page = open_page()
page.add_init_script("window.requestAnimationFrame=f=>window.tick=f")
src=(root/'blob-runner/src/game.js').read_text().replace("window.BlobRunner={","window.BlobRunner={step,newRun,state:()=>s,draw,").replace("launchBoss(s.value);","s.mode='boss';")
page.route('**/game.js*',lambda r:r.fulfill(body=src,content_type='application/javascript'))
page.goto(url+'index.html')
results=page.evaluate("""()=>{document.getElementById('intro').close();const R=BlobRunner;let fail=[],passed=0;
for(let seed=1;seed<=3;seed++)for(let index=0;index<7;index++)for(let pace of ['relaxed','standard','fast']){
let L=BlobMath.makeLevel(index,seed,pace);
for(let w of BlobMath.solve(L).wins){
 R.newRun(index,pace,seed);let key='',s=R.state();
 for(let n=0;n<5000&&s.mode==='running';n++){
 let row=L.rows[s.next],x=w.actions.find(a=>a.row===row?.id)?.x||0;
 if(L.raiders.some(a=>a.meetZ-s.position>=-1&&a.meetZ-s.position<75))x=0;
 let next=x<s.target-.035?'ArrowLeft':x>s.target+.035?'ArrowRight':'';
 if(key!==next){dispatchEvent(new KeyboardEvent('keyup',{key}));key=next;dispatchEvent(new KeyboardEvent('keydown',{key}))}
 R.step(1/60)}
 if(s.mode!=='boss'||s.value!==w.value){fail.push([index,pace,w.value,s.mode,s.value,s.log.slice(-4)]);document.getElementById('result').close()}else passed++;
}}
return [passed,fail.length,fail.slice(0,3)]}""")
assert results[0] > 0 and results[1] == 0, results
print('Successful routes', results[0])
# Test signed flank contacts, center bypass and continued motion past the player.
assert page.evaluate("""()=>{
 const R=BlobRunner;
 for(let level=0;level<7;level++){
  let L=BlobMath.makeLevel(level,9),counts=[4,6,8,8,10,12,12];
  if(L.raiders.length!==counts[level]||L.raiders.some(a=>Math.abs(a.v)<4||Math.abs(a.x)!==.68))return false;
 }
 for(let mode of ['merge','cancel','center','zero']){
  R.newRun(0,'standard',9);const s=R.state();
  const a=s.incoming.find(e=>e.optional&&e.v===4),z=a.meetZ;
  s.next=1;s.position=z-1;s.target=s.x=mode==='center'?0:a.x;
  s.value=mode==='merge'||mode==='center'?12:mode==='zero'?-4:-12;
  R.step(1/60);
  if(mode==='center'){
   if(s.value!==12||!a.missed||a.done)return false;
   const before=a.z;for(let i=0;i<70;i++)R.step(1/60);
   if(!a.done||a.z>=before)return false;
  }else if(mode==='merge'){
   if(s.value!==16||!a.done||s.next!==1)return false;
  }else{
   if(!s.cancel||s.cancel.enemyId!==a.id)return false;
   for(let i=0;i<40;i++)R.step(1/60);
   if(mode==='zero'){
    if(s.mode!=='ended'||s.value!==0)return false;
    document.getElementById('result').close();
   }else if(s.value!==-8||!a.done||s.next!==1)return false;
  }
 }
 return true;
}""")
print('Bridge flank attacks passed')
# Real neutral lane through operation pads, with exact values unchanged.
assert page.evaluate("""()=>{
 const R=BlobRunner;R.newRun(0,'fast',1);const s=R.state(),L=R.course();
 s.position=L.rows[0].z-1;s.target=s.x=0;const v=s.value;
 R.step(1/60);return s.next===1&&s.value===v&&s.mode==='running';
}""")
# Label geometry verifies the player's value and operation text do not cover
# one another. The pause controls remain accessible off the active HUD.
assert page.evaluate("""()=>{
 const R=BlobRunner;R.newRun(0,'standard',1);R.draw();
 const {labels,decisions,armies}=R.labelSnapshot();
 const overlap=(a,b)=>a.x1<b.x2&&a.x2>b.x1&&a.y1<b.y2&&a.y2>b.y1;
 return labels.some(a=>a.key==='player')&&labels.every(a=>!decisions.some(b=>overlap(a,b))&&!armies.some(b=>overlap(a,b)));
}""")
page.click('#pause')
assert page.is_visible('#pauseVeil') and page.is_visible('#levels') and page.is_visible('#help')
page.click('#continueRun')
assert not page.is_visible('#pauseVeil') and not page.is_visible('#levels')
print('Quiet HUD and neutral pad lane passed')
page.goto(url+'boss.html?autostart=1&army=12')
print(page.evaluate("""()=>{
const B=BossLab,S=B.snapshot,T=B.test,run=n=>{for(let i=0;i<n;i++)B.step(1/60)},a=(ok,t)=>{if(!ok)throw Error(t)};
for(let x of [0,-1.38,1.38]){
 document.getElementById('restart').click();T({x,z:625,tx:x,tz:625});run(190);a(S().sign===-1&&S().value===(x===0?-12:12),'wave');
}
document.getElementById('restart').click();T({timer:20});run(90);T({x:1.02,z:520,tx:1.02,tz:520});run(1);a(S().value===-12&&S().pads.filter(p=>p.active).length===3,'flip');
run(185);a(S().value===-12,'camp');T({x:0,tx:0});run(2);T({x:1.02,tx:1.02});run(1);a(S().value===12,'recharge');
for(let x of [-.45,0,.45]){
 T({x,tx:x,z:420,tz:805});run(110);a(S().value===12&&S().z>=800,'lane')
}
T({phase:'open',timer:4,value:8,x:0,z:810,tx:0,tz:810,sign:1,hp:10});run(13);a(S().hp===12&&S().value===6,'heal');
T({phase:'open',timer:4,value:-12});run(75);a(S().mode==='exit'&&S().value===0,'perfect');
return 'mechanics passed'
}"""))
# Every scheduled group arrives in its advertised batch, with the exact value.
for level in range(7):
 page.goto(url+f'boss.html?mode=adventure&autostart=1&level={level}&army=2')
 assert page.evaluate("""()=>{
 const B=BossLab,plan=B.snapshot().attackPlan,seen=new Map();
 let count=plan.length,expected=[4,6,8,8,8,10,10];
 const index=Number(new URLSearchParams(location.search).get('level'));
 if(count!==expected[index]||plan.some(p=>!Number.isInteger(p.value)||Math.abs(p.value)<2))return false;
 B.test({value:10000});
 for(let i=0;i<650;i++){
  B.step(1/60);
  const s=B.snapshot();
  if(s.end)return false;
  for(const p of s.pulses)if(!seen.has(p.id)){
   const k=Number(p.id.split('-').at(-1)),site=plan[k];
   if(!site||p.value!==site.value||s.arenaClock-s.attackStarted+1e-6<site.delay)return false;
   seen.set(p.id,p.value);
  }
  if(s.deployed.length===count)return seen.size===count;
 }
 return false;
 }"""), level
print('Signed group batches passed')
page.close()
# Exercise the actual iframe, focus transfer, dash, results and checkpoints.
# Set up end states so this check does not depend on combat skill.
page = open_page()
page.goto(url+'index.html')
def start(mode):
 page.select_option('#mode',mode);page.click('#begin')
def arena(level):
 page.wait_for_function("n=>document.querySelector('iframe')?.contentWindow.BossLab?.snapshot().hp===n",arg=level,timeout=8000)
 return page.frames[-1]
def win(f):
 f.evaluate("""()=>{BossLab.test({value:-2,sign:1,hp:2,mode:'battle',phase:'open',timer:3,x:0,z:810,tx:0,tz:810,pulses:[],wave:null});for(let i=0;i<85;i++)BossLab.step(1/60)}""")
start('practice')
f=arena(100)
page.wait_for_function("document.activeElement.tagName==='IFRAME'",timeout=1800)
page.keyboard.down('ArrowRight');page.keyboard.press('Shift');f.wait_for_function("BossLab.snapshot().x>.5",timeout=2000);page.keyboard.up('ArrowRight')
assert f.evaluate("BossLab.snapshot().ready>0 && BossLab.snapshot().x>.5")
page.keyboard.press('Space')
f.wait_for_function("document.getElementById('pause').innerText==='Resume'",timeout=2000)
page.keyboard.press('Space')
page.wait_for_timeout(100)
assert f.evaluate("document.getElementById('pause').innerText==='Pause'")
f.evaluate("BossLab.test({hp:10,x:0,z:810,tx:0,tz:810,sign:-1,value:1,phase:'open',timer:3});for(let i=0;i<8;i++)BossLab.step(1/60)")
assert f.evaluate("BossLab.snapshot().mode==='lost'")
page.keyboard.press("r")
assert f.evaluate("BossLab.snapshot().hp===100")
win(f)
page.wait_for_selector('#result:visible',timeout=2500)
print(page.inner_text('#result'))
page.click('#chooseLevel')
start('survival')
f=arena(150)
f.evaluate("BossLab.test({x:0,z:810,tx:0,tz:810,sign:1,value:-1,phase:'open',timer:3});for(let i=0;i<8;i++)BossLab.step(1/60)")
print(f.inner_text('#summary'))
f.click('#menu')
start('rush')
for n in [30,40,50,65,80,100,150]:
 f=arena(n)
 if n==40:
  f.click('#menu');page.click('#resumeBoss');f=arena(n)
 win(f)
page.wait_for_selector('#result:visible',timeout=2500)
print(page.inner_text('#result'))
assert page.evaluate("Arcade.profile.records.rushCleared===7 && Arcade.profile.records.rushTotal>Arcade.profile.records.rush6")
page.click('#chooseLevel')
start('endless')
print(page.inner_text('#levelHud'))
assert page.evaluate("BlobRunner.snapshot().mode==='running'")
assert not errors,errors
b.close()
p.stop()
