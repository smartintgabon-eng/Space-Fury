/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Users, X, Plus, Key, LogIn, Sparkles, Send, Shield, Zap, AlertCircle, HelpCircle, RefreshCw, Wifi, Radio, Infinity as InfinityIcon, Skull } from 'lucide-react';
import { GameMode } from '../types';
import { playSound } from '../utils/audio';
import { createPeerJsMultiplayerSocket } from '../utils/peerMultiplayer';

interface PlayerInfo {
  username: string;
  shipId: string;
  shipLevel?: number;
  isHost: boolean;
  lives: number;
  score: number;
  x: number;
  y: number;
  activePowerups: string[];
}

interface MultiplayerMenuProps {
  username: string;
  selectedShipId: string;
  shipUpgradeLevel: number;
  onClose: () => void;
  onStartMultiplayerGame: (
    mode: 'coop' | 'pvp',
    roomCode: string,
    isHost: boolean,
    players: PlayerInfo[],
    ws: WebSocket,
    gameMode: GameMode
  ) => void;
}

export const MultiplayerMenu: React.FC<MultiplayerMenuProps> = ({
  username,
  selectedShipId,
  shipUpgradeLevel,
  onClose,
  onStartMultiplayerGame,
}) => {
  const [activePane, setActivePane] = useState<'selection' | 'lobby'>('selection');
  const [gameMode, setGameMode] = useState<'coop' | 'pvp'>('coop');
  const [createGameMode, setCreateGameMode] = useState<GameMode>('infinite');
  const [coopGameMode, setCoopGameMode] = useState<GameMode>('infinite');
  const [roomCodeInput, setRoomCodeInput] = useState('');
  const [roomNameInput, setRoomNameInput] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [statusMsg, setStatusMsg] = useState('Connexion au serveur...');
  const [connectionState, setConnectionState] = useState<'connecting' | 'connected' | 'reconnecting' | 'disconnected'>('connecting');
  
  // Real-time states
  const [onlinePlayers, setOnlinePlayers] = useState<string[]>([]);
  const [openRooms, setOpenRooms] = useState<{ code: string; roomName?: string; mode: 'coop' | 'pvp'; gameMode?: GameMode; hostName: string; playerCount: number }[]>([]);
  const [roomCode, setRoomCode] = useState<string | null>(null);
  const [roomName, setRoomName] = useState<string | null>(null);
  const [roomPlayers, setRoomPlayers] = useState<PlayerInfo[]>([]);
  const [invitations, setInvitations] = useState<{ host: string; code: string; roomName?: string; mode: 'coop' | 'pvp'; gameMode?: GameMode }[]>([]);
  const [discoveredLanRooms, setDiscoveredLanRooms] = useState<{ code: string; roomName?: string; mode: 'coop' | 'pvp'; gameMode?: GameMode; hostName: string; playerCount: number }[]>([]);
  const [isCloudP2PMode, setIsCloudP2PMode] = useState(false);

  const wsRef = useRef<WebSocket | null>(null);
  const hasStartedRef = useRef(false);
  const isUnmountedRef = useRef(false);
  const authConfirmedRef = useRef(false);
  const roomCodeRef = useRef<string | null>(null);
  const roomPlayersRef = useRef<PlayerInfo[]>([]);
  const coopGameModeRef = useRef<GameMode>('infinite');
  const reconnectAttemptRef = useRef(0);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const heartbeatTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const connectTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const activeAbortRef = useRef<AbortController | null>(null);

  const clearTimers = () => {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (heartbeatTimerRef.current) {
      clearInterval(heartbeatTimerRef.current);
      heartbeatTimerRef.current = null;
    }
    if (connectTimeoutRef.current) {
      clearTimeout(connectTimeoutRef.current);
      connectTimeoutRef.current = null;
    }
  };

  const cleanupCurrentSocket = () => {
    if (activeAbortRef.current) {
      activeAbortRef.current.abort();
      activeAbortRef.current = null;
    }
    if (wsRef.current) {
      try {
        wsRef.current.onopen = null;
        wsRef.current.onmessage = null;
        wsRef.current.onerror = null;
        wsRef.current.onclose = null;
        if (wsRef.current.readyState === WebSocket.OPEN || wsRef.current.readyState === WebSocket.CONNECTING) {
          wsRef.current.close();
        }
      } catch {
        // Ignore close errors
      }
      wsRef.current = null;
    }
  };

  const handleServerMessage = (rawData: string, targetSocket: WebSocket) => {
    if (isUnmountedRef.current || wsRef.current !== targetSocket) return;
    try {
      const data = JSON.parse(rawData);

      switch (data.type) {
        case 'pong':
          break;

        case 'auth_ok': {
          authConfirmedRef.current = true;
          if (connectTimeoutRef.current) {
            clearTimeout(connectTimeoutRef.current);
            connectTimeoutRef.current = null;
          }
          reconnectAttemptRef.current = 0;
          const isP2P = Boolean((targetSocket as unknown as { __isP2P?: boolean }).__isP2P);
          setIsCloudP2PMode(isP2P);
          setConnectionState('connected');
          setErrorMsg('');
          setStatusMsg(
            isP2P
              ? `Connecté (Cloud Vercel P2P • ${data.username || username}) — OK`
              : `Connecté au serveur (${data.username || username}) — OK`
          );
          if (roomCodeRef.current) {
            roomCodeRef.current = null;
            roomPlayersRef.current = [];
            setRoomCode(null);
            setRoomName(null);
            setRoomPlayers([]);
            setActivePane('selection');
          }
          if (targetSocket.readyState === WebSocket.OPEN) {
            try {
              targetSocket.send(JSON.stringify({ type: 'get_online_players' }));
              targetSocket.send(JSON.stringify({ type: 'get_open_rooms' }));
              targetSocket.send(JSON.stringify({ type: 'discover_local_rooms' }));
            } catch {
              // Ignore transient send errors
            }
          }
          break;
        }

        case 'online_players':
          setOnlinePlayers((Array.isArray(data.players) ? data.players : []).filter((name: string) => name !== username));
          break;

        case 'open_rooms':
          setOpenRooms(Array.isArray(data.rooms) ? data.rooms : []);
          break;

        case 'room_created':
        case 'room_joined': {
          const nextPlayers: PlayerInfo[] = Array.isArray(data.players) ? data.players : [];
          const nextCoopMode: GameMode = data.gameMode === 'raid' ? 'raid' : 'infinite';
          const hostName = nextPlayers.find((p) => p.isHost)?.username || 'Inconnu';
          const resolvedRoomName = String(data.roomName || '').trim() || `Salon de ${hostName}`;
          const resolvedCode = String(data.code || '').toUpperCase().trim() || null;
          roomCodeRef.current = resolvedCode;
          roomPlayersRef.current = nextPlayers;
          coopGameModeRef.current = nextCoopMode;
          setRoomCode(resolvedCode);
          if (resolvedCode) {
            setRoomCodeInput(resolvedCode);
          }
          setRoomName(resolvedRoomName);
          setRoomPlayers(nextPlayers);
          setCoopGameMode(nextCoopMode);
          setGameMode('coop');
          setActivePane('lobby');
          setErrorMsg('');
          if (data.type === 'room_created') {
            setStatusMsg(
              data.isAutoWifi
                ? `📡 Connecté au réseau local (${resolvedRoomName})`
                : `Salon « ${resolvedRoomName} » créé : CODE ${resolvedCode}`
            );
          } else {
            setStatusMsg(`Salon « ${resolvedRoomName} » rejoint : CODE ${resolvedCode}`);
          }
          playSound('powerup');
          break;
        }

        case 'local_rooms_discovered':
          setDiscoveredLanRooms(Array.isArray(data.rooms) ? data.rooms : []);
          break;

        case 'player_joined': {
          const nextPlayers: PlayerInfo[] = Array.isArray(data.players) ? data.players : [];
          const nextCoopMode: GameMode = data.gameMode === 'raid' ? 'raid' : 'infinite';
          roomPlayersRef.current = nextPlayers;
          coopGameModeRef.current = nextCoopMode;
          if (data.roomName) {
            setRoomName(String(data.roomName));
          }
          setRoomPlayers(nextPlayers);
          setCoopGameMode(nextCoopMode);
          setStatusMsg(`${data.newPlayer} a rejoint le salon !`);
          playSound('collect');
          break;
        }

        case 'player_left': {
          const nextPlayers: PlayerInfo[] = Array.isArray(data.players) ? data.players : [];
          roomPlayersRef.current = nextPlayers;
          setRoomPlayers(nextPlayers);
          setStatusMsg(`${data.username} a quitté le salon.`);
          playSound('shield_break');
          break;
        }

        case 'room_mode_changed': {
          const nextCoopMode: GameMode = data.gameMode === 'raid' ? 'raid' : 'infinite';
          coopGameModeRef.current = nextCoopMode;
          setCoopGameMode(nextCoopMode);
          playSound('collect');
          break;
        }

        case 'invited':
          setInvitations((prev) => {
            if (prev.some((inv) => inv.code === data.code)) return prev;
            playSound('powerup');
            return [
              ...prev,
              {
                host: data.host,
                code: data.code,
                roomName: data.roomName,
                mode: data.mode === 'pvp' ? 'pvp' : 'coop',
                gameMode: data.gameMode === 'raid' ? 'raid' : 'infinite',
              },
            ];
          });
          break;

        case 'game_started': {
          playSound('powerup');
          if (wsRef.current) {
            hasStartedRef.current = true;
            clearTimers();
            const finalCode = data.code || roomCodeRef.current || '';
            const finalPlayers: PlayerInfo[] =
              Array.isArray(data.players) && data.players.length > 0
                ? data.players
                : roomPlayersRef.current;
            const amIHost = finalPlayers.some((p) => p.username === username && p.isHost);
            const finalGameMode: GameMode =
              data.gameMode === 'raid'
                ? 'raid'
                : data.gameMode === 'infinite'
                  ? 'infinite'
                  : coopGameModeRef.current;

            (wsRef.current as unknown as { __setFastPoll?: (fast: boolean) => void }).__setFastPoll?.(true);
            wsRef.current.onmessage = null;
            wsRef.current.onerror = null;
            wsRef.current.onclose = null;
            onStartMultiplayerGame('coop', finalCode, amIHost, finalPlayers, wsRef.current, finalGameMode);
          }
          break;
        }

        case 'error':
          setErrorMsg(data.message || 'Erreur du serveur multijoueur.');
          playSound('shield_break');
          break;

        default:
          break;
      }
    } catch (err) {
      console.error("Error reading multiplayer server response", err);
    }
  };

  const scheduleReconnect = (reasonText: string) => {
    if (isUnmountedRef.current || hasStartedRef.current) return;
    clearTimers();
    const attempt = reconnectAttemptRef.current;
    const delay = Math.min(8000, 1000 * Math.pow(2, attempt));
    reconnectAttemptRef.current = attempt + 1;
    setConnectionState('reconnecting');
    setStatusMsg(`${reasonText} Reconnexion dans ${Math.round(delay / 1000)}s...`);

    reconnectTimerRef.current = setTimeout(() => {
      connectWebSocket(false);
    }, delay);
  };

  const getServerEndpoints = () => {
    const rawCustomUrl = ((import.meta as any).env?.VITE_MP_SERVER_URL as string | undefined)?.trim() || '';
    const apiBase = rawCustomUrl ? rawCustomUrl.replace(/\/+$/, '') : '';
    let wsUrl: string;
    if (apiBase) {
      wsUrl = `${apiBase.replace(/^http/i, 'ws')}/multiplayer`;
    } else {
      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      wsUrl = `${protocol}//${window.location.host}/multiplayer`;
    }
    return { apiBase, wsUrl };
  };

  const connectCloudP2P = () => {
    if (isUnmountedRef.current || hasStartedRef.current) return;

    clearTimers();
    cleanupCurrentSocket();
    authConfirmedRef.current = false;
    setIsCloudP2PMode(true);
    setConnectionState(reconnectAttemptRef.current > 0 ? 'reconnecting' : 'connecting');
    setStatusMsg('Connexion au réseau Cloud Vercel (P2P)...');

    const p2pSocket = createPeerJsMultiplayerSocket(username);
    wsRef.current = p2pSocket;

    p2pSocket.onopen = () => {
      if (isUnmountedRef.current || wsRef.current !== p2pSocket) return;
      setStatusMsg(`Connecté (Cloud Vercel P2P • ${username}) — OK`);
    };

    p2pSocket.onmessage = (event) => {
      handleServerMessage(String(event.data), p2pSocket);
    };

    p2pSocket.onerror = () => {
      if (isUnmountedRef.current || hasStartedRef.current || wsRef.current !== p2pSocket) return;
      if (authConfirmedRef.current) {
        setErrorMsg('Connexion Cloud P2P instable. Reconnexion automatique...');
      }
    };

    p2pSocket.onclose = () => {
      if (isUnmountedRef.current || hasStartedRef.current || wsRef.current !== p2pSocket) return;
      scheduleReconnect('Réseau Cloud P2P indisponible.');
    };
  };

  const connectHttpBridge = async () => {
    if (isUnmountedRef.current || hasStartedRef.current) return;

    clearTimers();
    cleanupCurrentSocket();

    const { apiBase } = getServerEndpoints();
    const controller = new AbortController();
    activeAbortRef.current = controller;

    setConnectionState('connecting');
    setStatusMsg('Connexion sécurisée au serveur...');

    try {
      const res = await fetch(`${apiBase}/api/mp/connect`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username }),
        signal: controller.signal,
      });

      const contentType = res.headers.get('content-type') || '';
      if (!res.ok || !contentType.includes('application/json')) {
        if (!isUnmountedRef.current && !hasStartedRef.current && !controller.signal.aborted) {
          connectCloudP2P();
        }
        return;
      }

      const data = await res.json();
      if (!data?.ok || !data?.sessionId) {
        throw new Error(data?.error || 'Réponse serveur invalide');
      }

      if (isUnmountedRef.current || controller.signal.aborted) {
        fetch(`${apiBase}/api/mp/disconnect`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ sessionId: data.sessionId }),
          keepalive: true,
        }).catch(() => {});
        return;
      }

      const sessionId: string = data.sessionId;
      let closed = false;
      let pollTimer: ReturnType<typeof setTimeout> | null = null;
      let pollDelayMs = 400;
      let consecutiveFailures = 0;

      const dispatchIncoming = (messages: unknown[]) => {
        if (!Array.isArray(messages) || closed) return;
        for (const msg of messages) {
          if (closed) break;
          const fn = bridgeSocket.onmessage;
          if (fn) {
            fn({ data: JSON.stringify(msg) } as MessageEvent);
          }
        }
      };

      const pollLoop = async () => {
        if (closed || controller.signal.aborted) return;
        try {
          const pollRes = await fetch(`${apiBase}/api/mp/poll?sessionId=${encodeURIComponent(sessionId)}`, {
            signal: controller.signal,
          });
          if (!pollRes.ok) {
            throw new Error(`Poll HTTP ${pollRes.status}`);
          }
          const pollData = await pollRes.json();
          if (!pollData?.ok) {
            throw new Error('Session expirée');
          }
          consecutiveFailures = 0;
          dispatchIncoming(pollData.messages || []);
        } catch (err: any) {
          if (err?.name === 'AbortError' || closed) return;
          consecutiveFailures += 1;
          if (consecutiveFailures >= 3) {
            closed = true;
            bridgeSocket.readyState = WebSocket.CLOSED;
            bridgeSocket.onclose?.({} as CloseEvent);
            return;
          }
        }
        if (!closed && !controller.signal.aborted) {
          pollTimer = setTimeout(pollLoop, pollDelayMs);
        }
      };

      const bridgeSocket = {
        readyState: WebSocket.OPEN as number,
        onopen: null as ((ev: Event) => void) | null,
        onmessage: null as ((ev: MessageEvent) => void) | null,
        onerror: null as ((ev: Event) => void) | null,
        onclose: null as ((ev: CloseEvent) => void) | null,
        __setFastPoll: (fast: boolean) => {
          pollDelayMs = fast ? 75 : 400;
        },
        send: (rawPayload: string) => {
          if (closed) return;
          try {
            const payload = JSON.parse(rawPayload);
            fetch(`${apiBase}/api/mp/send`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ sessionId, payload }),
              signal: controller.signal,
            })
              .then((r) => (r.ok ? r.json() : Promise.reject(new Error(`Send HTTP ${r.status}`))))
              .then((sendData) => {
                if (sendData?.ok && Array.isArray(sendData.messages)) {
                  dispatchIncoming(sendData.messages);
                }
              })
              .catch((err: any) => {
                if (err?.name === 'AbortError' || closed) return;
              });
          } catch {
            // Ignore malformed JSON send
          }
        },
        close: () => {
          if (closed) return;
          closed = true;
          bridgeSocket.readyState = WebSocket.CLOSED;
          if (pollTimer) {
            clearTimeout(pollTimer);
            pollTimer = null;
          }
          controller.abort();
          fetch(`${apiBase}/api/mp/disconnect`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ sessionId }),
            keepalive: true,
          }).catch(() => {});
        },
      };

      const socketAsWs = bridgeSocket as unknown as WebSocket;
      wsRef.current = socketAsWs;
      authConfirmedRef.current = false;

      bridgeSocket.onmessage = (event) => {
        handleServerMessage(String(event.data), socketAsWs);
      };
      bridgeSocket.onerror = () => {
        if (isUnmountedRef.current || hasStartedRef.current || wsRef.current !== socketAsWs) return;
        setErrorMsg('Connexion instable avec le serveur. Reconnexion automatique...');
      };
      bridgeSocket.onclose = () => {
        if (isUnmountedRef.current || hasStartedRef.current || wsRef.current !== socketAsWs) return;
        scheduleReconnect('Serveur déconnecté.');
      };

      if (Array.isArray(data.messages)) {
        dispatchIncoming(data.messages);
      }
      bridgeSocket.send(JSON.stringify({ type: 'get_online_players' }));
      bridgeSocket.send(JSON.stringify({ type: 'get_open_rooms' }));
      bridgeSocket.send(JSON.stringify({ type: 'discover_local_rooms' }));

      pollTimer = setTimeout(pollLoop, pollDelayMs);
    } catch (err: any) {
      if (err?.name === 'AbortError' || isUnmountedRef.current || hasStartedRef.current) return;
      connectCloudP2P();
    }
  };

  const connectWebSocket = async (isManualRetry = false) => {
    if (isUnmountedRef.current || hasStartedRef.current) return;

    if (isManualRetry) {
      reconnectAttemptRef.current = 0;
    }

    clearTimers();
    cleanupCurrentSocket();
    authConfirmedRef.current = false;

    setConnectionState(reconnectAttemptRef.current > 0 ? 'reconnecting' : 'connecting');
    setStatusMsg(reconnectAttemptRef.current > 0 ? 'Reconnexion au serveur en cours...' : 'Connexion au serveur...');

    const { apiBase, wsUrl } = getServerEndpoints();

    // Probe /api/health to detect whether a SpaceFury backend is present (AI Studio / custom server)
    // or if we are running on a static host like Vercel (switch cleanly to Cloud P2P).
    const healthAbort = new AbortController();
    activeAbortRef.current = healthAbort;
    const healthTimeout = setTimeout(() => healthAbort.abort(), 1400);
    let hasDedicatedServer = false;

    try {
      const healthRes = await fetch(`${apiBase}/api/health`, {
        signal: healthAbort.signal,
        cache: 'no-store',
      });
      const contentType = healthRes.headers.get('content-type') || '';
      if (healthRes.ok && contentType.includes('application/json')) {
        const healthData = await healthRes.json();
        hasDedicatedServer = healthData?.status === 'ok';
      }
    } catch {
      hasDedicatedServer = false;
    } finally {
      clearTimeout(healthTimeout);
      if (activeAbortRef.current === healthAbort) {
        activeAbortRef.current = null;
      }
    }

    if (isUnmountedRef.current || hasStartedRef.current) return;

    if (!hasDedicatedServer) {
      connectCloudP2P();
      return;
    }

    setIsCloudP2PMode(false);

    let ws: WebSocket;
    try {
      ws = new WebSocket(wsUrl);
    } catch {
      void connectHttpBridge();
      return;
    }

    wsRef.current = ws;

    // Fallback immediately to HTTP Realtime Bridge if WS handshake or auth_ok takes too long
    connectTimeoutRef.current = setTimeout(() => {
      if (isUnmountedRef.current || hasStartedRef.current || wsRef.current !== ws || authConfirmedRef.current) {
        return;
      }
      void connectHttpBridge();
    }, 2200);

    ws.onopen = () => {
      if (isUnmountedRef.current || wsRef.current !== ws) return;
      setStatusMsg('Authentification pilote en cours...');
      try {
        ws.send(JSON.stringify({ type: 'auth', username }));
        ws.send(JSON.stringify({ type: 'get_online_players' }));
        ws.send(JSON.stringify({ type: 'get_open_rooms' }));
        ws.send(JSON.stringify({ type: 'discover_local_rooms' }));
      } catch {
        void connectHttpBridge();
        return;
      }

      heartbeatTimerRef.current = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) {
          try {
            ws.send(JSON.stringify({ type: 'ping' }));
          } catch {
            // Ignore transient heartbeat send errors
          }
        }
      }, 15000);
    };

    ws.onmessage = (event) => {
      handleServerMessage(String(event.data), ws);
    };

    ws.onerror = () => {
      if (isUnmountedRef.current || hasStartedRef.current || wsRef.current !== ws) return;
      if (!authConfirmedRef.current) {
        void connectHttpBridge();
      } else {
        setErrorMsg('Connexion instable avec le serveur. Reconnexion automatique...');
      }
    };

    ws.onclose = () => {
      if (isUnmountedRef.current || hasStartedRef.current || wsRef.current !== ws) return;
      if (heartbeatTimerRef.current) {
        clearInterval(heartbeatTimerRef.current);
        heartbeatTimerRef.current = null;
      }
      if (!authConfirmedRef.current) {
        void connectHttpBridge();
      } else {
        scheduleReconnect('Serveur déconnecté.');
      }
    };
  };

  // Initialize resilient connection when entering Multiplayer
  useEffect(() => {
    isUnmountedRef.current = false;
    hasStartedRef.current = false;
    connectWebSocket(true);

    return () => {
      isUnmountedRef.current = true;
      clearTimers();
      if (!hasStartedRef.current) {
        cleanupCurrentSocket();
      }
    };
  }, [username]);

  // Auto-scan for active games on the local network & automatically refresh open online rooms
  useEffect(() => {
    if (activePane !== 'selection' || connectionState !== 'connected') return;

    const triggerScan = () => {
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'discover_local_rooms' }));
        wsRef.current.send(JSON.stringify({ type: 'get_open_rooms' }));
        wsRef.current.send(JSON.stringify({ type: 'get_online_players' }));
      }
    };

    triggerScan();
    const intervalId = setInterval(triggerScan, 1500);
    return () => clearInterval(intervalId);
  }, [activePane, connectionState]);

  useEffect(() => {
    if (shipUpgradeLevel < 2 && createGameMode === 'raid') {
      setCreateGameMode('infinite');
    }
  }, [shipUpgradeLevel, createGameMode]);

  // Action: Connect via local wifi/hotspot automatically
  const handleAutoConnectLocal = () => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      setErrorMsg('Connexion au serveur en cours, veuillez patienter ou cliquer sur Reconnecter.');
      return;
    }
    setErrorMsg('');
    setStatusMsg('Recherche et connexion automatique réseau local...');
    playSound('collect');
    const chosenRoomName = roomNameInput.trim() || `Salon de ${username}`;
    const initialMode: GameMode = shipUpgradeLevel >= 2 ? createGameMode : 'infinite';

    wsRef.current.send(JSON.stringify({
      type: 'join_or_create_local',
      mode: 'coop',
      gameMode: initialMode,
      roomName: chosenRoomName,
      shipId: selectedShipId,
      shipLevel: shipUpgradeLevel,
    }));
  };

  // Action: Create Room
  const handleCreateRoom = () => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      setErrorMsg('Connexion au serveur en cours, veuillez patienter ou cliquer sur Reconnecter.');
      return;
    }
    setErrorMsg('');
    const chosenRoomName = roomNameInput.trim() || `Salon de ${username}`;
    const initialMode: GameMode = shipUpgradeLevel >= 2 ? createGameMode : 'infinite';
    setStatusMsg(`Création du salon « ${chosenRoomName} » en cours...`);
    wsRef.current.send(JSON.stringify({
      type: 'create_room',
      mode: 'coop',
      gameMode: initialMode,
      roomName: chosenRoomName,
      shipId: selectedShipId,
      shipLevel: shipUpgradeLevel,
    }));
  };

  // Action: Join Room (auto-fills code input when triggered from room list, waits for room_joined)
  const handleJoinRoom = (codeToJoin?: string) => {
    const targetCode = (codeToJoin || roomCodeInput).toUpperCase().trim();
    if (codeToJoin) {
      setRoomCodeInput(targetCode);
    }
    if (!targetCode) {
      setErrorMsg('Veuillez entrer un code de salon.');
      return;
    }
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
      setErrorMsg('Connexion au serveur en cours, veuillez patienter ou cliquer sur Reconnecter.');
      return;
    }
    setErrorMsg('');
    setStatusMsg(`Connexion au salon ${targetCode}...`);
    wsRef.current.send(JSON.stringify({
      type: 'join_room',
      code: targetCode,
      shipId: selectedShipId,
      shipLevel: shipUpgradeLevel,
    }));
  };

  // Action: Invite Player
  const handleInvitePlayer = (targetName: string) => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN || !roomCode) return;
    wsRef.current.send(JSON.stringify({
      type: 'invite_player',
      targetUsername: targetName
    }));
    setStatusMsg(`Invitation envoyée à ${targetName} !`);
    playSound('collect');
  };

  // Action: Accept Invite
  const handleAcceptInvite = (inv: { host: string; code: string; roomName?: string; mode: 'coop' | 'pvp'; gameMode?: GameMode }) => {
    if (inv.gameMode === 'raid' && shipUpgradeLevel < 2) {
      return;
    }
    setInvitations((prev) => prev.filter((i) => i.code !== inv.code));
    if (inv.mode === 'pvp') {
      setErrorMsg('Le mode Affrontement (PvP) est Coming Soon.');
      return;
    }
    setGameMode('coop');
    setRoomCodeInput(inv.code);
    handleJoinRoom(inv.code);
  };

  // Action: Decline Invite
  const handleDeclineInvite = (code: string) => {
    setInvitations((prev) => prev.filter((i) => i.code !== code));
    playSound('collect');
  };

  // Action: Select Coop Level Mode (Host only, Raid requires all ships Lv2+)
  const handleSelectCoopMode = (nextMode: GameMode) => {
    if (!isMeHost || !wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) return;
    if (nextMode === 'raid' && !allShipsRaidReady) return;
    coopGameModeRef.current = nextMode;
    setCoopGameMode(nextMode);
    playSound('collect');
    wsRef.current.send(JSON.stringify({
      type: 'set_room_game_mode',
      gameMode: nextMode,
    }));
  };

  // Action: Start Game (Host only)
  const handleStartGame = () => {
    if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN || !roomCode) return;
    const finalMode: GameMode = allShipsRaidReady && coopGameModeRef.current === 'raid' ? 'raid' : 'infinite';
    wsRef.current.send(JSON.stringify({
      type: 'start_game',
      gameMode: finalMode,
    }));
  };

  // Action: Leave Lobby
  const handleLeaveLobby = () => {
    if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify({
        type: 'leave_room'
      }));
    }
    roomCodeRef.current = null;
    roomPlayersRef.current = [];
    coopGameModeRef.current = 'infinite';
    setRoomCode(null);
    setRoomName(null);
    setRoomCodeInput('');
    setRoomPlayers([]);
    setCoopGameMode('infinite');
    setActivePane('selection');
    setErrorMsg('');
    playSound('collect');
  };

  const currentHost = roomPlayers.find((p) => p.isHost);
  const isMeHost = currentHost?.username === username;
  const isLocalShipRaidReady = shipUpgradeLevel >= 2;
  const allShipsRaidReady = roomPlayers.length > 0 && roomPlayers.every((p) => (p.shipLevel ?? 0) >= 2);
  const normalizedCodeInput = roomCodeInput.toUpperCase().trim();
  const matchedCodeRoom = normalizedCodeInput
    ? [...openRooms, ...discoveredLanRooms].find((r) => r.code.toUpperCase() === normalizedCodeInput)
    : undefined;
  const isCodeJoinRaidBlocked = Boolean(matchedCodeRoom && matchedCodeRoom.gameMode === 'raid' && !isLocalShipRaidReady);

  return (
    <div className="absolute inset-0 bg-slate-950/95 z-40 flex flex-col justify-between p-6 font-rajdhani overflow-y-auto">
      {/* Top Bar Navigation */}
      <div className="flex justify-between items-center pb-3 border-b border-slate-900 shrink-0">
        <div className="flex items-center gap-2">
          <Users className="w-6 h-6 text-cyan-400" />
          <h2 className="text-xl font-black font-orbitron text-cyan-400 tracking-wider">
            MULTIJOUEUR GALACTIQUE
          </h2>
        </div>
        <button
          onClick={() => {
            playSound('collect');
            onClose();
          }}
          className="text-slate-400 hover:text-white hover:scale-110 transition-transform cursor-pointer"
        >
          <X className="w-6 h-6" />
        </button>
      </div>

      {/* Connection and System Status Indicators */}
      {statusMsg && (
        <div className="my-1.5 px-3 py-1.5 bg-slate-900/70 border border-slate-800 rounded-xl text-[10px] font-bold text-slate-300 flex items-center justify-between gap-2 shrink-0 animate-fade-in">
          <div className="flex items-center gap-1.5">
            <div
              className={`w-2 h-2 rounded-full ${
                connectionState === 'connected'
                  ? 'bg-emerald-500 animate-pulse'
                  : connectionState === 'reconnecting' || connectionState === 'connecting'
                    ? 'bg-amber-400 animate-ping'
                    : 'bg-red-500'
              }`}
            />
            <span>{statusMsg}</span>
          </div>
          {connectionState === 'connected' ? (
            <span className="px-2 py-0.5 bg-emerald-500/20 border border-emerald-500/40 text-emerald-300 rounded-lg text-[9px] font-orbitron uppercase tracking-wider shrink-0">
              OK
            </span>
          ) : (
            <button
              onClick={() => {
                playSound('collect');
                connectWebSocket(true);
              }}
              className="px-2 py-0.5 bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-500/40 text-cyan-300 rounded-lg text-[9px] font-orbitron uppercase tracking-wider cursor-pointer shrink-0"
            >
              Reconnecter
            </button>
          )}
        </div>
      )}

      {errorMsg && (
        <div className="my-1.5 px-3 py-2 bg-red-950/40 border border-red-500/20 rounded-xl text-xs font-bold text-red-400 flex items-center gap-2 shrink-0 animate-fade-in">
          <AlertCircle className="w-4 h-4 shrink-0" />
          {errorMsg}
        </div>
      )}

      {/* CORE INTERACTIVE PANES */}
      <div className="flex-1 my-3 overflow-y-auto max-h-[460px] flex flex-col justify-start">
        <AnimatePresence mode="wait">
          {activePane === 'selection' ? (
            <motion.div
              key="selection"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              className="space-y-4 w-full max-w-md mx-auto"
            >
              {/* Live Invitations Panel */}
              {invitations.length > 0 && (
                <div className="space-y-2">
                  <span className="text-[10px] text-yellow-500 font-black uppercase tracking-widest block text-left ml-1 animate-pulse">
                    🔔 INVITATIONS EN ATTENTE ({invitations.length}) :
                  </span>
                  {invitations.map((inv) => {
                    const isInvRaid = inv.gameMode === 'raid';
                    const isInvRaidBlocked = isInvRaid && !isLocalShipRaidReady;
                    return (
                      <div
                        key={inv.code}
                        className="bg-gradient-to-r from-yellow-950/45 to-slate-900 border border-yellow-500/35 p-3 rounded-2xl flex justify-between items-center shadow-lg shadow-yellow-500/5 animate-bounce"
                      >
                        <div className="text-left">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="text-yellow-400 font-bold font-orbitron text-xs">
                              🚀 {inv.roomName || `Salon de ${inv.host}`}
                            </span>
                            <span
                              className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[8.5px] font-orbitron font-black uppercase ${
                                isInvRaid
                                  ? 'bg-red-950/80 text-red-300 border border-red-500/45'
                                  : 'bg-cyan-950/70 text-cyan-300 border border-cyan-500/35'
                              }`}
                            >
                              {isInvRaid ? <Skull className="w-2.5 h-2.5" /> : <InfinityIcon className="w-2.5 h-2.5" />}
                              {isInvRaid ? 'Raid' : 'Classique'}
                            </span>
                          </div>
                          <span className="text-slate-400 text-[10px] block font-semibold mt-0.5">
                            Hôte : {inv.host} • {inv.mode === 'coop' ? '🤝 COOP' : '⚔️ PVP'} (Code: {inv.code})
                          </span>
                        </div>
                        <div className="flex gap-2">
                          <button
                            onClick={() => handleDeclineInvite(inv.code)}
                            className="px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-slate-400 hover:text-white rounded-lg text-[10px] font-bold cursor-pointer transition-colors"
                          >
                            Refuser
                          </button>
                          <button
                            type="button"
                            disabled={isInvRaidBlocked}
                            onClick={isInvRaidBlocked ? undefined : () => handleAcceptInvite(inv)}
                            className={`px-3 py-1.5 rounded-lg text-[10px] font-black font-orbitron transition-all ${
                              isInvRaidBlocked
                                ? 'bg-red-600/85 border border-red-400/60 text-white/90 cursor-not-allowed'
                                : 'bg-yellow-500 hover:bg-yellow-400 text-slate-950 cursor-pointer'
                            }`}
                          >
                            Rejoindre
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}

              {/* Box 1: Create a room */}
              <div className="bg-slate-900 border border-slate-850 p-4 rounded-2xl text-left space-y-3.5">
                <span className="text-[10px] text-cyan-400 font-black uppercase tracking-widest block flex items-center gap-1">
                  <Plus className="w-3.5 h-3.5 text-cyan-400" />
                  1. Créer un salon de combat
                </span>

                <div>
                  <label className="text-[10px] text-slate-400 font-bold uppercase tracking-wider block mb-1">
                    Nom du salon (pour que vos amis vous reconnaissent)
                  </label>
                  <input
                    type="text"
                    value={roomNameInput}
                    onChange={(e) => setRoomNameInput(e.target.value)}
                    placeholder={`Salon de ${username}`}
                    maxLength={28}
                    className="w-full bg-slate-950 border-2 border-slate-800 focus:border-cyan-500/70 text-white rounded-xl px-3 py-2 text-sm focus:outline-none transition-all font-rajdhani font-bold placeholder:text-slate-600"
                  />
                </div>

                {/* Mode Selector */}
                <div className="grid grid-cols-2 gap-2">
                  <button
                    onClick={() => {
                      playSound('collect');
                      setGameMode('coop');
                    }}
                    className="py-2.5 rounded-xl border font-orbitron font-extrabold text-[11px] flex flex-col items-center justify-center cursor-pointer transition-all bg-cyan-950/40 border-cyan-400 text-cyan-300 shadow-[0_0_10px_rgba(6,182,212,0.15)]"
                  >
                    <span className="text-base">🤝 COOPÉRATIF</span>
                    <span className="text-[8px] opacity-65 uppercase font-bold tracking-widest mt-0.5">Combat côte-à-côte</span>
                  </button>
                  <button
                    type="button"
                    disabled
                    aria-disabled="true"
                    className="py-2.5 rounded-xl border font-orbitron font-extrabold text-[11px] flex flex-col items-center justify-center bg-slate-950/50 border-slate-800 text-slate-500 opacity-65 cursor-not-allowed"
                  >
                    <span className="text-base">⚔️ AFFRONTEMENT (PVP)</span>
                    <span className="text-[9px] text-amber-400 uppercase font-black tracking-widest mt-0.5">Coming Soon</span>
                  </button>
                </div>

                {/* Classic vs Raid Selector for Creation */}
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <span className="text-[10px] text-slate-400 font-bold uppercase tracking-wider">
                      Mode du salon
                    </span>
                    {!isLocalShipRaidReady && (
                      <span className="text-[9px] text-red-400 font-orbitron font-bold">
                        Raid : vaisseau Lv2+ requis
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        playSound('collect');
                        setCreateGameMode('infinite');
                      }}
                      className={`py-2 px-3 rounded-xl border font-orbitron font-black text-[11px] flex items-center justify-center gap-1.5 cursor-pointer transition-all ${
                        createGameMode === 'infinite'
                          ? 'bg-cyan-950/50 border-cyan-400 text-cyan-300 shadow-[0_0_10px_rgba(6,182,212,0.18)]'
                          : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700'
                      }`}
                    >
                      <InfinityIcon className="w-3.5 h-3.5 text-cyan-400" />
                      <span>Classique</span>
                    </button>

                    <button
                      type="button"
                      disabled={!isLocalShipRaidReady}
                      onClick={() => {
                        if (!isLocalShipRaidReady) return;
                        playSound('collect');
                        setCreateGameMode('raid');
                      }}
                      className={`py-2 px-3 rounded-xl border font-orbitron font-black text-[11px] flex items-center justify-center gap-1.5 transition-all ${
                        !isLocalShipRaidReady
                          ? 'bg-red-950/35 border-red-500/35 text-red-300/60 cursor-not-allowed'
                          : createGameMode === 'raid'
                            ? 'bg-red-950/55 border-red-500 text-red-300 shadow-[0_0_12px_rgba(239,68,68,0.22)] cursor-pointer'
                            : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-red-500/40 cursor-pointer'
                      }`}
                    >
                      <Skull className="w-3.5 h-3.5 text-red-400" />
                      <span>Raid</span>
                    </button>
                  </div>
                </div>

                <button
                  onClick={handleCreateRoom}
                  className="w-full bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-orbitron font-black text-xs py-3.5 rounded-xl shadow-lg shadow-cyan-500/20 tracking-widest uppercase cursor-pointer flex items-center justify-center gap-2 border border-cyan-300/20"
                >
                  <Plus className="w-4 h-4" />
                  Créer le salon
                </button>
              </div>

              {/* Box 2b: Open Online Rooms (Auto-refreshed live list) */}
              <div className="bg-slate-900 border border-slate-850 p-4 rounded-2xl text-left space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] text-amber-400 font-black uppercase tracking-widest flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                    Salons ouverts ({openRooms.length})
                  </span>
                  <div className="flex items-center gap-2">
                    <span className="flex items-center gap-1 text-[9px] text-emerald-400 font-orbitron font-bold uppercase tracking-wider">
                      <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                      Auto
                    </span>
                    <button
                      onClick={() => {
                        playSound('collect');
                        if (wsRef.current?.readyState === WebSocket.OPEN) {
                          wsRef.current.send(JSON.stringify({ type: 'get_open_rooms' }));
                        }
                      }}
                      className="text-[9px] text-slate-400 hover:text-cyan-300 font-orbitron uppercase tracking-wider flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Actualiser
                    </button>
                  </div>
                </div>

                {openRooms.length === 0 ? (
                  <div className="bg-slate-950/50 border border-slate-850 p-2.5 rounded-xl text-center text-[10px] text-slate-500 font-medium">
                    Aucun salon ouvert pour le moment. Dès qu'un ami crée un salon, il apparaît automatiquement ici !
                  </div>
                ) : (
                  <div className="space-y-1.5 max-h-[150px] overflow-y-auto">
                    {openRooms.map((openRoom) => {
                      const isRoomRaid = openRoom.gameMode === 'raid';
                      const isRaidBlocked = isRoomRaid && !isLocalShipRaidReady;
                      return (
                        <div
                          key={openRoom.code}
                          className={`bg-slate-950/85 border p-2.5 rounded-xl flex justify-between items-center gap-2 ${
                            isRoomRaid ? 'border-red-500/30' : 'border-amber-500/25'
                          }`}
                        >
                          <div className="text-left min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-white text-xs font-orbitron font-black truncate">
                                🚀 {openRoom.roomName || `Salon de ${openRoom.hostName}`}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[8.5px] font-orbitron font-black uppercase shrink-0 ${
                                  isRoomRaid
                                    ? 'bg-red-950/80 text-red-300 border border-red-500/45'
                                    : 'bg-cyan-950/70 text-cyan-300 border border-cyan-500/35'
                                }`}
                              >
                                {isRoomRaid ? <Skull className="w-2.5 h-2.5" /> : <InfinityIcon className="w-2.5 h-2.5" />}
                                {isRoomRaid ? 'Raid' : 'Classique'}
                              </span>
                            </div>
                            <span className="text-slate-400 text-[9.5px] block mt-0.5">
                              👤 {openRoom.hostName} • <span className="text-cyan-400 font-orbitron">{openRoom.code}</span> • {openRoom.playerCount}/6 pilotes
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={isRaidBlocked}
                            onClick={
                              isRaidBlocked
                                ? undefined
                                : () => {
                                    playSound('collect');
                                    setRoomCodeInput(openRoom.code);
                                    handleJoinRoom(openRoom.code);
                                  }
                            }
                            className={`font-orbitron font-black text-[9.5px] px-3 py-1.5 rounded-lg uppercase tracking-wider shrink-0 transition-colors ${
                              isRaidBlocked
                                ? 'bg-red-600/85 border border-red-400/60 text-white/90 cursor-not-allowed'
                                : 'bg-amber-500 hover:bg-amber-400 text-slate-950 cursor-pointer'
                            }`}
                          >
                            Rejoindre
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Box 2: Join with Code */}
              <div className="bg-slate-900 border border-slate-850 p-4 rounded-2xl text-left space-y-3">
                <span className="text-[10px] text-emerald-400 font-black uppercase tracking-widest block flex items-center gap-1">
                  <Key className="w-3.5 h-3.5 text-emerald-400" />
                  2. Rejoindre via code ami
                </span>

                <div className="flex gap-2">
                  <input
                    type="text"
                    value={roomCodeInput}
                    onChange={(e) => setRoomCodeInput(e.target.value)}
                    placeholder="Saisir le Code (Ex: AB8FK)"
                    maxLength={8}
                    className="flex-1 bg-slate-950 border-2 border-slate-800 focus:border-emerald-500/70 text-white rounded-xl px-3 py-2 text-sm focus:outline-none transition-all font-orbitron font-bold tracking-widest uppercase text-center placeholder:normal-case placeholder:font-normal placeholder:tracking-normal"
                  />
                  <button
                    type="button"
                    disabled={isCodeJoinRaidBlocked}
                    onClick={isCodeJoinRaidBlocked ? undefined : () => handleJoinRoom()}
                    className={`px-5 rounded-xl font-orbitron font-black text-xs uppercase tracking-wider flex items-center gap-1 shadow-lg ${
                      isCodeJoinRaidBlocked
                        ? 'bg-red-600/85 border border-red-400/60 text-white/90 cursor-not-allowed shadow-none'
                        : 'bg-emerald-600 hover:bg-emerald-500 text-white cursor-pointer shadow-emerald-500/10'
                    }`}
                  >
                    <LogIn className="w-4 h-4" />
                    Rejoindre
                  </button>
                </div>
              </div>

              {/* Box 3: Wi-Fi / Hotspot Auto Matchmaker */}
              <div className="bg-gradient-to-br from-slate-900 via-slate-900 to-cyan-950/15 border border-cyan-500/30 p-4 rounded-2xl text-left space-y-3 relative overflow-hidden">
                <div className="absolute top-2.5 right-2.5 flex items-center gap-1 px-1.5 py-0.5 rounded bg-cyan-500/20 text-cyan-400 border border-cyan-500/30 text-[7px] font-orbitron font-black tracking-widest animate-pulse">
                  📶 HORS-LIGNE
                </div>
                
                <span className="text-[10px] text-cyan-400 font-black uppercase tracking-widest block flex items-center gap-1.5">
                  <Wifi className="w-3.5 h-3.5 text-cyan-400" />
                  3. Jouer hors-ligne (Côte à côte)
                </span>
                
                <div className="text-[10px] text-slate-400 leading-relaxed space-y-1.5 bg-slate-950/40 p-2 rounded-lg border border-slate-800">
                  <p className="font-semibold text-cyan-500 mb-1">Pas d'Internet ? Utilisez la connexion directe :</p>
                  <p>1. <strong className="text-white">Activez votre Hotspot</strong> (Point d'accès mobile).</p>
                  <p>2. Demandez à votre ami de <strong className="text-white">s'y connecter en Wi-Fi</strong>.</p>
                  <p>3. Lancez la partie ou rejoignez un salon détecté automatiquement !</p>
                </div>

                {/* Discovered Lan Rooms Area */}
                {discoveredLanRooms.length > 0 ? (
                  <div className="space-y-1.5 my-2">
                    <span className="text-[8.5px] text-cyan-400 font-black uppercase tracking-wider block flex items-center gap-1">
                      <Radio className="w-3 h-3 text-cyan-400 animate-pulse" />
                      SALONS DÉTECTÉS SUR LE RÉSEAU :
                    </span>
                    {discoveredLanRooms.map((lanRoom) => {
                      const isLanRaid = lanRoom.gameMode === 'raid';
                      const isLanRaidBlocked = isLanRaid && !isLocalShipRaidReady;
                      return (
                        <div
                          key={lanRoom.code}
                          className={`bg-slate-950/80 border p-2 rounded-xl flex justify-between items-center gap-2 animate-fade-in ${
                            isLanRaid ? 'border-red-500/30' : 'border-cyan-500/20'
                          }`}
                        >
                          <div className="text-left min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-white text-xs font-orbitron font-bold truncate">
                                🚀 {lanRoom.roomName || `Salon de ${lanRoom.hostName}`}
                              </span>
                              <span
                                className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[8.5px] font-orbitron font-black uppercase shrink-0 ${
                                  isLanRaid
                                    ? 'bg-red-950/80 text-red-300 border border-red-500/45'
                                    : 'bg-cyan-950/70 text-cyan-300 border border-cyan-500/35'
                                }`}
                              >
                                {isLanRaid ? <Skull className="w-2.5 h-2.5" /> : <InfinityIcon className="w-2.5 h-2.5" />}
                                {isLanRaid ? 'Raid' : 'Classique'}
                              </span>
                            </div>
                            <span className="text-slate-400 text-[9px] block mt-0.5">
                              👤 {lanRoom.hostName} • {lanRoom.code} • {lanRoom.playerCount}/6 pilotes
                            </span>
                          </div>
                          <button
                            type="button"
                            disabled={isLanRaidBlocked}
                            onClick={
                              isLanRaidBlocked
                                ? undefined
                                : () => {
                                    playSound('collect');
                                    setRoomCodeInput(lanRoom.code);
                                    handleJoinRoom(lanRoom.code);
                                  }
                            }
                            className={`font-orbitron font-black text-[9px] px-2.5 py-1 rounded-lg uppercase transition-all tracking-wider shrink-0 ${
                              isLanRaidBlocked
                                ? 'bg-red-600/85 border border-red-400/60 text-white/90 cursor-not-allowed'
                                : 'bg-cyan-500 hover:bg-cyan-400 text-slate-950 cursor-pointer'
                            }`}
                          >
                            Rejoindre
                          </button>
                        </div>
                      );
                    })}
                  </div>
                ) : (
                  <div className="bg-slate-950/50 border border-slate-850 p-2 rounded-xl text-center text-[9.5px] text-slate-500 font-semibold flex items-center justify-center gap-1.5">
                    <Radio className="w-3.5 h-3.5 text-cyan-500/65 animate-pulse" />
                    Radar : Recherche active d'appareils sur le réseau...
                  </div>
                )}

                <button
                  onClick={handleAutoConnectLocal}
                  className="w-full bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-orbitron font-black text-xs py-3 rounded-xl shadow-lg shadow-cyan-500/10 tracking-widest uppercase cursor-pointer flex items-center justify-center gap-1.5 border border-cyan-300/15"
                >
                  <Wifi className="w-3.5 h-3.5 animate-pulse" />
                  CONNEXION AUTOMATIQUE WIFI / HOTSPOT
                </button>
              </div>

              {/* Waiting status panel */}
              <div className="bg-slate-900/45 border border-slate-850 p-3 rounded-xl text-center">
                <span className="text-[10px] text-slate-500 font-bold uppercase tracking-widest block">
                  👤 VOTRE COMPTE PILOTE : <span className="text-cyan-400 font-orbitron font-black">{username}</span>
                </span>
                <span className="text-[9px] text-slate-600 block mt-1">
                  Vous apparaissez connecté en ligne pour vos amis. Les salons ouverts s'actualisent automatiquement.
                </span>
              </div>
            </motion.div>
          ) : (
            <motion.div
              key="lobby"
              initial={{ opacity: 0, y: 15 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -15 }}
              className="space-y-4 w-full max-w-md mx-auto text-left"
            >
              {/* Room Header Panel */}
              <div className="bg-slate-900 border border-slate-850 p-4 rounded-2xl text-center space-y-2 relative overflow-hidden">
                <div className="absolute top-2 right-2 flex items-center gap-1.5">
                  <span
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[8px] font-orbitron font-black uppercase ${
                      coopGameMode === 'raid'
                        ? 'bg-red-950/80 text-red-300 border border-red-500/45'
                        : 'bg-cyan-950/70 text-cyan-300 border border-cyan-500/35'
                    }`}
                  >
                    {coopGameMode === 'raid' ? 'Raid' : 'Classique'}
                  </span>
                  <div className="flex items-center gap-1 px-1.5 py-0.5 rounded bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 text-[8px] font-orbitron font-black uppercase">
                    {gameMode === 'coop' ? '🤝 COOPÉRATIF' : '⚔️ AFFRONTEMENT (PVP)'}
                  </div>
                </div>

                {roomName && (
                  <div className="text-sm font-orbitron font-black text-white tracking-wide pt-1">
                    🚀 {roomName}
                  </div>
                )}
                
                <span className="text-slate-500 text-[10px] font-black uppercase tracking-widest block">CODE DU SALON</span>
                <h3 className="font-orbitron font-black text-4xl text-cyan-400 tracking-widest select-all uppercase">
                  {roomCode}
                </h3>
                <span className="text-[9.5px] text-slate-400 font-medium block">
                  Votre salon apparaît automatiquement dans la liste des salons ouverts (et vos amis peuvent aussi utiliser ce code).
                </span>
              </div>

              {/* Room Players list (Max 6) */}
              <div className="bg-slate-900 border border-slate-850 p-4 rounded-2xl space-y-3">
                <div className="flex justify-between items-center border-b border-slate-800 pb-2">
                  <span className="text-[10px] text-cyan-400 font-black uppercase tracking-widest flex items-center gap-1">
                    <Users className="w-3.5 h-3.5" />
                    Membres connectés ({roomPlayers.length} / 6)
                  </span>
                </div>

                <div className="space-y-2">
                  {roomPlayers.map((player) => (
                    <div
                      key={player.username}
                      className="bg-slate-950/80 border border-slate-850 p-2.5 rounded-xl flex justify-between items-center"
                    >
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold tracking-wide text-white">
                          👤 {player.username} {player.username === username && <span className="text-cyan-400 text-xs font-bold font-orbitron">(Moi)</span>}
                        </span>
                        {player.isHost && (
                          <span className="bg-amber-500/15 text-yellow-500 border border-yellow-500/20 px-1.5 py-0.5 rounded text-[8px] font-bold font-orbitron">HÔTE</span>
                        )}
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="text-[9px] text-slate-400 font-semibold uppercase tracking-wider bg-slate-900 px-2 py-0.5 rounded">
                          {player.shipId.split('-').join(' ')}
                        </span>
                        <span
                          className={`text-[9px] font-orbitron font-bold px-1.5 py-0.5 rounded ${
                            (player.shipLevel ?? 0) >= 2
                              ? 'bg-emerald-500/15 text-emerald-400 border border-emerald-500/30'
                              : 'bg-slate-900 text-slate-500 border border-slate-800'
                          }`}
                        >
                          Lv{player.shipLevel ?? 0}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Niveau / Mode Coop Selector (Always visible in lobby; Host can switch freely before launch, Raid requires all ships Lv2+) */}
              <div className="bg-slate-900 border border-slate-850 p-4 rounded-2xl space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] text-cyan-400 font-black uppercase tracking-widest">
                    Mode du salon Coop
                  </span>
                  {allShipsRaidReady ? (
                    <span className="text-[9px] text-emerald-400 font-orbitron font-bold">
                      {isMeHost ? 'Modifiable jusqu’au lancement' : 'Tous Lv2+ • Raid prêt'}
                    </span>
                  ) : (
                    <span className="text-[9px] text-red-400 font-orbitron font-bold">
                      Raid bloqué : tous Lv2+ requis
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    disabled={!isMeHost}
                    onClick={() => handleSelectCoopMode('infinite')}
                    className={`py-2.5 px-3 rounded-xl border font-orbitron font-black text-[11px] flex flex-col items-center gap-1 transition-all ${
                      coopGameMode === 'infinite'
                        ? 'bg-cyan-950/50 border-cyan-400 text-cyan-300 shadow-[0_0_10px_rgba(6,182,212,0.18)]'
                        : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700'
                    } ${isMeHost ? 'cursor-pointer' : 'cursor-default opacity-85'}`}
                  >
                    <InfinityIcon className="w-4 h-4 text-cyan-400" />
                    <span>Classique</span>
                    <span className="text-[8px] font-rajdhani font-semibold opacity-75">Infini</span>
                  </button>

                  <button
                    type="button"
                    disabled={!isMeHost || !allShipsRaidReady}
                    onClick={() => handleSelectCoopMode('raid')}
                    className={`py-2.5 px-3 rounded-xl border font-orbitron font-black text-[11px] flex flex-col items-center gap-1 transition-all ${
                      !allShipsRaidReady
                        ? 'bg-red-950/35 border-red-500/35 text-red-300/60 cursor-not-allowed'
                        : coopGameMode === 'raid'
                          ? 'bg-red-950/50 border-red-500 text-red-300 shadow-[0_0_12px_rgba(239,68,68,0.22)]'
                          : 'bg-slate-950/60 border-slate-800 text-slate-400 hover:border-slate-700'
                    } ${isMeHost && allShipsRaidReady ? 'cursor-pointer' : !allShipsRaidReady ? 'cursor-not-allowed' : 'cursor-default opacity-85'}`}
                  >
                    <Skull className="w-4 h-4 text-red-400" />
                    <span>Raid</span>
                    <span className="text-[8px] font-rajdhani font-semibold text-amber-400">
                      {allShipsRaidReady ? 'Survie extrême' : 'Lv2+ requis'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Invite Online Friends Panel (Host only, and if there are online users) */}
              {isMeHost && (
                <div className="bg-slate-900 border border-slate-850 p-4 rounded-2xl space-y-2.5">
                  <span className="text-[10px] text-yellow-500 font-black uppercase tracking-widest block">
                    ⚡ INVITER DES AMIS EN LIGNE :
                  </span>
                  
                  {onlinePlayers.length === 0 ? (
                    <div className="text-center py-2 text-[10.5px] text-slate-600 font-medium bg-slate-950/50 rounded-xl px-2">
                      {isCloudP2PMode
                        ? 'En mode Cloud Vercel P2P, partagez directement le code du salon ci-dessus avec vos amis.'
                        : 'Aucun ami disponible en ligne pour l\'instant...'}
                    </div>
                  ) : (
                    <div className="space-y-2 max-h-[140px] overflow-y-auto">
                      {onlinePlayers.map((name) => {
                        // Check if already in room
                        const isInRoom = roomPlayers.some(p => p.username === name);
                        if (isInRoom) return null;
                        
                        return (
                          <div
                            key={name}
                            className="bg-slate-950/90 border border-slate-850 px-3 py-2 rounded-xl flex justify-between items-center"
                          >
                            <span className="text-xs font-bold text-slate-300">👤 {name}</span>
                            <button
                              onClick={() => handleInvitePlayer(name)}
                              className="px-2.5 py-1 bg-yellow-500 hover:bg-yellow-400 text-slate-950 rounded-lg text-[9px] font-black font-orbitron tracking-widest uppercase cursor-pointer"
                            >
                              Inviter
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Control Action buttons */}
              <div className="grid grid-cols-2 gap-3 pt-2">
                <button
                  onClick={handleLeaveLobby}
                  className="bg-slate-900 hover:bg-slate-800 border border-slate-800 text-slate-400 hover:text-slate-200 font-bold py-3.5 rounded-xl text-xs uppercase cursor-pointer text-center"
                >
                  Quitter le salon
                </button>

                {isMeHost ? (
                  <button
                    onClick={handleStartGame}
                    disabled={roomPlayers.length < 2}
                    className={`font-orbitron font-black text-xs py-3.5 rounded-xl shadow-lg tracking-widest uppercase cursor-pointer text-center border ${
                      roomPlayers.length >= 2
                        ? 'bg-gradient-to-r from-red-600 to-orange-500 hover:from-red-500 hover:to-orange-400 text-white border-red-500/20 shadow-red-500/10'
                        : 'bg-slate-800/80 text-slate-500 border-slate-850 shadow-none cursor-not-allowed'
                    }`}
                  >
                    {roomPlayers.length >= 2 ? (
                      <span className="flex items-center justify-center gap-1.5">
                        LANCER LE VOL <Send className="w-3.5 h-3.5" />
                      </span>
                    ) : (
                      'Attente d\'amis...'
                    )}
                  </button>
                ) : (
                  <div className="bg-slate-950/60 border border-slate-850 p-2.5 rounded-xl text-center text-[10px] font-bold text-slate-500 flex items-center justify-center">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin mr-1 text-slate-500" />
                    L'hôte lance le vol...
                  </div>
                )}
              </div>

              {/* Multi-player setup rules summary */}
              <div className="p-2 bg-slate-950/45 border border-slate-900 rounded-lg text-[8.5px] text-slate-500 leading-relaxed text-center">
                💡 COOPÉRATIF : Retrouvez exactement votre vaisseau, vos améliorations d'Atelier, vos Talents, Power-Ups et Boss du mode Solo !
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Bottom Legal bar */}
      <div className="border-t border-slate-900 pt-3 flex justify-center text-[8.5px] text-slate-600 shrink-0">
        SpaceFury Matchmaking Engine © 2026 • Port 3000 Ingress Secure Socket
      </div>
    </div>
  );
};
