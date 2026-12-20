const WebSocket = require('ws');
const PORT = process.env.PORT || 8080;
const wss = new WebSocket.Server({ port: PORT });
const rooms = new Map(); // roomId -> Set<ws>

console.log(`Signaling server listening on port ${PORT}`);

wss.on('connection', (ws) => {
  ws.on('message', (data) => {
    try {
      const msg = JSON.parse(data);
      if (msg.type === 'join') {
        if (!rooms.has(msg.roomId)) rooms.set(msg.roomId, new Set());
        rooms.get(msg.roomId).add(ws);
        ws.roomId = msg.roomId;
        console.log(`Peer joined room: ${msg.roomId}, total: ${rooms.get(msg.roomId).size}`);
        broadcastRoomStatus(msg.roomId);
        return;
      }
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

function broadcastRoomStatus(roomId) {
  const peers = rooms.get(roomId);
  if (!peers) return;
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
