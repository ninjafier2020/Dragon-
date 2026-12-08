// Dragon · app.js — UI, local state and demo data. Talks to crypto.js (AES) and p2p.js (network).
import { Vault } from './crypto.js';
import { Mesh } from './p2p.js';

const $ = (s, r = document) => r.querySelector(s);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const fmt = n => n >= 1e9 ? (n / 1e9).toFixed(1) + ' GB' : n >= 1e6 ? (n / 1e6).toFixed(1) + ' MB' : (n / 1e3 | 0) + ' KB';
const BLOCKED = ['scam', 'free money', 'spam', 'phishing'];   // demo moderation list, edit freely

const mesh = new Mesh();
let key;                                    // session AES key (generated in the browser)
const S = {
  view: 'home', q: '', chat: null, unread: 3, nextId: 100,
  set: { filter: true, rules: true, e2e: true, relay: true },
  files: [
    { id: 1, name: 'research-notes.pdf', size: 4.2e6, chunks: 17, replicas: 3, cid: 'bafy7c2e91a04d55b8e1' },
    { id: 2, name: 'dragon-backup.tar', size: 182e6, chunks: 712, replicas: 3, cid: 'bafy19ab03fe77c2d04a' },
    { id: 3, name: 'node-config.json', size: 12e3, chunks: 1, replicas: 5, cid: 'bafy8d40b1c6e29f7a30' }
  ],
  posts: [
    { id: 1, peer: 'Nyx.node', t: '2m', type: 'text', body: 'Just routed 40 GB of encrypted shards through three relays without a single dropped chunk. #p2p #storage', likes: 42, replies: 6, reshares: 9, route: 'Berlin → Cairo · 3 hops' },
    { id: 2, peer: 'Atlas-7', t: '9m', type: 'code', body: 'Minimal WebRTC data channel handshake for Dragon peers:', code: "const pc = new RTCPeerConnection();\nconst ch = pc.createDataChannel('dragon');\nch.onopen = () => ch.send(await seal(chunk));\nawait pc.setLocalDescription(await pc.createOffer());", likes: 87, replies: 14, reshares: 21, route: 'Cairo → direct' },
    { id: 3, peer: 'Kite', t: '14m', type: 'transfer', body: 'Syncing encrypted archive "dragon-backup.tar" to 3 peers', pct: 64, likes: 12, replies: 1, reshares: 2, route: 'Tokyo → Mumbai · 2 hops' },
    { id: 4, peer: 'Orion-3', t: '31m', type: 'text', body: 'Free money for anyone who clicks this link!! scam-ish stuff goes here to test the content filter.', likes: 0, replies: 0, reshares: 0, route: 'São Paulo → relay', flagged: true },
    { id: 5, peer: 'Vega', t: '1h', type: 'text', body: 'Reminder: guidelines say no harassment, no spam, no illegal content. Node operators can set their own filters in Settings. #community', likes: 120, replies: 8, reshares: 33, route: 'Toronto → Berlin · 2 hops' }
  ],
  topics: [['#libp2p', 12400], ['#ipfs', 9800], ['#webrtc', 7300], ['#encryption', 5100], ['#selfhost', 3900]],
  alerts: ['Peer Atlas-7 connected via WebRTC', 'Shard replication finished: node-config.json', 'Key backup reminder: export your Dragon key'],
  chats: {}
};

/* ---------- views ---------- */
const NAV = [['home', '🏠', 'Home'], ['network', '📡', 'Network Status'], ['files', '🔐', 'My Files'], ['messages', '💬', 'Messages'], ['profile', '👤', 'Profile'], ['settings', '⚙️', 'Settings']];
const match = (...f) => !S.q || f.join(' ').toLowerCase().includes(S.q.toLowerCase());

function nav() {
  $('#nav').innerHTML = NAV.map(([v, i, l]) => `<button data-act="nav" data-v="${v}" ${S.view === v ? 'aria-current="page"' : ''}><span>${i}</span>${l}${v === 'network' ? `<span class="badge ok">${mesh.online().length} peers</span>` : ''}${v === 'messages' && S.unread ? `<span class="badge warn">${S.unread}</span>` : ''}</button>`).join('');
}

const postCard = p => {
  const hide = S.set.filter && p.flagged && !p.shown;
  return `<article class="card post" id="p${p.id}">
  <div class="hd"><span class="av">${esc(p.peer[0])}</span><div><b>${esc(p.peer)}</b><br><small>${p.t} ago</small></div></div>
  ${hide ? `<p class="blur" data-act="reveal" data-id="${p.id}" title="Hidden by your content filter. Click to show">⚠ Hidden by content filter. Click to reveal.</p>`
    : `<p>${esc(p.body).replace(/#\w+/g, m => `<span class="tag">${m}</span>`)}</p>${p.code ? `<pre><code>${esc(p.code)}</code></pre>` : ''}`}
  ${p.type === 'transfer' ? `<div class="bar"><i data-t="${p.id}" style="width:${p.pct}%"></i></div><small class="muted">Encrypted transfer · <span data-pct="${p.id}">${p.pct}</span>% · AES-256-GCM</small>` : ''}
  <div class="acts">
    <button data-act="like" data-id="${p.id}" class="${p.liked ? 'on' : ''}">${p.liked ? '♥' : '♡'} ${p.likes}</button>
    <button data-act="reply" data-id="${p.id}">💬 ${p.replies}</button>
    <button data-act="reshare" data-id="${p.id}" class="${p.rs ? 'on' : ''}">🔁 ${p.reshares}</button>
    <span class="route">⇄ ${esc(p.route)}</span></div></article>`;
};

const views = {
  home: () => { const l = S.posts.filter(p => match(p.body, p.peer, p.code || '')); return `<h1>Global P2P Feed</h1>${l.map(postCard).join('') || '<p class="empty">No posts match your search.</p>'}`; },
  network: () => `<h1>Network Status</h1><div class="card"><p><span class="badge ok">● Connected</span> &nbsp;${mesh.online().length} active peers · transport: <b>${mesh.transport}</b></p></div>
    <div class="card"><table><tr><th>Peer</th><th>City</th><th>Via</th><th>Ping</th><th></th></tr>
    ${mesh.peers.filter(p => match(p.name, p.city, p.id)).map(p => `<tr><td>${esc(p.name)}<br><small class="muted mono">${p.id.slice(0, 12)}…</small></td><td>${p.city}</td><td>${p.via}</td><td>${p.online ? p.ping + ' ms' : '<span class="badge warn">offline</span>'}</td><td><button data-act="connect" data-id="${p.id}">${p.online ? 'Message' : 'Connect'}</button></td></tr>`).join('')}</table></div>`,
  files: () => { const used = S.files.reduce((a, f) => a + f.size * f.replicas, 0);
    return `<h1>My Files</h1><div class="card"><p class="muted">Files are encrypted in your browser, split into chunks, and replicated across peers.</p>
    <div class="bar"><i style="width:${Math.min(100, used / 2e9 * 100)}%"></i></div><small class="muted">${fmt(used)} of 2 GB distributed</small></div>
    ${S.files.filter(f => match(f.name, f.cid)).map(f => `<div class="card"><b>🔒 ${esc(f.name)}</b> <span class="badge">${fmt(f.size)}</span>
    <p class="muted mono">${f.cid}…</p><p class="muted">${f.chunks} chunks · ${f.replicas} replicas · AES-256-GCM</p>
    ${f.rec ? `<div class="acts"><button data-act="dl" data-id="${f.id}">⬇ Decrypt &amp; download</button></div>` : ''}</div>`).join('') || '<p class="empty">No files match.</p>'}
    <p class="muted">Add files with “Create Dragon Post” → Attach file.</p>`; },
  messages: () => { const peers = mesh.online().filter(p => match(p.name, p.city)); S.chat ||= peers[0]?.id; const th = S.chats[S.chat] || [];
    return `<h1>Messages</h1><div class="chat"><div class="card list">${peers.map(p => `<button data-act="chat" data-id="${p.id}" ${p.id === S.chat ? 'aria-current="true"' : ''}>${esc(p.name)}</button>`).join('')}</div>
    <div class="card"><div class="thread" id="thread">${th.map(m => `<div class="msg ${m.me ? 'me' : ''}">${esc(m.text)}<small>${m.me ? '🔒 ' + m.ct : '🔓 decrypted'}</small></div>`).join('') || '<p class="muted">Messages are encrypted with AES-GCM before leaving your browser.</p>'}</div>
    <form class="send" id="sendF"><input id="msgIn" placeholder="Write an encrypted message…" autocomplete="off"><button class="cta sm">Send</button></form></div></div>`; },
  profile: () => `<h1>Profile</h1><div class="card post"><div class="hd"><span class="av">D</span><div><b>Dragon Node</b><br><small class="mono">${S.fp || '…'}</small></div></div>
    <p class="muted">Your identity is a locally generated AES key fingerprint. Swap for a libp2p PeerID or wallet key when integrating.</p>
    <div class="acts"><button data-act="newkey">Generate new key</button></div></div><div class="card"><b>${S.posts.filter(p => p.peer === 'You').length}</b> posts · <b>${S.files.length}</b> files · <b>${mesh.online().length}</b> peers</div>`,
  settings: () => { const T = [['filter', 'Content filtering', 'Hide posts that match the community blocklist.'], ['rules', 'Require guidelines agreement', 'Ask for confirmation before publishing.'], ['e2e', 'End-to-end encrypted messages', 'AES-GCM on every message and file chunk.'], ['relay', 'Relay traffic for others', 'Help peers behind NAT reach each other.']];
    return `<h1>Settings</h1><div class="card">${T.map(([k, t, d]) => `<div class="toggle"><div><b>${t}</b><br><small class="muted">${d}</small></div><button class="sw" role="switch" aria-checked="${S.set[k]}" aria-label="${t}" data-act="toggle" data-k="${k}"></button></div>`).join('')}</div>
    <div class="card"><b>Community guidelines</b><p class="muted">No harassment, spam, scams, or illegal content. Each node chooses what it shows and relays.</p></div>`; }
};

/* ---------- right panel ---------- */
const LAND = [[45, 35, 22, 14], [58, 70, 9, 14], [100, 28, 12, 8], [102, 58, 11, 16], [145, 36, 28, 15], [165, 76, 10, 6]];
function mapSVG() {
  let d = ''; for (let x = 4; x < 200; x += 4) for (let y = 4; y < 100; y += 4) if (LAND.some(([cx, cy, rx, ry]) => ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 < 1)) d += `<circle class="d" cx="${x}" cy="${y}" r="1"/>`;
  const on = mesh.online(), hub = on[0];
  return `<svg class="map" viewBox="0 0 200 100" role="img" aria-label="Active nodes map">${d}${on.slice(1).map(p => `<line x1="${hub.x}" y1="${hub.y}" x2="${p.x}" y2="${p.y}"/>`).join('')}${on.map(p => `<circle class="n p" cx="${p.x}" cy="${p.y}" r="2"/>`).join('')}</svg>`;
}
function right() {
  const used = S.files.reduce((a, f) => a + f.size * f.replicas, 0), pct = Math.min(100, used / 2e9 * 100);
  $('#right').innerHTML = `<section class="card"><h3>Trending P2P Topics</h3>${S.topics.filter(t => match(t[0])).map(([t, n]) => `<div class="topic"><b>${t}</b><span class="muted">${n.toLocaleString()} posts</span></div>`).join('') || '<p class="muted">No topics.</p>'}</section>
  <section class="card"><h3>Active Nodes Map</h3>${mapSVG()}<small class="muted">${mesh.online().length} nodes online</small></section>
  <section class="card"><h3>Storage Usage</h3><div class="bar"><i style="width:${pct}%"></i></div><small class="muted">${fmt(used)} of 2 GB · encrypted &amp; distributed</small></section>`;
}

function render() { nav(); $('#view').innerHTML = views[S.view](); right(); $('#bellN').textContent = S.alerts.length; }

/* ---------- actions ---------- */
const toast = m => { const t = $('#toast'); t.textContent = m; t.classList.add('show'); clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 2200); };
const find = id => S.posts.find(p => p.id == id);

const act = {
  nav: e => { S.view = e.v; if (e.v === 'messages') S.unread = 0; render(); },
  like: e => { const p = find(e.id); p.liked = !p.liked; p.likes += p.liked ? 1 : -1; render(); },
  reshare: e => { const p = find(e.id); p.rs = !p.rs; p.reshares += p.rs ? 1 : -1; render(); toast(p.rs ? 'Reshared to your peers' : 'Reshare removed'); },
  reply: e => { const t = prompt('Reply to ' + find(e.id).peer); if (t) { find(e.id).replies++; render(); toast('Reply sent via ' + mesh.transport + ' transport'); } },
  reveal: e => { find(e.id).shown = true; render(); },
  compose: () => { $('#rulesBox').style.display = S.set.rules ? '' : 'none'; $('#modal').hidden = false; $('#cText').focus(); },
  close: () => $('#modal').hidden = true,
  bell: () => { const a = $('#alerts'); a.innerHTML = S.alerts.map(t => `<p>${esc(t)}</p>`).join('') || '<p class="muted">No alerts</p>'; a.hidden = !a.hidden; },
  toggle: e => { S.set[e.k] = !S.set[e.k]; render(); },
  connect: async e => { const p = mesh.peers.find(p => p.id === e.id); if (!p.online) { toast('Connecting to ' + p.name + '…'); await mesh.connect(p.id); } S.chat = p.id; act.nav({ v: 'messages' }); },
  chat: e => { S.chat = e.id; render(); },
  newkey: async () => { key = await Vault.genKey(); S.fp = await Vault.fingerprint(key); $('#nodeId').textContent = S.fp.slice(0, 8) + '…'; render(); toast('New key generated'); },
  dl: async e => { const f = S.files.find(f => f.id == e.id); const url = URL.createObjectURL(await Vault.readFile(f.rec, f.key)); Object.assign(document.createElement('a'), { href: url, download: f.name }).click(); URL.revokeObjectURL(url); }
};

document.addEventListener('click', e => {
  const el = e.target.closest('[data-act]');
  if (el) { e.preventDefault(); act[el.dataset.act]?.({ ...el.dataset }); }
  else if (!e.target.closest('.bellwrap')) $('#alerts').hidden = true;
  if (e.target.id === 'modal') act.close();
});
document.addEventListener('keydown', e => e.key === 'Escape' && act.close());
$('#q').addEventListener('input', e => { S.q = e.target.value.trim(); render(); });

// Composer: moderation check -> (optional) encrypt + chunk file -> publish metadata
$('#composer').addEventListener('submit', async e => {
  e.preventDefault();
  const text = $('#cText').value.trim(), file = $('#cFile').files[0];
  if (!text && !file) return toast('Write something or attach a file');
  if (S.set.filter && BLOCKED.some(w => text.toLowerCase().includes(w))) return toast('Blocked by community guidelines');
  if (S.set.rules && !$('#cRules').checked) return toast('Please agree to the guidelines');
  const post = { id: S.nextId++, peer: 'You', t: 'now', type: 'text', body: (text + ' ' + $('#cTopic').value).trim(), likes: 0, replies: 0, reshares: 0, route: 'local → ' + mesh.online().length + ' peers' };
  if (file) {
    toast('Encrypting…');
    const rec = await Vault.storeFile(file, key);
    let replicas = 3; for (const c of rec.chunks) replicas = await mesh.putChunk(c.cid, c);   // HOOK: IPFS / WebRTC
    S.files.unshift({ id: S.nextId++, name: rec.name, size: rec.size, chunks: rec.chunks.length, replicas, cid: rec.cid.slice(0, 20), rec, key });
    Object.assign(post, { type: 'transfer', pct: 100, body: post.body + `\n📎 ${rec.name} (${rec.chunks.length} encrypted chunks)` });
  }
  await mesh.publish('dragon/global-feed', { id: post.id });   // HOOK: libp2p GossipSub
  S.posts.unshift(post); S.view = 'home'; e.target.reset(); act.close(); render(); toast('Published');
});

// Messages: encrypt locally, then send via mesh
document.addEventListener('submit', async e => {
  if (e.target.id !== 'sendF') return;
  e.preventDefault(); const inp = $('#msgIn'), text = inp.value.trim(); if (!text) return;
  const { ct } = await Vault.encrypt(key, text);
  (S.chats[S.chat] ||= []).push({ me: true, text, ct: [...new Uint8Array(ct)].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('') + '…' });
  await mesh.send(S.chat, text); render(); $('#msgIn').focus(); const t = $('#thread'); t.scrollTop = t.scrollHeight;
});
mesh.addEventListener('message', e => { (S.chats[e.detail.from] ||= []).push({ text: e.detail.text }); if (S.view === 'messages') render(); else { S.unread++; nav(); } });
mesh.addEventListener('peers', () => { if (!['messages'].includes(S.view) && document.activeElement?.id !== 'q') { nav(); right(); if (S.view === 'network') $('#view').innerHTML = views.network(); } });

// Live transfer progress (updates DOM directly, no re-render)
setInterval(() => S.posts.filter(p => p.type === 'transfer' && p.pct < 100).forEach(p => {
  p.pct = Math.min(100, p.pct + 2); const b = $(`[data-t="${p.id}"]`), n = $(`[data-pct="${p.id}"]`); if (b) b.style.width = p.pct + '%'; if (n) n.textContent = p.pct;
}), 1200);

/* ---------- boot ---------- */
(async () => { key = await Vault.genKey(); S.fp = await Vault.fingerprint(key); $('#nodeId').textContent = S.fp.slice(0, 8) + '…'; mesh.start(); render(); })();
