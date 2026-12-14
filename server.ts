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
  shipLevel: number;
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
  roomName: string;
  mode: 'coop' | 'pvp';
  gameMode: 'infinite' | 'raid';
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
  const viteHmrStubWss = new WebSocketServer({ noServer: true });

  viteHmrStubWss.on('connection', (ws) => {
    try {
      ws.send(JSON.stringify({ type: 'connected' }));
    } catch {
      // Ignore send errors on closing sockets
    }
    ws.on('error', () => {
      // Ignore client socket errors
    });
  });

  // Handle HTTP requests upgrade to WebSockets safely
  httpServer.on('upgrade', (request, socket, head) => {
    try {
      const parsedUrl = new URL(request.url || '/', `http://${request.headers.host || 'localhost'}`);
      const protocolHeader = String(request.headers['sec-websocket-protocol'] || '');
      if (parsedUrl.pathname === '/multiplayer' || parsedUrl.pathname === '/multiplayer/') {
        wss.handleUpgrade(request, socket, head, (ws) => {
          wss.emit('connection', ws, request);
        });
      } else if (protocolHeader.includes('vite-hmr') || protocolHeader.includes('vite-ping')) {
        viteHmrStubWss.handleUpgrade(request, socket, head, (ws) => {
          viteHmrStubWss.emit('connection', ws, request);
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

  app.use(express.json());
  app.use('/api', (req, res, next) => {
    res.header('Access-Control-Allow-Origin', '*');
    res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.header('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      return res.sendStatus(204);
    }
    next();
  });

  // API Route for health and active rooms check
  app.get("/api/health", (req, res) => {
    res.json({ status: "ok", onlinePlayers: activeSessions.size });
  });

  interface PlayerSession {
    id: string;
    kind: 'ws' | 'http';
    username?: string;
    roomCode?: string;
    ipAddress: string;
    lastSeenAt: number;
    send: (payload: unknown) => void;
    isOpen: () => boolean;
    terminate: () => void;
    queue?: unknown[];
  }

  // State managers
  const rooms = new Map<string, Room>();
  const activeSessions = new Map<string, PlayerSession>();
  const wsSessionMap = new WeakMap<CustomWebSocket, PlayerSession>();

  function extractClientIp(req: any): string {
    let ip = "127.0.0.1";
    if (req) {
      const forwarded = req.headers?.['x-forwarded-for'];
      if (forwarded) {
        ip = (typeof forwarded === 'string' ? forwarded : forwarded[0]).split(',')[0].trim();
      } else if (req.socket) {
        ip = req.socket.remoteAddress || "127.0.0.1";
      }
    }
    return normalizeIp(ip);
  }

  // Heartbeat (15s) to keep WS connections alive and expire inactive HTTP bridge sessions
  const interval = setInterval(() => {
    const now = Date.now();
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

    activeSessions.forEach((session, id) => {
      if (session.kind === 'http' && now - session.lastSeenAt > 30000) {
        handlePlayerLeaving(session, false);
        activeSessions.delete(id);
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

  function sanitizeRoomName(rawName: unknown, hostName: string): string {
    const cleaned = String(rawName || '').replace(/\s+/g, ' ').trim().slice(0, 28);
    return cleaned || `Salon de ${hostName}`;
  }

  function getOpenRoomsList() {
    const openRooms: { code: string; roomName: string; mode: 'coop' | 'pvp'; gameMode: 'infinite' | 'raid'; hostName: string; playerCount: number }[] = [];
    rooms.forEach((room) => {
      if (room.status === 'lobby' && room.players.size > 0 && room.players.size < 6) {
        const hostPlayer = Array.from(room.players.values()).find((p) => p.isHost) || Array.from(room.players.values())[0];
        openRooms.push({
          code: room.code,
          roomName: room.roomName,
          mode: room.mode,
          gameMode: room.gameMode,
          hostName: hostPlayer ? hostPlayer.username : 'Inconnu',
          playerCount: room.players.size,
        });
      }
    });
    return openRooms;
  }

  function getLocalRoomsList(ipAddress: string) {
    const localLobbies: { code: string; roomName: string; mode: 'coop' | 'pvp'; gameMode: 'infinite' | 'raid'; hostName: string; playerCount: number }[] = [];
    if (!ipAddress) return localLobbies;
    rooms.forEach((room) => {
      if (room.status === 'lobby' && room.mode === 'coop' && room.ipAddress === ipAddress && room.players.size > 0 && room.players.size < 6) {
        const hostPlayer = Array.from(room.players.values()).find((p) => p.isHost) || Array.from(room.players.values())[0];
        localLobbies.push({
          code: room.code,
          roomName: room.roomName,
          mode: room.mode,
          gameMode: room.gameMode,
          hostName: hostPlayer ? hostPlayer.username : 'Inconnu',
          playerCount: room.players.size,
        });
      }
    });
    return localLobbies;
  }

  // Send list of online players, open rooms, and local rooms to everyone in the main selection screen
  function broadcastOnlinePlayers() {
    const onlineSet = new Set<string>();
    activeSessions.forEach((session) => {
      if (session.username && !session.roomCode && session.isOpen()) {
        onlineSet.add(session.username);
      }
    });

    const onlineList = Array.from(onlineSet);
    const openRooms = getOpenRoomsList();

    activeSessions.forEach((session) => {
      if (session.username && !session.roomCode && session.isOpen()) {
        session.send({
          type: 'online_players',
          players: onlineList.filter((name) => name !== session.username),
        });
        session.send({
          type: 'open_rooms',
          rooms: openRooms,
        });
        session.send({
          type: 'local_rooms_discovered',
          rooms: getLocalRoomsList(session.ipAddress),
          myIp: session.ipAddress,
        });
      }
    });
  }

  function processPlayerMessage(session: PlayerSession, data: any) {
    const { type } = data || {};
    session.lastSeenAt = Date.now();

    if (type === 'ping') {
      session.send({ type: 'pong', ts: Date.now() });
      return;
    }

    if (type === 'auth') {
      const cleanName = String(data.username || '').trim();
      if (!cleanName) {
        session.send({ type: 'error', message: 'Pseudo de pilote invalide.' });
        return;
      }

      // Clean up any stale sessions with the same username
      activeSessions.forEach((other, otherId) => {
        if (other !== session && other.username === cleanName) {
          handlePlayerLeaving(other, true);
          activeSessions.delete(otherId);
          try {
            other.terminate();
          } catch {
            // Ignore terminate errors
          }
        }
      });

      session.username = cleanName;
      session.roomCode = undefined;
      session.send({ type: 'auth_ok', username: cleanName });
      broadcastOnlinePlayers();
      return;
    }

    if (type === 'get_online_players') {
      const onlineSet = new Set<string>();
      activeSessions.forEach((client) => {
        if (client.username && !client.roomCode && client.username !== session.username && client.isOpen()) {
          onlineSet.add(client.username);
        }
      });
      session.send({
        type: 'online_players',
        players: Array.from(onlineSet),
      });
      return;
    }

    if (type === 'get_open_rooms') {
      session.send({
        type: 'open_rooms',
        rooms: getOpenRoomsList(),
      });
      return;
    }

    if (type === 'create_room') {
      if (!session.username) {
        session.send({ type: 'error', message: 'Session non authentifiée. Reconnexion en cours...' });
        return;
      }

      if (data.mode === 'pvp') {
        session.send({ type: 'error', message: 'Le mode Affrontement (PvP) est bientôt disponible (Coming Soon).' });
        return;
      }

      if (session.roomCode) {
        handlePlayerLeaving(session, true);
      }

      const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
      let code = '';
      do {
        code = '';
        for (let i = 0; i < 5; i++) {
          code += chars.charAt(Math.floor(Math.random() * chars.length));
        }
      } while (rooms.has(code));

      const mode: 'coop' = 'coop';
      const roomName = sanitizeRoomName(data.roomName, session.username);
      const hostLevel = Math.max(0, Number(data.shipLevel) || 0);
      const initialGameMode: 'infinite' | 'raid' = data.gameMode === 'raid' && hostLevel >= 2 ? 'raid' : 'infinite';
      const newRoom: Room = {
        code,
        roomName,
        mode,
        gameMode: initialGameMode,
        players: new Map(),
        status: 'lobby',
        ipAddress: session.ipAddress
      };

      const hostPlayer: PlayerInfo = {
        username: session.username,
        shipId: data.shipId || 'neon-cyan',
        shipLevel: hostLevel,
        isHost: true,
        lives: 3,
        score: 0,
        x: 150,
        y: 500,
        activePowerups: [],
        ready: true
      };

      newRoom.players.set(session.username, hostPlayer);
      rooms.set(code, newRoom);
      session.roomCode = code;

      session.send({
        type: 'room_created',
        code,
        roomName: newRoom.roomName,
        mode,
        gameMode: newRoom.gameMode,
        players: Array.from(newRoom.players.values())
      });

      broadcastOnlinePlayers();
      return;
    }

    if (type === 'discover_local_rooms') {
      if (!session.username || !session.ipAddress) return;

      session.send({
        type: 'local_rooms_discovered',
        rooms: getLocalRoomsList(session.ipAddress),
        myIp: session.ipAddress
      });
      return;
    }

    if (type === 'join_or_create_local') {
      if (!session.username || !session.ipAddress) {
        session.send({ type: 'error', message: 'Connexion au serveur incomplète.' });
        return;
      }

      if (data.mode === 'pvp') {
        session.send({ type: 'error', message: 'Le mode Affrontement (PvP) est bientôt disponible (Coming Soon).' });
        return;
      }

      if (session.roomCode) {
        handlePlayerLeaving(session, true);
      }

      let targetRoom: Room | undefined;
      rooms.forEach((room) => {
        if (!targetRoom && room.status === 'lobby' && room.mode === 'coop' && room.ipAddress === session.ipAddress && room.players.size < 6) {
          targetRoom = room;
        }
      });

      if (targetRoom) {
        const room = targetRoom;
        const guestLevel = Math.max(0, Number(data.shipLevel) || 0);
        if (room.gameMode === 'raid' && guestLevel < 2) {
          session.send({ type: 'error', message: 'Ce salon local est en mode Raid : un vaisseau Lv2+ est requis.' });
          return;
        }
        const newPlayer: PlayerInfo = {
          username: session.username,
          shipId: data.shipId || 'neon-cyan',
          shipLevel: guestLevel,
          isHost: false,
          lives: 3,
          score: 0,
          x: 150,
          y: 500,
          activePowerups: [],
          ready: true
        };

        room.players.set(session.username, newPlayer);
        session.roomCode = room.code;

        const playersList = Array.from(room.players.values());
        activeSessions.forEach((client) => {
          if (client.roomCode === room.code && client !== session && client.isOpen()) {
            client.send({
              type: 'player_joined',
              roomName: room.roomName,
              players: playersList,
              newPlayer: session.username,
              mode: room.mode,
              gameMode: room.gameMode
            });
          }
        });

        session.send({
          type: 'room_created',
          code: room.code,
          roomName: room.roomName,
          mode: room.mode,
          gameMode: room.gameMode,
          players: playersList,
          isAutoWifi: true
        });

        broadcastOnlinePlayers();
      } else {
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
        let code = 'LAN-';
        do {
          code = 'LAN-';
          for (let i = 0; i < 4; i++) {
            code += chars.charAt(Math.floor(Math.random() * chars.length));
          }
        } while (rooms.has(code));

        const mode: 'coop' = 'coop';
        const roomName = sanitizeRoomName(data.roomName, session.username);
        const hostLevel = Math.max(0, Number(data.shipLevel) || 0);
        const initialGameMode: 'infinite' | 'raid' = data.gameMode === 'raid' && hostLevel >= 2 ? 'raid' : 'infinite';
        const newRoom: Room = {
          code,
          roomName,
          mode,
          gameMode: initialGameMode,
          players: new Map(),
          status: 'lobby',
          ipAddress: session.ipAddress
        };

        const hostPlayer: PlayerInfo = {
          username: session.username,
          shipId: data.shipId || 'neon-cyan',
          shipLevel: hostLevel,
          isHost: true,
          lives: 3,
          score: 0,
          x: 150,
          y: 500,
          activePowerups: [],
          ready: true
        };

        newRoom.players.set(session.username, hostPlayer);
        rooms.set(code, newRoom);
        session.roomCode = code;

        session.send({
          type: 'room_created',
          code,
          roomName: newRoom.roomName,
          mode,
          gameMode: newRoom.gameMode,
          players: Array.from(newRoom.players.values()),
          isAutoWifi: true
        });

        broadcastOnlinePlayers();
      }
      return;
    }

    if (type === 'join_room') {
      if (!session.username) {
        session.send({ type: 'error', message: 'Session non authentifiée.' });
        return;
      }
      const code = String(data.code || '').toUpperCase().trim();
      const room = rooms.get(code);

      if (!room) {
        session.send({ type: 'error', message: 'La partie demandée n\'existe pas.' });
        return;
      }

      if (room.mode === 'pvp') {
        session.send({ type: 'error', message: 'Le mode Affrontement (PvP) est bientôt disponible (Coming Soon).' });
        return;
      }

      if (room.status !== 'lobby') {
        session.send({ type: 'error', message: 'La partie a déjà commencé.' });
        return;
      }

      if (room.players.size >= 6 && !room.players.has(session.username)) {
        session.send({ type: 'error', message: 'Cette partie est déjà complète (max 6 joueurs).' });
        return;
      }

      if (session.roomCode && session.roomCode !== code) {
        handlePlayerLeaving(session, true);
      }

      const existingPlayer = room.players.get(session.username);
      const guestLevel = Math.max(0, Number(data.shipLevel ?? existingPlayer?.shipLevel) || 0);
      if (room.gameMode === 'raid' && guestLevel < 2) {
        session.send({ type: 'error', message: 'Ce salon est en mode Raid : un vaisseau Lv2+ est requis.' });
        return;
      }
      const newPlayer: PlayerInfo = {
        username: session.username,
        shipId: data.shipId || existingPlayer?.shipId || 'neon-cyan',
        shipLevel: guestLevel,
        isHost: existingPlayer?.isHost ?? false,
        lives: 3,
        score: 0,
        x: 150,
        y: 500,
        activePowerups: [],
        ready: true
      };

      room.players.set(session.username, newPlayer);
      session.roomCode = code;

      const playersList = Array.from(room.players.values());

      session.send({
        type: 'room_joined',
        code,
        roomName: room.roomName,
        mode: room.mode,
        gameMode: room.gameMode,
        players: playersList
      });

      activeSessions.forEach((client) => {
        if (client.roomCode === code && client !== session && client.isOpen()) {
          client.send({
            type: 'player_joined',
            roomName: room.roomName,
            players: playersList,
            newPlayer: session.username,
            mode: room.mode,
            gameMode: room.gameMode
          });
        }
      });

      broadcastOnlinePlayers();
      return;
    }

    if (type === 'set_room_game_mode') {
      if (!session.roomCode || !session.username) return;
      const room = rooms.get(session.roomCode);
      if (!room || room.status !== 'lobby') return;
      const hostPlayer = room.players.get(session.username);
      if (!hostPlayer || !hostPlayer.isHost) return;

      const requested = data.gameMode === 'raid' ? 'raid' : 'infinite';
      const allLv2 = Array.from(room.players.values()).every((p) => (p.shipLevel ?? 0) >= 2);
      if (requested === 'raid' && !allLv2) {
        session.send({ type: 'error', message: 'Tous les pilotes du salon doivent avoir un vaisseau Lv2+ pour passer en Raid.' });
        return;
      }
      room.gameMode = requested;

      activeSessions.forEach((client) => {
        if (client.roomCode === session.roomCode && client.isOpen()) {
          client.send({
            type: 'room_mode_changed',
            gameMode: room.gameMode,
          });
        }
      });
      broadcastOnlinePlayers();
      return;
    }

    if (type === 'invite_player') {
      if (!session.username || !session.roomCode) return;
      const target = data.targetUsername;
      const room = rooms.get(session.roomCode);
      if (!room) return;

      activeSessions.forEach((client) => {
        if (client.username === target && !client.roomCode && client.isOpen()) {
          client.send({
            type: 'invited',
            host: session.username,
            code: session.roomCode,
            roomName: room.roomName,
            mode: room.mode,
            gameMode: room.gameMode
          });
        }
      });
      return;
    }

    if (type === 'start_game') {
      if (!session.roomCode || !session.username) return;
      const room = rooms.get(session.roomCode);
      if (!room) return;

      const hostPlayer = room.players.get(session.username);
      if (!hostPlayer || !hostPlayer.isHost) return;

      const playersList = Array.from(room.players.values());
      const allLv2 = playersList.every((p) => (p.shipLevel ?? 0) >= 2);
      const desiredGameMode = data.gameMode === 'raid' ? 'raid' : (data.gameMode === 'infinite' ? 'infinite' : room.gameMode);
      room.gameMode = desiredGameMode === 'raid' && allLv2 ? 'raid' : 'infinite';
      room.status = 'playing';

      activeSessions.forEach((client) => {
        if (client.roomCode === session.roomCode && client.isOpen()) {
          client.send({
            type: 'game_started',
            mode: room.mode,
            gameMode: room.gameMode,
            code: room.code,
            players: playersList
          });
        }
      });

      broadcastOnlinePlayers();
      return;
    }

    if (type === 'broadcast_room') {
      if (!session.roomCode) return;
      activeSessions.forEach((client) => {
        if (client.roomCode === session.roomCode && client !== session && client.isOpen()) {
          client.send({
            type: 'room_broadcast',
            from: session.username,
            payload: data.payload
          });
        }
      });
      return;
    }

    if (type === 'leave_room') {
      handlePlayerLeaving(session, false);
      return;
    }
  }

  // Handle WS Connection
  wss.on('connection', (ws: CustomWebSocket, req: any) => {
    ws.isAlive = true;
    const sessionId = `ws_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
    const session: PlayerSession = {
      id: sessionId,
      kind: 'ws',
      ipAddress: extractClientIp(req),
      lastSeenAt: Date.now(),
      send: (payload) => safeSend(ws, payload),
      isOpen: () => ws.readyState === WebSocket.OPEN,
      terminate: () => {
        try {
          ws.terminate();
        } catch {
          // Ignore terminate errors
        }
      },
    };
    activeSessions.set(sessionId, session);
    wsSessionMap.set(ws, session);

    ws.on('pong', () => {
      ws.isAlive = true;
      session.lastSeenAt = Date.now();
    });

    ws.on('error', (err) => {
      console.error('[SpaceFury Client Socket Error]', err);
    });

    ws.on('message', (rawMessage: string | Buffer) => {
      try {
        const messageText = typeof rawMessage === 'string' ? rawMessage : rawMessage.toString('utf8');
        const data = JSON.parse(messageText);
        ws.isAlive = true;
        processPlayerMessage(session, data);
      } catch (err) {
        console.error("Error processing websocket message", err);
      }
    });

    ws.on('close', () => {
      const existing = wsSessionMap.get(ws);
      if (existing) {
        handlePlayerLeaving(existing, false);
        activeSessions.delete(existing.id);
      }
    });
  });

  // HTTP Realtime Bridge Endpoints (seamless fallback when WebSocket upgrades are blocked by proxies)
  app.post('/api/mp/connect', (req, res) => {
    const cleanName = String(req.body?.username || '').trim();
    if (!cleanName) {
      return res.status(400).json({ ok: false, error: 'Pseudo de pilote invalide.' });
    }

    const sessionId = `http_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`;
    const queue: unknown[] = [];
    const session: PlayerSession = {
      id: sessionId,
      kind: 'http',
      ipAddress: extractClientIp(req),
      lastSeenAt: Date.now(),
      queue,
      send: (payload) => {
        if (queue.length > 250) {
          queue.shift();
        }
        queue.push(payload);
      },
      isOpen: () => activeSessions.has(sessionId),
      terminate: () => {
        activeSessions.delete(sessionId);
      },
    };

    activeSessions.set(sessionId, session);
    processPlayerMessage(session, { type: 'auth', username: cleanName });
    const messages = queue.splice(0, queue.length);
    return res.json({ ok: true, sessionId, messages });
  });

  app.post('/api/mp/send', (req, res) => {
    const sessionId = String(req.body?.sessionId || '');
    const session = activeSessions.get(sessionId);
    if (!session || session.kind !== 'http') {
      return res.status(404).json({ ok: false, error: 'Session expirée.' });
    }
    session.lastSeenAt = Date.now();
    const payload = req.body?.payload;
    if (payload && typeof payload === 'object') {
      processPlayerMessage(session, payload);
    }
    const messages = session.queue ? session.queue.splice(0, session.queue.length) : [];
    return res.json({ ok: true, messages });
  });

  app.get('/api/mp/poll', (req, res) => {
    const sessionId = String(req.query?.sessionId || '');
    const session = activeSessions.get(sessionId);
    if (!session || session.kind !== 'http') {
      return res.status(404).json({ ok: false, error: 'Session expirée.' });
    }
    session.lastSeenAt = Date.now();
    const messages = session.queue ? session.queue.splice(0, session.queue.length) : [];
    return res.json({ ok: true, messages });
  });

  app.post('/api/mp/disconnect', (req, res) => {
    const sessionId = String(req.body?.sessionId || '');
    const session = activeSessions.get(sessionId);
    if (session && session.kind === 'http') {
      handlePlayerLeaving(session, false);
      activeSessions.delete(sessionId);
    }
    return res.json({ ok: true });
  });

  function handlePlayerLeaving(session: PlayerSession, suppressBroadcast = false) {
    const code = session.roomCode;
    const name = session.username;
    session.roomCode = undefined;

    if (code && name) {
      const room = rooms.get(code);
      if (room) {
        room.players.delete(name);

        if (room.players.size === 0) {
          rooms.delete(code);
        } else {
          const currentPlayers = Array.from(room.players.values());
          const hasHost = currentPlayers.some((p) => p.isHost);
          if (!hasHost && currentPlayers.length > 0) {
            currentPlayers[0].isHost = true;
            room.players.set(currentPlayers[0].username, currentPlayers[0]);
          }

          const updatedPlayersList = Array.from(room.players.values());
          activeSessions.forEach((client) => {
            if (client.roomCode === code && client.isOpen()) {
              client.send({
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
    let isHmrDisabled = process.env.DISABLE_HMR === "true";
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
      plugins: [
        {
          name: "disable-hmr-client-ws",
          configResolved(resolvedConfig) {
            if (resolvedConfig.server.hmr === false) {
              isHmrDisabled = true;
            }
          },
          transform(code, id) {
            if (isHmrDisabled && id.replace(/\\/g, "/").endsWith("/vite/dist/client/client.mjs")) {
              return code.replace(
                "transport.connect(createHMRHandler(handleMessage));",
                "/* HMR disabled: WebSocket connection skipped */"
              );
            }
          },
        },
      ],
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
