// Decompression-bomb guard for .docx uploads, run before mammoth touches the file.
// The 4MB upload limit is on compressed bytes; a tiny .docx can expand to gigabytes.
// Declared sizes in a ZIP can lie, so each entry is actually inflated here, with
// zlib's maxOutputLength stopping as soon as a limit is crossed.
import { inflateRawSync } from "node:zlib";

export const DOCX_MAX_TOTAL_BYTES = 20 * 1024 * 1024;
// mammoth needs ~1.2GB of memory for 10MB of document XML (measured), and a Vercel
// function has ~2GB, so the main document gets a tighter limit than the archive.
export const DOCX_MAX_DOCUMENT_XML_BYTES = 10 * 1024 * 1024;
const MAX_ENTRIES = 2000;

export type DocxCheck = "ok" | "too-large" | "corrupt";

export function checkDocxArchive(bytes: Uint8Array): DocxCheck {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const u16 = (at: number) => view.getUint16(at, true);
  const u32 = (at: number) => view.getUint32(at, true);

  try {
    // End-of-central-directory record: last 22 bytes plus an optional comment of up to 64KB.
    let eocd = -1;
    for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 0xffff); i--) {
      if (u32(i) === 0x06054b50) {
        eocd = i;
        break;
      }
    }
    if (eocd < 0) return "corrupt";

    const entries = u16(eocd + 10);
    const centralDirectory = u32(eocd + 16);
    if (entries > MAX_ENTRIES || entries === 0xffff || centralDirectory === 0xffffffff) return "too-large"; // ZIP64 or absurd

    let total = 0;
    let p = centralDirectory;
    for (let n = 0; n < entries; n++) {
      if (u32(p) !== 0x02014b50) return "corrupt";
      const method = u16(p + 10);
      const compressedSize = u32(p + 20);
      const nameLength = u16(p + 28);
      const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLength));
      const localHeader = u32(p + 42);
      p += 46 + nameLength + u16(p + 30) + u16(p + 32);

      if (u32(localHeader) !== 0x04034b50) return "corrupt";
      const dataStart = localHeader + 30 + u16(localHeader + 26) + u16(localHeader + 28);
      if (dataStart + compressedSize > bytes.length) return "corrupt";
      const data = bytes.subarray(dataStart, dataStart + compressedSize);

      const budget = Math.min(
        DOCX_MAX_TOTAL_BYTES - total,
        name === "word/document.xml" ? DOCX_MAX_DOCUMENT_XML_BYTES : Infinity,
      );
      let size: number;
      if (method === 0) size = compressedSize; // stored
      else if (method === 8) {
        try {
          size = inflateRawSync(data, { maxOutputLength: budget + 1 }).length;
        } catch (err) {
          if ((err as NodeJS.ErrnoException).code === "ERR_BUFFER_TOO_LARGE") return "too-large";
          return "corrupt";
        }
      } else return "corrupt"; // Word only uses stored and deflate

      if (size > budget) return "too-large";
      total += size;
    }
    return "ok";
  } catch {
    return "corrupt"; // a read past the end of the buffer means a malformed archive
  }
}
