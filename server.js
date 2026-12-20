const WebSocket = require('ws');
const wss = new WebSocket.Server({ port: 8080 });
const rooms = new Map(); // roomId -> Set<ws>

console.log('Signaling server listening on port 8080');

wss.on('connection', (ws) => {
  ws.on('message', (data) => {
    try {
      const msg = JSON.parse(data);
      if (msg.type === 'join') {
        if (!rooms.has(msg.roomId)) rooms.set(msg.roomId, new Set());
        rooms.get(msg.roomId).add(ws);
        ws.roomId = msg.roomId;
        console.log(`Peer joined room: ${msg.roomId}`);
        broadcast(msg.roomId, { type: 'peer-joined' }, ws);
        return;
      }
      // offer / answer / candidate → re-route to peer in same room
      broadcast(ws.roomId, msg, ws);
    } catch (e) {
      console.error('Error handling message:', e);
    }
  });

  ws.on('close', () => {
    if (ws.roomId && rooms.has(ws.roomId)) {
      rooms.get(ws.roomId).delete(ws);
      console.log(`Peer left room: ${ws.roomId}`);
      broadcast(ws.roomId, { type: 'peer-left' }, ws);
    }
  });
});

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
