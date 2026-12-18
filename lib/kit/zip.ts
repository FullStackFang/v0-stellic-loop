import { crc32 } from 'node:zlib';

// A zip file of whole files, not compressed: a kit's pictures are PNGs, which a zip would not make smaller.
// Enough of the format for any unzipper: a local header and the bytes for each file, then the central directory.

const u16 = (n: number) => { const b = Buffer.alloc(2); b.writeUInt16LE(n); return b; }, u32 = (n: number) => { const b = Buffer.alloc(4); b.writeUInt32LE(n >>> 0); return b; };
export function zip(files: readonly { name: string; data: Uint8Array }[]): Buffer {
  const parts: Buffer[] = [], central: Buffer[] = [];
  let offset = 0;
  for (const file of files) {
    const name = Buffer.from(file.name, 'utf8'), data = Buffer.from(file.data), sum = crc32(data);
    // version 2.0, UTF-8 names (bit 11), stored, no date, crc, sizes twice, name length, no extra
    const shared = Buffer.concat([u16(20), u16(0x0800), u16(0), u16(0), u16(0x21), u32(sum), u32(data.length), u32(data.length), u16(name.length), u16(0)]);
    parts.push(u32(0x04034b50), shared, name, data);
    central.push(Buffer.concat([u32(0x02014b50), u16(20), shared, u16(0), u16(0), u16(0), u32(0), u32(offset), name]));
    offset += 30 + name.length + data.length;
  }
  const directory = Buffer.concat(central);
  return Buffer.concat([...parts, directory, u32(0x06054b50), u16(0), u16(0), u16(files.length), u16(files.length), u32(directory.length), u32(offset), u16(0)]);
}
