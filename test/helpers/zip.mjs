import { crc32, deflateRawSync } from 'node:zlib';

export function zipFile(entries, archiveName = 'Takeout.zip') {
  const body = [];
  const directory = [];
  let offset = 0;
  for (const [filename, value, { method = 8, flags = 0, expanded, checksum } = {}] of entries) {
    const name = Buffer.from(filename);
    const input = Buffer.from(value);
    const compressed = method === 8 ? deflateRawSync(input) : input;
    const header = Buffer.alloc(30);
    header.writeUInt32LE(0x04034b50, 0);
    header.writeUInt16LE(flags, 6);
    header.writeUInt16LE(method, 8);
    header.writeUInt32LE(checksum ?? crc32(input), 14);
    header.writeUInt32LE(compressed.length, 18);
    header.writeUInt32LE(expanded ?? input.length, 22);
    header.writeUInt16LE(name.length, 26);
    body.push(header, name, compressed);

    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    header.copy(central, 8, 6, 28);
    central.writeUInt32LE(offset, 42);
    directory.push(central, name);
    offset += header.length + name.length + compressed.length;
  }
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.reduce((length, part) => length + part.length, 0), 12);
  end.writeUInt32LE(offset, 16);
  return new File([...body, ...directory, end], archiveName);
}
