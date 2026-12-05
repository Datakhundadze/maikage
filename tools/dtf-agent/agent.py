"""maika.ge DTF agent — runs on the shop's printing PC (Windows), no Claude needed.

1. Every few seconds asks maika.ge (edge function `dtf-agent`) for a sheet that staff sent
   from admin → „DTF ბეჭდვა" → „ბეჭდვაზე გაგზავნა". Builds the PrintExp file (.prn) with
   png2prn (colour A, white under the whole design, white moved up 0.30 mm) and saves it to
   Desktop\\DTF together with a small .jpg preview. Marks the sheet done (or error).
2. Watches Desktop\\DTF_ატვირთვა: any PNG / JPG / WEBP dropped there (flash drive, phone,
   another PC) is uploaded to the DTF queue at real size (PNG DPI, else 300 DPI, max 28 cm)
   and moved to the „დამუშავებული" subfolder.

Config: dtf_agent.ini next to the exe (api, key, folders, print settings).
`maika-dtf-agent.exe --install` adds it to Windows start-up.
"""
import configparser
import datetime as dt
import io
import os
import sys
import time
import traceback

import numpy as np
import requests
from PIL import Image

import png2prn as P

Image.MAX_IMAGE_PIXELS = None
APP_DIR = os.path.dirname(sys.executable if getattr(sys, "frozen", False) else os.path.abspath(__file__))
INI = os.path.join(APP_DIR, "dtf_agent.ini")
LOG = os.path.join(APP_DIR, "dtf_agent.log")
DPI = 300
SHEET_W_CM = 28.0
IMG_EXT = (".png", ".jpg", ".jpeg", ".webp")


def log(msg):
    line = f"{dt.datetime.now():%Y-%m-%d %H:%M:%S}  {msg}"
    print(line, flush=True)
    try:
        with open(LOG, "a", encoding="utf-8") as f:
            f.write(line + "\n")
    except OSError:
        pass


def load_cfg():
    c = configparser.ConfigParser(interpolation=None)
    if not c.read(INI, encoding="utf-8"):
        raise SystemExit(f"dtf_agent.ini not found next to the program: {INI}")
    a, p = c["agent"], c["print"] if c.has_section("print") else {}
    desk = os.path.join(os.path.expanduser("~"), "Desktop")
    return {
        "api": a["api"].strip(),
        "key": a["key"].strip(),
        "out_dir": os.path.expandvars(a.get("out_dir", os.path.join(desk, "DTF"))),
        "drop_dir": os.path.expandvars(a.get("drop_dir", os.path.join(desk, "DTF_ატვირთვა"))),
        "poll": max(5, int(a.get("poll_seconds", "15"))),
        "choke": float(p.get("choke_mm", str(P.WHITE_CHOKE_MM))),
        "up": float(p.get("white_up_mm", str(P.WHITE_UP_MM))),
        "right": float(p.get("white_right_mm", str(P.WHITE_RIGHT_MM))),
    }


class Api:
    def __init__(self, cfg):
        self.url, self.key = cfg["api"], cfg["key"]
        self.s = requests.Session()

    def call(self, action, **kw):
        r = self.s.post(self.url, json={"action": action, **kw}, headers={"x-dtf-key": self.key}, timeout=60)
        if r.status_code != 200:
            raise RuntimeError(f"{action}: HTTP {r.status_code} {r.text[:200]}")
        return r.json()


# ─── sheet → PRN ────────────────────────────────────────────────────────────

ROT = {90: Image.ROTATE_270, 180: Image.ROTATE_180, 270: Image.ROTATE_90}   # clockwise degrees


def px(cm):
    return int(round(cm / 2.54 * DPI))


def build_sheet(sheet, urls, cfg, api_session):
    layout = sheet.get("layout") or []
    length_cm = float(sheet.get("length_cm") or 0) or max(p["y_cm"] + p["h_cm"] for p in layout)
    W, H = px(SHEET_W_CM), px(length_cm)
    cmyk = np.zeros((H, W, 4), np.uint8)
    white = np.zeros((2 * H, 2 * W), np.uint8)
    pv_scale = 0.1                                            # preview: 30 DPI
    preview = Image.new("RGB", (max(1, int(W * pv_scale)), max(1, int(H * pv_scale))), (150, 150, 150))
    cache = {}
    for i, p in enumerate(layout):
        path = p["file_path"]
        if path not in cache:
            url = urls.get(path)
            if not url:
                raise RuntimeError(f"no download URL for {path}")
            r = api_session.get(url, timeout=300)
            r.raise_for_status()
            cache[path] = Image.open(io.BytesIO(r.content)).convert("RGBA")
        img = cache[path]
        rot = float(p.get("rotation") or 0) % 360
        x, y, w, h = px(p["x_cm"]), px(p["y_cm"]), max(1, px(p["w_cm"])), max(1, px(p["h_cm"]))
        if p.get("img_w_cm") and p.get("img_h_cm"):
            # sheet editor (04.12): image size before rotation + any angle; w/h = bounding box
            iw, ih = max(1, px(p["img_w_cm"])), max(1, px(p["img_h_cm"]))
            img = img.resize((iw, ih), Image.LANCZOS)
            r = int(round(rot)) % 360
            if r in ROT:
                img = img.transpose(ROT[r])
            elif r:
                img = img.rotate(-rot, resample=Image.BICUBIC, expand=True)   # PIL: positive = counter-clockwise
        else:
            if int(rot) in ROT:
                img = img.transpose(ROT[int(rot)])
        if img.size != (w, h):
            img = img.resize((w, h), Image.LANCZOS)
        log(f"  {i + 1}/{len(layout)}  {p['w_cm']}x{p['h_cm']} cm  @ {p['x_cm']},{p['y_cm']}  {rot:g}°")
        c, wm = P.prep(img, dpi=DPI, choke_mm=cfg["choke"], white_up_mm=cfg["up"], white_right_mm=cfg["right"])
        h2, w2 = min(c.shape[0], H - y), min(c.shape[1], W - x)
        if h2 <= 0 or w2 <= 0:
            continue
        cmyk[y:y + h2, x:x + w2] = np.maximum(cmyk[y:y + h2, x:x + w2], c[:h2, :w2])
        H2, W2 = min(wm.shape[0], 2 * H - 2 * y), min(wm.shape[1], 2 * W - 2 * x)
        white[2 * y:2 * y + H2, 2 * x:2 * x + W2] = np.maximum(white[2 * y:2 * y + H2, 2 * x:2 * x + W2], wm[:H2, :W2])
        sm = img.resize((max(1, int(w * pv_scale)), max(1, int(h * pv_scale))))
        preview.paste(sm, (int(x * pv_scale), int(y * pv_scale)), sm)
        del c, wm
    os.makedirs(cfg["out_dir"], exist_ok=True)
    stamp = dt.datetime.now().strftime("%Y-%m-%d_%H%M")
    copies = len(layout)
    name = f"DTF_{stamp}_{copies}c_{int(round(length_cm))}cm"
    tmp = os.path.join(cfg["out_dir"], name + ".prn.part")
    log(f"  writing {name}.prn ({SHEET_W_CM} x {length_cm} cm)…")
    P.write_prn(cmyk, white, tmp, SHEET_W_CM, length_cm)
    final = os.path.join(cfg["out_dir"], name + ".prn")
    os.replace(tmp, final)
    preview.save(os.path.join(cfg["out_dir"], name + ".jpg"), quality=85)
    return name + ".prn"


def process_sheets(api, cfg):
    res = api.call("claim")
    sheet = res.get("sheet")
    if not sheet:
        return False
    log(f"sheet {sheet['id'][:8]} — {len(sheet.get('layout') or [])} copies, {sheet.get('length_cm')} cm")
    try:
        name = build_sheet(sheet, res.get("urls") or {}, cfg, api.s)
        api.call("done", sheet_id=sheet["id"], output_name=name)
        log(f"  ✓ ready: {os.path.join(cfg['out_dir'], name)}")
    except Exception as e:  # noqa: BLE001
        log("  ✗ " + "".join(traceback.format_exception_only(type(e), e)).strip())
        try:
            api.call("fail", sheet_id=sheet["id"], error=str(e)[:400])
        except Exception:  # noqa: BLE001
            pass
    return True


# ─── drop folder → queue ────────────────────────────────────────────────────

def process_drop(api, cfg):
    d = cfg["drop_dir"]
    os.makedirs(d, exist_ok=True)
    done_dir = os.path.join(d, "დამუშავებული")
    for fn in sorted(os.listdir(d)):
        src = os.path.join(d, fn)
        if not os.path.isfile(src) or not fn.lower().endswith(IMG_EXT):
            continue
        if time.time() - os.path.getmtime(src) < 3:          # still being copied
            continue
        try:
            im = Image.open(src)
            dpi = (im.info.get("dpi") or (DPI, DPI))[0] or DPI
            if dpi < 50:
                dpi = DPI
            im = im.convert("RGBA")
            w_cm, h_cm = im.width / dpi * 2.54, im.height / dpi * 2.54
            if w_cm > SHEET_W_CM:
                h_cm *= SHEET_W_CM / w_cm
                w_cm = SHEET_W_CM
            buf = io.BytesIO()
            im.save(buf, "PNG", dpi=(dpi, dpi))
            up = api.call("upload_url", filename=fn)
            r = api.s.put(up["signed_url"], data=buf.getvalue(), headers={"content-type": "image/png"}, timeout=300)
            r.raise_for_status()
            if up.get("thumb_signed_url"):
                t = im.copy()
                t.thumbnail((320, 320))
                tb = io.BytesIO()
                t.save(tb, "PNG")
                api.s.put(up["thumb_signed_url"], data=tb.getvalue(), headers={"content-type": "image/png"}, timeout=60)
            api.call("register", path=up["path"], label=os.path.splitext(fn)[0], width_px=im.width,
                     height_px=im.height, width_cm=round(w_cm, 2), height_cm=round(h_cm, 2), qty=1)
            im.close()
            os.makedirs(done_dir, exist_ok=True)
            dst = os.path.join(done_dir, fn)
            if os.path.exists(dst):
                base, ext = os.path.splitext(fn)
                dst = os.path.join(done_dir, f"{base}_{int(time.time())}{ext}")
            os.replace(src, dst)
            log(f"queue ← {fn}  ({w_cm:.1f} x {h_cm:.1f} cm)")
        except Exception as e:  # noqa: BLE001
            log(f"upload failed {fn}: {e}")


def install_startup():
    startup = os.path.join(os.environ.get("APPDATA", ""), r"Microsoft\Windows\Start Menu\Programs\Startup")
    exe = sys.executable if getattr(sys, "frozen", False) else os.path.abspath(__file__)
    bat = os.path.join(startup, "maika-dtf-agent.bat")
    with open(bat, "w", encoding="utf-8") as f:
        f.write(f'@echo off\r\ncd /d "{APP_DIR}"\r\nstart "maika DTF" /min "{exe}"\r\n')
    print("start-up entry:", bat)


def main():
    for stream in (sys.stdout, sys.stderr):
        try:
            stream.reconfigure(encoding="utf-8", errors="replace")
        except Exception:  # noqa: BLE001
            pass
    if "--install" in sys.argv:
        install_startup()
        return
    cfg = load_cfg()
    api = Api(cfg)
    log(f"maika DTF agent started — out: {cfg['out_dir']}  drop: {cfg['drop_dir']}")
    api.call("ping")
    log("connected to maika.ge ✓")
    while True:
        try:
            while process_sheets(api, cfg):
                pass
            process_drop(api, cfg)
        except Exception as e:  # noqa: BLE001
            log(f"error: {e}")
        time.sleep(cfg["poll"])


if __name__ == "__main__":
    main()
