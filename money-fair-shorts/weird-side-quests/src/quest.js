import {THREE,rng,mat,add,S,B,L,limb,tex} from './lib.js';
import {init,shoot} from './pix.js';
const HR=+(new URLSearchParams(location.search).get('hr')||2.0),W=270,H=480,cl=(x,a=0,b=1)=>Math.min(b,Math.max(a,x)),sg=(t,a,b)=>cl((t-a)/(b-a)),sm=x=>x*x*(3-2*x),V=(...a)=>new THREE.Vector3(...a);
const scene=new THREE.Scene();scene.background=new THREE.Color('#050d12');const cam=new THREE.PerspectiveCamera(34,W/H,.1,60);
let nid=1;const G=(p,at=[0,0,0])=>{const g=new THREE.Group();g.position.set(...at);p.add(g);return g},A=(...a)=>{const m=add(...a);m.userData.id=nid;return m},part=()=>nid++;
// ---- kitchen
const wall=tex(256,256,(x,w,h)=>{x.fillStyle='#2f5a58';x.fillRect(0,0,w,h);x.fillStyle='#274d4d';for(let i=0;i<8;i++)for(let j=0;j<8;j++)if((i+j)%2)x.fillRect(i*32,j*32,32,32)},[5,3.4]);
part();A(scene,new THREE.PlaneGeometry(12,8),mat('#fff',{map:wall}),[0,3.6,-2.6]);part();A(scene,new THREE.PlaneGeometry(12,10),mat('#6d4630'),[0,0,0],[-Math.PI/2,0,0]);
part();A(scene,B(1.7,1.9,.12),'#c9b48c',[-1.55,3.1,-2.55]);part();A(scene,new THREE.PlaneGeometry(1.42,1.62),new THREE.MeshBasicMaterial({color:'#17335c'}),[-1.55,3.1,-2.47]);part();A(scene,S(.24),new THREE.MeshBasicMaterial({color:'#fff3cf'}),[-1.25,3.45,-2.6]);part();A(scene,B(.07,1.65,.08,.01),'#c9b48c',[-1.55,3.1,-2.42]);A(scene,B(1.45,.07,.08,.01),'#c9b48c',[-1.55,3.1,-2.42]);
const fr=G(scene,[1.62,0,-1.75]);part();A(fr,B(.1,3.5,1.3),'#c7d6cf',[-.72,1.75,0]);A(fr,B(.1,3.5,1.3),'#c7d6cf',[.72,1.75,0]);A(fr,B(1.5,.12,1.3),'#c7d6cf',[0,3.5,0]);part();A(fr,B(1.4,3.4,.06),new THREE.MeshBasicMaterial({color:'#e9fff4'}),[0,1.75,-.6]);for(const y of[.9,1.7,2.5]){part();A(fr,B(1.36,.05,1.1,.01),'#a9c9c0',[0,y,0])}part();const door=G(fr,[.76,0,.62]);A(door,B(1.4,3.5,.14),'#dfe8dd',[.66,1.75,0]);door.rotation.y=.35;
// ---- him
const skin='#e0a27c',M=G(scene),bod=G(M);part();A(bod,L([[0,0],[.5,0],[.56,.25],[.55,.8],[.47,1.25],[.3,1.55],[.16,1.66],[0,1.66]]),mat('#b8402f',{side:2}),[0,.35,0],[0,0,0],[1,1,.8]);
part();A(bod,new THREE.TorusGeometry(.25,.06,10,30),'#efe3c4',[0,1.56,.02],[Math.PI/2,0,0],[1,.85,1]);part();A(bod,new THREE.TorusGeometry(.54,.055,8,40),'#e9b949',[0,1.0,0],[Math.PI/2,0,0],[1,.82,1]);
const hd=G(M,[0,2.12,.02]);part();A(hd,S(.42),skin,[0,.1,0],[0,0,0],[.9,1.16,.9]);A(hd,S(.36),skin,[0,-.16,.03],[0,0,0],[1.02,.85,.95]);part();A(hd,S(.1),skin,[-.39,.0,0],[0,0,0],[.6,1.2,1]);A(hd,S(.1),skin,[.39,0,0],[0,0,0],[.6,1.2,1]);
part();for(const s of[-1,1]){A(hd,S(.13),'#4a3328',[s*.36,.2,-.1],[0,0,0],[.7,1.2,1.2]);A(hd,S(.1),'#4a3328',[s*.37,.05,-.12])}const hair=A(hd,limb([[-.03,.56,.05],[.02,.72,.05],[.12,.74,.05]],[.02,.02,.012],10,6),'#4a3328');
part();A(hd,S(.13),'#d4835f',[0,-.03,.4],[0,0,0],[1,1.15,1]);part();A(hd,limb([[-.24,-.24,.3],[-.1,-.16,.39],[0,-.18,.41],[.1,-.16,.39],[.24,-.24,.3]],[.015,.07,.055,.07,.015],24,10),'#4a3328');
const eyes=[],lids=[],br=[];for(const s of[-1,1]){part();A(hd,S(.125),'#fff8e6',[s*.16,.15,.29],[0,0,0],[1,1.1,.7]);part();eyes.push(A(hd,S(.05),mat('#0c0f14',{roughness:1}),[s*.16,.15,.385],[0,0,0],[1,1.15,.4]));part();lids.push(A(hd,new THREE.SphereGeometry(.137,32,16,0,6.2832,0,Math.PI/2),mat('#cf8d68',{side:2}),[s*.16,.15,.29],[0,0,0],[1.02,1.12,.74]));part();br.push(A(hd,B(.24,.055,.06,.02),'#4a3328',[s*.17,.4,.35],[0,0,s*-.12]))}
part();const mouth=A(hd,S(.07),mat('#3a1418'),[0,-.31,.33],[0,0,0],[1.1,.5,.4]);
const mk=G(M,[.0,3.08,.3]),mkM=mat('#f5cf6a',{emissive:'#e3a336',emissiveIntensity:.55});part();A(mk,L([[0,0],[.055,0],[.1,.3],[.1,.36],[0,.36]],6),mkM,[0,.0,0]);A(mk,B(.13,.12,.13,.02),mkM,[0,-.13,0]);
// arms rebuilt per frame
const armM=mat('#a3362a'),cuff=mat('#efe3c4'),arms=[];for(const s of[-1,1]){part();const u=A(M,S(.1),armM);part();const h=A(M,S(.13),skin,[0,0,0],[0,0,0],[1,.9,.9]);arms.push({s,u,h})}
function arm(k,hand){const a=arms[k],s=a.s;a.u.geometry.dispose();const sh=[s*.4,1.72,.02],el=[s*.74,(sh[1]+hand[1])/2-.14,.2+hand[2]*.3];a.u.geometry=limb([sh,el,hand],[.15,.14,.13],18,10);a.h.position.set(...hand)}
// ---- puddings
const pot=L([[0,0],[.13,0],[.17,.02],[.2,.24],[.215,.25],[0,.25]],20),foil=L([[0,.25],[.225,.25],[.225,.285],[0,.29]],20);
const face=tex(512,128,(x,w,h)=>{x.fillStyle='#fff';x.fillRect(0,0,w,h);x.fillStyle='#d98c2b';x.fillRect(0,34,w,58);x.fillStyle='#6b3517';for(let i=0;i<4;i++){x.beginPath();x.arc(64+i*128,63,17,0,7);x.fill()}});
const R=rng(12),slots=[];for(let y=0;y<9;y++)for(let i=-7;i<=7;i++)for(let k=-5;k<=6;k++){const x=i*.45+(k%2)*.12,z=k*.43-.15;const near=Math.hypot(x,z*1.1)<.72,top=2+Math.round(Math.abs(i)*.62+(k<0?2.1:0)+R()*1.6-(k>2?1.4:0));if(near||(x>.75&&x<2.5&&z<-.95)||y>=top||z>2)continue;slots.push({x:x+(R()-.5)*.07,y:y*.285,z:z+(R()-.5)*.05,ry:R()*6,at:2.1+y*.42+R()*1.25,c:R()})}
slots.sort((a,b)=>a.at-b.at);const N=slots.length,pm=new THREE.InstancedMesh(pot,mat('#fff',{map:face}),N),fm=new THREE.InstancedMesh(foil,mat('#fff',{roughness:.4}),N);for(const m of[pm,fm]){m.castShadow=m.receiveShadow=true;m.frustumCulled=false;scene.add(m)}part();pm.userData.id=fm.userData.id=nid;pm.userData.many=1;fm.userData.many=2;
const cc=['#f3dc9a','#e8b24a','#f4ead0','#d5743a'].map(c=>new THREE.Color(c));slots.forEach((s,i)=>fm.setColorAt(i,cc[Math.floor(s.c*4)]));
const lab=tex(1024,256,(x,w,h)=>{x.fillStyle='#fff';x.fillRect(0,0,w,h);x.fillStyle='#d98c2b';x.fillRect(0,60,w,130);x.fillStyle='#6b3517';for(const c of[.06,.25,.44]){x.beginPath();x.arc(w*c,126,34,0,7);x.fill()}x.fillStyle='#fff';x.fillRect(w*.62,58,w*.26,134);x.fillStyle='#0c0f14';let q=w*.64;for(const b of[10,6,16,6,10,16,6,10,6,16,10,6,16,6]){x.fillRect(q,74,b,102);q+=b+7}});part();const held=G(M);A(held,pot,mat('#fff',{map:lab}));part();A(held,foil,'#f3dc9a');held.scale.setScalar(1.25);
// ---- light
const key=new THREE.SpotLight('#c8fff0',44,0,.95,.5,1.7),rim=new THREE.SpotLight('#5a8cff',46,0,.7,.7,1.6),fill=new THREE.SpotLight('#ffb070',30,0,.8,.9,1.6),dome=new THREE.DirectionalLight('#7fb2c4',.62);
const LS=[[key,V(2.1,2.9,1.9),V(0,1.2,0),.35],[rim,V(-3,4.2,-1.8),V(0,1.8,0),.3],[fill,V(-2.2,1.8,4.2),V(0,1.4,0),.6]];for(const[l,p,t]of LS){l.castShadow=true;l.shadow.mapSize.set(512,512);l.shadow.bias=-.001;l.shadow.normalBias=.03;l.target.position.copy(t);scene.add(l,l.target)}dome.castShadow=true;dome.shadow.mapSize.set(512,512);dome.shadow.normalBias=.04;Object.assign(dome.shadow.camera,{left:-4,right:4,top:4,bottom:-4,near:.5,far:30});scene.add(dome,dome.target);dome.target.position.set(0,1.2,0);
export function frame(t,n=20){
 t=Math.floor(t*12+1e-6)/12;const talk=0;
 // camera: close on the face, a slow pull back, then a push in on the secret
 const a=sm(sg(t,1.7,4.8)),b=sm(sg(t,7.6,9)),p=V(.2,2.5,5.9).lerp(V(-.12,2.75,7.4),a).lerp(V(.08,2.3,4.3),b),l=V(0,2.62,0).lerp(V(0,1.98,0),a).lerp(V(0,2.12,.1),b);
 const br0=Math.sin(t*2.2)*.012;M.position.y=0;bod.scale.y=1+br0;hd.position.y=2.12+br0*1.5;
 const blink=[.9,1.05,3.3,6.1,7.6,9.9].some(x=>t>=x&&t<x+.13);const lk=t<1.6?[0,0]:t<3?[.05,-.01]:t<4.6?[-.05,.01]:t<6.8?[Math.sin(t*2)>0?.05:-.05,.03]:t<8.4?[0,-.045]:[0,t>10.2?0:-.05];const wide=t>5&&t<6.8;
 eyes.forEach((e,i)=>{e.position.x=(i?1:-1)*.16+lk[0];e.position.y=.15+lk[1]});lids.forEach(e=>{e.rotation.x=blink?1.05:wide?-.75:-.12});br.forEach((e,i)=>{e.position.y=wide?.47:.4;e.rotation.z=(i?1:-1)*(wide?-.25:-.1)});
 mouth.scale.set(wide?.8:1.1,wide?.9:.3,.4);hd.rotation.z=t>4.8&&t<6.8?Math.round(Math.sin(t*5))*.03:0;hd.rotation.x=t>7&&t<10.2?.12:0;
 mk.visible=t<1.75;mk.position.y=3.08+Math.sin(t*5)*.04+sm(sg(t,1.45,1.75))*.25;mk.scale.setScalar(1-sm(sg(t,1.55,1.75))*.7);mk.rotation.y=t*2.6;const up=sm(sg(t,6.8,7.8)),hy=1.02+up*.5;held.position.set(0,hy,.72);held.rotation.y=-.2+sm(sg(t,8.2,9.6))*HR;held.rotation.x=-.12;arm(0,[-.24,hy+.13,.68]);arm(1,[.24,hy+.13,.68]);
 const d=new THREE.Object3D();slots.forEach((s,i)=>{const q=t-s.at,f=q<0?1:cl(1-q/.42),y=q<0?-20:s.y+f*f*5+(q>.42?Math.abs(Math.sin((q-.42)*14))*Math.exp(-(q-.42)*9)*.09:0);d.position.set(s.x,y,s.z);d.rotation.set(f*f*1.2,s.ry,f*f*.8);d.updateMatrix();pm.setMatrixAt(i,d.matrix);fm.setMatrixAt(i,d.matrix)});pm.instanceMatrix.needsUpdate=fm.instanceMatrix.needsUpdate=true;
 key.intensity=44*(Math.sin(t*31)>.985?.75:1);
 shoot(scene,cam,p,l,LS,dome,Math.round(t*12)%2+3,n);hud(t)}
// ---- the game layer
let ui;function hud(t){const n=t<2.1?0:Math.min(12150,Math.round(12150*Math.pow(sg(t,2.1,6),2.2))),f=n.toLocaleString('en-US'),won=t>=10.2;
 const say=t<1.9?'This man needs 12,150 puddings.':t<4.2?'So he bought them.':t<6.6?'All of them.':t<8.2?'Not for the pudding.':t<10.2?'For the label.':'';
 ui.innerHTML=`<div class="q"><p>Buy 12,150 puddings</p><div class="b"><u style="width:${(n/121.5).toFixed(1)}%"></u><em>${f}</em></div><p class="w${won?' on':''}">Reward: ${won?'1.25 million air miles':'???'}</p></div>${say?`<div class="s"${t>=8.2?' style="top:1530px"':''}>${say}</div>`:''}`}
export default async function(n,el){init(W,H);ui=el;ui.id='ui';const st=document.createElement('style');st.textContent=`#ui{position:absolute;inset:0;font-family:Jersey;color:#fff0cf;line-height:1}
#ui .q{position:absolute;left:64px;top:196px;width:760px;box-sizing:border-box;background:#0b1a22;box-shadow:0 0 0 8px #05090f,0 0 0 16px #e3a336,0 0 0 24px #05090f;padding:22px 32px 20px}#ui p{margin:0;font-size:84px;line-height:.95}
#ui .b{position:relative;height:56px;background:#05090f;margin:14px 0 12px}#ui u{position:absolute;left:0;top:0;bottom:0;background:#b8741e}#ui em{position:absolute;left:16px;top:3px;font-style:normal;font-size:56px;line-height:.9}
#ui .w{font-size:68px;color:#8fc4ae}#ui .w.on{color:#f5cf6a}
#ui .s{position:absolute;left:70px;right:70px;top:1370px;text-align:center;font-size:120px;line-height:.86;text-shadow:8px 8px 0 #05090f,-8px 0 0 #05090f,0 -8px 0 #05090f,8px 0 0 #05090f,0 8px 0 #05090f,-8px -8px 0 #05090f,8px -8px 0 #05090f,-8px 8px 0 #05090f,0 16px 0 #05090f}`;document.head.append(st);window.draw=(t,k)=>frame(t,k||n);frame(+(new URLSearchParams(location.search).get('t')||6),n)}
