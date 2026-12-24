const PLAY = 1, VOICE = 2, ROOM = 3, MUSIC = 4, VOLUMES = 5;
const SIZE = { [PLAY]: 5, [VOICE]: 5, [ROOM]: 6, [MUSIC]: 2, [VOLUMES]: 4 };
let urls = null, wasm = null;
let context = null, node = null, wanted = true;
let packs = [], early = [];
const state = new Map();
export function configure({ worklet, module }) {
  urls = { worklet, module };
  wasm = fetch(module).then((r) => {
    if (!r.ok) throw new Error(`${module}: ${r.status}`);
    return r.arrayBuffer();
  });
  wasm.catch(() => {});
}
export function unlock() {
  if (!urls) return;
  if (!context) {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!Context || !Context.prototype || !window.AudioWorkletNode) return;
    try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch {  }
    context = new Context({ latencyHint: 'interactive' });
    context.onstatechange = () => { if (running()) for (const list of state.values()) node.port.postMessage(list); };
    const blip = context.createBufferSource();
    blip.buffer = context.createBuffer(1, 1, context.sampleRate);
    blip.connect(context.destination);
    blip.start();
    start().catch((e) => console.warn('no sound:', e));
  }
  if (wanted) wake();
}
async function start() {
  await context.audioWorklet.addModule(urls.worklet);
  const made = new AudioWorkletNode(context, 'bakery', {
    numberOfInputs: 0,
    numberOfOutputs: 1,
    outputChannelCount: [2],
    processorOptions: { wasm: await wasm },
  });
  made.onprocessorerror = () => { node = null; console.warn('the sound stopped'); };
  made.connect(context.destination);
  for (const pack of packs) made.port.postMessage(pack, [pack]);
  packs = [];
  for (const list of state.values()) made.port.postMessage(list);
  for (const list of early) made.port.postMessage(list);
  early = [];
  node = made;
}
function wake() {
  if (context && context.state !== 'running' && context.state !== 'closed') context.resume().catch(() => {});
}
export function addPack(buffer) {
  if (node) node.port.postMessage(buffer, [buffer]);
  else packs.push(buffer);
}
export function send(list) {
  for (let i = 0; i < list.length;) {
    const size = SIZE[list[i]];
    if (!size) break;
    if (list[i] >= ROOM) state.set(list[i], list.slice(i, i + size));
    else if (!node && context && early.length < 32) early.push(list.slice(i, i + size));
    i += size;
  }
  if (running()) node.port.postMessage(list.slice());
}
export function suspend() {
  wanted = false;
  if (context && context.state === 'running') context.suspend().catch(() => {});
}
export function resume() {
  wanted = true;
  wake();
}
export function running() {
  return !!node && context.state === 'running';
}
