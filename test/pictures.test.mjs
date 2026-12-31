import { test } from "node:test";
import assert from "node:assert/strict";
import { drawable, isHidden, jpegSize, square } from "../lib/pictures.mjs";

const frame = (w, h, marker = 0xc0) => [0xff, marker, 0, 11, 8, h >> 8, h & 255, w >> 8, w & 255, 1, 1, 0x11, 0];
const scan = [0xff, 0xda, 0, 8, 1, 1, 0, 0, 63, 0, 1, 2, 3];
const jpeg = (...parts) => Uint8Array.from([0xff, 0xd8, ...parts.flat(), 0xff, 0xd9]);

test("reads the size of baseline and progressive JPEGs", () => {
  assert.deepEqual(jpegSize(jpeg([0xff, 0xe0, 0, 4, 1, 2], frame(96, 64), scan)), { width: 96, height: 64 });
  assert.deepEqual(jpegSize(jpeg(frame(10, 20, 0xc2), scan)), { width: 10, height: 20 });
});

test("only small, complete pictures are drawn", () => {
  assert.equal(drawable(jpeg(frame(96, 96), scan)), true);
  for (const [why, bytes] of Object.entries({
    "a tiny file that claims to be huge": jpeg(frame(65535, 65535), scan),
    "one side too long": jpeg(frame(96, 129), scan),
    "no width": jpeg(frame(0, 96), scan),
    "two sizes": jpeg(frame(96, 96), frame(9000, 9000), scan),
    "a second size after the picture starts": jpeg(frame(96, 96), scan, frame(9000, 9000)),
    "no size": jpeg(scan),
    "no picture": jpeg(frame(96, 96)),
    "a length past the end": jpeg([0xff, 0xe0, 0xff, 0xff], frame(96, 96), scan),
    "only markers": jpeg(),
    "empty": new Uint8Array(),
    "an SVG": new TextEncoder().encode("<svg onload='x'></svg>"),
    "cut short": jpeg(frame(96, 96), scan).slice(0, -1),
    "too many bytes": Uint8Array.from([...jpeg(frame(96, 96), scan).slice(0, -2), ...new Array(5000).fill(0), 0xff, 0xd9]),
  })) assert.equal(drawable(bytes), false, why);
});

test("random bytes never throw", () => {
  let seed = 7;
  const next = () => (seed = (seed * 48271) % 2147483647);
  for (let i = 0; i < 20_000; i++) {
    const bytes = jpeg(Array.from({ length: next() % 60 }, () => (next() % 4 ? next() % 256 : 0xff)));
    assert.equal(typeof drawable(bytes), "boolean");
  }
});

test("crops the centre, and hides by address in any letter case", () => {
  assert.deepEqual(square(400, 100), { x: 150, y: 0, side: 100 });
  assert.equal(isHidden([{ token: "0xAB" }], "0xab"), true);
  assert.equal(isHidden([], "0xab"), false);
});
