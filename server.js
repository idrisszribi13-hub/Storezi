const WebSocket = require('ws');
const PORT = process.env.PORT || 10000;
const wss = new WebSocket.Server({ port: PORT });
const rooms = new Map(); // roomId -> Set<ws>

console.log(`Signaling server listening on port ${PORT}`);

wss.on('connection', (ws) => {
  ws.isAlive = true;
  ws.on('pong', () => { ws.isAlive = true; });

  ws.on('message', (data) => {
    let msg;
    try {
      msg = JSON.parse(data.toString());
    } catch (e) {
      return;
    }
    if (!msg || typeof msg.type !== 'string') return;

    if (msg.type === 'join') {
      if (typeof msg.roomId !== 'string' || msg.roomId.length === 0 || msg.roomId.length > 64) {
        return;
      }

      if (!rooms.has(msg.roomId)) rooms.set(msg.roomId, new Set());
      const peers = rooms.get(msg.roomId);

      // احذف الاتصالات الميتة
      for (const peer of [...peers]) {
        if (peer.readyState !== WebSocket.OPEN) {
          peers.delete(peer);
        }
      }

      // تجاهل انضمام متكرر
      if (peers.has(ws)) return;

      // الغرفة ممتلئة
      if (peers.size >= 2) {
        ws.send(JSON.stringify({ type: 'room-full' }));
        ws.close();
        return;
      }

      // peerId فريد (0 أو 1) — يعتمد على المستخدم حالياً وليس على الحجم
      const usedIds = new Set([...peers].map((p) => p.peerId));
      ws.peerId = usedIds.has(0) ? 1 : 0;
      ws.roomId = msg.roomId;

      const hasPeer = peers.size > 0;

      // أبلغ المنضم الجديد أولاً
      ws.send(JSON.stringify({
        type: 'welcome',
        peerId: ws.peerId,
        hasPeer,
      }));

      // ثم أبلغ القرناء الحاليين أن قريناً انضم
      for (const peer of peers) {
        if (peer.readyState === WebSocket.OPEN) {
          peer.send(JSON.stringify({ type: 'peer-joined' }));
        }
      }

      peers.add(ws);
      console.log(
        `Peer joined: room=${ws.roomId}, id=${ws.peerId}, total=${peers.size}, hasPeer=${hasPeer}`,
      );

      broadcastRoomStatus(msg.roomId);
      return;
    }

    if (!ws.roomId) return;
    broadcast(ws.roomId, msg, ws);
  });

  ws.on('close', () => {
    if (ws.roomId && rooms.has(ws.roomId)) {
      const peers = rooms.get(ws.roomId);
      peers.delete(ws);
      console.log(`Peer left: room=${ws.roomId}, id=${ws.peerId}, total=${peers.size}`);

      // أبلغ المتبقي أن الطرف الآخر غادر
      for (const peer of peers) {
        if (peer.readyState === WebSocket.OPEN) {
          peer.send(JSON.stringify({ type: 'peer-left' }));
        }
      }

      if (peers.size === 0) {
        rooms.delete(ws.roomId);
      } else {
        broadcastRoomStatus(ws.roomId);
      }
    }
  });

  ws.on('error', (err) => {
    console.error('WS error:', err.message);
  });
});

// Heartbeat لمنع اتصالات ميتة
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
  for (const peer of [...peers]) {
    if (peer.readyState !== WebSocket.OPEN) peers.delete(peer);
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
