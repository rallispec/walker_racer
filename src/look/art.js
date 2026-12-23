// Where the art comes from. Grass and cattails (CC BY 4.0) come with the source and always stay ordinary files. The rest of the swamp
// art is optional and bought separately (ART.md): any file that is missing is replaced by a stand-in made in code (standin.js).
// While developing, bought files are read from public/swamp. In a published build they are in one encrypted pack, because their licence
// says players must not be able to download the models. `npm run demo` (tools/demo.mjs) makes the pack.
import { standPicture } from './standin.js';
const env = import.meta.env || {}, BASE = env.BASE_URL || '/', PACK = env.VITE_PACK, OPEN = ['grass.glb', 'cattails.glb'], HAVE = new Set([...OPEN, ...(env.VITE_ART || '').split(',')]), say = p => document.getElementById('load')?.replaceChildren(`Raising steam ${Math.round(p*100)}%`);
async function get(url, progress) { const r = await fetch(url); if (!r.ok || (r.headers.get('content-type') || '').includes('text/html')) throw new Error(`Could not load ${url}`); if (!progress || !r.body) return r.arrayBuffer();
  const all = +progress, rd = r.body.getReader(), parts = []; let n = 0; for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; say(Math.min(1, n/all)); } return new Blob(parts).arrayBuffer(); }
const pack = PACK ? (async () => { const b = await get(BASE+PACK, env.VITE_PACK_SIZE), k = await crypto.subtle.importKey('raw', Uint8Array.from(atob(env.VITE_PACK_KEY), c => c.charCodeAt(0)), 'AES-GCM', false, ['decrypt']), d = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: new Uint8Array(b, 0, 12) }, k, new Uint8Array(b, 12)), n = new DataView(d).getUint32(0, true); return { d, at: 4+n, list: JSON.parse(new TextDecoder().decode(new Uint8Array(d, 4, n))) }; })() : null;
pack?.catch(() => {});      // whoever asks for a file gets the error
export const have = name => HAVE.has(name);      // VITE_ART lists the bought files present; vite.config.js and tools/demo.mjs set it
export async function art(name) { if (!pack || OPEN.includes(name)) return get(`${BASE}swamp/${name}`); const { d, at, list } = await pack, q = list[name]; if (!q) throw new Error(`${name} is not in the pack`); return d.slice(at+q[0], at+q[0]+q[1]); }
export async function picture(name) { if (!have(name)) return standPicture(name.replace('.webp', '')); return createImageBitmap(new Blob([await art(name)], { type: 'image/webp' }), { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }); }
