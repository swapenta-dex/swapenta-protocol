"""Makes every 3D file of the home page. Needs Python with Playwright, Pillow and numpy, and the folder of three.js 0.18x:
    python brand/home-3d/bake.py path/to/node_modules/three"""
import base64, functools, http.server, io, subprocess, sys, threading
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

here, three = Path(__file__).parent, Path(sys.argv[1]).resolve()
out = here.parents[1] / "web/public/home"
out.mkdir(exist_ok=True)
subprocess.run([sys.executable, here / "atlas.py", out / "logo-faces.webp"], check=True)

class Files(http.server.SimpleHTTPRequestHandler):
    def translate_path(self, path):
        path = path.split("?")[0]
        if path.startswith("/three/"): return str(three / path[7:])
        return str(out / "logo-faces.webp" if path == "/atlas.webp" else here / path[1:])
    def log_message(self, *_): pass

server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), Files)
threading.Thread(target=server.serve_forever, daemon=True).start()
with sync_playwright() as p:
    page = p.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-proxy-server"]).new_page()
    page.on("pageerror", lambda e: print("error", e))
    page.goto(f"http://127.0.0.1:{server.server_port}/bake.html")
    page.wait_for_function("window.ready")
    hero = page.evaluate("bake()")
    (out / "hero.bin").write_bytes(base64.b64decode(hero["data"]))
    print("parts, then vertices and indices:", hero["head"])
    for name in page.evaluate("names"):
        png = page.evaluate("([n, s]) => icon(n, s)", [name, 560 if name == "coin" else 224])
        Image.open(io.BytesIO(base64.b64decode(png.split(",")[1]))).save(out / f"{name}.webp", quality=84, method=6)
for f in sorted(out.iterdir()): print(f.stat().st_size, f.name)
