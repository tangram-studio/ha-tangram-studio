// A tangram in a link: the documentation's "Add to my Studio" opens the Import page with the YAML in
// the address, packed (deflate, then base64 for addresses). Site and Studio share only this format;
// site/scripts/gather.mjs packs with Node's own zlib. What arrives is treated as pasted text is:
// shown first, and nothing of it is drawn or kept until Import is pressed.

/** The part of the address it is in. */
export const PACKED = "yaml";

/** As much as the integration reads of one tangram's file, for each of a few of them. */
const MOST = 4 * 256 * 1024;

/** The text packed in a link; an error where it is no such text, or far too long. */
export async function unpacked(packed: string): Promise<string> {
  const bytes = Uint8Array.from(atob(packed.replaceAll("-", "+").replaceAll("_", "/")), (letter) =>
    letter.codePointAt(0)!,
  );
  const reader = new Blob([bytes])
    .stream()
    .pipeThrough(new DecompressionStream("deflate-raw"))
    .getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "";
  let read = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return text + decoder.decode();
    read += value.length;
    if (read > MOST) {
      await reader.cancel();
      throw new Error("too long");
    }
    text += decoder.decode(value, { stream: true });
  }
}
