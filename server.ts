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

  // Handle HTTP requests upgrade to WebSockets safely
  httpServer.on('upgrade', (request, socket, head) => {
    try {
      const parsedUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
      if (parsedUrl.pathname === '/multiplayer' || parsedUrl.pathname === '/multiplayer/') {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      } else {
        socket.destroy();
      }
    } catch {
      socket.destroy();
    }
  });

  wss.on('error', (err) => {
    console.error('[SpaceFury WSS Error]', err);
  });

  // API Route for health and active rooms check
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", onlinePlayers: wss.clients.size });
  });

  // State managers
  const rooms = new Map<string, Room>();

  // Heartbeat (15s) to keep connections alive across proxies and detect silent drops
  const interval = setInterval(() => {
    wss.clients.forEach((ws: CustomWebSocket) => {
      if (ws.isAlive === false) {
        return ws.terminate();
      }
      ws.isAlive = false;
      try {
        if (ws.readyState === WebSocket.OPEN) {
          ws.ping();
        }
      } catch {
        // Ignore transient ping errors
      }
    });
  }, 15000);

  wss.on('close', () => {
    clearInterval(interval);
  });

  function safeSend(client: WebSocket, payloadObj: unknown) {
    if (client.readyState === WebSocket.OPEN) {
      try {
        client.send(JSON.stringify(payloadObj));
      } catch (err) {
        console.error('[SpaceFury WS Send Error]', err);
      }
    }
  }

  function normalizeIp(rawIp: string): string {
    return rawIp.replace(/^::ffff:/, '').trim() || '127.0.0.1';
  }

  function getOpenRoomsList() {
    const openRooms: { code: string; mode: 'coop' | 'pvp'; hostName: string; playerCount: number }[] = [];
    rooms.forEach((room) => {
      if (room.status === 'lobby' && room.players.size > 0 && room.players.size < 6) {
        const hostPlayer = Array.from(room.players.values()).find((p) => p.isHost) || Array.from(room.players.values())[0];
        openRooms.push({
          code: room.code,
          mode: room.mode,
          hostName: hostPlayer ? hostPlayer.username : 'Inconnu',
          playerCount: room.players.size,
        });
      }
    });
    return openRooms;
  }

  // Send list of online players and open rooms to everyone in the main lobby (not in a room)
  function broadcastOnlinePlayers() {
    const onlineSet = new Set<string>();
    wss.clients.forEach((client: CustomWebSocket) => {
      if (client.username && !client.roomCode && client.readyState === WebSocket.OPEN) {
        onlineSet.add(client.username);
      }
    });

    const onlineList = Array.from(onlineSet);
    const openRooms = getOpenRoomsList();

    wss.clients.forEach((client: CustomWebSocket) => {
      if (client.username && !client.roomCode && client.readyState === WebSocket.OPEN) {
        safeSend(client, {
          type: 'online_players',
          players: onlineList.filter((name) => name !== client.username),
        });
        safeSend(client, {
          type: 'open_rooms',
          rooms: openRooms,
        });
      }
    });
  }

  // Handle WS Connection
  wss.on('connection', (ws: CustomWebSocket, req: any) => {
    ws.isAlive = true;

    // Extract & normalize client IP address for local network/hotspot auto-discovery
    let ip = "127.0.0.1";
    if (req) {
      const forwarded = req.headers['x-forwarded-for'];
      if (forwarded) {
        ip = (typeof forwarded === 'string' ? forwarded : forwarded[0]).split(',')[0].trim();
      } else if (req.socket) {
        ip = req.socket.remoteAddress || "127.0.0.1";
      }
    }
    ws.ipAddress = normalizeIp(ip);

    ws.on('pong', () => {
      ws.isAlive = true;
    });

    ws.on('error', (err) => {
      console.error('[SpaceFury Client Socket Error]', err);
    });

    ws.on('message', (rawMessage: string | Buffer) => {
      try {
        const messageText = typeof rawMessage === 'string' ? rawMessage : rawMessage.toString('utf8');
        const data = JSON.parse(messageText);
        const { type } = data;
        ws.isAlive = true;

        if (type === 'ping') {
          safeSend(ws, { type: 'pong', ts: Date.now() });
          return;
        }

        if (type === 'auth') {
          const cleanName = String(data.username || '').trim();
          if (!cleanName) {
            safeSend(ws, { type: 'error', message: 'Pseudo de pilote invalide.' });
            return;
          }

          // Clean up any stale socket sessions with the same username
          wss.clients.forEach((other: CustomWebSocket) => {
            if (other !== ws && other.username === cleanName) {
              handlePlayerLeaving(other, true);
              try {
                other.terminate();
              } catch {
                // Ignore terminate errors
              }
            }
          });

          ws.username = cleanName;
          ws.roomCode = undefined;
          safeSend(ws, { type: 'auth_ok', username: cleanName });
          broadcastOnlinePlayers();
          return;
        }

        if (type === 'get_online_players') {
          const onlineSet = new Set<string>();
          wss.clients.forEach((client: CustomWebSocket) => {
            if (client.username && !client.roomCode && client.username !== ws.username && client.readyState === WebSocket.OPEN) {
              onlineSet.add(client.username);
            }
          });
          safeSend(ws, {
            type: "online_players",
            players: Array.from(onlineSet),
          });
          return;
        }

        if (type === 'get_open_rooms') {
          safeSend(ws, {
            type: 'open_rooms',
            rooms: getOpenRoomsList(),
          });
          return;
        }

        if (type === 'create_room') {
          if (!ws.username) {
            safeSend(ws, { type: 'error', message: 'Session non authentifiée. Reconnexion en cours...' });
            return;
          }

          if (ws.roomCode) {
            handlePlayerLeaving(ws, true);
          }
          
          // Generate a unique 5-character alphanumeric room code
          const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
          let code = '';
          do {
            code = '';
            for (let i = 0; i < 5; i++) {
              code += chars.charAt(Math.floor(Math.random() * chars.length));
            }
          } while (rooms.has(code));

          const mode = data.mode === 'pvp' ? 'pvp' : 'coop';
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

          safeSend(ws, {
            type: 'room_created',
            code,
            mode,
            players: Array.from(newRoom.players.values())
          });

          broadcastOnlinePlayers();
          return;
        }

        if (type === 'discover_local_rooms') {
          if (!ws.username || !ws.ipAddress) return;
          
          const localLobbies: any[] = [];
          rooms.forEach((room) => {
            if (room.status === 'lobby' && room.ipAddress === ws.ipAddress && room.players.size < 6) {
              const hostPlayer = Array.from(room.players.values()).find(p => p.isHost);
              localLobbies.push({
                code: room.code,
                mode: room.mode,
                hostName: hostPlayer ? hostPlayer.username : 'Inconnu',
                playerCount: room.players.size
              });
            }
          });

          safeSend(ws, {
            type: 'local_rooms_discovered',
            rooms: localLobbies,
            myIp: ws.ipAddress
          });
          return;
        }

        if (type === 'join_or_create_local') {
          if (!ws.username || !ws.ipAddress) {
            safeSend(ws, { type: 'error', message: 'Connexion au serveur incomplète.' });
            return;
          }

          if (ws.roomCode) {
            handlePlayerLeaving(ws, true);
          }
          
          // Look for an existing local room in lobby state
          let targetRoom: Room | undefined;
          rooms.forEach((room) => {
            if (!targetRoom && room.status === 'lobby' && room.ipAddress === ws.ipAddress && room.players.size < 6) {
              targetRoom = room;
            }
          });

          if (targetRoom) {
            const room = targetRoom;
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
              if (client.roomCode === room.code && client !== ws && client.readyState === WebSocket.OPEN) {
                safeSend(client, {
                  type: 'player_joined',
                  players: playersList,
                  newPlayer: ws.username,
                  mode: room.mode
                });
              }
            });

            safeSend(ws, {
              type: 'room_created',
              code: room.code,
              mode: room.mode,
              players: playersList,
              isAutoWifi: true
            });

            broadcastOnlinePlayers();
          } else {
            // Create a new local room!
            const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
            let code = 'LAN-';
            do {
              code = 'LAN-';
              for (let i = 0; i < 4; i++) {
                code += chars.charAt(Math.floor(Math.random() * chars.length));
              }
            } while (rooms.has(code));

            const mode = data.mode === 'pvp' ? 'pvp' : 'coop';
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

            safeSend(ws, {
              type: 'room_created',
              code,
              mode,
              players: Array.from(newRoom.players.values()),
              isAutoWifi: true
            });

            broadcastOnlinePlayers();
          }
          return;
        }

        if (type === 'join_room') {
          if (!ws.username) {
            safeSend(ws, { type: 'error', message: 'Session non authentifiée.' });
            return;
          }
          const code = String(data.code || '').toUpperCase().trim();
          const room = rooms.get(code);

          if (!room) {
            safeSend(ws, { type: 'error', message: 'La partie demandée n\'existe pas.' });
            return;
          }

          if (room.status !== 'lobby') {
            safeSend(ws, { type: 'error', message: 'La partie a déjà commencé.' });
            return;
          }

          if (room.players.size >= 6 && !room.players.has(ws.username)) {
            safeSend(ws, { type: 'error', message: 'Cette partie est déjà complète (max 6 joueurs).' });
            return;
          }

          if (ws.roomCode && ws.roomCode !== code) {
            handlePlayerLeaving(ws, true);
          }

          const existingPlayer = room.players.get(ws.username);
          const newPlayer: PlayerInfo = {
            username: ws.username,
            shipId: data.shipId || existingPlayer?.shipId || 'neon-cyan',
            isHost: existingPlayer?.isHost ?? false,
            lives: 3,
            score: 0,
            x: 150,
            y: 500,
            activePowerups: [],
            ready: true
          };

          room.players.set(ws.username, newPlayer);
          ws.roomCode = code;

          const playersList = Array.from(room.players.values());

          // Confirm join explicitly to the joining client
          safeSend(ws, {
            type: 'room_joined',
            code,
            mode: room.mode,
            players: playersList
          });

          // Notify existing room members
          wss.clients.forEach((client: CustomWebSocket) => {
            if (client.roomCode === code && client !== ws && client.readyState === WebSocket.OPEN) {
              safeSend(client, {
                type: 'player_joined',
                players: playersList,
                newPlayer: ws.username,
                mode: room.mode
              });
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
              safeSend(client, {
                type: 'invited',
                host: ws.username,
                code: ws.roomCode,
                mode: room.mode
              });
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
          const playersList = Array.from(room.players.values());

          wss.clients.forEach((client: CustomWebSocket) => {
            if (client.roomCode === ws.roomCode && client.readyState === WebSocket.OPEN) {
              safeSend(client, {
                type: 'game_started',
                mode: room.mode,
                code: room.code,
                players: playersList
              });
            }
          });

          broadcastOnlinePlayers();
          return;
        }

        if (type === 'broadcast_room') {
          if (!ws.roomCode) return;
          // Forward event to all other clients in the same room
          wss.clients.forEach((client: CustomWebSocket) => {
            if (client.roomCode === ws.roomCode && client !== ws && client.readyState === WebSocket.OPEN) {
              safeSend(client, {
                type: 'room_broadcast',
                from: ws.username,
                payload: data.payload
              });
            }
          });
          return;
        }

        if (type === 'leave_room') {
          handlePlayerLeaving(ws, false);
          return;
        }

      } catch (err) {
        console.error("Error processing websocket message", err);
      }
    });

    ws.on('close', () => {
      handlePlayerLeaving(ws, false);
    });
  });

  function handlePlayerLeaving(ws: CustomWebSocket, suppressBroadcast = false) {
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
              safeSend(client, {
                type: 'player_left',
                username: name,
                players: updatedPlayersList
              });
            }
          });
        }
      }
    }
    if (!suppressBroadcast) {
      broadcastOnlinePlayers();
    }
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
