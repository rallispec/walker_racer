// Light and air: one haze function shared by the sky, every solid thing, the water and the steam, so it all sits in the same golden mist.
import * as T from 'three';
export const SUN = new T.Vector3(Math.cos(.15)*Math.cos(.52), Math.sin(.15), -Math.cos(.15)*Math.sin(.52)).normalize();      // world space: ahead and to the left, about 9 degrees up
const S = `vec3(${SUN.toArray().map(x => x.toFixed(4)).join(',')})`;
export const HAZE = `
vec3 hazeColor(vec3 d){ float m=max(dot(d,${S}),0.); vec3 c=mix(vec3(.150,.165,.185),vec3(.40,.27,.175),pow(m,1.6)*.8+.2*m); return c+vec3(1.25,.60,.20)*pow(m,9.)*.27+vec3(2.2,1.2,.45)*pow(m,60.)*.55; }
float hazeAmount(vec3 cam, vec3 p){ vec3 d=p-cam; float L=length(d), k=.16; float a=exp(-max(cam.y,0.)*k), t=d.y*k; float f=abs(t)<.001?1.:(1.-exp(-t))/t; return 1.-exp(-(.0026*L+.0088*L*a*clamp(f,0.,4.))*smoothstep(0.,26.,L)); }
vec3 hazed(vec3 c, vec3 cam, vec3 p){ return mix(c,hazeColor(normalize(p-cam)),hazeAmount(cam,p)); }`;
T.ShaderChunk.fog_pars_vertex = '#ifdef USE_FOG\nvarying vec3 vHz;\n#endif'; T.ShaderChunk.fog_vertex = '#ifdef USE_FOG\n{vec4 q=vec4(transformed,1.);\n#ifdef USE_INSTANCING\nq=instanceMatrix*q;\n#endif\nvHz=(modelMatrix*q).xyz;}\n#endif';
T.ShaderChunk.fog_pars_fragment = `#ifdef USE_FOG\nvarying vec3 vHz;\n${HAZE}\n#endif`; T.ShaderChunk.fog_fragment = '#ifdef USE_FOG\ngl_FragColor.rgb=hazed(gl_FragColor.rgb,cameraPosition,vHz);\n#endif';
export function makeSky() {
  return new T.Mesh(new T.SphereGeometry(1500, 48, 24), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, fog: false, vertexShader: 'varying vec3 p;void main(){p=(modelMatrix*vec4(position,1.)).xyz-cameraPosition;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec3 p;${HAZE}
float h2(vec2 q){return fract(sin(dot(q,vec2(127.1,311.7)))*43758.5453);} float n2(vec2 q){vec2 i=floor(q),f=fract(q);f=f*f*(3.-2.*f);return mix(mix(h2(i),h2(i+vec2(1,0)),f.x),mix(h2(i+vec2(0,1)),h2(i+vec2(1,1)),f.x),f.y);} float fb(vec2 q){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*n2(q);q=q*2.03+7.1;a*=.5;}return s;}
void main(){ vec3 d=normalize(p); float h=max(d.y,0.), m=max(dot(d,${S}),0.); vec3 hz=hazeColor(normalize(vec3(d.x,max(d.y,0.)*.6,d.z))); vec3 c=mix(hz,mix(vec3(.085,.14,.23),vec3(.30,.27,.28),pow(m,2.)),1.-exp(-h*4.6));
 vec2 q=d.xz/(h+.10); float w=smoothstep(.42,.80,fb(q*vec2(.55,1.5)+3.)*.75+.25*fb(q*3.))*smoothstep(.015,.16,h); float lit=pow(m,3.); c=mix(c,mix(vec3(.24,.20,.23),vec3(1.7,.84,.38),lit*.85+.12),w*.72);
 c+=vec3(2.6,1.5,.65)*pow(m,260.)*.55+vec3(60.,34.,13.)*smoothstep(.99982,.99990,dot(d,${S})); gl_FragColor=vec4(c,1.); }` }));
}
// soft particles: steam, spray, mud, smoke
export class Puffs {
  constructor(n = 900) { this.n = n; this.i = 0; const g = this.g = new T.BufferGeometry(), A = (k, s) => { const a = new T.BufferAttribute(new Float32Array(n*s), s); a.setUsage(T.DynamicDrawUsage); g.setAttribute(k, a); return a.array; }; this.P = A('position', 3); this.C = A('tint', 4); this.Z = A('size', 1); this.V = new Float32Array(n*3); this.L = new Float32Array(n); this.D = new Float32Array(n*4); this.P.fill(-999);
    this.mesh = new T.Points(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { H: { value: 900 } }, vertexShader: 'attribute vec4 tint;attribute float size;uniform float H;varying vec4 t;varying vec3 w;void main(){t=tint;vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;vec4 m=viewMatrix*q;t.a*=smoothstep(1.2,5.5,-m.z);gl_PointSize=min(size*H/max(-m.z,.2),420.);gl_Position=projectionMatrix*m;}', fragmentShader: `varying vec4 t;varying vec3 w;${HAZE}
void main(){vec2 q=gl_PointCoord-.5;float r=length(q)*2.;if(r>1.)discard;float a=t.a*pow(1.-r,1.4);vec3 d=normalize(w-cameraPosition);float m=max(dot(d,${S}),0.);vec3 c=t.rgb*(vec3(.42,.40,.42)+vec3(1.5,.86,.42)*(pow(m,3.)*1.1+.22)*(.75-q.y*.8));gl_FragColor=vec4(hazed(c,cameraPosition,w),a);}` })); this.mesh.frustumCulled = false; }
  // life s, drag 1/s, gravity m/s2, growth m/s
  add(p, v, size, life, rgb, a, drag = 1.5, grav = 0, grow = .6) { const i = this.i = (this.i+1)%this.n; for (let k = 0; k < 3; k++) { this.P[i*3+k] = p[k]; this.V[i*3+k] = v[k]; this.C[i*4+k] = rgb[k]; } this.C[i*4+3] = 0; this.Z[i] = size; this.L[i] = 1; this.D.set([1/life, drag, grav, grow], i*4); (this.A ||= new Float32Array(this.n))[i] = a; }
  tick(dt) { const { P, V, C, Z, L, D, A } = this; if (!A) return; for (let i = 0; i < this.n; i++) { if (L[i] <= 0) continue; L[i] -= dt*D[i*4]; if (L[i] <= 0) { P[i*3+2] = -999; C[i*4+3] = 0; continue; } const f = Math.exp(-dt*D[i*4+1]); V[i*3+2] += D[i*4+2]*dt; for (let k = 0; k < 3; k++) { V[i*3+k] *= f; P[i*3+k] += V[i*3+k]*dt; } if (D[i*4+2] < -5 && P[i*3+2] < 0) { L[i] = 0; P[i*3+2] = -999; } Z[i] += D[i*4+3]*dt; C[i*4+3] = A[i]*Math.min(1, (1-L[i])*9)*L[i]; } for (const k of ['position', 'tint', 'size']) this.g.attributes[k].needsUpdate = true; }
}
