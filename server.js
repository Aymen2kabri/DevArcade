import express from 'express';
import { createServer } from 'http';
import { WebSocketServer } from 'ws';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import { createServer as createViteServer } from 'vite';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, 'dist');
const PORT = process.env.PORT || 8080;
const INSTANCE_ID = Math.random().toString(36).substring(7).toUpperCase();

async function startServer() {
  const app = express();
  const server = createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  console.log(`[Server ${INSTANCE_ID}] Starting on port ${PORT}...`);

  // --- GAME STATE ---
  const rooms = new Map();
  const clientData = new WeakMap();

  // Helper: Send the FULL state to EVERYONE in the room. 
  // This prevents "I have state, you don't" issues.
  function broadcastRoomState(roomId) {
      if (!rooms.has(roomId)) return;
      
      const players = [];
      rooms.get(roomId).forEach(ws => {
          const p = clientData.get(ws);
          if (p) players.push(p);
      });

      const message = JSON.stringify({
          type: 'ROOM_STATE',
          payload: { players }
      });

      // Send to ALL clients (Including sender)
      rooms.get(roomId).forEach(client => {
          if (client.readyState === 1) {
              client.send(message);
          }
      });
      
      console.log(`[Room ${roomId}] Broadcast state to ${players.length} players`);
  }

  wss.on('connection', (ws) => {
    ws.isAlive = true;
    ws.on('pong', () => { ws.isAlive = true; });

    ws.send(JSON.stringify({ type: 'SERVER_INFO', payload: { instanceId: INSTANCE_ID } }));

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(raw);

        if (msg.type === 'JOIN_ROOM') {
            const { roomId, player } = msg.payload;
            const pid = player.id;

            // Cleanup old room
            if (ws.roomId && rooms.has(ws.roomId)) {
                rooms.get(ws.roomId).delete(ws);
                if (rooms.get(ws.roomId).size === 0) rooms.delete(ws.roomId);
                else broadcastRoomState(ws.roomId); // Update old room
            }

            ws.roomId = roomId;
            ws.playerId = pid;
            clientData.set(ws, player);

            if (!rooms.has(roomId)) rooms.set(roomId, new Set());
            rooms.get(roomId).add(ws);

            console.log(`[Room ${roomId}] ${player.name} Joined`);
            
            // CRITICAL FIX: Broadcast full state to EVERYONE immediately
            broadcastRoomState(roomId);
        }
        else if (msg.type === 'UPDATE_PLAYER') {
             if (ws.roomId) {
                 const current = clientData.get(ws);
                 if (current) {
                     Object.assign(current, msg.payload);
                     clientData.set(ws, current);
                     // Broadcast state update to everyone
                     broadcastRoomState(ws.roomId);
                 }
             }
        }
        else if (msg.type === 'START_GAME') {
            if (ws.roomId && rooms.has(ws.roomId)) {
                console.log(`[Room ${ws.roomId}] Game Started`);
                const json = JSON.stringify({ type: 'START_GAME', payload: msg.payload });
                rooms.get(ws.roomId).forEach(c => {
                    if (c.readyState === 1) c.send(json);
                });
            }
        }
        else if (msg.type === 'HOST_STATE') {
             // Relay host authoritative state (gameplay)
             if (ws.roomId && rooms.has(ws.roomId)) {
                 const json = JSON.stringify({ type: 'HOST_STATE', payload: msg.payload });
                 rooms.get(ws.roomId).forEach(c => {
                     // Don't echo back to host, only to others
                     if (c !== ws && c.readyState === 1) c.send(json);
                 });
             }
        }

      } catch (e) {
        console.error('WS Error:', e);
      }
    });

    ws.on('close', () => {
      if (ws.roomId && rooms.has(ws.roomId)) {
        rooms.get(ws.roomId).delete(ws);
        if (rooms.get(ws.roomId).size === 0) {
            rooms.delete(ws.roomId);
        } else {
            broadcastRoomState(ws.roomId);
        }
      }
    });
  });

  server.on('upgrade', (request, socket, head) => {
    if (request.url.includes('/ws') || request.url.includes('websocket')) {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
    } else {
        socket.destroy();
    }
  });

  // --- SERVING THE APP ---
  // If dist exists, serve it.
  if (fs.existsSync(DIST_DIR)) {
      console.log('[Server] Mode: PRODUCTION (Serving dist)');
      app.use(express.static(DIST_DIR));
      app.get('*', (req, res) => {
          res.sendFile(path.join(DIST_DIR, 'index.html'));
      });
  } else {
      console.log('[Server] Mode: DEVELOPMENT (Vite Middleware)');
      console.log('[Server] Dist folder not found at:', DIST_DIR);
      
      const vite = await createViteServer({
          server: { middlewareMode: true },
          appType: 'spa',
          root: __dirname,
      });

      app.use(vite.middlewares);
  }

  // Heartbeat
  setInterval(() => {
    wss.clients.forEach((ws) => {
      if (ws.isAlive === false) return ws.terminate();
      ws.isAlive = false;
      ws.ping();
    });
  }, 30000);

  server.listen(PORT, () => {
    console.log(`[Server] Running on http://localhost:${PORT}`);
  });
}

startServer();