"use client";
import { useQuery } from "@tanstack/react-query";
import { bytesToHex, hexToBytes, type Hex } from "viem";
import { usePublicClient } from "wagmi";
import hidden from "@repo/config/hidden-pictures.json";
import { drawable, isHidden, MAX_BYTES, square } from "@repo/lib/pictures.mjs";
import { picturesAbi } from "@/generated/abis";
import { chain, tokenPictures } from "./network";

const SIDE = 96;
const toUrl = (bytes: Uint8Array) => `data:image/jpeg;base64,${btoa(String.fromCharCode(...bytes))}`;
export const pictureHidden = (token: string) => isHidden(hidden, token);

/** A created token's picture as an image address, or null. Bytes that do not describe a small JPEG are never drawn. */
export function usePicture(token: `0x${string}` | undefined) {
  const client = usePublicClient();
  return useQuery({
    queryKey: ["picture", chain.id, token?.toLowerCase()],
    enabled: Boolean(token && tokenPictures) && !pictureHidden(token!),
    staleTime: 5 * 60_000,
    queryFn: async () => {
      const found = hexToBytes(await client!.readContract({ address: tokenPictures!, abi: picturesAbi, functionName: "pictureOf", args: [token!] }));
      return drawable(found) ? toUrl(found) : null;
    },
  });
}

export type Made = { url: string; data: Hex; size: number };

/**
 * Turns any photo into a small square JPEG, on this device. Drawing it again leaves out everything else that the file held,
 * such as the place and time a photo was taken.
 */
export async function makePicture(file: File): Promise<Made> {
  if (file.size > 25_000_000) throw new Error("This file is too large. Choose one under 25 MB.");
  let source: ImageBitmap;
  try {
    source = await createImageBitmap(file);
  } catch {
    throw new Error("This file could not be read as a picture. Try a PNG or JPEG.");
  }
  const crop = square(source.width, source.height);
  // Halving step by step keeps a large photo smooth. One big jump leaves jagged edges.
  let side = Math.max(SIDE, Math.min(1024, Math.floor(crop.side)));
  let canvas = draw(source, crop.x, crop.y, crop.side, side);
  source.close();
  while (side > SIDE) {
    const next = Math.max(SIDE, Math.floor(side / 2));
    canvas = draw(canvas, 0, 0, side, next);
    side = next;
  }
  for (const quality of [0.9, 0.8, 0.7, 0.6, 0.5, 0.4]) {
    const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
    if (!blob || blob.type !== "image/jpeg") break;
    const bytes = new Uint8Array(await blob.arrayBuffer());
    if (bytes.length <= MAX_BYTES && drawable(bytes)) return { url: toUrl(bytes), data: bytesToHex(bytes), size: bytes.length };
  }
  throw new Error("This picture could not be made small enough. Try a simpler one.");
}

function draw(from: CanvasImageSource, x: number, y: number, size: number, to: number) {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = to;
  const ink = canvas.getContext("2d")!;
  ink.fillStyle = "#fff"; // JPEG has no transparency
  ink.fillRect(0, 0, to, to);
  ink.imageSmoothingQuality = "high";
  ink.drawImage(from, x, y, size, size, 0, 0, to, to);
  return canvas;
}
