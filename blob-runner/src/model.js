/* Exact integer state; independent of rendering. Browser and Node compatible. */
(function(root){
'use strict';
const signed = n => n > 0 ? '+'+n : String(n).replace('-', '−');
function operation(value, op){
  if(!Number.isSafeInteger(value)||!Number.isSafeInteger(op.n)) throw Error('Integer required');
  let out;
  switch(op.kind){
    case 'add': out=value+op.n;break;
    case 'sub': out=value-op.n;break;
    case 'mul': out=value*op.n;break;
    case 'div': if(op.n===0||value%op.n!==0)throw Error('Division must give a whole number');out=value/op.n;break;
    default:throw Error('Unknown operation');
  }
  if(!Number.isSafeInteger(out))throw Error('Quantity outside exact integer range');
  return out===0?0:out;
}
function encounter(a,b){if(!Number.isSafeInteger(a)||!Number.isSafeInteger(b)||!Number.isSafeInteger(a+b))throw Error('Integer required');return a+b;}
function cancellation(a,b,progress){
 if(a*b>=0)throw Error('Opposite signs required');
 const removed=Math.floor(Math.min(Math.abs(a),Math.abs(b))*Math.max(0,Math.min(1,progress)));
 return {a:Math.sign(a)*(Math.abs(a)-removed),b:Math.sign(b)*(Math.abs(b)-removed),removed};
}
const fits=(n,capacity)=>Number.isSafeInteger(n)&&n!==0&&Math.abs(n)<capacity;
const signAllowed=(n,sign)=>Number.isSafeInteger(n)&&n!==0&&Math.sign(n)===sign;
// Course plans use multiples of four so every final division is exact.
// Each start has a matching encounter that preserves its planned total.
const DIFFICULTIES={relaxed:{name:'Relaxed',speed:82},standard:{name:'Standard',speed:120},fast:{name:'Fast',speed:145}};
const LEVELS=[
 {name:'Riverstone Run',start:24,red:-20,blue:48,trim:[12,52],length:3100,theme:0},
 {name:'Amber Crossing',start:40,red:-28,blue:80,trim:[20,92],length:3700,theme:1},
 {name:'Twilight Rush',start:56,red:-36,blue:112,trim:[28,132],length:4300,theme:2},
 ...['Echo Falls','Copper Ridge','Split Summit','Fin’s Citadel'].map((name,i)=>({
  name,start:32+8*i,red:-24,blue:0,trim:[],length:3650+200*i,theme:i+3
 }))
];
function random(seed){return ()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296;};}
function makeLevel(index=0,seed=1,difficulty='standard'){
 const spec={...LEVELS[index]};if(!spec.name)throw Error('Unknown level');
 const rng=random(seed),scale=spec.length/3100;
 // Vary operands without relying on a lucky lane shuffle.
 const offset=4*Math.floor(rng()*3);
 const opening=8+4*Math.floor(rng()*3);
 const extra=index<3?0:[12,20,24,28][index-3]+4*Math.floor(rng()*3);
 if(index>=3){
  const trim=spec.start*2+8;
  spec.trim=[trim-20-4*index,trim];
  spec.blue=trim+16+extra-spec.start-8;
 }
 spec.start+=offset;spec.red+=2*offset;spec.blue-=offset+opening-8;
 const finish=[12,12,32][index]??(extra+4);
 const op=(label,kind,n)=>({label,op:{kind,n}});
 const pads=(id,z,title,items)=>({id,z:z*scale,type:'pads',title,items});
 let rows=[
  pads('start',210,'Choose your opening move',[op('×(−2)','mul',-2),op('+'+opening,'add',opening)]),
  {id:'pair',z:620*scale,hold:870*scale,type:'incoming',title:'Choose one army at the split',items:[{id:'red',v:spec.red},{id:'blue',v:spec.blue}]},
  pads('positiveChoice',1070,'The blue gate needs a positive swarm',[op('×(−1)','mul',-1),op('×(+1)','mul',1)]),
  {id:'positiveGate',z:1270*scale,type:'signGate',sign:1,title:'POSITIVE +'},
  pads('trim',1500,'Choose how much to subtract',spec.trim.map(n=>op('−'+n,'sub',n))),
 ];
 if(index>0)rows.push(pads('reshape',1660,index===1?'Grow or stay?':'Plan for the red swarm',index===1?[op('×1','mul',1),op('×2','mul',2)]:[op('×2','mul',2),op('+4','add',4)]));
 rows.push(
  {id:'lastSwarm',z:1850*scale,hold:1980*scale,type:'swarm',title:'Meet −4',v:-4},
  pads('negativeChoice',2150,'The red gate needs a negative swarm',[op('×(−1)','mul',-1),op('−16','sub',16)]),
  {id:'negativeGate',z:2360*scale,type:'signGate',sign:-1,title:'NEGATIVE −'},
  pads('recover',2580,'Find a small nonzero value',[op('+8','add',8),op(index===1?'+24':'+16','add',index===1?24:16)]),
  pads('final',2870,'One last operation before the size gate',[op('÷4','div',4),op('+'+finish,'add',finish)]),
  {id:'gate',z:spec.length,type:'gate',title:'Finish with 0 < |value| < 5',capacity:5}
 );
 // Later courses offer an extra fork. Keeping the original value always
 // preserves the two base solutions, while the other side changes the route.
 if(index>=3){
  const choices=[op('−8','sub',8),op('+12','add',12),op('×(−1)','mul',-1),op('−4','sub',4)];
  rows.splice(2,0,pads('fork',925,'Choose a path before the blue gate',[op('×1','mul',1),choices[index-3]]));
 }
 for(const row of rows){if(!row.items)continue;if(rng()<.5)row.items.reverse();row.items.forEach((it,i)=>it.x=i? .52:-.52);}
 const level={...spec,index,seed,difficulty,speed:Math.round(DIFFICULTIES[difficulty].speed*Math.sqrt(scale)),view:1100,capacity:5,rows};
 const wins=solve(level).wins;
 for(const key of ['start','final']){
  if(new Set(wins.map(w=>w.actions.find(a=>a.row===key).label)).size!==2)
   throw Error('Unreachable fork on '+spec.name);
 }
 // Stay between the outer edge strips to skip these optional four-unit groups.
 level.pickups=[2455,2725].map((z,i)=>({z:z*scale,x:rng()<.5?-.73:.73,v:i?-4:4}));
 // Optional, oncoming flank formations. The original arithmetic routes
 // remain reachable by steering through the open middle of each pair.
 const sites=[390,2255,1170,1390,2050,2650].slice(0,[2,3,4,4,5,6,6][index]);
 level.raiders=sites.sort((a,b)=>a-b).flatMap((z,i)=>{
  const n=4*(1+Math.floor(rng()*Math.min(3,1+Math.floor(index/2))));
  const side=rng()<.5?-1:1;
  return [-1,1].map((sign,j)=>({id:'raider-'+i+'-'+j,meetZ:z*scale,x:sign*side*.68,v:sign*n}));
 });
 return level;
}
// Enumerate operation choices and both encounter orders; exhausted players never
// inherit an enemy's survivors. Returned traces also support browser route tests.
function solve(level){
 let states=[{value:level.start,actions:[],trace:[level.start]}],failures={zero:0,sign:0,size:0,integer:0};
 const hit=(a,b)=>a*b<0&&Math.abs(a)<=Math.abs(b)?0:encounter(a,b);
 for(const row of level.rows){const next=[];
  for(const state of states){
   const emit=(value,action)=>{if(value===0){failures.zero++;return;}next.push({value,actions:action?[...state.actions,{row:row.id,...action}]:state.actions,trace:[...state.trace,value]});};
   if(row.type==='pads'){for(const it of row.items){try{emit(operation(state.value,it.op),{label:it.label,x:it.x});}catch(e){failures.integer++;}}}
   else if(row.type==='incoming'){
    for(const it of row.items)emit(hit(state.value,it.v),{order:[it.id],x:it.x});
   }else if(row.type==='swarm')emit(hit(state.value,row.v));
   else if(row.type==='signGate'){if(signAllowed(state.value,row.sign))emit(state.value);else failures.sign++;}
   else if(row.type==='gate'){if(fits(state.value,row.capacity))emit(state.value);else failures.size++;}
  }states=next;
 }
 return {wins:states,failures};
}
const LEVEL=makeLevel();
const api={signed,operation,encounter,cancellation,fits,signAllowed,LEVEL,LEVELS,DIFFICULTIES,makeLevel,solve};
if(typeof module!=='undefined')module.exports=api;else root.BlobMath=api;
})(typeof window!=='undefined'?window:globalThis);
