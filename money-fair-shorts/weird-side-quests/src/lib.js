import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
export { THREE };
export function rng(s){return()=>{s=(s+0x6d2b79f5)>>>0;let r=Math.imul(s^(s>>>15),1|s);r=(r+Math.imul(r^(r>>>7),61|r))^r;return((r^(r>>>14))>>>0)/4294967296}}
export const mat=(c,o={})=>new THREE.MeshPhysicalMaterial({color:c,roughness:.75,...o});
export function add(p,g,m,at=[0,0,0],rot=[0,0,0],sc=1){const x=new THREE.Mesh(g,typeof m==='string'?mat(m):m);x.position.set(...at);x.rotation.set(...rot);typeof sc==='number'?x.scale.setScalar(sc):x.scale.set(...sc);x.castShadow=x.receiveShadow=true;p.add(x);return x}
export const S=(r,a=48,b=36)=>new THREE.SphereGeometry(r,a,b), B=(w,h,d,r=.03)=>new RoundedBoxGeometry(w,h,d,4,r), L=(pts,n=48)=>new THREE.LatheGeometry(pts.map(p=>new THREE.Vector2(...p)),n);
// a tube along points whose radius changes
export function limb(pts,rad,n=40,m=20){const c=new THREE.CatmullRomCurve3(pts.map(p=>new THREE.Vector3(...p)));const g=new THREE.TubeGeometry(c,n,1,m,false),P=g.attributes.position,f=c.computeFrenetFrames(n);const r=t=>{const x=t*(rad.length-1),i=Math.min(rad.length-2,Math.floor(x));return rad[i]+(rad[i+1]-rad[i])*(x-i)};
 for(let i=0;i<=n;i++){const q=c.getPointAt(i/n);for(let j=0;j<=m;j++){const k=i*(m+1)+j,v=new THREE.Vector3().fromBufferAttribute(P,k).sub(q).multiplyScalar(r(i/n)).add(q);P.setXYZ(k,v.x,v.y,v.z)}}g.computeVertexNormals();return g}
export function tex(w,h,f,rep){const c=document.createElement('canvas');c.width=w;c.height=h;f(c.getContext('2d'),w,h);const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;if(rep){t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(...rep)}return t}
