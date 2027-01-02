"""Saves web/public/home/hero.webp, the picture shown before the 3D view and in place of it. It is the 3D view itself, at rest.
Needs the built site on a local address:  python brand/home-3d/still.py http://127.0.0.1:8124/"""
import base64, io, sys
from pathlib import Path
from PIL import Image
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    page = p.chromium.launch(args=["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--no-proxy-server"]).new_page(viewport={"width": 1300, "height": 1000}, device_scale_factor=2)
    page.add_init_script("const get = HTMLCanvasElement.prototype.getContext; HTMLCanvasElement.prototype.getContext = function (kind, o) { return get.call(this, kind, { ...o, preserveDrawingBuffer: true }); };")
    page.add_init_script("window.requestAnimationFrame = () => 0")  # before its opening turn
    page.goto(sys.argv[1])
    page.add_style_tag(content=".stage { position: fixed !important; width: 800px !important; max-width: none !important; }")
    page.wait_for_selector(".stage[data-live]")
    page.wait_for_timeout(5000)  # the opening turn
    data = page.evaluate("document.querySelector('.stage canvas').toDataURL()")
picture = Image.open(io.BytesIO(base64.b64decode(data.split(",")[1]))).convert("RGBa").resize((800, 800), Image.LANCZOS).convert("RGBA")
picture.save(Path(__file__).parents[2] / "web/public/home/hero.webp", quality=82, method=6)
