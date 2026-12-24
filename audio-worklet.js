class Bakery extends AudioWorkletProcessor {
  constructor({ processorOptions }) {
    super();
    const module = new WebAssembly.Module(processorOptions.wasm);
    this.wasm = new WebAssembly.Instance(module, {}).exports;
    this.speaker = this.wasm.init(sampleRate);
    this.port.onmessage = ({ data }) => this.take(data);
  }
  take(data) {
    const { alloc, free, apply, add_pack, memory } = this.wasm;
    const bytes = data instanceof Float32Array
      ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
      : new Uint8Array(data);
    if (!bytes.length) return;
    const at = alloc(bytes.length);
    new Uint8Array(memory.buffer).set(bytes, at);
    if (data instanceof Float32Array) apply(this.speaker, at, data.length);
    else add_pack(this.speaker, at, bytes.length);
    free(at, bytes.length);
  }
  process(_, [out]) {
    const n = out[0].length;
    const at = this.wasm.render(this.speaker, n);
    const made = new Float32Array(this.wasm.memory.buffer, at, n * 2);
    if (out.length > 1) {
      out[0].set(made.subarray(0, n));
      out[1].set(made.subarray(n));
    } else {
      for (let i = 0; i < n; i++) out[0][i] = (made[i] + made[n + i]) * 0.5;
    }
    return true;
  }
}
registerProcessor('bakery', Bakery);
