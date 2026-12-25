// Reads screenshots with zlib alone, for the checks that look at what is painted.
import zlib from "node:zlib";

/** The bytes of a screenshot's pixels (8-bit RGB or RGBA PNG, as Chromium writes them). */
function bytes(png) {
  let at = 8;
  let width = 0;
  let channels = 0;
  const data = [];
  while (at < png.length) {
    const length = png.readUInt32BE(at);
    const type = png.toString("ascii", at + 4, at + 8);
    const body = png.subarray(at + 8, at + 8 + length);
    if (type === "IHDR") {
      width = body.readUInt32BE(0);
      if (body[8] !== 8 || ![2, 6].includes(body[9])) throw new Error("unexpected PNG");
      channels = body[9] === 6 ? 4 : 3;
    } else if (type === "IDAT") data.push(body);
    at += 12 + length;
  }
  const raw = zlib.inflateSync(Buffer.concat(data));
  const stride = width * channels;
  const rows = raw.length / (stride + 1);
  const out = Buffer.alloc(rows * stride);
  for (let y = 0; y < rows; y++) {
    const filter = raw[y * (stride + 1)];
    for (let x = 0; x < stride; x++) {
      const value = raw[y * (stride + 1) + 1 + x];
      const left = x >= channels ? out[y * stride + x - channels] : 0;
      const up = y > 0 ? out[(y - 1) * stride + x] : 0;
      const corner = y > 0 && x >= channels ? out[(y - 1) * stride + x - channels] : 0;
      const p = left + up - corner;
      const [pa, pb, pc] = [Math.abs(p - left), Math.abs(p - up), Math.abs(p - corner)];
      const paeth = pa <= pb && pa <= pc ? left : pb <= pc ? up : corner;
      const predicted = [0, left, up, (left + up) >> 1, paeth][filter];
      out[y * stride + x] = (value + predicted) & 255;
    }
  }
  return { width, channels, out };
}

/** RGB triples, row by row. */
export function pixels(png) {
  const { channels, out } = bytes(png);
  const triples = [];
  for (let i = 0; i < out.length; i += channels) triples.push([out[i], out[i + 1], out[i + 2]]);
  return triples;
}

/** Whether nobody could tell two screenshots apart: at most 100 pixels differ, by at most 12 of 255. */
export function alike(a, b) {
  const [one, other] = [bytes(a), bytes(b)];
  if (one.width !== other.width || one.out.length !== other.out.length) return false;
  if (one.channels !== other.channels) return false;
  let differ = 0;
  for (let i = 0; i < one.out.length; i += one.channels) {
    let most = 0;
    for (let c = 0; c < one.channels; c++)
      most = Math.max(most, Math.abs(one.out[i + c] - other.out[i + c]));
    if (most > 12 || (most && ++differ > 100)) return false;
  }
  return true;
}
