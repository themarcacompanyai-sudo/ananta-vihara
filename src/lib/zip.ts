/** A small reader for ZIP archives and .xlsx sheets, using the browser's own decompression. */

const MAX_FILES = 2000;
const MAX_ENTRY = 40 * 1024 * 1024;

export interface ZipEntry {
  name: string;
  bytes: () => Promise<Uint8Array<ArrayBuffer>>;
}

export function readZip(buffer: ArrayBuffer): ZipEntry[] {
  const view = new DataView(buffer);
  let end = buffer.byteLength - 22;
  while (end >= 0 && view.getUint32(end, true) !== 0x06054b50) end--;
  if (end < 0) throw new Error("Not a ZIP file");
  const count = view.getUint16(end + 10, true);
  if (count > MAX_FILES) throw new Error("Too many files in the ZIP");
  let at = view.getUint32(end + 16, true);
  const out: ZipEntry[] = [];
  for (let i = 0; i < count; i++) {
    if (view.getUint32(at, true) !== 0x02014b50) throw new Error("Damaged ZIP file");
    const method = view.getUint16(at + 10, true);
    const packed = view.getUint32(at + 20, true);
    const size = view.getUint32(at + 24, true);
    const [nameLen, extraLen, commentLen] = [view.getUint16(at + 28, true), view.getUint16(at + 30, true), view.getUint16(at + 32, true)];
    const local = view.getUint32(at + 42, true);
    const name = new TextDecoder().decode(new Uint8Array(buffer, at + 46, nameLen));
    at += 46 + nameLen + extraLen + commentLen;
    if (name.endsWith("/")) continue;
    out.push({
      name,
      bytes: async () => {
        if (size > MAX_ENTRY) throw new Error(`${name} is too large`);
        const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
        const raw = new Uint8Array(buffer, start, packed).slice();
        if (method === 0) return raw;
        if (method !== 8) throw new Error("Unsupported ZIP compression");
        const stream = new Blob([raw]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
        return new Uint8Array(await new Response(stream).arrayBuffer());
      },
    });
  }
  return out;
}

const decode = (s: string) =>
  s.replace(/&(lt|gt|quot|apos|amp|#x?[0-9a-f]+);/gi, (m, e: string) => {
    const named: Record<string, string> = { lt: "<", gt: ">", quot: '"', apos: "'", amp: "&" };
    if (named[e]) return named[e];
    const n = e[1]?.toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
    return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
  });
const texts = (xml: string) => [...xml.replace(/<rPh[\s\S]*?<\/rPh>/g, "").matchAll(/<t(?:\s[^>]*)?>([\s\S]*?)<\/t>/g)].map((m) => decode(m[1])).join("");

/** The first sheet as rows of text. Dates stay as Excel's day numbers. */
export async function readXlsx(buffer: ArrayBuffer): Promise<string[][]> {
  const files = new Map(readZip(buffer).map((f) => [f.name, f]));
  const text = async (name: string) => (files.has(name) ? new TextDecoder().decode(await files.get(name)!.bytes()) : "");
  const book = await text("xl/workbook.xml");
  const rels = await text("xl/_rels/workbook.xml.rels");
  const first = book.match(/<sheet\s[^>]*?r:id="([^"]+)"/)?.[1];
  const rel = [...rels.matchAll(/<Relationship\s[^>]*>/g)].map((m) => m[0]).find((r) => first && r.includes(`Id="${first}"`));
  const target = rel?.match(/Target="([^"]+)"/)?.[1] ?? "worksheets/sheet1.xml";
  const sheet = await text(target.startsWith("/") ? target.slice(1) : `xl/${target}`);
  if (!sheet) throw new Error("No sheet found");
  const shared = [...(await text("xl/sharedStrings.xml")).matchAll(/<si>([\s\S]*?)<\/si>|<si\/>/g)].map((m) => texts(m[1] ?? ""));
  const rows: string[][] = [];
  for (const r of sheet.matchAll(/<row[\s>][\s\S]*?<\/row>/g)) {
    const row: string[] = [];
    for (const c of r[0].matchAll(/<c\s([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const letters = c[1].match(/\br="([A-Z]+)/)?.[1];
      const col = letters ? [...letters].reduce((n, l) => n * 26 + l.charCodeAt(0) - 64, 0) - 1 : row.length;
      if (col > 200) continue;
      const type = c[1].match(/\bt="(\w+)"/)?.[1];
      const v = c[2]?.match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? "";
      while (row.length < col) row.push("");
      row[col] = type === "s" ? (shared[Number(v)] ?? "") : type === "inlineStr" ? texts(c[2] ?? "") : decode(v);
    }
    rows.push(row);
  }
  return rows.filter((r) => r.some((x) => x?.trim()));
}
