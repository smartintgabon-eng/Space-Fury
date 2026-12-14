/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import Peer, { DataConnection } from 'peerjs';

export interface PeerPlayerInfo {
  username: string;
  shipId: string;
  shipLevel: number;
  isHost: boolean;
  lives: number;
  score: number;
  x: number;
  y: number;
  activePowerups: string[];
}

const ROOM_PREFIX = 'sf-coop-v1-';
const DIR_PEER_ID = 'sf-coop-directory-v1';
const DIR_TTL_MS = 14000;

interface OpenRoomDirectoryEntry {
  code: string;
  roomName: string;
  mode: 'coop';
  gameMode: 'infinite' | 'raid';
  hostName: string;
  playerCount: number;
  updatedAt: number;
}

const PEER_CONFIG = {
  host: '0.peerjs.com',
  port: 443,
  path: '/',
  secure: true,
  config: {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
    ],
  },
};

function generateRoomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

function sanitizeRoomName(rawName: unknown, hostName: string): string {
  const cleaned = String(rawName || '').replace(/\s+/g, ' ').trim().slice(0, 28);
  return cleaned || `Salon de ${hostName}`;
}

export function createPeerJsMultiplayerSocket(username: string): WebSocket {
  let closed = false;
  let clientPeer: Peer | null = null;
  let roomPeer: Peer | null = null;
  let dirHostPeer: Peer | null = null;
  let guestConn: DataConnection | null = null;
  let hostRoomCode: string | null = null;
  let hostRoomName = sanitizeRoomName('', username);
  let activeJoinCode: string | null = null;
  let roomStatus: 'lobby' | 'playing' = 'lobby';
  let roomGameMode: 'infinite' | 'raid' = 'infinite';
  let myShipId = 'neon-cyan';
  let myShipLevel = 0;
  let joinTimeout: ReturnType<typeof setTimeout> | null = null;
  let openTimeout: ReturnType<typeof setTimeout> | null = null;
  let dirHeartbeatTimer: ReturnType<typeof setInterval> | null = null;
  let dirSyncInFlight = false;
  let dirClaimCooldownUntil = 0;

  const guestConnections = new Map<DataConnection, PeerPlayerInfo>();
  const localDirRooms = new Map<string, OpenRoomDirectoryEntry>();
  const remoteDirCache = new Map<string, OpenRoomDirectoryEntry>();

  let broadcastCh: BroadcastChannel | null = null;
  try {
    if (typeof BroadcastChannel !== 'undefined') {
      broadcastCh = new BroadcastChannel('spacefury_mp_dir_v1');
    }
  } catch {
    broadcastCh = null;
  }

  const emit = (payload: unknown) => {
    if (closed) return;
    const fn = adapter.onmessage;
    if (fn) {
      fn({ data: JSON.stringify(payload) } as MessageEvent);
    }
  };

  const getRoomPlayersList = (hostShipId: string): PeerPlayerInfo[] => {
    const hostPlayer: PeerPlayerInfo = {
      username,
      shipId: hostShipId,
      shipLevel: myShipLevel,
      isHost: true,
      lives: 3,
      score: 0,
      x: 150,
      y: 500,
      activePowerups: [],
    };
    return [hostPlayer, ...Array.from(guestConnections.values())];
  };

  const broadcastToGuests = (payload: unknown, excludeConn?: DataConnection) => {
    guestConnections.forEach((_player, conn) => {
      if (conn !== excludeConn && conn.open) {
        try {
          conn.send(payload);
        } catch {
          // Ignore closed channel errors
        }
      }
    });
  };

  const getActiveDirectoryRooms = (): OpenRoomDirectoryEntry[] => {
    const now = Date.now();
    const merged = new Map<string, OpenRoomDirectoryEntry>();

    [localDirRooms, remoteDirCache].forEach((source) => {
      source.forEach((entry, code) => {
        if (now - entry.updatedAt <= DIR_TTL_MS && entry.playerCount > 0 && entry.playerCount < 6) {
          const prev = merged.get(code);
          if (!prev || entry.updatedAt >= prev.updatedAt) {
            merged.set(code, entry);
          }
        } else {
          source.delete(code);
        }
      });
    });

    if (hostRoomCode && roomPeer && roomStatus === 'lobby') {
      const myCount = getRoomPlayersList(myShipId).length;
      if (myCount < 6) {
        merged.set(hostRoomCode, {
          code: hostRoomCode,
          roomName: hostRoomName,
          mode: 'coop',
          gameMode: roomGameMode,
          hostName: username,
          playerCount: myCount,
          updatedAt: now,
        });
      }
    }

    return Array.from(merged.values());
  };

  const emitOpenRoomsList = () => {
    emit({
      type: 'open_rooms',
      rooms: getActiveDirectoryRooms(),
    });
  };

  const getOwnRoomEntry = (): OpenRoomDirectoryEntry | null => {
    if (!hostRoomCode || !roomPeer || roomStatus !== 'lobby') return null;
    const playerCount = getRoomPlayersList(myShipId).length;
    if (playerCount >= 6) return null;
    return {
      code: hostRoomCode,
      roomName: hostRoomName,
      mode: 'coop',
      gameMode: roomGameMode,
      hostName: username,
      playerCount,
      updatedAt: Date.now(),
    };
  };

  const notifyBroadcastChannel = (kind: 'upsert' | 'remove', entryOrCode: OpenRoomDirectoryEntry | string) => {
    if (!broadcastCh) return;
    try {
      broadcastCh.postMessage({ kind, payload: entryOrCode });
    } catch {
      // Ignore BroadcastChannel errors
    }
  };

  const cleanupDirectoryHost = () => {
    if (dirHostPeer) {
      try {
        dirHostPeer.destroy();
      } catch {
        // Ignore
      }
      dirHostPeer = null;
    }
  };

  const tryClaimDirectoryPeer = () => {
    if (closed || roomStatus === 'playing' || dirHostPeer) return;
    const now = Date.now();
    if (now < dirClaimCooldownUntil) return;
    dirClaimCooldownUntil = now + 4000;

    let candidate: Peer;
    try {
      candidate = new Peer(DIR_PEER_ID, PEER_CONFIG);
    } catch {
      return;
    }

    dirHostPeer = candidate;

    candidate.on('open', () => {
      if (closed || dirHostPeer !== candidate) {
        try {
          candidate.destroy();
        } catch {
          // Ignore
        }
        return;
      }
      const own = getOwnRoomEntry();
      if (own) {
        localDirRooms.set(own.code, own);
      }
    });

    candidate.on('connection', (dConn) => {
      if (closed || dirHostPeer !== candidate) {
        try {
          dConn.close();
        } catch {
          // Ignore
        }
        return;
      }
      dConn.on('data', (raw: any) => {
        const msg = typeof raw === 'string' ? (() => { try { return JSON.parse(raw); } catch { return null; } })() : raw;
        if (!msg || typeof msg !== 'object') return;
        const nowTs = Date.now();

        if (msg.room && msg.room.code) {
          const entry: OpenRoomDirectoryEntry = {
            code: String(msg.room.code).toUpperCase().trim(),
            roomName: sanitizeRoomName(msg.room.roomName, String(msg.room.hostName || 'Pilote')),
            mode: 'coop',
            gameMode: msg.room.gameMode === 'raid' ? 'raid' : 'infinite',
            hostName: String(msg.room.hostName || 'Pilote'),
            playerCount: Math.max(1, Number(msg.room.playerCount) || 1),
            updatedAt: nowTs,
          };
          localDirRooms.set(entry.code, entry);
          remoteDirCache.set(entry.code, entry);
        }

        if (msg.removeCode) {
          const code = String(msg.removeCode).toUpperCase().trim();
          localDirRooms.delete(code);
          remoteDirCache.delete(code);
        }

        const list = getActiveDirectoryRooms();
        try {
          dConn.send({ type: 'dir_rooms_list', rooms: list });
        } catch {
          // Ignore
        }
      });
    });

    candidate.on('error', () => {
      if (dirHostPeer === candidate) {
        cleanupDirectoryHost();
      }
    });
  };

  const syncWithDirectory = (removeCode?: string) => {
    if (closed || roomStatus === 'playing') return;

    const own = removeCode ? null : getOwnRoomEntry();
    if (own) {
      remoteDirCache.set(own.code, own);
      notifyBroadcastChannel('upsert', own);
    } else if (removeCode) {
      localDirRooms.delete(removeCode);
      remoteDirCache.delete(removeCode);
      notifyBroadcastChannel('remove', removeCode);
    }

    if (dirHostPeer && !dirHostPeer.destroyed) {
      if (own) {
        localDirRooms.set(own.code, own);
      }
      emitOpenRoomsList();
      return;
    }

    if (!clientPeer || clientPeer.disconnected || clientPeer.destroyed || dirSyncInFlight) {
      emitOpenRoomsList();
      return;
    }

    dirSyncInFlight = true;
    let dConn: DataConnection;
    try {
      dConn = clientPeer.connect(DIR_PEER_ID, { reliable: true });
    } catch {
      dirSyncInFlight = false;
      emitOpenRoomsList();
      return;
    }

    const timeoutId = setTimeout(() => {
      dirSyncInFlight = false;
      try {
        dConn.close();
      } catch {
        // Ignore
      }
    }, 2200);

    dConn.on('open', () => {
      try {
        dConn.send({
          type: 'dir_sync',
          room: own,
          removeCode: removeCode || null,
        });
      } catch {
        // Ignore
      }
    });

    dConn.on('data', (raw: any) => {
      const msg = typeof raw === 'string' ? (() => { try { return JSON.parse(raw); } catch { return null; } })() : raw;
      if (msg?.type === 'dir_rooms_list' && Array.isArray(msg.rooms)) {
        const nowTs = Date.now();
        remoteDirCache.clear();
        for (const r of msg.rooms) {
          if (r && r.code) {
            remoteDirCache.set(String(r.code), {
              code: String(r.code),
              roomName: sanitizeRoomName(r.roomName, String(r.hostName || 'Pilote')),
              mode: 'coop',
              gameMode: r.gameMode === 'raid' ? 'raid' : 'infinite',
              hostName: String(r.hostName || 'Pilote'),
              playerCount: Math.max(1, Number(r.playerCount) || 1),
              updatedAt: nowTs,
            });
          }
        }
        emitOpenRoomsList();
      }
      clearTimeout(timeoutId);
      dirSyncInFlight = false;
      try {
        dConn.close();
      } catch {
        // Ignore
      }
    });

    const finalize = () => {
      clearTimeout(timeoutId);
      dirSyncInFlight = false;
    };
    dConn.on('close', finalize);
    dConn.on('error', finalize);
  };

  if (broadcastCh) {
    broadcastCh.onmessage = (ev) => {
      if (closed) return;
      const data = ev.data;
      if (!data || typeof data !== 'object') return;
      if (data.kind === 'upsert' && data.payload?.code) {
        const entry: OpenRoomDirectoryEntry = {
          code: String(data.payload.code),
          roomName: sanitizeRoomName(data.payload.roomName, String(data.payload.hostName || 'Pilote')),
          mode: 'coop',
          gameMode: data.payload.gameMode === 'raid' ? 'raid' : 'infinite',
          hostName: String(data.payload.hostName || 'Pilote'),
          playerCount: Math.max(1, Number(data.payload.playerCount) || 1),
          updatedAt: Date.now(),
        };
        remoteDirCache.set(entry.code, entry);
        localDirRooms.set(entry.code, entry);
        emitOpenRoomsList();
      } else if (data.kind === 'remove' && typeof data.payload === 'string') {
        remoteDirCache.delete(data.payload);
        localDirRooms.delete(data.payload);
        emitOpenRoomsList();
      }
    };
  }

  const cleanupHostRoom = () => {
    const oldCode = hostRoomCode;
    if (oldCode) {
      syncWithDirectory(oldCode);
    }
    guestConnections.forEach((_player, conn) => {
      try {
        conn.close();
      } catch {
        // Ignore close errors
      }
    });
    guestConnections.clear();
    if (roomPeer) {
      try {
        roomPeer.destroy();
      } catch {
        // Ignore destroy errors
      }
      roomPeer = null;
    }
    hostRoomCode = null;
    roomStatus = 'lobby';
  };

  const cleanupGuestConn = () => {
    activeJoinCode = null;
    if (joinTimeout) {
      clearTimeout(joinTimeout);
      joinTimeout = null;
    }
    if (guestConn) {
      try {
        guestConn.close();
      } catch {
        // Ignore close errors
      }
      guestConn = null;
    }
  };

  const startHostRoom = (
    shipId: string,
    shipLevel = 0,
    requestedRoomName?: string,
    requestedGameMode?: 'infinite' | 'raid',
    attempt = 0
  ) => {
    cleanupHostRoom();
    cleanupGuestConn();
    myShipId = shipId || 'neon-cyan';
    myShipLevel = Math.max(0, Number(shipLevel) || 0);
    hostRoomName = sanitizeRoomName(requestedRoomName, username);
    roomGameMode = requestedGameMode === 'raid' && myShipLevel >= 2 ? 'raid' : 'infinite';
    roomStatus = 'lobby';

    const code = generateRoomCode();
    const peerId = `${ROOM_PREFIX}${code}`;

    let createdRoomPeer: Peer;
    try {
      createdRoomPeer = new Peer(peerId, PEER_CONFIG);
    } catch {
      emit({ type: 'error', message: 'Impossible de créer le salon Cloud P2P.' });
      return;
    }

    roomPeer = createdRoomPeer;

    createdRoomPeer.on('open', () => {
      if (closed || roomPeer !== createdRoomPeer) return;
      hostRoomCode = code;
      emit({
        type: 'room_created',
        code,
        roomName: hostRoomName,
        mode: 'coop',
        gameMode: roomGameMode,
        players: getRoomPlayersList(myShipId),
      });
      syncWithDirectory();
    });

    createdRoomPeer.on('connection', (conn) => {
      if (closed || roomPeer !== createdRoomPeer) {
        conn.close();
        return;
      }

      conn.on('data', (raw: any) => {
        if (closed || roomPeer !== createdRoomPeer) return;
        const msg = typeof raw === 'string' ? (() => { try { return JSON.parse(raw); } catch { return null; } })() : raw;
        if (!msg || typeof msg !== 'object') return;

        if (msg.type === 'ping') {
          try {
            conn.send({ type: 'pong', ts: Date.now() });
          } catch {
            // Ignore
          }
          return;
        }

        if (msg.type === 'join_room') {
          const guestName = String(msg.username || '').trim();
          if (!guestName) {
            conn.send({ type: 'error', message: 'Pseudo invalide.' });
            return;
          }
          if (roomStatus !== 'lobby') {
            conn.send({ type: 'error', message: 'La partie a déjà commencé.' });
            return;
          }
          if (guestConnections.size >= 5) {
            conn.send({ type: 'error', message: 'Cette partie est déjà complète (max 6 joueurs).' });
            return;
          }
          const nameExists =
            guestName === username ||
            Array.from(guestConnections.values()).some((p) => p.username === guestName);
          if (nameExists) {
            conn.send({ type: 'error', message: 'Un joueur avec ce pseudo est déjà dans le salon.' });
            return;
          }

          const guestLevel = Math.max(0, Number(msg.shipLevel) || 0);
          if (roomGameMode === 'raid' && guestLevel < 2) {
            conn.send({ type: 'error', message: 'Ce salon est en mode Raid : un vaisseau Lv2+ est requis.' });
            return;
          }
          const guestPlayer: PeerPlayerInfo = {
            username: guestName,
            shipId: String(msg.shipId || 'neon-cyan'),
            shipLevel: guestLevel,
            isHost: false,
            lives: 3,
            score: 0,
            x: 150,
            y: 500,
            activePowerups: [],
          };
          guestConnections.set(conn, guestPlayer);

          const playersList = getRoomPlayersList(myShipId);
          conn.send({
            type: 'room_joined',
            code,
            roomName: hostRoomName,
            mode: 'coop',
            gameMode: roomGameMode,
            players: playersList,
          });

          const joinNotice = {
            type: 'player_joined',
            roomName: hostRoomName,
            players: playersList,
            newPlayer: guestName,
            mode: 'coop',
            gameMode: roomGameMode,
          };
          broadcastToGuests(joinNotice, conn);
          emit(joinNotice);
          syncWithDirectory();
          return;
        }

        if (msg.type === 'broadcast_room') {
          const sender = guestConnections.get(conn);
          if (!sender) return;
          const relay = {
            type: 'room_broadcast',
            from: sender.username,
            payload: msg.payload,
          };
          broadcastToGuests(relay, conn);
          emit(relay);
          return;
        }

        if (msg.type === 'leave_room') {
          const leaving = guestConnections.get(conn);
          if (leaving) {
            guestConnections.delete(conn);
            const leftNotice = {
              type: 'player_left',
              username: leaving.username,
              players: getRoomPlayersList(myShipId),
            };
            broadcastToGuests(leftNotice);
            emit(leftNotice);
          }
          try {
            conn.close();
          } catch {
            // Ignore
          }
        }
      });

      const handleDisconnect = () => {
        const leaving = guestConnections.get(conn);
        if (leaving) {
          guestConnections.delete(conn);
          const leftNotice = {
            type: 'player_left',
            username: leaving.username,
            players: getRoomPlayersList(myShipId),
          };
          broadcastToGuests(leftNotice);
          emit(leftNotice);
        }
      };

      conn.on('close', handleDisconnect);
      conn.on('error', handleDisconnect);
    });

    createdRoomPeer.on('error', (err: any) => {
      if (closed || roomPeer !== createdRoomPeer) return;
      if (err?.type === 'unavailable-id' && attempt < 3) {
        startHostRoom(shipId, myShipLevel, hostRoomName, roomGameMode, attempt + 1);
        return;
      }
      emit({ type: 'error', message: 'Erreur lors de la création du salon P2P.' });
    });
  };

  let myGuestShipLevel = 0;

  const joinGuestRoom = (rawCode: string, shipId: string, shipLevel = 0) => {
    const code = rawCode.toUpperCase().trim().replace(/^LAN-/, '');
    if (!code) {
      emit({ type: 'error', message: 'Veuillez entrer un code de salon.' });
      return;
    }
    if (!clientPeer || clientPeer.disconnected || clientPeer.destroyed) {
      emit({ type: 'error', message: 'Connexion P2P non prête. Veuillez patienter.' });
      return;
    }

    cleanupHostRoom();
    cleanupGuestConn();
    activeJoinCode = code;
    myShipId = shipId || 'neon-cyan';
    myGuestShipLevel = Math.max(0, Number(shipLevel) || 0);

    const targetPeerId = `${ROOM_PREFIX}${code}`;
    const conn = clientPeer.connect(targetPeerId, { reliable: true });
    guestConn = conn;

    let joined = false;
    joinTimeout = setTimeout(() => {
      if (!joined && guestConn === conn && !closed) {
        cleanupGuestConn();
        emit({ type: 'error', message: `Impossible de trouver le salon ${code}. Vérifiez le code.` });
      }
    }, 7000);

    conn.on('open', () => {
      if (closed || guestConn !== conn) return;
      conn.send({
        type: 'join_room',
        code,
        username,
        shipId: myShipId,
        shipLevel: myGuestShipLevel,
      });
    });

    conn.on('data', (raw: any) => {
      if (closed || guestConn !== conn) return;
      const msg = typeof raw === 'string' ? (() => { try { return JSON.parse(raw); } catch { return null; } })() : raw;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'room_joined' || msg.type === 'error') {
        joined = true;
        activeJoinCode = null;
        if (joinTimeout) {
          clearTimeout(joinTimeout);
          joinTimeout = null;
        }
      }
      emit(msg);
    });

    conn.on('close', () => {
      if (closed || guestConn !== conn) return;
      if (joinTimeout) {
        clearTimeout(joinTimeout);
        joinTimeout = null;
      }
      guestConn = null;
      if (joined) {
        emit({
          type: 'error',
          message: 'L\'hôte a fermé le salon.',
        });
      }
    });

    conn.on('error', () => {
      if (closed || guestConn !== conn) return;
      cleanupGuestConn();
      emit({ type: 'error', message: `Salon ${code} introuvable ou inaccessible.` });
    });
  };

  const adapter = {
    readyState: WebSocket.CONNECTING as number,
    onopen: null as ((ev: Event) => void) | null,
    onmessage: null as ((ev: MessageEvent) => void) | null,
    onerror: null as ((ev: Event) => void) | null,
    onclose: null as ((ev: CloseEvent) => void) | null,
    __isP2P: true,
    send: (rawPayload: string) => {
      if (closed) return;
      let msg: any;
      try {
        msg = JSON.parse(rawPayload);
      } catch {
        return;
      }

      switch (msg.type) {
        case 'ping':
          emit({ type: 'pong', ts: Date.now() });
          break;
        case 'auth':
          if (adapter.readyState === WebSocket.OPEN) {
            emit({ type: 'auth_ok', username });
          }
          break;
        case 'get_online_players':
          emit({ type: 'online_players', players: [] });
          break;
        case 'get_open_rooms':
          syncWithDirectory();
          emitOpenRoomsList();
          break;
        case 'discover_local_rooms':
          emit({ type: 'local_rooms_discovered', rooms: getActiveDirectoryRooms() });
          break;
        case 'create_room':
        case 'join_or_create_local':
          if (msg.mode === 'pvp') {
            emit({ type: 'error', message: 'Le mode Affrontement (PvP) est bientôt disponible (Coming Soon).' });
            return;
          }
          startHostRoom(
            String(msg.shipId || 'neon-cyan'),
            Number(msg.shipLevel) || 0,
            msg.roomName,
            msg.gameMode === 'raid' ? 'raid' : 'infinite'
          );
          break;
        case 'join_room':
          joinGuestRoom(String(msg.code || ''), String(msg.shipId || 'neon-cyan'), Number(msg.shipLevel) || 0);
          break;
        case 'set_room_game_mode':
          if (roomPeer && hostRoomCode && roomStatus === 'lobby') {
            const list = getRoomPlayersList(myShipId);
            const allLv2 = list.every((p) => (p.shipLevel ?? 0) >= 2);
            const requested = msg.gameMode === 'raid' ? 'raid' : 'infinite';
            if (requested === 'raid' && !allLv2) {
              emit({ type: 'error', message: 'Tous les pilotes du salon doivent avoir un vaisseau Lv2+ pour passer en Raid.' });
              break;
            }
            roomGameMode = requested;
            const modeNotice = { type: 'room_mode_changed', gameMode: roomGameMode };
            broadcastToGuests(modeNotice);
            emit(modeNotice);
            syncWithDirectory();
          }
          break;
        case 'start_game':
          if (roomPeer && hostRoomCode) {
            const list = getRoomPlayersList(myShipId);
            const allLv2 = list.every((p) => (p.shipLevel ?? 0) >= 2);
            const desired = msg.gameMode === 'raid' ? 'raid' : (msg.gameMode === 'infinite' ? 'infinite' : roomGameMode);
            roomGameMode = desired === 'raid' && allLv2 ? 'raid' : 'infinite';
            roomStatus = 'playing';
            syncWithDirectory(hostRoomCode);
            cleanupDirectoryHost();
            const startPayload = {
              type: 'game_started',
              mode: 'coop' as const,
              gameMode: roomGameMode,
              code: hostRoomCode,
              players: list,
            };
            broadcastToGuests(startPayload);
            emit(startPayload);
          } else {
            cleanupDirectoryHost();
          }
          break;
        case 'broadcast_room':
          if (roomPeer && hostRoomCode) {
            broadcastToGuests({
              type: 'room_broadcast',
              from: username,
              payload: msg.payload,
            });
          } else if (guestConn && guestConn.open) {
            try {
              guestConn.send({
                type: 'broadcast_room',
                payload: msg.payload,
              });
            } catch {
              // Ignore
            }
          }
          break;
        case 'leave_room':
          cleanupHostRoom();
          if (guestConn && guestConn.open) {
            try {
              guestConn.send({ type: 'leave_room' });
            } catch {
              // Ignore
            }
          }
          cleanupGuestConn();
          break;
        default:
          break;
      }
    },
    close: () => {
      if (closed) return;
      closed = true;
      adapter.readyState = WebSocket.CLOSED;
      if (openTimeout) {
        clearTimeout(openTimeout);
        openTimeout = null;
      }
      if (dirHeartbeatTimer) {
        clearInterval(dirHeartbeatTimer);
        dirHeartbeatTimer = null;
      }
      cleanupHostRoom();
      cleanupGuestConn();
      cleanupDirectoryHost();
      if (broadcastCh) {
        try {
          broadcastCh.close();
        } catch {
          // Ignore
        }
        broadcastCh = null;
      }
      if (clientPeer) {
        try {
          clientPeer.destroy();
        } catch {
          // Ignore
        }
        clientPeer = null;
      }
    },
  };

  const slug = username.toLowerCase().replace(/[^a-z0-9]/g, '').slice(0, 10) || 'pilot';
  const clientId = `sf-u-${slug}-${Math.random().toString(36).slice(2, 8)}`;

  try {
    clientPeer = new Peer(clientId, PEER_CONFIG);
  } catch {
    setTimeout(() => {
      if (!closed) {
        adapter.readyState = WebSocket.CLOSED;
        adapter.onerror?.(new Event('error'));
        adapter.onclose?.({} as CloseEvent);
      }
    }, 0);
    return adapter as unknown as WebSocket;
  }

  openTimeout = setTimeout(() => {
    if (!closed && adapter.readyState === WebSocket.CONNECTING) {
      adapter.readyState = WebSocket.CLOSED;
      adapter.onerror?.(new Event('error'));
      adapter.onclose?.({} as CloseEvent);
    }
  }, 8000);

  clientPeer.on('open', () => {
    if (closed) return;
    if (openTimeout) {
      clearTimeout(openTimeout);
      openTimeout = null;
    }
    adapter.readyState = WebSocket.OPEN;
    adapter.onopen?.(new Event('open'));
    emit({ type: 'auth_ok', username });
    syncWithDirectory();
    if (!dirHeartbeatTimer) {
      dirHeartbeatTimer = setInterval(() => {
        if (!closed && roomStatus !== 'playing') {
          syncWithDirectory();
        }
      }, 3000);
    }
  });

  clientPeer.on('error', (err: any) => {
    if (closed) return;
    const errMsg = String(err?.message || '');
    if (err?.type === 'peer-unavailable') {
      if (errMsg.includes(DIR_PEER_ID)) {
        dirSyncInFlight = false;
        tryClaimDirectoryPeer();
        return;
      }
      if (activeJoinCode) {
        if (joinTimeout) {
          clearTimeout(joinTimeout);
          joinTimeout = null;
        }
        cleanupGuestConn();
        emit({ type: 'error', message: 'Aucun salon actif trouvé pour ce code.' });
      }
      return;
    }
    if (adapter.readyState === WebSocket.CONNECTING) {
      if (openTimeout) {
        clearTimeout(openTimeout);
        openTimeout = null;
      }
      adapter.readyState = WebSocket.CLOSED;
      adapter.onerror?.(new Event('error'));
      adapter.onclose?.({} as CloseEvent);
    }
  });

  clientPeer.on('disconnected', () => {
    if (!closed && clientPeer && !clientPeer.destroyed) {
      try {
        clientPeer.reconnect();
      } catch {
        // Ignore
      }
    }
  });

  return adapter as unknown as WebSocket;
}
