import { deflateRawSync } from "node:zlib";
import { describe, expect, it } from "vitest";
import { unpacked } from "./from-link";

const packed = (text: string) => deflateRawSync(text).toString("base64url");

describe("a tangram in a link", () => {
  it("is read as it was written", async () => {
    const yaml = 'tangram: lamp\ndescription: "Größe, 灯"\nrender: { type: button }\n';
    expect(await unpacked(packed(yaml))).toBe(yaml);
  });

  it("is refused when it is no such text", async () => {
    await expect(unpacked("not packed")).rejects.toThrow();
    await expect(unpacked("%%%")).rejects.toThrow();
  });

  it("is refused when it unpacks to far more than a tangram", async () => {
    await expect(unpacked(packed("a".repeat(5_000_000)))).rejects.toThrow("too long");
  });
});
