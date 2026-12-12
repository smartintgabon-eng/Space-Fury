/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import Peer, { DataConnection } from 'peerjs';

export interface PeerPlayerInfo {
  username: string;
  shipId: string;
  isHost: boolean;
  lives: number;
  score: number;
  x: number;
  y: number;
  activePowerups: string[];
}

const ROOM_PREFIX = 'sf-coop-v1-';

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

export function createPeerJsMultiplayerSocket(username: string): WebSocket {
  let closed = false;
  let clientPeer: Peer | null = null;
  let roomPeer: Peer | null = null;
  let guestConn: DataConnection | null = null;
  let hostRoomCode: string | null = null;
  let roomStatus: 'lobby' | 'playing' = 'lobby';
  let myShipId = 'neon-cyan';
  let joinTimeout: ReturnType<typeof setTimeout> | null = null;
  let openTimeout: ReturnType<typeof setTimeout> | null = null;

  const guestConnections = new Map<DataConnection, PeerPlayerInfo>();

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

  const cleanupHostRoom = () => {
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

  const startHostRoom = (shipId: string, attempt = 0) => {
    cleanupHostRoom();
    cleanupGuestConn();
    myShipId = shipId || 'neon-cyan';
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
        mode: 'coop',
        players: getRoomPlayersList(myShipId),
      });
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

          const guestPlayer: PeerPlayerInfo = {
            username: guestName,
            shipId: String(msg.shipId || 'neon-cyan'),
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
            mode: 'coop',
            players: playersList,
          });

          const joinNotice = {
            type: 'player_joined',
            players: playersList,
            newPlayer: guestName,
            mode: 'coop',
          };
          broadcastToGuests(joinNotice, conn);
          emit(joinNotice);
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
        startHostRoom(shipId, attempt + 1);
        return;
      }
      emit({ type: 'error', message: 'Erreur lors de la création du salon P2P.' });
    });
  };

  const joinGuestRoom = (rawCode: string, shipId: string) => {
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
    myShipId = shipId || 'neon-cyan';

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
      });
    });

    conn.on('data', (raw: any) => {
      if (closed || guestConn !== conn) return;
      const msg = typeof raw === 'string' ? (() => { try { return JSON.parse(raw); } catch { return null; } })() : raw;
      if (!msg || typeof msg !== 'object') return;
      if (msg.type === 'room_joined' || msg.type === 'error') {
        joined = true;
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
          emit({ type: 'open_rooms', rooms: [] });
          break;
        case 'discover_local_rooms':
          emit({ type: 'local_rooms_discovered', rooms: [] });
          break;
        case 'create_room':
        case 'join_or_create_local':
          if (msg.mode === 'pvp') {
            emit({ type: 'error', message: 'Le mode Affrontement (PvP) est bientôt disponible (Coming Soon).' });
            return;
          }
          startHostRoom(String(msg.shipId || 'neon-cyan'));
          break;
        case 'join_room':
          joinGuestRoom(String(msg.code || ''), String(msg.shipId || 'neon-cyan'));
          break;
        case 'start_game':
          if (roomPeer && hostRoomCode) {
            roomStatus = 'playing';
            const startPayload = {
              type: 'game_started',
              mode: 'coop' as const,
              code: hostRoomCode,
              players: getRoomPlayersList(myShipId),
            };
            broadcastToGuests(startPayload);
            emit(startPayload);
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
      cleanupHostRoom();
      cleanupGuestConn();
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
  });

  clientPeer.on('error', (err: any) => {
    if (closed) return;
    if (err?.type === 'peer-unavailable') {
      if (joinTimeout) {
        clearTimeout(joinTimeout);
        joinTimeout = null;
      }
      cleanupGuestConn();
      emit({ type: 'error', message: 'Aucun salon actif trouvé pour ce code.' });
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
