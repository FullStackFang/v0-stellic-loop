// @vitest-environment node
import { expect, it } from 'vitest';
import { crc32 } from 'node:zlib';
import { zip } from '../kit/zip';

// A kit's zip must open anywhere: check its records by the format's own numbers.
it('writes a stored zip whose directory names every file with its size and checksum', () => {
  const files = [{ name: 'copy.txt', data: Buffer.from('caption') }, { name: '01-post/post-1080x1080.png', data: Buffer.from([1, 2, 3, 4]) }], made = zip(files);
  expect(made.readUInt32LE(0)).toBe(0x04034b50);
  const end = made.length - 22;
  expect([made.readUInt32LE(end), made.readUInt16LE(end + 10)]).toEqual([0x06054b50, 2]);
  let at = made.readUInt32LE(end + 16);
  for (const file of files) {
    expect(made.readUInt32LE(at)).toBe(0x02014b50);
    const nameLength = made.readUInt16LE(at + 28), offset = made.readUInt32LE(at + 42);
    expect(made.subarray(at + 46, at + 46 + nameLength).toString()).toBe(file.name);
    expect([made.readUInt32LE(at + 16), made.readUInt32LE(at + 24)]).toEqual([crc32(file.data), file.data.length]);
    expect(made.subarray(offset + 30 + nameLength, offset + 30 + nameLength + file.data.length).equals(file.data)).toBe(true);
    at += 46 + nameLength;
  }
});
