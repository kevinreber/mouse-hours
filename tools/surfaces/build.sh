#!/usr/bin/env bash
# Rebuilds assets/surfaces from the scans. Needs Python with numpy, scipy, opencv-python-headless, pillow and jax, and about
# 6 GB of memory. Takes around 40 minutes on four cores.
#   tools/surfaces/build.sh <aframe-enviropacks package/asset folder> [surface ...]
# That folder comes from the npm package aframe-enviropacks (CC0 scans); the other scans are in tools/surfaces/scans.
set -euo pipefail; here=$(cd "$(dirname "$0")" && pwd); scans=$1; shift; work=$(mktemp -d); out=$here/../../assets/surfaces; mkdir -p "$out"
names=("$@"); [ ${#names[@]} -gt 0 ] || names=(brick rug asphalt tile wood plaster grain concrete fabric subtile snow bark grass marble card metal)
for n in "${names[@]}"; do
  python "$here/surf.py" "$scans" "$here/scans" "$work" "$n"
  python - "$work/$n" <<'P'
import sys, numpy as np
a = np.load(sys.argv[1] + '.npy').astype(np.float32); a[..., :3] = (a[..., :3] / 255) ** 2.2
b = a.reshape(1024, 4, 1024, 4, 8).mean((1, 3)); b[..., :3] = b[..., :3] ** (1 / 2.2) * 255; np.save(sys.argv[1] + '.1k.npy', (b + .5).astype(np.uint8))
P
  python "$here/ntc.py" "$work/$n.1k.npy" "$out/$n.1k" --grid 4 --bits 4 --steps 1300 | tail -1
  python "$here/ntc.py" "$work/$n.npy" "$out/$n.4k" --grid 4 --bits 3 --steps 1300 | tail -1
  rm "$work/$n.npy" "$work/$n.1k.npy"
done
rmdir "$work"
