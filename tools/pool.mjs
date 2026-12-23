// Run trials across CPU cores. Usage: export a trial fn from a module, call pool(moduleUrl, fnName, argsList)
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { availableParallelism } from 'node:os';
export function pool(mod, fn, list) {
  const out = Array(list.length); let next = 0; const n = Math.min(list.length, Math.max(1, availableParallelism() - 4));
  return Promise.all(Array.from({ length: n }, () => new Promise((ok, no) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { mod, fn } });
    const give = () => next < list.length ? w.postMessage({ i: next, a: list[next++] }) : (w.terminate(), ok());
    w.on('message', m => { out[m.i] = m.r; give(); }); w.on('error', no); give();
  }))).then(() => out);
}
if (!isMainThread && workerData?.mod) { const f = import(workerData.mod); parentPort.on("message", async m => parentPort.postMessage({ i: m.i, r: await (await f)[workerData.fn](...m.a) })); }
