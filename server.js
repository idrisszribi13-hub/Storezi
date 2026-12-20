const WebSocket = require('ws');
const PORT = process.env.PORT || 10000;
const wss = new WebSocket.Server({ port: PORT });
const rooms = new Map(); // roomId -> Set<ws>

console.log(`Signaling server listening on port ${PORT}`);

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });

  ws.on('message', (data) => {
    try {
      const msg = JSON.parse(data);
      if (!msg || typeof msg.type !== 'string') return;

      if (msg.type === 'join') {
        if (typeof msg.roomId !== 'string' || msg.roomId.length > 64) return;
        if (!rooms.has(msg.roomId)) rooms.set(msg.roomId, new Set());
        const peers = rooms.get(msg.roomId);

        // Clean up dead sockets first
        for (const peer of peers) {
          if (peer.readyState !== WebSocket.OPEN) {
            peers.delete(peer);
          }
        }

        if (peers.size >= 2) {
          ws.send(JSON.stringify({ type: 'room-full' }));
          ws.close();
          return;
        }

        ws.peerId = peers.size; // 0 or 1
        ws.send(JSON.stringify({ type: 'welcome', peerId: ws.peerId }));

        // Notify existing peers
        for (const peer of peers) {
          if (peer.readyState === WebSocket.OPEN) {
            peer.send(JSON.stringify({ type: 'peer-joined' }));
          }
        }

        peers.add(ws);
        ws.roomId = msg.roomId;
        console.log(`Peer joined room: ${msg.roomId}, peerId: ${ws.peerId}, total: ${peers.size}`);
        broadcastRoomStatus(msg.roomId);
        return;
      }

      if (!ws.roomId) return;
      broadcast(ws.roomId, msg, ws);
    } catch (e) {
      console.error('Error handling message:', e);
    }
  });

  ws.on('close', () => {
    if (ws.roomId && rooms.has(ws.roomId)) {
      rooms.get(ws.roomId).delete(ws);
      console.log(`Peer left room: ${ws.roomId}, total: ${rooms.get(ws.roomId).size}`);
      if (rooms.get(ws.roomId).size === 0) {
        rooms.delete(ws.roomId);
      } else {
        broadcastRoomStatus(ws.roomId);
      }
    }
  });
});

const interval = setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.isAlive) {
      ws.terminate();
      continue;
    }
    ws.isAlive = false;
    ws.ping();
  }
}, 30000);

wss.on('close', () => {
  clearInterval(interval);
});

function broadcastRoomStatus(roomId) {
  const peers = rooms.get(roomId);
  if (!peers) return;
  for (const peer of peers) {
    if (peer.readyState !== WebSocket.OPEN) {
      peers.delete(peer);
    }
  }
  const count = peers.size;
  const payload = JSON.stringify({ type: 'room-status', peerCount: count });
  for (const peer of peers) {
    if (peer.readyState === WebSocket.OPEN) {
      peer.send(payload);
    }
  }
}

function broadcast(roomId, msg, exclude) {
  const peers = rooms.get(roomId);
  if (!peers) return;
  const payload = JSON.stringify(msg);
  for (const peer of peers) {
    if (peer !== exclude && peer.readyState === WebSocket.OPEN) {
      peer.send(payload);
    }
  }
}
