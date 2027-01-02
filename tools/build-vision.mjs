// Copy the ML selection files into public/vision/ so the app serves them from its own site (plan section 10.5),
// and write the model manifest src/vision/manifest.json, which the app shell bundles.
//
//   public/vision/ort-wasm-simd-threaded.<hash>.mjs   ONNX Runtime Web glue (npm package, unmodified)
//   public/vision/ort-wasm-simd-threaded.<hash>.wasm  ONNX Runtime Web WebAssembly build, SIMD and threads
//   public/vision/<model>-encoder.<hash>.onnx, ...    the model named in tools/vision-model.json, if any
//   public/vision/*-LICENSE.txt, onnxruntime-ThirdPartyNotices.txt   the licence notices of the served files
//
// The content hash in each name makes every file immutable: a changed file gets a new address, so the app's model
// cache sees a changed manifest entry. Only the plain WebAssembly build is served: the WebGPU builds are over the
// 25 MiB file limit of the host. With no model (model: null), nothing is copied and the manifest lists no file:
// the runtime is served only with a model that needs it.
import { createHash } from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const out = path.join(root, "public", "vision");
const LIMIT = 25 * 1024 * 1024;

function fail(msg) {
  console.error(`build-vision: ${msg}`);
  process.exit(1);
}
const sha256 = (buf) => createHash("sha256").update(buf).digest("hex");

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
const files = [];
function add(key, src, stem) {
  if (!fs.existsSync(src)) fail(`${path.relative(root, src)} not found`);
  const buf = fs.readFileSync(src);
  if (buf.length > LIMIT) fail(`${path.relative(root, src)} is ${buf.length} bytes, over the 25 MiB file limit`);
  const hash = sha256(buf);
  const ext = path.extname(src);
  const name = `${stem}.${hash.slice(0, 12)}${ext}`;
  fs.writeFileSync(path.join(out, name), buf);
  files.push({ key, url: `/vision/${name}`, bytes: buf.length, sha256: hash });
}

const ortDir = path.join(root, "node_modules", "onnxruntime-web");
const ort = JSON.parse(fs.readFileSync(path.join(ortDir, "package.json"), "utf8"));
const cfg = JSON.parse(fs.readFileSync(path.join(root, "tools", "vision-model.json"), "utf8"));
let model = null;
if (cfg.model) {
  add("runtime-mjs", path.join(ortDir, "dist", "ort-wasm-simd-threaded.mjs"), "ort-wasm-simd-threaded");
  add("runtime-wasm", path.join(ortDir, "dist", "ort-wasm-simd-threaded.wasm"), "ort-wasm-simd-threaded");
  const { files: src, ...info } = cfg.model;
  for (const k of ["id", "name", "licence", "side", "mean", "std", "grid", "masks", "io"])
    if (info[k] === undefined) fail(`tools/vision-model.json: model.${k} is missing`);
  add("encoder", path.join(root, src.encoder), `${info.id}-encoder`);
  add("decoder", path.join(root, src.decoder), `${info.id}-decoder`);
  model = info;
  // the licence notices go beside the served files (CLAUDE.md: notices kept with bundled libraries)
  for (const f of ["onnxruntime-LICENSE.txt", "onnxruntime-ThirdPartyNotices.txt"])
    fs.copyFileSync(path.join(root, "vision", f), path.join(out, f));
  fs.copyFileSync(path.join(root, path.dirname(src.encoder), "LICENSE"), path.join(out, `${info.id}-LICENSE.txt`));
}

const manifest = { runtime: { name: "onnxruntime-web", version: ort.version, licence: ort.license }, model, files };
fs.writeFileSync(path.join(root, "src", "vision", "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");
const total = files.reduce((s, f) => s + f.bytes, 0);
console.log(
  `build-vision: onnxruntime-web ${ort.version}, model ${model ? model.id : "none"}, ${files.length} files, ${(total / 1e6).toFixed(1)} MB`,
);
