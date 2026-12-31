// Pictures that creators give their tokens. The bytes come from strangers, so they are checked before a browser draws them.
// No network access here.
export const MAX_BYTES = 4096;
/** The app makes icons of 96 pixels. Larger claims are refused: a tiny file can say it is 65,535 pixels wide and fill a phone's memory. */
export const MAX_SIDE = 128;

/** Width and height from a JPEG's own header, or null when it cannot be read. */
export function jpegSize(bytes) {
  const n = bytes.length;
  if (n < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8 || bytes[n - 2] !== 0xff || bytes[n - 1] !== 0xd9) return null;
  let at = 2;
  let size = null;
  while (at + 4 <= n) {
    if (bytes[at] !== 0xff) return null;
    const marker = bytes[at + 1];
    if (marker === 0xff) { at++; continue; } // padding
    if (marker === 0xda) return size; // the picture itself starts here
    if (marker === 0xd8 || marker === 0xd9 || marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) return null;
    const length = bytes[at + 2] * 256 + bytes[at + 3];
    if (length < 2 || at + 2 + length > n) return null;
    if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
      if (size || length < 8) return null; // two headers could disagree
      size = { height: bytes[at + 5] * 256 + bytes[at + 6], width: bytes[at + 7] * 256 + bytes[at + 8] };
    }
    at += 2 + length;
  }
  return null;
}

export function drawable(bytes) {
  if (bytes.length > MAX_BYTES) return false;
  const size = jpegSize(bytes);
  // A later frame header, after the first scan, must not claim another size either.
  return Boolean(size) && size.width > 0 && size.height > 0 && size.width <= MAX_SIDE && size.height <= MAX_SIDE && !laterFrame(bytes);
}

function laterFrame(bytes) {
  let frames = 0;
  for (let i = 0; i + 1 < bytes.length; i++) if (bytes[i] === 0xff && [0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf].includes(bytes[i + 1])) frames++;
  return frames !== 1;
}

/** Whether Swapenta chose not to show this token's picture. `hidden` holds { token, reason, date }. */
export const isHidden = (hidden, token) => hidden.some((h) => h.token.toLowerCase() === token.toLowerCase());

/** The largest centred square of a picture. */
export function square(width, height) {
  const side = Math.min(width, height);
  return { x: (width - side) / 2, y: (height - side) / 2, side };
}
