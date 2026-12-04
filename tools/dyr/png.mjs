/** Skriv et RGBA-billede som PNG med nodes egen zlib (ingen pakker). */
import { crc32, deflateSync } from 'node:zlib';

function stykke(type, data) {
  const ud = Buffer.alloc(12 + data.length);
  ud.writeUInt32BE(data.length, 0);
  ud.write(type, 4, 'latin1');
  data.copy(ud, 8);
  ud.writeUInt32BE(crc32(ud.subarray(4, 8 + data.length)), 8 + data.length);
  return ud;
}

export function png(rgba, w, h) {
  const raa = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) Buffer.from(rgba.buffer, rgba.byteOffset + y * w * 4, w * 4).copy(raa, y * (w * 4 + 1) + 1);
  const hoved = Buffer.alloc(13);
  hoved.writeUInt32BE(w, 0);
  hoved.writeUInt32BE(h, 4);
  hoved[8] = 8;
  hoved[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    stykke('IHDR', hoved),
    stykke('IDAT', deflateSync(raa, { level: 9 })),
    stykke('IEND', Buffer.alloc(0)),
  ]);
}
