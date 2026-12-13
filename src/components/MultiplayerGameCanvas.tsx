/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  Clock,
  Gem,
  Magnet,
  Pause,
  Play,
  Shield,
  Users,
  Zap,
} from 'lucide-react';
import {
  GameMode,
  Gem as GemEntity,
  Hazard,
  Particle,
  PowerUp,
  PowerUpType,
  Ship,
  Star,
  UpgradesState,
} from '../types';
import { playSound } from '../utils/audio';
import {
  BombWave,
  buildNormalShootLasers,
  buildTalentLasers,
  drawEmpZoneEntity,
  drawEnemyEntity,
  drawEnemyLaserEntity,
  drawEnemyMineEntity,
  drawGemEntity,
  drawHazardEntity,
  drawPlayerLaserEntity,
  drawPowerUpEntity,
  drawSpaceFuryShip,
  drawSpaceMineEntity,
  EmpZone,
  Enemy,
  EnemyLaser,
  EnemyMine,
  getGemSpawnIntervalMs,
  getMagnetRadiusPx,
  getNextPowerupIntervalMs,
  getOrangeGiantBossHp,
  getPowerUpDurationMs,
  getRepairHealPct,
  getShootDamageVal,
  getShootIntervalMs,
  getSlowMoCoeff,
  getTalentCooldownMs,
  Laser,
  SHIP_VISUAL_CONFIG,
  SpaceMine,
} from '../utils/gameCombat';

export interface MultiplayerPlayerInfo {
  username: string;
  shipId: string;
  shipLevel?: number;
  isHost: boolean;
  lives?: number;
  integrity?: number;
  score?: number;
  x?: number;
  y?: number;
  tiltAngle?: number;
  hasShield?: boolean;
  hasSuperShield?: boolean;
  hasTalent?: boolean;
  isEmpJammed?: boolean;
  dead?: boolean;
}

interface MultiplayerGameCanvasProps {
  mode: 'coop' | 'pvp';
  gameMode?: GameMode;
  roomCode: string;
  isHost: boolean;
  initialPlayers: MultiplayerPlayerInfo[];
  ws: WebSocket;
  myUsername: string;
  activeShip: Ship;
  upgrades: UpgradesState;
  unlockedPowerups?: PowerUpType[];
  superPowerups?: PowerUpType[];
  shipUpgradeLevel?: number;
  difficulty?: 'easy' | 'medium' | 'hard';
  onUpdateStats?: (score: number, gems: number, integrity: number) => void;
  onGameOver: (finalScore: number, finalGems: number) => void;
}

export const MultiplayerGameCanvas: React.FC<MultiplayerGameCanvasProps> = ({
  mode,
  gameMode = 'infinite',
  roomCode,
  isHost,
  initialPlayers,
  ws,
  myUsername,
  activeShip,
  upgrades,
  unlockedPowerups = ['shield'],
  superPowerups = [],
  shipUpgradeLevel = 0,
  difficulty = 'medium',
  onUpdateStats,
  onGameOver,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // React HUD states (updated smoothly only when displayed numbers change)
  const [hudScore, setHudScore] = useState(0);
  const [hudGems, setHudGems] = useState(0);
  const [hudIntegrity, setHudIntegrity] = useState(100);
  const [hudWave, setHudWave] = useState(1);
  const [powerupDurations, setPowerupDurations] = useState({
    shield: 0,
    magnet: 0,
    slowmo: 0,
    shoot: 0,
  });
  const [teammatesHud, setTeammatesHud] = useState<
    Array<{ username: string; shipId: string; integrity: number; dead: boolean; color: string }>
  >([]);
  const [isPauseOpen, setIsPauseOpen] = useState(false);
  const [isDead, setIsDead] = useState(false);
  const [gameResult, setGameResult] = useState<'defeat' | null>(null);
  const [connectionLost, setConnectionLost] = useState(false);

  // Latest props refs
  const activeShipRef = useRef(activeShip);
  const upgradesRef = useRef(upgrades);
  const unlockedPowerupsRef = useRef<PowerUpType[]>(unlockedPowerups);
  const superPowerupsRef = useRef<PowerUpType[]>(superPowerups);
  const shipUpgradeLevelRef = useRef<number>(shipUpgradeLevel);
  const gameModeRef = useRef<GameMode>(gameMode);
  const difficultyRef = useRef<'easy' | 'medium' | 'hard'>(difficulty);
  const onUpdateStatsRef = useRef(onUpdateStats);
  const onGameOverRef = useRef(onGameOver);

  useEffect(() => { activeShipRef.current = activeShip; }, [activeShip]);
  useEffect(() => { upgradesRef.current = upgrades; }, [upgrades]);
  useEffect(() => { unlockedPowerupsRef.current = unlockedPowerups; }, [unlockedPowerups]);
  useEffect(() => { superPowerupsRef.current = superPowerups; }, [superPowerups]);
  useEffect(() => { shipUpgradeLevelRef.current = shipUpgradeLevel; }, [shipUpgradeLevel]);
  useEffect(() => { gameModeRef.current = gameMode; }, [gameMode]);
  useEffect(() => { difficultyRef.current = difficulty; }, [difficulty]);
  useEffect(() => { onUpdateStatsRef.current = onUpdateStats; }, [onUpdateStats]);
  useEffect(() => { onGameOverRef.current = onGameOver; }, [onGameOver]);

  // Remote teammates map & claimed items tracker
  const playersRef = useRef<Map<string, MultiplayerPlayerInfo>>(new Map());
  const claimedIdsRef = useRef<Set<string>>(new Set());

  // Local pilot physics & progression refs
  const isAliveRef = useRef(true);
  const matchEndedRef = useRef(false);
  const shipPos = useRef({ x: 190, y: 520 });
  const targetPos = useRef({ x: 190, y: 520 });
  const isPointerActive = useRef(false);
  const lastTouchTime = useRef(0);
  const lastShipBombTapRef = useRef(0);

  const score = useRef(0);
  const runGems = useRef(0);
  const integrity = useRef(100);
  const gameTimer = useRef(0);

  // World entity arrays
  const stars = useRef<Star[]>([]);
  const hazards = useRef<Hazard[]>([]);
  const gems = useRef<GemEntity[]>([]);
  const powerups = useRef<PowerUp[]>([]);
  const particles = useRef<Particle[]>([]);
  const lasers = useRef<Laser[]>([]);
  const spaceMines = useRef<SpaceMine[]>([]);
  const bombWaves = useRef<BombWave[]>([]);
  const enemies = useRef<Enemy[]>([]);
  const enemyLasers = useRef<EnemyLaser[]>([]);
  const enemyMines = useRef<EnemyMine[]>([]);
  const empZones = useRef<EmpZone[]>([]);

  // Power-ups & cooldown timers
  const powerupShield = useRef(0);
  const powerupShieldTotalRef = useRef(0);
  const powerupMagnet = useRef(0);
  const powerupSlowMo = useRef(0);
  const powerupShoot = useRef(0);
  const powerupShootTotalRef = useRef(0);
  const bombCooldown = useRef(0);
  const mineCooldown = useRef(0);
  const lastShootTime = useRef(0);
  const activeTalentTimer = useRef(0);
  const lastTalentShootTime = useRef(0);
  const talentCharge = useRef(0);
  const empDamageAccumRef = useRef(0);
  const isEmpJammedRef = useRef(false);

  // Host spawning & wave state refs
  const lastSpawnTime = useRef(0);
  const lastGemSpawnTime = useRef(0);
  const lastEnemyFleetTime = useRef(0);
  const lastRaidSpecialTime = useRef(0);
  const lastRaidMeteorShowerTime = useRef(0);
  const lastRaidEmpSpawnTime = useRef(0);
  const lastRaidKamikazeFlankTime = useRef(0);
  const lastClassicKamikazeTime = useRef(0);
  const lastClassicBossMineTime = useRef(0);
  const classicCyclePhaseRef = useRef<'escalation' | 'climax_hold' | 'quiet_pause'>('escalation');
  const classicQuietTimerRef = useRef(0);
  const classicMediumBossCountRef = useRef(0);
  const classicCycleStageTimeRef = useRef(0);
  const lastClassicMediumBossTime = useRef(0);
  const nextMegaraidScore = useRef(13300);
  const nextRandomMegaRaidTime = useRef((45000 + Math.random() * 45000) / 0.75);
  const raidWaveRef = useRef(1);
  const raidWaveSpawnedRef = useRef(false);
  const raidWaveDelayRef = useRef(1200);
  const bossActive = useRef(false);
  const enemyWarningTimer = useRef(0);
  const enemyWarningText = useRef('');

  const powerupSpawnCountdowns = useRef<Record<keyof UpgradesState, number>>({
    shield: 15000,
    magnet: 20000,
    slowmo: 25000,
    repair: 30000,
    shoot: 18000,
    bomb: 22000,
    mine: 24000,
  });

  // Rendering & throttling refs
  const nebulaGradientRef = useRef<CanvasGradient | null>(null);
  const lastStatsSyncRef = useRef(0);
  const lastReportedStatsRef = useRef({ score: -1, gems: -1, integrity: -1, wave: -1 });
  const lastReportedPowerupsRef = useRef({ shield: -1, magnet: -1, slowmo: -1, shoot: -1 });
  const lastPlayerSyncRef = useRef(0);
  const lastWorldSyncRef = useRef(0);
  const lastTeammatesSyncRef = useRef(0);

  const safeWsSend = (payload: unknown) => {
    if (ws && ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify(payload));
      } catch {
        // Ignore transient send errors
      }
    }
  };

  const syncHudStats = (force = false) => {
    const s = Math.floor(score.current);
    const g = Math.floor(runGems.current);
    const i = Math.floor(integrity.current);
    const w = raidWaveRef.current;
    const prev = lastReportedStatsRef.current;
    if (!force && s === prev.score && g === prev.gems && i === prev.integrity && w === prev.wave) {
      return;
    }
    const now = performance.now();
    if (!force && g === prev.gems && i === prev.integrity && w === prev.wave && now - lastStatsSyncRef.current < 90) {
      return;
    }
    lastReportedStatsRef.current = { score: s, gems: g, integrity: i, wave: w };
    lastStatsSyncRef.current = now;
    setHudScore(s);
    setHudGems(g);
    setHudIntegrity(i);
    if (w !== prev.wave) setHudWave(w);
    onUpdateStatsRef.current?.(s, g, i);
  };

  const isSuperShieldInvulnerable = () =>
    powerupShield.current > 0 &&
    superPowerupsRef.current.includes('shield') &&
    powerupShieldTotalRef.current > 0 &&
    powerupShield.current > powerupShieldTotalRef.current * 0.25;

  const getShieldResistanceDurationDecrease = () => 1000;

  const emitExplosion = (x: number, y: number, color: string, count = 16) => {
    for (let i = 0; i < count; i++) {
      particles.current.push({
        x,
        y,
        vx: Math.random() * 8 - 4,
        vy: Math.random() * 8 - 4,
        radius: Math.random() * 3.5 + 1.1,
        color,
        alpha: 1.0,
        decay: Math.random() * 0.045 + 0.025,
      });
    }
  };

  // Shared loot & explosion handler when an enemy is defeated (Host authoritative + local FX)
  const spawnEnemyDefeatLoot = (en: Enemy, emitFx = true) => {
    if (en.isOrangeGiantBoss) {
      score.current += 35000;
      for (let j = 0; j < 30; j++) {
        const bundleValue = j % 2 === 0 ? 6 : 5;
        gems.current.push({
          id: `og_${Math.random().toString(36).slice(2)}_${j}`,
          x: en.x + (Math.random() * 150 - 75),
          y: en.y + (Math.random() * 130 - 65),
          radius: bundleValue >= 6 ? 15 : 14,
          speed: Math.random() * 1.8 + 1.5,
          type: 'emerald',
          color: '#34d399',
          value: bundleValue,
        });
      }
      particles.current.push({
        x: en.x,
        y: Math.max(80, en.y - 24),
        vx: 0,
        vy: -1.1,
        radius: 0,
        color: '#fb923c',
        alpha: 1.6,
        decay: 0.015,
        text: "+35 000 PTS • PLUIE D'ÉMERAUDES !",
      });
      if (emitFx) emitExplosion(en.x, en.y, '#f97316', 50);
      return;
    }

    if (en.isMegaBoss) {
      score.current += 15000;
      for (let j = 0; j < 20; j++) {
        const bundleValue = j % 2 === 0 ? 4 : 3;
        gems.current.push({
          id: `mg_${Math.random().toString(36).slice(2)}_${j}`,
          x: en.x + (Math.random() * 120 - 60),
          y: en.y + (Math.random() * 110 - 55),
          radius: 13,
          speed: Math.random() * 2.0 + 1.6,
          type: 'emerald',
          color: '#34d399',
          value: bundleValue,
        });
      }
      if (emitFx) emitExplosion(en.x, en.y, '#d946ef', 42);
      return;
    }

    if (en.isBoss) {
      score.current += 2500;
      for (let j = 0; j < 15; j++) {
        const isEmerald = Math.random() < 0.8;
        gems.current.push({
          id: `bg_${Math.random().toString(36).slice(2)}_${j}`,
          x: en.x + (Math.random() * 44 - 22),
          y: en.y + (Math.random() * 44 - 22),
          radius: 9,
          speed: Math.random() * 2.2 + 1.8,
          type: isEmerald ? 'emerald' : 'ruby',
          color: isEmerald ? '#10b981' : '#ec4899',
          value: isEmerald ? 1 : 5,
        });
      }
      if (emitFx) emitExplosion(en.x, en.y, en.color, 26);
      return;
    }

    score.current += 500;
    for (let j = 0; j < 3; j++) {
      const isEmerald = Math.random() < 0.8;
      gems.current.push({
        id: `fg_${Math.random().toString(36).slice(2)}_${j}`,
        x: en.x + (Math.random() * 32 - 16),
        y: en.y + (Math.random() * 32 - 16),
        radius: 9,
        speed: Math.random() * 2.2 + 1.8,
        type: isEmerald ? 'emerald' : 'ruby',
        color: isEmerald ? '#10b981' : '#ec4899',
        value: isEmerald ? 1 : 5,
      });
    }
    if (emitFx) emitExplosion(en.x, en.y, en.color, 18);
  };

  const handleLocalCrash = () => {
    if (!isAliveRef.current) return;
    isAliveRef.current = false;
    setIsDead(true);
    playSound('gameover');
    const me = playersRef.current.get(myUsername);
    if (me) {
      me.dead = true;
      me.integrity = 0;
      playersRef.current.set(myUsername, me);
    }
    safeWsSend({
      type: 'broadcast_room',
      payload: {
        type: 'player_crash',
        integrity: 0,
        score: score.current,
      },
    });
  };

  // Explosive asteroid radial blast
  const triggerExplosiveAsteroidBlast = (haz: Hazard, skipPlayerShockDamage = false) => {
    playSound('shield_break');
    bombWaves.current.push({
      x: haz.x,
      y: haz.y,
      radius: 8,
      maxRadius: 88,
      alpha: 0.95,
      color: '#ef4444',
    });
    emitExplosion(haz.x, haz.y, '#fb923c', 20);

    if (isHost) {
      for (let s = 0; s < 5; s++) {
        const ang = (s / 5) * Math.PI * 2 + Math.random() * 0.35;
        enemyLasers.current.push({
          id: `shrap_${Math.random().toString(36).slice(2)}_${s}`,
          x: haz.x + Math.cos(ang) * 8,
          y: haz.y + Math.sin(ang) * 8,
          vx: Math.cos(ang) * 3.8,
          vy: Math.sin(ang) * 3.8 + 0.8,
          color: '#fb923c',
          radius: 4.5,
          kind: 'shrapnel',
        });
      }
    }

    if (!skipPlayerShockDamage && isAliveRef.current) {
      const distToShip = Math.hypot(shipPos.current.x - haz.x, shipPos.current.y - haz.y);
      if (distToShip <= 95) {
        const shipLvl = shipUpgradeLevelRef.current || 0;
        const isTalentShield = activeTalentTimer.current > 0 && shipLvl >= 3;
        const isSuperInvuln = isSuperShieldInvulnerable();

        if (isTalentShield || isSuperInvuln) {
          playSound('hit');
          emitExplosion(shipPos.current.x, shipPos.current.y, '#38bdf8', 12);
        } else {
          if (powerupShield.current > 0) {
            powerupShield.current = Math.max(0, powerupShield.current - getShieldResistanceDurationDecrease());
          }
          const shockDmg = 20;
          integrity.current = Math.max(0, integrity.current - shockDmg);
          playSound('shield_break');
          particles.current.push({
            x: shipPos.current.x,
            y: shipPos.current.y - 20,
            vx: 0,
            vy: -1.3,
            radius: 0,
            color: '#fb923c',
            alpha: 1.35,
            decay: 0.025,
            text: `-${shockDmg}% EXPLOSION ! 💥`,
          });
          if (integrity.current <= 0) handleLocalCrash();
          syncHudStats(true);
        }
      }
    }
  };

  const applyRaidSpecialImpact = (
    kind: 'warhead' | 'destructor_laser' | 'torpedo' | 'enemy_mine',
    hitX: number,
    hitY: number
  ) => {
    const shipLvl = shipUpgradeLevelRef.current || 0;
    const isTalentShield = activeTalentTimer.current > 0 && shipLvl >= 3;
    const hasShield = powerupShield.current > 0;
    const isSuperInvuln = isSuperShieldInvulnerable();

    const damageTable = {
      warhead: { direct: 70, pierce: 38, label: 'OGIVE', color: '#ef4444' },
      destructor_laser: { direct: 65, pierce: 36, label: 'LASER DESTRUCTEUR', color: '#d946ef' },
      enemy_mine: { direct: 72, pierce: 40, label: 'MINE SPATIALE', color: '#facc15' },
      torpedo: { direct: 78, pierce: 45, label: 'TORPILLE', color: '#fb923c' },
    }[kind];

    if (isTalentShield || isSuperInvuln) {
      playSound('hit');
      emitExplosion(hitX, hitY, activeShipRef.current?.color || '#38bdf8', 12);
      return;
    }

    let appliedDmg = 0;
    let feedbackText = '';
    if (hasShield) {
      appliedDmg = damageTable.pierce;
      feedbackText =
        kind === 'torpedo'
          ? `-${appliedDmg}% TORPILLE PERFORANTE !`
          : `-${appliedDmg}% ${damageTable.label} !`;
      powerupShield.current = Math.max(0, powerupShield.current - getShieldResistanceDurationDecrease());
    } else {
      appliedDmg = damageTable.direct;
      feedbackText =
        kind === 'torpedo'
          ? `-${appliedDmg}% IMPACT TORPILLE !`
          : `-${appliedDmg}% ${damageTable.label} !`;
    }
    playSound('shield_break');
    integrity.current = Math.max(0, integrity.current - appliedDmg);
    emitExplosion(hitX, hitY, damageTable.color, 18);
    particles.current.push({
      x: hitX,
      y: hitY - 18,
      vx: 0,
      vy: -1.4,
      radius: 0,
      color: damageTable.color,
      alpha: 1.4,
      decay: 0.025,
      text: feedbackText,
    });
    if (integrity.current <= 0) handleLocalCrash();
  };

  const detonateEnemyMine = (em: EnemyMine, isProximityShot: boolean) => {
    playSound('shield_break');
    bombWaves.current.push({
      x: em.x,
      y: em.y,
      radius: 10,
      maxRadius: 105,
      alpha: 0.95,
      color: '#ef4444',
    });
    emitExplosion(em.x, em.y, '#facc15', 18);

    if (!isAliveRef.current) return;
    const distToShip = Math.hypot(em.x - shipPos.current.x, em.y - shipPos.current.y);
    if (isProximityShot && distToShip > 100) return;

    if (gameModeRef.current === 'raid') {
      applyRaidSpecialImpact('enemy_mine', em.x, em.y);
    } else {
      const shipLvl = shipUpgradeLevelRef.current || 0;
      const isTalentShield = activeTalentTimer.current > 0 && shipLvl >= 3;
      const hasShield = powerupShield.current > 0;
      const isSuperInvuln = isSuperShieldInvulnerable();

      if (isTalentShield || hasShield) {
        if (hasShield && !isTalentShield && !isSuperInvuln) {
          powerupShield.current = Math.max(0, powerupShield.current - getShieldResistanceDurationDecrease());
        }
        playSound(powerupShield.current <= 0 && !isTalentShield ? 'shield_break' : 'hit');
        emitExplosion(em.x, em.y, '#22d3ee', 14);
      } else {
        const diff = difficultyRef.current;
        const mineDmg = diff === 'easy' ? 22 : diff === 'medium' ? 28 : 35;
        integrity.current = Math.max(0, integrity.current - mineDmg);
        particles.current.push({
          x: em.x,
          y: em.y - 18,
          vx: 0,
          vy: -1.4,
          radius: 0,
          color: '#facc15',
          alpha: 1.4,
          decay: 0.025,
          text: `-${mineDmg}% MINE SPATIALE ! 💥`,
        });
        if (integrity.current <= 0) handleLocalCrash();
      }
    }
    syncHudStats(true);
  };

  // Manual Special Talent activation (ULT button or Spacebar)
  const executeSpecialTalent = () => {
    if (!isAliveRef.current || talentCharge.current < 100) return;
    talentCharge.current = 0;
    playSound('powerup');
    activeTalentTimer.current = (shipUpgradeLevelRef.current || 0) >= 5 ? 30000 : 20000;
    lastTalentShootTime.current = 0;
    emitExplosion(shipPos.current.x, shipPos.current.y - 18, activeShipRef.current?.color || '#22d3ee', 24);
  };

  // Apply Bomb impact against host world entities
  const applyBombImpactAt = (px: number, py: number, bombPowerLvl: number, shooterUsername: string) => {
    const bossBlastDamage = Math.round(140 + (bombPowerLvl - 1) * 70);

    bombWaves.current.push({
      x: px,
      y: py,
      radius: 18,
      maxRadius: 480,
      alpha: 1.0,
      color: '#fb923c',
    });

    if (!isHost) return;

    let bonusScore = 0;
    hazards.current = hazards.current.filter((haz) => {
      const dist = Math.hypot(haz.x - px, haz.y - py);
      if (haz.y <= py + 18 || dist <= 130) {
        bonusScore += Math.round(haz.radius * 20);
        gems.current.push({
          id: `bgem_${Math.random().toString(36).slice(2)}`,
          x: haz.x,
          y: haz.y,
          radius: 9,
          speed: Math.random() * 1.5 + 2.0,
          type: 'emerald',
          color: '#10b981',
          value: 1,
        });
        emitExplosion(haz.x, haz.y, '#fb923c', 10);
        if (haz.isExplosive) {
          triggerExplosiveAsteroidBlast(haz, true);
        }
        return false;
      }
      if (dist <= 260) {
        const angle = Math.atan2(haz.y - py, haz.x - px);
        haz.x += Math.cos(angle) * 70;
        haz.y += Math.sin(angle) * 70;
      }
      return true;
    });

    const prevScore = score.current;
    enemies.current = enemies.current.filter((en) => {
      const dist = Math.hypot(en.x - px, en.y - py);
      if (en.y <= py + 18 || dist <= 140) {
        if (!en.isBoss) {
          spawnEnemyDefeatLoot(en, true);
          return false;
        }
        en.hp -= bossBlastDamage;
        en.y = Math.max(60, en.y - 25);
        emitExplosion(en.x, en.y, '#fb923c', 16);
        if (en.hp <= 0) {
          spawnEnemyDefeatLoot(en, true);
          bossActive.current = enemies.current.some((other) => other.id !== en.id && other.isBoss);
          return false;
        }
      }
      return true;
    });
    const enemyScoreDelta = Math.max(0, score.current - prevScore);
    if (shooterUsername !== myUsername) {
      // Refund host score so remote bomber receives credit cleanly
      score.current = prevScore;
      const totalRemote = bonusScore + enemyScoreDelta;
      if (totalRemote > 0) {
        safeWsSend({
          type: 'broadcast_room',
          payload: { type: 'score_credit', target: shooterUsername, points: totalRemote },
        });
      }
    } else {
      score.current += bonusScore;
    }

    enemyLasers.current = enemyLasers.current.filter((bul) => {
      const dist = Math.hypot(bul.x - px, bul.y - py);
      return !(bul.y <= py + 18 || dist <= 220);
    });
    enemyMines.current = enemyMines.current.filter((em) => {
      const dist = Math.hypot(em.x - px, em.y - py);
      return !(em.y <= py + 18 || dist <= 220);
    });
  };

  // Manual Bomb trigger
  const executeBombBlast = () => {
    if (!isAliveRef.current || !unlockedPowerupsRef.current.includes('bomb') || bombCooldown.current > 0) return;
    bombCooldown.current = 10000;
    lastShipBombTapRef.current = 0;
    playSound('shield_break');

    const px = shipPos.current.x;
    const py = shipPos.current.y;
    const bombPowerLvl = upgradesRef.current?.bomb?.power || 1;

    particles.current.push({
      x: px,
      y: py - 32,
      vx: 0,
      vy: -1.4,
      radius: 0,
      color: '#fb923c',
      alpha: 1.4,
      decay: 0.02,
      text: 'BOMBE ! 💣',
    });

    applyBombImpactAt(px, py, bombPowerLvl, myUsername);
    safeWsSend({
      type: 'broadcast_room',
      payload: {
        type: 'player_bomb',
        x: px,
        y: py,
        bombPowerLvl,
      },
    });
    syncHudStats(true);
  };

  // Manual Space Mines trigger
  const executeSpaceMines = () => {
    if (!isAliveRef.current || !unlockedPowerupsRef.current.includes('mine') || mineCooldown.current > 0) return;
    mineCooldown.current = 15000;
    playSound('powerup');

    const px = shipPos.current.x;
    const py = shipPos.current.y;
    const mineLvl = upgradesRef.current?.mine?.power || 1;
    const mineDmgLvl = upgradesRef.current?.mine?.damage || 1;
    const hasSuperMine = superPowerupsRef.current.includes('mine');
    const count = 4 + (mineLvl - 1) * 2;
    const newMines: SpaceMine[] = [];

    for (let i = 0; i < count; i++) {
      const ratio = count === 1 ? 0.5 : i / (count - 1);
      const baseAngle = -Math.PI * 0.88 + ratio * (Math.PI * 0.76);
      const angle = baseAngle + (Math.random() * 0.24 - 0.12);
      const speed = 4.2 + Math.random() * 3.0;
      newMines.push({
        id: `${Date.now().toString(36)}_${i}_${Math.random().toString(36).slice(2, 6)}`,
        x: px + (Math.random() * 16 - 8),
        y: py - 14,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 9,
        life: 16000,
        color: '#facc15',
        spin: Math.random() * Math.PI * 2,
        owner: myUsername,
        mineDmgLvl,
        hasSuperMine,
      });
    }

    spaceMines.current.push(...newMines);
    particles.current.push({
      x: px,
      y: py - 28,
      vx: 0,
      vy: -1.2,
      radius: 0,
      color: '#facc15',
      alpha: 1.3,
      decay: 0.02,
      text: `MINES ×${count} ✴️`,
    });

    safeWsSend({
      type: 'broadcast_room',
      payload: {
        type: 'player_mines',
        mines: newMines,
      },
    });
  };

  // Host helpers: drop enemy mine cloud & Raid ordnance
  const spawnEnemyMineCloud = (originX: number, originY: number, baseVy: number) => {
    const canvas = canvasRef.current;
    const maxWidth = canvas ? canvas.width - 20 : 380;
    const desiredCount = 5 + Math.floor(Math.random() * 6);
    const availableSlots = Math.max(0, 24 - enemyMines.current.length);
    const cloudCount = Math.min(desiredCount, availableSlots);
    for (let m = 0; m < cloudCount; m++) {
      const angle = (m / Math.max(1, cloudCount)) * Math.PI * 2 + Math.random() * 0.6;
      const spread = 10 + Math.random() * 28;
      const mx = Math.max(20, Math.min(maxWidth, originX + Math.cos(angle) * spread));
      const my = originY + Math.sin(angle) * (spread * 0.65);
      enemyMines.current.push({
        id: `em_${Math.random().toString(36).slice(2)}_${m}`,
        x: mx,
        y: my,
        vx: Math.cos(angle) * 0.45 + (Math.random() - 0.5) * 0.35,
        vy: baseVy + (Math.random() * 0.35 - 0.15),
        radius: 11,
        life: 9500 + Math.random() * 1200,
        spin: Math.random() * Math.PI * 2,
      });
    }
  };

  const getAliveTargetX = (fallbackX: number): number => {
    const candidates: number[] = [];
    if (isAliveRef.current) candidates.push(shipPos.current.x);
    playersRef.current.forEach((p, uname) => {
      if (uname !== myUsername && !p.dead && typeof p.x === 'number') {
        candidates.push(p.x);
      }
    });
    if (candidates.length === 0) return fallbackX;
    return candidates[Math.floor(Math.random() * candidates.length)];
  };

  const spawnRaidSpecialOrdnance = (originX: number, originY: number, isBossUnit: boolean) => {
    const targetX = getAliveTargetX(originX);
    const dxToPlayer = targetX - originX;
    const roll = Math.random();

    if (roll < 0.27) {
      enemyLasers.current.push({
        id: `wh_${Math.random().toString(36).slice(2)}`,
        x: originX,
        y: originY + 14,
        vx: Math.max(-1.6, Math.min(1.6, dxToPlayer * 0.0075)),
        vy: isBossUnit ? 3.8 : 3.3,
        color: '#ef4444',
        radius: 7,
        kind: 'warhead',
      });
    } else if (roll < 0.54) {
      enemyLasers.current.push({
        id: `dl_${Math.random().toString(36).slice(2)}`,
        x: originX,
        y: originY + 16,
        vx: 0,
        vy: isBossUnit ? 7.6 : 6.8,
        color: '#d946ef',
        radius: 5.5,
        kind: 'destructor_laser',
      });
    } else if (roll < 0.80) {
      enemyLasers.current.push({
        id: `tp_${Math.random().toString(36).slice(2)}`,
        x: originX,
        y: originY + 14,
        vx: Math.max(-1.25, Math.min(1.25, dxToPlayer * 0.0055)),
        vy: isBossUnit ? 4.3 : 3.8,
        color: '#fb923c',
        radius: 8,
        kind: 'torpedo',
      });
    } else if (enemyMines.current.length < 18) {
      spawnEnemyMineCloud(originX, originY + 16, isBossUnit ? 1.1 : 0.9);
    } else {
      enemyLasers.current.push({
        id: `whf_${Math.random().toString(36).slice(2)}`,
        x: originX,
        y: originY + 14,
        vx: Math.max(-1.4, Math.min(1.4, dxToPlayer * 0.007)),
        vy: 3.4,
        color: '#ef4444',
        radius: 7,
        kind: 'warhead',
      });
    }
  };

  const triggerClassicTwoOrangeGiants = (timestamp: number, canvasWidth: number) => {
    const diff = difficultyRef.current;
    const orangeHp = Math.round(getOrangeGiantBossHp(activeShipRef.current?.id || 'neon-cyan') * 1.4);
    classicCyclePhaseRef.current = 'climax_hold';
    bossActive.current = true;
    enemyWarningText.current = '🔥 ALERTE ROUGE : 2 BOSS GÉANTS ORANGE — PLUS DE RENFORTS !';
    enemyWarningTimer.current = 5500;
    playSound('shield_break');

    for (let g = 0; g < 2; g++) {
      const startX = g === 0 ? canvasWidth * 0.3 : canvasWidth * 0.7;
      enemies.current.push({
        id: `classic_orange_giant_${timestamp}_${g}`,
        x: startX,
        y: -180 - g * 90,
        width: 186,
        height: 116,
        vx: (g === 0 ? 1 : -1) * (diff === 'easy' ? 0.75 : diff === 'medium' ? 0.9 : 1.05),
        vy: diff === 'easy' ? 0.44 : diff === 'medium' ? 0.5 : 0.56,
        hp: orangeHp,
        maxHp: orangeHp,
        color: '#f97316',
        isBoss: true,
        lastShotTime: timestamp + 2400 + g * 500,
        fireInterval: 110,
        waveOffset: g * Math.PI,
        isMegaBoss: true,
        isOrangeGiantBoss: true,
        megaPhaseStartTime: timestamp + g * 1200,
        isMegaShooting: true,
        laneIndex: g,
        lastSpecialOrdnanceTime: timestamp + 1800 + g * 900,
      });
    }
  };

  const triggerMegaRaidEvent = (timestamp: number, canvasWidth: number, canvasHeight: number) => {
    const diff = difficultyRef.current;
    const isOrangeGiant = Math.random() < 0.25;
    enemyWarningText.current = isOrangeGiant
      ? '🔥 ALERTE ROUGE : BOSS GÉANT ORANGE + ARMÉE IMMENSE !'
      : diff === 'easy'
      ? '🚨 MEGA RAID (FACILE) : LE MÉGA BOSS ARRIVE !'
      : diff === 'medium'
      ? '🚨 ULTRA MEGA RAID (MOYEN) : LE MÉGA BOSS ARRIVE !'
      : '🚨 ULTRA MEGA RAID (DIFFICILE) : LE MÉGA BOSS AVEC HP MAX ARRIVE !!!';
    enemyWarningTimer.current = isOrangeGiant ? 7200 : 6500;
    playSound('shield_break');

    for (let p = 0; p < 40; p++) {
      particles.current.push({
        x: Math.random() * canvasWidth,
        y: Math.random() * (canvasHeight * 0.3),
        vx: Math.random() * 8 - 4,
        vy: Math.random() * 4 + 1,
        radius: Math.random() * 3.5 + 1.5,
        color: isOrangeGiant ? '#f97316' : '#d946ef',
        alpha: 1.0,
        decay: 0.02,
      });
    }

    bossActive.current = true;
    const bossHp = Math.round((diff === 'easy' ? 110 : diff === 'medium' ? 145 : 190) + score.current * 0.02);
    enemies.current.push({
      id: `boss_raid_${timestamp}`,
      x: canvasWidth * 0.5,
      y: -110,
      width: 76,
      height: 46,
      vx: 1.3,
      vy: 0.75,
      hp: bossHp,
      maxHp: bossHp,
      color: isOrangeGiant ? '#fb923c' : '#f43f5e',
      isBoss: true,
      lastShotTime: timestamp + 2500,
      fireInterval: 1550,
      waveOffset: 0,
    });

    const legionsCount = diff === 'easy' ? 2 : diff === 'medium' ? 3 : 4;
    const shipsPerRow = isOrangeGiant ? 4 : 3;
    const fighterHp = Math.round((diff === 'easy' ? 24 : diff === 'medium' ? 32 : 40) * 1.25);
    const colors = isOrangeGiant
      ? ['#f97316', '#fb923c', '#f59e0b', '#ef4444']
      : ['#ec4899', '#f43f5e', '#a855f7', '#3b82f6'];

    for (let leg = 0; leg < legionsCount; leg++) {
      for (let i = 0; i < shipsPerRow; i++) {
        enemies.current.push({
          id: `coop_leg_${leg}_${i}_${timestamp}`,
          x: (canvasWidth / (shipsPerRow + 1)) * (i + 1),
          y: -120 - leg * 135,
          width: 32,
          height: 24,
          vx: Math.random() * 0.6 - 0.3,
          vy: diff === 'easy' ? 1.15 : diff === 'medium' ? 1.3 : 1.45,
          hp: fighterHp,
          maxHp: fighterHp,
          color: colors[leg % colors.length],
          isBoss: false,
          lastShotTime: timestamp + 3000 + leg * 1000,
          fireInterval: 2050 + Math.random() * 600,
          waveOffset: i * 1.5 + leg,
        });
      }
    }

    if (isOrangeGiant) {
      const orangeHp = Math.round(getOrangeGiantBossHp(activeShipRef.current?.id || 'neon-cyan') * 1.35);
      enemies.current.push({
        id: `orange_giant_boss_${timestamp}`,
        x: canvasWidth / 2,
        y: -950,
        width: 186,
        height: 116,
        vx: 1.0,
        vy: 0.44,
        hp: orangeHp,
        maxHp: orangeHp,
        color: '#f97316',
        isBoss: true,
        lastShotTime: timestamp + 6200,
        fireInterval: 110,
        waveOffset: 0,
        isMegaBoss: true,
        isOrangeGiantBoss: true,
        megaPhaseStartTime: timestamp,
        isMegaShooting: true,
        lastSpecialOrdnanceTime: timestamp + 5000,
      });
    } else {
      const megaHp = diff === 'easy' ? 380 : diff === 'medium' ? 540 : 800;
      enemies.current.push({
        id: `megaboss_${timestamp}`,
        x: canvasWidth / 2,
        y: -850,
        width: 154,
        height: 96,
        vx: 0.9,
        vy: 0.4,
        hp: megaHp,
        maxHp: megaHp,
        color: '#a855f7',
        isBoss: true,
        lastShotTime: timestamp + 6000,
        fireInterval: 120,
        waveOffset: 0,
        isMegaBoss: true,
        megaPhaseStartTime: timestamp,
        isMegaShooting: true,
      });
    }
  };

  const spawnRaidWave = (waveNum: number, timestamp: number, canvasWidth: number) => {
    const isMilestoneBossWave = waveNum % 5 === 0;
    const isOrangeGiant = isMilestoneBossWave && Math.random() < 0.25;

    if (isOrangeGiant) {
      enemyWarningText.current = `🔥 ARMADA GÉANTE ORANGE VAGUE ${waveNum} — +5 000 💎`;
    } else if (isMilestoneBossWave) {
      enemyWarningText.current = `🚨 GRANDE ARMADA VAGUE ${waveNum} — +5 000 💎`;
    } else if (waveNum === 1) {
      enemyWarningText.current = `⚔️ RAID COOP VAGUE 1 — SURVIE (50% FLOTTE)`;
    } else {
      enemyWarningText.current = `☠️ ESSAIM SURVIE VAGUE ${waveNum} — DANGER EXTRÊME`;
    }
    enemyWarningTimer.current = isMilestoneBossWave ? 4600 : 2600;
    playSound(isMilestoneBossWave ? 'shield_break' : 'hit');

    let rows: number;
    let shipsPerRow: number;
    let fighterHp: number;
    let fireInterval: number;
    let fighterVy: number;

    if (isMilestoneBossWave) {
      rows = isOrangeGiant ? Math.min(8, 6 + Math.floor(waveNum / 5)) : Math.min(8, 6 + Math.floor(waveNum / 10));
      shipsPerRow = 6;
      fighterHp = ((isOrangeGiant ? 58 : 52) + waveNum * 14) * 3;
      fireInterval = Math.max(1450, 2100 - waveNum * 25);
      fighterVy = Math.min(1.95, 1.35 + waveNum * 0.04);
    } else if (waveNum === 1) {
      rows = 3;
      shipsPerRow = 5;
      fighterHp = 26 * 3;
      fireInterval = 2150;
      fighterVy = 1.2;
    } else {
      rows = Math.min(8, 5 + Math.floor((waveNum - 1) / 2));
      shipsPerRow = Math.min(7, 6 + Math.floor(waveNum / 8));
      fighterHp = (34 + waveNum * 8) * 3;
      fireInterval = Math.max(1550, 2350 - waveNum * 30);
      fighterVy = Math.min(1.85, 1.25 + waveNum * 0.035);
    }

    const raidColors = isOrangeGiant
      ? ['#f97316', '#fb923c', '#f59e0b', '#ef4444', '#facc15']
      : ['#ef4444', '#f43f5e', '#d946ef', '#f97316', '#ec4899'];

    for (let r = 0; r < rows; r++) {
      const color = raidColors[(r + waveNum) % raidColors.length];
      const startY = -42 - r * (isMilestoneBossWave ? 80 : 68);
      for (let i = 0; i < shipsPerRow; i++) {
        enemies.current.push({
          id: `raid_w${waveNum}_r${r}_s${i}_${timestamp}`,
          x: (canvasWidth / (shipsPerRow + 1)) * (i + 1),
          y: startY,
          width: 34,
          height: 25,
          vx: Math.random() * 0.7 - 0.35,
          vy: fighterVy,
          hp: fighterHp,
          maxHp: fighterHp,
          color,
          isBoss: false,
          lastShotTime: timestamp + (isMilestoneBossWave ? 1100 : 1250) + r * 350 + Math.random() * 1400,
          fireInterval: fireInterval + Math.random() * 600,
          waveOffset: i * 1.1 + r * 0.7,
        });
      }
    }

    if (waveNum >= 2) {
      const kamikazeCount = Math.min(6, (isMilestoneBossWave ? 3 : 2) + Math.floor(waveNum / 3));
      const kamikazeHp = Math.round((22 + waveNum * 5) * 3 * 1.6);
      for (let k = 0; k < kamikazeCount; k++) {
        const edgeX =
          k % 2 === 0
            ? 36 + Math.random() * (canvasWidth * 0.28)
            : canvasWidth - 36 - Math.random() * (canvasWidth * 0.28);
        enemies.current.push({
          id: `raid_kami_w${waveNum}_${k}_${timestamp}`,
          x: edgeX,
          y: -90 - k * 110,
          width: 32,
          height: 28,
          vx: 0,
          vy: 2.6,
          hp: kamikazeHp,
          maxHp: kamikazeHp,
          color: '#fb923c',
          isBoss: false,
          lastShotTime: timestamp + 999999,
          fireInterval: 999999,
          waveOffset: k,
          isKamikaze: true,
          kamikazeState: 'descending',
        });
      }
    }

    if (isMilestoneBossWave) {
      bossActive.current = true;
      const supportHp = (220 + waveNum * 35) * 3;
      const supportCount = Math.min(4, (isOrangeGiant ? 3 : 2) + Math.floor(waveNum / 10));
      for (let b = 0; b < supportCount; b++) {
        enemies.current.push({
          id: `raid_boss_sup_w${waveNum}_${b}_${timestamp}`,
          x: (canvasWidth / (supportCount + 1)) * (b + 1),
          y: -150 - b * 55,
          width: 76,
          height: 46,
          vx: b % 2 === 0 ? 1.6 : -1.6,
          vy: 0.85,
          hp: supportHp,
          maxHp: supportHp,
          color: isOrangeGiant ? '#fb923c' : '#f43f5e',
          isBoss: true,
          lastShotTime: timestamp + 1900,
          fireInterval: Math.max(1050, 1400 - waveNum * 20),
          waveOffset: b * Math.PI,
        });
      }

      const baseMegaHp = (650 + waveNum * 110) * 3;
      if (isOrangeGiant) {
        const orangeHp = getOrangeGiantBossHp(activeShipRef.current?.id || 'neon-cyan');
        enemies.current.push({
          id: `raid_orange_giant_w${waveNum}_${timestamp}`,
          x: canvasWidth / 2,
          y: -520,
          width: 186,
          height: 116,
          vx: Math.min(1.5, 1.0 + waveNum * 0.03),
          vy: 0.48,
          hp: orangeHp,
          maxHp: orangeHp,
          color: '#f97316',
          isBoss: true,
          lastShotTime: timestamp + 3600,
          fireInterval: 110,
          waveOffset: 0,
          isMegaBoss: true,
          isOrangeGiantBoss: true,
          megaPhaseStartTime: timestamp,
          isMegaShooting: true,
          lastSpecialOrdnanceTime: timestamp + 3000,
        });
      } else {
        enemies.current.push({
          id: `raid_megaboss_w${waveNum}_${timestamp}`,
          x: canvasWidth / 2,
          y: -480,
          width: 154,
          height: 96,
          vx: Math.min(1.45, 0.95 + waveNum * 0.03),
          vy: 0.48,
          hp: baseMegaHp,
          maxHp: baseMegaHp,
          color: '#a855f7',
          isBoss: true,
          lastShotTime: timestamp + 3500,
          fireInterval: 120,
          waveOffset: 0,
          isMegaBoss: true,
          megaPhaseStartTime: timestamp,
          isMegaShooting: true,
        });
      }
    }
  };

  // Initialize room players, stars, WS message handlers, and cleanup
  useEffect(() => {
    const canvas = canvasRef.current;
    const rect = canvas?.parentElement?.getBoundingClientRect();
    const initW = rect?.width || 380;
    const initH = rect?.height || 700;

    if (canvas) {
      canvas.width = initW;
      canvas.height = initH;
      const c2d = canvas.getContext('2d', { alpha: false });
      if (c2d) {
        const grad = c2d.createRadialGradient(initW / 2, initH / 3, 50, initW / 2, initH / 2, initW);
        grad.addColorStop(0, 'rgba(15, 23, 42, 0.45)');
        grad.addColorStop(0.5, 'rgba(8, 47, 72, 0.17)');
        grad.addColorStop(1, 'rgba(6, 6, 19, 0)');
        nebulaGradientRef.current = grad;
      }
    }

    const totalCount = Math.max(1, initialPlayers.length);
    initialPlayers.forEach((p, idx) => {
      const slotX = (initW / (totalCount + 1)) * (idx + 1);
      const slotY = initH * 0.78;
      playersRef.current.set(p.username, {
        ...p,
        integrity: 100,
        score: 0,
        x: slotX,
        y: slotY,
        tiltAngle: 0,
        hasShield: false,
        hasSuperShield: false,
        hasTalent: false,
        isEmpJammed: false,
        dead: false,
      });
      if (p.username === myUsername) {
        shipPos.current = { x: slotX, y: slotY };
        targetPos.current = { x: slotX, y: slotY };
      }
    });

    // Reset all Solo-identical timers
    isAliveRef.current = true;
    matchEndedRef.current = false;
    score.current = 0;
    runGems.current = 0;
    integrity.current = 100;
    gameTimer.current = 0;
    powerupShield.current = 0;
    powerupShieldTotalRef.current = 0;
    powerupMagnet.current = 0;
    powerupSlowMo.current = 0;
    powerupShoot.current = 0;
    powerupShootTotalRef.current = 0;
    bombCooldown.current = 0;
    mineCooldown.current = 0;
    activeTalentTimer.current = 0;
    talentCharge.current = 0;
    raidWaveRef.current = 1;
    raidWaveSpawnedRef.current = false;
    raidWaveDelayRef.current = 1200;

    const powerupTypes: (keyof UpgradesState)[] = ['shield', 'magnet', 'slowmo', 'repair', 'shoot', 'bomb', 'mine'];
    const raidInitMult = gameMode === 'raid' ? 1.8 : 1.0;
    powerupTypes.forEach((t, idx) => {
      const lvl = upgrades?.[t]?.spawn || 1;
      let baseWait = 8000 + Math.random() * 24000 + idx * 1000;
      if (lvl >= 5) baseWait = 1500 + Math.random() * 2500 + idx * 300;
      else if (lvl === 4) baseWait = 3000 + Math.random() * 4000 + idx * 400;
      else if (lvl === 3) baseWait = 4500 + Math.random() * 7500 + idx * 600;
      else if (lvl === 2) baseWait = 6000 + Math.random() * 14000 + idx * 800;
      const shootRarityMult = t === 'shoot' ? 1 / 0.45 : 1.0;
      const repairMult = gameMode !== 'raid' && t === 'repair' && superPowerups.includes('repair') ? 1 / 0.70 : 1.0;
      powerupSpawnCountdowns.current[t] = baseWait * raidInitMult * shootRarityMult * repairMult;
    });

    const starColors = ['#ffffff', '#cbd5e1', '#94a3b8', '#38bdf8', '#a3e635', '#f472b6'];
    stars.current = Array.from({ length: 60 }, () => ({
      x: Math.random() * initW,
      y: Math.random() * initH,
      size: Math.random() * 2 + 0.4,
      speed: Math.random() * 2.5 + 0.8,
      color: starColors[Math.floor(Math.random() * starColors.length)],
    }));

    const handleResize = () => {
      if (!canvas) return;
      const r = canvas.parentElement?.getBoundingClientRect();
      canvas.width = r?.width || 380;
      canvas.height = r?.height || 700;
      const c2d = canvas.getContext('2d', { alpha: false });
      if (c2d) {
        const g = c2d.createRadialGradient(
          canvas.width / 2,
          canvas.height / 3,
          50,
          canvas.width / 2,
          canvas.height / 2,
          canvas.width
        );
        g.addColorStop(0, 'rgba(15, 23, 42, 0.45)');
        g.addColorStop(0.5, 'rgba(8, 47, 72, 0.17)');
        g.addColorStop(1, 'rgba(6, 6, 19, 0)');
        nebulaGradientRef.current = g;
      }
    };
    window.addEventListener('resize', handleResize);

    const heartbeat = setInterval(() => {
      safeWsSend({ type: 'ping' });
    }, 15000);

    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data?.type === 'pong') return;

        if (data?.type === 'player_left') {
          playersRef.current.delete(data.username);
          return;
        }

        if (data?.type !== 'room_broadcast' || !data?.payload) return;
        const payload = data.payload;
        const sender = data.from as string;
        if (sender === myUsername) return;

        if (payload.type === 'player_state') {
          const existing = playersRef.current.get(sender) || {
            username: sender,
            shipId: payload.shipId || 'neon-cyan',
            shipLevel: payload.shipLevel || 0,
            isHost: false,
          };
          playersRef.current.set(sender, {
            ...existing,
            shipId: payload.shipId || existing.shipId,
            shipLevel: payload.shipLevel ?? existing.shipLevel ?? 0,
            x: payload.x,
            y: payload.y,
            tiltAngle: payload.tiltAngle || 0,
            integrity: payload.integrity ?? 100,
            score: payload.score ?? 0,
            hasShield: !!payload.hasShield,
            hasSuperShield: !!payload.hasSuperShield,
            hasTalent: !!payload.hasTalent,
            isEmpJammed: !!payload.isEmpJammed,
            dead: !!payload.dead,
          });
        } else if (payload.type === 'player_crash') {
          const existing = playersRef.current.get(sender);
          if (existing) {
            existing.dead = true;
            existing.integrity = 0;
            playersRef.current.set(sender, existing);
            emitExplosion(existing.x || 180, existing.y || 500, '#ef4444', 24);
            playSound('shield_break');
          }
        } else if (payload.type === 'shoot_batch' && Array.isArray(payload.lasers)) {
          for (const l of payload.lasers) {
            lasers.current.push({ ...l, owner: sender });
          }
        } else if (payload.type === 'player_mines' && Array.isArray(payload.mines)) {
          for (const m of payload.mines) {
            spaceMines.current.push({ ...m, owner: sender });
          }
        } else if (payload.type === 'player_bomb') {
          playSound('shield_break');
          applyBombImpactAt(payload.x, payload.y, payload.bombPowerLvl || 1, sender);
        } else if (payload.type === 'claim_gem' && isHost) {
          gems.current = gems.current.filter((g) => g.id !== payload.id);
        } else if (payload.type === 'claim_powerup' && isHost) {
          powerups.current = powerups.current.filter((p) => p.id !== payload.id);
        } else if (payload.type === 'score_credit' && payload.target === myUsername) {
          score.current += Number(payload.points) || 0;
          syncHudStats(false);
        } else if (payload.type === 'raid_wave_bonus' && !isHost) {
          runGems.current += Number(payload.gems) || 0;
          score.current += Number(payload.points) || 0;
          playSound('powerup');
          particles.current.push({
            x: (canvas?.width || 380) / 2,
            y: (canvas?.height || 700) * 0.42,
            vx: 0,
            vy: -1.1,
            radius: 0,
            color: '#34d399',
            alpha: 2.0,
            decay: 0.015,
            text: `+5 000 ÉMERAUDES ! 💎`,
          });
          syncHudStats(true);
        } else if (payload.type === 'world_sync' && !isHost) {
          const claimed = claimedIdsRef.current;
          if (Array.isArray(payload.hazards)) hazards.current = payload.hazards;
          if (Array.isArray(payload.gems)) {
            gems.current = payload.gems.filter((g: GemEntity) => !claimed.has(g.id));
          }
          if (Array.isArray(payload.powerups)) {
            powerups.current = payload.powerups.filter((p: PowerUp) => !claimed.has(p.id));
          }
          if (Array.isArray(payload.enemies)) enemies.current = payload.enemies;
          if (Array.isArray(payload.enemyLasers)) enemyLasers.current = payload.enemyLasers;
          if (Array.isArray(payload.enemyMines)) enemyMines.current = payload.enemyMines;
          if (Array.isArray(payload.empZones)) empZones.current = payload.empZones;
          if (typeof payload.raidWave === 'number') {
            raidWaveRef.current = payload.raidWave;
          }
          bossActive.current = Boolean(payload.bossActive);
          if (typeof payload.warningText === 'string' && payload.warningTimer > 0) {
            enemyWarningText.current = payload.warningText;
            enemyWarningTimer.current = payload.warningTimer;
          }
          if (payload.classicCyclePhase) {
            classicCyclePhaseRef.current = payload.classicCyclePhase;
          }
        }
      } catch {
        // Ignore malformed payloads
      }
    };

    ws.onerror = () => setConnectionLost(true);
    ws.onclose = () => {
      if (!matchEndedRef.current) setConnectionLost(true);
    };

    return () => {
      clearInterval(heartbeat);
      window.removeEventListener('resize', handleResize);
      ws.onmessage = null;
      ws.onerror = null;
      ws.onclose = null;
    };
  }, [ws, myUsername, isHost, gameMode]);

  // Controls setup matching Solo GameCanvas.tsx identically
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handlePointerMove = (clientX: number, clientY: number) => {
      if (!isAliveRef.current || matchEndedRef.current) return;
      const rect = canvas.getBoundingClientRect();
      targetPos.current = {
        x: Math.max(16, Math.min(canvas.width - 16, clientX - rect.left)),
        y: Math.max(30, Math.min(canvas.height - 40, clientY - rect.top)),
      };
    };

    const handleCanvasAction = (relativeX: number, relativeY: number, isTouch: boolean) => {
      if (!isAliveRef.current || matchEndedRef.current) return;

      const btnX = canvas.width - 70;
      const btnY = canvas.height - 85;
      if (Math.hypot(relativeX - btnX, relativeY - btnY) <= (isTouch ? 65 : 60)) {
        if (talentCharge.current >= 100) executeSpecialTalent();
        return;
      }

      if (unlockedPowerupsRef.current.includes('mine')) {
        const mineX = 70;
        const mineY = canvas.height - 85;
        if (Math.hypot(relativeX - mineX, relativeY - mineY) <= (isTouch ? 55 : 52)) {
          if (mineCooldown.current <= 0) executeSpaceMines();
          return;
        }
      }

      if (unlockedPowerupsRef.current.includes('bomb') && bombCooldown.current <= 0) {
        const bx = 76;
        const by = unlockedPowerupsRef.current.includes('mine') ? canvas.height - 134 : canvas.height - 85;
        if (Math.abs(relativeX - bx) <= (isTouch ? 62 : 60) && Math.abs(relativeY - by) <= (isTouch ? 20 : 18)) {
          executeBombBlast();
          return;
        }
        if (Math.hypot(relativeX - shipPos.current.x, relativeY - shipPos.current.y) <= (isTouch ? 48 : 46)) {
          const now = Date.now();
          if (now - lastShipBombTapRef.current <= 380) {
            lastShipBombTapRef.current = 0;
            executeBombBlast();
          } else {
            lastShipBombTapRef.current = now;
          }
        }
      }
    };

    const onMouseDown = (e: MouseEvent) => {
      if (Date.now() - lastTouchTime.current < 550) return;
      isPointerActive.current = true;
      const rect = canvas.getBoundingClientRect();
      handleCanvasAction(e.clientX - rect.left, e.clientY - rect.top, false);
    };

    const onMouseMove = (e: MouseEvent) => {
      if (Date.now() - lastTouchTime.current < 500) return;
      handlePointerMove(e.clientX, e.clientY);
    };

    const onMouseUp = () => { isPointerActive.current = false; };

    const onTouchStart = (e: TouchEvent) => {
      lastTouchTime.current = Date.now();
      isPointerActive.current = true;
      if (e.touches.length > 0) {
        const rect = canvas.getBoundingClientRect();
        handleCanvasAction(e.touches[0].clientX - rect.left, e.touches[0].clientY - rect.top, true);
      }
    };

    const onTouchMove = (e: TouchEvent) => {
      lastTouchTime.current = Date.now();
      if (isPointerActive.current && e.touches.length > 0) {
        handlePointerMove(e.touches[0].clientX, e.touches[0].clientY);
      }
    };

    const onTouchEnd = () => {
      lastTouchTime.current = Date.now();
      isPointerActive.current = false;
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (!isAliveRef.current || matchEndedRef.current) return;
      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        if (talentCharge.current >= 100) executeSpecialTalent();
      }
      if (e.key === 'b' || e.key === 'B') executeBombBlast();
      if (e.key === 'm' || e.key === 'M') executeSpaceMines();

      const step = 25;
      if (e.key === 'ArrowLeft' || e.key === 'q' || e.key === 'a') {
        targetPos.current.x = Math.max(16, targetPos.current.x - step);
      }
      if (e.key === 'ArrowRight' || e.key === 'd') {
        targetPos.current.x = Math.min(canvas.width - 16, targetPos.current.x + step);
      }
      if (e.key === 'ArrowUp' || e.key === 'z' || e.key === 'w') {
        targetPos.current.y = Math.max(30, targetPos.current.y - step);
      }
      if (e.key === 'ArrowDown' || e.key === 's') {
        targetPos.current.y = Math.min(canvas.height - 40, targetPos.current.y + step);
      }
    };

    canvas.addEventListener('mousedown', onMouseDown);
    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    canvas.addEventListener('touchstart', onTouchStart, { passive: true });
    canvas.addEventListener('touchmove', onTouchMove, { passive: true });
    window.addEventListener('touchend', onTouchEnd);
    window.addEventListener('keydown', onKeyDown);

    return () => {
      canvas.removeEventListener('mousedown', onMouseDown);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
      canvas.removeEventListener('touchstart', onTouchStart);
      canvas.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  // Main 60+ FPS SpaceFury Coop Engine Loop
  useEffect(() => {
    let animId: number;
    let lastTime = performance.now();
    const initialCanvas = canvasRef.current;
    const cachedCtx = initialCanvas?.getContext('2d', { alpha: false }) ?? null;

    const loop = (timestamp: number) => {
      const canvas = canvasRef.current;
      const ctx = cachedCtx || canvas?.getContext('2d', { alpha: false });
      if (!canvas || !ctx) {
        animId = requestAnimationFrame(loop);
        return;
      }

      const deltaTime = Math.min(40, Math.max(1, timestamp - lastTime));
      lastTime = timestamp;
      const frameScale = deltaTime / 16.67;
      const diff = difficultyRef.current;
      const slowCoeff = powerupSlowMo.current > 0 ? getSlowMoCoeff(upgradesRef.current) : 1.0;

      // 1. Background + Nebula + Starfield
      ctx.fillStyle = '#060613';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      if (nebulaGradientRef.current) {
        ctx.fillStyle = nebulaGradientRef.current;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      const starMoveScale = slowCoeff * (deltaTime / 12);
      for (let i = 0; i < stars.current.length; i++) {
        const star = stars.current[i];
        star.y += star.speed * starMoveScale;
        if (star.y > canvas.height) {
          star.y = -5;
          star.x = Math.random() * canvas.width;
        }
        ctx.fillStyle = star.color;
        const sSize = star.size * 1.6;
        ctx.fillRect(star.x - star.size * 0.8, star.y - star.size * 0.8, sSize, sSize);
      }

      if (!matchEndedRef.current) {
        gameTimer.current += deltaTime;

        // 2. Local Power-ups & Cooldowns
        if (isAliveRef.current) {
          if (powerupShield.current > 0) powerupShield.current = Math.max(0, powerupShield.current - deltaTime);
          if (powerupMagnet.current > 0) powerupMagnet.current = Math.max(0, powerupMagnet.current - deltaTime);
          if (powerupSlowMo.current > 0) powerupSlowMo.current = Math.max(0, powerupSlowMo.current - deltaTime);
          if (powerupShoot.current > 0) powerupShoot.current = Math.max(0, powerupShoot.current - deltaTime);
          if (bombCooldown.current > 0) bombCooldown.current = Math.max(0, bombCooldown.current - deltaTime);
          if (mineCooldown.current > 0) mineCooldown.current = Math.max(0, mineCooldown.current - deltaTime);

          const shieldSec = powerupShield.current > 0 ? Math.ceil(powerupShield.current / 1000) : 0;
          const magnetSec = powerupMagnet.current > 0 ? Math.ceil(powerupMagnet.current / 1000) : 0;
          const slowmoSec = powerupSlowMo.current > 0 ? Math.ceil(powerupSlowMo.current / 1000) : 0;
          const shootSec = powerupShoot.current > 0 ? Math.ceil(powerupShoot.current / 1000) : 0;
          const prevP = lastReportedPowerupsRef.current;
          if (
            prevP.shield !== shieldSec ||
            prevP.magnet !== magnetSec ||
            prevP.slowmo !== slowmoSec ||
            prevP.shoot !== shootSec
          ) {
            lastReportedPowerupsRef.current = { shield: shieldSec, magnet: magnetSec, slowmo: slowmoSec, shoot: shootSec };
            setPowerupDurations({ shield: shieldSec, magnet: magnetSec, slowmo: slowmoSec, shoot: shootSec });
          }

          // Continuous Special Talent Fire
          if (activeTalentTimer.current > 0) {
            activeTalentTimer.current = Math.max(0, activeTalentTimer.current - deltaTime);
            const baseFDelay = activeShipRef.current?.id === 'orion-jet' ? 95 : 140;
            const fDelay = isEmpJammedRef.current ? Math.round(baseFDelay * 1.65) : baseFDelay;
            if (timestamp - lastTalentShootTime.current > fDelay) {
              lastTalentShootTime.current = timestamp;
              const batch = buildTalentLasers(
                activeShipRef.current?.id || 'neon-cyan',
                activeShipRef.current?.color || '#06b6d4',
                shipPos.current.x,
                shipPos.current.y,
                myUsername
              );
              lasers.current.push(...batch);
              for (let i = 0; i < 4; i++) {
                particles.current.push({
                  x: shipPos.current.x + (Math.random() * 16 - 8),
                  y: shipPos.current.y - 20,
                  vx: Math.random() * 5 - 2.5,
                  vy: -Math.random() * 3 - 3,
                  radius: Math.random() * 2.5 + 1.2,
                  color: activeShipRef.current?.color || '#22d3ee',
                  alpha: 1.0,
                  decay: 0.06,
                });
              }
              safeWsSend({ type: 'broadcast_room', payload: { type: 'shoot_batch', lasers: batch } });
            }
          } else {
            const cdTime = getTalentCooldownMs(activeShipRef.current?.id || 'neon-cyan');
            talentCharge.current = Math.min(100, talentCharge.current + (deltaTime / cdTime) * 100);
          }

          // Auto-fire Tir Laser powerup
          if (powerupShoot.current > 0) {
            const sInterval = getShootIntervalMs(upgradesRef.current, isEmpJammedRef.current);
            if (timestamp - lastShootTime.current > sInterval) {
              lastShootTime.current = timestamp;
              playSound('collect');
              const shootWeaponLvl = upgradesRef.current?.shoot?.power || 1;
              const isSuperDestructor =
                superPowerupsRef.current.includes('shoot') &&
                powerupShootTotalRef.current > 0 &&
                powerupShoot.current > powerupShootTotalRef.current * 0.5;
              const activeLaserDmg = getShootDamageVal(upgradesRef.current) * (isSuperDestructor ? 3 : 1);
              const batch = buildNormalShootLasers(
                activeShipRef.current?.color || '#ef4444',
                shootWeaponLvl,
                activeLaserDmg,
                isSuperDestructor,
                shipPos.current.x,
                shipPos.current.y,
                myUsername
              );
              lasers.current.push(...batch);
              safeWsSend({ type: 'broadcast_room', payload: { type: 'shoot_batch', lasers: batch } });
            }
          }
        }

        if (enemyWarningTimer.current > 0) {
          enemyWarningTimer.current -= deltaTime;
        }

        // 3. HOST AUTHORITATIVE SPAWNING (Identical to Solo Infini & Raid)
        if (isHost) {
          const gameSec = gameTimer.current / 1000;
          let obstacleSpawnInterval = diff === 'easy'
            ? Math.max(500, 1600 - gameSec * 12)
            : diff === 'medium'
            ? Math.max(420, 1400 - gameSec * 14)
            : Math.max(380, 1300 - gameSec * 16);
          if (gameModeRef.current === 'raid') {
            obstacleSpawnInterval = Math.max(240, obstacleSpawnInterval * 0.65);
          }

          // Raid EMP zones (Wave 2+)
          if (
            gameModeRef.current === 'raid' &&
            raidWaveRef.current >= 2 &&
            empZones.current.length < 2 &&
            timestamp - lastRaidEmpSpawnTime.current > 13000
          ) {
            lastRaidEmpSpawnTime.current = timestamp;
            const zoneRadius = 82 + Math.random() * 24;
            const zoneX = Math.max(zoneRadius + 10, Math.min(canvas.width - zoneRadius - 10, Math.random() * canvas.width));
            empZones.current.push({
              id: `emp_${timestamp}_${Math.random().toString(36).slice(2, 6)}`,
              x: zoneX,
              y: -zoneRadius - 15,
              vy: 0.95,
              radius: zoneRadius,
              life: 14500,
              maxLife: 14500,
              pulsePhase: Math.random() * Math.PI * 2,
            });
          }

          // Raid Meteor Shower (Wave 2+)
          if (
            gameModeRef.current === 'raid' &&
            raidWaveRef.current >= 2 &&
            timestamp - lastRaidMeteorShowerTime.current > 15500
          ) {
            lastRaidMeteorShowerTime.current = timestamp;
            if (enemyWarningTimer.current <= 0) {
              enemyWarningText.current = '☄️ PLUIE DE MÉTÉORES RAPIDES !';
              enemyWarningTimer.current = 2100;
            }
            playSound('shield_break');
            const meteorCount = 6 + Math.min(4, Math.floor(raidWaveRef.current / 2));
            for (let m = 0; m < meteorCount; m++) {
              const mRad = 13 + Math.random() * 9;
              hazards.current.push({
                id: `meteor_${timestamp}_${m}_${Math.random().toString(36).slice(2, 6)}`,
                x: Math.random() * (canvas.width - 40) + 20,
                y: -30 - m * 52,
                radius: mRad,
                speed: 6.0 + Math.random() * 2.4,
                angle: Math.PI / 2 + (Math.random() * 0.62 - 0.31),
                spinSpeed: Math.random() * 0.14 - 0.07,
                spinAngle: Math.random() * Math.PI,
                color: '#fb923c',
                hType: 'comet',
                maxHp: Math.max(3, Math.ceil(mRad / 4)),
                hp: Math.max(3, Math.ceil(mRad / 4)),
                isMeteor: true,
              });
            }
          }

          // Raid Kamikaze flank reinforcements (Wave 2+)
          if (
            gameModeRef.current === 'raid' &&
            raidWaveRef.current >= 2 &&
            enemies.current.length > 0 &&
            enemies.current.length < 52 &&
            timestamp - lastRaidKamikazeFlankTime.current > 15000
          ) {
            lastRaidKamikazeFlankTime.current = timestamp;
            const kamiHp = Math.round((20 + raidWaveRef.current * 5) * 3 * 1.6);
            for (let k = 0; k < 2; k++) {
              enemies.current.push({
                id: `raid_flank_kami_${timestamp}_${k}`,
                x: k === 0 ? 34 + Math.random() * 45 : canvas.width - 34 - Math.random() * 45,
                y: -50 - k * 45,
                width: 32,
                height: 28,
                vx: 0,
                vy: 2.7,
                hp: kamiHp,
                maxHp: kamiHp,
                color: '#fb923c',
                isBoss: false,
                lastShotTime: timestamp + 999999,
                fireInterval: 999999,
                waveOffset: k,
                isKamikaze: true,
                kamikazeState: 'descending',
              });
            }
          }

          // Spawn Hazards
          if (timestamp - lastSpawnTime.current > obstacleSpawnInterval) {
            lastSpawnTime.current = timestamp;
            const sizeDice = Math.random();
            let radiusInput = 18;
            let speedFactor = 0.95;
            let healthDivisor = 8;
            let extraHp = 0;

            if (sizeDice < 0.15) {
              radiusInput = Math.random() * 4 + 6;
              speedFactor = 1.6;
              healthDivisor = 12;
            } else if (sizeDice < 0.45) {
              radiusInput = Math.random() * 6 + 11;
              speedFactor = 1.25;
              healthDivisor = 10;
            } else if (sizeDice < 0.85) {
              radiusInput = Math.random() * 8 + 18;
              speedFactor = 0.95;
              healthDivisor = 8;
            } else {
              radiusInput = Math.random() * 12 + 35;
              speedFactor = 0.65;
              healthDivisor = 4.5;
              extraHp = 3;
            }

            const hType: 'asteroid' | 'comet' | 'spaceDebris' =
              Math.random() < 0.15 ? 'comet' : Math.random() < 0.42 ? 'spaceDebris' : 'asteroid';

            let speedBase = (Math.random() * 2.6 + 2.0 + Math.min(3.5, gameSec * 0.035)) * speedFactor;
            if (diff === 'easy') speedBase *= 0.75;
            else if (diff === 'medium') speedBase *= 0.9;
            if (gameModeRef.current === 'raid') speedBase *= 1.15;

            const classicAdv = gameTimer.current >= 22000 || score.current >= 1500;
            const classicExpRate = enemies.current.length > 0 ? 0.165 : 0.1;
            const isExplosiveHazard =
              hType === 'asteroid' &&
              (gameModeRef.current === 'raid'
                ? Math.random() < (raidWaveRef.current >= 2 ? 0.28 : 0.12)
                : classicAdv && Math.random() < classicExpRate);

            const baseHp = Math.max(1, Math.ceil(radiusInput / healthDivisor) + extraHp);
            const calcHp =
              gameModeRef.current === 'raid'
                ? Math.max(2, Math.ceil(baseHp * (isExplosiveHazard ? 1.65 : 1.45)))
                : isExplosiveHazard
                ? Math.max(2, Math.ceil(baseHp * 1.25))
                : baseHp;

            hazards.current.push({
              id: `haz_${Math.random().toString(36).slice(2)}`,
              x: Math.random() * (canvas.width - 40) + 20,
              y: -radiusInput - 15,
              radius: radiusInput,
              speed: speedBase,
              angle: Math.PI / 2 + (Math.random() * 0.3 - 0.15),
              spinSpeed: Math.random() * 0.08 - 0.04,
              spinAngle: Math.random() * Math.PI,
              color: isExplosiveHazard
                ? '#ef4444'
                : hType === 'comet'
                ? '#f43f5e'
                : hType === 'spaceDebris'
                ? '#fda4af'
                : sizeDice >= 0.85
                ? '#eab308'
                : '#a1a1aa',
              hType,
              maxHp: calcHp,
              hp: calcHp,
              isExplosive: isExplosiveHazard,
            });
          }

          // Spawn Gems
          if (timestamp - lastGemSpawnTime.current > getGemSpawnIntervalMs(gameModeRef.current)) {
            lastGemSpawnTime.current = timestamp;
            const gemDice = Math.random();
            let gemType: 'emerald' | 'sapphire' | 'ruby' = 'emerald';
            let gColor = '#10b981';
            let gValue = 1;
            if (gemDice > 0.88) {
              gemType = 'ruby';
              gColor = '#ec4899';
              gValue = 5;
            } else if (gemDice > 0.65) {
              gemType = 'sapphire';
              gColor = '#38bdf8';
              gValue = 2;
            }
            gems.current.push({
              id: `gem_${Math.random().toString(36).slice(2)}`,
              x: Math.random() * (canvas.width - 40) + 20,
              y: -25,
              radius: 9,
              speed: Math.random() * 1.5 + 1.8,
              type: gemType,
              color: gColor,
              value: gValue,
            });
          }

          // Spawn PowerUps
          const powerupTypes: (keyof UpgradesState)[] = ['shield', 'magnet', 'slowmo', 'repair', 'shoot'];
          const pColors: Record<keyof UpgradesState, string> = {
            shield: '#22d3ee',
            magnet: '#f59e0b',
            slowmo: '#a855f7',
            repair: '#10b981',
            shoot: activeShipRef.current?.color || '#ef4444',
            bomb: '#fb923c',
            mine: '#facc15',
          };
          powerupTypes.forEach((pType) => {
            if (!unlockedPowerupsRef.current.includes(pType)) return;
            if (pType === 'slowmo' && enemies.current.length > 0) return;
            powerupSpawnCountdowns.current[pType] -= deltaTime;
            if (powerupSpawnCountdowns.current[pType] <= 0) {
              powerupSpawnCountdowns.current[pType] = getNextPowerupIntervalMs(
                upgradesRef.current,
                pType,
                gameModeRef.current,
                superPowerupsRef.current
              );
              powerups.current.push({
                id: `pow_${Math.random().toString(36).slice(2)}`,
                x: Math.random() * (canvas.width - 40) + 20,
                y: -30,
                radius: 18,
                speed: Math.random() * 0.8 + 1.6,
                type: pType,
                color: pColors[pType],
              });
            }
          });

          // Infini Mega Raids & Cycle OR Raid Waves
          if (gameModeRef.current === 'raid') {
            if (!raidWaveSpawnedRef.current) {
              raidWaveDelayRef.current -= deltaTime;
              if (raidWaveDelayRef.current <= 0) {
                spawnRaidWave(raidWaveRef.current, timestamp, canvas.width);
                raidWaveSpawnedRef.current = true;
              }
            } else if (enemies.current.length === 0) {
              const clearedWave = raidWaveRef.current;
              if (clearedWave % 5 === 0) {
                runGems.current += 5000;
                score.current += 2500;
                playSound('powerup');
                enemyWarningText.current = `🏆 VAGUE ${clearedWave} SURVÉCUE ! +5 000 💎`;
                enemyWarningTimer.current = 3500;
                particles.current.push({
                  x: canvas.width / 2,
                  y: canvas.height * 0.42,
                  vx: 0,
                  vy: -1.1,
                  radius: 0,
                  color: '#34d399',
                  alpha: 2.0,
                  decay: 0.015,
                  text: '+5 000 ÉMERAUDES ! 💎',
                });
                safeWsSend({
                  type: 'broadcast_room',
                  payload: { type: 'raid_wave_bonus', wave: clearedWave, gems: 5000, points: 2500 },
                });
                syncHudStats(true);
              }
              raidWaveRef.current = clearedWave + 1;
              setHudWave(raidWaveRef.current);
              raidWaveSpawnedRef.current = false;
              raidWaveDelayRef.current = clearedWave % 5 === 0 ? 3000 : 1800;
            }
          } else {
            // Classic Infini cycle
            if (classicCyclePhaseRef.current === 'escalation') {
              if (score.current >= nextMegaraidScore.current) {
                triggerMegaRaidEvent(timestamp, canvas.width, canvas.height);
                nextMegaraidScore.current = Math.max(
                  nextMegaraidScore.current + 13300,
                  Math.floor(score.current / 13300) * 13300 + 13300
                );
              }
              const spontaneousThreshold = diff === 'easy' ? 6000 : diff === 'medium' ? 4500 : 3500;
              if (score.current >= spontaneousThreshold && timestamp > nextRandomMegaRaidTime.current) {
                triggerMegaRaidEvent(timestamp, canvas.width, canvas.height);
                const cooldownAdd = (diff === 'easy' ? 90000 : diff === 'medium' ? 75000 : 60000) / 0.75;
                nextRandomMegaRaidTime.current = timestamp + cooldownAdd + Math.random() * cooldownAdd;
              }
            }

            const cyclePhase = classicCyclePhaseRef.current;
            if (cyclePhase === 'quiet_pause') {
              classicQuietTimerRef.current -= deltaTime;
              if (classicQuietTimerRef.current <= 0) {
                classicCyclePhaseRef.current = 'escalation';
                classicQuietTimerRef.current = 0;
                classicMediumBossCountRef.current = 0;
                classicCycleStageTimeRef.current = 0;
                lastClassicMediumBossTime.current = timestamp;
                lastEnemyFleetTime.current = timestamp - 26000;
                lastClassicKamikazeTime.current = timestamp;
                enemyWarningText.current = '⚠️ NOUVELLE VAGUE ENNEMIE EN APPROCHE !';
                enemyWarningTimer.current = 2000;
              }
            } else if (cyclePhase === 'climax_hold') {
              if (enemies.current.length === 0) {
                classicCyclePhaseRef.current = 'quiet_pause';
                classicQuietTimerRef.current = 5000;
                bossActive.current = false;
                enemyWarningText.current = '✨ ESPACE TRANQUILLE — 5s DE RÉPIT';
                enemyWarningTimer.current = 3200;
                playSound('powerup');
              }
            } else {
              classicCycleStageTimeRef.current += deltaTime;
              const activeMediumBosses = enemies.current.filter((e) => e.isBoss && !e.isMegaBoss);
              if (
                classicMediumBossCountRef.current < 3 &&
                classicCycleStageTimeRef.current >= 16000 &&
                timestamp - lastClassicMediumBossTime.current > 15000 &&
                activeMediumBosses.length < 4
              ) {
                lastClassicMediumBossTime.current = timestamp;
                const laneIdx = classicMediumBossCountRef.current;
                classicMediumBossCountRef.current += 1;
                bossActive.current = true;
                const slotX = (canvas.width / 4) * (laneIdx + 1);
                const bossHpValue = Math.round((diff === 'easy' ? 85 : diff === 'medium' ? 115 : 145) + score.current * 0.02);
                enemyWarningText.current =
                  classicMediumBossCountRef.current >= 3
                    ? '🚨 LIGNE DE BOSS MOYENS FORMÉE — ALERTE IMMINENTE !'
                    : 'ALERT : SpaceFury INTERCEPTOR BOSS';
                enemyWarningTimer.current = 2300;
                playSound('shield_break');
                enemies.current.push({
                  id: `boss_line_${timestamp}_${laneIdx}`,
                  x: slotX,
                  y: -55,
                  width: 80,
                  height: 48,
                  vx: laneIdx % 2 === 0 ? 1.1 : -1.1,
                  vy: 0.8,
                  hp: bossHpValue,
                  maxHp: bossHpValue,
                  color: '#ef4444',
                  isBoss: true,
                  lastShotTime: timestamp + 1100,
                  fireInterval: diff === 'easy' ? 2200 : diff === 'medium' ? 1950 : 1750,
                  waveOffset: laneIdx * 1.2,
                  laneIndex: laneIdx,
                });
              }

              if (
                classicMediumBossCountRef.current >= 3 &&
                timestamp - lastClassicMediumBossTime.current > 7500
              ) {
                triggerClassicTwoOrangeGiants(timestamp, canvas.width);
              } else if (timestamp - lastEnemyFleetTime.current > 24000) {
                lastEnemyFleetTime.current = timestamp;
                enemyWarningText.current = 'WARNING : ALIEN FIGHTER SQUAD';
                enemyWarningTimer.current = 2200;
                playSound('hit');

                const count = diff === 'easy' ? 2 + Math.floor(Math.random() * 2) : 3 + Math.floor(Math.random() * 2);
                const fighterHp = diff === 'easy' ? 22 : diff === 'medium' ? 30 : 38;
                for (let i = 0; i < count; i++) {
                  enemies.current.push({
                    id: `enemy_${timestamp}_${i}`,
                    x: (canvas.width / (count + 1)) * (i + 1),
                    y: -40 - i * 25,
                    width: 34,
                    height: 25,
                    vx: Math.random() * 1.2 - 0.6,
                    vy: diff === 'easy' ? 1.2 : diff === 'medium' ? 1.38 : 1.5,
                    hp: fighterHp,
                    maxHp: fighterHp,
                    color: i % 2 === 0 ? '#ec4899' : '#f43f5e',
                    isBoss: false,
                    lastShotTime: timestamp + 500 + Math.random() * 1000,
                    fireInterval: (diff === 'easy' ? 2450 : diff === 'medium' ? 2150 : 1950) + Math.random() * 600,
                    waveOffset: i * 1.5,
                  });
                }

                if (gameTimer.current >= 22000 || score.current >= 1500) {
                  const squadKamiCount = diff === 'hard' ? 1 + (Math.random() < 0.5 ? 1 : 0) : Math.random() < 0.75 ? 1 : 0;
                  const squadKamiHp = diff === 'easy' ? 42 : diff === 'medium' ? 61 : 77;
                  for (let k = 0; k < squadKamiCount; k++) {
                    enemies.current.push({
                      id: `classic_squad_kami_${timestamp}_${k}`,
                      x: k === 0 ? 38 + Math.random() * 48 : canvas.width - 38 - Math.random() * 48,
                      y: -70 - k * 55,
                      width: 32,
                      height: 28,
                      vx: 0,
                      vy: 2.3,
                      hp: squadKamiHp,
                      maxHp: squadKamiHp,
                      color: '#fb923c',
                      isBoss: false,
                      lastShotTime: timestamp + 999999,
                      fireInterval: 999999,
                      waveOffset: k,
                      isKamikaze: true,
                      kamikazeState: 'descending',
                    });
                  }
                }
              }

              if (
                (gameTimer.current >= 22000 || score.current >= 1500) &&
                enemies.current.length < 24 &&
                timestamp - lastClassicKamikazeTime.current > (diff === 'easy' ? 36000 : diff === 'medium' ? 29333 : 24000)
              ) {
                lastClassicKamikazeTime.current = timestamp;
                const patrolCount = (diff === 'hard' || bossActive.current) && Math.random() < 0.75 ? 2 : 1;
                const patrolHp = diff === 'easy' ? 42 : diff === 'medium' ? 61 : 77;
                for (let k = 0; k < patrolCount; k++) {
                  enemies.current.push({
                    id: `classic_patrol_kami_${timestamp}_${k}`,
                    x: k === 0 ? 40 + Math.random() * (canvas.width - 80) : canvas.width - 40 - Math.random() * 50,
                    y: -55 - k * 60,
                    width: 32,
                    height: 28,
                    vx: 0,
                    vy: 2.35,
                    hp: patrolHp,
                    maxHp: patrolHp,
                    color: '#fb923c',
                    isBoss: false,
                    lastShotTime: timestamp + 999999,
                    fireInterval: 999999,
                    waveOffset: k,
                    isKamikaze: true,
                    kamikazeState: 'descending',
                  });
                }
              }
            }
          }
        }

        // 4. EMP Jamming Zones (Physics + Local Drain)
        isEmpJammedRef.current = false;
        if (gameModeRef.current === 'raid') {
          empZones.current = empZones.current.filter((zone) => {
            zone.life -= deltaTime;
            zone.y += zone.vy * slowCoeff * (deltaTime / 12);
            if (zone.life <= 0 || zone.y - zone.radius > canvas.height + 20) return false;
            if (isAliveRef.current && Math.hypot(shipPos.current.x - zone.x, shipPos.current.y - zone.y) <= zone.radius + 10) {
              isEmpJammedRef.current = true;
            }
            drawEmpZoneEntity(ctx, zone, timestamp);
            return true;
          });

          const isTalentShieldEmp = activeTalentTimer.current > 0 && (shipUpgradeLevelRef.current || 0) >= 3;
          if (isEmpJammedRef.current && isAliveRef.current && !isTalentShieldEmp) {
            integrity.current = Math.max(0, integrity.current - 5 * (deltaTime / 1000));
            empDamageAccumRef.current += deltaTime;
            if (empDamageAccumRef.current >= 1000) {
              empDamageAccumRef.current -= 1000;
              particles.current.push({
                x: shipPos.current.x,
                y: shipPos.current.y - 24,
                vx: 0,
                vy: -1.1,
                radius: 0,
                color: '#22d3ee',
                alpha: 1.25,
                decay: 0.03,
                text: '-5% EMP ⚡',
              });
            }
            syncHudStats(false);
            if (integrity.current <= 0) handleLocalCrash();
          } else {
            empDamageAccumRef.current = 0;
          }
        }

        // 5. Steer local ship smoothly & passive score
        if (isAliveRef.current) {
          const empMoveMult = isEmpJammedRef.current ? 0.42 : 1.0;
          const lerpCoeff = 1 - Math.pow(1 - 0.14 * empMoveMult, frameScale);
          shipPos.current.x += (targetPos.current.x - shipPos.current.x) * lerpCoeff;
          shipPos.current.y += (targetPos.current.y - shipPos.current.y) * lerpCoeff;

          if (Math.random() < 0.48 * frameScale) {
            particles.current.push({
              x: shipPos.current.x + (Math.random() * 8 - 4),
              y: shipPos.current.y + 14,
              vx: Math.random() * 1.8 - 0.9,
              vy: Math.random() * 2 + 2.5,
              radius: Math.random() * 2.8 + 0.8,
              color: activeShipRef.current?.color || '#06b6d4',
              alpha: 1.0,
              decay: 0.045,
            });
          }

          score.current += frameScale;
          syncHudStats(false);
        }

        // 6. HAZARDS
        hazards.current = hazards.current.filter((hazard) => {
          hazard.spinAngle += hazard.spinSpeed * slowCoeff * (deltaTime / 12);
          hazard.x += Math.cos(hazard.angle) * hazard.speed * slowCoeff * (deltaTime / 12);
          hazard.y += Math.sin(hazard.angle) * hazard.speed * slowCoeff * (deltaTime / 12);

          drawHazardEntity(ctx, hazard, timestamp);

          if (isAliveRef.current) {
            const dist = Math.hypot(hazard.x - shipPos.current.x, hazard.y - shipPos.current.y);
            if (dist < hazard.radius + 15) {
              const shipLvl = shipUpgradeLevelRef.current || 0;
              const isTalentShield = activeTalentTimer.current > 0 && shipLvl >= 3;
              const isSuperInvuln = isSuperShieldInvulnerable();
              const baseResistanceMult = shipLvl >= 6 ? 0.35 : shipLvl >= 2 ? 0.55 : shipLvl >= 1 ? 0.8 : 1.0;
              const isSmallAsteroid = hazard.radius < 18;

              if (hazard.isExplosive) {
                const hasShield = powerupShield.current > 0;
                const hasSuperShield = superPowerupsRef.current.includes('shield');
                const isRaid = gameModeRef.current === 'raid';
                if (isTalentShield || isSuperInvuln) {
                  playSound('hit');
                  emitExplosion(hazard.x, hazard.y, '#38bdf8', 14);
                } else if (hasShield && hasSuperShield) {
                  const expDmg = isRaid ? (isSmallAsteroid ? 20 : 40) : 40;
                  powerupShield.current = Math.max(0, powerupShield.current - getShieldResistanceDurationDecrease());
                  integrity.current = Math.max(0, integrity.current - expDmg);
                  playSound(powerupShield.current <= 0 ? 'shield_break' : 'hit');
                } else if (hasShield) {
                  const expDmg = isRaid ? (isSmallAsteroid ? 26 : 50) : 55;
                  powerupShield.current = Math.max(0, powerupShield.current - getShieldResistanceDurationDecrease());
                  integrity.current = Math.max(0, integrity.current - expDmg);
                  playSound(powerupShield.current <= 0 ? 'shield_break' : 'hit');
                } else {
                  const expDmg = isRaid ? (isSmallAsteroid ? 35 : 65) : 70;
                  integrity.current = Math.max(0, integrity.current - expDmg);
                  playSound('shield_break');
                }
                triggerExplosiveAsteroidBlast(hazard, true);
                if (integrity.current <= 0) handleLocalCrash();
              } else if (gameModeRef.current === 'raid') {
                const raidDirectDmg = isSmallAsteroid ? 20 : 50;
                if (isTalentShield || isSuperInvuln) {
                  playSound('hit');
                  emitExplosion(hazard.x, hazard.y, activeShipRef.current?.color || '#38bdf8', 14);
                } else if (powerupShield.current > 0) {
                  const hasSuperShield = superPowerupsRef.current.includes('shield');
                  powerupShield.current = Math.max(0, powerupShield.current - getShieldResistanceDurationDecrease());
                  const pierceDmg = hasSuperShield ? (isSmallAsteroid ? 12 : 30) : (isSmallAsteroid ? 15 : 38);
                  integrity.current = Math.max(0, integrity.current - pierceDmg);
                  playSound(powerupShield.current <= 0 ? 'shield_break' : 'hit');
                } else {
                  integrity.current = Math.max(0, integrity.current - raidDirectDmg);
                  playSound('shield_break');
                }
                emitExplosion(shipPos.current.x, shipPos.current.y, '#ef4444', 16);
                if (integrity.current <= 0) handleLocalCrash();
              } else {
                if (isTalentShield || isSuperInvuln) {
                  playSound('hit');
                  emitExplosion(hazard.x, hazard.y, activeShipRef.current?.color || '#38bdf8', 14);
                } else if (powerupShield.current > 0) {
                  powerupShield.current = Math.max(0, powerupShield.current - getShieldResistanceDurationDecrease());
                  playSound(powerupShield.current <= 0 ? 'shield_break' : 'hit');
                  emitExplosion(hazard.x, hazard.y, '#22d3ee', 14);
                } else {
                  const dmgScale = diff === 'easy' ? 0.6 : diff === 'medium' ? 0.85 : 1.0;
                  const finalDmg = Math.max(1, Math.floor(Math.ceil(hazard.radius * 1.5 * dmgScale) * baseResistanceMult));
                  integrity.current = Math.max(0, integrity.current - finalDmg);
                  playSound('hit');
                  emitExplosion(shipPos.current.x, shipPos.current.y, '#ef4444', 14);
                  if (integrity.current <= 0) handleLocalCrash();
                }
              }
              syncHudStats(true);
              return false;
            }
          }

          return hazard.y < canvas.height + 40;
        });

        // 7. GEMS (anti-lag merge > 65 + Magnet pull + Claim)
        if (gems.current.length > 65) {
          const stacked: GemEntity[] = [];
          const used = new Set<number>();
          for (let i = 0; i < gems.current.length; i++) {
            if (used.has(i)) continue;
            const g1 = gems.current[i];
            used.add(i);
            let cnt = 1;
            let total = Math.max(1, Math.round(Number(g1.value) || 1));
            let sx = g1.x;
            let sy = g1.y;
            for (let j = i + 1; j < gems.current.length; j++) {
              if (used.has(j)) continue;
              const g2 = gems.current[j];
              if (Math.hypot(g2.x - g1.x, g2.y - g1.y) < 130) {
                used.add(j);
                cnt++;
                total += Math.max(1, Math.round(Number(g2.value) || 1));
                sx += g2.x;
                sy += g2.y;
              }
            }
            if (cnt > 1) {
              stacked.push({
                id: `st_${i}_${Math.round(timestamp)}`,
                x: sx / cnt,
                y: sy / cnt,
                radius: Math.min(24, 9 + Math.log2(total) * 3.0),
                speed: Math.max(1.7, g1.speed - 0.15),
                value: total,
                type: 'emerald',
                color: '#34d399',
              });
            } else {
              stacked.push(g1);
            }
          }
          gems.current = stacked;
        }

        gems.current = gems.current.filter((gem) => {
          if (isAliveRef.current && powerupMagnet.current > 0 && !superPowerupsRef.current.includes('magnet')) {
            const dx = shipPos.current.x - gem.x;
            const dy = shipPos.current.y - gem.y;
            const d = Math.hypot(dx, dy);
            const mRad = getMagnetRadiusPx(upgradesRef.current);
            if (d > 1 && d < mRad) {
              gem.x += (dx / d) * 7.8 * (deltaTime / 12);
              gem.y += (dy / d) * 7.8 * (deltaTime / 12);
            } else {
              gem.y += gem.speed * slowCoeff * (deltaTime / 12);
            }
          } else {
            gem.y += gem.speed * slowCoeff * (deltaTime / 12);
          }

          drawGemEntity(ctx, gem);

          if (isAliveRef.current && Math.hypot(gem.x - shipPos.current.x, gem.y - shipPos.current.y) < gem.radius + 18) {
            runGems.current += gem.value;
            score.current += gem.value * 75;
            playSound('collect');
            emitExplosion(gem.x, gem.y, gem.color, 10);
            claimedIdsRef.current.add(gem.id);
            if (!isHost) {
              safeWsSend({ type: 'broadcast_room', payload: { type: 'claim_gem', id: gem.id } });
            }
            syncHudStats(false);
            return false;
          }

          return gem.y < canvas.height + 30;
        });

        // 8. POWERUPS
        powerups.current = powerups.current.filter((pow) => {
          if (
            isAliveRef.current &&
            gameModeRef.current !== 'raid' &&
            powerupMagnet.current > 0 &&
            superPowerupsRef.current.includes('magnet')
          ) {
            const dx = shipPos.current.x - pow.x;
            const dy = shipPos.current.y - pow.y;
            const d = Math.hypot(dx, dy);
            if (d > 1 && d < getMagnetRadiusPx(upgradesRef.current)) {
              pow.x += (dx / d) * 7.8 * (deltaTime / 12);
              pow.y += (dy / d) * 7.8 * (deltaTime / 12);
            } else {
              pow.y += pow.speed * slowCoeff * (deltaTime / 12);
            }
          } else {
            pow.y += pow.speed * slowCoeff * (deltaTime / 12);
          }

          drawPowerUpEntity(ctx, pow);

          if (isAliveRef.current && Math.hypot(pow.x - shipPos.current.x, pow.y - shipPos.current.y) < pow.radius + 18) {
            playSound('powerup');
            const earnedMs = getPowerUpDurationMs(upgradesRef.current, pow.type, 10000);
            let pText = '';
            if (pow.type === 'shield') {
              powerupShield.current = earnedMs;
              powerupShieldTotalRef.current = earnedMs;
              pText = superPowerupsRef.current.includes('shield')
                ? `SUPER BOUCLIER ${(earnedMs / 1000).toFixed(1)}s`
                : `BOUCLIER ${(earnedMs / 1000).toFixed(1)}s`;
            } else if (pow.type === 'magnet') {
              powerupMagnet.current = earnedMs;
              pText =
                gameModeRef.current === 'raid'
                  ? `AIMANT GEMMES ${(earnedMs / 1000).toFixed(1)}s`
                  : superPowerupsRef.current.includes('magnet')
                  ? `AIMANT POWER-UP ${(earnedMs / 1000).toFixed(1)}s`
                  : `AIMANT ${(earnedMs / 1000).toFixed(1)}s`;
            } else if (pow.type === 'slowmo') {
              powerupSlowMo.current = earnedMs;
              pText = `RALENTI ${(earnedMs / 1000).toFixed(1)}s`;
            } else if (pow.type === 'shoot') {
              powerupShoot.current = earnedMs;
              powerupShootTotalRef.current = earnedMs;
              lastShootTime.current = 0;
              pText = superPowerupsRef.current.includes('shoot')
                ? `SUPER LASERS ${(earnedMs / 1000).toFixed(1)}s`
                : `LASERS ${(earnedMs / 1000).toFixed(1)}s`;
            } else if (pow.type === 'repair') {
              if (superPowerupsRef.current.includes('repair')) {
                integrity.current = 100;
                pText = 'SOIN COMPLET 100% 🩹';
              } else {
                const heal = getRepairHealPct(upgradesRef.current);
                integrity.current = Math.min(100, integrity.current + heal);
                pText = `SOIN +${heal} PV`;
              }
            }

            particles.current.push({
              x: pow.x,
              y: pow.y - 20,
              vx: 0,
              vy: -1.5,
              radius: 0,
              color: pow.color,
              alpha: 1.5,
              decay: 0.015,
              text: pText,
            });
            emitExplosion(pow.x, pow.y, pow.color, 18);
            claimedIdsRef.current.add(pow.id);
            if (!isHost) {
              safeWsSend({ type: 'broadcast_room', payload: { type: 'claim_powerup', id: pow.id } });
            }
            syncHudStats(true);
            return false;
          }

          return pow.y < canvas.height + 30;
        });

        // 9. ENEMIES (Motion, Host Firing AI, Local Collision Check)
        enemies.current = enemies.current.filter((enemy) => {
          if (enemy.isBoss) {
            const limitY = enemy.isOrangeGiantBoss ? 142 : enemy.isMegaBoss ? 130 : 94;
            if (enemy.y < limitY) {
              enemy.y += enemy.vy * (deltaTime / 12);
            } else {
              enemy.x += enemy.vx * slowCoeff * (deltaTime / 12);
              if (enemy.isOrangeGiantBoss && enemy.laneIndex !== undefined) {
                const minX = enemy.laneIndex === 0 ? 105 : Math.max(105, canvas.width * 0.52);
                const maxX = enemy.laneIndex === 0 ? Math.min(canvas.width - 105, canvas.width * 0.48) : canvas.width - 105;
                if (enemy.x <= minX) { enemy.x = minX; enemy.vx = Math.abs(enemy.vx); }
                else if (enemy.x >= maxX) { enemy.x = maxX; enemy.vx = -Math.abs(enemy.vx); }
              } else if (!enemy.isMegaBoss && enemy.laneIndex !== undefined) {
                const slotCenter = (canvas.width / 4) * (enemy.laneIndex + 1);
                const minX = Math.max(45, slotCenter - 32);
                const maxX = Math.min(canvas.width - 45, slotCenter + 32);
                if (enemy.x <= minX) { enemy.x = minX; enemy.vx = Math.abs(enemy.vx); }
                else if (enemy.x >= maxX) { enemy.x = maxX; enemy.vx = -Math.abs(enemy.vx); }
              } else {
                const sideLimit = enemy.isOrangeGiantBoss ? 105 : enemy.isMegaBoss ? 90 : 45;
                if (enemy.x <= sideLimit || enemy.x >= canvas.width - sideLimit) enemy.vx = -enemy.vx;
              }
            }

            if (isHost) {
              if (enemy.isMegaBoss) {
                const currentOffset = (timestamp - (enemy.megaPhaseStartTime || timestamp)) % 20000;
                const currentlyShooting = currentOffset < 15000;
                enemy.isMegaShooting = currentlyShooting;
                if (currentlyShooting) {
                  const baseInterval = enemy.isOrangeGiantBoss
                    ? (diff === 'easy' ? 680 : diff === 'medium' ? 540 : 380)
                    : (diff === 'easy' ? 800 : diff === 'medium' ? 650 : 450);
                  const megaInterval = gameModeRef.current !== 'raid' ? Math.round(baseInterval * 1.25) : baseInterval;
                  if (timestamp - enemy.lastShotTime > megaInterval) {
                    enemy.lastShotTime = timestamp;
                    if (enemy.isOrangeGiantBoss) {
                      const offsets = [-48, -24, 0, 24, 48];
                      const angles = [-1.1, -0.55, 0, 0.55, 1.1];
                      const colors = ['#f97316', '#fb923c', '#facc15', '#fb923c', '#f97316'];
                      for (let r = 0; r < offsets.length; r++) {
                        enemyLasers.current.push({
                          id: `el_${Math.random().toString(36).slice(2)}`,
                          x: enemy.x + offsets[r],
                          y: enemy.y + 48,
                          vy: 4.1 + (r % 2 === 0 ? 0.3 : 0),
                          vx: angles[r],
                          color: colors[r],
                          radius: r === 2 ? 7 : 5,
                        });
                      }
                      if (timestamp - (enemy.lastSpecialOrdnanceTime || 0) > 2650) {
                        enemy.lastSpecialOrdnanceTime = timestamp;
                        if (enemyMines.current.length < 18 && Math.random() < 0.5) {
                          spawnEnemyMineCloud(enemy.x, enemy.y + 42, 1.05);
                        } else {
                          const aimVx = Math.max(-1.6, Math.min(1.6, (getAliveTargetX(enemy.x) - enemy.x) * 0.0075));
                          enemyLasers.current.push(
                            { id: `ow1_${Math.random().toString(36).slice(2)}`, x: enemy.x - 24, y: enemy.y + 40, vx: aimVx - 0.35, vy: 4.1, color: '#ef4444', radius: 8, kind: 'warhead' },
                            { id: `ow2_${Math.random().toString(36).slice(2)}`, x: enemy.x + 24, y: enemy.y + 40, vx: aimVx + 0.35, vy: 4.1, color: '#ef4444', radius: 8, kind: 'warhead' }
                          );
                        }
                      }
                    } else {
                      const offsets = [-30, 0, 30];
                      const angles = [-0.75, 0, 0.75];
                      const colors = ['#a855f7', '#fbbf24', '#a855f7'];
                      for (let r = 0; r < 3; r++) {
                        enemyLasers.current.push({
                          id: `ml_${Math.random().toString(36).slice(2)}`,
                          x: enemy.x + offsets[r],
                          y: enemy.y + 40,
                          vy: 3.8,
                          vx: angles[r],
                          color: colors[r],
                          radius: r === 1 ? 6 : 4.5,
                        });
                      }
                      if (gameModeRef.current === 'raid' && raidWaveRef.current >= 2 && timestamp - lastRaidSpecialTime.current > 2400) {
                        lastRaidSpecialTime.current = timestamp;
                        spawnRaidSpecialOrdnance(enemy.x, enemy.y + 38, true);
                      } else if (gameModeRef.current !== 'raid' && (gameTimer.current >= 22000 || score.current >= 1500) && enemyMines.current.length < 16 && timestamp - lastClassicBossMineTime.current > 5600) {
                        lastClassicBossMineTime.current = timestamp;
                        spawnEnemyMineCloud(enemy.x, enemy.y + 38, 1.0);
                      }
                    }
                  }
                }
              } else if (timestamp - enemy.lastShotTime > enemy.fireInterval) {
                enemy.lastShotTime = timestamp;
                enemyLasers.current.push(
                  { id: `bl0_${Math.random().toString(36).slice(2)}`, x: enemy.x, y: enemy.y + 20, vy: 4.8, vx: 0, color: '#ef4444', radius: 4 },
                  { id: `bl1_${Math.random().toString(36).slice(2)}`, x: enemy.x - 15, y: enemy.y + 15, vy: 4.2, vx: -1.0, color: '#f43f5e', radius: 3.5 },
                  { id: `bl2_${Math.random().toString(36).slice(2)}`, x: enemy.x + 15, y: enemy.y + 15, vy: 4.2, vx: 1.0, color: '#f43f5e', radius: 3.5 }
                );
                if (gameModeRef.current === 'raid' && raidWaveRef.current >= 2 && Math.random() < 0.45) {
                  spawnRaidSpecialOrdnance(enemy.x, enemy.y + 20, true);
                } else if (gameModeRef.current !== 'raid' && (gameTimer.current >= 22000 || score.current >= 1500) && enemyMines.current.length < 16 && Math.random() < 0.26) {
                  spawnEnemyMineCloud(enemy.x, enemy.y + 22, 1.0);
                }
              }
            }
          } else if (enemy.isKamikaze) {
            if (enemy.kamikazeState === 'descending') {
              enemy.y += enemy.vy * slowCoeff * (deltaTime / 12);
              if (isHost && enemy.y >= 88) {
                enemy.kamikazeState = 'locking';
                enemy.kamikazeLockTime = timestamp;
                enemy.kamikazeTargetX = getAliveTargetX(enemy.x);
                enemy.kamikazeTargetY = Math.max(shipPos.current.y, enemy.y + 120);
              }
            } else if (enemy.kamikazeState === 'locking') {
              const tx = enemy.kamikazeTargetX ?? shipPos.current.x;
              const ty = enemy.kamikazeTargetY ?? canvas.height;
              ctx.save();
              ctx.strokeStyle = 'rgba(251, 146, 60, 0.55)';
              ctx.lineWidth = 1.6;
              ctx.setLineDash([6, 6]);
              ctx.beginPath();
              ctx.moveTo(enemy.x, enemy.y + 14);
              ctx.lineTo(tx, ty);
              ctx.stroke();
              ctx.restore();

              if (isHost) {
                const elapsed = timestamp - (enemy.kamikazeLockTime || timestamp);
                if (elapsed >= 720) {
                  const dxT = tx - enemy.x;
                  const dyT = Math.max(80, ty - enemy.y);
                  const mag = Math.hypot(dxT, dyT) || 1;
                  enemy.vx = (dxT / mag) * 7.4;
                  enemy.vy = Math.max(3.4, (dyT / mag) * 7.4);
                  enemy.kamikazeState = 'charging';
                  playSound('hit');
                }
              }
            } else {
              enemy.x += enemy.vx * slowCoeff * (deltaTime / 12);
              enemy.y += enemy.vy * slowCoeff * (deltaTime / 12);
            }
          } else {
            enemy.y += enemy.vy * slowCoeff * (deltaTime / 12);
            enemy.x += Math.sin(timestamp * 0.003 + enemy.waveOffset) * 1.5 * (deltaTime / 12);
            if (isHost && timestamp - enemy.lastShotTime > enemy.fireInterval) {
              enemy.lastShotTime = timestamp;
              if (gameModeRef.current === 'raid' && raidWaveRef.current >= 2 && Math.random() < 0.24) {
                spawnRaidSpecialOrdnance(enemy.x, enemy.y + 12, false);
              } else if (gameModeRef.current !== 'raid' && (gameTimer.current >= 22000 || score.current >= 1500) && enemyMines.current.length < 16 && Math.random() < 0.12) {
                spawnEnemyMineCloud(enemy.x, enemy.y + 14, 0.95);
              } else {
                enemyLasers.current.push({
                  id: `fl_${Math.random().toString(36).slice(2)}`,
                  x: enemy.x,
                  y: enemy.y + 12,
                  vy: 4.2,
                  vx: 0,
                  color: '#f43f5e',
                  radius: 3,
                });
              }
            }
          }

          drawEnemyEntity(ctx, enemy, timestamp);

          // Local Ship crash check with Enemy
          if (isAliveRef.current) {
            const contactRadius = enemy.isOrangeGiantBoss ? 105 : enemy.isMegaBoss ? 90 : enemy.isBoss ? 45 : 28;
            if (Math.hypot(enemy.x - shipPos.current.x, enemy.y - shipPos.current.y) < contactRadius) {
              const shipLvl = shipUpgradeLevelRef.current || 0;
              const isTalentShield = activeTalentTimer.current > 0 && shipLvl >= 3;
              const isSuperInvuln = isSuperShieldInvulnerable();
              const baseResistanceMult = shipLvl >= 6 ? 0.35 : shipLvl >= 2 ? 0.55 : shipLvl >= 1 ? 0.8 : 1.0;
              const resistanceMult = gameModeRef.current === 'raid' ? baseResistanceMult + 0.6 : baseResistanceMult;

              if (enemy.isKamikaze) {
                const isRaid = gameModeRef.current === 'raid';
                if (isTalentShield || isSuperInvuln || (!isRaid && powerupShield.current > 0)) {
                  if (powerupShield.current > 0 && !isTalentShield && !isSuperInvuln) {
                    powerupShield.current = Math.max(0, powerupShield.current - getShieldResistanceDurationDecrease());
                  }
                  playSound('hit');
                  emitExplosion(enemy.x, enemy.y, '#22d3ee', 18);
                  syncHudStats(true);
                  return false;
                }
                const kamiDmg = isRaid ? (powerupShield.current > 0 ? 24 : 52) : (diff === 'easy' ? 16 : diff === 'medium' ? 20 : 25);
                if (isRaid && powerupShield.current > 0) {
                  powerupShield.current = Math.max(0, powerupShield.current - getShieldResistanceDurationDecrease());
                }
                integrity.current = Math.max(0, integrity.current - kamiDmg);
                playSound('shield_break');
                emitExplosion(enemy.x, enemy.y, '#f97316', 20);
                if (integrity.current <= 0) handleLocalCrash();
                syncHudStats(true);
                return false;
              }

              if (isTalentShield || isSuperInvuln) {
                playSound('hit');
                emitExplosion(enemy.x, enemy.y, activeShipRef.current?.color || '#22d3ee', 16);
              } else if (powerupShield.current > 0) {
                powerupShield.current = Math.max(0, powerupShield.current - getShieldResistanceDurationDecrease());
                playSound(powerupShield.current <= 0 ? 'shield_break' : 'hit');
                emitExplosion(enemy.x, enemy.y, '#22d3ee', 16);
              } else {
                const baseDmg =
                  gameModeRef.current !== 'raid'
                    ? (enemy.isMegaBoss ? 70 : enemy.isBoss ? 28 : 14)
                    : (enemy.isMegaBoss ? 100 : enemy.isBoss ? 40 : 20);
                const finalDmg = Math.max(1, Math.floor(baseDmg * resistanceMult));
                integrity.current = Math.max(0, integrity.current - finalDmg);
                playSound('hit');
              }

              if (isHost) {
                enemy.hp -= 40;
                if (enemy.hp <= 0) {
                  spawnEnemyDefeatLoot(enemy, true);
                  if (enemy.isBoss) bossActive.current = enemies.current.some((o) => o.id !== enemy.id && o.isBoss);
                  if (integrity.current <= 0) handleLocalCrash();
                  syncHudStats(true);
                  return false;
                }
              }
              if (integrity.current <= 0) handleLocalCrash();
              syncHudStats(true);
            }
          }

          if (enemy.isBoss) return true;
          if (enemy.isKamikaze && (enemy.x < -60 || enemy.x > canvas.width + 60)) return false;
          return enemy.y < canvas.height + 30;
        });
        bossActive.current = enemies.current.some((e) => e.isBoss);

        // 10. ENEMY LASERS & RAID ORDNANCE
        enemyLasers.current = enemyLasers.current.filter((bul) => {
          bul.y += bul.vy * slowCoeff * (deltaTime / 12);
          bul.x += (bul.vx || 0) * slowCoeff * (deltaTime / 12);

          drawEnemyLaserEntity(ctx, bul, timestamp);

          if (isAliveRef.current && Math.hypot(bul.x - shipPos.current.x, bul.y - shipPos.current.y) < bul.radius + 15) {
            const kind = bul.kind || 'standard';
            if (kind === 'warhead' || kind === 'destructor_laser' || kind === 'torpedo') {
              applyRaidSpecialImpact(kind, bul.x, bul.y);
              syncHudStats(true);
              return false;
            }

            const shipLvl = shipUpgradeLevelRef.current || 0;
            const isTalentShield = activeTalentTimer.current > 0 && shipLvl >= 3;
            const isSuperInvuln = isSuperShieldInvulnerable();
            const baseResistanceMult = shipLvl >= 6 ? 0.35 : shipLvl >= 2 ? 0.55 : shipLvl >= 1 ? 0.8 : 1.0;
            const resistanceMult = gameModeRef.current === 'raid' ? baseResistanceMult + 0.6 : baseResistanceMult;

            if (isTalentShield || isSuperInvuln) {
              playSound('hit');
              emitExplosion(bul.x, bul.y, activeShipRef.current?.color || '#38bdf8', 8);
            } else if (powerupShield.current > 0) {
              const loss = kind === 'shrapnel' ? getShieldResistanceDurationDecrease() : 333;
              powerupShield.current = Math.max(0, powerupShield.current - loss);
              playSound(powerupShield.current <= 0 ? 'shield_break' : 'hit');
              emitExplosion(bul.x, bul.y, '#38bdf8', 8);
            } else {
              const dmgValue =
                kind === 'shrapnel'
                  ? (gameModeRef.current === 'raid' ? 20 : 10)
                  : gameModeRef.current === 'raid'
                  ? (diff === 'easy' ? 6 : diff === 'medium' ? 8 : 10)
                  : (diff === 'easy' ? 5 : diff === 'medium' ? 6 : 8);
              const finalDmg = Math.max(1, Math.floor(dmgValue * (kind === 'shrapnel' ? 1.0 : resistanceMult)));
              integrity.current = Math.max(0, integrity.current - finalDmg);
              playSound('hit');
              emitExplosion(bul.x, bul.y, '#ef4444', 8);
              if (integrity.current <= 0) handleLocalCrash();
            }
            syncHudStats(true);
            return false;
          }

          return bul.y < canvas.height + 24 && bul.y > -24 && bul.x > -24 && bul.x < canvas.width + 24;
        });

        // 11. ENEMY MINES
        enemyMines.current = enemyMines.current.filter((em) => {
          em.life -= deltaTime;
          if (em.life <= 0) return false;
          em.x += em.vx * slowCoeff * (deltaTime / 12);
          em.y += em.vy * slowCoeff * (deltaTime / 12);
          em.spin += 0.05 * (deltaTime / 12);

          if (em.x < 18) { em.x = 18; em.vx = Math.abs(em.vx); }
          else if (em.x > canvas.width - 18) { em.x = canvas.width - 18; em.vx = -Math.abs(em.vx); }

          drawEnemyMineEntity(ctx, em, timestamp);

          if (isAliveRef.current && Math.hypot(em.x - shipPos.current.x, em.y - shipPos.current.y) < em.radius + 16) {
            detonateEnemyMine(em, false);
            return false;
          }
          return em.y < canvas.height + 30;
        });

        // 12. ALL PLAYER LASERS (Local & Teammates; Host resolves hits & credits shooters)
        lasers.current = lasers.current.filter((laser) => {
          laser.y += laser.vy * (deltaTime / 12);
          laser.x += laser.vx * (deltaTime / 12);

          drawPlayerLaserEntity(ctx, laser);

          // Talent lasers Lv4+ intercept incoming enemy bullets locally
          if (laser.isTalent && laser.owner === myUsername && (shipUpgradeLevelRef.current || 0) >= 4) {
            enemyLasers.current = enemyLasers.current.filter((bul) => {
              const hit = Math.hypot(laser.x - bul.x, laser.y - bul.y) < laser.radius + (bul.radius || 5) + 10;
              if (hit) emitExplosion(bul.x, bul.y, laser.color, 4);
              return !hit;
            });
          }

          // Hit Hazards
          for (let h = 0; h < hazards.current.length; h++) {
            const haz = hazards.current[h];
            if (Math.hypot(laser.x - haz.x, laser.y - haz.y) < haz.radius + laser.radius + 6) {
              emitExplosion(laser.x, laser.y, laser.color, 5);
              if (isHost) {
                if (laser.isDestructor) {
                  haz.hp = gameModeRef.current === 'raid' ? haz.hp - Math.max(laser.damage * 1.6, 12) : 0;
                } else {
                  haz.hp -= laser.damage;
                }
                if (haz.hp <= 0) {
                  const pts = Math.round(haz.radius * 20);
                  if (!laser.owner || laser.owner === myUsername) {
                    score.current += pts;
                  } else {
                    safeWsSend({ type: 'broadcast_room', payload: { type: 'score_credit', target: laser.owner, points: pts } });
                  }
                  gems.current.push({
                    id: `hg_${Math.random().toString(36).slice(2)}`,
                    x: haz.x,
                    y: haz.y,
                    radius: 9,
                    speed: Math.random() * 1.5 + 2.0,
                    type: 'emerald',
                    color: '#10b981',
                    value: 1,
                  });
                  emitExplosion(haz.x, haz.y, haz.color, 12);
                  if (haz.isExplosive) triggerExplosiveAsteroidBlast(haz, false);
                  hazards.current.splice(h, 1);
                }
              }
              return Boolean(laser.isLightning);
            }
          }

          // Hit Enemies
          for (let e = 0; e < enemies.current.length; e++) {
            const en = enemies.current[e];
            const limit = en.isOrangeGiantBoss ? 96 : en.isMegaBoss ? 80 : en.isBoss ? 40 : 18;
            if (Math.hypot(laser.x - en.x, laser.y - en.y) < limit) {
              emitExplosion(laser.x, laser.y, laser.color, 8);
              if (isHost) {
                if (laser.isDestructor) {
                  en.hp = gameModeRef.current === 'raid'
                    ? en.hp - Math.max(laser.damage * 1.4, 38)
                    : (en.isBoss ? en.hp - Math.max(laser.damage, 160) : 0);
                } else {
                  en.hp -= laser.damage;
                }
                if (en.hp <= 0) {
                  const prevS = score.current;
                  spawnEnemyDefeatLoot(en, true);
                  const earned = Math.max(0, score.current - prevS);
                  if (laser.owner && laser.owner !== myUsername && earned > 0) {
                    score.current = prevS;
                    safeWsSend({ type: 'broadcast_room', payload: { type: 'score_credit', target: laser.owner, points: earned } });
                  }
                  enemies.current.splice(e, 1);
                  if (en.isBoss) bossActive.current = enemies.current.some((o) => o.isBoss);
                }
              }
              return Boolean(laser.isLightning);
            }
          }

          // Hit Enemy Mines
          for (let m = 0; m < enemyMines.current.length; m++) {
            const em = enemyMines.current[m];
            if (Math.hypot(laser.x - em.x, laser.y - em.y) < em.radius + laser.radius + 7) {
              if (isHost) {
                enemyMines.current.splice(m, 1);
                detonateEnemyMine(em, true);
              }
              return Boolean(laser.isLightning);
            }
          }

          return laser.y > -40;
        });

        // 13. PLAYER SPACE MINES
        spaceMines.current = spaceMines.current.filter((mine) => {
          mine.life -= deltaTime;
          if (mine.life <= 0) return false;
          mine.vx *= 0.965;
          mine.vy *= 0.965;
          mine.x += mine.vx * (deltaTime / 12);
          mine.y += mine.vy * (deltaTime / 12) - 0.15 * (deltaTime / 12);
          mine.spin += 0.06 * (deltaTime / 12);
          if (mine.x < 16) { mine.x = 16; mine.vx = Math.abs(mine.vx); }
          else if (mine.x > canvas.width - 16) { mine.x = canvas.width - 16; mine.vx = -Math.abs(mine.vx); }

          drawSpaceMineEntity(ctx, mine);

          let detonated = false;
          for (let h = 0; h < hazards.current.length; h++) {
            if (Math.hypot(mine.x - hazards.current[h].x, mine.y - hazards.current[h].y) < mine.radius + hazards.current[h].radius + 10) {
              detonated = true;
              break;
            }
          }
          if (!detonated) {
            for (let e = 0; e < enemies.current.length; e++) {
              const en = enemies.current[e];
              const limit = en.isOrangeGiantBoss ? 94 : en.isMegaBoss ? 80 : en.isBoss ? 42 : 22;
              if (Math.hypot(mine.x - en.x, mine.y - en.y) < mine.radius + limit) {
                detonated = true;
                break;
              }
            }
          }
          if (!detonated) {
            for (let m = 0; m < enemyMines.current.length; m++) {
              if (Math.hypot(mine.x - enemyMines.current[m].x, mine.y - enemyMines.current[m].y) < mine.radius + enemyMines.current[m].radius + 8) {
                detonated = true;
                break;
              }
            }
          }

          if (detonated) {
            playSound('shield_break');
            const mineDmgLvl = mine.mineDmgLvl || upgradesRef.current?.mine?.damage || 1;
            const hasSuperMine = mine.hasSuperMine ?? superPowerupsRef.current.includes('mine');
            const blastRadius = hasSuperMine ? 165 : 62;
            const blastDamage = Math.round((95 + (mineDmgLvl - 1) * 70) * (hasSuperMine ? 2.5 : 1));
            bombWaves.current.push({
              x: mine.x,
              y: mine.y,
              radius: 8,
              maxRadius: blastRadius,
              alpha: 0.95,
              color: hasSuperMine ? '#fb923c' : '#facc15',
            });
            emitExplosion(mine.x, mine.y, '#facc15', hasSuperMine ? 28 : 16);

            if (isHost) {
              let bonus = 0;
              hazards.current = hazards.current.filter((haz) => {
                if (Math.hypot(mine.x - haz.x, mine.y - haz.y) <= blastRadius + haz.radius) {
                  haz.hp -= blastDamage;
                  if (haz.hp <= 0) {
                    bonus += Math.round(haz.radius * 20);
                    gems.current.push({
                      id: `mgem_${Math.random().toString(36).slice(2)}`,
                      x: haz.x,
                      y: haz.y,
                      radius: 9,
                      speed: 2.2,
                      type: 'emerald',
                      color: '#10b981',
                      value: 1,
                    });
                    if (haz.isExplosive) triggerExplosiveAsteroidBlast(haz, false);
                    return false;
                  }
                }
                return true;
              });

              const prevS = score.current;
              enemies.current = enemies.current.filter((en) => {
                const limit = en.isOrangeGiantBoss ? 90 : en.isMegaBoss ? 75 : en.isBoss ? 38 : 20;
                if (Math.hypot(mine.x - en.x, mine.y - en.y) <= blastRadius + limit) {
                  en.hp -= blastDamage;
                  if (en.hp <= 0) {
                    spawnEnemyDefeatLoot(en, true);
                    if (en.isBoss) bossActive.current = enemies.current.some((o) => o.id !== en.id && o.isBoss);
                    return false;
                  }
                }
                return true;
              });
              const enemyEarned = Math.max(0, score.current - prevS);
              if (mine.owner && mine.owner !== myUsername) {
                score.current = prevS;
                if (bonus + enemyEarned > 0) {
                  safeWsSend({ type: 'broadcast_room', payload: { type: 'score_credit', target: mine.owner, points: bonus + enemyEarned } });
                }
              } else {
                score.current += bonus;
              }
              enemyMines.current = enemyMines.current.filter((em) => Math.hypot(mine.x - em.x, mine.y - em.y) > blastRadius + em.radius + 6);
            }
            return false;
          }
          return mine.y > -40 && mine.y < canvas.height + 40;
        });

        // 14. BOMB & MINE SHOCKWAVES
        bombWaves.current = bombWaves.current.filter((wave) => {
          wave.radius += (wave.maxRadius > 150 ? 18 : 6) * (deltaTime / 12);
          wave.alpha -= 0.045 * (deltaTime / 12);
          if (wave.alpha <= 0 || wave.radius >= wave.maxRadius) return false;
          ctx.globalAlpha = Math.max(0, wave.alpha);
          ctx.strokeStyle = wave.color;
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(wave.x, wave.y, wave.radius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.globalAlpha = 1;
          return true;
        });

        // 15. MAGNET FIELD & SLOW-MO SCREEN EFFECTS
        if (isAliveRef.current) {
          if (powerupMagnet.current > 0) {
            const mRadius = getMagnetRadiusPx(upgradesRef.current);
            const pulseRadius = mRadius - ((timestamp % 1000) / 1000) * (mRadius * 0.6);
            ctx.fillStyle = 'rgba(245, 158, 11, 0.14)';
            ctx.beginPath();
            ctx.arc(shipPos.current.x, shipPos.current.y, mRadius, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = 'rgba(245, 158, 11, 0.55)';
            ctx.lineWidth = 2.0;
            ctx.beginPath();
            ctx.arc(shipPos.current.x, shipPos.current.y, mRadius, 0, Math.PI * 2);
            ctx.stroke();
            ctx.strokeStyle = 'rgba(251, 191, 36, 0.78)';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(shipPos.current.x, shipPos.current.y, pulseRadius, 0, Math.PI * 2);
            ctx.stroke();
          }
          if (powerupSlowMo.current > 0) {
            ctx.strokeStyle = 'rgba(168, 85, 247, 0.18)';
            ctx.lineWidth = 4;
            ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);
            ctx.fillStyle = 'rgba(168, 85, 247, 0.025)';
            ctx.fillRect(0, 0, canvas.width, canvas.height);
          }
        }

        // 16. DRAW ALL TEAMMATES (Full SpaceFury ships!)
        playersRef.current.forEach((p, uname) => {
          if (uname === myUsername || p.dead) return;
          const shipVisual = SHIP_VISUAL_CONFIG[p.shipId] || SHIP_VISUAL_CONFIG['neon-cyan'];
          drawSpaceFuryShip(ctx, {
            x: p.x ?? canvas.width / 2,
            y: p.y ?? canvas.height * 0.78,
            tiltAngle: p.tiltAngle ?? 0,
            color: shipVisual.color,
            hasPowerupShield: Boolean(p.hasShield),
            hasSuperShield: Boolean(p.hasSuperShield),
            hasTalentActive: Boolean(p.hasTalent),
            shipUpgradeLevel: p.shipLevel ?? 0,
            isEmpJammed: Boolean(p.isEmpJammed),
            timestamp,
            opacity: 0.85,
            label: `${uname} (${Math.round(p.integrity ?? 100)}%)`,
            labelColor: '#cbd5e1',
          });
        });

        // 17. DRAW LOCAL PLAYER SHIP (Identical to Solo!)
        if (isAliveRef.current) {
          const deltaVelX = targetPos.current.x - shipPos.current.x;
          const tiltAngle = Math.max(-0.45, Math.min(0.45, deltaVelX * 0.009));
          drawSpaceFuryShip(ctx, {
            x: shipPos.current.x,
            y: shipPos.current.y,
            tiltAngle,
            color: activeShipRef.current?.color || '#06b6d4',
            hasPowerupShield: powerupShield.current > 0,
            hasSuperShield: superPowerupsRef.current.includes('shield'),
            hasTalentActive: activeTalentTimer.current > 0,
            shipUpgradeLevel: shipUpgradeLevelRef.current || 0,
            isEmpJammed: isEmpJammedRef.current,
            timestamp,
            label: myUsername,
            labelColor: '#67e8f9',
          });

          // Broadcast local pilot state (~15Hz)
          if (timestamp - lastPlayerSyncRef.current >= 65) {
            lastPlayerSyncRef.current = timestamp;
            safeWsSend({
              type: 'broadcast_room',
              payload: {
                type: 'player_state',
                shipId: activeShipRef.current?.id || 'neon-cyan',
                shipLevel: shipUpgradeLevelRef.current || 0,
                x: shipPos.current.x,
                y: shipPos.current.y,
                tiltAngle,
                integrity: Math.floor(integrity.current),
                score: Math.floor(score.current),
                hasShield: powerupShield.current > 0,
                hasSuperShield: superPowerupsRef.current.includes('shield'),
                hasTalent: activeTalentTimer.current > 0,
                isEmpJammed: isEmpJammedRef.current,
                dead: false,
              },
            });
          }
        }

        // Host broadcasts authoritative world state (~15Hz)
        if (isHost && timestamp - lastWorldSyncRef.current >= 65) {
          lastWorldSyncRef.current = timestamp;
          safeWsSend({
            type: 'broadcast_room',
            payload: {
              type: 'world_sync',
              hazards: hazards.current,
              gems: gems.current,
              powerups: powerups.current,
              enemies: enemies.current,
              enemyLasers: enemyLasers.current,
              enemyMines: enemyMines.current,
              empZones: empZones.current,
              raidWave: raidWaveRef.current,
              bossActive: bossActive.current,
              warningText: enemyWarningText.current,
              warningTimer: Math.max(0, enemyWarningTimer.current),
              classicCyclePhase: classicCyclePhaseRef.current,
            },
          });
        }

        // Refresh teammates HUD strip (~4Hz)
        if (timestamp - lastTeammatesSyncRef.current >= 250) {
          lastTeammatesSyncRef.current = timestamp;
          const list: Array<{ username: string; shipId: string; integrity: number; dead: boolean; color: string }> = [];
          playersRef.current.forEach((p, uname) => {
            if (uname === myUsername) return;
            list.push({
              username: uname,
              shipId: p.shipId,
              integrity: Math.max(0, Math.round(p.integrity ?? 100)),
              dead: Boolean(p.dead),
              color: SHIP_VISUAL_CONFIG[p.shipId]?.color || '#22d3ee',
            });
          });
          setTeammatesHud(list);
        }

        // Check team elimination
        let anyAlive = isAliveRef.current;
        playersRef.current.forEach((p, uname) => {
          if (uname !== myUsername && !p.dead) anyAlive = true;
        });
        if (!anyAlive && !matchEndedRef.current) {
          matchEndedRef.current = true;
          setGameResult('defeat');
        }
      }

      // 18. FX PARTICLES (capped at 120)
      if (particles.current.length > 120) {
        particles.current.splice(0, particles.current.length - 120);
      }
      particles.current = particles.current.filter((p) => {
        p.x += p.vx * frameScale;
        p.y += p.vy * frameScale;
        p.alpha -= p.decay * frameScale;
        if (p.alpha <= 0) return false;
        ctx.globalAlpha = Math.min(1, Math.max(0, p.alpha));
        ctx.fillStyle = p.color;
        if (p.text) {
          ctx.font = 'bold 16px "Orbitron", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(p.text, p.x, p.y);
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          ctx.fill();
        }
        return true;
      });
      ctx.globalAlpha = 1;

      // 19. SOLO-IDENTICAL CANVAS HUD (Warning, Boss HP Bar, ULT, MINES, BOMBE)
      if (isAliveRef.current && !matchEndedRef.current) {
        if (enemyWarningTimer.current > 0) {
          ctx.save();
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = 'rgba(239, 68, 68, 0.1)';
          ctx.fillRect(0, canvas.height * 0.25, canvas.width, 45);
          ctx.font = 'bold 13px "Orbitron", sans-serif';
          ctx.fillStyle = '#ef4444';
          ctx.fillText(enemyWarningText.current, canvas.width / 2, canvas.height * 0.28);
          ctx.restore();
        }

        if (bossActive.current) {
          const orangeBosses = enemies.current.filter((e) => e.isOrangeGiantBoss);
          const bossShip =
            orangeBosses[0] ||
            enemies.current.find((e) => e.isMegaBoss) ||
            enemies.current.find((e) => e.isBoss);
          if (bossShip) {
            ctx.save();
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            const hudColor = bossShip.isOrangeGiantBoss
              ? '#f97316'
              : bossShip.isMegaBoss
              ? '#d946ef'
              : '#ef4444';
            const hudLabel = bossShip.isOrangeGiantBoss
              ? orangeBosses.length > 1
                ? `BOSS GÉANTS ORANGE (x${orangeBosses.length})`
                : 'BOSS GÉANT ORANGE'
              : bossShip.isMegaBoss
              ? 'MÉGA BOSS'
              : 'BOSS INTERCEPTOR';
            const curHp =
              orangeBosses.length > 1
                ? orangeBosses.reduce((sum, b) => sum + Math.max(0, b.hp), 0)
                : bossShip.hp;
            const totalMaxHp =
              orangeBosses.length > 1
                ? orangeBosses.reduce((sum, b) => sum + Math.max(1, b.maxHp), 0)
                : bossShip.maxHp;

            ctx.fillStyle = 'rgba(2, 6, 23, 0.82)';
            ctx.strokeStyle = hudColor;
            ctx.lineWidth = 1.4;
            ctx.fillRect(canvas.width * 0.1, 40, canvas.width * 0.8, 22);
            ctx.strokeRect(canvas.width * 0.1, 40, canvas.width * 0.8, 22);

            const pct = Math.max(0, Math.min(1, curHp / totalMaxHp));
            ctx.fillStyle = hudColor;
            ctx.fillRect(canvas.width * 0.12, 43, canvas.width * 0.76 * pct, 16);

            ctx.font = '9px "Orbitron", sans-serif';
            ctx.fillStyle = '#ffffff';
            ctx.fillText(`${hudLabel} : ${Math.ceil(pct * 100)}%`, canvas.width / 2, 51);
            ctx.restore();
          }
        }

        // ULT circle (Bottom Right)
        ctx.save();
        ctx.translate(canvas.width - 70, canvas.height - 85);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
        ctx.beginPath();
        ctx.arc(0, 0, 40, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
        ctx.lineWidth = 4.0;
        ctx.beginPath();
        ctx.arc(0, 0, 40, 0, Math.PI * 2);
        ctx.stroke();

        const activeColor = activeShipRef.current?.color || '#06b6d4';
        ctx.strokeStyle = activeColor;
        ctx.lineWidth = 4.5;
        const maxTalentDuration = (shipUpgradeLevelRef.current || 0) >= 5 ? 30000 : 20000;
        const progressPct =
          activeTalentTimer.current > 0 ? activeTalentTimer.current / maxTalentDuration : talentCharge.current / 100;
        ctx.beginPath();
        ctx.arc(0, 0, 40, -Math.PI / 2, progressPct * Math.PI * 2 - Math.PI / 2);
        ctx.stroke();

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        if (activeTalentTimer.current > 0) {
          ctx.font = 'bold 11px "Orbitron", sans-serif';
          ctx.fillStyle = '#ffffff';
          ctx.fillText('ACTIF', 0, -6);
          ctx.font = 'bold 14px "Orbitron", sans-serif';
          ctx.fillStyle = activeColor;
          ctx.fillText(`${Math.ceil(activeTalentTimer.current / 1000)}s`, 0, 8);
        } else if (talentCharge.current >= 100) {
          ctx.font = 'bold 22px sans-serif';
          ctx.fillText('⚡', 0, -2);
          ctx.font = 'bold 10px "Orbitron", sans-serif';
          ctx.fillStyle = activeColor;
          ctx.fillText('PRÊT', 0, 16);
        } else {
          ctx.font = '10px "Orbitron", sans-serif';
          ctx.fillStyle = '#94a3b8';
          ctx.fillText('ULT', 0, -4);
          ctx.font = 'bold 14px "Orbitron", sans-serif';
          ctx.fillStyle = '#ffffff';
          ctx.fillText(`${Math.floor(talentCharge.current)}%`, 0, 8);
        }
        ctx.restore();

        // MINES circle (Bottom Left)
        if (unlockedPowerupsRef.current.includes('mine')) {
          ctx.save();
          ctx.translate(70, canvas.height - 85);
          ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
          ctx.beginPath();
          ctx.arc(0, 0, 34, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(0, 0, 34, 0, Math.PI * 2);
          ctx.stroke();

          const minePct = mineCooldown.current <= 0 ? 1 : 1 - mineCooldown.current / 15000;
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(0, 0, 34, -Math.PI / 2, minePct * Math.PI * 2 - Math.PI / 2);
          ctx.stroke();

          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          if (mineCooldown.current <= 0) {
            ctx.font = 'bold 18px sans-serif';
            ctx.fillText('✴️', 0, -4);
            ctx.font = 'bold 8px "Orbitron", sans-serif';
            ctx.fillStyle = '#facc15';
            ctx.fillText('MINES', 0, 14);
          } else {
            ctx.font = 'bold 12px "Orbitron", sans-serif';
            ctx.fillStyle = '#fef08a';
            ctx.fillText(`${Math.ceil(mineCooldown.current / 1000)}s`, 0, 0);
          }
          ctx.restore();
        }

        // BOMBE pill (Bottom Left)
        if (unlockedPowerupsRef.current.includes('bomb')) {
          ctx.save();
          const bx = 76;
          const by = unlockedPowerupsRef.current.includes('mine') ? canvas.height - 134 : canvas.height - 85;
          const isReady = bombCooldown.current <= 0;
          ctx.fillStyle = isReady ? 'rgba(124, 45, 18, 0.85)' : 'rgba(15, 23, 42, 0.8)';
          ctx.strokeStyle = isReady ? '#fb923c' : 'rgba(148, 163, 184, 0.3)';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.roundRect(bx - 56, by - 13, 112, 26, 8);
          ctx.fill();
          ctx.stroke();

          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.font = 'bold 9px "Orbitron", sans-serif';
          ctx.fillStyle = isReady ? '#fed7aa' : '#94a3b8';
          ctx.fillText(isReady ? '💣 BOMBE PRÊTE' : `💣 ${Math.ceil(bombCooldown.current / 1000)}s`, bx, by);
          ctx.restore();
        }
      }

      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(animId);
  }, [isHost, myUsername]);

  const formatScore = (val: number) => String(val).padStart(5, '0');

  const handleExitRun = () => {
    matchEndedRef.current = true;
    playSound('collect');
    onGameOverRef.current(Math.floor(score.current), Math.floor(runGems.current));
  };

  return (
    <div className="absolute inset-0 z-20 overflow-hidden bg-[#060613] font-rajdhani">
      {/* FULL-BLEED SPACEFURY CANVAS */}
      <canvas
        ref={canvasRef}
        className="w-full h-full block bg-[#060613] touch-none cursor-crosshair"
        id="multiplayer-game-canvas"
      />

      {/* SOLO-IDENTICAL HUD OVERLAY */}
      <div className="absolute inset-0 z-10 p-4 flex flex-col justify-between pointer-events-none">
        <div>
          {/* TOP METRIC DECK ROW */}
          <div className="w-full flex justify-between items-center bg-slate-950/40 p-1.5 rounded-2xl backdrop-blur-sm border border-slate-900/40">
            <div className="bg-slate-950/80 backdrop-blur-md border border-slate-800/80 px-3 py-1 rounded-xl flex flex-col pointer-events-auto shadow-[0_4px_10px_rgba(0,0,0,0.4)]">
              <span className="text-slate-500 text-[8px] tracking-widest uppercase font-black">SCORE</span>
              <span className="font-orbitron font-black text-xs text-cyan-400 tracking-wide">
                {formatScore(hudScore)}
              </span>
            </div>

            <button
              onClick={() => {
                playSound('collect');
                setIsPauseOpen((prev) => !prev);
              }}
              className="w-12 h-12 rounded-full flex items-center justify-center bg-slate-950/95 border-2 border-cyan-500/50 text-cyan-400 pointer-events-auto hover:bg-cyan-950 transition-all shadow-[0_0_15px_rgba(6,182,212,0.3)] cursor-pointer active:scale-90"
              title="Menu Coop"
            >
              {isPauseOpen ? (
                <Play className="w-5 h-5 text-emerald-400 animate-pulse" fill="currentColor" />
              ) : (
                <Pause className="w-5 h-5 text-cyan-400" fill="currentColor" />
              )}
            </button>

            <div className="bg-slate-950/80 backdrop-blur-md border border-slate-800/80 px-3 py-1 rounded-xl flex flex-col items-end pointer-events-auto shadow-[0_4px_10px_rgba(0,0,0,0.4)]">
              <span className="text-slate-500 text-[8px] tracking-widest uppercase font-black">ÉMERAUDES</span>
              <span className="font-orbitron font-black text-xs text-emerald-400 flex items-center gap-1 tracking-wide">
                <Gem className="w-3.5 h-3.5 text-emerald-400" />
                {hudGems}
              </span>
            </div>
          </div>

          {/* RAID WAVE BAR */}
          {gameMode === 'raid' && (
            <div className="w-full flex items-center justify-between px-3 py-1.5 mt-1.5 rounded-xl bg-slate-950/75 border border-red-500/35 text-[11px] font-orbitron">
              <span className="font-black text-red-400 uppercase tracking-wider tabular-nums">
                Raid Coop · Vague {hudWave}
              </span>
              <span className="font-bold text-emerald-400 tabular-nums">
                Palier +5 000 💎 : Vague {Math.ceil(hudWave / 5) * 5}
              </span>
            </div>
          )}

          {/* TEAMMATES MINI STATUS ROW */}
          {teammatesHud.length > 0 && (
            <div className="w-full flex flex-wrap justify-between items-center gap-1.5 mt-1.5 px-1">
              <div className="flex flex-wrap gap-1.5">
                {teammatesHud.map((tm) => (
                  <div
                    key={tm.username}
                    className="flex items-center gap-1.5 px-2 py-0.5 rounded-lg bg-slate-950/75 border border-slate-800/90 text-[10px]"
                  >
                    <span className="w-2 h-2 rounded-full" style={{ backgroundColor: tm.color }} />
                    <span className="font-bold text-slate-200 truncate max-w-[75px]">{tm.username}</span>
                    <span className={`font-orbitron font-bold ${tm.dead ? 'text-red-400' : 'text-cyan-300'}`}>
                      {tm.dead ? '☠️' : `${tm.integrity}%`}
                    </span>
                  </div>
                ))}
              </div>
              <span className="text-[9px] font-mono text-slate-500 flex items-center gap-1">
                <Users className="w-3 h-3 text-cyan-400" />
                {roomCode}
              </span>
            </div>
          )}

          {/* ACTIVE POWER-UP BADGES */}
          <div className="w-full flex flex-col gap-1.5 py-1 items-center mt-1.5 min-h-[38px]">
            <AnimatePresence>
              {powerupDurations.shield > 0 && (
                <motion.div
                  key="coop-shield"
                  initial={{ scale: 0.6, opacity: 0, y: -10 }}
                  animate={{ scale: 1, opacity: 1, y: 0 }}
                  exit={{ scale: 0.6, opacity: 0 }}
                  className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-cyan-950/90 border border-cyan-400 text-cyan-300 font-orbitron font-extrabold text-[9px] tracking-wider uppercase backdrop-blur"
                >
                  <Shield className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
                  BOUCLIER 🛡️ : {powerupDurations.shield}s
                </motion.div>
              )}
              {powerupDurations.magnet > 0 && (
                <motion.div
                  key="coop-magnet"
                  initial={{ scale: 0.6, opacity: 0, y: -10 }}
                  animate={{ scale: 1, opacity: 1, y: 0 }}
                  exit={{ scale: 0.6, opacity: 0 }}
                  className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-amber-950/90 border border-amber-400 text-amber-300 font-orbitron font-extrabold text-[9px] tracking-wider uppercase backdrop-blur"
                >
                  <Magnet className="w-3.5 h-3.5 text-amber-400" />
                  AIMANT 🧲 : {powerupDurations.magnet}s
                </motion.div>
              )}
              {powerupDurations.slowmo > 0 && (
                <motion.div
                  key="coop-slowmo"
                  initial={{ scale: 0.6, opacity: 0, y: -10 }}
                  animate={{ scale: 1, opacity: 1, y: 0 }}
                  exit={{ scale: 0.6, opacity: 0 }}
                  className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-purple-950/90 border border-purple-400 text-purple-300 font-orbitron font-extrabold text-[9px] tracking-wider uppercase backdrop-blur"
                >
                  <Clock className="w-3.5 h-3.5 text-purple-400" />
                  RALENTI ⏱️ : {powerupDurations.slowmo}s
                </motion.div>
              )}
              {powerupDurations.shoot > 0 && (
                <motion.div
                  key="coop-shoot"
                  initial={{ scale: 0.6, opacity: 0, y: -10 }}
                  animate={{ scale: 1, opacity: 1, y: 0 }}
                  exit={{ scale: 0.6, opacity: 0 }}
                  className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-red-950/90 border border-red-500 text-red-300 font-orbitron font-extrabold text-[9px] tracking-wider uppercase backdrop-blur"
                >
                  <Zap className="w-3.5 h-3.5 text-red-400 animate-pulse" />
                  TIR LASER 💥 : {powerupDurations.shoot}s
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* BOTTOM HULL INTEGRITY BAR */}
        <div className="w-full mb-1 mt-auto pointer-events-auto">
          <div className="bg-slate-950/80 backdrop-blur-md border border-slate-800/80 p-2.5 rounded-xl w-full flex items-center justify-between gap-3 shadow-[0_-4px_12px_rgba(0,0,0,0.4)] relative overflow-hidden">
            {hudIntegrity <= 25 && (
              <div className="absolute inset-0 border border-red-500/50 bg-red-500/5 pointer-events-none animate-pulse" />
            )}
            <span className={`text-[12px] uppercase font-bold tracking-widest flex items-center gap-1.5 shrink-0 ${hudIntegrity <= 25 ? 'text-red-400 animate-pulse' : 'text-slate-300'}`}>
              <Shield className="w-4 h-4 text-cyan-400" />
              INTÉGRITÉ
            </span>
            <div className="flex-1 bg-slate-950 h-3 rounded-full overflow-hidden border border-slate-800 relative">
              <div
                style={{ width: `${Math.max(0, Math.min(100, hudIntegrity))}%` }}
                className={`h-full rounded-full transition-all duration-150 ${
                  hudIntegrity > 55
                    ? 'bg-gradient-to-r from-emerald-500 to-green-400'
                    : hudIntegrity > 25
                    ? 'bg-gradient-to-r from-yellow-500 to-amber-400'
                    : 'bg-gradient-to-r from-red-600 to-red-500 animate-pulse'
                }`}
              />
            </div>
            <span className={`text-[11px] font-orbitron font-extrabold tracking-widest shrink-0 ${hudIntegrity <= 25 ? 'text-red-400 animate-pulse' : 'text-slate-300'}`}>
              {hudIntegrity}%
            </span>
          </div>
        </div>
      </div>

      {/* CONNECTION LOST NOTICE */}
      {connectionLost && !gameResult && (
        <div className="absolute top-20 inset-x-4 z-40 bg-red-950/90 border border-red-500/40 rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-[11px] font-bold text-red-200">
          <span>Connexion au serveur perdue.</span>
          <button
            onClick={handleExitRun}
            className="px-2.5 py-1 bg-red-600 hover:bg-red-500 text-white rounded-lg font-orbitron uppercase text-[10px] cursor-pointer"
          >
            Quitter
          </button>
        </div>
      )}

      {/* SPECTATOR OVERLAY IF KNOCKED OUT WHILE TEAMMATE STILL FLIES */}
      {isDead && !gameResult && (
        <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 z-30 bg-black/75 border-y border-red-500/30 py-4 text-center text-red-500 pointer-events-none">
          <AlertCircle className="w-8 h-8 mx-auto mb-1 text-red-500 animate-pulse" />
          <h3 className="font-orbitron font-black tracking-widest text-sm uppercase">VAISSEAU DÉTRUIT</h3>
          <p className="text-[11px] text-slate-300 font-medium">Mode spectateur en attente de votre coéquipier...</p>
        </div>
      )}

      {/* COOP MENU / EXIT OVERLAY */}
      {isPauseOpen && !gameResult && (
        <div className="absolute inset-0 bg-slate-950/92 z-30 flex flex-col justify-between p-6 text-white text-center">
          <div className="mt-10 flex flex-col items-center">
            <div className="mb-4 flex items-center justify-center w-16 h-16 rounded-full bg-cyan-900/45 border-4 border-cyan-500">
              <Pause className="w-7 h-7 text-cyan-400" fill="currentColor" />
            </div>
            <h2 className="text-2xl font-black font-orbitron text-cyan-400 tracking-wider">VOL COOPÉRATIF</h2>
            <p className="text-slate-400 text-xs mt-1 max-w-xs">
              La partie multijoueur continue en temps réel pendant l'ouverture de ce menu.
            </p>
          </div>

          <div className="my-4 space-y-3 bg-[#090b16]/95 border border-slate-800 p-4 rounded-2xl max-w-xs mx-auto w-full">
            <div className="flex justify-between items-center text-sm">
              <span className="text-slate-400">Score :</span>
              <span className="font-orbitron font-black text-cyan-400">{hudScore.toLocaleString()}</span>
            </div>
            <div className="flex justify-between items-center text-sm">
              <span className="text-slate-400">Émeraudes :</span>
              <span className="font-orbitron font-black text-emerald-400">{hudGems.toLocaleString()}</span>
            </div>
            <div className="flex justify-between items-center text-xs">
              <span className="text-slate-400">Mode :</span>
              <span className={`font-orbitron font-bold uppercase ${gameMode === 'raid' ? 'text-red-400' : 'text-cyan-300'}`}>
                {gameMode === 'raid' ? `Raid · Vague ${hudWave}` : 'Infini'}
              </span>
            </div>
          </div>

          <div className="space-y-3 max-w-xs mx-auto w-full pb-4">
            <button
              onClick={() => {
                playSound('collect');
                setIsPauseOpen(false);
              }}
              className="w-full bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-orbitron font-black text-base py-3.5 rounded-xl uppercase tracking-widest flex items-center justify-center gap-2 cursor-pointer"
            >
              REPRENDRE LE VOL
              <Play className="w-4 h-4" fill="currentColor" />
            </button>
            <button
              onClick={handleExitRun}
              className="w-full bg-slate-900/90 hover:bg-slate-800 text-slate-300 font-semibold py-3 rounded-xl border border-slate-800 cursor-pointer"
            >
              RETOUR AU MENU
            </button>
          </div>
        </div>
      )}

      {/* TEAM DEFEAT OVERLAY */}
      {gameResult && (
        <div className="absolute inset-0 z-50 bg-slate-950/95 flex flex-col justify-center items-center p-6 text-center">
          <div className="max-w-xs w-full bg-slate-900 border-2 rounded-3xl p-6 shadow-2xl space-y-4 border-slate-800">
            <div className="space-y-2">
              <div className="mx-auto flex items-center justify-center w-14 h-14 rounded-full bg-red-950 border-2 border-red-500">
                <AlertCircle className="w-8 h-8 text-red-500 animate-pulse" />
              </div>
              <h3 className="font-orbitron font-black text-2xl text-red-500 tracking-widest uppercase">MISSION TERMINÉE</h3>
              <p className="text-[11px] text-slate-400 font-semibold">
                Toute l'escouade a été anéantie. Vos récompenses sont sauvegardées.
              </p>
            </div>

            <div className="bg-slate-950/80 p-3 rounded-2xl border border-slate-800 space-y-2 text-xs font-bold">
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Score Coop :</span>
                <span className="font-orbitron text-cyan-400 text-sm">{hudScore.toLocaleString()}</span>
              </div>
              <div className="flex justify-between items-center">
                <span className="text-slate-400">Émeraudes récoltées :</span>
                <span className="font-orbitron text-emerald-400 text-sm">+{hudGems.toLocaleString()}</span>
              </div>
              {gameMode === 'raid' && (
                <div className="flex justify-between items-center">
                  <span className="text-slate-400">Vague atteinte :</span>
                  <span className="font-orbitron text-red-400 text-sm">Vague {hudWave}</span>
                </div>
              )}
            </div>

            <button
              onClick={handleExitRun}
              className="w-full bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-orbitron font-black text-xs py-3.5 rounded-xl uppercase tracking-wider cursor-pointer"
            >
              Retour au Hangar
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
