// Dragon · crypto.js
// Client-side AES-256-GCM encryption + chunking, using the native WebCrypto API (no dependencies).
// Flow: file -> encrypt (AES-GCM) -> split into chunks -> hash each chunk (CID placeholder)
//       -> hand chunks to p2p.js (IPFS / libp2p / WebRTC) for distributed storage.
// The key never leaves the browser. Wire it to a passphrase (PBKDF2) or a wallet-derived key as needed.
const te = new TextEncoder(), td = new TextDecoder();
export const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');

export const Vault = {
  genKey: () => crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt']),

  async fingerprint(key) { return hex(await crypto.subtle.digest('SHA-256', await crypto.subtle.exportKey('raw', key))).slice(0, 16); },

  // Encrypt a string or ArrayBuffer. A fresh random 96-bit IV is created per call (never reuse an IV with the same key).
  async encrypt(key, data) {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const buf = typeof data === 'string' ? te.encode(data) : data;
    return { iv, ct: await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, buf) };
  },
  decrypt: (key, { iv, ct }) => crypto.subtle.decrypt({ name: 'AES-GCM', iv }, key, ct),
  text: buf => td.decode(buf),

  // Split bytes into fixed-size chunks (256 KiB, the common IPFS block size).
  chunk(buf, size = 262144) { const out = []; for (let i = 0; i < buf.byteLength; i += size) out.push(buf.slice(i, i + size)); return out; },

  // Placeholder content ID: SHA-256 hash. Swap for a real IPFS CID (multiformats) when integrating IPFS.
  async cid(buf) { return 'bafy' + hex(await crypto.subtle.digest('SHA-256', buf)).slice(0, 40); },

  // Encrypt a File and return a record: metadata + encrypted chunks ready to replicate to peers.
  async storeFile(file, key, chunkSize) {
    const plain = await file.arrayBuffer();
    const chunks = [];
    for (const part of this.chunk(plain, chunkSize)) {
      const { iv, ct } = await this.encrypt(key, part);   // each chunk has its own IV
      chunks.push({ iv, ct, cid: await this.cid(ct) });
    }
    return { name: file.name, size: file.size, type: file.type, chunks, cid: await this.cid(plain) };
  },

  // Reassemble and decrypt a stored record back to a Blob.
  async readFile(rec, key) {
    const parts = [];
    for (const c of rec.chunks) parts.push(await this.decrypt(key, c));
    return new Blob(parts, { type: rec.type });
  }
};
