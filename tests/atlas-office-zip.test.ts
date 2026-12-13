import assert from 'node:assert/strict';
import { test } from 'node:test';
import { deflateRawSync } from 'node:zlib';
import { openAtlasOfficeZip } from '../src/lib/atlas/officeZip.ts';
// Minimal single-entry ZIP fixture with CRC; can exercise the browser's native deflate stream in Node.
function zip(name: string, xml: string, method = 8, sizeOverride?: number, crcOverride?: number) {
  const n = Buffer.from(name), raw = Buffer.from(xml), compressed = method === 8 ? deflateRawSync(raw) : raw;
  let crc = -1; for (const byte of raw) { crc ^= byte; for (let k=0;k<8;k++) crc=(crc>>>1)^(0xedb88320&-(crc&1)); }
  crc = crcOverride ?? ((crc ^ -1) >>> 0);
  const size = sizeOverride ?? raw.length;
  const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50,0); local.writeUInt16LE(20,4);local.writeUInt16LE(method,8);local.writeUInt32LE(crc,14);local.writeUInt32LE(compressed.length,18);local.writeUInt32LE(size,22);local.writeUInt16LE(n.length,26);
  const central = Buffer.alloc(46);central.writeUInt32LE(0x02014b50,0);central.writeUInt16LE(20,4);central.writeUInt16LE(20,6);central.writeUInt16LE(method,10);central.writeUInt32LE(crc,16);central.writeUInt32LE(compressed.length,20);central.writeUInt32LE(size,24);central.writeUInt16LE(n.length,28);
  const end = Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(1,8);end.writeUInt16LE(1,10);end.writeUInt32LE(central.length+n.length,12);end.writeUInt32LE(local.length+n.length+compressed.length,16);
  const bytes=Buffer.concat([local,n,compressed,central,n,end]);return Uint8Array.from(bytes).buffer;
}
const name='word/document.xml', xml='<document><p>Habari Kenya</p></document>';
test('reads stored and deflated XML with CRC verification', async () => {
  for(const method of [0,8]) { const reader=openAtlasOfficeZip(zip(name,xml,method));assert.equal(reader.has(name),true);assert.equal(await reader.readXml(name),xml);await assert.rejects(reader.readXml(name)); }
});
test('rejects traversal names and damaged ZIP structure', () => {
  assert.throws(()=>openAtlasOfficeZip(zip('../evil.xml',xml)));
  assert.throws(()=>openAtlasOfficeZip(zip(name,xml).slice(0,-1)));
});
test('rejects declared oversized XML and forged small sizes during decompression', async () => {
  await assert.rejects(openAtlasOfficeZip(zip(name,xml,8,2097153)).readXml(name));
  await assert.rejects(openAtlasOfficeZip(zip(name,xml,8,1)).readXml(name));
});
test('rejects wrong CRC, unsupported methods, missing files and XML entities', async () => {
  await assert.rejects(openAtlasOfficeZip(zip(name,xml,8,undefined,0)).readXml(name));
  await assert.rejects(openAtlasOfficeZip(zip(name,xml,9)).readXml(name));
  await assert.rejects(openAtlasOfficeZip(zip(name,xml)).readXml('missing.xml'));
  await assert.rejects(openAtlasOfficeZip(zip(name,'<!DOCTYPE x [<!ENTITY y "evil">]><x>&y;</x>')).readXml(name));
});
