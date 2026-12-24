export type AudioType = { extension: string; mime: string };

/**
 * Finds the type of a sound file from its first bytes. The name of the file and the type
 * that the browser sends do not count.
 */
export function detectAudioType(bytes: Uint8Array): AudioType | null {
  const startsWith = (signature: number[], offset = 0) =>
    signature.every((byte, index) => bytes[offset + index] === byte);
  const text = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));

  // WebM: most browsers record this.
  if (startsWith([0x1a, 0x45, 0xdf, 0xa3])) {
    return { extension: "webm", mime: "audio/webm" };
  }
  if (text(0, 4) === "OggS") {
    return { extension: "ogg", mime: "audio/ogg" };
  }
  if (text(0, 4) === "RIFF" && text(8, 12) === "WAVE") {
    return { extension: "wav", mime: "audio/wav" };
  }
  // MP4: Safari records this, and the voice memos of a phone are of this type.
  if (text(4, 8) === "ftyp") {
    // A picture file also starts this way.
    return /^(?:avi[fs]|hei[cxms]|hev[cmsx]|mif1|msf1)/.test(text(8, 12))
      ? null
      : { extension: "m4a", mime: "audio/mp4" };
  }
  // MP3, with or with no ID3 tag at its start.
  if (
    text(0, 3) === "ID3" ||
    (bytes[0] === 0xff && [0xfb, 0xfa, 0xf3, 0xf2].includes(bytes[1] ?? 0))
  ) {
    return { extension: "mp3", mime: "audio/mpeg" };
  }
  // AAC with ADTS headers.
  if (bytes[0] === 0xff && [0xf1, 0xf9].includes(bytes[1] ?? 0)) {
    return { extension: "aac", mime: "audio/aac" };
  }
  return null;
}
