// Writes the fixture segmenter for the ML selection tests (plan section 10.5): two tiny ONNX models with the same
// inputs and outputs as the MobileSAM export the plan names (comet3d/mobile-sam-onnx model card):
//   encoder  image [1, 3, 1024, 1024] float32 (normalised, padded)  ->  embedding
//   decoder  embedding, points [1, N, 3] (x, y, label in the 1024 frame)  ->  masks [1, 4 * 256 * 256 + 4]
// The fixture "segments" by brightness: the embedding is the mean normalised value in 16 x 16 pixel cells, and every
// mask is its negative (dark parts positive, light parts negative, padding zero). The four scores are constants.
// It is for tests only; it is not a vision model. Run: node tools/make-vision-fixture.mjs
import fs from "node:fs";
import path from "node:path";

const out = path.resolve(import.meta.dirname, "..", "tests", "fixtures", "vision");

// ---- minimal protobuf writer (varint, length-delimited, fixed32)
const varint = (n) => {
  const b = [];
  let v = BigInt(n);
  if (v < 0n) v += 1n << 64n;
  do {
    let byte = Number(v & 0x7fn);
    v >>= 7n;
    if (v) byte |= 0x80;
    b.push(byte);
  } while (v);
  return b;
};
const key = (field, wire) => varint((field << 3) | wire);
const int = (field, n) => [...key(field, 0), ...varint(n)];
const bytes = (field, data) => [...key(field, 2), ...varint(data.length), ...data];
const str = (field, s) => bytes(field, [...Buffer.from(s, "utf8")]);
const msg = (field, parts) => bytes(field, parts.flat());
const f32 = (field, x) => {
  const b = Buffer.alloc(4);
  b.writeFloatLE(x);
  return [...key(field, 5), ...b];
};

// ---- ONNX messages (onnx.proto field numbers)
const FLOAT = 1;
const INT64 = 7;
const tensor = (name, dims, type, values) => {
  const raw =
    type === FLOAT
      ? Buffer.from(new Float32Array(values).buffer)
      : Buffer.from(new BigInt64Array(values.map(BigInt)).buffer);
  return [...dims.flatMap((d) => int(1, d)), ...int(2, type), ...str(8, name), ...bytes(9, [...raw])];
};
const attrInts = (name, vals) => [...str(1, name), ...vals.flatMap((v) => int(8, v)), ...int(20, 7)];
const attrInt = (name, v) => [...str(1, name), ...int(3, v), ...int(20, 2)];
const attrStr = (name, s) => [...str(1, name), ...bytes(4, [...Buffer.from(s)]), ...int(20, 3)];
const node = (op, inputs, outputs, attrs = []) => [
  ...inputs.flatMap((i) => str(1, i)),
  ...outputs.flatMap((o) => str(2, o)),
  ...str(3, `${op}_${outputs[0]}`),
  ...str(4, op),
  ...attrs.flatMap((a) => msg(5, [a])),
];
const valueInfo = (name, dims) => [
  ...str(1, name),
  ...msg(2, [
    msg(1, [int(1, FLOAT), msg(2, [dims.flatMap((d) => msg(1, [typeof d === "number" ? int(1, d) : str(2, d)]))])]),
  ]),
];
const model = (name, nodes, inits, inputs, outputs) =>
  Buffer.from([
    ...int(1, 8), // ir_version
    ...str(2, "atelier-studio fixture"),
    ...msg(7, [
      nodes.flatMap((n) => msg(1, [n])),
      str(2, name),
      inits.flatMap((t) => msg(5, [t])),
      inputs.flatMap((v) => msg(11, [v])),
      outputs.flatMap((v) => msg(12, [v])),
    ]),
    ...msg(8, [int(2, 17)]), // opset_import: default domain, version 17
  ]);
void f32;

const encoder = model(
  "fixture_encoder",
  [
    node("AveragePool", ["image"], ["pooled"], [attrInts("kernel_shape", [16, 16]), attrInts("strides", [16, 16])]),
    node("ReduceMean", ["pooled"], ["embedding"], [attrInts("axes", [1]), attrInt("keepdims", 1)]),
  ],
  [],
  [valueInfo("image", [1, 3, 1024, 1024])],
  [valueInfo("embedding", [1, 1, 64, 64])],
);

const decoder = model(
  "fixture_decoder",
  [
    node("Resize", ["embedding", "", "scales"], ["up"], [attrStr("mode", "nearest")]),
    node("Neg", ["up"], ["logit"]),
    node("Concat", ["logit", "logit", "logit", "logit"], ["four"], [attrInt("axis", 1)]),
    node("Reshape", ["four", "flat_shape"], ["flat"]),
    node("ReduceSum", ["points"], ["psum"], [attrInt("keepdims", 0)]),
    node("Mul", ["psum", "zero"], ["pzero"]),
    node("Add", ["iou", "pzero"], ["scores"]),
    node("Concat", ["flat", "scores"], ["masks"], [attrInt("axis", 1)]),
  ],
  [
    tensor("scales", [4], FLOAT, [1, 1, 4, 4]),
    tensor("flat_shape", [2], INT64, [1, 4 * 256 * 256]),
    tensor("zero", [], FLOAT, [0]),
    tensor("iou", [1, 4], FLOAT, [0.5, 0.9, 0.8, 0.7]),
  ],
  [valueInfo("embedding", [1, 1, 64, 64]), valueInfo("points", [1, "n", 3])],
  [valueInfo("masks", [1, 4 * 256 * 256 + 4])],
);

fs.mkdirSync(out, { recursive: true });
fs.writeFileSync(path.join(out, "encoder.onnx"), encoder);
fs.writeFileSync(path.join(out, "decoder.onnx"), decoder);
console.log(`fixture encoder ${encoder.length} B, decoder ${decoder.length} B -> ${path.relative(process.cwd(), out)}`);
