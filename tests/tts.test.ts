import { describe, expect, it } from "vitest";
import { pcmToWavBuffer } from "../src/main/tts.js";

describe("pcmToWavBuffer", () => {
  it("prepends a valid 44-byte RIFF/WAVE PCM header", () => {
    const pcm = Buffer.from([0x01, 0x02, 0x03, 0x04]);
    const wav = pcmToWavBuffer(pcm, 24000, 1, 16);

    expect(wav.length).toBe(48);
    expect(wav.subarray(0, 4).toString("ascii")).toBe("RIFF");
    expect(wav.readUInt32LE(4)).toBe(40);
    expect(wav.subarray(8, 12).toString("ascii")).toBe("WAVE");
    expect(wav.subarray(12, 16).toString("ascii")).toBe("fmt ");
    expect(wav.readUInt32LE(24)).toBe(24000);
    expect(wav.subarray(36, 40).toString("ascii")).toBe("data");
    expect(wav.readUInt32LE(40)).toBe(4);
    expect(wav.subarray(44).equals(pcm)).toBe(true);
  });
});
