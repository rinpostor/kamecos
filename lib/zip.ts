/**
 * Dependency-free ZIP writer (store method, no compression).
 * Uses CRC32 for file integrity.
 * Based on the ZIP specification (RFC 1950/1951 simplified for store-only).
 */

const CRC32_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let j = 0; j < 8; j++) {
      c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c >>> 0;
  }
  return table;
})();

export function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < data.length; i++) {
    crc = (crc >>> 8) ^ CRC32_TABLE[(crc ^ data[i]) & 0xff];
  }
  return (crc ^ 0xffffffff) >>> 0;
}

export function writeUint32LE(view: DataView, offset: number, value: number): void {
  view.setUint32(offset, value, true);
}

export function writeUint16LE(view: DataView, offset: number, value: number): void {
  view.setUint16(offset, value, true);
}

export interface ZipFileEntry {
  name: string;
  data: Uint8Array;
  lastModified?: Date;
}

interface StoredFile {
  nameBytes: Uint8Array;
  data: Uint8Array;
  crc: number;
  dosTime: number;
  dosDate: number;
  localOffset: number;
}

/**
 * DOS date/time pair used by the ZIP local header and central directory.
 * Years before 1980 are clamped because the format cannot represent them.
 */
function dosDateTime(date: Date): { dosTime: number; dosDate: number } {
  const year = Math.max(date.getFullYear(), 1980);
  const dosTime = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  const dosDate = ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  return { dosTime, dosDate };
}

export class ZipWriter {
  private files: StoredFile[] = [];

  add(name: string, data: Uint8Array | string, lastModified?: Date): void {
    const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data;
    const { dosTime, dosDate } = dosDateTime(lastModified ?? new Date());

    this.files.push({
      nameBytes: new TextEncoder().encode(name),
      data: bytes,
      crc: crc32(bytes),
      dosTime,
      dosDate,
      localOffset: 0,
    });
  }

  async generateAsync(): Promise<Uint8Array> {
    const localParts: Uint8Array[] = [];
    let offset = 0;

    for (const file of this.files) {
      file.localOffset = offset;

      const header = new Uint8Array(30 + file.nameBytes.length);
      const view = new DataView(header.buffer);
      writeUint32LE(view, 0, 0x04034b50);
      writeUint16LE(view, 4, 20);
      writeUint16LE(view, 6, 0x0800);
      writeUint16LE(view, 8, 0);
      writeUint16LE(view, 10, file.dosTime);
      writeUint16LE(view, 12, file.dosDate);
      writeUint32LE(view, 14, file.crc);
      writeUint32LE(view, 18, file.data.length);
      writeUint32LE(view, 22, file.data.length);
      writeUint16LE(view, 26, file.nameBytes.length);
      writeUint16LE(view, 28, 0);
      header.set(file.nameBytes, 30);

      localParts.push(header, file.data);
      offset += header.length + file.data.length;
    }

    const centralStart = offset;
    const centralParts: Uint8Array[] = [];

    for (const file of this.files) {
      const header = new Uint8Array(46 + file.nameBytes.length);
      const view = new DataView(header.buffer);
      writeUint32LE(view, 0, 0x02014b50);
      writeUint16LE(view, 4, 20);
      writeUint16LE(view, 6, 20);
      writeUint16LE(view, 8, 0x0800);
      writeUint16LE(view, 10, 0);
      writeUint16LE(view, 12, file.dosTime);
      writeUint16LE(view, 14, file.dosDate);
      writeUint32LE(view, 16, file.crc);
      writeUint32LE(view, 20, file.data.length);
      writeUint32LE(view, 24, file.data.length);
      writeUint16LE(view, 28, file.nameBytes.length);
      writeUint16LE(view, 30, 0);
      writeUint16LE(view, 32, 0);
      writeUint16LE(view, 34, 0);
      writeUint16LE(view, 36, 0);
      writeUint32LE(view, 38, 0);
      writeUint32LE(view, 42, file.localOffset);
      header.set(file.nameBytes, 46);

      centralParts.push(header);
    }

    const centralSize = centralParts.reduce((sum, part) => sum + part.length, 0);

    const endRecord = new Uint8Array(22);
    const endView = new DataView(endRecord.buffer);
    writeUint32LE(endView, 0, 0x06054b50);
    writeUint16LE(endView, 4, 0);
    writeUint16LE(endView, 6, 0);
    writeUint16LE(endView, 8, this.files.length);
    writeUint16LE(endView, 10, this.files.length);
    writeUint32LE(endView, 12, centralSize);
    writeUint32LE(endView, 16, centralStart);
    writeUint16LE(endView, 20, 0);

    const zip = new Uint8Array(centralStart + centralSize + endRecord.length);
    let position = 0;
    for (const part of localParts) {
      zip.set(part, position);
      position += part.length;
    }
    for (const part of centralParts) {
      zip.set(part, position);
      position += part.length;
    }
    zip.set(endRecord, position);

    return zip;
  }

  async generateBlob(): Promise<Blob> {
    const data = await this.generateAsync();
    return new Blob([new Uint8Array(data)], { type: "application/zip" });
  }
}
