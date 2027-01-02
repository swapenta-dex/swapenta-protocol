"use client";
import { useEffect, useRef } from "react";
import { REST, grip, opening, settle, towards, turned } from "@repo/lib/spin.mjs";
import type { Scene } from "./scene";

const CALM = "(prefers-reduced-motion: reduce)";

/**
 * The pentagon that turns under a finger or a mouse, all the way round. The picture is what everyone sees first. It stays when motion is turned
 * off or the device cannot draw 3D. The canvas draws only while something moves, so an idle page costs nothing.
 */
export function Hero3D() {
  const box = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const calm = window.matchMedia(CALM);
    let stop: (() => void) | undefined;
    const begin = () => {
      stop?.();
      stop = calm.matches ? undefined : run(box.current!, canvas.current!);
    };
    begin();
    calm.addEventListener("change", begin);
    return () => {
      calm.removeEventListener("change", begin);
      stop?.();
    };
  }, []);

  return (
    <div className="stage" ref={box} aria-hidden>
      <img src="/home/hero.webp" alt="" width={800} height={800} fetchPriority="high" draggable={false} />
      <canvas ref={canvas} />
    </div>
  );
}

const OPENING = 2.4; // seconds
let opened = false; // the opening turn is shown once a visit

function run(box: HTMLDivElement, canvas: HTMLCanvasElement) {
  const hero = box.closest<HTMLElement>(".home-hero") ?? box;
  const at = { turn: [...REST] as number[], speed: [0, 0, 0], still: true };
  let lean = [0, 0, 0], seen = [0, 0, 0]; // where the mouse pulls it, and how far it has come
  let held: { id: number | "mouse"; x: number; y: number; when: number } | null = null;
  let scene: Scene | null = null, frame = 0, before = 0, gone = false, intro = 0;

  const show = () => {
    scene?.draw(at.turn, seen);
    hero.style.setProperty("--tilt-x", seen[1].toFixed(4));
    hero.style.setProperty("--tilt-y", seen[0].toFixed(4));
  };
  const tick = (now: number) => {
    const seconds = before ? Math.min((now - before) / 1000, 0.1) : 1 / 60;
    before = now;
    frame = 0;
    seen = seen.map((v, i) => (Math.abs(lean[i] - v) < 2e-4 ? lean[i] : v + (lean[i] - v) * Math.min(1, seconds * 7)));
    if (intro) {
      intro = Math.max(0, intro - seconds);
      at.turn = opening(1 - intro / OPENING);
      at.still = false;
    } else if (!held) settle(at, turned(REST, lean), seconds);
    show();
    const moving = held ? false : !at.still || seen.some((v, i) => v !== lean[i]); // while held, the finger asks for each frame
    if (moving) frame = requestAnimationFrame(tick);
    else before = 0;
  };
  const draw = () => { if (!frame && scene) frame = requestAnimationFrame(tick); };

  // Holding it, with a finger or a mouse button.
  const middle = () => { const r = box.getBoundingClientRect(); return { x: r.left + r.width * 0.5, y: r.top + r.height * 0.42, reach: r.width * 0.37 }; };
  const onIt = (x: number, y: number) => { const m = middle(); return Math.hypot(x - m.x, y - m.y) < m.reach; };
  const take = (id: number | "mouse", x: number, y: number, when: number) => {
    held = { id, x, y, when };
    intro = 0;
    lean = [0, 0, 0];
    at.speed = [0, 0, 0];
  };
  const drag = (x: number, y: number, when: number) => {
    if (!held) return;
    const m = middle(), by = grip(x - held.x, y - held.y, held.x - m.x, held.y - m.y, m.reach);
    const seconds = Math.max((when - held.when) / 1000, 0.004);
    at.turn = turned(at.turn, by);
    at.speed = at.speed.map((v, i) => v * 0.6 + (by[i] / seconds) * 0.4);
    Object.assign(held, { x, y, when });
    draw();
  };
  const release = (when: number) => {
    if (!held) return;
    if (when - held.when > 90) at.speed = [0, 0, 0]; // it was held still before it was let go
    held = null;
    at.still = false;
    draw();
  };

  // A touch that begins on the pentagon turns it, in any direction. Everywhere else, also beside it and on the stand, it scrolls the page.
  const down = (e: TouchEvent) => {
    if (e.touches.length > 1) return release(e.timeStamp); // two fingers zoom the page
    const t = e.changedTouches[0];
    if (scene && onIt(t.clientX, t.clientY)) take(t.identifier, t.clientX, t.clientY, e.timeStamp);
  };
  const mine = (e: TouchEvent) => [...e.changedTouches].find((t) => t.identifier === held?.id);
  const move = (e: TouchEvent) => {
    const t = mine(e);
    if (!t) return;
    if (e.cancelable) e.preventDefault();
    drag(t.clientX, t.clientY, e.timeStamp);
  };
  const up = (e: TouchEvent) => { if (mine(e)) release(e.timeStamp); };

  // A mouse: it leans towards the pointer, and turns while the button is down.
  const press = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || e.button !== 0 || !scene || !onIt(e.clientX, e.clientY)) return;
    box.setPointerCapture(e.pointerId);
    take("mouse", e.clientX, e.clientY, e.timeStamp);
  };
  const mouse = (e: PointerEvent) => {
    if (e.pointerType !== "mouse" || intro) return;
    if (held?.id === "mouse") return drag(e.clientX, e.clientY, e.timeStamp);
    const r = box.getBoundingClientRect();
    lean = towards(e.clientX - r.left - r.width / 2, e.clientY - r.top - r.height / 2, Math.max(r.width, 420));
    draw();
  };
  const lift = (e: PointerEvent) => { if (held?.id === "mouse") release(e.timeStamp); };
  const left = (e: PointerEvent) => { if (e.pointerType === "mouse" && !held) { lean = [0, 0, 0]; draw(); } };

  const resized = new ResizeObserver(() => { scene?.resize(); if (!frame) show(); });
  const lost = (e: Event) => { e.preventDefault(); delete box.dataset.live; scene = null; held = null; cancelAnimationFrame(frame); frame = 0; };
  const load = async () => {
    try {
      const made = await (await import("./scene")).createScene(canvas);
      if (!made) return;
      if (gone) return made.dispose();
      scene = made;
      scene.resize();
      show();
      box.dataset.live = ""; // the same view as the picture, so the change cannot be seen
      if (!opened) { opened = true; intro = OPENING; draw(); }
    } catch { /* the picture stays */ }
  };
  const wait = setTimeout(load, 120); // after the page is ready to use. Safari has no requestIdleCallback

  const ears: [HTMLElement, string, (e: never) => void, AddEventListenerOptions?][] = [
    [hero, "pointermove", mouse, { passive: true }], [hero, "pointerleave", left],
    [box, "pointerdown", press], [box, "pointerup", lift], [box, "pointercancel", lift],
    [box, "touchstart", down, { passive: true }], [box, "touchmove", move, { passive: false }], [box, "touchend", up], [box, "touchcancel", up],
    [canvas, "webglcontextlost", lost], [canvas, "webglcontextrestored", load],
  ];
  for (const [who, what, then, how] of ears) who.addEventListener(what, then as EventListener, how);
  resized.observe(box);
  return () => {
    gone = true;
    clearTimeout(wait);
    cancelAnimationFrame(frame);
    resized.disconnect();
    for (const [who, what, then] of ears) who.removeEventListener(what, then as EventListener);
    hero.style.removeProperty("--tilt-x");
    hero.style.removeProperty("--tilt-y");
    delete box.dataset.live;
    scene?.dispose();
  };
}
