# MobileSAM, as served by atelier-studio

The segmenter behind ML selection (plan section 10.5). MobileSAM (Zhang et al., 2023, https://arxiv.org/abs/2306.14289) pairs Segment Anything's mask decoder (Kirillov et al., 2023) with a small TinyViT image encoder. Licence: Apache-2.0 (LICENSE in this folder), as MobileSAM and Segment Anything.

| File | Bytes | SHA-256 | Made from |
|---|---|---|---|
| `encoder.onnx` | 14,034,799 | 06d4ef65b0d0810d0a37d80e12041c8153849e164ca426207a2fca25334756e0 | `mobile-sam-encoder.onnx`, MatMul and Gemm weights quantised to 8 bits per channel |
| `decoder.onnx` | 16,462,477 | 20b226be3b52997e60f321bc6f84f415aefa4ef2904dbf0d5e41973db154a6b9 | `mobile-sam-decoder.onnx`, unchanged |

Source: https://huggingface.co/comet3d/mobile-sam-onnx at revision 4b24ff094257737e02352ddb264b6abc9d39dfdf, an ONNX export of the original `mobile_sam.pt` (https://github.com/ChaoningZhang/MobileSAM). Source SHA-256: encoder bee5fb7c94907c8c43677502d4511cd64c58bd9d18038e1735e45f2cf17f4792 (27,982,937 bytes), decoder 20b226be3b52997e60f321bc6f84f415aefa4ef2904dbf0d5e41973db154a6b9 (16,462,477 bytes). `tools/quantise-mobilesam.py` makes these files from the source files; the output is the same byte for byte.

The encoder is quantised because the source encoder is over the 25 MiB file limit of the host. Quantising its Conv weights too spoils the masks; quantising MatMul and Gemm only keeps them (plan section 10.5 gives the measured agreement).
