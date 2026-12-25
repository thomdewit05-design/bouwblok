// Een ONNX-bestand is een protobuf-bericht. Protobuf voegt een tweede stuk "graph" vanzelf
// samen met het eerste, dus we kunnen extra knopen achteraan plakken zonder het model te ontleden.
const varint = (n) => {
  const out = [];
  let v = BigInt(n);
  do { let b = Number(v & 127n); v >>= 7n; if (v) b |= 128; out.push(b); } while (v);
  return Buffer.from(out);
};
const bytes = (field, buf) => { buf = Buffer.from(buf); return Buffer.concat([varint((field << 3) | 2), varint(buf.length), buf]); };
const int = (field, n) => Buffer.concat([varint(field << 3), varint(n)]);

const node = (op, inputs, outputs, attrs = []) => bytes(1, Buffer.concat([
  ...inputs.map((i) => bytes(1, i)), ...outputs.map((o) => bytes(2, o)),
  bytes(3, `ts_${outputs[0]}`), bytes(4, op), ...attrs,
]));
const intAttr = (name, v) => bytes(5, Buffer.concat([bytes(1, name), int(3, v), int(20, 2)]));
const int64Init = (name, vals) => {
  const raw = Buffer.alloc(8 * vals.length);
  vals.forEach((v, i) => raw.writeBigInt64LE(BigInt(v), i * 8));
  return bytes(5, Buffer.concat([int(1, vals.length), int(2, 7), bytes(8, name), bytes(9, raw)]));
};

export const addAttentionOutput = (model, heads) => {
  const layers = [...new Set(heads.map((h) => h[0]))];
  const parts = layers.flatMap((l) => [
    int64Init(`ts_idx_${l}`, heads.filter((h) => h[0] === l).map((h) => h[1])),
    // Per laag: Softmax_(2l) = zelf-aandacht, Softmax_(2l+1) = aandacht op de audio
    node('Gather', [`/Softmax_${2 * l + 1}_output_0`, `ts_idx_${l}`], [`ts_sel_${l}`], [intAttr('axis', 1)]),
  ]);
  parts.push(node('Concat', layers.map((l) => `ts_sel_${l}`), ['cross_attention_weights'], [intAttr('axis', 1)]));
  const type = bytes(2, bytes(1, int(1, 1))); // float-tensor
  parts.push(bytes(12, Buffer.concat([bytes(1, 'cross_attention_weights'), type])));
  return Buffer.concat([model, bytes(7, Buffer.concat(parts))]);
};
export const addMetadata = (model, kv) => Buffer.concat([
  model, ...Object.entries(kv).map(([k, v]) => bytes(14, Buffer.concat([bytes(1, k), bytes(2, v)]))),
]);
