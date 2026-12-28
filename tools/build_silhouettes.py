"""Silhuetas dos físicos, como máscaras PNG de 1 bit em assets/ui/silhouettes.css."""
import sys, os, zlib, struct, base64
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_bodies import *
W, H, PX = 176, 232, .0078
def png(m):
    raw = b"".join(b"\0" + np.packbits(r).tobytes() for r in m); c = lambda t, d: struct.pack(">I", len(d)) + t + d + struct.pack(">I", zlib.crc32(t + d))
    return b"\x89PNG\r\n\x1a\n" + c(b"IHDR", struct.pack(">IIBBBBB", W, H, 1, 3, 0, 0, 0)) + c(b"PLTE", bytes(6)) + c(b"tRNS", b"\0\xff") + c(b"IDAT", zlib.compress(raw, 9)) + c(b"IEND", b"")
open_base(SRC); css = []
for sex in SEXES:
    b = Body(sex)
    for n in NAMES[sex]:
        X = b.fit(V_[n])[0]; m = np.zeros((H, W), np.uint8); g = np.linspace(0, 1, 9)
        for u in g:
            for v in g[g <= 1 - u + 1e-9]:
                P = X[b.T[:, 0]]*(1-u-v) + X[b.T[:, 1]]*u + X[b.T[:, 2]]*v
                m[np.clip((H - 4 - P[:, 2]/PX).astype(int), 0, H-1), np.clip((W/2 + P[:, 0]/PX).astype(int), 0, W-1)] = 1
        css.append(f".sil-{sex}-{n}{{--m:url(data:image/png;base64,{base64.b64encode(png(m)).decode()})}}")
os.makedirs(f"{ROOT}/assets/ui", exist_ok=True); open(f"{ROOT}/assets/ui/silhouettes.css", "w").write("\n".join(css) + "\n"); print("SIL", sum(map(len, css)))
