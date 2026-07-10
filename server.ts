/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import express from "express";
import path from "path";
import { createServer } from "http";
import { WebSocketServer, WebSocket } from "ws";
import { createServer as createViteServer } from "vite";

interface PlayerInfo {
  username: string;
  shipId: string;
  isHost: boolean;
  lives: number;
  score: number;
  x: number;
  y: number;
  activePowerups: string[];
  ready: boolean;
}

interface Room {
  code: string;
  mode: 'coop' | 'pvp';
  players: Map<string, PlayerInfo>;
  status: 'lobby' | 'playing' | 'gameover';
  ipAddress?: string;
}

// WebSocket client wrapper to track custom properties
interface CustomWebSocket extends WebSocket {
  username?: string;
  roomCode?: string;
  isAlive?: boolean;
  ipAddress?: string;
}

async function startServer() {
  const app = express();
  const PORT = 3000;
  const httpServer = createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  // Handle HTTP requests upgrade to WebSockets
  httpServer.on('upgrade', (request, socket, head) => {
    if (request.url?.startsWith('/multiplayer')) {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit('connection', ws, request);
      });
    }
  });

  // API Route for health and active rooms check
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", onlinePlayers: wss.clients.size });
  });

  // State managers
  const rooms = new Map<string, Room>();

  // Heartbeat to keep connections alive and detect silent drops
  const interval = setInterval(() => {
    wss.clients.forEach((ws: CustomWebSocket) => {
      if (ws.isAlive === false) {
        return ws.terminate();
      }
      ws.isAlive = false;
      ws.ping();
    });
  }, 30000);

  wss.on('close', () => {
    clearInterval(interval);
  });

  // Send list of online players to everyone who is in the main lobby (not in a room)
  function broadcastOnlinePlayers() {
    const onlineList: string[] = [];
    wss.clients.forEach((client: CustomWebSocket) => {
      if (client.username && !client.roomCode && client.readyState === WebSocket.OPEN) {
        onlineList.push(client.username);
      }
    });

    const payload = JSON.stringify({
      type: "online_players",
      players: onlineList
    });

    wss.clients.forEach((client: CustomWebSocket) => {
      if (client.username && !client.roomCode && client.readyState === WebSocket.OPEN) {
        client.send(payload);
      }
    });
  }

  // Handle WS Connection
  wss.on('connection', (ws: CustomWebSocket, req: any) => {
    ws.isAlive = true;
    
    // Extract client IP address for local network/hotspot auto-discovery
    let ip = "127.0.0.1";
    if (req) {
      const forwarded = req.headers['x-forwarded-for'];
      if (forwarded) {
        ip = (typeof forwarded === 'string' ? forwarded : forwarded[0]).split(',')[0].trim();
      } else if (req.socket) {
        ip = req.socket.remoteAddress || "127.0.0.1";
      }
    }
    ws.ipAddress = ip;

    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('message', (message: string) => {
      try {
        const data = JSON.parse(message);
        const { type } = data;

        if (type === 'auth') {
          ws.username = data.username;
          ws.roomCode = undefined;
          broadcastOnlinePlayers();
          return;
        }

        if (type === 'get_online_players') {
          const onlineList: string[] = [];
          wss.clients.forEach((client: CustomWebSocket) => {
            if (client.username && !client.roomCode && client.username !== ws.username && client.readyState === WebSocket.OPEN) {
              onlineList.push(client.username);
            }
          });
          ws.send(JSON.stringify({
            type: "online_players",
            players: onlineList
          }));
          return;
        }

        if (type === 'create_room') {
          if (!ws.username) return;
          
          // Generate an elegant 5-character alphanumeric room code
          const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
          let code = '';
          for (let i = 0; i < 5; i++) {
            code += chars.charAt(Math.floor(Math.random() * chars.length));
          }

          const mode = data.mode || 'coop';
          const newRoom: Room = {
            code,
            mode,
            players: new Map(),
            status: 'lobby',
            ipAddress: ws.ipAddress
          };

          const hostPlayer: PlayerInfo = {
            username: ws.username,
            shipId: data.shipId || 'neon-cyan',
            isHost: true,
            lives: 3,
            score: 0,
            x: 150,
            y: 500,
            activePowerups: [],
            ready: true
          };

          newRoom.players.set(ws.username, hostPlayer);
          rooms.set(code, newRoom);
          ws.roomCode = code;

          ws.send(JSON.stringify({
            type: 'room_created',
            code,
            mode,
            players: Array.from(newRoom.players.values())
          }));

          broadcastOnlinePlayers();
          return;
        }

        if (type === 'discover_local_rooms') {
          if (!ws.username || !ws.ipAddress) return;
          
          const localLobbies: any[] = [];
          rooms.forEach((room) => {
            if (room.status === 'lobby' && room.ipAddress === ws.ipAddress) {
              const hostPlayer = Array.from(room.players.values()).find(p => p.isHost);
              localLobbies.push({
                code: room.code,
                mode: room.mode,
                hostName: hostPlayer ? hostPlayer.username : 'Inconnu',
                playerCount: room.players.size
              });
            }
          });

          ws.send(JSON.stringify({
            type: 'local_rooms_discovered',
            rooms: localLobbies,
            myIp: ws.ipAddress
          }));
          return;
        }

        if (type === 'join_or_create_local') {
          if (!ws.username || !ws.ipAddress) return;
          
          // Look for an existing local room in lobby state
          let targetRoom: Room | undefined;
          rooms.forEach((room) => {
            if (room.status === 'lobby' && room.ipAddress === ws.ipAddress) {
              targetRoom = room;
            }
          });

          if (targetRoom) {
            // Join this existing local room!
            const room = targetRoom;
            if (room.players.size >= 6) {
              ws.send(JSON.stringify({ type: 'error', message: 'La partie locale sur ce réseau est pleine.' }));
              return;
            }

            const newPlayer: PlayerInfo = {
              username: ws.username,
              shipId: data.shipId || 'neon-cyan',
              isHost: false,
              lives: 3,
              score: 0,
              x: 150,
              y: 500,
              activePowerups: [],
              ready: true
            };

            room.players.set(ws.username, newPlayer);
            ws.roomCode = room.code;

            const playersList = Array.from(room.players.values());
            wss.clients.forEach((client: CustomWebSocket) => {
              if (client.roomCode === room.code && client.readyState === WebSocket.OPEN) {
                client.send(JSON.stringify({
                  type: 'player_joined',
                  players: playersList,
                  newPlayer: ws.username,
                  mode: room.mode
                }));
              }
            });

            ws.send(JSON.stringify({
              type: 'room_created',
              code: room.code,
              mode: room.mode,
              players: playersList,
              isAutoWifi: true
            }));

            broadcastOnlinePlayers();
          } else {
            // Create a new local room!
            const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
            let code = 'LAN-';
            for (let i = 0; i < 4; i++) {
              code += chars.charAt(Math.floor(Math.random() * chars.length));
            }

            const mode = data.mode || 'coop';
            const newRoom: Room = {
              code,
              mode,
              players: new Map(),
              status: 'lobby',
              ipAddress: ws.ipAddress
            };

            const hostPlayer: PlayerInfo = {
              username: ws.username,
              shipId: data.shipId || 'neon-cyan',
              isHost: true,
              lives: 3,
              score: 0,
              x: 150,
              y: 500,
              activePowerups: [],
              ready: true
            };

            newRoom.players.set(ws.username, hostPlayer);
            rooms.set(code, newRoom);
            ws.roomCode = code;

            ws.send(JSON.stringify({
              type: 'room_created',
              code,
              mode,
              players: Array.from(newRoom.players.values()),
              isAutoWifi: true
            }));

            broadcastOnlinePlayers();
          }
          return;
        }

        if (type === 'join_room') {
          if (!ws.username) return;
          const code = String(data.code).toUpperCase().trim();
          const room = rooms.get(code);

          if (!room) {
            ws.send(JSON.stringify({ type: 'error', message: 'La partie demandée n\'existe pas.' }));
            return;
          }

          if (room.status !== 'lobby') {
            ws.send(JSON.stringify({ type: 'error', message: 'La partie a déjà commencé.' }));
            return;
          }

          if (room.players.size >= 6) {
            ws.send(JSON.stringify({ type: 'error', message: 'Cette partie est déjà complète (max 6 joueurs).' }));
            return;
          }

          // Register player
          const newPlayer: PlayerInfo = {
            username: ws.username,
            shipId: data.shipId || 'neon-cyan',
            isHost: false,
            lives: 3,
            score: 0,
            x: 150,
            y: 500,
            activePowerups: [],
            ready: true
          };

          room.players.set(ws.username, newPlayer);
          ws.roomCode = code;

          // Notify room
          const playersList = Array.from(room.players.values());
          wss.clients.forEach((client: CustomWebSocket) => {
            if (client.roomCode === code && client.readyState === WebSocket.OPEN) {
              client.send(JSON.stringify({
                type: 'player_joined',
                players: playersList,
                newPlayer: ws.username,
                mode: room.mode
              }));
            }
          });

          broadcastOnlinePlayers();
          return;
        }

        if (type === 'invite_player') {
          if (!ws.username || !ws.roomCode) return;
          const target = data.targetUsername;
          const room = rooms.get(ws.roomCode);
          if (!room) return;

          wss.clients.forEach((client: CustomWebSocket) => {
            if (client.username === target && !client.roomCode && client.readyState === WebSocket.OPEN) {
              client.send(JSON.stringify({
                type: 'invited',
                host: ws.username,
                code: ws.roomCode,
                mode: room.mode
              }));
            }
          });
          return;
        }

        if (type === 'start_game') {
          if (!ws.roomCode || !ws.username) return;
          const room = rooms.get(ws.roomCode);
          if (!room) return;

          // Only host can start
          const hostPlayer = room.players.get(ws.username);
          if (!hostPlayer || !hostPlayer.isHost) return;

          room.status = 'playing';

          wss.clients.forEach((client: CustomWebSocket) => {
            if (client.roomCode === ws.roomCode && client.readyState === WebSocket.OPEN) {
              client.send(JSON.stringify({
                type: 'game_started',
                mode: room.mode
              }));
            }
          });
          return;
        }

        if (type === 'broadcast_room') {
          if (!ws.roomCode) return;
          // Forward event to all other clients in the same room
          wss.clients.forEach((client: CustomWebSocket) => {
            if (client.roomCode === ws.roomCode && client !== ws && client.readyState === WebSocket.OPEN) {
              client.send(JSON.stringify({
                type: 'room_broadcast',
                from: ws.username,
                payload: data.payload
              }));
            }
          });
          return;
        }

        if (type === 'leave_room') {
          handlePlayerLeaving(ws);
          return;
        }

      } catch (err) {
        console.error("Error processing websocket message", err);
      }
    });

    ws.on('close', () => {
      handlePlayerLeaving(ws);
    });
  });

  function handlePlayerLeaving(ws: CustomWebSocket) {
    const code = ws.roomCode;
    const name = ws.username;
    ws.roomCode = undefined;

    if (code && name) {
      const room = rooms.get(code);
      if (room) {
        room.players.delete(name);

        if (room.players.size === 0) {
          rooms.delete(code);
        } else {
          // If the leaving player was the host, assign a new host
          const currentPlayers = Array.from(room.players.values());
          const hasHost = currentPlayers.some(p => p.isHost);
          if (!hasHost && currentPlayers.length > 0) {
            currentPlayers[0].isHost = true;
            room.players.set(currentPlayers[0].username, currentPlayers[0]);
          }

          // Broadcast leave event
          const updatedPlayersList = Array.from(room.players.values());
          wss.clients.forEach((client: CustomWebSocket) => {
            if (client.roomCode === code && client.readyState === WebSocket.OPEN) {
              client.send(JSON.stringify({
                type: 'player_left',
                username: name,
                players: updatedPlayersList
              }));
            }
          });
        }
      }
    }
    broadcastOnlinePlayers();
  }

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`[SpaceFury Server] running on http://localhost:${PORT}`);
  });
}

startServer();
