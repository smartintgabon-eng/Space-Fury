/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { Shield, Heart, Zap, Play, Award, Volume2, Users, Flame, Star, AlertCircle } from 'lucide-react';
import { playSound } from '../utils/audio';
import { motion, AnimatePresence } from 'motion/react';

interface PlayerInfo {
  username: string;
  shipId: string;
  isHost: boolean;
  lives: number;
  score: number;
  x: number;
  y: number;
  activePowerups: string[];
  dead?: boolean;
}

interface CustomLaser {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  radius: number;
  owner: string;
  damage: number;
}

interface CustomHazard {
  id: string;
  x: number;
  y: number;
  radius: number;
  speed: number;
  angle: number;
  color: string;
  hType: 'asteroid' | 'comet' | 'spaceDebris';
  maxHp: number;
  hp: number;
}

interface CustomGem {
  id: string;
  x: number;
  y: number;
  radius: number;
  speed: number;
  value: number;
  color: string;
}

interface CustomPowerUp {
  id: string;
  x: number;
  y: number;
  radius: number;
  speed: number;
  type: 'shield' | 'magnet' | 'slowmo' | 'repair' | 'shoot';
  color: string;
}

interface CustomParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
  decay: number;
}

interface StarBg {
  x: number;
  y: number;
  size: number;
  speed: number;
  color: string;
}

interface CenterPlatform {
  id: number;
  y: number;
  x: number; // calculated in render loop
  width: number;
  height: number;
  speed: number;
  phase: number;
}

interface MultiplayerGameCanvasProps {
  mode: 'coop' | 'pvp';
  roomCode: string;
  isHost: boolean;
  initialPlayers: PlayerInfo[];
  ws: WebSocket;
  onGameOver: () => void;
  myUsername: string;
  selectedShipId: string;
}

const SHIP_COLORS: Record<string, { color: string; glow: string }> = {
  'neon-cyan': { color: '#06b6d4', glow: '#22d3ee' },
  'neon-pink': { color: '#f9a8d4', glow: '#fce7f3' },
  'neon-gold': { color: '#f59e0b', glow: '#fbbf24' },
  'pinkie-jet': { color: '#ec4899', glow: '#f472b6' },
  'phoenix-vert': { color: '#84cc16', glow: '#eab308' },
  'eclair-diamant': { color: '#0ea5e9', glow: '#bae6fd' },
  'orion-jet': { color: '#f97316', glow: '#ef4444' },
  'faucon-4': { color: '#ffffff', glow: '#ef4444' },
  'split-fire': { color: '#f97316', glow: '#3b82f6' },
  'fire-light': { color: '#ff1e1e', glow: '#f87171' }
};

export const MultiplayerGameCanvas: React.FC<MultiplayerGameCanvasProps> = ({
  mode,
  roomCode,
  isHost,
  initialPlayers,
  ws,
  onGameOver,
  myUsername,
  selectedShipId,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  
  // Players local dictionary state
  const [players, setPlayers] = useState<PlayerInfo[]>(initialPlayers);
  const [isDead, setIsDead] = useState(false);
  const [gameResult, setGameResult] = useState<'victory' | 'defeat' | null>(null);
  const [connectionLost, setConnectionLost] = useState(false);

  // High-frequency vectors in refs for high-fidelity canvas loop
  const playersRef = useRef<Map<string, PlayerInfo>>(new Map());
  const lasers = useRef<CustomLaser[]>([]);
  const hazards = useRef<CustomHazard[]>([]);
  const gems = useRef<CustomGem[]>([]);
  const powerups = useRef<CustomPowerUp[]>([]);
  const particles = useRef<CustomParticle[]>([]);
  const starsBg = useRef<StarBg[]>([]);
  const centerPlatforms = useRef<CenterPlatform[]>([]);

  // Local client info refs
  const myPos = useRef({ x: 150, y: 500 });
  const myLives = useRef(3);
  const myScore = useRef(0);
  const myInvincibilityTimer = useRef(0);

  // Time loop timers
  const lastShotTime = useRef(0);
  const lastHostSpawnTime = useRef(0);
  const lastPosBroadcastTime = useRef(0);

  const safeWsSend = (payload: unknown) => {
    if (ws && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify(payload));
      } catch {
        // Ignore transient socket send failures
      }
    }
  };

  useEffect(() => {
    // Populate players map
    initialPlayers.forEach(p => {
      playersRef.current.set(p.username, {
        ...p,
        lives: 3,
        x: mode === 'pvp' ? 100 : 150,
        y: 400,
        dead: false
      });
    });

    const isMeLeft = mode === 'pvp' && getPvpTeam(myUsername) === 'left';
    myPos.current = {
      x: mode === 'pvp' ? (isMeLeft ? 70 : 310) : 180,
      y: 500
    };
    myLives.current = 3;
    myScore.current = 0;
    myInvincibilityTimer.current = 0;

    // Generate stars background
    const colors = ['#ffffff', '#cbd5e1', '#38bdf8', '#f472b6'];
    starsBg.current = Array.from({ length: 40 }, () => ({
      x: Math.random() * 380,
      y: Math.random() * 700,
      size: Math.random() * 2 + 0.5,
      speed: Math.random() * 2 + 0.5,
      color: colors[Math.floor(Math.random() * colors.length)]
    }));

    // Initialize 5 vertical rows/columns of platforms in the center zone for PvP
    if (mode === 'pvp') {
      centerPlatforms.current = Array.from({ length: 5 }, (_, i) => ({
        id: i,
        y: 100 + i * 110,
        x: 190, // computed dynamically
        width: 76,
        height: 18,
        speed: 1.2 + i * 0.35,
        phase: i * Math.PI / 2.5
      }));
    }

    // Keep socket alive with periodic JSON heartbeat during match
    const matchHeartbeat = setInterval(() => {
      safeWsSend({ type: 'ping' });
    }, 15000);

    // Connect WS listener
    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'pong') return;
        if (data.type === 'room_broadcast') {
          const payload = data.payload;
          const sender = data.from;

          if (payload.type === 'pos') {
            const p = playersRef.current.get(sender);
            if (p) {
              p.x = payload.x;
              p.y = payload.y;
              p.lives = payload.lives;
              p.score = payload.score;
              p.dead = payload.dead;
              playersRef.current.set(sender, p);
            }
          } else if (payload.type === 'shoot') {
            playSound('hit');
            lasers.current.push({
              id: Math.random().toString(),
              x: payload.x,
              y: payload.y,
              vx: payload.vx,
              vy: payload.vy,
              color: payload.color,
              radius: payload.radius || 4,
              owner: sender,
              damage: payload.damage || 25
            });
          } else if (payload.type === 'hit') {
            const victim = payload.target;
            const p = playersRef.current.get(victim);
            if (p) {
              p.lives = payload.lives;
              p.dead = payload.dead;
              playersRef.current.set(victim, p);
            }
            if (victim === myUsername) {
              myLives.current = payload.lives;
              if (payload.dead) {
                setIsDead(true);
                playSound('shield_break');
              } else {
                playSound('shield_break');
              }
            }
            // Trigger explosion particles at player hit coordinates
            createExplosion(payload.x, payload.y, '#f43f5e', 15);
          } else if (payload.type === 'spawn_hazard') {
            hazards.current.push(payload.hazard);
          } else if (payload.type === 'damage_hazard') {
            const h = hazards.current.find(x => x.id === payload.id);
            if (h) {
              h.hp = payload.hp;
              if (h.hp <= 0) {
                createExplosion(h.x, h.y, h.color, 12);
                hazards.current = hazards.current.filter(x => x.id !== payload.id);
              }
            }
          } else if (payload.type === 'spawn_gem') {
            gems.current.push(payload.gem);
          } else if (payload.type === 'collect_gem') {
            gems.current = gems.current.filter(g => g.id !== payload.id);
            playSound('collect');
          } else if (payload.type === 'spawn_powerup') {
            powerups.current.push(payload.powerup);
          } else if (payload.type === 'collect_powerup') {
            powerups.current = powerups.current.filter(p => p.id !== payload.id);
            playSound('powerup');
          }
        } else if (data.type === 'player_left') {
          playersRef.current.delete(data.username);
          setPlayers(data.players);
        }
      } catch (err) {
        console.error("Error parsing multiplayer state", err);
      }
    };

    ws.onerror = () => {
      setConnectionLost(true);
    };

    ws.onclose = () => {
      setConnectionLost(true);
    };

    return () => {
      clearInterval(matchHeartbeat);
      ws.onmessage = null;
      ws.onerror = null;
      ws.onclose = null;
    };
  }, [mode, initialPlayers, myUsername, ws]);

  // PvP side placement formula
  const getPvpTeam = (user: string): 'left' | 'right' => {
    const list = initialPlayers.map(p => p.username).sort();
    const idx = list.indexOf(user);
    return idx % 2 === 0 ? 'left' : 'right';
  };

  const createExplosion = (x: number, y: number, color: string, count = 10) => {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = Math.random() * 5 + 1;
      particles.current.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: Math.random() * 2.5 + 1,
        color,
        alpha: 1,
        decay: Math.random() * 0.05 + 0.02
      });
    }
  };

  // Main Canvas Render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;
    let localTime = 0;

    const gameLoop = () => {
      localTime += 16.67; // approx ms per frame
      if (myInvincibilityTimer.current > 0) {
        myInvincibilityTimer.current -= 16.67;
      }

      // Resize canvas to cover container
      const parent = canvas.parentElement;
      if (parent) {
        canvas.width = parent.clientWidth || 380;
        canvas.height = parent.clientHeight || 700;
      }

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // 1. Draw and scroll stars background
      starsBg.current.forEach(star => {
        star.y += star.speed;
        if (star.y > canvas.height) {
          star.y = 0;
          star.x = Math.random() * canvas.width;
        }
        ctx.fillStyle = star.color;
        ctx.beginPath();
        ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
        ctx.fill();
      });

      // 2. PvP center platform slide logic (at least 5 alternating rows passing in center)
      if (mode === 'pvp') {
        centerPlatforms.current.forEach(plat => {
          // Slide left and right within center zone (X: 38% to 62%)
          const minX = canvas.width * 0.34;
          const maxX = canvas.width * 0.66;
          const widthCenter = (minX + maxX) / 2;
          const amplitude = (maxX - minX) / 2 - plat.width / 2;

          // Alternating path cosine wave based on speed and localTime
          const direction = plat.id % 2 === 0 ? 1 : -1;
          plat.x = widthCenter + Math.cos((localTime / 1000) * plat.speed + plat.phase) * amplitude * direction;

          // Render platform with sleek neon style
          ctx.shadowBlur = 10;
          ctx.shadowColor = '#d946ef';
          ctx.fillStyle = '#1e1b4b';
          ctx.strokeStyle = '#d946ef';
          ctx.lineWidth = 2;

          // Draw platform rounded rect
          ctx.beginPath();
          ctx.roundRect(plat.x, plat.y, plat.width, plat.height, 6);
          ctx.fill();
          ctx.stroke();
          ctx.shadowBlur = 0;

          // Drawing moving shield indicator line
          ctx.strokeStyle = '#ec4899';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(plat.x + 4, plat.y + plat.height / 2);
          ctx.lineTo(plat.x + plat.width - 4, plat.y + plat.height / 2);
          ctx.stroke();
        });

        // Draw middle dividing line corridor
        ctx.strokeStyle = 'rgba(168, 85, 247, 0.15)';
        ctx.setLineDash([5, 10]);
        ctx.beginPath();
        ctx.moveTo(canvas.width * 0.38, 0);
        ctx.lineTo(canvas.width * 0.38, canvas.height);
        ctx.moveTo(canvas.width * 0.62, 0);
        ctx.lineTo(canvas.width * 0.62, canvas.height);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // 3. Spawning Space Hazards (Host client only spawns and synchronizes in Coop mode)
      if (mode === 'coop' && isHost && !isDead) {
        const now = Date.now();
        if (now - lastHostSpawnTime.current > 1800) {
          lastHostSpawnTime.current = now;
          const colors = ['#f43f5e', '#ec4899', '#f59e0b', '#3b82f6'];
          const hTypeOptions: ('asteroid' | 'comet' | 'spaceDebris')[] = ['asteroid', 'comet', 'spaceDebris'];
          
          const newHazard: CustomHazard = {
            id: Math.random().toString(),
            x: Math.random() * (canvas.width - 40) + 20,
            y: -50,
            radius: Math.random() * 15 + 10,
            speed: Math.random() * 2 + 1,
            angle: Math.random() * 0.4 - 0.2, // slightly angled down
            color: colors[Math.floor(Math.random() * colors.length)],
            hType: hTypeOptions[Math.floor(Math.random() * hTypeOptions.length)],
            maxHp: 50,
            hp: 50
          };

          // Add locally and sync
          hazards.current.push(newHazard);
          safeWsSend({
            type: 'broadcast_room',
            payload: { type: 'spawn_hazard', hazard: newHazard }
          });

          // Spawn Gem sometimes
          if (Math.random() < 0.6) {
            const newGem: CustomGem = {
              id: Math.random().toString(),
              x: Math.random() * (canvas.width - 40) + 20,
              y: -40,
              radius: 8,
              speed: Math.random() * 1.5 + 1.2,
              value: Math.random() < 0.2 ? 5 : 1,
              color: '#10b981'
            };
            gems.current.push(newGem);
            safeWsSend({
              type: 'broadcast_room',
              payload: { type: 'spawn_gem', gem: newGem }
            });
          }
        }
      }

      // 4. Update & Draw Lasers
      lasers.current.forEach((laser, idx) => {
        laser.x += laser.vx;
        laser.y += laser.vy;

        // Draw laser
        ctx.shadowBlur = 8;
        ctx.shadowColor = laser.color;
        ctx.fillStyle = laser.color;
        ctx.beginPath();
        ctx.arc(laser.x, laser.y, laser.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.shadowBlur = 0;

        // Collision: Laser hits Center platforms in PvP
        if (mode === 'pvp') {
          centerPlatforms.current.forEach(plat => {
            if (
              laser.x > plat.x &&
              laser.x < plat.x + plat.width &&
              laser.y > plat.y &&
              laser.y < plat.y + plat.height
            ) {
              createExplosion(laser.x, laser.y, '#d946ef', 6);
              lasers.current.splice(idx, 1);
            }
          });
        }

        // Collision: Laser hits PvP Opponents
        if (mode === 'pvp') {
          playersRef.current.forEach((player, username) => {
            if (player.dead) return;
            const targetTeam = getPvpTeam(username);
            const ownerTeam = getPvpTeam(laser.owner);

            if (targetTeam !== ownerTeam) {
              // Calculate distance to player ship
              const dx = laser.x - player.x;
              const dy = laser.y - player.y;
              const dist = Math.hypot(dx, dy);

              if (dist < 18) {
                // Opponent hit!
                lasers.current.splice(idx, 1);
                
                // If it is ME who got hit
                if (username === myUsername && myInvincibilityTimer.current <= 0) {
                  myLives.current--;
                  myInvincibilityTimer.current = 1500; // 1.5s shield

                  const stillAlive = myLives.current > 0;
                  safeWsSend({
                    type: 'broadcast_room',
                    payload: {
                      type: 'hit',
                      target: myUsername,
                      lives: myLives.current,
                      dead: !stillAlive,
                      x: laser.x,
                      y: laser.y
                    }
                  });

                  if (!stillAlive) {
                    setIsDead(true);
                    playSound('shield_break');
                  } else {
                    playSound('shield_break');
                  }
                }
              }
            }
          });
        }

        // Collision: Laser hits Space Hazards in Coop
        if (mode === 'coop') {
          hazards.current.forEach((h, hIdx) => {
            const dist = Math.hypot(laser.x - h.x, laser.y - h.y);
            if (dist < h.radius) {
              lasers.current.splice(idx, 1);
              h.hp -= laser.damage;
              
              safeWsSend({
                type: 'broadcast_room',
                payload: { type: 'damage_hazard', id: h.id, hp: h.hp }
              });

              if (h.hp <= 0) {
                createExplosion(h.x, h.y, h.color, 15);
                hazards.current.splice(hIdx, 1);
                myScore.current += 150;
                playSound('collect');
              }
            }
          });
        }
      });

      // Remove off-screen lasers
      lasers.current = lasers.current.filter(l => l.x > -20 && l.x < canvas.width + 20 && l.y > -20 && l.y < canvas.height + 20);

      // 5. Update & Draw Hazards (Coop)
      hazards.current.forEach((h, hIdx) => {
        h.y += h.speed;
        h.x += h.angle * h.speed;

        // Render Hazard (Asteroid design)
        ctx.strokeStyle = h.color;
        ctx.fillStyle = '#0f172a';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Draw cracked inside asteroid decoration
        ctx.strokeStyle = 'rgba(255,255,255,0.1)';
        ctx.beginPath();
        ctx.moveTo(h.x - h.radius * 0.4, h.y - h.radius * 0.2);
        ctx.lineTo(h.x + h.radius * 0.2, h.y + h.radius * 0.3);
        ctx.stroke();

        // Check crash into ME
        if (!isDead) {
          const dist = Math.hypot(myPos.current.x - h.x, myPos.current.y - h.y);
          if (dist < h.radius + 14 && myInvincibilityTimer.current <= 0) {
            myLives.current--;
            myInvincibilityTimer.current = 1500;
            createExplosion(myPos.current.x, myPos.current.y, '#ef4444', 20);

            const stillAlive = myLives.current > 0;
            safeWsSend({
              type: 'broadcast_room',
              payload: {
                type: 'hit',
                target: myUsername,
                lives: myLives.current,
                dead: !stillAlive,
                x: myPos.current.x,
                y: myPos.current.y
              }
            });

            if (!stillAlive) {
              setIsDead(true);
              playSound('shield_break');
            } else {
              playSound('shield_break');
            }

            // Destroy the collided asteroid
            hazards.current.splice(hIdx, 1);
          }
        }
      });

      // 6. Update & Draw Gems (Coop)
      gems.current.forEach((gem, gIdx) => {
        gem.y += gem.speed;

        // Draw Gem
        ctx.fillStyle = gem.color;
        ctx.beginPath();
        ctx.moveTo(gem.x, gem.y - gem.radius);
        ctx.lineTo(gem.x + gem.radius, gem.y);
        ctx.lineTo(gem.x, gem.y + gem.radius);
        ctx.lineTo(gem.x - gem.radius, gem.y);
        ctx.closePath();
        ctx.fill();

        // Collision Check with ME
        if (!isDead) {
          const dist = Math.hypot(myPos.current.x - gem.x, myPos.current.y - gem.y);
          if (dist < gem.radius + 14) {
            gems.current.splice(gIdx, 1);
            myScore.current += gem.value === 5 ? 500 : 100;
            playSound('collect');

            safeWsSend({
              type: 'broadcast_room',
              payload: { type: 'collect_gem', id: gem.id }
            });
          }
        }
      });

      // 7. Update & Draw Particles
      particles.current.forEach((p, idx) => {
        p.x += p.vx;
        p.y += p.vy;
        p.alpha -= p.decay;

        if (p.alpha <= 0) {
          particles.current.splice(idx, 1);
          return;
        }

        ctx.save();
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      });

      // 8. Draw Other Connected Players
      playersRef.current.forEach((player, username) => {
        if (username === myUsername || player.dead) return;

        // Draw other spaceship
        const colorConfig = SHIP_COLORS[player.shipId] || SHIP_COLORS['neon-cyan'];
        ctx.save();

        // Draw username tag above ship
        ctx.fillStyle = '#94a3b8';
        ctx.font = '10px Rajdhani, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(username, player.x, player.y - 20);

        // Draw health indicators/hearts below name tag
        ctx.fillStyle = '#ef4444';
        const hearts = '❤️'.repeat(player.lives);
        ctx.font = '7px sans-serif';
        ctx.fillText(hearts || '☠️', player.x, player.y - 10);

        // Draw ship body
        ctx.shadowBlur = 8;
        ctx.shadowColor = colorConfig.glow;
        ctx.fillStyle = colorConfig.color;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1;

        // High-tech vector triangle ship shape
        ctx.beginPath();
        if (mode === 'pvp') {
          const isLeft = getPvpTeam(username) === 'left';
          // Point ship facing inward (Left team points right, Right team points left)
          if (isLeft) {
            ctx.moveTo(player.x + 10, player.y);
            ctx.lineTo(player.x - 10, player.y - 8);
            ctx.lineTo(player.x - 10, player.y + 8);
          } else {
            ctx.moveTo(player.x - 10, player.y);
            ctx.lineTo(player.x + 10, player.y - 8);
            ctx.lineTo(player.x + 10, player.y + 8);
          }
        } else {
          // Point ship facing UP in coop
          ctx.moveTo(player.x, player.y - 10);
          ctx.lineTo(player.x - 8, player.y + 8);
          ctx.lineTo(player.x + 8, player.y + 8);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      });

      // 9. Update & Draw LOCAL Player
      if (!isDead) {
        // Draw local ship
        const colorConfig = SHIP_COLORS[selectedShipId] || SHIP_COLORS['neon-cyan'];
        
        ctx.save();
        // Glow effect
        ctx.shadowBlur = 10;
        ctx.shadowColor = colorConfig.glow;
        ctx.fillStyle = colorConfig.color;
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 1.5;

        // Flash if invincible
        if (myInvincibilityTimer.current > 0 && Math.floor(localTime / 100) % 2 === 0) {
          ctx.globalAlpha = 0.3;
        }

        ctx.beginPath();
        if (mode === 'pvp') {
          const isMeLeft = getPvpTeam(myUsername) === 'left';
          // Face inward
          if (isMeLeft) {
            ctx.moveTo(myPos.current.x + 12, myPos.current.y);
            ctx.lineTo(myPos.current.x - 12, myPos.current.y - 10);
            ctx.lineTo(myPos.current.x - 12, myPos.current.y + 10);
          } else {
            ctx.moveTo(myPos.current.x - 12, myPos.current.y);
            ctx.lineTo(myPos.current.x + 12, myPos.current.y - 10);
            ctx.lineTo(myPos.current.x + 12, myPos.current.y + 10);
          }
        } else {
          // Face UP in coop
          ctx.moveTo(myPos.current.x, myPos.current.y - 12);
          ctx.lineTo(myPos.current.x - 10, myPos.current.y + 10);
          ctx.lineTo(myPos.current.x + 10, myPos.current.y + 10);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.restore();

        // Draw "Moi" label
        ctx.fillStyle = '#67e8f9';
        ctx.font = 'bold 9px Rajdhani, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText("Moi", myPos.current.x, myPos.current.y - 18);

        // Throttled broadcast position to other clients (~15Hz)
        const nowPos = Date.now();
        if (nowPos - lastPosBroadcastTime.current >= 65) {
          lastPosBroadcastTime.current = nowPos;
          safeWsSend({
            type: 'broadcast_room',
            payload: {
              type: 'pos',
              x: myPos.current.x,
              y: myPos.current.y,
              lives: myLives.current,
              score: myScore.current,
              dead: isDead
            }
          });
        }
      }

      // 10. Check Win/Loss conditions
      checkGameEndConditions();

      animId = requestAnimationFrame(gameLoop);
    };

    const checkGameEndConditions = () => {
      // PvP mode: check if all players on one side are dead
      if (mode === 'pvp') {
        const teamDead: Record<'left' | 'right', boolean> = { left: true, right: true };

        // Process ME
        const myTeam = getPvpTeam(myUsername);
        if (!isDead) {
          teamDead[myTeam] = false;
        }

        // Process OTHERS
        playersRef.current.forEach((p, name) => {
          if (name === myUsername) return;
          const t = getPvpTeam(name);
          if (!p.dead) {
            teamDead[t] = false;
          }
        });

        if (teamDead.left && !teamDead.right) {
          // Right team wins!
          setGameResult(myTeam === 'right' ? 'victory' : 'defeat');
        } else if (teamDead.right && !teamDead.left) {
          // Left team wins!
          setGameResult(myTeam === 'left' ? 'victory' : 'defeat');
        }
      } else {
        // Coop mode: check if ALL players are dead
        let anyAlive = !isDead;
        playersRef.current.forEach((p, name) => {
          if (name === myUsername) return;
          if (!p.dead) {
            anyAlive = true;
          }
        });

        if (!anyAlive && playersRef.current.size > 0) {
          setGameResult('defeat');
        }
      }
    };

    animId = requestAnimationFrame(gameLoop);
    return () => {
      cancelAnimationFrame(animId);
    };
  }, [mode, isHost, isDead, selectedShipId, myUsername]);

  // Pointer movement tracking
  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (isDead) return;
    const canvas = canvasRef.current;
    if (!canvas) return;

    const rect = canvas.getBoundingClientRect();
    const targetX = e.clientX - rect.left;
    const targetY = e.clientY - rect.top;

    // Constraints check
    if (mode === 'pvp') {
      const isLeft = getPvpTeam(myUsername) === 'left';
      // Left side locked
      if (isLeft) {
        myPos.current.x = Math.min(targetX, canvas.width * 0.38);
      } else {
        // Right side locked
        myPos.current.x = Math.max(targetX, canvas.width * 0.62);
      }
    } else {
      // Normal free move in Coop
      myPos.current.x = targetX;
    }
    myPos.current.y = targetY;
  };

  // Click / Spacebar shooting logic
  const handleShoot = () => {
    if (isDead) return;
    const now = Date.now();
    if (now - lastShotTime.current < 250) return; // 250ms cadence
    lastShotTime.current = now;

    playSound('hit');

    // PvP vs Coop projectile directions
    let vx = 0;
    let vy = -12; // vertical shoot in coop

    if (mode === 'pvp') {
      const isLeft = getPvpTeam(myUsername) === 'left';
      // Horizontal shoot
      vx = isLeft ? 12 : -12;
      vy = 0;
    }

    const laserColor = SHIP_COLORS[selectedShipId]?.glow || '#22d3ee';

    // Spawn locally
    lasers.current.push({
      id: Math.random().toString(),
      x: myPos.current.x,
      y: myPos.current.y,
      vx,
      vy,
      color: laserColor,
      radius: 4,
      owner: myUsername,
      damage: 25
    });

    // Sync via socket
    safeWsSend({
      type: 'broadcast_room',
      payload: {
        type: 'shoot',
        x: myPos.current.x,
        y: myPos.current.y,
        vx,
        vy,
        color: laserColor,
        radius: 4,
        damage: 25
      }
    });
  };

  return (
    <div className="absolute inset-0 z-20 flex flex-col justify-between font-rajdhani overflow-hidden bg-[#050512]">
      
      {/* Top Telemetry Header HUD */}
      <div className="relative z-30 flex justify-between items-center bg-slate-950/80 p-3 border-b border-cyan-500/20 backdrop-blur-md">
        <div className="flex flex-col text-left">
          <span className="text-slate-500 text-[8px] font-black uppercase tracking-widest">SALON EN COURS</span>
          <span className="font-orbitron font-black text-xs text-cyan-400">🔑 CODE : {roomCode}</span>
        </div>

        {/* Display own live stats */}
        <div className="flex items-center gap-4 bg-slate-950/90 px-3 py-1.5 rounded-xl border border-slate-800">
          <div className="flex flex-col items-center">
            <span className="text-slate-500 text-[8px] uppercase font-bold">VIES PILOTE</span>
            <div className="flex gap-0.5 text-red-500 text-xs font-bold font-sans">
              {myLives.current > 0 ? '❤️'.repeat(myLives.current) : '☠️ MORT'}
            </div>
          </div>
          {mode === 'coop' && (
            <div className="flex flex-col items-end">
              <span className="text-slate-500 text-[8px] uppercase font-bold">SCORE COMBAT</span>
              <span className="font-orbitron font-black text-cyan-400 text-xs">{myScore.current.toLocaleString()}</span>
            </div>
          )}
        </div>
      </div>

      {/* Real-time players listing panels on left side */}
      <div className="absolute left-3 top-16 z-30 space-y-1.5 pointer-events-none opacity-85">
        {Array.from(playersRef.current.values()).map((p: any) => (
          <div key={p.username} className="bg-slate-950/90 border border-slate-850 px-2.5 py-1 rounded-xl text-left flex items-center gap-2">
            <div className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
            <div className="flex flex-col">
              <span className="text-[10px] font-bold text-slate-300 leading-none truncate max-w-[80px]">
                {p.username} {p.username === myUsername && '(Moi)'}
              </span>
              <span className="text-[8px] text-red-400 font-extrabold mt-0.5">
                {p.dead ? '☠️ ÉLIMINÉ' : '❤️ ×' + p.lives}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Main interactive viewport Canvas */}
      <canvas
        ref={canvasRef}
        onPointerMove={handlePointerMove}
        onClick={handleShoot}
        className="w-full flex-1 cursor-crosshair relative z-10"
      />

      {/* Connection Lost Notice */}
      {connectionLost && !gameResult && (
        <div className="absolute top-14 inset-x-4 z-40 bg-red-950/90 border border-red-500/40 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-[10px] font-bold text-red-200">
          <span>Connexion au serveur perdue.</span>
          <button
            onClick={onGameOver}
            className="px-2 py-1 bg-red-600 hover:bg-red-500 text-white rounded-lg font-orbitron uppercase text-[9px] cursor-pointer"
          >
            Quitter
          </button>
        </div>
      )}

      {/* Spectator Warning */}
      {isDead && !gameResult && (
        <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 z-30 bg-black/75 border-y border-red-500/30 py-4 text-center text-red-500 animate-pulse pointer-events-none">
          <AlertCircle className="w-8 h-8 mx-auto mb-1 text-red-500" />
          <h3 className="font-orbitron font-black tracking-widest text-sm uppercase">VOUS ÊTES HORS DE COMBAT</h3>
          <p className="text-[10px] text-slate-400 font-medium">Vous spectatez vos compagnons...</p>
        </div>
      )}

      {/* PvP horizontal controls guide indicator */}
      {mode === 'pvp' && !isDead && (
        <div className="absolute bottom-16 inset-x-0 z-30 text-center text-[9px] text-slate-400 font-semibold tracking-wider uppercase pointer-events-none">
          🎯 Glissez verticalement sur votre côté • CLIQUEZ POUR TIRER
        </div>
      )}

      {/* END GAME OVERLAYS */}
      <AnimatePresence>
        {gameResult && (
          <div className="absolute inset-0 z-50 bg-slate-950/98 flex flex-col justify-center items-center p-6 text-center animate-fade-in">
            <div className="max-w-xs w-full bg-slate-900 border-2 rounded-3xl p-6 shadow-2xl relative space-y-4 border-slate-800">
              
              {gameResult === 'victory' ? (
                <div className="space-y-3">
                  <div className="mx-auto flex items-center justify-center w-14 h-14 rounded-full bg-yellow-950 border-2 border-yellow-500 shadow-[0_0_15px_rgba(234,179,8,0.35)]">
                    <Award className="w-8 h-8 text-yellow-500 animate-bounce" />
                  </div>
                  <h3 className="font-orbitron font-black text-2xl text-yellow-500 tracking-widest uppercase">VICTOIRE !</h3>
                  <p className="text-[11px] text-slate-400 leading-relaxed font-semibold">
                    Votre escouade a triomphé dans les confins de l'arène spatiale !
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="mx-auto flex items-center justify-center w-14 h-14 rounded-full bg-red-950 border-2 border-red-500 shadow-[0_0_15px_rgba(239,68,68,0.35)]">
                    <AlertCircle className="w-8 h-8 text-red-500 animate-pulse" />
                  </div>
                  <h3 className="font-orbitron font-black text-2xl text-red-500 tracking-widest uppercase">DÉFAITE</h3>
                  <p className="text-[11px] text-slate-400 leading-relaxed font-semibold">
                    Votre vaisseau a été anéanti par les tirs ennemis.
                  </p>
                </div>
              )}

              {mode === 'coop' && (
                <div className="bg-slate-950/80 p-3 rounded-2xl border border-slate-850 text-left flex justify-between items-center text-xs font-bold">
                  <span className="text-slate-400">Score Coopératif :</span>
                  <span className="font-orbitron text-cyan-400 text-sm">{myScore.current.toLocaleString()}</span>
                </div>
              )}

              <button
                onClick={() => {
                  playSound('collect');
                  onGameOver();
                }}
                className="w-full bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-orbitron font-black text-xs py-3.5 rounded-xl uppercase tracking-wider cursor-pointer"
              >
                Retour au Hangar
              </button>

            </div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
