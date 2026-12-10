/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef } from 'react';
import { Star, Hazard, Gem, PowerUp, Particle, Ship, UpgradesState, PowerUpType } from '../types';
import { playSound } from '../utils/audio';

// Dynamic projectile schemas
interface Laser {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  radius: number;
  damage: number;
  isLightning?: boolean;
  isTalent?: boolean;
  isDestructor?: boolean;
}

interface SpaceMine {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  color: string;
  spin: number;
}

interface BombWave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  color: string;
}

interface Enemy {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  color: string;
  isBoss: boolean;
  lastShotTime: number;
  fireInterval: number;
  waveOffset: number;
  isMegaBoss?: boolean;
  megaPhaseStartTime?: number;
  isMegaShooting?: boolean;
}

interface EnemyLaser {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  radius: number;
}

interface GameCanvasProps {
  isPlaying: boolean;
  activeShip: Ship;
  upgrades: UpgradesState;
  unlockedPowerups?: PowerUpType[];
  superPowerups?: PowerUpType[];
  shipUpgradeLevel?: number;
  onGameOver: (score: number, gems: number) => void;
  onUpdateStats: (score: number, gems: number, integrity: number) => void;
  onPowerUpStatus: (powerUp: string, duration: number) => void;
  difficulty?: 'easy' | 'medium' | 'hard';
}

export const GameCanvas: React.FC<GameCanvasProps> = ({
  isPlaying,
  activeShip,
  upgrades,
  unlockedPowerups = ['shield'],
  superPowerups = [],
  shipUpgradeLevel = 0,
  onGameOver,
  onUpdateStats,
  onPowerUpStatus,
  difficulty = 'medium',
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  
  // High-frequency synchronized refs
  const isPlayingRef = useRef(isPlaying);
  const activeShipRef = useRef(activeShip);
  const upgradesRef = useRef(upgrades);
  const unlockedPowerupsRef = useRef<PowerUpType[]>(unlockedPowerups);
  const superPowerupsRef = useRef<PowerUpType[]>(superPowerups);
  const shipUpgradeLevelRef = useRef<number>(shipUpgradeLevel);
  const onGameOverRef = useRef(onGameOver);
  const onUpdateStatsRef = useRef(onUpdateStats);
  const onPowerUpStatusRef = useRef(onPowerUpStatus);
  const difficultyRef = useRef(difficulty);
  
  // Position variables
  const shipPos = useRef({ x: 150, y: 500 });
  const targetPos = useRef({ x: 150, y: 500 });
  const isPointerActive = useRef(false);
  
  // Game vectors
  const stars = useRef<Star[]>([]);
  const hazards = useRef<Hazard[]>([]);
  const gems = useRef<Gem[]>([]);
  const powerups = useRef<PowerUp[]>([]);
  const particles = useRef<Particle[]>([]);
  
  // Projectiles & fleet refs
  const lasers = useRef<Laser[]>([]);
  const enemies = useRef<Enemy[]>([]);
  const enemyLasers = useRef<EnemyLaser[]>([]);
  
  // Timers and counters
  const score = useRef(0);
  const runGems = useRef(0);
  const integrity = useRef(100);
  const gameTimer = useRef(0);
  const lastSpawnTime = useRef(0);
  const lastGemSpawnTime = useRef(0);
  const powerupSpawnCountdowns = useRef<Record<keyof UpgradesState, number>>({
    shield: 15000,
    magnet: 20000,
    slowmo: 25000,
    repair: 30000,
    shoot: 18000,
    bomb: 22000,
    mine: 24000,
  });
  const nextMegaraidScore = useRef(10000);
  const lastMegaRaidTime = useRef(0);
  const nextRandomMegaRaidTime = useRef(45000 + Math.random() * 45000);
  
  // Active power-up duration tickers (milliseconds remaining)
  const powerupShield = useRef(0);
  const powerupMagnet = useRef(0);
  const powerupSlowMo = useRef(0);
  const powerupShoot = useRef(0);
  const powerupShootTotalRef = useRef(0);
  const bombCooldown = useRef(0);
  const mineCooldown = useRef(0);
  const lastTouchTime = useRef(0);
  const lastShipBombTapRef = useRef(0);
  const nebulaGradientRef = useRef<CanvasGradient | null>(null);
  const lastStatsSyncTimeRef = useRef(0);
  const lastReportedStatsRef = useRef({ score: -1, gems: -1, integrity: -1 });
  const lastReportedPowerupsRef = useRef({ shield: -1, magnet: -1, slowmo: -1, shoot: -1 });
  const spaceMines = useRef<SpaceMine[]>([]);
  const bombWaves = useRef<BombWave[]>([]);
  
  // Cooldown timers
  const lastShootTime = useRef(0);
  const lastEnemyFleetTime = useRef(0);
  
  // ACTIVE SPECIAL TALENT MODE DURATIONS (20 seconds continuous)
  const activeTalentTimer = useRef(0);
  const lastTalentShootTime = useRef(0);
  
  // SPECIAL TALENT RECHARGE GAUGE
  const talentCharge = useRef(0); // 0 to 100
  
  // WARNING FEEDBACK OVERLAYS
  const enemyWarningTimer = useRef(0);
  const enemyWarningText = useRef("");
  const bossActive = useRef(false);

  // Sync state changes with current tickers
  useEffect(() => {
    isPlayingRef.current = isPlaying;
    if (isPlaying) {
      integrity.current = 100;
      score.current = 0;
      runGems.current = 0;
      powerupShield.current = 0;
      powerupMagnet.current = 0;
      powerupSlowMo.current = 0;
      powerupShoot.current = 0;
      powerupShootTotalRef.current = 0;
      bombCooldown.current = 0;
      mineCooldown.current = 0;
      lastShipBombTapRef.current = 0;
      lastStatsSyncTimeRef.current = 0;
      lastReportedStatsRef.current = { score: -1, gems: -1, integrity: -1 };
      lastReportedPowerupsRef.current = { shield: -1, magnet: -1, slowmo: -1, shoot: -1 };
      spaceMines.current = [];
      bombWaves.current = [];
      
      hazards.current = [];
      gems.current = [];
      powerups.current = [];
      particles.current = [];
      lasers.current = [];
      enemies.current = [];
      enemyLasers.current = [];
      
      gameTimer.current = 0;
      lastSpawnTime.current = 0;
      lastGemSpawnTime.current = 0;
      upgradesRef.current = upgrades;
      unlockedPowerupsRef.current = unlockedPowerups;
      superPowerupsRef.current = superPowerups;
      shipUpgradeLevelRef.current = shipUpgradeLevel;
      const powerupTypes: (keyof UpgradesState)[] = ['shield', 'magnet', 'slowmo', 'repair', 'shoot', 'bomb', 'mine'];
      powerupTypes.forEach((t, idx) => {
        const lvl = upgrades?.[t]?.spawn || 1;
        if (lvl >= 5) {
          powerupSpawnCountdowns.current[t] = 1500 + Math.random() * 2500 + idx * 300;
        } else if (lvl === 4) {
          powerupSpawnCountdowns.current[t] = 3000 + Math.random() * 4000 + idx * 400;
        } else if (lvl === 3) {
          powerupSpawnCountdowns.current[t] = 4500 + Math.random() * 7500 + idx * 600;
        } else if (lvl === 2) {
          powerupSpawnCountdowns.current[t] = 6000 + Math.random() * 14000 + idx * 800;
        } else {
          powerupSpawnCountdowns.current[t] = 8000 + Math.random() * 24000 + idx * 1000;
        }
      });
      lastShootTime.current = 0;
      lastEnemyFleetTime.current = 0;
      
      activeTalentTimer.current = 0;
      lastTalentShootTime.current = 0;
      
      talentCharge.current = 0;
      enemyWarningTimer.current = 0;
      enemyWarningText.current = "";
      bossActive.current = false;
      nextMegaraidScore.current = 10000;
      lastMegaRaidTime.current = 0;
      nextRandomMegaRaidTime.current = 45000 + Math.random() * 45000;
      
      onUpdateStats(0, 0, 100);
    }
  }, [isPlaying]);

  useEffect(() => {
    activeShipRef.current = activeShip;
  }, [activeShip]);

  useEffect(() => {
    upgradesRef.current = upgrades;
  }, [upgrades]);

  useEffect(() => {
    unlockedPowerupsRef.current = unlockedPowerups;
  }, [unlockedPowerups]);

  useEffect(() => {
    superPowerupsRef.current = superPowerups;
  }, [superPowerups]);

  useEffect(() => {
    shipUpgradeLevelRef.current = shipUpgradeLevel;
  }, [shipUpgradeLevel]);

  useEffect(() => {
    onGameOverRef.current = onGameOver;
  }, [onGameOver]);

  useEffect(() => {
    onUpdateStatsRef.current = onUpdateStats;
  }, [onUpdateStats]);

  useEffect(() => {
    onPowerUpStatusRef.current = onPowerUpStatus;
  }, [onPowerUpStatus]);

  useEffect(() => {
    difficultyRef.current = difficulty;
  }, [difficulty]);

  // Dynamic multipliers based on SpaceFury workshop levels
  const getPowerUpDuration = (type: keyof UpgradesState, baseMs: number) => {
    const lvl = upgradesRef.current[type]?.duration || 1;
    return baseMs + (lvl - 1) * 1600; // Each Level adds +1.6 seconds to duration
  };

  const getShieldResistanceDurationDecrease = () => {
    const lvl = upgradesRef.current.shield?.power || 1;
    switch(lvl) {
      case 1: return 10000;
      case 2: return 6000;
      case 3: return 4000;
      case 4: return 2500;
      case 5: return 1500;
      default: return 10000;
    }
  };

  const getMagnetRadius = () => {
    const lvl = upgradesRef.current.magnet?.power || 1;
    return 130 + (lvl - 1) * 35; // Magnet field expands from 130px to 270px
  };

  const getSlowMoCoefficient = () => {
    const lvl = upgradesRef.current.slowmo?.power || 1;
    return Math.max(0.18, 0.38 - (lvl - 1) * 0.05); // Level 5 makes obstacles 82% slower
  };

  const getRepairHealPercentage = () => {
    const lvl = upgradesRef.current.repair?.power || 1;
    return 20 + (lvl - 1) * 5; // Healing increases up to 40% on max level
  };

  const getShootInterval = () => {
    const lvl = upgradesRef.current.shoot?.power || 1;
    return Math.max(160, 380 - (lvl - 1) * 55); // Auto-fire cadence speeds up from 380ms to 160ms
  };

  const getShootDamage = () => {
    const lvl = upgradesRef.current.shoot?.power || 1;
    return 25 + (lvl - 1) * 6; // Laser firepower increases from 25 to 49
  };

  // Independent spawn interval in ms per power-up based on its Atelier "Apparition" level (1..5)
  const getNextPowerupInterval = (type: keyof UpgradesState): number => {
    const lvl = upgradesRef.current?.[type]?.spawn || 1;
    switch (lvl) {
      case 1: return 32000 + Math.random() * 8000; // 32s - 40s
      case 2: return 20000 + Math.random() * 6000; // 20s - 26s
      case 3: return 12000 + Math.random() * 4000; // 12s - 16s
      case 4: return 6500 + Math.random() * 2500;  // 6.5s - 9s
      case 5: return 3000 + Math.random() * 2000;  // 3s - 5s (sustained!)
      default: return 32000 + Math.random() * 8000;
    }
  };

  // Cooldown time in milliseconds for each ship
  const getTalentCooldown = (shipId: string) => {
    switch (shipId) {
      case 'neon-cyan': return 10000;
      case 'neon-pink': return 12000;
      case 'neon-gold': return 14000;
      case 'pinkie-jet': return 15000;
      case 'phoenix-vert': return 15000;
      case 'eclair-diamant': return 15000;
      case 'orion-jet': return 17000;
      case 'faucon-4': return 18000;
      case 'split-fire': return 20000;
      case 'fire-light': return 20000;
      default: return 15000;
    }
  };

  // Trigger continuous firing pattern generator for the active ship's special active mode
  const triggerMegaRaidEvent = (timestamp: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const diff = difficultyRef.current;

    // Display warning banner based on difficulty
    if (diff === 'easy') {
      enemyWarningText.current = "🚨 MEGA RAID (FACILE) : LE MÉGA BOSS ARRIVE !";
    } else if (diff === 'medium') {
      enemyWarningText.current = "🚨 ULTRA MEGA RAID (MOYEN) : LE MÉGA BOSS ARRIVE !";
    } else {
      enemyWarningText.current = "🚨 ULTRA MEGA RAID (DIFFICILE) : LE MÉGA BOSS AVEC HP MAX ARRIVE !!!";
    }
    enemyWarningTimer.current = 6500;
    
    // Play scary sound alerts to notify user of megaraid
    playSound('shield_break');
    setTimeout(() => { playSound('shield_break'); }, 400);
    setTimeout(() => { playSound('shield_break'); }, 800);

    // Screen shaking dust particle burst
    for (let p = 0; p < 45; p++) {
      particles.current.push({
        x: Math.random() * canvas.width,
        y: Math.random() * (canvas.height * 0.3),
        vx: Math.random() * 8 - 4,
        vy: Math.random() * 4 + 1,
        radius: Math.random() * 3.5 + 1.5,
        color: '#d946ef',
        alpha: 1.0,
        decay: 0.02
      });
    }

    bossActive.current = true;

    // 1. Spawn Support Interceptor Bosses based on difficulty
    let bossHp = 180 + Math.floor(score.current * 0.03);
    if (diff === 'easy') {
      bossHp = 100 + Math.floor(score.current * 0.015);
      // Spawn only 1 support boss on Easy
      enemies.current.push({
        id: `boss_raid_l_${timestamp}`,
        x: canvas.width * 0.28,
        y: -90,
        width: 76,
        height: 46,
        vx: 1.2,
        vy: 0.7,
        hp: bossHp,
        maxHp: bossHp,
        color: '#f43f5e',
        isBoss: true,
        lastShotTime: timestamp + 2500,
        fireInterval: 1400,
        waveOffset: 0
      });
    } else if (diff === 'medium') {
      bossHp = 130 + Math.floor(score.current * 0.02);
      // Spawn 1 support boss on Medium
      enemies.current.push({
        id: `boss_raid_r_${timestamp}`,
        x: canvas.width * 0.72,
        y: -110,
        width: 76,
        height: 46,
        vx: -1.3,
        vy: 0.75,
        hp: bossHp,
        maxHp: bossHp,
        color: '#38bdf8',
        isBoss: true,
        lastShotTime: timestamp + 2800,
        fireInterval: 1400,
        waveOffset: Math.PI
      });
    } else {
      // 2 support bosses on Hard
      enemies.current.push({
        id: `boss_raid_l_${timestamp}`,
        x: canvas.width * 0.28,
        y: -90,
        width: 76,
        height: 46,
        vx: 1.5,
        vy: 0.85,
        hp: bossHp,
        maxHp: bossHp,
        color: '#f43f5e',
        isBoss: true,
        lastShotTime: timestamp + 2500,
        fireInterval: 1200,
        waveOffset: 0
      });
      enemies.current.push({
        id: `boss_raid_r_${timestamp}`,
        x: canvas.width * 0.72,
        y: -150,
        width: 76,
        height: 46,
        vx: -1.5,
        vy: 0.75,
        hp: bossHp,
        maxHp: bossHp,
        color: '#38bdf8',
        isBoss: true,
        lastShotTime: timestamp + 3000,
        fireInterval: 1450,
        waveOffset: Math.PI
      });
    }

    // 2. Spawn Legions of squadron fighters based on difficulty
    let legionsCount = 6;
    let shipsPerRow = 4;
    let enemyFighterHp = 45;
    
    if (diff === 'easy') {
      legionsCount = 2;
      shipsPerRow = 3;
      enemyFighterHp = 25;
    } else if (diff === 'medium') {
      legionsCount = 3;
      shipsPerRow = 3;
      enemyFighterHp = 35;
    }

    const legionColors = ['#ec4899', '#f43f5e', '#a855f7', '#f59e0b', '#84cc16', '#3b82f6'];
    for (let legion = 0; legion < legionsCount; legion++) {
      const color = legionColors[legion % legionColors.length];
      const startY = -120 - (legion * 140);
      
      for (let i = 0; i < shipsPerRow; i++) {
        enemies.current.push({
          id: `legion_r${legion}_s${i}_${timestamp}`,
          x: (canvas.width / (shipsPerRow + 1)) * (i + 1),
          y: startY,
          width: 32,
          height: 24,
          vx: (Math.random() * 0.6 - 0.3),
          vy: diff === 'easy' ? 1.2 : (diff === 'medium' ? 1.4 : 1.55),
          hp: enemyFighterHp,
          maxHp: enemyFighterHp,
          color: color,
          isBoss: false,
          lastShotTime: timestamp + 3200 + (legion * 1200) + Math.random() * 800,
          fireInterval: (diff === 'easy' ? 2000 : (diff === 'medium' ? 1700 : 1500)) + Math.random() * 600,
          waveOffset: i * 1.5 + legion
        });
      }
    }

    // 3. Spawn the colossal MEGA BOSS (extremely giant size, customized HP by difficulty, gold/purple glow!)
    let megaHp = 800;
    if (diff === 'easy') {
      megaHp = 350;
    } else if (diff === 'medium') {
      megaHp = 500;
    }

    enemies.current.push({
      id: `megaboss_${timestamp}`,
      x: canvas.width / 2,
      y: -980, // arriving grand finale after legions
      width: 154,
      height: 96,
      vx: diff === 'easy' ? 0.75 : (diff === 'medium' ? 0.9 : 1.0),
      vy: diff === 'easy' ? 0.35 : (diff === 'medium' ? 0.4 : 0.45),
      hp: megaHp,
      maxHp: megaHp,
      color: '#a855f7', // Glowing royal purple
      isBoss: true,
      lastShotTime: timestamp + 6500, // starts firing when reached
      fireInterval: 120, // super rapid-fire rate active during its shoot cycles
      waveOffset: 0,
      isMegaBoss: true,
      megaPhaseStartTime: timestamp,
      isMegaShooting: true
    });
  };

  // Trigger continuous firing pattern generator for the active ship's special active mode
  const triggerContinuousTalentLasers = () => {
    const px = shipPos.current.x;
    const py = shipPos.current.y;
    const shipId = activeShipRef.current.id;
    // Massive base damage for the continuous special talent to destroy quickly
    const superDmg = 250; 

    // Visual nozzle spark bursts
    for (let i = 0; i < 5; i++) {
      particles.current.push({
        x: px + (Math.random() * 16 - 8),
        y: py - 20,
        vx: Math.random() * 5 - 2.5,
        vy: -Math.random() * 3 - 3,
        radius: Math.random() * 2.5 + 1.2,
        color: activeShipRef.current.color,
        alpha: 1.0,
        decay: Math.random() * 0.08 + 0.05
      });
    }

    switch (shipId) {
      case 'neon-cyan': {
        // Envoie une surcharge mono-laser ultra puissante
        // Massive beam with raw strength and huge thickness
        lasers.current.push({
          id: Math.random().toString(),
          x: px,
          y: py - 22,
          vx: 0,
          vy: -20,
          color: '#22d3ee',
          radius: 18,
          damage: superDmg * 1.8,
          isTalent: true
        });
        break;
      }
      case 'neon-pink': {
        // Fulgurance Rose: double-tir hyper rapide
        // 2 parallel lines of lightning bolts
        lasers.current.push(
          { id: Math.random().toString(), x: px - 11, y: py - 18, vx: 0, vy: -18, color: '#fbcfe8', radius: 6, damage: superDmg, isTalent: true },
          { id: Math.random().toString(), x: px + 11, y: py - 18, vx: 0, vy: -18, color: '#fbcfe8', radius: 6, damage: superDmg, isTalent: true }
        );
        break;
      }
      case 'neon-gold': {
        // Tir Or Sacré: waves of golden energy
        // 3 parallel ranges of sacred vertical beams
        lasers.current.push(
          { id: Math.random().toString(), x: px - 18, y: py - 18, vx: -0.4, vy: -14, color: '#fbbf24', radius: 9, damage: superDmg, isTalent: true },
          { id: Math.random().toString(), x: px, y: py - 22, vx: 0, vy: -15, color: '#fbbf24', radius: 10, damage: superDmg * 1.2, isTalent: true },
          { id: Math.random().toString(), x: px + 18, y: py - 18, vx: 0.4, vy: -14, color: '#fbbf24', radius: 9, damage: superDmg, isTalent: true }
        );
        break;
      }
      case 'pinkie-jet': {
        // Pinkie Jet: 3 rafales rose magenta continues
        lasers.current.push(
          { id: Math.random().toString(), x: px - 18, y: py - 18, vx: 0, vy: -17, color: '#ec4899', radius: 7, damage: superDmg, isTalent: true },
          { id: Math.random().toString(), x: px, y: py - 22, vx: 0, vy: -18, color: '#f472b6', radius: 8, damage: superDmg * 1.1, isTalent: true },
          { id: Math.random().toString(), x: px + 18, y: py - 18, vx: 0, vy: -17, color: '#ec4899', radius: 7, damage: superDmg, isTalent: true }
        );
        break;
      }
      case 'phoenix-vert': {
        // Phoenix Vert: Tir quadruple en 4 rangées parallèles
        // 4 separate parallel rows of lime-green plasma
        lasers.current.push(
          { id: Math.random().toString(), x: px - 26, y: py - 15, vx: 0, vy: -16, color: '#84cc16', radius: 7, damage: superDmg, isTalent: true },
          { id: Math.random().toString(), x: px - 9, y: py - 20, vx: 0, vy: -16, color: '#a3e635', radius: 8, damage: superDmg * 1.1, isTalent: true },
          { id: Math.random().toString(), x: px + 9, y: py - 20, vx: 0, vy: -16, color: '#a3e635', radius: 8, damage: superDmg * 1.1, isTalent: true },
          { id: Math.random().toString(), x: px + 26, y: py - 15, vx: 0, vy: -16, color: '#84cc16', radius: 7, damage: superDmg, isTalent: true }
        );
        break;
      }
      case 'eclair-diamant': {
        // Éclair Diamant: Tir quadruple en 4 rangées d'éclairs azurs traversant obstacles
        // 4 columns/rows of piercing lightning bolts that pierce obstacles
        lasers.current.push(
          { id: Math.random().toString(), x: px - 27, y: py - 15, vx: 0, vy: -20, color: '#0ea5e9', radius: 5, damage: superDmg, isLightning: true, isTalent: true },
          { id: Math.random().toString(), x: px - 9, y: py - 18, vx: 0, vy: -20, color: '#bae6fd', radius: 5, damage: superDmg, isLightning: true, isTalent: true },
          { id: Math.random().toString(), x: px + 9, y: py - 18, vx: 0, vy: -20, color: '#bae6fd', radius: 5, damage: superDmg, isLightning: true, isTalent: true },
          { id: Math.random().toString(), x: px + 27, y: py - 15, vx: 0, vy: -20, color: '#0ea5e9', radius: 5, damage: superDmg, isLightning: true, isTalent: true }
        );
        break;
      }
      case 'orion-jet': {
        // Orion Jet: Tir triple à munitions orange & rouge propulsées à hyper-vitesse
        // 3 parallel straight lines firing at immense speed
        lasers.current.push(
          { id: Math.random().toString(), x: px - 16, y: py - 18, vx: 0, vy: -25, color: '#f97316', radius: 6, damage: superDmg, isTalent: true },
          { id: Math.random().toString(), x: px, y: py - 22, vx: 0, vy: -26, color: '#ef4444', radius: 7, damage: superDmg * 1.1, isTalent: true },
          { id: Math.random().toString(), x: px + 16, y: py - 18, vx: 0, vy: -25, color: '#f97316', radius: 6, damage: superDmg, isTalent: true }
        );
        break;
      }
      case 'faucon-4': {
        // Faucon 4: Quadruple tir lourd de lasers blancs infligeant des ravages
        // 4 parallel columns of massive heavy lasers
        lasers.current.push(
          { id: Math.random().toString(), x: px - 25, y: py - 15, vx: 0, vy: -17, color: '#ffffff', radius: 9, damage: superDmg * 1.2, isTalent: true },
          { id: Math.random().toString(), x: px - 8, y: py - 20, vx: 0, vy: -18, color: '#ef4444', radius: 9, damage: superDmg * 1.2, isTalent: true },
          { id: Math.random().toString(), x: px + 8, y: py - 20, vx: 0, vy: -18, color: '#ef4444', radius: 9, damage: superDmg * 1.2, isTalent: true },
          { id: Math.random().toString(), x: px + 25, y: py - 15, vx: 0, vy: -17, color: '#ffffff', radius: 9, damage: superDmg * 1.2, isTalent: true }
        );
        break;
      }
      case 'split-fire': {
        // Split Fire: Tir triple sur-cadencé force + vitesse
        // 3 parallel columns of high energy fireballs
        lasers.current.push(
          { id: Math.random().toString(), x: px - 18, y: py - 18, vx: 0, vy: -22, color: '#f97316', radius: 8, damage: superDmg * 1.3, isTalent: true },
          { id: Math.random().toString(), x: px, y: py - 22, vx: 0, vy: -22, color: '#3b82f6', radius: 9, damage: superDmg * 1.4, isTalent: true },
          { id: Math.random().toString(), x: px + 18, y: py - 18, vx: 0, vy: -22, color: '#f97316', radius: 8, damage: superDmg * 1.3, isTalent: true }
        );
        break;
      }
      case 'fire-light': {
        // Fire Light: 4 rafales feu rouge vif
        lasers.current.push(
          { id: Math.random().toString(), x: px - 26, y: py - 15, vx: 0, vy: -22, color: '#ff1e1e', radius: 8, damage: superDmg * 1.35, isTalent: true },
          { id: Math.random().toString(), x: px - 9, y: py - 20, vx: 0, vy: -23, color: '#ef4444', radius: 9, damage: superDmg * 1.45, isTalent: true },
          { id: Math.random().toString(), x: px + 9, y: py - 20, vx: 0, vy: -23, color: '#ef4444', radius: 9, damage: superDmg * 1.45, isTalent: true },
          { id: Math.random().toString(), x: px + 26, y: py - 15, vx: 0, vy: -22, color: '#ff1e1e', radius: 8, damage: superDmg * 1.35, isTalent: true }
        );
        break;
      }
      default: {
        lasers.current.push({
          id: Math.random().toString(),
          x: px,
          y: py - 20,
          vx: 0,
          vy: -16,
          color: activeShipRef.current.color,
          radius: 8,
          damage: superDmg,
          isTalent: true
        });
      }
    }
  };

  // Trigger ship-specific active weapons burst
  const executeSpecialTalent = () => {
    if (talentCharge.current < 100) return;
    talentCharge.current = 0;
    playSound('powerup');
    
    // Set active continuous talent mode to 20s (or 30s at Ship Upgrade Lv5)
    activeTalentTimer.current = (shipUpgradeLevelRef.current || 0) >= 5 ? 30000 : 20000;
    lastTalentShootTime.current = 0; // fire first round immediately
    
    const px = shipPos.current.x;
    const py = shipPos.current.y;

    // Unleash gorgeous starter shock particles from nose
    for (let i = 0; i < 30; i++) {
      particles.current.push({
        x: px,
        y: py - 18,
        vx: Math.random() * 12 - 6,
        vy: -Math.random() * 8 - 3,
        radius: Math.random() * 4 + 1.5,
        color: activeShipRef.current.color,
        alpha: 1.0,
        decay: Math.random() * 0.04 + 0.02
      });
    }
  };

  const syncHudStats = (force = false) => {
    const s = Math.floor(score.current);
    const g = Math.floor(runGems.current);
    const i = Math.floor(integrity.current);
    const prev = lastReportedStatsRef.current;
    if (!force && s === prev.score && g === prev.gems && i === prev.integrity) {
      return;
    }
    const now = performance.now();
    if (!force && g === prev.gems && i === prev.integrity && now - lastStatsSyncTimeRef.current < 90) {
      return;
    }
    lastReportedStatsRef.current = { score: s, gems: g, integrity: i };
    lastStatsSyncTimeRef.current = now;
    onUpdateStatsRef.current(s, g, i);
  };

  // Trigger Bombe blast: manual-only, repels & eliminates enemies/asteroids/projectiles ahead (10s cooldown)
  const executeBombBlast = (_source: 'manual' = 'manual') => {
    if (!unlockedPowerupsRef.current.includes('bomb') || bombCooldown.current > 0) return;
    bombCooldown.current = 10000;
    lastShipBombTapRef.current = 0;
    playSound('shield_break');

    const px = shipPos.current.x;
    const py = shipPos.current.y;
    const bombPowerLvl = upgradesRef.current?.bomb?.power || 1;
    const bossBlastDamage = 140 + (bombPowerLvl - 1) * 70;

    bombWaves.current.push({
      x: px,
      y: py,
      radius: 18,
      maxRadius: 480,
      alpha: 1.0,
      color: '#fb923c',
    });

    // Eliminate hazards in front / close range, and repel any remaining nearby hazards outward
    hazards.current = hazards.current.filter((haz) => {
      const dist = Math.hypot(haz.x - px, haz.y - py);
      if (haz.y <= py + 18 || dist <= 130) {
        score.current += Math.round(haz.radius * 20);
        gems.current.push({
          id: Math.random().toString(),
          x: haz.x,
          y: haz.y,
          radius: 9,
          speed: Math.random() * 1.5 + 2.0,
          type: 'emerald',
          color: '#10b981',
          value: 1,
        });
        for (let p = 0; p < 10; p++) {
          particles.current.push({
            x: haz.x,
            y: haz.y,
            vx: Math.random() * 7 - 3.5,
            vy: Math.random() * 7 - 3.5,
            radius: Math.random() * 3.2 + 1,
            color: '#fb923c',
            alpha: 1.0,
            decay: 0.04,
          });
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

    // Eliminate normal enemies ahead and deal heavy damage + pushback to bosses ahead
    enemies.current = enemies.current.filter((en) => {
      const dist = Math.hypot(en.x - px, en.y - py);
      if (en.y <= py + 18 || dist <= 140) {
        if (!en.isBoss) {
          score.current += 500;
          for (let j = 0; j < 3; j++) {
            gems.current.push({
              id: Math.random().toString(),
              x: en.x + (Math.random() * 30 - 15),
              y: en.y + (Math.random() * 30 - 15),
              radius: 9,
              speed: Math.random() * 2.0 + 1.8,
              type: 'emerald',
              color: '#10b981',
              value: 1,
            });
          }
          for (let p = 0; p < 18; p++) {
            particles.current.push({
              x: en.x,
              y: en.y,
              vx: Math.random() * 10 - 5,
              vy: Math.random() * 10 - 5,
              radius: Math.random() * 3.8 + 1.2,
              color: '#fb923c',
              alpha: 1.0,
              decay: 0.035,
            });
          }
          return false;
        } else {
          en.hp -= bossBlastDamage;
          en.y = Math.max(60, en.y - 25);
          for (let p = 0; p < 20; p++) {
            particles.current.push({
              x: en.x + (Math.random() * 40 - 20),
              y: en.y + (Math.random() * 20 - 10),
              vx: Math.random() * 8 - 4,
              vy: Math.random() * 8 - 4,
              radius: Math.random() * 3.5 + 1.2,
              color: '#fb923c',
              alpha: 1.0,
              decay: 0.035,
            });
          }
          if (en.hp <= 0) {
            const isMega = en.isMegaBoss;
            score.current += isMega ? 15000 : 2500;
            const gemsToSpawn = isMega ? 70 : 15;
            for (let j = 0; j < gemsToSpawn; j++) {
              gems.current.push({
                id: Math.random().toString(),
                x: en.x + (Math.random() * 60 - 30),
                y: en.y + (Math.random() * 60 - 30),
                radius: 9,
                speed: Math.random() * 2.0 + 1.8,
                type: 'emerald',
                color: '#10b981',
                value: 1,
              });
            }
            bossActive.current = false;
            return false;
          }
        }
      }
      return true;
    });

    // Clear enemy projectiles ahead or nearby
    enemyLasers.current = enemyLasers.current.filter((bul) => {
      const dist = Math.hypot(bul.x - px, bul.y - py);
      if (bul.y <= py + 18 || dist <= 220) {
        particles.current.push({
          x: bul.x,
          y: bul.y,
          vx: Math.random() * 3 - 1.5,
          vy: Math.random() * 3 - 1.5,
          radius: 2,
          color: '#fb923c',
          alpha: 0.9,
          decay: 0.08,
        });
        return false;
      }
      return true;
    });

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

    syncHudStats(true);
  };

  // Trigger Mine spatiale launch: scatters 4 + (power-1)*2 mines, 15s manual recharge
  const executeSpaceMines = () => {
    if (!unlockedPowerupsRef.current.includes('mine') || mineCooldown.current > 0) return;
    mineCooldown.current = 15000;
    playSound('powerup');

    const px = shipPos.current.x;
    const py = shipPos.current.y;
    const mineLvl = upgradesRef.current?.mine?.power || 1;
    const count = 4 + (mineLvl - 1) * 2;

    for (let i = 0; i < count; i++) {
      const ratio = count === 1 ? 0.5 : i / (count - 1);
      const baseAngle = -Math.PI * 0.88 + ratio * (Math.PI * 0.76);
      const angle = baseAngle + (Math.random() * 0.24 - 0.12);
      const speed = 4.2 + Math.random() * 3.0;
      spaceMines.current.push({
        id: `${Date.now()}_${i}_${Math.random()}`,
        x: px + (Math.random() * 16 - 8),
        y: py - 14,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed,
        radius: 9,
        life: 16000,
        color: '#facc15',
        spin: Math.random() * Math.PI * 2,
      });
    }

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
  };

  // Setup client resize and layout boundaries
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    const handleResize = () => {
      const rect = canvas.parentElement?.getBoundingClientRect();
      canvas.width = rect?.width || 380;
      canvas.height = rect?.height || 700;

      const ctx2d = canvas.getContext('2d', { alpha: false });
      if (ctx2d) {
        const grad = ctx2d.createRadialGradient(
          canvas.width / 2, canvas.height / 3, 50,
          canvas.width / 2, canvas.height / 2, canvas.width
        );
        grad.addColorStop(0, 'rgba(15, 23, 42, 0.45)');
        grad.addColorStop(0.5, 'rgba(8, 47, 72, 0.17)');
        grad.addColorStop(1, 'rgba(6, 6, 19, 0)');
        nebulaGradientRef.current = grad;
      }
      
      if (shipPos.current.x === 150 && shipPos.current.y === 500) {
        shipPos.current = { x: canvas.width / 2, y: canvas.height * 0.78 };
        targetPos.current = { x: canvas.width / 2, y: canvas.height * 0.78 };
      }
    };
    
    window.addEventListener('resize', handleResize);
    handleResize();
    
    // Create random background stars
    const colors = ['#ffffff', '#cbd5e1', '#94a3b8', '#38bdf8', '#a3e635', '#f472b6'];
    for (let i = 0; i < 60; i++) {
      stars.current.push({
        x: Math.random() * canvas.width,
        y: Math.random() * canvas.height,
        size: Math.random() * 2 + 0.4,
        speed: Math.random() * 2.5 + 0.8,
        color: colors[Math.floor(Math.random() * colors.length)],
      });
    }

    return () => {
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  // Set up mouse and pointer controllers
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handlePointerMove = (clientX: number, clientY: number) => {
      if (!isPlayingRef.current) return;
      const rect = canvas.getBoundingClientRect();
      const relativeX = clientX - rect.left;
      const relativeY = clientY - rect.top;
      
      targetPos.current = {
        x: Math.max(16, Math.min(canvas.width - 16, relativeX)),
        y: Math.max(30, Math.min(canvas.height - 40, relativeY)),
      };
    };

    const onMouseDown = (e: MouseEvent) => {
      // Ignore synthetic mousedown fired right after a touch tap on mobile
      if (Date.now() - lastTouchTime.current < 550) return;
      isPointerActive.current = true;
      
      const rect = canvas.getBoundingClientRect();
      const relativeX = e.clientX - rect.left;
      const relativeY = e.clientY - rect.top;

      // Check click is inside specialty weapon button: Bottom Right (width - 70, height - 85)
      const btnX = canvas.width - 70;
      const btnY = canvas.height - 85;
      const btnRadius = 60;
      const distToBtn = Math.sqrt((relativeX - btnX) ** 2 + (relativeY - btnY) ** 2);
      
      if (isPlayingRef.current && distToBtn <= btnRadius) {
        if (talentCharge.current >= 100) {
          executeSpecialTalent();
          return;
        }
      }

      // Check click inside Mine spatiale button: Bottom Left (70, height - 85)
      if (isPlayingRef.current && unlockedPowerupsRef.current.includes('mine')) {
        const mineX = 70;
        const mineY = canvas.height - 85;
        const distToMine = Math.sqrt((relativeX - mineX) ** 2 + (relativeY - mineY) ** 2);
        if (distToMine <= 52) {
          if (mineCooldown.current <= 0) {
            executeSpaceMines();
          }
          return;
        }
      }

      // Check click on Bombe pill (1 click) or double-click on ship (2 clicks within 380ms) to trigger manual Bombe
      if (isPlayingRef.current && unlockedPowerupsRef.current.includes('bomb') && bombCooldown.current <= 0) {
        const bx = 76;
        const by = unlockedPowerupsRef.current.includes('mine') ? canvas.height - 134 : canvas.height - 85;
        const hitBombPill = Math.abs(relativeX - bx) <= 60 && Math.abs(relativeY - by) <= 18;
        if (hitBombPill) {
          executeBombBlast('manual');
          return;
        }
        const distToShip = Math.sqrt(
          (relativeX - shipPos.current.x) ** 2 + (relativeY - shipPos.current.y) ** 2
        );
        if (distToShip <= 46) {
          const now = Date.now();
          if (now - lastShipBombTapRef.current <= 380) {
            lastShipBombTapRef.current = 0;
            executeBombBlast('manual');
          } else {
            lastShipBombTapRef.current = now;
          }
        }
      }
      // Do NOT move the ship on click! Movement only occurs on cursor move or touch drag.
    };

    const onMouseMove = (e: MouseEvent) => {
      // Ignore synthetic mousemove fired right after a touch tap on mobile
      if (Date.now() - lastTouchTime.current < 500) return;
      handlePointerMove(e.clientX, e.clientY);
    };

    const onMouseUp = () => {
      isPointerActive.current = false;
    };

    const onTouchStart = (e: TouchEvent) => {
      lastTouchTime.current = Date.now();
      isPointerActive.current = true;
      if (e.touches.length > 0) {
        const touch = e.touches[0];
        const rect = canvas.getBoundingClientRect();
        const relativeX = touch.clientX - rect.left;
        const relativeY = touch.clientY - rect.top;

        // Check if tap on the Circular Trigger Button (Bottom Right)
        const btnX = canvas.width - 70;
        const btnY = canvas.height - 85;
        const btnRadius = 65;
        const distToBtn = Math.sqrt((relativeX - btnX) ** 2 + (relativeY - btnY) ** 2);
        
        if (isPlayingRef.current && distToBtn <= btnRadius) {
          if (talentCharge.current >= 100) {
            executeSpecialTalent();
            return;
          }
        }

        // Check tap inside Mine spatiale button: Bottom Left
        if (isPlayingRef.current && unlockedPowerupsRef.current.includes('mine')) {
          const mineX = 70;
          const mineY = canvas.height - 85;
          const distToMine = Math.sqrt((relativeX - mineX) ** 2 + (relativeY - mineY) ** 2);
          if (distToMine <= 55) {
            if (mineCooldown.current <= 0) {
              executeSpaceMines();
            }
            return;
          }
        }

        // Check tap on Bombe pill (1 tap) or double-tap on ship (2 taps within 380ms) to trigger manual Bombe
        if (isPlayingRef.current && unlockedPowerupsRef.current.includes('bomb') && bombCooldown.current <= 0) {
          const bx = 76;
          const by = unlockedPowerupsRef.current.includes('mine') ? canvas.height - 134 : canvas.height - 85;
          const hitBombPill = Math.abs(relativeX - bx) <= 62 && Math.abs(relativeY - by) <= 20;
          if (hitBombPill) {
            executeBombBlast('manual');
            return;
          }
          const distToShip = Math.sqrt(
            (relativeX - shipPos.current.x) ** 2 + (relativeY - shipPos.current.y) ** 2
          );
          if (distToShip <= 48) {
            const now = Date.now();
            if (now - lastShipBombTapRef.current <= 380) {
              lastShipBombTapRef.current = 0;
              executeBombBlast('manual');
            } else {
              lastShipBombTapRef.current = now;
            }
          }
        }
        // Do NOT move the ship on initial tap! Movement only occurs while sliding finger (touchmove).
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

    // Spacebar triggers special abilities instantly!
    const onKeyDown = (e: KeyboardEvent) => {
      if (!isPlayingRef.current) return;
      
      if (e.key === ' ' || e.code === 'Space') {
        e.preventDefault();
        if (talentCharge.current >= 100) {
          executeSpecialTalent();
        }
      }

      if (e.key === 'b' || e.key === 'B') {
        executeBombBlast('manual');
      }
      if (e.key === 'm' || e.key === 'M') {
        executeSpaceMines();
      }
      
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

  // Main game animation thread (unlocked native refresh rate with deltaTime physics)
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

      // 1. CLEAR AND SLATE COSMIC MATTE
      ctx.fillStyle = '#060613';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Subtle atmospheric deep nebular dust visual (cached gradient on resize)
      if (nebulaGradientRef.current) {
        ctx.fillStyle = nebulaGradientRef.current;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      // 2. PARALLAX STARFIELD MOVEMENT & DRAWING (fast rect rendering)
      const starList = stars.current;
      const starSpeedCoeff = powerupSlowMo.current > 0 ? getSlowMoCoefficient() : 1.0;
      const starMoveScale = starSpeedCoeff * (deltaTime / 12);
      for (let i = 0; i < starList.length; i++) {
        const star = starList[i];
        star.y += star.speed * starMoveScale;
        if (star.y > canvas.height) {
          star.y = -5;
          star.x = Math.random() * canvas.width;
        }
        ctx.fillStyle = star.color;
        const sSize = star.size * 1.6;
        ctx.fillRect(star.x - star.size * 0.8, star.y - star.size * 0.8, sSize, sSize);
      }

      // Update timer blocks
      if (isPlayingRef.current) {
        const diff = difficultyRef.current;
        gameTimer.current += deltaTime;
        
        // Decay active statuses (only notify React when integer second changes)
        if (powerupShield.current > 0) {
          powerupShield.current = Math.max(0, powerupShield.current - deltaTime);
        }
        const shieldSec = powerupShield.current > 0 ? Math.ceil(powerupShield.current / 1000) : 0;
        if (lastReportedPowerupsRef.current.shield !== shieldSec) {
          lastReportedPowerupsRef.current.shield = shieldSec;
          onPowerUpStatusRef.current('shield', shieldSec);
        }

        if (powerupMagnet.current > 0) {
          powerupMagnet.current = Math.max(0, powerupMagnet.current - deltaTime);
        }
        const magnetSec = powerupMagnet.current > 0 ? Math.ceil(powerupMagnet.current / 1000) : 0;
        if (lastReportedPowerupsRef.current.magnet !== magnetSec) {
          lastReportedPowerupsRef.current.magnet = magnetSec;
          onPowerUpStatusRef.current('magnet', magnetSec);
        }

        if (powerupSlowMo.current > 0) {
          powerupSlowMo.current = Math.max(0, powerupSlowMo.current - deltaTime);
        }
        const slowmoSec = powerupSlowMo.current > 0 ? Math.ceil(powerupSlowMo.current / 1000) : 0;
        if (lastReportedPowerupsRef.current.slowmo !== slowmoSec) {
          lastReportedPowerupsRef.current.slowmo = slowmoSec;
          onPowerUpStatusRef.current('slowmo', slowmoSec);
        }

        if (powerupShoot.current > 0) {
          powerupShoot.current = Math.max(0, powerupShoot.current - deltaTime);
        }
        const shootSec = powerupShoot.current > 0 ? Math.ceil(powerupShoot.current / 1000) : 0;
        if (lastReportedPowerupsRef.current.shoot !== shootSec) {
          lastReportedPowerupsRef.current.shoot = shootSec;
          onPowerUpStatusRef.current('shoot', shootSec);
        }

        // Decay manual Bomb cooldown (10s) and manual Space Mine cooldown (15s)
        if (bombCooldown.current > 0) {
          bombCooldown.current = Math.max(0, bombCooldown.current - deltaTime);
        }
        if (mineCooldown.current > 0) {
          mineCooldown.current = Math.max(0, mineCooldown.current - deltaTime);
        }

        // Decay continuous special talent weapon and fire pattern
        if (activeTalentTimer.current > 0) {
          activeTalentTimer.current = Math.max(0, activeTalentTimer.current - deltaTime);
          const fDelay = activeShipRef.current.id === 'orion-jet' ? 95 : 140;
          if (timestamp - lastTalentShootTime.current > fDelay) {
            lastTalentShootTime.current = timestamp;
            triggerContinuousTalentLasers();
          }
        }

        // Decay screen warning timer
        if (enemyWarningTimer.current > 0) {
          enemyWarningTimer.current -= deltaTime;
        }

        // Check dynamic score milestones for elite megaraids
        if (score.current >= nextMegaraidScore.current) {
          triggerMegaRaidEvent(timestamp);
          nextMegaraidScore.current = Math.max(nextMegaraidScore.current + 10000, Math.floor(score.current / 10000) * 10000 + 10000);
        }

        // Random appearance check for Mega Boss & Raid (occurring spontaneously based on difficulty)
        const spontaneousThreshold = diff === 'easy' ? 6000 : (diff === 'medium' ? 4500 : 3500);
        if (isPlayingRef.current && score.current >= spontaneousThreshold && timestamp > nextRandomMegaRaidTime.current) {
          triggerMegaRaidEvent(timestamp);
          // Postpone nearest milestone to prevent overlapping waves
          nextMegaraidScore.current = Math.max(nextMegaraidScore.current, Math.floor(score.current / 10000) * 10000 + 10000);
          // Set new randomized cooldown window (easy/medium are longer) before another spontaneous raid can trigger
          const cooldownAdd = diff === 'easy' ? 90000 : (diff === 'medium' ? 75000 : 60000);
          nextRandomMegaRaidTime.current = timestamp + cooldownAdd + Math.random() * cooldownAdd;
        }

        // Charge specialty talent over time (unaffected by SlowMo)
        if (activeTalentTimer.current <= 0) {
          const cdTime = getTalentCooldown(activeShipRef.current.id);
          talentCharge.current = Math.min(100, talentCharge.current + (deltaTime / cdTime) * 100);
        } else {
          talentCharge.current = 0;
        }

        // Steer player ship using frame-rate independent interpolation
        const lerpCoeff = 1 - Math.pow(1 - 0.14, frameScale);
        shipPos.current.x += (targetPos.current.x - shipPos.current.x) * lerpCoeff;
        shipPos.current.y += (targetPos.current.y - shipPos.current.y) * lerpCoeff;

        // Exhaust trailing combustion particles
        if (Math.random() < 0.48 * frameScale) {
          particles.current.push({
            x: shipPos.current.x + (Math.random() * 8 - 4),
            y: shipPos.current.y + 14,
            vx: Math.random() * 1.8 - 0.9,
            vy: Math.random() * 2 + 2.5,
            radius: Math.random() * 2.8 + 0.8,
            color: activeShipRef.current.color,
            alpha: 1.0,
            decay: Math.random() * 0.05 + 0.04,
          });
        }

        // Game score tally points accrued passive flying (consistent across 60/120/144Hz)
        score.current += frameScale;
        syncHudStats(false);

        // Standard Spawning Constants
        const gameSec = gameTimer.current / 1000;
        let obstacleSpawnInterval = Math.max(380, 1300 - (gameSec * 16));
        if (diff === 'easy') {
          obstacleSpawnInterval = Math.max(500, 1600 - (gameSec * 12));
        } else if (diff === 'medium') {
          obstacleSpawnInterval = Math.max(420, 1400 - (gameSec * 14));
        }

        const gemInterval = 1500;

        // A. SPAWN OBSTACLE HAZARDS (ASTEROIDS, COMETS, SPACE DEBRIS)
        if (timestamp - lastSpawnTime.current > obstacleSpawnInterval) {
          lastSpawnTime.current = timestamp;

          const sizeDice = Math.random();
          let radiusInput = 16;
          let speedFactor = 1.0;
          let healthDivisor = 8;
          let extraHp = 0;

          if (sizeDice < 0.15) {
            // Tout petit (Tiny)
            radiusInput = Math.random() * 4 + 6; // 6 to 10
            speedFactor = 1.6;
            healthDivisor = 12; // almost instantly breaks, HP = 1
          } else if (sizeDice < 0.45) {
            // Petit (Small)
            radiusInput = Math.random() * 6 + 11; // 11 to 17
            speedFactor = 1.25;
            healthDivisor = 10;
          } else if (sizeDice < 0.85) {
            // Moyen (Medium)
            radiusInput = Math.random() * 8 + 18; // 18 to 26
            speedFactor = 0.95;
            healthDivisor = 8;
          } else {
            // Gros (Large)
            radiusInput = Math.random() * 12 + 35; // 35 to 47
            speedFactor = 0.65;
            healthDivisor = 4.5; // much chunkier HP!
            extraHp = 3;
          }

          const hType: 'asteroid' | 'comet' | 'spaceDebris' = Math.random() < 0.15 
            ? 'comet' 
            : Math.random() < 0.42 ? 'spaceDebris' : 'asteroid';

          let speedBase = (Math.random() * 2.6 + 2.0 + Math.min(3.5, gameSec * 0.035)) * speedFactor;
          if (diff === 'easy') {
            speedBase *= 0.75;
          } else if (diff === 'medium') {
            speedBase *= 0.90;
          }
          
          const spinSpeedVal = Math.random() * 0.08 - 0.04;

          const calculatedHp = Math.max(1, Math.ceil(radiusInput / healthDivisor) + extraHp);

          hazards.current.push({
            id: Math.random().toString(),
            x: Math.random() * (canvas.width - 40) + 20,
            y: -radiusInput - 15,
            radius: radiusInput,
            speed: speedBase,
            angle: Math.PI / 2 + (Math.random() * 0.3 - 0.15),
            spinSpeed: spinSpeedVal,
            spinAngle: Math.random() * Math.PI,
            color: hType === 'comet' ? '#f43f5e' : (hType === 'spaceDebris' ? '#fda4af' : (sizeDice >= 0.85 ? '#eab308' : '#a1a1aa')), // Large asteroid glows beautiful amber!
            hType: hType,
            maxHp: calculatedHp,
            hp: calculatedHp,
          });
        }

        // B. SPAWN GEMS REWARDS (Green Emeralds, Blue Sapphires, pink rubies)
        if (timestamp - lastGemSpawnTime.current > gemInterval) {
          lastGemSpawnTime.current = timestamp;

          const gemDice = Math.random();
          let gemType: 'emerald' | 'sapphire' | 'ruby' = 'emerald';
          let gColor = '#10b981'; // Emerald standard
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
            id: Math.random().toString(),
            x: Math.random() * (canvas.width - 40) + 20,
            y: -25,
            radius: 9,
            speed: Math.random() * 1.5 + 1.8,
            type: gemType,
            color: gColor,
            value: gValue,
          });
        }

        // C. SPAWN POWERUPS WITH INDEPENDENT PER-TYPE TIMERS (Only unlocked classic power-ups spawn; Bomb & Mine do not drop in space)
        const powerupTypes: (keyof UpgradesState)[] = ['shield', 'magnet', 'slowmo', 'repair', 'shoot'];
        const pColors: Record<keyof UpgradesState, string> = {
          shield: '#22d3ee',
          magnet: '#f59e0b',
          slowmo: '#a855f7',
          repair: '#10b981', // green lime health cross
          shoot: activeShipRef.current?.color || '#ef4444',
          bomb: '#fb923c',
          mine: '#facc15',
        };

        powerupTypes.forEach((pType) => {
          if (!unlockedPowerupsRef.current.includes(pType)) return;
          if (pType === 'slowmo' && enemies.current.length > 0) return;
          powerupSpawnCountdowns.current[pType] -= deltaTime;
          if (powerupSpawnCountdowns.current[pType] <= 0) {
            powerupSpawnCountdowns.current[pType] = getNextPowerupInterval(pType);

            powerups.current.push({
              id: Math.random().toString(),
              x: Math.random() * (canvas.width - 40) + 20,
              y: -30,
              radius: 18,
              speed: Math.random() * 0.8 + 1.6,
              type: pType,
              color: pColors[pType]
            });
          }
        });

        // D. FIRE AUTO-TARGET LASERS IF SHOOT POWER-UP RUNNING (Always uses active ship color)
        if (powerupShoot.current > 0) {
          const sInterval = getShootInterval();
          if (timestamp - lastShootTime.current > sInterval) {
            lastShootTime.current = timestamp;
            playSound('collect'); // small chic sound

            const px = shipPos.current.x;
            const py = shipPos.current.y;
            const shootWeaponLvl = upgradesRef.current.shoot?.power || 1;
            const isSuperDestructor =
              superPowerupsRef.current.includes('shoot') &&
              powerupShootTotalRef.current > 0 &&
              powerupShoot.current > powerupShootTotalRef.current / 2;
            const activeLaserDmg = getShootDamage() * (isSuperDestructor ? 3 : 1);
            const shipLaserColor = isSuperDestructor ? '#facc15' : (activeShipRef.current?.color || '#ef4444');
            const extraRad = isSuperDestructor ? 2 : 0;

            if (shootWeaponLvl < 3) {
              // Level 1-2 fires a fast dual straight parallel bullet
              lasers.current.push(
                { id: Math.random().toString(), x: px - 6, y: py - 18, vx: 0, vy: -12, color: shipLaserColor, radius: 4 + extraRad, damage: activeLaserDmg, isDestructor: isSuperDestructor },
                { id: Math.random().toString(), x: px + 6, y: py - 18, vx: 0, vy: -12, color: shipLaserColor, radius: 4 + extraRad, damage: activeLaserDmg, isDestructor: isSuperDestructor }
              );
            } else if (shootWeaponLvl < 5) {
              // Level 3-4 fires triple spread lasers
              lasers.current.push(
                { id: Math.random().toString(), x: px - 8, y: py - 16, vx: -1.0, vy: -12, color: shipLaserColor, radius: 4.5 + extraRad, damage: activeLaserDmg * 1.1, isDestructor: isSuperDestructor },
                { id: Math.random().toString(), x: px, y: py - 20, vx: 0, vy: -12.5, color: shipLaserColor, radius: 4.5 + extraRad, damage: activeLaserDmg * 1.1, isDestructor: isSuperDestructor },
                { id: Math.random().toString(), x: px + 8, y: py - 16, vx: 1.0, vy: -12, color: shipLaserColor, radius: 4.5 + extraRad, damage: activeLaserDmg * 1.1, isDestructor: isSuperDestructor }
              );
            } else {
              // Level 5 (MAX) fires a heavy energy spread
              lasers.current.push(
                { id: Math.random().toString(), x: px - 12, y: py - 14, vx: -2.0, vy: -12, color: shipLaserColor, radius: 5 + extraRad, damage: activeLaserDmg, isDestructor: isSuperDestructor },
                { id: Math.random().toString(), x: px - 4, y: py - 20, vx: -0.4, vy: -13, color: shipLaserColor, radius: 5.5 + extraRad, damage: activeLaserDmg * 1.3, isDestructor: isSuperDestructor },
                { id: Math.random().toString(), x: px + 4, y: py - 20, vx: 0.4, vy: -13, color: shipLaserColor, radius: 5.5 + extraRad, damage: activeLaserDmg * 1.3, isDestructor: isSuperDestructor },
                { id: Math.random().toString(), x: px + 12, y: py - 14, vx: 2.0, vy: -12, color: shipLaserColor, radius: 5 + extraRad, damage: activeLaserDmg, isDestructor: isSuperDestructor }
              );
            }
          }
        }

        // E. HOSTILE ENEMY SQUAD AND BOSS ENCOUNTERS (Every 24 seconds)
        if (timestamp - lastEnemyFleetTime.current > 24000) {
          lastEnemyFleetTime.current = timestamp;
          
          const raidDice = Math.random();
          const hasMegaRaid = raidDice < 0.25; // EXACT 25% chance of a Mega Boss Raid!
          
          if (hasMegaRaid && !bossActive.current) {
            triggerMegaRaidEvent(timestamp);
          } else if (Math.random() < 0.30 && !bossActive.current) {
            // Standard single boss encounter
            bossActive.current = true;
            enemyWarningText.current = "ALERT : SpaceFury INTERCEPTOR BOSS";
            enemyWarningTimer.current = 2500;
            playSound('shield_break');

            const diff = difficultyRef.current;
            let bossHpValue = 160 + Math.floor(score.current * 0.04);
            let bFireInterval = 1300;
            if (diff === 'easy') {
              bossHpValue = 95 + Math.floor(score.current * 0.02);
              bFireInterval = 1750;
            } else if (diff === 'medium') {
              bossHpValue = 130 + Math.floor(score.current * 0.03);
              bFireInterval = 1500;
            }

            enemies.current.push({
              id: 'boss_' + timestamp,
              x: canvas.width / 2,
              y: -50,
              width: 80,
              height: 48,
              vx: 1.5,
              vy: 0.8,
              hp: bossHpValue,
              maxHp: bossHpValue,
              color: '#ef4444',
              isBoss: true,
              lastShotTime: timestamp + 1000,
              fireInterval: bFireInterval,
              waveOffset: 0
            });
          } else {
            enemyWarningText.current = "WARNING : ALIEN FIGHTER SQUAD";
            enemyWarningTimer.current = 2200;
            playSound('hit');

            const diff = difficultyRef.current;
            // Spawn standard hostile fighters (fewer on easy)
            const count = diff === 'easy' ? (2 + Math.floor(Math.random() * 2)) : (3 + Math.floor(Math.random() * 2));
            const fighterHp = diff === 'easy' ? 25 : (diff === 'medium' ? 35 : 45);

            for (let i = 0; i < count; i++) {
              enemies.current.push({
                id: `enemy_${timestamp}_${i}`,
                x: (canvas.width / (count + 1)) * (i + 1),
                y: -40 - (i * 25),
                width: 34,
                height: 25,
                vx: (Math.random() * 1.2 - 0.6),
                vy: diff === 'easy' ? 1.3 : (diff === 'medium' ? 1.5 : 1.6),
                hp: fighterHp,
                maxHp: fighterHp,
                color: i % 2 === 0 ? '#ec4899' : '#f43f5e',
                isBoss: false,
                lastShotTime: timestamp + 500 + Math.random() * 1000,
                fireInterval: (diff === 'easy' ? 2100 : (diff === 'medium' ? 1850 : 1700)) + Math.random() * 600,
                waveOffset: i * 1.5
              });
            }
          }
        }
      }

      // ================= PHYSICS ENTITIES LOOP =================

      // A. MOVEMENT OF HAZARDS
      hazards.current = hazards.current.filter((hazard) => {
        const slowCoeff = powerupSlowMo.current > 0 ? getSlowMoCoefficient() : 1.0;
        
        hazard.spinAngle += hazard.spinSpeed * slowCoeff * (deltaTime / 12);
        hazard.x += Math.cos(hazard.angle) * hazard.speed * slowCoeff * (deltaTime / 12);
        hazard.y += Math.sin(hazard.angle) * hazard.speed * slowCoeff * (deltaTime / 12);

        if (hazard.hType === 'comet') {
          ctx.strokeStyle = 'rgba(244, 63, 94, 0.35)';
          ctx.lineWidth = hazard.radius * 1.4;
          ctx.beginPath();
          ctx.moveTo(hazard.x, hazard.y);
          ctx.lineTo(hazard.x - Math.cos(hazard.angle) * 35, hazard.y - Math.sin(hazard.angle) * 35);
          ctx.stroke();
        }

        // Draw asteroid/comet core
        ctx.save();
        ctx.translate(hazard.x, hazard.y);
        ctx.rotate(hazard.spinAngle);
        
        ctx.fillStyle = 'rgba(12, 10, 20, 0.85)';
        ctx.strokeStyle = hazard.color;
        ctx.lineWidth = 2.0;

        ctx.beginPath();
        if (hazard.hType === 'asteroid') {
          // Draw rough stone polygon shape
          const points = 7;
          for (let p = 0; p < points; p++) {
            const angleVal = (p / points) * Math.PI * 2;
            const factor = 0.8 + (Math.sin(p * 1.7) * 0.18);
            const rX = Math.cos(angleVal) * hazard.radius * factor;
            const rY = Math.sin(angleVal) * hazard.radius * factor;
            if (p === 0) ctx.moveTo(rX, rY);
            else ctx.lineTo(rX, rY);
          }
        } else {
          ctx.rect(-hazard.radius, -hazard.radius, hazard.radius * 2, hazard.radius * 2);
        }
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        ctx.restore();

        // Check crash boundaries against Ship
        if (isPlayingRef.current) {
          const dx = hazard.x - shipPos.current.x;
          const dy = hazard.y - shipPos.current.y;
          const distance = Math.sqrt(dx * dx + dy * dy);
          const normalCrashRadius = hazard.radius + 15;

          if (distance < normalCrashRadius) {
            const shipLvl = shipUpgradeLevelRef.current || 0;
            const isTalentShield = activeTalentTimer.current > 0 && shipLvl >= 3;
            const resistanceMult = shipLvl >= 6 ? 0.35 : shipLvl >= 2 ? 0.55 : shipLvl >= 1 ? 0.80 : 1.0;

            if (isTalentShield) {
              playSound('hit');
              for (let i = 0; i < 18; i++) {
                particles.current.push({
                  x: hazard.x,
                  y: hazard.y,
                  vx: Math.random() * 7 - 3.5,
                  vy: Math.random() * 7 - 3.5,
                  radius: Math.random() * 3.5 + 1,
                  color: activeShipRef.current?.color || '#38bdf8',
                  alpha: 1.0,
                  decay: Math.random() * 0.05 + 0.03,
                });
              }
            } else if (powerupShield.current > 0) {
              const hasSuperShield = superPowerupsRef.current.includes('shield');
              if (!hasSuperShield) {
                const loss = getShieldResistanceDurationDecrease();
                powerupShield.current -= loss;
              }
              if (powerupShield.current <= 0) {
                powerupShield.current = 0; // Shield breaks
                playSound('shield_break');
                for (let i = 0; i < 25; i++) {
                  particles.current.push({
                    x: hazard.x,
                    y: hazard.y,
                    vx: Math.random() * 8 - 4,
                    vy: Math.random() * 8 - 4,
                    radius: Math.random() * 4 + 1,
                    color: '#22d3ee',
                    alpha: 1.0,
                    decay: Math.random() * 0.04 + 0.03,
                  });
                }
              } else {
                playSound('hit');
                // Absorb visual effect
                for (let i = 0; i < 15; i++) {
                  particles.current.push({
                    x: hazard.x,
                    y: hazard.y,
                    vx: Math.random() * 6 - 3,
                    vy: Math.random() * 6 - 3,
                    radius: Math.random() * 3 + 1,
                    color: '#38bdf8',
                    alpha: 1.0,
                    decay: Math.random() * 0.05 + 0.04,
                  });
                }
              }
            } else {
              const diff = difficultyRef.current;
              let dmgScale = 1.0;
              if (diff === 'easy') dmgScale = 0.6;
              else if (diff === 'medium') dmgScale = 0.85;
              
              const rawDmg = Math.ceil(hazard.radius * 1.5 * dmgScale);
              const finalDmg = Math.max(1, Math.floor(rawDmg * resistanceMult));
              integrity.current = Math.max(0, integrity.current - finalDmg);
              playSound('hit');
              for (let i = 0; i < 15; i++) {
                particles.current.push({
                  x: shipPos.current.x + (Math.random() * 12 - 6),
                  y: shipPos.current.y,
                  vx: Math.random() * 6 - 3,
                  vy: Math.random() * 4 - 1,
                  radius: Math.random() * 3 + 1.2,
                  color: '#ef4444',
                  alpha: 1.0,
                  decay: Math.random() * 0.06 + 0.04,
                });
              }

              if (integrity.current <= 0) {
                isPlayingRef.current = false;
                playSound('gameover');
                onGameOverRef.current(score.current, runGems.current);
              }
            }
            syncHudStats(true);
            return false;
          }
        }

        return hazard.y < canvas.height + 40;
      });

      // B. MOVEMENT & COLLECT OF GEMS
      // Aggressive anti-lag reward stack: if there are more than 80 gems on board, merge nearby ones!
      if (gems.current.length > 80) {
        const stackedGems: Gem[] = [];
        const processed = new Set<string>();

        for (let i = 0; i < gems.current.length; i++) {
          const g1 = gems.current[i];
          if (processed.has(g1.id)) continue;

          processed.add(g1.id);
          let mergedCount = 1;
          let totalValue = g1.value;
          let sumX = g1.x;
          let sumY = g1.y;

          for (let j = i + 1; j < gems.current.length; j++) {
            const g2 = gems.current[j];
            if (processed.has(g2.id)) continue;

            const dx = g2.x - g1.x;
            const dy = g2.y - g1.y;
            const dist = Math.sqrt(dx * dx + dy * dy);

            // Merge if they are within 130 pixels of each other
            if (dist < 130) {
              processed.add(g2.id);
              mergedCount++;
              totalValue += g2.value;
              sumX += g2.x;
              sumY += g2.y;
            }
          }

          if (mergedCount > 1) {
            stackedGems.push({
              id: `stacked_${g1.id}_${timestamp}`,
              x: sumX / mergedCount,
              y: sumY / mergedCount,
              radius: Math.min(22, 9 + Math.log2(totalValue) * 3.2),
              speed: Math.max(1.8, g1.speed - 0.2),
              value: totalValue,
              type: 'emerald',
              color: '#34d399' // Brighter neon emerald for high value stacks
            });
          } else {
            stackedGems.push(g1);
          }
        }
        gems.current = stackedGems;
      }

      gems.current = gems.current.filter((gem) => {
        const slowCoeff = powerupSlowMo.current > 0 ? getSlowMoCoefficient() : 1.0;

        // MAGNET PHYSICS ATTRACTION (Classic Magnet attracts emeralds; Super Magnet attracts power-ups ONLY)
        if (isPlayingRef.current && powerupMagnet.current > 0 && !superPowerupsRef.current.includes('magnet')) {
          const dx = shipPos.current.x - gem.x;
          const dy = shipPos.current.y - gem.y;
          const distance = Math.sqrt(dx * dx + dy * dy);
          const mRadius = getMagnetRadius();

          if (distance < mRadius) {
            const pullForce = 7.8;
            gem.x += (dx / distance) * pullForce * (deltaTime / 12);
            gem.y += (dy / distance) * pullForce * (deltaTime / 12);
          } else {
            gem.y += gem.speed * slowCoeff * (deltaTime / 12);
          }
        } else {
          gem.y += gem.speed * slowCoeff * (deltaTime / 12);
        }

        // Render diamond facet green Emerald gems!
        ctx.save();
        ctx.translate(gem.x, gem.y);
        ctx.fillStyle = gem.color;

        ctx.beginPath();
        // Drawing an elegant emerald diamond cut
        ctx.moveTo(0, -gem.radius);
        ctx.lineTo(gem.radius * 0.8, -gem.radius * 0.35);
        ctx.lineTo(gem.radius * 0.5, gem.radius * 0.7);
        ctx.lineTo(0, gem.radius);
        ctx.lineTo(-gem.radius * 0.5, gem.radius * 0.7);
        ctx.lineTo(-gem.radius * 0.8, -gem.radius * 0.35);
        ctx.closePath();
        ctx.fill();

        // Inner glowing silver face
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(0, -gem.radius * 0.4);
        ctx.lineTo(gem.radius * 0.3, 0);
        ctx.lineTo(0, gem.radius * 0.4);
        ctx.lineTo(-gem.radius * 0.3, 0);
        ctx.closePath();
        ctx.fill();

        // If it is a stacked heap (value > 5), draw beautiful surrounding crystal orbits & text multiplier
        if (gem.value > 5) {
          ctx.fillStyle = '#059669'; // darker lush green
          ctx.strokeStyle = '#6ee7b7';
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(-gem.radius * 0.38, gem.radius * 0.28, gem.radius * 0.45, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#eab308'; // glowing amber crystal peaks
          ctx.beginPath();
          ctx.arc(gem.radius * 0.38, gem.radius * 0.28, gem.radius * 0.38, 0, Math.PI * 2);
          ctx.fill();

          // Stack number count banner text
          ctx.fillStyle = '#ffffff';
          ctx.font = 'bold 9px Inter, monospace';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(`×${gem.value}`, 0, -gem.radius * 0.25);
        }

        ctx.restore();

        // Collection detection
        if (isPlayingRef.current) {
          const dx = gem.x - shipPos.current.x;
          const dy = gem.y - shipPos.current.y;
          const distance = Math.sqrt(dx * dx + dy * dy);

          if (distance < gem.radius + 18) {
            runGems.current += gem.value;
            score.current += gem.value * 75;
            playSound('collect');

            // Sparkles emission
            const colors = [gem.color, '#ffffff'];
            for (let i = 0; i < 12; i++) {
              particles.current.push({
                x: gem.x,
                y: gem.y,
                vx: Math.random() * 5 - 2.5,
                vy: Math.random() * 5 - 2.5,
                radius: Math.random() * 2.5 + 0.8,
                color: colors[Math.floor(Math.random() * colors.length)],
                alpha: 1.0,
                decay: Math.random() * 0.05 + 0.04,
              });
            }

            syncHudStats(false);
            return false;
          }
        }

        return gem.y < canvas.height + 30;
      });

      // C. MOVEMENT & COLLECT OF POWERUPS
      powerups.current = powerups.current.filter((pow) => {
        const slowCoeff = powerupSlowMo.current > 0 ? getSlowMoCoefficient() : 1.0;
        if (isPlayingRef.current && powerupMagnet.current > 0 && superPowerupsRef.current.includes('magnet')) {
          const mdx = shipPos.current.x - pow.x;
          const mdy = shipPos.current.y - pow.y;
          const mDist = Math.sqrt(mdx * mdx + mdy * mdy);
          const mRadius = getMagnetRadius();
          if (mDist > 1 && mDist < mRadius) {
            const pullForce = 7.8;
            pow.x += (mdx / mDist) * pullForce * (deltaTime / 12);
            pow.y += (mdy / mDist) * pullForce * (deltaTime / 12);
          } else {
            pow.y += pow.speed * slowCoeff * (deltaTime / 12);
          }
        } else {
          pow.y += pow.speed * slowCoeff * (deltaTime / 12);
        }

        // Draw animated power-up emojis based on selection options
        ctx.save();
        ctx.translate(pow.x, pow.y);

        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.font = '22px sans-serif';
        
        // Match emoji symbols exactly!
        let logoSymbol = '🛡️';
        if (pow.type === 'magnet') logoSymbol = '🧲';
        if (pow.type === 'slowmo') logoSymbol = '⏱️';
        if (pow.type === 'repair') logoSymbol = '🩹';
        if (pow.type === 'shoot') logoSymbol = '💥';
        if (pow.type === 'bomb') logoSymbol = '💣';
        if (pow.type === 'mine') logoSymbol = '✴️';
        
        ctx.fillText(logoSymbol, 0, 1);
        ctx.restore();

        // Power-up Collision Checks
        if (isPlayingRef.current) {
          const dx = pow.x - shipPos.current.x;
          const dy = pow.y - shipPos.current.y;
          const distance = Math.sqrt(dx * dx + dy * dy);

          if (distance < pow.radius + 18) {
            playSound('powerup');
            
            const earnedMs = getPowerUpDuration(pow.type, 10000); // base: 10s default

            let powerupText = '';

            if (pow.type === 'shield') {
              powerupShield.current = earnedMs;
              powerupText = superPowerupsRef.current.includes('shield')
                ? `SUPER BOUCLIER ${(earnedMs / 1000).toFixed(1)}s`
                : `BOUCLIER ${(earnedMs / 1000).toFixed(1)}s`;
            } else if (pow.type === 'magnet') {
              powerupMagnet.current = earnedMs;
              powerupText = superPowerupsRef.current.includes('magnet')
                ? `AIMANT POWER-UP ${(earnedMs / 1000).toFixed(1)}s`
                : `AIMANT ${(earnedMs / 1000).toFixed(1)}s`;
            } else if (pow.type === 'slowmo') {
              powerupSlowMo.current = earnedMs;
              powerupText = `RALENTI ${(earnedMs / 1000).toFixed(1)}s`;
            } else if (pow.type === 'shoot') {
              powerupShoot.current = earnedMs;
              powerupShootTotalRef.current = earnedMs;
              lastShootTime.current = 0; // Trigger auto fire sequence immediately
              powerupText = superPowerupsRef.current.includes('shoot')
                ? `SUPER LASERS ${(earnedMs / 1000).toFixed(1)}s`
                : `LASERS ${(earnedMs / 1000).toFixed(1)}s`;
            } else if (pow.type === 'repair') {
              if (superPowerupsRef.current.includes('repair')) {
                integrity.current = 100;
                powerupText = 'SOIN COMPLET 100% 🩹';
              } else {
                const heal = getRepairHealPercentage();
                integrity.current = Math.min(100, integrity.current + heal);
                powerupText = `SOIN +${heal} PV`;
              }
            } else if (pow.type === 'bomb') {
              if (bombCooldown.current > 0) {
                bombCooldown.current = 0;
                powerupText = 'BOMBE PRÊTE 💣';
              } else {
                executeBombBlast();
                bombCooldown.current = 0;
                powerupText = 'BOMBE BONUS 💣';
              }
            } else if (pow.type === 'mine') {
              if (mineCooldown.current > 0) {
                mineCooldown.current = 0;
                powerupText = 'MINES PRÊTES ✴️';
              } else {
                executeSpaceMines();
                mineCooldown.current = 0;
                powerupText = 'MINES BONUS ✴️';
              }
            }

            // Spawn text particle
            particles.current.push({
              x: pow.x,
              y: pow.y - 20,
              vx: 0,
              vy: -1.5,
              radius: 0,
              color: pow.color,
              alpha: 1.5, // longer life
              decay: 0.015,
              text: powerupText
            });

            // Explode sparkles
            for (let i = 0; i < 20; i++) {
              particles.current.push({
                x: pow.x,
                y: pow.y,
                vx: Math.random() * 6 - 3,
                vy: Math.random() * 6 - 3,
                radius: Math.random() * 3.5 + 1.2,
                color: pow.color,
                alpha: 1.0,
                decay: Math.random() * 0.04 + 0.03,
              });
            }

            syncHudStats(false);
            return false;
          }
        }

        return pow.y < canvas.height + 30;
      });

      // D. ENEMIES FLEET MOTION, SHOOTING AND COLLISION GATES
      enemies.current = enemies.current.filter((enemy) => {
        const slowCoeff = powerupSlowMo.current > 0 ? getSlowMoCoefficient() : 1.0;
        
        if (enemy.isBoss) {
          // Boss glides down to y = 100 or 130 (for Mega Boss), then paces horizontal path
          const limitY = enemy.isMegaBoss ? 130 : 100;
          if (enemy.y < limitY) {
            enemy.y += enemy.vy * (deltaTime / 12);
          } else {
            enemy.x += enemy.vx * slowCoeff * (deltaTime / 12);
            const sideLimit = enemy.isMegaBoss ? 90 : 45;
            if (enemy.x <= sideLimit || enemy.x >= canvas.width - sideLimit) {
              enemy.vx = -enemy.vx; // Bounce off lateral canvas guards
            }
          }
          
          if (enemy.isMegaBoss) {
            // Mega Boss features custom 15s firing / 5s cooldown cycle pattern!
            const phaseElapsed = timestamp - (enemy.megaPhaseStartTime || timestamp);
            const cycleTime = 20000; // 15s shoot + 5s rest = 20s
            const currentOffset = phaseElapsed % cycleTime;
            const currentlyShooting = currentOffset < 15000;
            enemy.isMegaShooting = currentlyShooting;

            if (isPlayingRef.current && currentlyShooting) {
              const diff = difficultyRef.current;
              const megaFireInterval = diff === 'easy' ? 800 : (diff === 'medium' ? 650 : 450);
              
              if (timestamp - enemy.lastShotTime > megaFireInterval) {
                enemy.lastShotTime = timestamp;
                
                if (diff === 'easy') {
                  // 3 rows of bullet hell (slower)
                  const offsets = [-25, 0, 25];
                  const angles = [-0.65, 0, 0.65];
                  const colors = ['#ec4899', '#fbbf24', '#ec4899'];
                  for (let r = 0; r < 3; r++) {
                    enemyLasers.current.push({
                      id: Math.random().toString(),
                      x: enemy.x + offsets[r],
                      y: enemy.y + 40,
                      vy: 3.2,
                      vx: angles[r],
                      color: colors[r],
                      radius: r === 1 ? 5.5 : 4.5
                    });
                  }
                } else if (diff === 'medium') {
                  // 3 rows of bullet hell (medium velocity)
                  const offsets = [-30, 0, 30];
                  const angles = [-0.75, 0, 0.75];
                  const colors = ['#a855f7', '#fbbf24', '#a855f7'];
                  for (let r = 0; r < 3; r++) {
                    enemyLasers.current.push({
                      id: Math.random().toString(),
                      x: enemy.x + offsets[r],
                      y: enemy.y + 40,
                      vy: 3.8,
                      vx: angles[r],
                      color: colors[r],
                      radius: r === 1 ? 6.0 : 4.5
                    });
                  }
                } else {
                  // 5 rows of bullet hell! (hard)
                  const offsets = [-42, -21, 0, 21, 42];
                  const angles = [-1.1, -0.55, 0, 0.55, 1.1];
                  const colors = ['#a855f7', '#ec4899', '#fbbf24', '#ec4899', '#a855f7'];
                  
                  for (let r = 0; r < 5; r++) {
                    enemyLasers.current.push({
                      id: Math.random().toString(),
                      x: enemy.x + offsets[r],
                      y: enemy.y + 40,
                      vy: 4.5 + (r % 2 === 0 ? 0.35 : 0),
                      vx: angles[r],
                      color: colors[r],
                      radius: r === 2 ? 6.5 : 4.5
                    });
                  }
                }
              }
            }
          } else {
            // Triple spread bullet loop from standard boss
            if (isPlayingRef.current && timestamp - enemy.lastShotTime > enemy.fireInterval) {
              enemy.lastShotTime = timestamp;
              // Spawn 3 red bullets
              enemyLasers.current.push(
                { id: Math.random().toString(), x: enemy.x, y: enemy.y + 20, vy: 4.8, vx: 0, color: '#ef4444', radius: 4 },
                { id: Math.random().toString(), x: enemy.x - 15, y: enemy.y + 15, vy: 4.2, vx: -1.0, color: '#f43f5e', radius: 3.5 },
                { id: Math.random().toString(), x: enemy.x + 15, y: enemy.y + 15, vy: 4.2, vx: 1.0, color: '#f43f5e', radius: 3.5 }
              );
            }
          }
        } else {
          // Normal ships descending with weaving sinus side-motion
          enemy.y += enemy.vy * slowCoeff * (deltaTime / 12);
          enemy.x += Math.sin((timestamp * 0.003) + enemy.waveOffset) * 1.5 * (deltaTime / 12);
          
          // Basic straight shot
          if (isPlayingRef.current && timestamp - enemy.lastShotTime > enemy.fireInterval) {
            enemy.lastShotTime = timestamp;
            enemyLasers.current.push({
              id: Math.random().toString(),
              x: enemy.x,
              y: enemy.y + 12,
              vy: 4.2,
              vx: 0,
              color: '#f43f5e',
              radius: 3
            });
          }
        }

        // Draw Hostile SpaceFury Invaders Rendering
        ctx.save();
        ctx.translate(enemy.x, enemy.y);
        
        if (enemy.isBoss) {
          if (enemy.isMegaBoss) {
            // Draw custom Mega Boss space titan shape!
            ctx.fillStyle = '#0f172a';
            ctx.strokeStyle = '#d946ef'; // neon glowing purple/magenta
            ctx.lineWidth = 4.0;
            ctx.beginPath();
            ctx.moveTo(0, 48); // nose is very pointy
            ctx.lineTo(55, 30);
            ctx.lineTo(75, -10);
            ctx.lineTo(80, -35); // enormous wide wings
            ctx.lineTo(35, -45);
            ctx.lineTo(20, -30);
            ctx.lineTo(0, -20);
            ctx.lineTo(-20, -30);
            ctx.lineTo(-35, -45);
            ctx.lineTo(-80, -35);
            ctx.lineTo(-75, -10);
            ctx.lineTo(-55, 30);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Mega Core flashing shield energy arcs
            ctx.fillStyle = '#d946ef';
            ctx.beginPath();
            ctx.arc(0, 5, 14, 0, Math.PI * 2);
            ctx.fill();
             
            // Core energy charge flickering based on whether it is currently shooting
            if (enemy.isMegaShooting) {
              ctx.fillStyle = '#f43f5e';
              ctx.beginPath();
              ctx.arc(0, 5, 8 + Math.sin(timestamp * 0.05) * 4, 0, Math.PI * 2);
              ctx.fill();
            } else {
              // rest recharge glow (faint blue)
              ctx.fillStyle = '#38bdf8';
              ctx.beginPath();
              ctx.arc(0, 5, 6, 0, Math.PI * 2);
              ctx.fill();
            }

            // Enormous glowing wing engines
            ctx.fillStyle = '#f43f5e';
            ctx.beginPath();
            ctx.arc(-45, -25, 8, 0, Math.PI * 2);
            ctx.arc(45, -25, 8, 0, Math.PI * 2);
            ctx.fill();
          } else {
            // Draw Massive Destroyer Aerospace
            ctx.fillStyle = '#0f172a';
            ctx.strokeStyle = enemy.color;
            ctx.lineWidth = 3.0;
            ctx.beginPath();
            ctx.moveTo(0, 24);
            ctx.lineTo(35, 10);
            ctx.lineTo(40, -15);
            ctx.lineTo(15, -20);
            ctx.lineTo(0, -10);
            ctx.lineTo(-15, -20);
            ctx.lineTo(-40, -15);
            ctx.lineTo(-35, 10);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Engine fiery glow core
            ctx.fillStyle = '#f59e0b';
            ctx.beginPath();
            ctx.arc(-20, -10, 5, 0, Math.PI * 2);
            ctx.arc(20, -10, 5, 0, Math.PI * 2);
            ctx.fill();
          }

          // HP Overlay bar
          ctx.restore();
          ctx.save();
          const hpPct = enemy.hp / enemy.maxHp;
          ctx.fillStyle = 'rgba(0,0,0,0.5)';
          const barWidth = enemy.isMegaBoss ? 120 : 60;
          const barY = enemy.isMegaBoss ? 55 : 36;
          ctx.fillRect(enemy.x - barWidth / 2, enemy.y - barY, barWidth, 6);
          ctx.fillStyle = enemy.isMegaBoss ? '#d946ef' : '#ef4444';
          ctx.fillRect(enemy.x - barWidth / 2, enemy.y - barY, barWidth * hpPct, 6);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 0.5;
          ctx.strokeRect(enemy.x - barWidth / 2, enemy.y - barY, barWidth, 6);
        } else {
          // Draw aggressive tactical fighter
          ctx.fillStyle = '#1e293b';
          ctx.strokeStyle = enemy.color;
          ctx.lineWidth = 2.0;
          ctx.beginPath();
          ctx.moveTo(0, 15);
          ctx.lineTo(16, -2);
          ctx.lineTo(10, -12);
          ctx.lineTo(0, -6);
          ctx.lineTo(-10, -12);
          ctx.lineTo(-16, -2);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          // HP Overlay bar
          ctx.restore();
          ctx.save();
          const hpPct = enemy.hp / enemy.maxHp;
          ctx.fillStyle = 'rgba(0,0,0,0.5)';
          ctx.fillRect(enemy.x - 14, enemy.y - 20, 28, 4);
          ctx.fillStyle = '#f43f5e';
          ctx.fillRect(enemy.x - 14, enemy.y - 20, 28 * hpPct, 4);
        }

        ctx.restore();

        // Check crash boundaries directly with the player (unshielded crash)
        if (isPlayingRef.current) {
          const dx = enemy.x - shipPos.current.x;
          const dy = enemy.y - shipPos.current.y;
          const distance = Math.sqrt(dx * dx + dy * dy);
          const contactRadius = enemy.isMegaBoss ? 90 : (enemy.isBoss ? 45 : 28);

          if (distance < contactRadius) {
            const shipLvl = shipUpgradeLevelRef.current || 0;
            const isTalentShield = activeTalentTimer.current > 0 && shipLvl >= 3;
            const resistanceMult = shipLvl >= 6 ? 0.35 : shipLvl >= 2 ? 0.55 : shipLvl >= 1 ? 0.80 : 1.0;

            if (isTalentShield) {
              playSound('hit');
              for (let i = 0; i < 20; i++) {
                particles.current.push({
                  x: enemy.x,
                  y: enemy.y,
                  vx: Math.random() * 8 - 4,
                  vy: Math.random() * 8 - 4,
                  radius: Math.random() * 4 + 1,
                  color: activeShipRef.current?.color || '#22d3ee',
                  alpha: 1.0,
                  decay: Math.random() * 0.05 + 0.04,
                });
              }
            } else if (powerupShield.current > 0) {
              const hasSuperShield = superPowerupsRef.current.includes('shield');
              if (!hasSuperShield) {
                const loss = getShieldResistanceDurationDecrease();
                powerupShield.current -= loss;
              }
              
              if (powerupShield.current <= 0) {
                powerupShield.current = 0;
                playSound('shield_break');
              } else {
                playSound('hit');
              }
              
              for (let i = 0; i < 20; i++) {
                particles.current.push({
                  x: enemy.x,
                  y: enemy.y,
                  vx: Math.random() * 8 - 4,
                  vy: Math.random() * 8 - 4,
                  radius: Math.random() * 4 + 1,
                  color: '#22d3ee',
                  alpha: 1.0,
                  decay: Math.random() * 0.05 + 0.04,
                });
              }
            } else {
              const baseDmg = enemy.isMegaBoss ? 100 : (enemy.isBoss ? 40 : 20);
              const finalDmg = Math.max(1, Math.floor(baseDmg * resistanceMult));
              integrity.current = Math.max(0, integrity.current - finalDmg);
              playSound('hit');
            }
            
            enemy.hp -= 40; // deal mutual collision damage to invaders as well
            if (enemy.hp <= 0) {
              // burst emerald drops
              const isMega = enemy.isMegaBoss;
              const gemsToSpawn = isMega ? 70 : (enemy.isBoss ? 15 : 3);
              for (let j = 0; j < gemsToSpawn; j++) {
                const isEmerald = isMega || Math.random() < 0.8;
                gems.current.push({
                  id: Math.random().toString(),
                  x: enemy.x + (Math.random() * (isMega ? 100 : 30) - (isMega ? 50 : 15)),
                  y: enemy.y + (Math.random() * (isMega ? 100 : 30) - (isMega ? 50 : 15)),
                  radius: 9,
                  speed: Math.random() * 2.2 + 1.8,
                  type: isEmerald ? 'emerald' : 'ruby',
                  color: isEmerald ? '#10b981' : '#ec4899',
                  value: isEmerald ? 1 : 5
                });
              }
              if (enemy.isBoss) {
                bossActive.current = false;
              }
              syncHudStats(true);
              return false; // delete dead
            }

            if (integrity.current <= 0) {
              isPlayingRef.current = false;
              playSound('gameover');
              onGameOverRef.current(score.current, runGems.current);
            }
            syncHudStats(true);
          }
        }

        // Keep Boss on screen in all cases, basic fighters fall off bottom
        if (enemy.isBoss) {
          return true; // Unbypassable, doesn't fall off
        }
        return enemy.y < canvas.height + 30;
      });

      // E. MOVEMENT OF ENEMY LASERS (BULLETS FIRED AT PLAYER)
      enemyLasers.current = enemyLasers.current.filter((bul) => {
        const slowCoeff = powerupSlowMo.current > 0 ? getSlowMoCoefficient() : 1.0;
        bul.y += bul.vy * slowCoeff * (deltaTime / 12);
        bul.x += (bul.vx || 0) * slowCoeff * (deltaTime / 12);

        // Draw red plasma pulse particles (lightweight circle without shadowBlur)
        ctx.fillStyle = bul.color;
        ctx.beginPath();
        ctx.arc(bul.x, bul.y, bul.radius, 0, Math.PI * 2);
        ctx.fill();

        // Check hit onto player ship
        if (isPlayingRef.current) {
          const dx = bul.x - shipPos.current.x;
          const dy = bul.y - shipPos.current.y;
          const distance = Math.sqrt(dx * dx + dy * dy);

          if (distance < bul.radius + 15) {
            const shipLvl = shipUpgradeLevelRef.current || 0;
            const isTalentShield = activeTalentTimer.current > 0 && shipLvl >= 3;
            const resistanceMult = shipLvl >= 6 ? 0.35 : shipLvl >= 2 ? 0.55 : shipLvl >= 1 ? 0.80 : 1.0;

            if (isTalentShield) {
              playSound('hit');
              for (let i = 0; i < 8; i++) {
                particles.current.push({
                  x: bul.x,
                  y: bul.y,
                  vx: Math.random() * 4 - 2,
                  vy: Math.random() * 4 - 2,
                  radius: Math.random() * 2 + 1,
                  color: activeShipRef.current?.color || '#38bdf8',
                  alpha: 1.0,
                  decay: Math.random() * 0.05 + 0.04,
                });
              }
            } else if (powerupShield.current > 0) {
              // Shield takes impact with absolutely zero structural hull damage!
              const hasSuperShield = superPowerupsRef.current.includes('shield');
              if (!hasSuperShield) {
                const loss = getShieldResistanceDurationDecrease() / 3;
                powerupShield.current -= loss;
              }
              
              if (powerupShield.current <= 0) {
                powerupShield.current = 0;
                playSound('shield_break');
              } else {
                playSound('hit');
              }
              
              // Hit visual effect
              for (let i = 0; i < 8; i++) {
                particles.current.push({
                  x: bul.x,
                  y: bul.y,
                  vx: Math.random() * 4 - 2,
                  vy: Math.random() * 4 - 2,
                  radius: Math.random() * 2 + 1,
                  color: '#38bdf8',
                  alpha: 1.0,
                  decay: Math.random() * 0.05 + 0.04,
                });
              }
            } else {
              const diff = difficultyRef.current;
              const dmgValue = diff === 'easy' ? 6 : (diff === 'medium' ? 8 : 10);
              const finalDmg = Math.max(1, Math.floor(dmgValue * resistanceMult));
              integrity.current = Math.max(0, integrity.current - finalDmg);
              playSound('hit');

              // Flash impact sparks
              for (let s = 0; s < 8; s++) {
                particles.current.push({
                  x: bul.x,
                  y: bul.y,
                  vx: Math.random() * 4 - 2,
                  vy: Math.random() * 4 - 2,
                  radius: Math.random() * 2 + 1,
                  color: '#ef4444',
                  alpha: 1.0,
                  decay: 0.05
                });
              }

              if (integrity.current <= 0) {
                isPlayingRef.current = false;
                playSound('gameover');
                onGameOverRef.current(score.current, runGems.current);
              }
            }
            syncHudStats(true);
            return false;
          }
        }

        return bul.y < canvas.height + 20 && bul.y > -20;
      });

      // F. MOVEMENT OF PLAYER LASERS AND OFFENSE COLLISION ARRAYS
      lasers.current = lasers.current.filter((laser) => {
        laser.y += laser.vy * (deltaTime / 12);
        laser.x += laser.vx * (deltaTime / 12);

        // Draw laser projectiles (fast direct drawing without shadowBlur)
        if (laser.isLightning) {
          ctx.strokeStyle = laser.color;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(laser.x, laser.y + 20);
          ctx.lineTo(laser.x - 6, laser.y);
          ctx.lineTo(laser.x + 6, laser.y - 10);
          ctx.lineTo(laser.x, laser.y - 30);
          ctx.stroke();
        } else {
          ctx.fillStyle = laser.color;
          ctx.fillRect(laser.x - laser.radius / 2, laser.y - 15, laser.radius, 30);
        }

        // 0. Talent lasers intercept and destroy incoming enemy bullets (requires Ship Upgrade Lv4)
        if (laser.isTalent && (shipUpgradeLevelRef.current || 0) >= 4 && enemyLasers.current.length > 0) {
          enemyLasers.current = enemyLasers.current.filter((bul) => {
            const hitBullet = Math.hypot(laser.x - bul.x, laser.y - bul.y) < laser.radius + (bul.radius || 5) + 10;
            if (hitBullet) {
              for (let p = 0; p < 4; p++) {
                particles.current.push({
                  x: bul.x,
                  y: bul.y,
                  vx: Math.random() * 5 - 2.5,
                  vy: Math.random() * 5 - 2.5,
                  radius: 2,
                  color: laser.color,
                  alpha: 0.95,
                  decay: 0.08,
                });
              }
            }
            return !hitBullet;
          });
        }

        // 1. Check hitting hazards
        for (let h = 0; h < hazards.current.length; h++) {
          const haz = hazards.current[h];
          const ldx = laser.x - haz.x;
          const ldy = laser.y - haz.y;
          const dist = Math.sqrt(ldx * ldx + ldy * ldy);

          if (dist < haz.radius + laser.radius + 6) {
            // Impact! (Super Destructor destroys hazards immediately)
            haz.hp = laser.isDestructor ? 0 : haz.hp - laser.damage;
            playSound('collect'); // impact sound

            // Tiny sparkles
            for (let s = 0; s < 6; s++) {
              particles.current.push({
                x: laser.x,
                y: laser.y,
                vx: Math.random() * 5 - 2.5,
                vy: Math.random() * 5 - 2.5,
                radius: Math.random() * 2 + 0.8,
                color: laser.color,
                alpha: 1.0,
                decay: 0.06
              });
            }

            if (haz.hp <= 0) {
              // Destroyed obstacle! Spawn Emerald gemstone!
              score.current += haz.radius * 20;
              
              gems.current.push({
                id: Math.random().toString(),
                x: haz.x,
                y: haz.y,
                radius: 9,
                speed: Math.random() * 1.5 + 2.0,
                type: 'emerald',
                color: '#10b981',
                value: 1
              });

              // Explode debris
              for (let p = 0; p < 12; p++) {
                particles.current.push({
                  x: haz.x,
                  y: haz.y,
                  vx: Math.random() * 6 - 3,
                  vy: Math.random() * 6 - 3,
                  radius: Math.random() * 3.5 + 1.0,
                  color: haz.color,
                  alpha: 1.0,
                  decay: Math.random() * 0.04 + 0.03
                });
              }

              hazards.current.splice(h, 1);
            }

            syncHudStats(false);
            if (laser.isLightning) {
              return true; // piercing!
            }
            return false; // delete laser
          }
        }

        // 2. Check hitting hostile fighters or SpaceFury Destroyer boss
        for (let e = 0; e < enemies.current.length; e++) {
          const en = enemies.current[e];
          const ldx = laser.x - en.x;
          const ldy = laser.y - en.y;
          const dist = Math.sqrt(ldx * ldx + ldy * ldy);
          const limit = en.isMegaBoss ? 80 : (en.isBoss ? 40 : 18);

          if (dist < limit) {
            if (laser.isDestructor) {
              en.hp = en.isBoss ? en.hp - Math.max(laser.damage, 160) : 0;
            } else {
              en.hp -= laser.damage;
            }
            playSound('collect');

            // Hit sparks
            for (let s = 0; s < 10; s++) {
              particles.current.push({
                x: laser.x,
                y: laser.y,
                vx: Math.random() * 6 - 3,
                vy: Math.random() * 4 - 3,
                radius: Math.random() * 2 + 1,
                color: laser.color,
                alpha: 1.0,
                decay: 0.05
              });
            }

            if (en.hp <= 0) {
              // Defeated invader!
              const isMega = en.isMegaBoss;
              score.current += isMega ? 15000 : (en.isBoss ? 2500 : 500);
              const gemsToSpawn = isMega ? 70 : (en.isBoss ? 15 : 3);

              for (let j = 0; j < gemsToSpawn; j++) {
                const isEmerald = isMega || Math.random() < 0.8;
                gems.current.push({
                  id: Math.random().toString(),
                  x: en.x + (Math.random() * (isMega ? 120 : 40) - (isMega ? 60 : 20)),
                  y: en.y + (Math.random() * (isMega ? 120 : 40) - (isMega ? 60 : 20)),
                  radius: 9,
                  speed: Math.random() * 2.2 + 1.8,
                  type: isEmerald ? 'emerald' : 'ruby',
                  color: isEmerald ? '#10b981' : '#ec4899',
                  value: isEmerald ? 1 : 5
                });
              }

              // Large explosion fireworks
              const partCount = isMega ? 90 : 30;
              for (let p = 0; p < partCount; p++) {
                particles.current.push({
                  x: en.x,
                  y: en.y,
                  vx: Math.random() * (isMega ? 18 : 12) - (isMega ? 9 : 6),
                  vy: Math.random() * (isMega ? 18 : 12) - (isMega ? 9 : 6),
                  radius: Math.random() * (isMega ? 6.5 : 4) + 1.2,
                  color: isMega ? (Math.random() < 0.5 ? '#d946ef' : '#eab308') : en.color,
                  alpha: 1.0,
                  decay: Math.random() * 0.04 + 0.02
                });
              }

              if (en.isBoss) {
                bossActive.current = false;
              }

              enemies.current.splice(e, 1);
            }

            syncHudStats(false);
            if (laser.isLightning) {
              return true; // piercing!
            }
            return false;
          }
        }

        return laser.y > -40;
      });

      // F2. MOVEMENT, RENDERING & DETONATION OF SPACE MINES (Explode on non-player impact)
      spaceMines.current = spaceMines.current.filter((mine) => {
        mine.life -= deltaTime;
        if (mine.life <= 0) return false;

        mine.vx *= 0.965;
        mine.vy *= 0.965;
        mine.x += mine.vx * (deltaTime / 12);
        mine.y += mine.vy * (deltaTime / 12) - 0.15 * (deltaTime / 12);
        mine.spin += 0.06 * (deltaTime / 12);

        // Bounce gently off side walls
        if (mine.x < 16) {
          mine.x = 16;
          mine.vx = Math.abs(mine.vx);
        } else if (mine.x > canvas.width - 16) {
          mine.x = canvas.width - 16;
          mine.vx = -Math.abs(mine.vx);
        }

        // Draw spiked space mine
        ctx.save();
        ctx.translate(mine.x, mine.y);
        ctx.rotate(mine.spin);
        ctx.strokeStyle = mine.color;
        ctx.fillStyle = '#1e293b';
        ctx.lineWidth = 1.8;

        for (let sp = 0; sp < 6; sp++) {
          const a = (sp / 6) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * (mine.radius + 4), Math.sin(a) * (mine.radius + 4));
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(0, 0, mine.radius * 0.75, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(0, 0, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // Check collision with non-player bodies (hazards or enemies)
        let detonated = false;
        for (let h = 0; h < hazards.current.length; h++) {
          const haz = hazards.current[h];
          const d = Math.hypot(mine.x - haz.x, mine.y - haz.y);
          if (d < mine.radius + haz.radius + 10) {
            detonated = true;
            break;
          }
        }
        if (!detonated) {
          for (let e = 0; e < enemies.current.length; e++) {
            const en = enemies.current[e];
            const limit = en.isMegaBoss ? 80 : (en.isBoss ? 42 : 22);
            const d = Math.hypot(mine.x - en.x, mine.y - en.y);
            if (d < mine.radius + limit) {
              detonated = true;
              break;
            }
          }
        }

        if (detonated) {
          playSound('shield_break');
          const mineDmgLvl = upgradesRef.current?.mine?.damage || 1;
          const hasSuperMine = superPowerupsRef.current.includes('mine');
          const blastRadius = hasSuperMine ? 165 : 62;
          const blastDamage = (95 + (mineDmgLvl - 1) * 70) * (hasSuperMine ? 2.5 : 1);

          bombWaves.current.push({
            x: mine.x,
            y: mine.y,
            radius: 8,
            maxRadius: blastRadius,
            alpha: 0.95,
            color: hasSuperMine ? '#fb923c' : '#facc15',
          });

          const minePartCount = hasSuperMine ? 36 : 20;
          for (let p = 0; p < minePartCount; p++) {
            particles.current.push({
              x: mine.x,
              y: mine.y,
              vx: Math.random() * (hasSuperMine ? 13 : 9) - (hasSuperMine ? 6.5 : 4.5),
              vy: Math.random() * (hasSuperMine ? 13 : 9) - (hasSuperMine ? 6.5 : 4.5),
              radius: Math.random() * (hasSuperMine ? 4.5 : 3.5) + 1.2,
              color: Math.random() < 0.5 ? '#facc15' : '#fb923c',
              alpha: 1.0,
              decay: 0.04,
            });
          }

          hazards.current = hazards.current.filter((haz) => {
            if (Math.hypot(mine.x - haz.x, mine.y - haz.y) <= blastRadius + haz.radius) {
              haz.hp -= blastDamage;
              if (haz.hp <= 0) {
                score.current += Math.round(haz.radius * 20);
                gems.current.push({
                  id: Math.random().toString(),
                  x: haz.x,
                  y: haz.y,
                  radius: 9,
                  speed: Math.random() * 1.5 + 2.0,
                  type: 'emerald',
                  color: '#10b981',
                  value: 1,
                });
                return false;
              }
            }
            return true;
          });

          enemies.current = enemies.current.filter((en) => {
            const limit = en.isMegaBoss ? 75 : (en.isBoss ? 38 : 20);
            if (Math.hypot(mine.x - en.x, mine.y - en.y) <= blastRadius + limit) {
              en.hp -= blastDamage;
              if (en.hp <= 0) {
                const isMega = en.isMegaBoss;
                score.current += isMega ? 15000 : (en.isBoss ? 2500 : 500);
                const gemsToSpawn = isMega ? 70 : (en.isBoss ? 15 : 3);
                for (let j = 0; j < gemsToSpawn; j++) {
                  gems.current.push({
                    id: Math.random().toString(),
                    x: en.x + (Math.random() * 30 - 15),
                    y: en.y + (Math.random() * 30 - 15),
                    radius: 9,
                    speed: Math.random() * 2.0 + 1.8,
                    type: 'emerald',
                    color: '#10b981',
                    value: 1,
                  });
                }
                if (en.isBoss) bossActive.current = false;
                return false;
              }
            }
            return true;
          });

          syncHudStats(false);
          return false;
        }

        return mine.y > -40 && mine.y < canvas.height + 40;
      });

      // F3. RENDER BOMB & MINE SHOCKWAVES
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

      // G. DRAW MAGNETIC FIELDS & ATMOSPHERIC ARCS ON SHIP
      if (isPlayingRef.current) {
        if (powerupMagnet.current > 0) {
          ctx.strokeStyle = 'rgba(245, 158, 11, 0.25)';
          ctx.lineWidth = 1.0;
          const mRadius = getMagnetRadius();

          const pulseRadius = mRadius - ((timestamp % 1000) / 1000) * (mRadius * 0.6);
          ctx.beginPath();
          ctx.arc(shipPos.current.x, shipPos.current.y, pulseRadius, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = 'rgba(245, 158, 11, 0.02)';
          ctx.beginPath();
          ctx.arc(shipPos.current.x, shipPos.current.y, mRadius, 0, Math.PI * 2);
          ctx.fill();
        }

        // SlowMo screen border frame indicator
        if (powerupSlowMo.current > 0) {
          ctx.strokeStyle = 'rgba(168, 85, 247, 0.18)';
          ctx.lineWidth = 4;
          ctx.strokeRect(2, 2, canvas.width - 4, canvas.height - 4);
          
          ctx.fillStyle = 'rgba(168, 85, 247, 0.025)';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
        }
      }

      // H. DRAW SPACESHIP ORNAMENTATION
      if (isPlayingRef.current) {
        ctx.save();
        ctx.translate(shipPos.current.x, shipPos.current.y);
        
        const deltaVelX = targetPos.current.x - shipPos.current.x;
        const tiltAngle = Math.max(-0.45, Math.min(0.45, deltaVelX * 0.009));
        ctx.rotate(tiltAngle);
        
        // Render exhaust flame
        ctx.fillStyle = '#f97316';
        ctx.beginPath();
        ctx.moveTo(-6, 8);
        ctx.lineTo(0, 22);
        ctx.lineTo(6, 8);
        ctx.closePath();
        ctx.fill();

        // Unique Ship visuals based on current colors
        ctx.strokeStyle = activeShipRef.current.color;
        ctx.fillStyle = '#0b0f19';
        ctx.lineWidth = 3.0;

        ctx.beginPath();
        ctx.moveTo(0, -22);          // Nose
        ctx.lineTo(16, 8);           // Right Wing tips
        ctx.lineTo(5, 8);            
        ctx.lineTo(0, 4);            // Inner stabilizer
        ctx.lineTo(-5, 8);           
        ctx.lineTo(-16, 8);          // Left Wing tips
        ctx.closePath();
        ctx.fill();
        ctx.stroke();

        // Sleek Pilot Cockpit glass
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.moveTo(0, -14);
        ctx.lineTo(4, -3);
        ctx.lineTo(0, 2);
        ctx.lineTo(-4, -3);
        ctx.closePath();
        ctx.fill();

        ctx.restore();

        // Render solid powerup shield bubble if shield is active
        if (powerupShield.current > 0) {
          const isSuperShieldActive = superPowerupsRef.current.includes('shield');
          ctx.save();
          ctx.translate(shipPos.current.x, shipPos.current.y);
          ctx.strokeStyle = isSuperShieldActive ? '#fbbf24' : '#22d3ee';
          ctx.lineWidth = isSuperShieldActive ? 3.0 : 2.4;
          
          ctx.beginPath();
          ctx.arc(0, 0, 27, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = isSuperShieldActive ? 'rgba(251, 191, 36, 0.14)' : 'rgba(34, 211, 238, 0.12)';
          ctx.fill();

          if (isSuperShieldActive) {
            ctx.strokeStyle = '#22d3ee';
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(0, 0, 31, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.restore();
        }

        // Render continuous special talent halo / crackling power-fields around the ship
        if (activeTalentTimer.current > 0) {
          const hasTalentShield = (shipUpgradeLevelRef.current || 0) >= 3;
          ctx.save();
          ctx.translate(shipPos.current.x, shipPos.current.y);
          ctx.strokeStyle = activeShipRef.current.color;
          ctx.lineWidth = (hasTalentShield ? 3.2 : 2.0) + Math.sin(timestamp * 0.02) * 0.8;
          
          ctx.beginPath();
          ctx.arc(0, 0, hasTalentShield ? 33 : 31, 0, Math.PI * 2);
          ctx.stroke();

          if (hasTalentShield) {
            ctx.globalAlpha = 0.16;
            ctx.fillStyle = activeShipRef.current.color;
            ctx.fill();
            ctx.globalAlpha = 1;

            ctx.save();
            ctx.rotate(timestamp * 0.004);
            ctx.setLineDash([10, 8]);
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.arc(0, 0, 38, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
          }

          // draw electric crackles
          ctx.beginPath();
          ctx.lineWidth = 1.0;
          for (let c = 0; c < 6; c++) {
            const rot = (c / 6) * Math.PI * 2 + (timestamp * 0.003);
            const r1 = 28 + Math.sin(timestamp * 0.01 + c) * 3;
            const r2 = 36 + Math.cos(timestamp * 0.015 + c) * 3;
            ctx.moveTo(Math.cos(rot) * r1, Math.sin(rot) * r1);
            ctx.lineTo(Math.cos(rot + 0.2) * r2, Math.sin(rot + 0.2) * r2);
          }
          ctx.stroke();
          ctx.restore();
        }
      }

      // I. FX PARTICLES PHYSICS (capped at 120 max for ultra-high FPS)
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

      // J. RENDERING HUD WARNING AND TALENT GAUGE BUTTONS
      if (isPlayingRef.current) {
        
        // 1. Alerting Text Warning banner (Scanning alarm overlay)
        if (enemyWarningTimer.current > 0) {
          ctx.save();
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          
          // Heavy red scan bars
          ctx.fillStyle = 'rgba(239, 68, 68, 0.1)';
          ctx.fillRect(0, canvas.height * 0.25, canvas.width, 45);
          
          ctx.font = 'black 14px "Orbitron", sans-serif';
          ctx.fillStyle = '#ef4444';
          ctx.fillText(enemyWarningText.current, canvas.width / 2, canvas.height * 0.28);
          ctx.restore();
        }

        // 2. Boss persistent visual top health HUD
        if (bossActive.current) {
          const bossShip = enemies.current.find(e => e.isBoss);
          if (bossShip) {
            ctx.save();
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            
            // Background box
            ctx.fillStyle = 'rgba(2, 6, 23, 0.82)';
            ctx.strokeStyle = '#ef4444';
            ctx.lineWidth = 1.2;
            ctx.fillRect(canvas.width * 0.1, 40, canvas.width * 0.8, 22);
            ctx.strokeRect(canvas.width * 0.1, 40, canvas.width * 0.8, 22);
            
            // Progress bar
            const pct = Math.max(0, bossShip.hp / bossShip.maxHp);
            ctx.fillStyle = '#ef4444';
            ctx.fillRect(canvas.width * 0.12, 43, (canvas.width * 0.76) * pct, 16);
            
            // Text values overlay
            ctx.font = '9px "Orbitron", sans-serif';
            ctx.fillStyle = '#ffffff';
            ctx.fillText(`BOSS INTERCEPTOR : ${Math.ceil(pct * 100)}%`, canvas.width / 2, 51);
            
            ctx.restore();
          }
        }

        // 3. SPECIAL TALENT CONTROLLER CIRCLE (Bottom Right HUD element)
        ctx.save();
        const btnX = canvas.width - 70;
        const btnY = canvas.height - 85;
        const btnRadius = 40;
        
        ctx.translate(btnX, btnY);
        
        // Back glow
        ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
        ctx.beginPath();
        ctx.arc(0, 0, btnRadius, 0, Math.PI * 2);
        ctx.fill();
        
        // Spinning or static progress dial borders
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
        ctx.lineWidth = 4.0;
        ctx.beginPath();
        ctx.arc(0, 0, btnRadius, 0, Math.PI * 2);
        ctx.stroke();

        const activeColor = activeShipRef.current.color;
        ctx.strokeStyle = activeColor;
        ctx.lineWidth = 4.5;
        
        ctx.beginPath();
        const maxTalentDuration = (shipUpgradeLevelRef.current || 0) >= 5 ? 30000 : 20000;
        const progressPct = activeTalentTimer.current > 0 
          ? (activeTalentTimer.current / maxTalentDuration) 
          : (talentCharge.current / 100);
        const progressRad = progressPct * Math.PI * 2;
        ctx.arc(0, 0, btnRadius, -Math.PI / 2, progressRad - Math.PI / 2);
        ctx.stroke();

        // Flash text if it stands fully ready or active
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        
        if (activeTalentTimer.current > 0) {
          ctx.font = 'bold 11px "Orbitron", sans-serif';
          ctx.fillStyle = '#ffffff';
          ctx.fillText('ACTIF', 0, -6);
          
          ctx.font = 'black 14px "Orbitron", sans-serif';
          ctx.fillStyle = activeColor;
          ctx.fillText(`${Math.ceil(activeTalentTimer.current / 1000)}s`, 0, 8);
        } else if (talentCharge.current >= 100) {
          ctx.font = 'bold 22px "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
          ctx.fillText('⚡', 0, -2);
          
          // Small sub text ready signal
          ctx.font = 'bold 10px "Orbitron", sans-serif';
          ctx.fillStyle = activeColor;
          ctx.fillText('PRÊT', 0, 16);
        } else {
          ctx.font = '10px "Orbitron", sans-serif';
          ctx.fillStyle = '#94a3b8';
          ctx.fillText(`ULT`, 0, -4);
          ctx.font = 'bold 14px "Orbitron", sans-serif';
          ctx.fillStyle = '#ffffff';
          ctx.fillText(`${Math.floor(talentCharge.current)}%`, 0, 8);
        }

        ctx.restore();

        // 4. SPACE MINES LAUNCH CIRCLE (Bottom Left HUD element when unlocked - 15s manual recharge)
        if (unlockedPowerupsRef.current.includes('mine')) {
          ctx.save();
          const mineX = 70;
          const mineY = canvas.height - 85;
          const mineRadius = 34;

          ctx.translate(mineX, mineY);

          ctx.fillStyle = 'rgba(15, 23, 42, 0.82)';
          ctx.beginPath();
          ctx.arc(0, 0, mineRadius, 0, Math.PI * 2);
          ctx.fill();

          ctx.strokeStyle = 'rgba(255, 255, 255, 0.15)';
          ctx.lineWidth = 3.5;
          ctx.beginPath();
          ctx.arc(0, 0, mineRadius, 0, Math.PI * 2);
          ctx.stroke();

          const minePct = mineCooldown.current <= 0 ? 1 : (1 - mineCooldown.current / 15000);
          ctx.strokeStyle = '#facc15';
          ctx.lineWidth = 4;
          ctx.beginPath();
          ctx.arc(0, 0, mineRadius, -Math.PI / 2, minePct * Math.PI * 2 - Math.PI / 2);
          ctx.stroke();

          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          if (mineCooldown.current <= 0) {
            ctx.font = 'bold 18px "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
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

        // 5. BOMBE STATUS INDICATOR (Manual-only 10s recharge when unlocked)
        if (unlockedPowerupsRef.current.includes('bomb')) {
          ctx.save();
          const bx = 76;
          const by = unlockedPowerupsRef.current.includes('mine') ? canvas.height - 134 : canvas.height - 85;
          const isReady = bombCooldown.current <= 0;
          const manSec = Math.ceil(bombCooldown.current / 1000);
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
          ctx.fillText(
            isReady ? '💣 BOMBE PRÊTE' : `💣 ${manSec}s`,
            bx,
            by
          );
          ctx.restore();
        }
      }

      animId = requestAnimationFrame(loop);
    };

    animId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(animId);
    };
  }, []);

  return (
    <div className="absolute inset-0 z-0">
      <canvas
        ref={canvasRef}
        className="w-full h-full block bg-[#060613] touch-none cursor-crosshair"
        id="game-canvas"
      />
    </div>
  );
};
