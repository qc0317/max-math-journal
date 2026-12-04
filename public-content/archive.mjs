import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'node:crypto';
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';

const [mode, source, target, keyFile] = process.argv.slice(2);
if (!['seal', 'restore'].includes(mode) || !source || !target || !keyFile) {
  throw new Error('Usage: node archive.mjs seal|restore <source> <new-target-directory> <external-key-file>');
}

const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const manifestBytes = await readFile(join(source, 'MANIFEST.json'));
const manifest = JSON.parse(manifestBytes);
if (manifest.format !== 'shiji-versioned-public-content-v1' ||
    !manifest.parts.length ||
    manifest.parts.some((part, index) => part.file !== 'public.tar.gz.part' + String(index + 1).padStart(2, '0'))) {
  throw new Error('Unsupported manifest or part path');
}

const manifestSha = hash(manifestBytes);
let key;
if (mode === 'seal') {
  key = randomBytes(32);
  await writeFile(keyFile, key, { flag: 'wx', mode: 0o600 });
} else {
  key = await readFile(keyFile);
  if (key.length !== 32) throw new Error('Expected a 32-byte archive key');
}
await mkdir(target, { mode: 0o700 });

const algorithm = 'aes-256-gcm';
const envelopeFile = 'ENVELOPE.json';
const envelope = mode === 'seal'
  ? { format: 'shiji-aes256-gcm-parts-v1', manifest_sha256: manifestSha, parts: [] }
  : JSON.parse(await readFile(join(source, envelopeFile), 'utf8'));
if (envelope.format !== 'shiji-aes256-gcm-parts-v1' || envelope.manifest_sha256 !== manifestSha ||
    (mode === 'restore' && envelope.parts.length !== manifest.parts.length)) {
  throw new Error('Envelope does not match manifest');
}

const archiveHash = createHash('sha256');
for (const [index, part] of manifest.parts.entries()) {
  const cipherFile = part.file + '.bin';
  const aad = Buffer.from(envelope.format + '\n' + manifestSha + '\n' + part.file);
  let plaintext;
  let sealed;
  if (mode === 'seal') {
    plaintext = await readFile(join(source, part.file));
    const nonce = randomBytes(12);
    const cipher = createCipheriv(algorithm, key, nonce);
    cipher.setAAD(aad);
    const ciphertext = Buffer.concat([cipher.update(plaintext), cipher.final()]);
    sealed = Buffer.concat([nonce, cipher.getAuthTag(), ciphertext]);
    envelope.parts.push({ file: cipherFile, bytes: sealed.length, sha256: hash(sealed) });
  } else {
    const record = envelope.parts[index];
    sealed = await readFile(join(source, cipherFile));
    if (record.file !== cipherFile || sealed.length !== record.bytes || hash(sealed) !== record.sha256) {
      throw new Error('Ciphertext does not match envelope');
    }
    const decipher = createDecipheriv(algorithm, key, sealed.subarray(0, 12));
    decipher.setAAD(aad);
    decipher.setAuthTag(sealed.subarray(12, 28));
    plaintext = Buffer.concat([decipher.update(sealed.subarray(28)), decipher.final()]);
  }
  if (plaintext.length !== part.bytes || hash(plaintext) !== part.sha256) throw new Error('Archive part is damaged');
  archiveHash.update(plaintext);
  await writeFile(join(target, mode === 'seal' ? cipherFile : part.file), mode === 'seal' ? sealed : plaintext, { flag: 'wx' });
}
if (archiveHash.digest('hex') !== manifest.archive_sha256) throw new Error('Archive digest mismatch');
await copyFile(join(source, 'MANIFEST.json'), join(target, 'MANIFEST.json'));
if (mode === 'seal') await writeFile(join(target, envelopeFile), JSON.stringify(envelope, null, 2) + '\n', { flag: 'wx' });
console.log(JSON.stringify({ mode, parts: manifest.parts.length, archive_sha256: manifest.archive_sha256 }));
