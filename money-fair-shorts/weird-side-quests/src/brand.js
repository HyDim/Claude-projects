// Profile picture, banner and a sample video cover, drawn with the same renderer as the films.
import {THREE,rng,mat,add,S,B,L,limb,tex} from './lib.js';
import {init,shoot} from './pix.js';
const V=(...a)=>new THREE.Vector3(...a);let nid=1000;const part=()=>nid++,A=(...a)=>{const m=add(...a);m.userData.id=nid;return m},G=(p,at=[0,0,0])=>{const g=new THREE.Group();g.position.set(...at);p.add(g);return g};
const sky=(i=.62,z=4)=>{const d=new THREE.DirectionalLight('#7fb2c4',i);d.castShadow=true;d.shadow.mapSize.set(512,512);d.shadow.normalBias=.04;Object.assign(d.shadow.camera,{left:-z,right:z,top:z,bottom:-z,near:.5,far:30});return d};
const spot=(sc,p,t,c,i,a,r)=>{const l=new THREE.SpotLight(c,i,0,a,.6,1.6);l.castShadow=true;l.shadow.mapSize.set(1024,1024);l.shadow.bias=-.001;l.shadow.normalBias=.03;l.target.position.set(...t);sc.add(l,l.target);return[l,V(...p),V(...t),r]};
const half=new THREE.SphereGeometry(.137,32,16,0,6.2832,0,Math.PI/2),gold=()=>mat('#f5cf6a',{emissive:'#e3a336',emissiveIntensity:.5});
// the quest marker, awake and unimpressed
function marker(p,at,s=1,eyes=false){const g=G(p,at);g.scale.setScalar(s);const m=gold();part();A(g,L([[0,0],[.1,0],[.15,.03],[.2,.2],[.31,.74],[.32,.88],[.24,.98],[.1,1.01],[0,1.01]],36),m,[0,.34,0]);part();A(g,S(.17),m,[0,.1,0],[0,0,0],[1,.92,1]);
 if(eyes)for(const s of[-1,1]){part();A(g,S(.125),'#fff8e6',[s*.15,1.02,.22],[0,0,0],[1.2,1.34,.8]);part();A(g,S(.07),mat('#0c0f14',{roughness:1}),[s*.15,.97,.325],[0,0,0],[1,1.15,.4]);part();A(g,half,mat('#e3a336',{side:2,emissive:'#b8741e',emissiveIntensity:.35}),[s*.15,1.02,.22],[-.04,0,0],[1.22,1.36,.87])}return g}
// one townsperson with a quest
function person(p,at,o){const M=G(p,at),bod=G(M),skin=o.skin,hair=o.hair;part();A(bod,L([[0,0],[.5,0],[.56,.25],[.55,.8],[.47,1.25],[.3,1.55],[.16,1.66],[0,1.66]]),mat(o.top,{side:2}),[0,.35,0],[0,0,0],[1,1,.8]);part();A(bod,new THREE.TorusGeometry(.25,.06,10,30),o.trim,[0,1.56,.02],[Math.PI/2,0,0],[1,.85,1]);part();A(bod,new THREE.TorusGeometry(.54,.055,8,40),o.trim,[0,1,0],[Math.PI/2,0,0],[1,.82,1]);
 const h=G(M,[0,2.12,.02]),w=o.wide||1;h.rotation.z=o.tilt||0;h.rotation.y=o.turn||0;part();A(h,S(.42),skin,[0,.1,0],[0,0,0],[.9*w,1.16,.9]);A(h,S(.36),skin,[0,-.16,.03],[0,0,0],[1.02*w,.85,.95]);part();for(const s of[-1,1])A(h,S(.1),skin,[s*.39*w,0,0],[0,0,0],[.6,1.2,1]);
 part();if(o.bun){A(h,S(.45),hair,[0,.2,-.09],[0,0,0],[.96*w,1.05,.86]);A(h,S(.2),hair,[0,.76,-.05])}else for(const s of[-1,1]){A(h,S(.13),hair,[s*.36*w,.2,-.1],[0,0,0],[.7,1.2,1.2]);A(h,S(.1),hair,[s*.37*w,.05,-.12])}
 if(o.strand)A(h,limb([[-.03,.56,.05],[.02,.72,.05],[.12,.74,.05]],[.02,.02,.012],10,6),hair);
 part();A(h,S(.13),o.nose,[0,-.03,.4],[0,0,0],[o.bun?.75:1,o.bun?.9:1.15,1]);
 part();if(o.tash==='big')A(h,limb([[-.24,-.24,.3],[-.1,-.16,.39],[0,-.18,.41],[.1,-.16,.39],[.24,-.24,.3]],[.015,.07,.055,.07,.015],24,10),hair);if(o.tash==='curl')A(h,limb([[-.33,-.08,.27],[-.25,-.2,.32],[-.08,-.17,.4],[.08,-.17,.4],[.25,-.2,.32],[.33,-.08,.27]],[.012,.04,.05,.05,.04,.012],30,10),hair);
 if(o.beard){A(h,S(.3),hair,[0,-.36,.1],[0,0,0],[1.05,.95,.85])}part();A(h,S(.07),'#3a1418',[0,-.31,o.beard?.36:.33],[0,0,0],[1.1,.32,.4]);
 for(const s of[-1,1]){const x=s*.16*w;part();A(h,S(.125),'#fff8e6',[x,.15,.29],[0,0,0],[1,1.1,.7]);part();A(h,S(.05),mat('#0c0f14',{roughness:1}),[x+(o.look||0),.15,.385],[0,0,0],[1,1.15,.4]);part();A(h,half,mat(o.lid,{side:2}),[x,.15,.29],[o.wide_eyed?-.7:-.08,0,0],[1.02,1.12,.74]);part();A(h,B(.24,.055,.06,.02),hair,[s*.17*w,.4,.35],[0,0,s*(o.brow??-.12)])}
 if(o.hat==='post'){part();A(h,L([[0,.3],[.42,.3],[.44,.2],[.4,.16],[.4,.34],[.47,.5],[.45,.56],[0,.6]],40),'#22326b',[0,.12,-.02]);part();A(h,new THREE.CylinderGeometry(.42,.42,.09,40),'#e3a336',[0,.35,-.02]);part();A(h,S(.3),'#131a38',[0,.33,.3],[.25,0,0],[1.1,.12,.75])}
 if(o.hat==='emperor'){part();A(h,S(.5),'#131a38',[0,.56,0],[0,0,0],[1.25,.55,.42]);part();A(h,new THREE.TorusGeometry(.5,.035,8,40,Math.PI),'#e3a336',[0,.55,.12],[0,0,0],[1.24,.55,1]);part();A(h,limb([[0,.72,.2],[.06,.98,.16],[.22,1.12,.1]],[.07,.1,.02],16,10),'#b8402f')}
 if(o.gold){for(const s of[-1,1]){part();A(M,S(.2),'#e3a336',[s*.44,1.78,.02],[0,0,0],[1.1,.5,1])}}
 const hands=o.hands||[[-.24,1.2,.68],[.24,1.2,.68]];hands.forEach((q,i)=>{const s=i?1:-1,sh=[s*.4,1.72,.02];part();A(M,limb([sh,[s*.74,(sh[1]+q[1])/2-.14,.2+q[2]*.3],q],[.15,.14,.13],18,12),o.top);part();A(M,S(.13),skin,q,[0,0,0],[1,.9,.9])});return M}
const pot=L([[0,0],[.13,0],[.17,.02],[.2,.24],[.215,.25],[0,.25]],20),foil=L([[0,.25],[.225,.25],[.225,.285],[0,.29]],20);
const wrap=()=>tex(512,128,(x,w,h)=>{x.fillStyle='#fff';x.fillRect(0,0,w,h);x.fillStyle='#d98c2b';x.fillRect(0,34,w,58);x.fillStyle='#6b3517';for(let i=0;i<4;i++){x.beginPath();x.arc(64+i*128,63,17,0,7);x.fill()}});
function pudding(p,at,m,f='#f3dc9a',s=1,rot=[0,0,0]){const g=G(p,at);g.scale.setScalar(s);g.rotation.set(...rot);part();A(g,pot,m);part();A(g,foil,f)}
const wallTex=r=>tex(256,256,(x,w,h)=>{x.fillStyle='#2f5a58';x.fillRect(0,0,w,h);x.fillStyle='#274d4d';for(let i=0;i<8;i++)for(let j=0;j<8;j++)if((i+j)%2)x.fillRect(i*32,j*32,32,32)},r);
const css=t=>{const s=document.createElement('style');s.textContent='canvas,body{width:100vw!important;height:100vh!important}#t{position:absolute;inset:0;left:0;right:0;font-family:Jersey;color:#fff0cf}'+t;document.head.append(s)};
const ink=k=>[[1,1],[-1,0],[0,-1],[1,0],[0,1],[-1,-1],[1,-1],[-1,1],[0,2]].map(([x,y])=>`${x*k}px ${y*k}px 0 #05090f`).join(',');

function icon(n){init(200,200);css('');const s=new THREE.Scene();s.background=new THREE.Color('#12303a');part();A(s,new THREE.PlaneGeometry(14,14),mat('#2f7a76'),[0,1,-3.4]);marker(s,[0,0,0],1,true).rotation.y=-.1;
 const LS=[spot(s,[2.4,3,3.4],[0,.8,0],'#fff0cf',34,.7,.3),spot(s,[-3,2.6,1],[0,.8,0],'#8fc4ae',10,.7,.3)],d=sky(1.1);s.add(d,d.target);d.target.position.set(0,.7,0);const c=new THREE.PerspectiveCamera(20,1,.1,60);shoot(s,c,V(0,.86,4.75),V(0,.67,0),LS,d,3,n,V(0,.7,0))}

function banner(n,el){init(640,360);css(`#t div{position:absolute;left:548px;top:534px;width:760px;text-shadow:${ink(8)}}#t h1{font-weight:400;font-size:178px;line-height:.78;margin:0;letter-spacing:1px}#t p{font-size:48px;line-height:1;margin:30px 0 0;color:#f5cf6a;white-space:nowrap;letter-spacing:1px;text-shadow:${ink(4)}}`);el.innerHTML='<div><h1>Weird Side<br>Quests</h1><p>Ridiculous missions. Unreasonable people.</p></div>';
 const s=new THREE.Scene();s.background=new THREE.Color('#050d12');part();A(s,new THREE.PlaneGeometry(26,14),mat('#fff',{map:wallTex([11,6])}),[0,4,-2.6]);part();A(s,new THREE.PlaneGeometry(26,10),'#6d4630',[0,0,0],[-Math.PI/2,0,0]);
 const cup=mat('#fff',{map:wrap()}),R=rng(9),cc=['#f3dc9a','#e8b24a','#f4ead0','#d5743a'];
 const w=person(s,[-4.25,0,0],{skin:'#f2c9a0',lid:'#dba077',nose:'#dd8f68',hair:'#8a2f24',bun:1,top:'#3c5aa8',trim:'#f6fff0',wide_eyed:1,brow:-.3,look:.05,turn:.2,hands:[[-.3,1.1,.6],[.3,1.1,.6]]});marker(s,[-4.25,3.12,.3],.42);
 person(s,[.8,0,0],{skin:'#e0a27c',lid:'#cf8d68',nose:'#d4835f',hair:'#4a3328',strand:1,tash:'big',top:'#b8402f',trim:'#efe3c4'});marker(s,[.8,2.9,.3],.42);pudding(s,[.8,1.06,.72],cup,'#f3dc9a',1.25);
 person(s,[2.42,0,0],{skin:'#a3603f',lid:'#854a30',nose:'#8f5236',hair:'#2a1a14',tash:'curl',hat:'post',top:'#2f6b69',trim:'#e3a336',look:-.03,wide:.94,hands:[[-.28,1.05,.62],[.28,1.05,.62]]});marker(s,[2.42,2.9,.3],.42);part();A(s,new THREE.IcosahedronGeometry(.34,0),mat('#8a8d88',{flatShading:true}),[2.42,1.22,.78],[.4,.5,.2],[1.1,.85,.9]);
 person(s,[4.25,0,0],{skin:'#f2c9a0',lid:'#dba077',nose:'#dd8f68',hair:'#6b4028',beard:1,tash:'big',hat:'emperor',gold:1,top:'#22326b',trim:'#e3a336',brow:.16,look:-.05,turn:-.2,hands:[[-.2,1.15,.62],[.2,1.15,.62]]});marker(s,[4.25,3.3,.3],.42);
 // letters by the hundred, puddings by the thousand, one pile of stones
 for(let i=0;i<230;i++){const x=-6+R()*3.4,z=.75+R()*1.5;part();A(s,B(.46,.03,.3,.008),R()<.2?'#cdeed6':'#fff0cf',[x,.05+R()*(.95-Math.abs(x+4.3)*.24)*(1.1-(z-.75)*.45),z],[(R()-.2)*.9,R()*3,(R()-.5)*.7])}
 for(let y=0;y<4;y++)for(let i=0;i<16;i++)for(let k=0;k<4;k++){const x=-2.75+i*.3*1.5*.86+(k%2)*.13,z=.95+k*.42;if(x>1.6||y>=2.6-k*.55+R()*.9-(Math.abs(x-.8)<.5&&k<1?1.1:0))continue;pudding(s,[x+(R()-.5)*.06,y*.285,z],cup,cc[Math.floor(R()*4)],1,[0,R()*6,0])}
 for(let i=0;i<46;i++){const x=2+R()*1.5,z=.9+R()*1.3;part();A(s,new THREE.IcosahedronGeometry(.16+R()*.14,0),mat(['#8a8d88','#6d706c','#a08a6c'][i%3],{flatShading:true}),[x,.12+R()*.75*(1-Math.abs(x-2.7)*.5),z],[R()*3,R()*3,0])}
 for(let i=0;i<80;i++){part();A(s,new THREE.CylinderGeometry(.17,.17,.04,20),'#f5cf6a',[3.6+R()*2.3,.05+R()*.55,.95+R()*1.2],[(R()-.5)*1.1,0,(R()-.5)*1.1])}
 const LS=[spot(s,[-4,5.6,4.8],[-4.1,1.7,0],'#ffd9a0',52,.55,.5),spot(s,[1.6,6,5.2],[1.5,1.6,0],'#ffd9a0',74,.62,.5),spot(s,[6,4.8,4.8],[4.2,1.8,0],'#c8fff0',54,.6,.4),spot(s,[-6,4.6,-1.4],[0,2,0],'#5a8cff',60,.9,.4)],d=sky(.7,7);s.add(d,d.target);d.target.position.set(0,1.2,0);
 const c=new THREE.PerspectiveCamera(20,16/9,.1,60);shoot(s,c,V(0,3.1,17.4),V(0,2.6,0),LS,d,3,n)}

export default async function(n,el){const k=new URLSearchParams(location.search).get('k');if(k==='icon')icon(n);else banner(n,el)}
