// Compares two pictures in a page's browser, for dev/screens.mjs and dev/studio-shots.mjs.

/** A pixel counts as changed when a channel moves by more than this (anti-aliasing stays below). */
const TOLERANCE = 40;
/** A picture counts as changed when more than this share of its pixels did. */
const SHARE = 0.002;
/**
 * It also counts as changed when the average colour of any square of this many pixels moves by more
 * than SHIFT: a small icon, or a colour a little different, which the first rule lets through. Two
 * runs of the same code stay under 2; the smallest change that was meant, an icon 2px larger, gives 7.
 */
const SQUARE = 8;
const SHIFT = 4;

/**
 * What changed between two pictures, in words, and a picture of where, worked out in the browser;
 * undefined if they look the same.
 */
export async function compare(page, before, after) {
  // Most are the same to the byte, and need no looking at.
  if (before.equals(after)) return undefined;
  const { size, share, shift, diff } = await page.evaluate(
    async ([before, after, tolerance, square, limit]) => {
      const load = async (b64) => {
        const bitmap = await createImageBitmap(
          await (await fetch(`data:image/png;base64,${b64}`)).blob(),
        );
        const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
        const context = canvas.getContext("2d");
        context.drawImage(bitmap, 0, 0);
        return context.getImageData(0, 0, bitmap.width, bitmap.height);
      };
      const [a, b] = await Promise.all([load(before), load(after)]);
      if (a.width !== b.width || a.height !== b.height)
        return { size: `${a.width}x${a.height} → ${b.width}x${b.height}` };
      const across = Math.ceil(a.width / square);
      const sums = new Float64Array(across * Math.ceil(a.height / square) * 3);
      const squareOf = (i) =>
        Math.floor(i / 4 / a.width / square) * across + Math.floor(((i / 4) % a.width) / square);
      const movedPixels = new Uint8Array(a.data.length / 4);
      let changed = 0;
      for (let i = 0; i < a.data.length; i += 4) {
        const at = squareOf(i) * 3;
        for (let c = 0; c < 4; c++) {
          const by = b.data[i + c] - a.data[i + c];
          if (Math.abs(by) > tolerance) movedPixels[i / 4] = 1;
          if (c < 3) sums[at + c] += by / square ** 2;
        }
        changed += movedPixels[i / 4];
      }
      const shiftOf = (at) =>
        Math.max(Math.abs(sums[at]), Math.abs(sums[at + 1]), Math.abs(sums[at + 2]));
      let shift = 0;
      for (let at = 0; at < sums.length; at += 3) shift = Math.max(shift, shiftOf(at));
      // Red where a pixel changed, orange where a square's colour did, the picture itself faint.
      const diff = new ImageData(a.width, a.height);
      for (let i = 0; i < a.data.length; i += 4)
        diff.data.set(
          movedPixels[i / 4]
            ? [255, 0, 0, 255]
            : shiftOf(squareOf(i) * 3) > limit
              ? [255, 150, 0, 160]
              : [a.data[i], a.data[i + 1], a.data[i + 2], 40],
          i,
        );
      const canvas = new OffscreenCanvas(a.width, a.height);
      canvas.getContext("2d").putImageData(diff, 0, 0);
      const blob = await canvas.convertToBlob();
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let binary = "";
      for (const byte of bytes) binary += String.fromCharCode(byte);
      return { share: changed / (a.width * a.height), shift, diff: btoa(binary) };
    },
    [before.toString("base64"), after.toString("base64"), TOLERANCE, SQUARE, SHIFT],
  );
  if (size) return { what: size };
  if (share <= SHARE && shift <= SHIFT) return undefined;
  return {
    what: `${(share * 100).toFixed(2)}% of pixels, a colour by up to ${shift.toFixed(0)}`,
    diff: Buffer.from(diff, "base64"),
  };
}
