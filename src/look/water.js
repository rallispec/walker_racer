// Dark mirror water: a half-size planar reflection, tea-coloured depth read from the real ground, slow ripples, and a ring for every footfall.
import * as T from 'three'; import { Reflector } from 'three/addons/objects/Reflector.js'; import { HAZE, SUN } from './air.js'; import { OPEN } from './loop.js';
export function makeWater(world, tex, px) {
  const { nx, ny, H } = world, half = new Uint16Array(nx*ny); for (let i = 0; i < half.length; i++) half[i] = T.DataUtils.toHalfFloat(H[i]); const ht = new T.DataTexture(half, nx, ny, T.RedFormat, T.HalfFloatType); ht.minFilter = ht.magFilter = T.LinearFilter; ht.needsUpdate = true;
  const NR = 20, rings = Array.from({ length: NR }, () => new T.Vector4(0, 0, -99, 0)); tex.wrapS = tex.wrapT = T.RepeatWrapping;
  const shader = { name: 'swamp', uniforms: { color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null }, nrm: { value: null }, ht: { value: null }, time: { value: 0 }, rings: { value: [] }, box: { value: new T.Vector4() } },
    vertexShader: 'uniform mat4 textureMatrix;varying vec4 u;varying vec3 w;void main(){u=textureMatrix*vec4(position,1.);vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;gl_Position=projectionMatrix*viewMatrix*q;}',
    fragmentShader: `uniform sampler2D tDiffuse,nrm,ht;uniform float time;uniform vec4 rings[${NR}];uniform vec4 box;varying vec4 u;varying vec3 w;${HAZE}
float h2(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);} float n2(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);}
void main(){ vec2 q=(vec2(w.x,-w.z)-box.xy)/box.zw; float inside=step(0.,q.x)*step(q.x,1.)*step(0.,q.y)*step(q.y,1.); float h=mix(-1.4,texture2D(ht,q).r,inside); float d=-h; if(d<-.012)discard;
 vec3 V=cameraPosition-w; float L=length(V); V/=L; float open=smoothstep(${OPEN[0].toFixed(1)},${OPEN[1].toFixed(1)},w.x), wind=mix(.022,.055,open);
 vec2 n=(texture2D(nrm,w.xz*.11+time*vec2(.012,.007)).xy+texture2D(nrm,w.zx*.29-time*vec2(.016,.021)).xy-1.)*wind+(texture2D(nrm,w.xz*.021+time*.003).xy-.5)*wind*1.4;
 for(int i=0;i<${NR};i++){ vec4 r=rings[i]; float a=time-r.z; if(a<2.6&&a>0.){ vec2 e=w.xz-r.xy; float l=length(e), x=l-a*1.9; n+=e/max(l,.05)*sin(x*13.)*exp(-x*x*9.)*r.w*exp(-a*1.7)*.42; } }
 vec3 N=normalize(vec3(n.x,1.,n.y)); float ndv=max(dot(N,V),0.); float F=.035+.965*pow(1.-ndv,4.2); vec2 uv=u.xy/u.w+n*vec2(.55,.9)*min(1.,9./L+.25); vec3 refl=min(texture2D(tDiffuse,uv).rgb,vec3(9.));
 float sp=pow(max(dot(reflect(-V,N),vec3(${SUN.toArray().map(x => x.toFixed(4)).join(',')})),0.),900.); vec3 murk=mix(vec3(.020,.019,.011),vec3(.055,.045,.028),open)+vec3(.05,.03,.012)*pow(max(dot(-V,vec3(${SUN.toArray().map(x => x.toFixed(4)).join(',')})),0.),3.);
 float T1=exp(-max(d,0.)*mix(8.5,5.,open)), a=1.-T1*(1.-F); vec3 c=(refl*F*.95+vec3(6.,3.4,1.4)*sp+murk*(1.-T1)*(1.-F))/max(a,.02);
 float scum=smoothstep(.56,.68,n2(w.xz*.10+9.)*.65+n2(w.xz*.43)*.35)*(1.-open)*inside*smoothstep(.10,.32,d); float sk=scum*mix(smoothstep(.42,.5,n2(w.xz*9.)*.5+n2(w.xz*23.)*.5+scum*.17),.72,smoothstep(12.,38.,L)); c=mix(c,vec3(.050,.052,.017)*mix(.6+.8*n2(w.xz*31.),1.,smoothstep(8.,30.,L))*(1.+1.4*pow(max(-V.x,0.),2.)),sk*.93); a=mix(a,1.,sk);
 a*=smoothstep(-.012,.02,d); gl_FragColor=vec4(hazed(c,cameraPosition,w),a); }` };
  const m = new Reflector(new T.PlaneGeometry(3400, 3400), { shader, textureWidth: px[0], textureHeight: px[1], clipBias: .003, multisample: 0 }), U = m.material.uniforms; U.nrm.value = tex; U.ht.value = ht; U.rings.value = rings; U.box.value.set(world.x0, world.y0, nx*world.cell, ny*world.cell); m.material.transparent = true; m.material.depthWrite = false; m.rotation.x = -Math.PI/2; m.position.x = 300; m.renderOrder = 1;
  // the reflector copies the main camera's layers, so hide layer 1 (ground, small plants, far trees) while it draws
  const draw = m.onBeforeRender; m.onBeforeRender = function (r, s, c) { const was = c.layers.mask; c.layers.set(0); draw.call(this, r, s, c); c.layers.mask = was; };
  let k = 0; return { mesh: m, tick(t) { U.time.value = t; }, ring(x, y, a) { rings[k = (k+1)%NR].set(x, -y, U.time.value, a); }, size(w, h) { m.getRenderTarget().setSize(w, h); } };
}
