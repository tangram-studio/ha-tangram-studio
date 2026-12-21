// Compares two pictures in a page's browser, for dev/screens.mjs and dev/studio-shots.mjs.

/** A pixel counts as changed when a channel moves by more than this (anti-aliasing stays below). */
export const TOLERANCE = 40;
/** A picture counts as changed when more than this share of its pixels did. */
export const SHARE = 0.002;

/** The share of pixels that differ, and a picture of where, worked out in the browser. */
export function compare(page, before, after) {
  return page.evaluate(
    async ([before, after, tolerance]) => {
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
        return { share: 1, size: `${a.width}x${a.height} → ${b.width}x${b.height}` };
      const diff = new ImageData(a.width, a.height);
      let changed = 0;
      for (let i = 0; i < a.data.length; i += 4) {
        let moved = false;
        for (let c = 0; c < 4; c++)
          if (Math.abs(a.data[i + c] - b.data[i + c]) > tolerance) moved = true;
        diff.data.set(moved ? [255, 0, 0, 255] : [a.data[i], a.data[i + 1], a.data[i + 2], 40], i);
        if (moved) changed++;
      }
      const canvas = new OffscreenCanvas(a.width, a.height);
      canvas.getContext("2d").putImageData(diff, 0, 0);
      const blob = await canvas.convertToBlob();
      const bytes = new Uint8Array(await blob.arrayBuffer());
      let binary = "";
      for (const byte of bytes) binary += String.fromCharCode(byte);
      return { share: changed / (a.width * a.height), diff: btoa(binary) };
    },
    [before.toString("base64"), after.toString("base64"), TOLERANCE],
  );
}
