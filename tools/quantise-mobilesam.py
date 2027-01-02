"""Make the served MobileSAM files (plan section 10.5) from the published ONNX export.

Source: https://huggingface.co/comet3d/mobile-sam-onnx, revision 4b24ff094257737e02352ddb264b6abc9d39dfdf (Apache-2.0).
The encoder is quantised to 8 bits in its MatMul and Gemm weights only (per channel), which brings it under the
25 MiB file limit; quantising its Conv weights as well spoils the masks. The decoder is served unchanged.

Needs onnxruntime 1.31.1 and onnx:  python3 tools/quantise-mobilesam.py <folder with the two downloaded files>
"""

import hashlib
import shutil
import sys
from pathlib import Path

from onnxruntime.quantization import QuantType, quantize_dynamic
from onnxruntime.quantization.shape_inference import quant_pre_process

SOURCE = {
    "mobile-sam-encoder.onnx": "bee5fb7c94907c8c43677502d4511cd64c58bd9d18038e1735e45f2cf17f4792",
    "mobile-sam-decoder.onnx": "20b226be3b52997e60f321bc6f84f415aefa4ef2904dbf0d5e41973db154a6b9",
}
OUT = Path(__file__).resolve().parent.parent / "vision" / "models" / "mobilesam"


def sha256(p: Path) -> str:
    return hashlib.sha256(p.read_bytes()).hexdigest()


def main(src: Path) -> None:
    for name, want in SOURCE.items():
        got = sha256(src / name)
        if got != want:
            sys.exit(f"{name}: SHA-256 {got} is not the published {want}")
    OUT.mkdir(parents=True, exist_ok=True)
    pre = src / "pre-encoder.onnx"
    quant_pre_process(str(src / "mobile-sam-encoder.onnx"), str(pre), skip_symbolic_shape=True)
    quantize_dynamic(
        str(pre),
        str(OUT / "encoder.onnx"),
        op_types_to_quantize=["MatMul", "Gemm"],
        per_channel=True,
        weight_type=QuantType.QInt8,
    )
    shutil.copyfile(src / "mobile-sam-decoder.onnx", OUT / "decoder.onnx")
    for f in ("encoder.onnx", "decoder.onnx"):
        p = OUT / f
        print(f"{f}: {p.stat().st_size} bytes, SHA-256 {sha256(p)}")


if __name__ == "__main__":
    main(Path(sys.argv[1]))
