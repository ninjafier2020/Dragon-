// Dragon · p2p.js
// Network layer. Ships with a SIMULATED transport so the UI works instantly on GitHub Pages.
// Replace the marked HOOKS with real transports without touching app.js:
//   WebRTC  -> RTCPeerConnection + RTCDataChannel; exchange SDP offers/answers through a signaling channel
//              (a public WebSocket relay, a libp2p pubsub topic, or manual QR/copy-paste).
//   libp2p  -> createLibp2p({ transports: [webRTC(), webSockets()], services: { pubsub: gossipsub() } })
//              publish posts on a GossipSub topic such as "dragon/global-feed".
//   IPFS    -> helia / ipfs-http-client: put each encrypted chunk, keep the returned CID, pin on peers.
// Events: 'peers' (list changed), 'message' ({from, text}), 'post' (incoming feed post).
const SEED = [
  ['Atlas-7', 'Cairo', 52, 38, 'WebRTC'], ['Nyx.node', 'Berlin', 31, 22, 'libp2p'], ['Kite', 'Tokyo', 78, 42, 'WebRTC'],
  ['Orion-3', 'São Paulo', 71, 65, 'IPFS'], ['Vega', 'Toronto', 37, 25, 'libp2p'], ['Sable', 'Nairobi', 55, 56, 'WebRTC'],
  ['Pike', 'Sydney', 90, 79, 'IPFS'], ['Lumen', 'Mumbai', 70, 40, 'libp2p']
];
const REPLIES = ['Chunks received, verifying hashes.', 'Route is stable on my side.', 'Replicating your shard now.', 'Got it. Key exchange complete.'];

export class Mesh extends EventTarget {
  constructor() { super(); this.peers = []; this.transport = 'simulated'; }

  start() {
    this.peers = SEED.map(([name, city, x, y, via], i) => ({ id: '12D3Koo' + (i + 1) + 'x' + Math.random().toString(36).slice(2, 7), name, city, x: x * 2, y, via, ping: 30 + i * 18, online: i !== 6 }));
    this.#emit('peers');
    setInterval(() => { this.peers.forEach(p => p.ping = Math.max(12, p.ping + Math.round((Math.random() - .5) * 14))); this.#emit('peers'); }, 4000);
  }

  // HOOK: open a direct connection (WebRTC offer/answer via signaling).
  async connect(id) {
    const p = this.peers.find(p => p.id === id); if (!p) return;
    await new Promise(r => setTimeout(r, 600));
    p.online = true; p.via = 'WebRTC'; this.#emit('peers'); return p;
  }

  // HOOK: broadcast a post/metadata on a pubsub topic (libp2p GossipSub).
  async publish(topic, payload) { return { topic, size: JSON.stringify(payload).length, peers: this.online().length }; }

  // HOOK: store one encrypted chunk (IPFS add + pin, or send over RTCDataChannel). Returns replica count.
  async putChunk(cid, chunk) { return Math.min(3, this.online().length); }

  // HOOK: send an already-encrypted message to a peer. The simulator answers after a short delay.
  async send(peerId, text) {
    const p = this.peers.find(p => p.id === peerId);
    setTimeout(() => this.dispatchEvent(new CustomEvent('message', { detail: { from: peerId, text: REPLIES[Math.random() * REPLIES.length | 0] } })), 1200 + Math.random() * 1500);
    return p;
  }

  online() { return this.peers.filter(p => p.online); }
  #emit(t) { this.dispatchEvent(new Event(t)); }
}
