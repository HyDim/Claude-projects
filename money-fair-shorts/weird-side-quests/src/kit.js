// What every film shares: people who can act, the quest marker, props, rooms, lights.
import {THREE,rng,mat,add,S,B,L,limb,tex} from './lib.js';
export const V=(...a)=>new THREE.Vector3(...a),cl=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),sg=(t,a,b)=>cl((t-a)/(b-a)),sm=x=>x*x*(3-2*x),ease=(t,a,b)=>sm(sg(t,a,b)),mix=(a,b,k)=>a+(b-a)*k;
export const back=x=>1+2.7*(x-1)**3+1.7*(x-1)**2; // overshoots a little, for things that pop in
let nid=1000;export const part=()=>nid++;
export const A=(...a)=>{const m=add(...a);m.userData.id=nid;return m};
export const G=(p,at=[0,0,0])=>{const g=new THREE.Group();g.position.set(...at);p.add(g);return g};
const glow=(c,e,i)=>mat(c,{emissive:e,emissiveIntensity:i}),lidG=new THREE.SphereGeometry(.137,32,16,0,6.2832,0,Math.PI/2);
export function marker(p,at,s=.42){const g=G(p,at),m=glow('#f5cf6a','#e3a336',.55);g.scale.setScalar(s);part();A(g,L([[0,0],[.1,0],[.15,.03],[.2,.2],[.31,.74],[.32,.88],[.24,.98],[.1,1.01],[0,1.01]],36),m,[0,.34,0]);part();A(g,S(.17),m,[0,.1,0],[0,0,0],[1,.92,1]);return g}

const stripes=(a,b)=>tex(8,128,(x,w,h)=>{x.fillStyle=a;x.fillRect(0,0,w,h);x.fillStyle=b;for(let i=0;i<6;i++)x.fillRect(0,i*h/6,w,h/12)});
// One townsperson. o: skin lid nose hair top trim, and any of bun strand bob tash('big'|'curl') beard glasses hat('post'|'emperor'|'cap'|'pot'|'baker'|'veil'|'beanie') gold wide boots pants mask stripe (second color of a striped jumper)
export const SKIN={peach:{skin:'#e0a27c',lid:'#cf8d68',nose:'#d4835f'},pale:{skin:'#f2c9a0',lid:'#dba077',nose:'#dd8f68'},brown:{skin:'#a3603f',lid:'#854a30',nose:'#8f5236'},dark:{skin:'#6b4028',lid:'#54301e',nose:'#5c3522'}};
export function person(p,at,o){const M=G(p,at),bod=G(M),{skin,lid,nose,hair}=o,w=o.wide||1;
 part();const belly=A(bod,L([[0,0],[.5,0],[.56,.25],[.55,.8],[.47,1.25],[.3,1.55],[.16,1.66],[0,1.66]]),mat(o.stripe?'#fff':o.top,o.stripe?{side:2,map:stripes(o.top,o.stripe)}:{side:2}),[0,.35,0],[0,0,0],[1,1,.8]);
 if(o.apron){part();A(bod,L([[0,0],[.53,0],[.585,.25],[.575,.8],[.5,1.2],[0,1.2]],48),mat(o.apron,{side:2}),[0,.36,.03],[0,0,0],[.8,1,.8])}
 part();A(bod,new THREE.TorusGeometry(.25,.06,10,30),o.trim,[0,1.56,.02],[Math.PI/2,0,0],[1,.85,1]);part();A(bod,new THREE.TorusGeometry(.54,.055,8,40),o.trim,[0,1,0],[Math.PI/2,0,0],[1,.82,1]);
 const h=G(M,[0,2.12,.02]);part();A(h,S(.42),skin,[0,.1,0],[0,0,0],[.9*w,1.16,.9]);A(h,S(.36),skin,[0,-.16,.03],[0,0,0],[1.02*w,.85,.95]);part();for(const s of[-1,1])A(h,S(.1),skin,[s*.39*w,0,0],[0,0,0],[.6,1.2,1]);
 part();if(o.bun||o.bob){A(h,S(.45),hair,[0,.2,-.09],[0,0,0],[.96*w,1.05,.86]);if(o.bun)A(h,S(.2),hair,[0,.76,-.05]);else for(const s of[-1,1])A(h,S(.2),hair,[s*.36*w,-.12,-.12],[0,0,0],[.8,1.7,.9])}else if(o.hair&&o.hat!=='beanie')for(const s of[-1,1]){A(h,S(.13),hair,[s*.36*w,.2,-.1],[0,0,0],[.7,1.2,1.2]);A(h,S(.1),hair,[s*.37*w,.05,-.12])}
 if(o.mop){part();for(let i=0;i<9;i++){const a=i/8*Math.PI;A(h,S(.17),hair,[Math.cos(a)*.36*w,.34+Math.sin(a)*.24,-.02])}}
 if(o.strand)A(h,limb([[-.03,.56,.05],[.02,.72,.05],[.12,.74,.05]],[.02,.02,.012],10,6),hair);
 part();const lady=o.bun||o.bob;A(h,S(.13),nose,[0,-.03,.4],[0,0,0],[lady?.75:1,lady?.9:1.15,1]);
 part();if(o.tash==='big')A(h,limb([[-.24,-.24,.3],[-.1,-.16,.39],[0,-.18,.41],[.1,-.16,.39],[.24,-.24,.3]],[.015,.07,.055,.07,.015],24,10),hair);if(o.tash==='curl')A(h,limb([[-.33,-.08,.27],[-.25,-.2,.32],[-.08,-.17,.4],[.08,-.17,.4],[.25,-.2,.32],[.33,-.08,.27]],[.012,.04,.05,.05,.04,.012],30,10),hair);
 if(o.beard)A(h,S(.3),hair,[0,-.36,.1],[0,0,0],[1.05,.95,.85]);part();const mouth=A(h,S(.07),'#3a1418',[0,-.31,o.beard?.36:.33],[0,0,0],[1.1,.4,.4]);
 if(o.mask){part();A(h,S(.42),o.mask,[0,.15,0],[0,0,0],[.955*w,.46,.915])}
 const eyes=[],lids=[],brows=[];for(const s of[-1,1]){const x=s*.16*w;part();A(h,S(.125),'#fff8e6',[x,.15,.29],[0,0,0],[1,1.1,.7]);part();eyes.push(A(h,S(.05),mat('#0c0f14',{roughness:1}),[x,.15,.385],[0,0,0],[1,1.15,.4]));part();lids.push(A(h,lidG,mat(lid,{side:2}),[x,.15,.29],[0,0,0],[1.02,1.12,.74]));part();brows.push(A(h,B(.24,.055,.06,.02),o.brows||hair||'#4a3328',[s*.17*w,.4,.35]));
  if(o.glasses){part();A(h,new THREE.TorusGeometry(.155,.022,8,28),'#131a38',[x,.15,.4])}}
 if(o.hat==='post'){part();A(h,L([[0,.3],[.42,.3],[.44,.2],[.4,.16],[.4,.34],[.47,.5],[.45,.56],[0,.6]],40),o.hatc||'#22326b',[0,.12,-.02]);part();A(h,new THREE.CylinderGeometry(.42,.42,.09,40),'#e3a336',[0,.35,-.02]);part();A(h,S(.3),'#131a38',[0,.33,.3],[.25,0,0],[1.1,.12,.75])}
 if(o.hat==='emperor'){part();A(h,S(.5),'#131a38',[0,.56,0],[0,0,0],[1.25,.55,.42]);part();A(h,new THREE.TorusGeometry(.5,.035,8,40,Math.PI),'#e3a336',[0,.55,.12],[0,0,0],[1.24,.55,1]);part();A(h,limb([[0,.72,.2],[.06,.98,.16],[.22,1.12,.1]],[.07,.1,.02],16,10),'#b8402f')}
 if(o.hat==='beanie'){part();A(h,S(.45),o.hatc||'#8a2f24',[0,.33,-.04],[0,0,0],[.93*w,.8,.95]);part();A(h,new THREE.TorusGeometry(.385,.075,10,36),o.hatc||'#8a2f24',[0,.36,-.02],[Math.PI/2-.12,0,0],[w,1,1])}
 if(o.hat==='cap'){part();A(h,S(.44),o.hatc||'#3c5aa8',[0,.3,-.03],[0,0,0],[.95*w,.8,.95]);part();A(h,S(.3),o.hatc||'#3c5aa8',[0,.36,.32],[.15,0,0],[1.05,.13,.9])}
 let pot;if(o.hat==='pot'){pot=G(h,[0,.36,-.02]);part();A(pot,L([[.47,0],[.45,.03],[.44,.34],[.38,.42],[0,.43]],36),mat('#8a8d88',{side:2,roughness:.4}));part();A(pot,B(.62,.07,.1,.03),'#3b2418',[.72,.12,0])}
 if(o.hat==='baker'){part();A(h,L([[.4,.3],[.4,.6],[.52,.78],[.5,1],[.3,1.12],[0,1.14]],40),mat('#fff8e6',{side:2}),[0,.12,-.02])}
 if(o.hat==='veil'){part();A(h,L([[.62,-1],[.55,-.2],[.47,.35],[.3,.58],[0,.66]],40),mat('#f6fff0',{side:2}),[0,.1,-.2],[-.12,0,0],[1,1,.75]);part();for(let i=0;i<7;i++){const a=(i/6-.5)*2.2;A(h,S(.075),i%2?'#e8b24a':'#fff0cf',[Math.sin(a)*.38,.62,Math.cos(a)*.26-.05])}}
 if(o.boots)for(const s of[-1,1]){part();A(M,limb([[s*.2,.5,0],[s*.22,.2,.06]],[.15,.13],6,10),o.pants||'#22326b');part();A(M,S(.17),o.boots,[s*.23,.12,.16],[-.25,0,0],[.95,.75,1.5])}
 if(o.gold)for(const s of[-1,1]){part();A(M,S(.2),'#e3a336',[s*.44,1.78,.02],[0,0,0],[1.1,.5,1])}
 const arms=[-1,1].map(s=>{part();const u=A(M,S(.1),mat(o.sleeve||o.top));part();return{s,u,h:A(M,S(.13),skin,[0,0,0],[0,0,0],[1,.9,.9])}});let was='';
 const R=o.seed||1,q={g:M,head:h,body:bod,pot,belly,
  hands(l,r){const k=l+'|'+r;if(k===was)return;was=k;[l,r].forEach((e,i)=>{const a=arms[i],s=a.s;a.u.geometry.dispose();const sh=[s*.4,1.72,.02],out=e[1]>1.6?.62:.74,el=[mix(s*out,e[0],.12),(sh[1]+e[1])/2-(e[1]>1.7?.05:.14),.2+e[2]*.3];a.u.geometry=limb([sh,el,e],[.15,.14,.13],18,12);a.h.position.set(...e)})},
  // mood: lid 0 open..1 shut, brow angle, up = brows raised, mouth [w,h], look [x,y]
  act(t,{look=[0,0],lid:ld=.42,brow=-.12,up=0,mouth:m=[1.1,.35],tilt=0,nod=0,turn=0,talk=false,bob=1}={}){const br=Math.sin(t*2.2+R)*.012*bob;bod.scale.y=1+br;h.position.y=2.12+br*1.5;h.rotation.set(nod,turn,tilt);
   const bl=((t*1.0+R*.77)%2.9)<.12;eyes.forEach((e,i)=>{e.position.x=(i?1:-1)*.16*w+look[0];e.position.y=.15+look[1]});lids.forEach(e=>{e.rotation.x=bl?1.05:mix(-.95,1.05,ld)});brows.forEach((e,i)=>{e.position.y=.4+up*.045;e.position.z=.35-up*.03;e.rotation.z=(i?1:-1)*brow});const tk=talk?Math.abs(Math.sin(t*13+R))*.8:0;mouth.scale.set(m[0],m[1]+tk,.4)}};
 q.hands([-.24,1.15,.68],[.24,1.15,.68]);q.act(0);return q}

// Many simple townspeople in one go. list: {x,z,side,skin,top,hair,seed}; place(i,t) -> {y,lean,roll,look} or null while that one isn't there
export function crowd(p,list){const a=list.map((v,i)=>({...v,i})),two=[1,-1].map(s=>[s,a.filter(v=>(v.side||1)===s)]).filter(x=>x[1].length).map(([s,l])=>half(p,l,s));return(place,t)=>two.forEach(f=>f(place,t))}
// everyone on one side of the rope; k = 1 or -1 says which side it is on
function half(p,list,k){const N=list.length,q=(r,a=20,b=14)=>new THREE.SphereGeometry(r,a,b),white=mat('#fff',{side:2}),bits=[
  ['top',L([[0,0],[.5,0],[.56,.25],[.55,.8],[.47,1.25],[.3,1.55],[.16,1.66],[0,1.66]],20),[0,.35,0],[1,1,.8]],['trim',new THREE.TorusGeometry(.25,.06,8,18),[0,1.92,.02],[1,.85,1],[Math.PI/2,0,0]],['skin',q(.42),[0,2.2,.02],[.92,1.18,.92]],['hair',q(.44),[0,2.36,-.08],[.96,.98,.86]],['nose',q(.13),[0,2.09,.42],[1,1.1,1]],
  ['eye',q(.125),[-.16,2.27,.31],[1,1.1,.7]],['eye',q(.125),[.16,2.27,.31],[1,1.1,.7]],['ink',q(.05,10,8),[-.16,2.27,.405],[1,1.15,.4],0,1],['ink',q(.05,10,8),[.16,2.27,.405],[1,1.15,.4],0,1],['mouth',q(.07,10,8),[0,1.88,.36],[1.3,.7,.4]],
  ['boot',q(.17),[-.23,.12,.16],[.95,.75,1.5]],['boot',q(.17),[.23,.12,.16],[.95,.75,1.5]],['top',limb([[-.38*k,1.72,.02],[-.2*k,1.3,.42],[.42*k,1.32,.78]],[.15,.14,.13],10,8),[0,0,0],[1,1,1]],['top',limb([[.4*k,1.72,.02],[.56*k,1.32,.2],[.48*k,1.32,.52]],[.15,.14,.13],10,8),[0,0,0],[1,1,1]],['skin',q(.14),[.46*k,1.32,.82],[1,1,1]],['skin',q(.14),[.5*k,1.32,.54],[1,1,1]]];
 const fix={eye:'#fff8e6',ink:'#0c0f14',mouth:'#3a1418',boot:'#2a120f',trim:'#efe3c4'},ms=bits.map(([k,g],j)=>{const m=new THREE.InstancedMesh(g,white,N);m.castShadow=m.receiveShadow=true;m.frustumCulled=false;m.userData.id=part();m.userData.many=1+j%2;list.forEach((v,i)=>m.setColorAt(i,new THREE.Color(fix[k]||v[k])));p.add(m);return m}),d=new THREE.Object3D(),e=new THREE.Object3D(),M4=new THREE.Matrix4();d.rotation.order='YXZ';
 return(place,t)=>{list.forEach((v,i)=>{const w=place(v.i,t);d.position.set(v.x,w?w.y||0:-50,v.z);d.rotation.set(w?.lean||0,w?.turn||0,w?.roll||0);d.scale.setScalar(w?1:.001);d.updateMatrix();bits.forEach(([,,at,sc,ro,look],j)=>{e.position.set(...at);if(look&&w)e.position.x+=(w.look||0);e.rotation.set(...(ro||[0,0,0]));e.scale.set(...sc);e.updateMatrix();ms[j].setMatrixAt(i,M4.multiplyMatrices(d.matrix,e.matrix))})});ms.forEach(m=>m.instanceMatrix.needsUpdate=true)}}

// ---- puddings
const potG=L([[0,0],[.13,0],[.17,.02],[.2,.24],[.215,.25],[0,.25]],20),foilG=L([[0,.25],[.225,.25],[.225,.285],[0,.29]],20);
const dots=(x,w,h,xs,r)=>{x.fillStyle='#fff';x.fillRect(0,0,w,h);x.fillStyle='#d98c2b';x.fillRect(0,h*.26,w,h*.46);x.fillStyle='#6b3517';for(const c of xs){x.beginPath();x.arc(w*c,h*.49,r,0,7);x.fill()}};
export const wrap=()=>tex(512,128,(x,w,h)=>dots(x,w,h,[.125,.375,.625,.875],17));
export const bars=(x,X,Y,H,k=1)=>{let q=X;for(const b of[10,6,16,6,10,16,6,10,6,16,10,6,16,6]){x.fillRect(q,Y,b*k,H);q+=(b+7)*k}return q-X};
export const barcoded=()=>tex(1024,256,(x,w,h)=>{dots(x,w,h,[.06,.25,.44],34);x.fillStyle='#fff';x.fillRect(w*.62,h*.22,w*.26,h*.53);x.fillStyle='#0c0f14';bars(x,w*.64,74,102)});
export const label=()=>tex(256,176,(x,w,h)=>{x.fillStyle='#fff0cf';x.fillRect(0,0,w,h);x.fillStyle='#0c0f14';bars(x,22,22,132,1)});
export const FOIL=['#f3dc9a','#e8b24a','#f4ead0','#d5743a'];
export function pudding(p,at,o={}){const g=G(p,at);g.scale.setScalar(o.s||1);part();const c=A(g,potG,mat('#fff',{map:(o.code?barcoded:wrap)()}));part();const f=A(g,foilG,o.foil||'#f3dc9a');g.cup=c;g.foil=f;return g}
// many puddings at once; each slot {x,y,z,ry,at,c}: falls in at `at`, and leaves at `out` if set
export function heap(p,slots){const N=slots.length,pm=new THREE.InstancedMesh(potG,mat('#fff',{map:wrap()}),N),fm=new THREE.InstancedMesh(foilG,mat('#fff',{roughness:.4}),N);for(const m of[pm,fm]){m.castShadow=m.receiveShadow=true;m.frustumCulled=false;p.add(m)}pm.userData.id=fm.userData.id=part();pm.userData.many=1;fm.userData.many=2;const cc=FOIL.map(c=>new THREE.Color(c));slots.forEach((s,i)=>fm.setColorAt(i,cc[Math.floor((s.c??.1)*4)]));const d=new THREE.Object3D();
 return t=>{slots.forEach((s,i)=>{const q=t-(s.at??-9),f=q<0?1:cl(1-q/.42);let x=s.x,y=q<0?-20:s.y+f*f*5+(q>.42?Math.abs(Math.sin((q-.42)*14))*Math.exp(-(q-.42)*9)*.09:0),z=s.z,k=1;if(s.out!=null&&t>s.out){const u=t-s.out;k=cl(1-u/.22);y+=u*3;z+=u*4}d.position.set(x,y,z);d.rotation.set(f*f*1.2,s.ry||0,f*f*.8);d.scale.setScalar(Math.max(k,.001));d.updateMatrix();pm.setMatrixAt(i,d.matrix);fm.setMatrixAt(i,d.matrix)});pm.instanceMatrix.needsUpdate=fm.instanceMatrix.needsUpdate=true}}

// ---- rooms and light
export const check=(a,b,rep)=>tex(256,256,(x,w,h)=>{x.fillStyle=a;x.fillRect(0,0,w,h);x.fillStyle=b;for(let i=0;i<8;i++)for(let j=0;j<8;j++)if((i+j)%2)x.fillRect(i*32,j*32,32,32)},rep);
export function room(sc,{wall='#2f5a58',wall2='#274d4d',floor='#6d4630',z=-2.6,rep=[5,3.4]}={}){part();A(sc,new THREE.PlaneGeometry(14,8),mat('#fff',{map:check(wall,wall2,rep)}),[0,3.6,z]);part();A(sc,new THREE.PlaneGeometry(14,12),mat(floor),[0,0,0],[-Math.PI/2,0,0])}
export function sign(p,at,w,h,draw,o={}){const k=128,g=G(p,at);part();A(g,B(w+.12,h+.12,.08,.02),o.frame||'#6b4028');part();const m=A(g,new THREE.PlaneGeometry(w,h),new THREE.MeshBasicMaterial({map:tex(w*k|0,h*k|0,draw)}),[0,0,.045]);m.castShadow=false;return g}
export const say=(txt,o={})=>(x,w,h)=>{x.fillStyle=o.bg||'#fff0cf';x.fillRect(0,0,w,h);x.fillStyle=o.fg||'#0b1a22';x.textAlign='center';x.textBaseline='middle';const ls=txt.split('\n');ls.forEach((l,i)=>{x.font=`${o.size||h/ls.length*.95}px Jersey`;x.fillText(l,w/2,h*(i+.5)/ls.length+h*.02)})};
export function lights(sc,list,sky=['#7fb2c4',.62,4,[0,1.2,0]]){const LS=list.map(([c,i,p,t,soft=.35,ang=.8])=>{const l=new THREE.SpotLight(c,i,0,ang,.7,1.65);l.castShadow=true;l.shadow.mapSize.set(512,512);l.shadow.bias=-.001;l.shadow.normalBias=.03;l.target.position.set(...t);sc.add(l,l.target);return[l,V(...p),V(...t),soft]});const[c,i,z,a]=sky,d=new THREE.DirectionalLight(c,i);d.castShadow=true;d.shadow.mapSize.set(512,512);d.shadow.normalBias=.04;Object.assign(d.shadow.camera,{left:-z,right:z,top:z,bottom:-z,near:.5,far:30});sc.add(d,d.target);d.target.position.set(...a);return{LS,dome:d,aim:V(...a)}}
// daylight that reaches the whole valley
export const sun=(z=9,aim=[0,1,-4],p=[5,9,7],[c1,i1,c2,i2]=['#fff0cf',2.6,'#cdeed6',1])=>{const mk=(c,i)=>{const d=new THREE.DirectionalLight(c,i);d.castShadow=true;d.shadow.mapSize.set(1024,1024);d.shadow.normalBias=.09;d.shadow.bias=-.0015;Object.assign(d.shadow.camera,{left:-z,right:z,top:z,bottom:-z,near:.5,far:50});return d};return s=>{const a=mk(c1,i1),b=mk(c2,i2);s.add(a,a.target,b,b.target);a.target.position.set(...aim);b.target.position.set(...aim);return{LS:[[a,V(...p).add(V(...aim)),V(...aim),.5]],dome:b,aim:V(...aim)}}};
// inst: many copies of one shape, set(i,x,y,z,scale,ry)
export const inst=(p,g,c,N,solid)=>{const m=new THREE.InstancedMesh(g,typeof c==='string'?mat(c):c,N),d=new THREE.Object3D();m.castShadow=m.receiveShadow=true;m.frustumCulled=false;m.userData.id=part();m.userData.many=1;m.userData.solid=solid;p.add(m);return(i,x,y,z,s=1,ry=0)=>{d.position.set(x,y,z);d.rotation.set(0,ry,0);typeof s==='number'?d.scale.setScalar(Math.max(s,.001)):d.scale.set(...s);d.updateMatrix();m.setMatrixAt(i,d.matrix);m.instanceMatrix.needsUpdate=true}};
export const NIGHT=[['#ffe9c0',46,[2.1,3.4,3.2],[0,1.6,0]],['#5a8cff',46,[-3,4.2,-1.8],[0,1.8,0],.3,.7],['#ffb070',26,[-2.4,1.8,4.2],[0,1.4,0],.6,.9]],DAY=[['#fff0cf',70,[2.4,5,4.6],[0,1.4,0],.5,.9],['#8fc4ae',26,[-3.6,3.4,2.6],[0,1.6,0],.5,.9]];
export const scene=(bg='#050d12')=>{const s=new THREE.Scene();s.background=new THREE.Color(bg);return s};
export {THREE,rng,mat,S,B,L,limb,tex};
