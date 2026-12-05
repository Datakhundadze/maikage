"""maika.ge: PNG (RGBA, real size, 300 DPI) -> Hosonsoft PRN for PrintExp, no MainTop / Caldera.

v3 (2026-12-02)
Colour — calibrated from MainTop's own PRN of the calibration chart (02.12):
  * sRGB -> U.S. Web Coated (SWOP) v2, relative colorimetric + BPC (the CMYK of the TIFF that
    printed well through MainTop). Options: perceptual intent, saturation boost, ink density.
  * MainTop treats CMYK channel by channel with ONE transfer curve for every channel:
        input 0 .1 .2 .3 .4 .5 .6 .7 .8 .9 1 -> ink 0 .021 .046 .079 .124 .186 .272 .401 .612 .836 1
    (ink = mean drop code / 3; up to 2/3 only medium drops, then large share = 3*ink-2).
  * stochastic (blue-noise) screen, shifted per channel.
Edges (the DTF "white border" problem):
  * colour decontamination: semi-transparent edge pixels take the colour of the nearest solid
    pixel (kills light fringes left by background removal);
  * hard colour edge: in the anti-aliasing band colour is printed full or not at all (alpha 50%);
    real soft areas (shadows, glows) keep their transparency;
  * SMART WHITE CHOKE: the white underbase is pulled in by `choke_mm` from every edge, but never
    by more than `keep` x the local half-thickness — thin text / lines keep a white core instead of
    losing it. Parts of the design that are white only (no colour on top) are not choked — there
    the white ink is the colour. No white under pixels below 50% opacity. White at 600 DPI.
  * DEFAULTS chosen by the shop on pressed tests: colour variant A (SWOP relative colorimetric,
    03.12.2026); TEST4 05.12.2026 → block G: white moved up 0.35 mm + white choke 0.20 mm (A–D
    without choke still showed a thin white rim on the top/left edges).
  * WHITE OFFSET: the printer lays white ~0.3 mm lower than colour (measured 02.12) -> the white
    map is moved up by WHITE_UP_MM (and right by WHITE_RIGHT_MM).

Format: 48-byte header '<4s5I' 'fyft', 720, 1800, bytes_per_line, lines, width_px; '<f' width m;
'<5I' 5,2,6,1,0. Body: lines top->bottom, planes K,C,M,Y,W, 2 bit/px MSB-first, horizontally
mirrored (DTF); each plane line zero-padded to a multiple of 32 bytes (as MainTop does).
"""
import os, sys, struct, argparse
import numpy as np
from PIL import Image, ImageCms
from scipy import ndimage as ndi

XDPI, YDPI = 720, 1800
HERE = os.path.dirname(os.path.abspath(__file__))
_S = ImageCms.ImageCmsProfile(os.path.join(HERE, 'sRGB.icc'))
_C = ImageCms.ImageCmsProfile(os.path.join(HERE, 'USWebCoatedSWOP.icc'))
_XF = {}


def xform(intent):
    if intent not in _XF:
        _XF[intent] = ImageCms.buildTransform(_S, _C, 'RGB', 'CMYK', renderingIntent=intent,
                                              flags=ImageCms.Flags.BLACKPOINTCOMPENSATION)
    return _XF[intent]


CURVE_IN = np.linspace(0, 1, 11)
CURVE_OUT = np.array([0, .021, .046, .079, .124, .186, .272, .401, .612, .836, 1.0])
LUT = np.interp(np.arange(256) / 255.0, CURVE_IN, CURVE_OUT).astype(np.float32)

MASK = np.load(os.path.join(HERE, 'bluenoise_160x64.npy')).astype(np.float32)  # (y, x)
MH, MW = MASK.shape


def screen(ink, y0, ch):
    """ink: (h, w) float 0..1 -> drop codes 0 / 2 / 3."""
    h, w = ink.shape
    oy, ox = (ch * 53) % MH, (ch * 23) % MW
    th = MASK[(np.arange(y0, y0 + h) + oy) % MH][:, (np.arange(w) + ox) % MW]
    v = ink * 3.0
    low = np.where(v * 0.5 > th, 2, 0)
    high = np.where(v - 2.0 > th, 3, 2)
    return np.where(v <= 2.0, low, high).astype(np.uint8)


def pack(codes):
    h, w = codes.shape
    wpad = (w + 3) // 4 * 4
    c = np.zeros((h, wpad), np.uint8)
    c[:, :w] = codes
    c = c.reshape(h, -1, 4)
    return (c[..., 0] << 6) | (c[..., 1] << 4) | (c[..., 2] << 2) | c[..., 3]


# Printer-specific white/colour misregistration, measured 02.12.2026 on a pressed test (TEST2,
# blue shirt): white printed ~0.3 mm LOWER than colour -> white is moved up by this much.
WHITE_UP_MM = 0.35
WHITE_CHOKE_MM = 0.20  # pressed test TEST4, block G (05.12.2026)
WHITE_RIGHT_MM = 0.0


def shift_white(w, dpi2, up_mm, right_mm):
    """Move the white map up / right (design orientation) by whole pixels, zero fill."""
    dy = int(round(up_mm / 25.4 * dpi2))
    dx = int(round(right_mm / 25.4 * dpi2))
    if dy == 0 and dx == 0:
        return w
    out = np.zeros_like(w)
    h, wd = w.shape
    ys, yd = (slice(dy, h), slice(0, h - dy)) if dy >= 0 else (slice(0, h + dy), slice(-dy, h))
    xs, xd = (slice(0, wd - dx), slice(dx, wd)) if dx >= 0 else (slice(-dx, wd), slice(0, wd + dx))
    out[yd, xd] = w[ys, xs]
    return out


def prep(im, dpi=300, choke_mm=0.0, keep=0.5, intent=1, sat=1.0, dens=1.0, edges=True,
         white_up_mm=None, white_right_mm=None):
    """RGBA image -> (cmyk uint8 (h,w,4) in K,C,M,Y order at `dpi`, white uint8 (2h,2w) at 2*dpi)."""
    im = im.convert('RGBA')
    arr = np.array(im)
    rgb = arr[..., :3].copy()
    a = arr[..., 3]
    af = a.astype(np.float32) / 255
    solid = a >= 250
    if edges and solid.any() and (~solid & (a > 0)).any():
        # colour decontamination: edge pixels take the nearest solid pixel's colour
        idx = ndi.distance_transform_edt(~solid, return_distances=False, return_indices=True)
        part = ~solid & (a > 0)
        rgb[part] = rgb[idx[0][part], idx[1][part]]
        del idx
    if sat != 1.0:
        hsv = np.array(Image.fromarray(rgb, 'RGB').convert('HSV')).astype(np.float32)
        hsv[..., 1] = np.clip(hsv[..., 1] * sat, 0, 255)
        rgb = np.array(Image.fromarray(hsv.round().astype(np.uint8), 'HSV').convert('RGB'))
    cmyk = np.array(ImageCms.applyTransform(Image.fromarray(rgb, 'RGB'), xform(intent))).astype(np.float32)
    if dens != 1.0:
        cmyk = 255 * (cmyk / 255) ** (1.0 / dens)
    # colour coverage
    cov = af.copy()
    if edges:
        hard = a >= 128
        band = (ndi.distance_transform_edt(hard) <= 2) & (ndi.distance_transform_edt(~hard) <= 2)
        cov[band] = hard[band]
        del band, hard
    cmyk *= cov[..., None]
    out = np.empty(a.shape + (4,), np.uint8)
    out[..., 0] = np.round(cmyk[..., 3])
    out[..., 1:] = np.round(cmyk[..., :3])
    del cmyk
    # white underbase at 2x resolution
    A = np.array(Image.fromarray(a, 'L').resize((a.shape[1] * 2, a.shape[0] * 2), Image.BILINEAR))
    m = A >= 128
    if edges and choke_mm > 0:
        m0 = m.copy()
        px = 25.4 / (dpi * 2)
        d = ndi.distance_transform_edt(m).astype(np.float32)
        d = np.maximum(d - 0.5, 0) * px                     # mm from the edge
        r = max(1, int(np.ceil(2 * choke_mm / px)))
        local = ndi.maximum_filter(d, size=2 * r + 1)       # ~ half-thickness of the local shape
        thr = np.minimum(choke_mm, keep * local)
        m &= d > thr
        del d, local, thr
        # white-only parts of the design (no colour ink on top): white IS the colour -> no choke
        inkmax = out.max(axis=-1).repeat(2, 0).repeat(2, 1)
        m |= m0 & (inkmax < 20)
        del m0, inkmax
    white = np.where(m, A, 0).astype(np.uint8)
    white = shift_white(white, dpi * 2,
                        WHITE_UP_MM if white_up_mm is None else white_up_mm,
                        WHITE_RIGHT_MM if white_right_mm is None else white_right_mm)
    return out, white


def write_prn(cmyk, white, out, wcm, hcm):
    """cmyk: uint8 (sh,sw,4) K,C,M,Y; white: uint8 (wh,ww). Resampled (nearest) to 720x1800."""
    W = int(round(wcm / 2.54 * XDPI)) // 4 * 4
    H = int(round(hcm / 2.54 * YDPI))
    bpl = (W // 4 + 31) // 32 * 32
    def grid(n_out, n_in):
        return np.minimum(((np.arange(n_out) + 0.5) * n_in / n_out).astype(np.int32), n_in - 1)
    sh, sw = cmyk.shape[:2]
    wh, ww = white.shape
    xs, xw = grid(W, sw)[::-1], grid(W, ww)[::-1]       # mirror X
    hdr = (struct.pack('<4s5I', b'fyft', XDPI, YDPI, bpl, H, W)
           + struct.pack('<f', W / XDPI * 0.0254) + struct.pack('<5I', 5, 2, 6, 1, 0))
    STRIP = 600
    with open(out, 'wb') as fo:
        fo.write(hdr)
        for y0 in range(0, H, STRIP):
            y1 = min(H, y0 + STRIP)
            ys = np.minimum(((np.arange(y0, y1) + 0.5) * sh / H).astype(np.int32), sh - 1)
            yw = np.minimum(((np.arange(y0, y1) + 0.5) * wh / H).astype(np.int32), wh - 1)
            blk = cmyk[ys][:, xs]
            arr = np.zeros((y1 - y0, 5, bpl), np.uint8)
            for c in range(4):
                pk = pack(screen(LUT[blk[..., c]], y0, c))
                arr[:, c, :pk.shape[1]] = pk
            pk = pack(screen(LUT[white[yw][:, xw]], y0, 4))
            arr[:, 4, :pk.shape[1]] = pk
            fo.write(arr.tobytes())
    return W, H, bpl


def convert(png, out=None, wcm=None, hcm=None, **kw):
    im = Image.open(png)
    dpi = (im.info.get('dpi') or (300, 300))[0] or 300
    wcm = wcm or im.width / dpi * 2.54
    hcm = hcm or im.height / dpi * 2.54
    out = out or os.path.splitext(png)[0] + '_printexp.prn'
    cmyk, white = prep(im, dpi=dpi, **kw)
    return out, write_prn(cmyk, white, out, wcm, hcm)


if __name__ == '__main__':
    ap = argparse.ArgumentParser()
    ap.add_argument('png', nargs='+')
    ap.add_argument('--choke', type=float, default=WHITE_CHOKE_MM, help=f'white choke, mm (default {WHITE_CHOKE_MM}; 0 = off)')
    ap.add_argument('--keep', type=float, default=0.5)
    ap.add_argument('--perceptual', action='store_true')
    ap.add_argument('--sat', type=float, default=1.0)
    ap.add_argument('--dens', type=float, default=1.0)
    ap.add_argument('--no-edges', action='store_true')
    ap.add_argument('--white-up', type=float, default=None, help=f'mm, default {WHITE_UP_MM}')
    ap.add_argument('--white-right', type=float, default=None, help=f'mm, default {WHITE_RIGHT_MM}')
    o = ap.parse_args()
    for p in o.png:
        print(p, '->', *convert(p, choke_mm=o.choke, keep=o.keep, intent=0 if o.perceptual else 1,
                                sat=o.sat, dens=o.dens, edges=not o.no_edges,
                                white_up_mm=o.white_up, white_right_mm=o.white_right))
