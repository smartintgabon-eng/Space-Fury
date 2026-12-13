/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef } from 'react';
import { Star, Hazard, Gem, PowerUp, Particle, Ship, UpgradesState, PowerUpType, GameMode } from '../types';
import { playSound } from '../utils/audio';
import { getGemSpawnIntervalMs } from '../utils/gameCombat';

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
  isOrangeGiantBoss?: boolean;
  megaPhaseStartTime?: number;
  isMegaShooting?: boolean;
  laneIndex?: number;
  lastSpecialOrdnanceTime?: number;
  isKamikaze?: boolean;
  kamikazeState?: 'descending' | 'locking' | 'charging';
  kamikazeLockTime?: number;
  kamikazeTargetX?: number;
  kamikazeTargetY?: number;
}

type EnemyWeaponKind = 'standard' | 'warhead' | 'destructor_laser' | 'torpedo' | 'shrapnel';

interface EnemyLaser {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  radius: number;
  kind?: EnemyWeaponKind;
}

interface EnemyMine {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  spin: number;
}

interface EmpZone {
  id: string;
  x: number;
  y: number;
  vy: number;
  radius: number;
  life: number;
  maxLife: number;
  pulsePhase: number;
}

interface GameCanvasProps {
  isPlaying: boolean;
  activeShip: Ship;
  upgrades: UpgradesState;
  unlockedPowerups?: PowerUpType[];
  superPowerups?: PowerUpType[];
  shipUpgradeLevel?: number;
  gameMode?: GameMode;
  onGameOver: (score: number, gems: number) => void;
  onUpdateStats: (score: number, gems: number, integrity: number) => void;
  onPowerUpStatus: (powerUp: string, duration: number) => void;
  onWaveChange?: (wave: number) => void;
  difficulty?: 'easy' | 'medium' | 'hard';
}

export const GameCanvas: React.FC<GameCanvasProps> = ({
  isPlaying,
  activeShip,
  upgrades,
  unlockedPowerups = ['shield'],
  superPowerups = [],
  shipUpgradeLevel = 0,
  gameMode = 'infinite',
  onGameOver,
  onUpdateStats,
  onPowerUpStatus,
  onWaveChange,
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
  const gameModeRef = useRef<GameMode>(gameMode);
  const onGameOverRef = useRef(onGameOver);
  const onUpdateStatsRef = useRef(onUpdateStats);
  const onPowerUpStatusRef = useRef(onPowerUpStatus);
  const onWaveChangeRef = useRef(onWaveChange);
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
  const enemyMines = useRef<EnemyMine[]>([]);
  const empZones = useRef<EmpZone[]>([]);
  const lastRaidSpecialTime = useRef(0);
  const lastRaidMeteorShowerTime = useRef(0);
  const lastRaidEmpSpawnTime = useRef(0);
  const lastRaidKamikazeFlankTime = useRef(0);
  const lastClassicKamikazeTime = useRef(0);
  const lastClassicBossMineTime = useRef(0);
  const empDamageAccumRef = useRef(0);
  const isEmpJammedRef = useRef(false);
  const classicCyclePhaseRef = useRef<'escalation' | 'climax_hold' | 'quiet_pause'>('escalation');
  const classicQuietTimerRef = useRef(0);
  const classicMediumBossCountRef = useRef(0);
  const classicCycleStageTimeRef = useRef(0);
  const lastClassicMediumBossTime = useRef(0);
  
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
  const nextMegaraidScore = useRef(13300);
  const lastMegaRaidTime = useRef(0);
  const nextRandomMegaRaidTime = useRef((45000 + Math.random() * 45000) / 0.75);
  
  // Active power-up duration tickers (milliseconds remaining)
  const powerupShield = useRef(0);
  const powerupShieldTotalRef = useRef(0);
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

  // RAID MODE WAVE TRACKING
  const raidWaveRef = useRef(1);
  const raidWaveSpawnedRef = useRef(false);
  const raidWaveDelayRef = useRef(1200);

  // Sync state changes with current tickers
  useEffect(() => {
    isPlayingRef.current = isPlaying;
    if (isPlaying) {
      integrity.current = 100;
      score.current = 0;
      runGems.current = 0;
      powerupShield.current = 0;
      powerupShieldTotalRef.current = 0;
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
      enemyMines.current = [];
      empZones.current = [];
      lastRaidSpecialTime.current = 0;
      lastRaidMeteorShowerTime.current = 0;
      lastRaidEmpSpawnTime.current = 0;
      lastRaidKamikazeFlankTime.current = 0;
      lastClassicKamikazeTime.current = 0;
      lastClassicBossMineTime.current = 0;
      empDamageAccumRef.current = 0;
      isEmpJammedRef.current = false;
      classicCyclePhaseRef.current = 'escalation';
      classicQuietTimerRef.current = 0;
      classicMediumBossCountRef.current = 0;
      classicCycleStageTimeRef.current = 0;
      lastClassicMediumBossTime.current = 0;
      
      gameTimer.current = 0;
      lastSpawnTime.current = 0;
      lastGemSpawnTime.current = 0;
      upgradesRef.current = upgrades;
      unlockedPowerupsRef.current = unlockedPowerups;
      superPowerupsRef.current = superPowerups;
      shipUpgradeLevelRef.current = shipUpgradeLevel;
      gameModeRef.current = gameMode;
      const raidPowerupInitMult = gameMode === 'raid' ? 1.8 : 1.0;
      const powerupTypes: (keyof UpgradesState)[] = ['shield', 'magnet', 'slowmo', 'repair', 'shoot', 'bomb', 'mine'];
      powerupTypes.forEach((t, idx) => {
        const lvl = upgrades?.[t]?.spawn || 1;
        let baseWait = 8000 + Math.random() * 24000 + idx * 1000;
        if (lvl >= 5) {
          baseWait = 1500 + Math.random() * 2500 + idx * 300;
        } else if (lvl === 4) {
          baseWait = 3000 + Math.random() * 4000 + idx * 400;
        } else if (lvl === 3) {
          baseWait = 4500 + Math.random() * 7500 + idx * 600;
        } else if (lvl === 2) {
          baseWait = 6000 + Math.random() * 14000 + idx * 800;
        }
        const shootRarityMult = t === 'shoot' ? 1 / 0.45 : 1.0;
        const classicRepairMult =
          gameMode !== 'raid' && t === 'repair' && superPowerups.includes('repair')
            ? 1 / 0.70
            : 1.0;
        powerupSpawnCountdowns.current[t] = baseWait * raidPowerupInitMult * shootRarityMult * classicRepairMult;
      });
      lastShootTime.current = 0;
      lastEnemyFleetTime.current = 0;
      
      activeTalentTimer.current = 0;
      lastTalentShootTime.current = 0;
      
      talentCharge.current = 0;
      enemyWarningTimer.current = 0;
      enemyWarningText.current = "";
      bossActive.current = false;
      raidWaveRef.current = 1;
      raidWaveSpawnedRef.current = false;
      raidWaveDelayRef.current = 1200;
      nextMegaraidScore.current = 13300;
      lastMegaRaidTime.current = 0;
      nextRandomMegaRaidTime.current = (45000 + Math.random() * 45000) / 0.75;
      
      onWaveChangeRef.current?.(1);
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
    gameModeRef.current = gameMode;
  }, [gameMode]);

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
    onWaveChangeRef.current = onWaveChange;
  }, [onWaveChange]);

  useEffect(() => {
    difficultyRef.current = difficulty;
  }, [difficulty]);

  // Dynamic multipliers based on SpaceFury workshop levels (identical across Classic and Raid)
  const getPowerUpDuration = (type: keyof UpgradesState, baseMs: number) => {
    const lvl = upgradesRef.current[type]?.duration || 1;
    return baseMs + (lvl - 1) * 1600;
  };

  const isSuperShieldInvulnerable = () =>
    powerupShield.current > 0 &&
    superPowerupsRef.current.includes('shield') &&
    powerupShieldTotalRef.current > 0 &&
    powerupShield.current > powerupShieldTotalRef.current * 0.25;

  const getShieldResistanceDurationDecrease = () => {
    // Pénalité uniforme de 1 seconde par gros dégât dans les 2 modes
    return 1000;
  };

  const getMagnetRadius = () => {
    const lvl = upgradesRef.current.magnet?.power || 1;
    return 130 + (lvl - 1) * 35;
  };

  const getSlowMoCoefficient = () => {
    const lvl = upgradesRef.current.slowmo?.power || 1;
    return Math.max(0.18, 0.38 - (lvl - 1) * 0.05);
  };

  const getRepairHealPercentage = () => {
    const lvl = upgradesRef.current.repair?.power || 1;
    return 20 + (lvl - 1) * 5;
  };

  const getShootInterval = () => {
    const lvl = upgradesRef.current.shoot?.power || 1;
    const classicInterval = Math.max(160, 380 - (lvl - 1) * 55);
    return isEmpJammedRef.current ? Math.round(classicInterval * 1.65) : classicInterval;
  };

  const getShootDamage = () => {
    const lvl = upgradesRef.current.shoot?.power || 1;
    return 25 + (lvl - 1) * 6;
  };

  // Independent spawn interval in ms per power-up based on its Atelier "Apparition" level (1..5)
  // In Raid mode, power-ups appear half as often (2x interval)
  const getNextPowerupInterval = (type: keyof UpgradesState): number => {
    const lvl = upgradesRef.current?.[type]?.spawn || 1;
    let baseInterval: number;
    switch (lvl) {
      case 1: baseInterval = 32000 + Math.random() * 8000; break; // 32s - 40s
      case 2: baseInterval = 20000 + Math.random() * 6000; break; // 20s - 26s
      case 3: baseInterval = 12000 + Math.random() * 4000; break; // 12s - 16s
      case 4: baseInterval = 6500 + Math.random() * 2500; break;  // 6.5s - 9s
      case 5: baseInterval = 3000 + Math.random() * 2000; break;  // 3s - 5s
      default: baseInterval = 32000 + Math.random() * 8000; break;
    }
    const shootRarityMult = type === 'shoot' ? 1 / 0.45 : 1.0;
    if (gameModeRef.current === 'raid') {
      return baseInterval * 2.0 * shootRarityMult;
    }
    if (type === 'repair' && superPowerupsRef.current.includes('repair')) {
      return baseInterval / 0.70;
    }
    return baseInterval * shootRarityMult;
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

  // Shared safe defeat loot & explosion handler across all weapon kill paths
  const spawnEnemyDefeatLoot = (en: Enemy, emitExplosionParticles = true) => {
    if (en.isOrangeGiantBoss) {
      score.current += 35000;
      // 30 pre-bundled high-value emerald clusters (15 x6 + 15 x5 = 165 emeralds) to avoid lag/glitches
      for (let j = 0; j < 30; j++) {
        const bundleValue = j % 2 === 0 ? 6 : 5;
        gems.current.push({
          id: `orange_gem_${Math.random().toString(36).slice(2)}_${j}`,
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
        text: '+35 000 PTS • PLUIE D\'ÉMERAUDES !',
      });
      if (emitExplosionParticles) {
        for (let p = 0; p < 100; p++) {
          particles.current.push({
            x: en.x + (Math.random() * 40 - 20),
            y: en.y + (Math.random() * 30 - 15),
            vx: Math.random() * 20 - 10,
            vy: Math.random() * 20 - 10,
            radius: Math.random() * 7 + 1.5,
            color: p % 3 === 0 ? '#facc15' : (p % 2 === 0 ? '#f97316' : '#fb923c'),
            alpha: 1.0,
            decay: Math.random() * 0.035 + 0.018,
          });
        }
      }
      return;
    }

    if (en.isMegaBoss) {
      score.current += 15000;
      // 20 pre-bundled emerald clusters (10 x4 + 10 x3 = 70 emeralds)
      for (let j = 0; j < 20; j++) {
        const bundleValue = j % 2 === 0 ? 4 : 3;
        gems.current.push({
          id: `mega_gem_${Math.random().toString(36).slice(2)}_${j}`,
          x: en.x + (Math.random() * 120 - 60),
          y: en.y + (Math.random() * 110 - 55),
          radius: 13,
          speed: Math.random() * 2.0 + 1.6,
          type: 'emerald',
          color: '#34d399',
          value: bundleValue,
        });
      }
      if (emitExplosionParticles) {
        for (let p = 0; p < 85; p++) {
          particles.current.push({
            x: en.x,
            y: en.y,
            vx: Math.random() * 18 - 9,
            vy: Math.random() * 18 - 9,
            radius: Math.random() * 6.5 + 1.2,
            color: Math.random() < 0.5 ? '#d946ef' : '#eab308',
            alpha: 1.0,
            decay: Math.random() * 0.04 + 0.02,
          });
        }
      }
      return;
    }

    if (en.isBoss) {
      score.current += 2500;
      for (let j = 0; j < 15; j++) {
        const isEmerald = Math.random() < 0.8;
        gems.current.push({
          id: Math.random().toString(),
          x: en.x + (Math.random() * 44 - 22),
          y: en.y + (Math.random() * 44 - 22),
          radius: 9,
          speed: Math.random() * 2.2 + 1.8,
          type: isEmerald ? 'emerald' : 'ruby',
          color: isEmerald ? '#10b981' : '#ec4899',
          value: isEmerald ? 1 : 5,
        });
      }
      if (emitExplosionParticles) {
        for (let p = 0; p < 30; p++) {
          particles.current.push({
            x: en.x,
            y: en.y,
            vx: Math.random() * 12 - 6,
            vy: Math.random() * 12 - 6,
            radius: Math.random() * 4 + 1.2,
            color: en.color,
            alpha: 1.0,
            decay: Math.random() * 0.04 + 0.02,
          });
        }
      }
      return;
    }

    // Standard fighter defeat
    score.current += 500;
    for (let j = 0; j < 3; j++) {
      const isEmerald = Math.random() < 0.8;
      gems.current.push({
        id: Math.random().toString(),
        x: en.x + (Math.random() * 32 - 16),
        y: en.y + (Math.random() * 32 - 16),
        radius: 9,
        speed: Math.random() * 2.2 + 1.8,
        type: isEmerald ? 'emerald' : 'ruby',
        color: isEmerald ? '#10b981' : '#ec4899',
        value: isEmerald ? 1 : 5,
      });
    }
    if (emitExplosionParticles) {
      for (let p = 0; p < 22; p++) {
        particles.current.push({
          x: en.x,
          y: en.y,
          vx: Math.random() * 10 - 5,
          vy: Math.random() * 10 - 5,
          radius: Math.random() * 3.8 + 1.2,
          color: en.color,
          alpha: 1.0,
          decay: Math.random() * 0.04 + 0.02,
        });
      }
    }
  };

  // Compute Giant Orange Boss HP so continuous Talent fire eliminates it in ~10s
  const getOrangeGiantBossHp = () => {
    const shipId = activeShipRef.current?.id;
    const superDmg = 250;
    const fDelay = shipId === 'orion-jet' ? 95 : 140;
    let dmgPerBurst = superDmg;
    switch (shipId) {
      case 'neon-cyan': dmgPerBurst = superDmg * 1.8; break;
      case 'neon-pink': dmgPerBurst = superDmg * 2.0; break;
      case 'neon-gold': dmgPerBurst = superDmg * 3.2; break;
      case 'pinkie-jet': dmgPerBurst = superDmg * 3.1; break;
      case 'phoenix-vert': dmgPerBurst = superDmg * 4.2; break;
      case 'eclair-diamant': dmgPerBurst = superDmg * 4.0; break;
      case 'orion-jet': dmgPerBurst = superDmg * 3.1; break;
      case 'faucon-4': dmgPerBurst = superDmg * 4.8; break;
      case 'split-fire': dmgPerBurst = superDmg * 4.0; break;
      case 'fire-light': dmgPerBurst = superDmg * 5.6; break;
      default: dmgPerBurst = superDmg; break;
    }
    const talentDps = dmgPerBurst * (1000 / fDelay);
    return Math.round(talentDps * 10);
  };

  // Spawn 2 Giant Orange Bosses at the climax of Classic cycle and halt further spawns until cleared
  const triggerClassicTwoOrangeGiants = (timestamp: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const diff = difficultyRef.current;
    const orangeHp = getOrangeGiantBossHp();

    classicCyclePhaseRef.current = 'climax_hold';
    bossActive.current = true;
    enemyWarningText.current = '🔥 ALERTE ROUGE : 2 BOSS GÉANTS ORANGE — PLUS DE RENFORTS !';
    enemyWarningTimer.current = 5500;
    playSound('shield_break');
    setTimeout(() => { playSound('shield_break'); }, 350);
    setTimeout(() => { playSound('shield_break'); }, 700);

    for (let g = 0; g < 2; g++) {
      const startX = g === 0 ? canvas.width * 0.30 : canvas.width * 0.70;
      enemies.current.push({
        id: `classic_orange_giant_${timestamp}_${g}`,
        x: startX,
        y: -180 - g * 90,
        width: 186,
        height: 116,
        vx: (g === 0 ? 1 : -1) * (diff === 'easy' ? 0.75 : (diff === 'medium' ? 0.90 : 1.05)),
        vy: diff === 'easy' ? 0.44 : (diff === 'medium' ? 0.50 : 0.56),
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

  // Trigger continuous firing pattern generator for the active ship's special active mode
  const triggerMegaRaidEvent = (timestamp: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const diff = difficultyRef.current;
    const isOrangeGiant = Math.random() < 0.25; // Rare 25% chance!

    // Display warning banner based on difficulty or rare Giant Orange Boss event
    if (isOrangeGiant) {
      enemyWarningText.current = "🔥 ALERTE ROUGE : BOSS GÉANT ORANGE + ARMÉE IMMENSE !";
    } else if (diff === 'easy') {
      enemyWarningText.current = "🚨 MEGA RAID (FACILE) : LE MÉGA BOSS ARRIVE !";
    } else if (diff === 'medium') {
      enemyWarningText.current = "🚨 ULTRA MEGA RAID (MOYEN) : LE MÉGA BOSS ARRIVE !";
    } else {
      enemyWarningText.current = "🚨 ULTRA MEGA RAID (DIFFICILE) : LE MÉGA BOSS AVEC HP MAX ARRIVE !!!";
    }
    enemyWarningTimer.current = isOrangeGiant ? 7200 : 6500;
    
    // Play scary sound alerts to notify user of megaraid
    playSound('shield_break');
    setTimeout(() => { playSound('shield_break'); }, 400);
    setTimeout(() => { playSound('shield_break'); }, 800);

    // Screen shaking dust particle burst
    for (let p = 0; p < (isOrangeGiant ? 60 : 45); p++) {
      particles.current.push({
        x: Math.random() * canvas.width,
        y: Math.random() * (canvas.height * 0.3),
        vx: Math.random() * 8 - 4,
        vy: Math.random() * 4 + 1,
        radius: Math.random() * 3.5 + 1.5,
        color: isOrangeGiant ? '#f97316' : '#d946ef',
        alpha: 1.0,
        decay: 0.02
      });
    }

    bossActive.current = true;

    // 1. Spawn Support Interceptor Bosses based on difficulty (+ extra reinforcement for Giant Orange Boss)
    let bossHp = 140 + Math.floor(score.current * 0.02);
    if (diff === 'easy') {
      bossHp = 80 + Math.floor(score.current * 0.01);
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
        color: isOrangeGiant ? '#fb923c' : '#f43f5e',
        isBoss: true,
        lastShotTime: timestamp + 2500,
        fireInterval: 1650,
        waveOffset: 0
      });
    } else if (diff === 'medium') {
      bossHp = 105 + Math.floor(score.current * 0.015);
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
        color: isOrangeGiant ? '#fb923c' : '#38bdf8',
        isBoss: true,
        lastShotTime: timestamp + 2800,
        fireInterval: 1650,
        waveOffset: Math.PI
      });
    } else {
      enemies.current.push({
        id: `boss_raid_l_${timestamp}`,
        x: canvas.width * 0.28,
        y: -90,
        width: 76,
        height: 46,
        vx: 1.4,
        vy: 0.85,
        hp: bossHp,
        maxHp: bossHp,
        color: isOrangeGiant ? '#fb923c' : '#f43f5e',
        isBoss: true,
        lastShotTime: timestamp + 2500,
        fireInterval: 1450,
        waveOffset: 0
      });
      enemies.current.push({
        id: `boss_raid_r_${timestamp}`,
        x: canvas.width * 0.72,
        y: -150,
        width: 76,
        height: 46,
        vx: -1.4,
        vy: 0.75,
        hp: bossHp,
        maxHp: bossHp,
        color: isOrangeGiant ? '#f97316' : '#38bdf8',
        isBoss: true,
        lastShotTime: timestamp + 3000,
        fireInterval: 1650,
        waveOffset: Math.PI
      });
    }

    if (isOrangeGiant) {
      enemies.current.push({
        id: `boss_raid_orange_escort_${timestamp}`,
        x: canvas.width * 0.5,
        y: -210,
        width: 80,
        height: 48,
        vx: 1.3,
        vy: 0.8,
        hp: Math.round(bossHp * 1.15),
        maxHp: Math.round(bossHp * 1.15),
        color: '#f97316',
        isBoss: true,
        lastShotTime: timestamp + 2600,
        fireInterval: 1450,
        waveOffset: Math.PI / 2,
      });
    }

    // 2. Spawn Legions of squadron fighters based on difficulty (vastly expanded for Giant Orange Boss)
    let legionsCount = 4;
    let shipsPerRow = 4;
    let enemyFighterHp = 36;
    
    if (diff === 'easy') {
      legionsCount = 2;
      shipsPerRow = 3;
      enemyFighterHp = 20;
    } else if (diff === 'medium') {
      legionsCount = 3;
      shipsPerRow = 3;
      enemyFighterHp = 28;
    }

    if (isOrangeGiant) {
      legionsCount += 2;
      shipsPerRow = Math.min(5, shipsPerRow + 1);
      enemyFighterHp = Math.round(enemyFighterHp * 1.2);
    }

    const legionColors = isOrangeGiant
      ? ['#f97316', '#fb923c', '#f59e0b', '#ef4444', '#facc15']
      : ['#ec4899', '#f43f5e', '#a855f7', '#f59e0b', '#84cc16', '#3b82f6'];
    for (let legion = 0; legion < legionsCount; legion++) {
      const color = legionColors[legion % legionColors.length];
      const startY = -120 - (legion * 135);
      
      for (let i = 0; i < shipsPerRow; i++) {
        enemies.current.push({
          id: `legion_r${legion}_s${i}_${timestamp}`,
          x: (canvas.width / (shipsPerRow + 1)) * (i + 1),
          y: startY,
          width: 32,
          height: 24,
          vx: (Math.random() * 0.6 - 0.3),
          vy: diff === 'easy' ? 1.15 : (diff === 'medium' ? 1.3 : 1.45),
          hp: enemyFighterHp,
          maxHp: enemyFighterHp,
          color: color,
          isBoss: false,
          lastShotTime: timestamp + 3200 + (legion * 1100) + Math.random() * 800,
          fireInterval: (diff === 'easy' ? 2350 : (diff === 'medium' ? 2050 : 1850)) + Math.random() * 600,
          waveOffset: i * 1.5 + legion
        });
      }
    }

    // 2b. Add Kamikaze assault escorts during Classic Mega Raids / Giant Orange Boss (-25% count, +60% HP)
    if (gameTimer.current >= 22000 || score.current >= 1500 || isOrangeGiant) {
      const classicKamiCount =
        (diff === 'easy'
          ? (Math.random() < 0.75 ? 1 : 0)
          : (diff === 'medium' ? (1 + (Math.random() < 0.50 ? 1 : 0)) : 2)) +
        (isOrangeGiant && Math.random() < 0.75 ? 1 : 0);
      const classicKamiHp = diff === 'easy' ? 42 : (diff === 'medium' ? 61 : 77);
      for (let k = 0; k < classicKamiCount; k++) {
        const edgeX = k % 2 === 0
          ? 36 + Math.random() * (canvas.width * 0.25)
          : canvas.width - 36 - Math.random() * (canvas.width * 0.25);
        enemies.current.push({
          id: `classic_raid_kami_${timestamp}_${k}`,
          x: edgeX,
          y: -140 - k * 140,
          width: 32,
          height: 28,
          vx: 0,
          vy: 2.35,
          hp: classicKamiHp,
          maxHp: classicKamiHp,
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

    // 3. Spawn the colossal MEGA BOSS or RARE GIANT ORANGE BOSS (~2x HP)
    let megaHp = 640;
    if (diff === 'easy') {
      megaHp = 280;
    } else if (diff === 'medium') {
      megaHp = 400;
    }

    if (isOrangeGiant) {
      const orangeHp = getOrangeGiantBossHp();
      enemies.current.push({
        id: `orange_giant_boss_${timestamp}`,
        x: canvas.width / 2,
        y: -1150,
        width: 186,
        height: 116,
        vx: diff === 'easy' ? 0.85 : (diff === 'medium' ? 1.0 : 1.15),
        vy: diff === 'easy' ? 0.38 : (diff === 'medium' ? 0.44 : 0.5),
        hp: orangeHp,
        maxHp: orangeHp,
        color: '#f97316',
        isBoss: true,
        lastShotTime: timestamp + 6800,
        fireInterval: 110,
        waveOffset: 0,
        isMegaBoss: true,
        isOrangeGiantBoss: true,
        megaPhaseStartTime: timestamp,
        isMegaShooting: true,
        lastSpecialOrdnanceTime: timestamp + 5200,
      });
    } else {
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
    }
  };

  // Drop a cloud of 5-10 hostile space mines around the origin
  const spawnEnemyMineCloud = (originX: number, originY: number, baseVy: number) => {
    const canvas = canvasRef.current;
    const maxWidth = canvas ? canvas.width - 20 : 380;
    const desiredCount = 5 + Math.floor(Math.random() * 6); // 5 to 10 mines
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

  // Spawn one moderate-cadence Raid special weapon (Wave 2+)
  const spawnRaidSpecialOrdnance = (originX: number, originY: number, isBossUnit: boolean) => {
    const dxToPlayer = shipPos.current.x - originX;
    const roll = Math.random();

    if (roll < 0.27) {
      // Ogive (Warhead)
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
      // Laser destructeur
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
      // Torpille à impact énorme (perce même Super Bouclier + Talent Bouclier)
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
      // Nuage de 5-10 mines spatiales ennemies
      spawnEnemyMineCloud(originX, originY + 16, isBossUnit ? 1.1 : 0.9);
    } else {
      // Fallback to warhead if mine cap reached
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

  // Apply extreme Raid special ordnance damage (60-80% direct, 35-50% shield pierce)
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

    let appliedDmg = 0;
    let feedbackText = '';

    if (isTalentShield || isSuperInvuln) {
      // Talent Bouclier ou Super Bouclier (pendant ¾ de sa durée) bloque 100% de toutes les armes
      playSound('hit');
      for (let i = 0; i < 12; i++) {
        particles.current.push({
          x: hitX,
          y: hitY,
          vx: Math.random() * 6 - 3,
          vy: Math.random() * 6 - 3,
          radius: Math.random() * 3 + 1,
          color: activeShipRef.current?.color || '#38bdf8',
          alpha: 1.0,
          decay: 0.045,
        });
      }
      return;
    } else if (kind === 'torpedo') {
      if (hasShield) {
        appliedDmg = damageTable.pierce;
        feedbackText = `-${appliedDmg}% TORPILLE PERFORANTE !`;
        powerupShield.current = Math.max(0, powerupShield.current - getShieldResistanceDurationDecrease());
        playSound('shield_break');
      } else {
        appliedDmg = damageTable.direct;
        feedbackText = `-${appliedDmg}% IMPACT TORPILLE !`;
        playSound('shield_break');
      }
    } else if (hasShield) {
      appliedDmg = damageTable.pierce;
      feedbackText = `-${appliedDmg}% ${damageTable.label} !`;
      powerupShield.current = Math.max(0, powerupShield.current - getShieldResistanceDurationDecrease());
      playSound('shield_break');
    } else {
      appliedDmg = damageTable.direct;
      feedbackText = `-${appliedDmg}% ${damageTable.label} !`;
      playSound('shield_break');
    }

    integrity.current = Math.max(0, integrity.current - appliedDmg);

    for (let s = 0; s < 18; s++) {
      particles.current.push({
        x: hitX,
        y: hitY,
        vx: Math.random() * 9 - 4.5,
        vy: Math.random() * 9 - 4.5,
        radius: Math.random() * 3.8 + 1.2,
        color: s % 2 === 0 ? damageTable.color : '#ffffff',
        alpha: 1.0,
        decay: 0.04,
      });
    }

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

    if (integrity.current <= 0) {
      isPlayingRef.current = false;
      playSound('gameover');
      onGameOverRef.current(score.current, runGems.current);
    }
  };

  // Detonate a hostile space mine (on player touch or when shot by player laser within ~100px)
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

    for (let i = 0; i < 18; i++) {
      particles.current.push({
        x: em.x,
        y: em.y,
        vx: Math.random() * 8 - 4,
        vy: Math.random() * 8 - 4,
        radius: Math.random() * 3.5 + 1.2,
        color: i % 2 === 0 ? '#facc15' : '#ef4444',
        alpha: 1.0,
        decay: 0.04,
      });
    }

    if (!isPlayingRef.current) return;

    const distToShip = Math.hypot(em.x - shipPos.current.x, em.y - shipPos.current.y);
    if (isProximityShot && distToShip > 100) {
      return;
    }

    if (gameModeRef.current === 'raid') {
      applyRaidSpecialImpact('enemy_mine', em.x, em.y);
    } else {
      // Classic mode: heavy blast impact WITHOUT piercing shields
      const shipLvl = shipUpgradeLevelRef.current || 0;
      const isTalentShield = activeTalentTimer.current > 0 && shipLvl >= 3;
      const hasShield = powerupShield.current > 0;
      const isSuperInvuln = isSuperShieldInvulnerable();

      if (isTalentShield || hasShield) {
        if (hasShield && !isTalentShield && !isSuperInvuln) {
          powerupShield.current = Math.max(
            0,
            powerupShield.current - getShieldResistanceDurationDecrease()
          );
        }
        playSound(powerupShield.current <= 0 && !isTalentShield ? 'shield_break' : 'hit');
        for (let i = 0; i < 16; i++) {
          particles.current.push({
            x: em.x,
            y: em.y,
            vx: Math.random() * 7 - 3.5,
            vy: Math.random() * 7 - 3.5,
            radius: Math.random() * 3 + 1,
            color: '#22d3ee',
            alpha: 1.0,
            decay: 0.045,
          });
        }
      } else {
        const diff = difficultyRef.current;
        const mineDmg = diff === 'easy' ? 22 : (diff === 'medium' ? 28 : 35);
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
        if (integrity.current <= 0) {
          isPlayingRef.current = false;
          playSound('gameover');
          onGameOverRef.current(score.current, runGems.current);
        }
      }
    }
    syncHudStats(true);
  };

  // Trigger explosive asteroid shockwave & radial shrapnel in Raid mode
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

    for (let p = 0; p < 22; p++) {
      particles.current.push({
        x: haz.x,
        y: haz.y,
        vx: Math.random() * 10 - 5,
        vy: Math.random() * 10 - 5,
        radius: Math.random() * 3.8 + 1.2,
        color: p % 2 === 0 ? '#f97316' : '#ef4444',
        alpha: 1.0,
        decay: 0.04,
      });
    }

    // 5 hot rock shrapnel shards spraying radially outward
    const shardCount = 5;
    for (let s = 0; s < shardCount; s++) {
      const ang = (s / shardCount) * Math.PI * 2 + Math.random() * 0.35;
      enemyLasers.current.push({
        id: `shrap_${Math.random().toString(36).slice(2)}`,
        x: haz.x + Math.cos(ang) * 8,
        y: haz.y + Math.sin(ang) * 8,
        vx: Math.cos(ang) * 3.8,
        vy: Math.sin(ang) * 3.8 + 0.8,
        color: '#fb923c',
        radius: 4.5,
        kind: 'shrapnel',
      });
    }

    if (!skipPlayerShockDamage && isPlayingRef.current) {
      const distToShip = Math.hypot(shipPos.current.x - haz.x, shipPos.current.y - haz.y);
      if (distToShip <= 95) {
        const shipLvl = shipUpgradeLevelRef.current || 0;
        const isTalentShield = activeTalentTimer.current > 0 && shipLvl >= 3;
        const isSuperInvuln = isSuperShieldInvulnerable();

        if (isTalentShield || isSuperInvuln) {
          // Talent Bouclier ou Super Bouclier (¾ durée) bloque 100% de l'explosion de proximité
          playSound('hit');
          for (let i = 0; i < 12; i++) {
            particles.current.push({
              x: shipPos.current.x,
              y: shipPos.current.y,
              vx: Math.random() * 6 - 3,
              vy: Math.random() * 6 - 3,
              radius: Math.random() * 3 + 1,
              color: '#38bdf8',
              alpha: 1.0,
              decay: 0.05,
            });
          }
        } else {
          // Destruction d'un astéroïde explosif à proximité : -20% HP obligatoire (pénalité 1s si bouclier vulnérable)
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
          if (integrity.current <= 0) {
            isPlayingRef.current = false;
            playSound('gameover');
            onGameOverRef.current(score.current, runGems.current);
          }
          syncHudStats(true);
        }
      }
    }
  };

  // Spawn a Raid Wave: Extreme survival swarm (30-45+ Wave 2+, 50% Wave 1), Kamikazes, 3x HP, devastating 5th-wave Armadas
  const spawnRaidWave = (waveNum: number, timestamp: number) => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const isMilestoneBossWave = waveNum % 5 === 0;
    const isOrangeGiant = isMilestoneBossWave && Math.random() < 0.25; // Rare 25% chance!

    if (isOrangeGiant) {
      enemyWarningText.current = `🔥 ARMADA GÉANTE ORANGE VAGUE ${waveNum} — +5 000 💎`;
    } else if (isMilestoneBossWave) {
      enemyWarningText.current = `🚨 GRANDE ARMADA VAGUE ${waveNum} — +5 000 💎`;
    } else if (waveNum === 1) {
      enemyWarningText.current = `⚔️ RAID VAGUE 1 — SURVIE (50% FLOTTE)`;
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
      // Colossal armada every 5th wave (36-48+ tightly packed ships + support bosses + Mega/Giant Boss)
      rows = isOrangeGiant
        ? Math.min(8, 6 + Math.floor(waveNum / 5))
        : Math.min(8, 6 + Math.floor(waveNum / 10));
      shipsPerRow = 6;
      fighterHp = ((isOrangeGiant ? 58 : 52) + waveNum * 14) * 3;
      fireInterval = Math.max(1450, 2100 - waveNum * 25);
      fighterVy = Math.min(1.95, 1.35 + waveNum * 0.04);
    } else if (waveNum === 1) {
      // Exact 50% of Wave 2 swarm (3 x 5 = 15 ships vs Wave 2's 30+ ships)
      rows = 3;
      shipsPerRow = 5;
      fighterHp = 26 * 3;
      fireInterval = 2150;
      fighterVy = 1.2;
    } else {
      // Extreme survival swarm: 30 to 45+ tightly packed ships from Wave 2 onwards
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
          x: (canvas.width / (shipsPerRow + 1)) * (i + 1),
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

    // Spawn aggressive Kamikaze Interceptors starting from Wave 2
    if (waveNum >= 2) {
      const kamikazeCount = Math.min(6, (isMilestoneBossWave ? 3 : 2) + Math.floor(waveNum / 3));
      const kamikazeHp = Math.round((22 + waveNum * 5) * 3 * 1.6);
      for (let k = 0; k < kamikazeCount; k++) {
        const edgeX = k % 2 === 0
          ? 36 + Math.random() * (canvas.width * 0.28)
          : canvas.width - 36 - Math.random() * (canvas.width * 0.28);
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
          x: (canvas.width / (supportCount + 1)) * (b + 1),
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
        const orangeHp = getOrangeGiantBossHp();
        enemies.current.push({
          id: `raid_orange_giant_w${waveNum}_${timestamp}`,
          x: canvas.width / 2,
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
          x: canvas.width / 2,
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

  // Trigger Bombe blast: manual-only, repels & eliminates enemies/asteroids/projectiles ahead (10s recharge)
  const executeBombBlast = (_source: 'manual' = 'manual') => {
    if (!unlockedPowerupsRef.current.includes('bomb') || bombCooldown.current > 0) return;
    bombCooldown.current = 10000;
    lastShipBombTapRef.current = 0;
    playSound('shield_break');

    const px = shipPos.current.x;
    const py = shipPos.current.y;
    const bombPowerLvl = upgradesRef.current?.bomb?.power || 1;
    const bossBlastDamage = Math.round(140 + (bombPowerLvl - 1) * 70);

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

    // Eliminate normal enemies ahead and deal heavy damage + pushback to bosses ahead
    enemies.current = enemies.current.filter((en) => {
      const dist = Math.hypot(en.x - px, en.y - py);
      if (en.y <= py + 18 || dist <= 140) {
        if (!en.isBoss) {
          spawnEnemyDefeatLoot(en, true);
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
            spawnEnemyDefeatLoot(en, true);
            bossActive.current = enemies.current.some((other) => other.id !== en.id && other.isBoss);
            return false;
          }
        }
      }
      return true;
    });

    // Clear enemy projectiles & enemy mines ahead or nearby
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
    enemyMines.current = enemyMines.current.filter((em) => {
      const dist = Math.hypot(em.x - px, em.y - py);
      if (em.y <= py + 18 || dist <= 220) {
        particles.current.push({
          x: em.x,
          y: em.y,
          vx: Math.random() * 4 - 2,
          vy: Math.random() * 4 - 2,
          radius: 3,
          color: '#fb923c',
          alpha: 1,
          decay: 0.06,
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

  // Trigger Mine spatiale launch: scatters 4 + (power-1)*2 mines, 15s recharge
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
          const baseFDelay = activeShipRef.current.id === 'orion-jet' ? 95 : 140;
          const fDelay = isEmpJammedRef.current ? Math.round(baseFDelay * 1.65) : baseFDelay;
          if (timestamp - lastTalentShootTime.current > fDelay) {
            lastTalentShootTime.current = timestamp;
            triggerContinuousTalentLasers();
          }
        }

        // Decay screen warning timer
        if (enemyWarningTimer.current > 0) {
          enemyWarningTimer.current -= deltaTime;
        }

        // Infini-only score milestones & spontaneous Mega Raids (only during escalation phase)
        if (gameModeRef.current !== 'raid' && classicCyclePhaseRef.current === 'escalation') {
          if (score.current >= nextMegaraidScore.current) {
            triggerMegaRaidEvent(timestamp);
            nextMegaraidScore.current = Math.max(nextMegaraidScore.current + 13300, Math.floor(score.current / 13300) * 13300 + 13300);
          }

          const spontaneousThreshold = diff === 'easy' ? 6000 : (diff === 'medium' ? 4500 : 3500);
          if (isPlayingRef.current && score.current >= spontaneousThreshold && timestamp > nextRandomMegaRaidTime.current) {
            triggerMegaRaidEvent(timestamp);
            nextMegaraidScore.current = Math.max(nextMegaraidScore.current, Math.floor(score.current / 13300) * 13300 + 13300);
            const cooldownAdd = (diff === 'easy' ? 90000 : (diff === 'medium' ? 75000 : 60000)) / 0.75;
            nextRandomMegaRaidTime.current = timestamp + cooldownAdd + Math.random() * cooldownAdd;
          }
        }

        // Charge specialty talent over time (unaffected by SlowMo)
        if (activeTalentTimer.current <= 0) {
          const cdTime = getTalentCooldown(activeShipRef.current.id);
          talentCharge.current = Math.min(100, talentCharge.current + (deltaTime / cdTime) * 100);
        } else {
          talentCharge.current = 0;
        }

        // Update & render EMP jamming zones in Raid mode (Wave 2+) BEFORE ship movement & firing
        isEmpJammedRef.current = false;
        if (gameModeRef.current === 'raid') {
          if (
            raidWaveRef.current >= 2 &&
            empZones.current.length < 2 &&
            timestamp - lastRaidEmpSpawnTime.current > 13000
          ) {
            lastRaidEmpSpawnTime.current = timestamp;
            const zoneRadius = 82 + Math.random() * 24;
            const spawnNearShip = Math.random() < 0.65;
            const zoneX = spawnNearShip
              ? Math.max(zoneRadius + 10, Math.min(canvas.width - zoneRadius - 10, shipPos.current.x + (Math.random() * 110 - 55)))
              : Math.max(zoneRadius + 10, Math.min(canvas.width - zoneRadius - 10, Math.random() * canvas.width));
            empZones.current.push({
              id: `emp_${timestamp}_${Math.random().toString(36).slice(2)}`,
              x: zoneX,
              y: -zoneRadius - 15,
              vy: 0.95,
              radius: zoneRadius,
              life: 14500,
              maxLife: 14500,
              pulsePhase: Math.random() * Math.PI * 2,
            });
          }

          const slowCoeffEmp = powerupSlowMo.current > 0 ? getSlowMoCoefficient() : 1.0;
          empZones.current = empZones.current.filter((zone) => {
            zone.life -= deltaTime;
            zone.y += zone.vy * slowCoeffEmp * (deltaTime / 12);
            if (zone.life <= 0 || zone.y - zone.radius > canvas.height + 20) return false;

            const distToShip = Math.hypot(shipPos.current.x - zone.x, shipPos.current.y - zone.y);
            if (distToShip <= zone.radius + 10) {
              isEmpJammedRef.current = true;
            }

            // Render pulsing cyan-indigo EMP jamming field
            const fade = Math.min(1, zone.life / 1800);
            ctx.save();
            ctx.globalAlpha = fade;
            ctx.translate(zone.x, zone.y);

            const grad = ctx.createRadialGradient(0, 0, zone.radius * 0.15, 0, 0, zone.radius);
            grad.addColorStop(0, 'rgba(6, 182, 212, 0.16)');
            grad.addColorStop(0.75, 'rgba(59, 130, 246, 0.12)');
            grad.addColorStop(1, 'rgba(34, 211, 238, 0.02)');
            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(0, 0, zone.radius, 0, Math.PI * 2);
            ctx.fill();

            ctx.rotate(timestamp * 0.0018 + zone.pulsePhase);
            ctx.strokeStyle = 'rgba(34, 211, 238, 0.72)';
            ctx.lineWidth = 2.0;
            ctx.setLineDash([12, 8]);
            ctx.beginPath();
            ctx.arc(0, 0, zone.radius, 0, Math.PI * 2);
            ctx.stroke();

            ctx.rotate(-timestamp * 0.0036);
            ctx.strokeStyle = 'rgba(129, 140, 248, 0.55)';
            ctx.lineWidth = 1.4;
            ctx.setLineDash([6, 10]);
            ctx.beginPath();
            ctx.arc(0, 0, zone.radius * 0.62, 0, Math.PI * 2);
            ctx.stroke();

            ctx.restore();

            ctx.save();
            ctx.globalAlpha = fade * 0.9;
            ctx.font = 'bold 10px "Orbitron", sans-serif';
            ctx.textAlign = 'center';
            ctx.fillStyle = '#67e8f9';
            ctx.fillText('⚡ ZONE EMP (-5%/s)', zone.x, zone.y - zone.radius + 16);
            ctx.restore();

            return true;
          });

          // Drain -5% HP per second while ship is inside an EMP zone (blocked by Talent Shield)
          const isTalentShieldEmp = activeTalentTimer.current > 0 && (shipUpgradeLevelRef.current || 0) >= 3;
          if (isEmpJammedRef.current && isPlayingRef.current && !isTalentShieldEmp) {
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
            if (integrity.current <= 0) {
              isPlayingRef.current = false;
              playSound('gameover');
              onGameOverRef.current(score.current, runGems.current);
            }
          } else {
            empDamageAccumRef.current = 0;
          }
        }

        // Steer player ship using frame-rate independent interpolation (slowed by EMP interference)
        const empMoveMult = isEmpJammedRef.current ? 0.42 : 1.0;
        const lerpCoeff = 1 - Math.pow(1 - 0.14 * empMoveMult, frameScale);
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
        if (gameModeRef.current === 'raid') {
          obstacleSpawnInterval = Math.max(240, obstacleSpawnInterval * 0.65);
        }

        // Raid Periodic Meteor Shower (Wave 2+)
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
              id: `meteor_${timestamp}_${m}_${Math.random().toString(36).slice(2)}`,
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

        // Raid Periodic Kamikaze Flank Reinforcements (Wave 2+)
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

        const gemInterval = getGemSpawnIntervalMs(gameModeRef.current);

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
          if (gameModeRef.current === 'raid') {
            speedBase *= 1.15;
          }
          
          const spinSpeedVal = Math.random() * 0.08 - 0.04;

          const classicAdvancedUnlocked = gameTimer.current >= 22000 || score.current >= 1500;
          const classicExplosiveRate = enemies.current.length > 0 ? 0.165 : 0.10;

          const isExplosiveHazard =
            hType === 'asteroid' &&
            (gameModeRef.current === 'raid'
              ? Math.random() < (raidWaveRef.current >= 2 ? 0.28 : 0.12)
              : classicAdvancedUnlocked && Math.random() < classicExplosiveRate);

          const baseCalculatedHp = Math.max(1, Math.ceil(radiusInput / healthDivisor) + extraHp);
          const calculatedHp = gameModeRef.current === 'raid'
            ? Math.max(2, Math.ceil(baseCalculatedHp * (isExplosiveHazard ? 1.65 : 1.45)))
            : (isExplosiveHazard ? Math.max(2, Math.ceil(baseCalculatedHp * 1.25)) : baseCalculatedHp);

          hazards.current.push({
            id: Math.random().toString(),
            x: Math.random() * (canvas.width - 40) + 20,
            y: -radiusInput - 15,
            radius: radiusInput,
            speed: speedBase,
            angle: Math.PI / 2 + (Math.random() * 0.3 - 0.15),
            spinSpeed: spinSpeedVal,
            spinAngle: Math.random() * Math.PI,
            color: isExplosiveHazard
              ? '#ef4444'
              : (hType === 'comet' ? '#f43f5e' : (hType === 'spaceDebris' ? '#fda4af' : (sizeDice >= 0.85 ? '#eab308' : '#a1a1aa'))),
            hType: hType,
            maxHp: calculatedHp,
            hp: calculatedHp,
            isExplosive: isExplosiveHazard,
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
              powerupShoot.current > powerupShootTotalRef.current * 0.50;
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

        // E. HOSTILE ENEMY SQUADS / BOSSES (Infini periodic vs Raid wave survival)
        if (gameModeRef.current === 'raid') {
          if (!raidWaveSpawnedRef.current) {
            raidWaveDelayRef.current -= deltaTime;
            if (raidWaveDelayRef.current <= 0) {
              spawnRaidWave(raidWaveRef.current, timestamp);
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
              syncHudStats(true);
            }
            raidWaveRef.current = clearedWave + 1;
            onWaveChangeRef.current?.(raidWaveRef.current);
            raidWaveSpawnedRef.current = false;
            raidWaveDelayRef.current = clearedWave % 5 === 0 ? 3000 : 1800;
          }
        } else {
          // CLASSIC CYCLE LOOP: Small fighters -> Horizontal row of medium bosses -> 2 Giant Orange Bosses -> Stop spawns -> 5s quiet space -> Loop
          const cyclePhase = classicCyclePhaseRef.current;

          if (cyclePhase === 'quiet_pause') {
            classicQuietTimerRef.current -= deltaTime;
            if (classicQuietTimerRef.current <= 0) {
              classicCyclePhaseRef.current = 'escalation';
              classicQuietTimerRef.current = 0;
              classicMediumBossCountRef.current = 0;
              classicCycleStageTimeRef.current = 0;
              lastClassicMediumBossTime.current = timestamp;
              lastEnemyFleetTime.current = timestamp - 26000; // small fighters return promptly
              lastClassicKamikazeTime.current = timestamp;
              enemyWarningText.current = '⚠️ NOUVELLE VAGUE ENNEMIE EN APPROCHE !';
              enemyWarningTimer.current = 2000;
            }
          } else if (cyclePhase === 'climax_hold') {
            // Stop ALL enemy & boss spawns until the horizontal medium bosses and 2 Giant Orange Bosses are eliminated
            if (enemies.current.length === 0) {
              classicCyclePhaseRef.current = 'quiet_pause';
              classicQuietTimerRef.current = 5000;
              bossActive.current = false;
              enemyWarningText.current = '✨ ESPACE TRANQUILLE — 5s DE RÉPIT';
              enemyWarningTimer.current = 3200;
              playSound('powerup');
            }
          } else {
            // 'escalation' phase
            classicCycleStageTimeRef.current += deltaTime;

            // Spawn horizontal-row medium bosses progressively until >= 3 have formed up, then unleash 2 Giant Orange Bosses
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

              const slotCount = 3;
              const slotX = (canvas.width / (slotCount + 1)) * (laneIdx + 1);
              let bossHpValue = 125 + Math.floor(score.current * 0.025);
              let bFireInterval = 1750;
              if (diff === 'easy') {
                bossHpValue = 75 + Math.floor(score.current * 0.012);
                bFireInterval = 2200;
              } else if (diff === 'medium') {
                bossHpValue = 100 + Math.floor(score.current * 0.02);
                bFireInterval = 1950;
              }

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
                fireInterval: bFireInterval,
                waveOffset: laneIdx * 1.2,
                laneIndex: laneIdx,
              });
            }

            // Once 3 medium bosses have appeared & formed up, summon the 2 Giant Orange Bosses and halt all spawns
            if (
              classicMediumBossCountRef.current >= 3 &&
              timestamp - lastClassicMediumBossTime.current > 7500
            ) {
              triggerClassicTwoOrangeGiants(timestamp);
            } else if (timestamp - lastEnemyFleetTime.current > 24000) {
              lastEnemyFleetTime.current = timestamp;

              enemyWarningText.current = 'WARNING : ALIEN FIGHTER SQUAD';
              enemyWarningTimer.current = 2200;
              playSound('hit');

              const count = diff === 'easy' ? (2 + Math.floor(Math.random() * 2)) : (3 + Math.floor(Math.random() * 2));
              const fighterHp = diff === 'easy' ? 20 : (diff === 'medium' ? 28 : 36);

              for (let i = 0; i < count; i++) {
                enemies.current.push({
                  id: `enemy_${timestamp}_${i}`,
                  x: (canvas.width / (count + 1)) * (i + 1),
                  y: -40 - (i * 25),
                  width: 34,
                  height: 25,
                  vx: (Math.random() * 1.2 - 0.6),
                  vy: diff === 'easy' ? 1.2 : (diff === 'medium' ? 1.38 : 1.5),
                  hp: fighterHp,
                  maxHp: fighterHp,
                  color: i % 2 === 0 ? '#ec4899' : '#f43f5e',
                  isBoss: false,
                  lastShotTime: timestamp + 500 + Math.random() * 1000,
                  fireInterval: (diff === 'easy' ? 2450 : (diff === 'medium' ? 2150 : 1950)) + Math.random() * 600,
                  waveOffset: i * 1.5
                });
              }

              // Add Kamikaze interceptors to Classic squads once progressive threshold is reached (-25% count, +60% HP)
              if (gameTimer.current >= 22000 || score.current >= 1500) {
                const squadKamiCount = diff === 'hard'
                  ? (1 + (Math.random() < 0.50 ? 1 : 0))
                  : (Math.random() < 0.75 ? 1 : 0);
                const squadKamiHp = diff === 'easy' ? 42 : (diff === 'medium' ? 61 : 77);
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

            // Periodic solo/pair Kamikaze patrols in Classic escalation phase after 22s or 1500 score (-25% frequency, +60% HP)
            if (
              (gameTimer.current >= 22000 || score.current >= 1500) &&
              enemies.current.length < 24 &&
              timestamp - lastClassicKamikazeTime.current > (diff === 'easy' ? 36000 : (diff === 'medium' ? 29333 : 24000))
            ) {
              lastClassicKamikazeTime.current = timestamp;
              const patrolCount = (diff === 'hard' || bossActive.current) && Math.random() < 0.75 ? 2 : 1;
              const patrolHp = diff === 'easy' ? 42 : (diff === 'medium' ? 61 : 77);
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

      // ================= PHYSICS ENTITIES LOOP =================

      // A. MOVEMENT OF HAZARDS
      hazards.current = hazards.current.filter((hazard) => {
        const slowCoeff = powerupSlowMo.current > 0 ? getSlowMoCoefficient() : 1.0;
        
        hazard.spinAngle += hazard.spinSpeed * slowCoeff * (deltaTime / 12);
        hazard.x += Math.cos(hazard.angle) * hazard.speed * slowCoeff * (deltaTime / 12);
        hazard.y += Math.sin(hazard.angle) * hazard.speed * slowCoeff * (deltaTime / 12);

        if (hazard.hType === 'comet') {
          ctx.strokeStyle = hazard.isMeteor ? 'rgba(251, 146, 60, 0.55)' : 'rgba(244, 63, 94, 0.35)';
          ctx.lineWidth = hazard.radius * (hazard.isMeteor ? 1.7 : 1.4);
          ctx.beginPath();
          ctx.moveTo(hazard.x, hazard.y);
          const tailLen = hazard.isMeteor ? 56 : 35;
          ctx.lineTo(hazard.x - Math.cos(hazard.angle) * tailLen, hazard.y - Math.sin(hazard.angle) * tailLen);
          ctx.stroke();
        }

        // Draw asteroid/comet core
        ctx.save();
        ctx.translate(hazard.x, hazard.y);
        ctx.rotate(hazard.spinAngle);
        
        ctx.fillStyle = hazard.isExplosive ? 'rgba(69, 10, 10, 0.9)' : 'rgba(12, 10, 20, 0.85)';
        ctx.strokeStyle = hazard.isExplosive
          ? (Math.sin(timestamp * 0.015) > 0 ? '#ef4444' : '#fb923c')
          : hazard.color;
        ctx.lineWidth = hazard.isExplosive ? 2.6 : 2.0;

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

        // Pulsing molten explosive core on explosive Raid asteroids
        if (hazard.isExplosive) {
          ctx.fillStyle = Math.sin(timestamp * 0.02) > 0 ? '#fb923c' : '#facc15';
          ctx.beginPath();
          ctx.arc(0, 0, Math.max(3, hazard.radius * 0.34), 0, Math.PI * 2);
          ctx.fill();
        }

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
            const isSuperInvuln = isSuperShieldInvulnerable();
            const baseResistanceMult = shipLvl >= 6 ? 0.35 : shipLvl >= 2 ? 0.55 : shipLvl >= 1 ? 0.80 : 1.0;

            const isSmallAsteroid = hazard.radius < 18;

            if (hazard.isExplosive) {
              // Explosive asteroids: Talent & Super Bouclier (¾ durée) bloquent 100%, sinon Raid (-65%/-35%) ou Classique (-70%), pénalité 1s sur bouclier vulnérable
              const hasShield = powerupShield.current > 0;
              const hasSuperShield = superPowerupsRef.current.includes('shield');
              const isRaidMode = gameModeRef.current === 'raid';

              if (isTalentShield || isSuperInvuln) {
                playSound('hit');
                for (let i = 0; i < 16; i++) {
                  particles.current.push({
                    x: hazard.x,
                    y: hazard.y,
                    vx: Math.random() * 7 - 3.5,
                    vy: Math.random() * 7 - 3.5,
                    radius: Math.random() * 3.2 + 1,
                    color: '#38bdf8',
                    alpha: 1.0,
                    decay: 0.045,
                  });
                }
              } else if (hasShield && hasSuperShield) {
                const expDmg = isRaidMode ? (isSmallAsteroid ? 20 : 40) : 40;
                powerupShield.current = Math.max(0, powerupShield.current - getShieldResistanceDurationDecrease());
                integrity.current = Math.max(0, integrity.current - expDmg);
                playSound(powerupShield.current <= 0 ? 'shield_break' : 'hit');
                particles.current.push({
                  x: hazard.x,
                  y: hazard.y - 18,
                  vx: 0,
                  vy: -1.3,
                  radius: 0,
                  color: '#fb923c',
                  alpha: 1.4,
                  decay: 0.025,
                  text: `-${expDmg}% ASTÉROÏDE EXPLOSIF !`,
                });
              } else if (hasShield) {
                const expDmg = isRaidMode ? (isSmallAsteroid ? 26 : 50) : 55;
                powerupShield.current = Math.max(0, powerupShield.current - getShieldResistanceDurationDecrease());
                integrity.current = Math.max(0, integrity.current - expDmg);
                playSound(powerupShield.current <= 0 ? 'shield_break' : 'hit');
                particles.current.push({
                  x: hazard.x,
                  y: hazard.y - 18,
                  vx: 0,
                  vy: -1.35,
                  radius: 0,
                  color: '#ef4444',
                  alpha: 1.4,
                  decay: 0.024,
                  text: `-${expDmg}% PERCE BOUCLIER !`,
                });
              } else {
                const expDmg = isRaidMode ? (isSmallAsteroid ? 35 : 65) : 70;
                integrity.current = Math.max(0, integrity.current - expDmg);
                playSound('shield_break');
                particles.current.push({
                  x: hazard.x,
                  y: hazard.y - 18,
                  vx: 0,
                  vy: -1.4,
                  radius: 0,
                  color: '#ef4444',
                  alpha: 1.45,
                  decay: 0.022,
                  text: `-${expDmg}% ASTÉROÏDE EXPLOSIF ! 💥`,
                });
              }

              triggerExplosiveAsteroidBlast(hazard, true);

              if (integrity.current <= 0) {
                isPlayingRef.current = false;
                playSound('gameover');
                onGameOverRef.current(score.current, runGems.current);
              }
            } else if (gameModeRef.current === 'raid') {
              // RAID ASTEROIDS: Talent & Super Bouclier (¾ durée) bloquent 100%, sinon -50%/-20% (ou perce avec pénalité 1s)
              const raidDirectDmg = isSmallAsteroid ? 20 : 50;

              if (isTalentShield || isSuperInvuln) {
                playSound('hit');
                for (let i = 0; i < 16; i++) {
                  particles.current.push({
                    x: hazard.x,
                    y: hazard.y,
                    vx: Math.random() * 7 - 3.5,
                    vy: Math.random() * 7 - 3.5,
                    radius: Math.random() * 3.2 + 1,
                    color: activeShipRef.current?.color || '#38bdf8',
                    alpha: 1.0,
                    decay: 0.045,
                  });
                }
              } else if (powerupShield.current > 0) {
                const hasSuperShield = superPowerupsRef.current.includes('shield');
                powerupShield.current = Math.max(0, powerupShield.current - getShieldResistanceDurationDecrease());
                const pierceDmg = hasSuperShield
                  ? (isSmallAsteroid ? 12 : 30)
                  : (isSmallAsteroid ? 15 : 38);
                integrity.current = Math.max(0, integrity.current - pierceDmg);
                playSound(powerupShield.current <= 0 ? 'shield_break' : 'hit');
                particles.current.push({
                  x: hazard.x,
                  y: hazard.y - 18,
                  vx: 0,
                  vy: -1.3,
                  radius: 0,
                  color: '#ef4444',
                  alpha: 1.4,
                  decay: 0.025,
                  text: `-${pierceDmg}% PERCE BOUCLIER !`,
                });
              } else {
                integrity.current = Math.max(0, integrity.current - raidDirectDmg);
                playSound('shield_break');
                particles.current.push({
                  x: hazard.x,
                  y: hazard.y - 18,
                  vx: 0,
                  vy: -1.4,
                  radius: 0,
                  color: '#ef4444',
                  alpha: 1.45,
                  decay: 0.022,
                  text: `-${raidDirectDmg}% IMPACT BRUTAL !`,
                });
              }

              for (let i = 0; i < 18; i++) {
                particles.current.push({
                  x: shipPos.current.x + (Math.random() * 14 - 7),
                  y: shipPos.current.y,
                  vx: Math.random() * 8 - 4,
                  vy: Math.random() * 8 - 4,
                  radius: Math.random() * 3.5 + 1.2,
                  color: i % 2 === 0 ? '#ef4444' : '#fb923c',
                  alpha: 1.0,
                  decay: 0.045,
                });
              }

              if (integrity.current <= 0) {
                isPlayingRef.current = false;
                playSound('gameover');
                onGameOverRef.current(score.current, runGems.current);
              }
            } else {
              // Classic Infini: Talent & Super Bouclier (¾ durée) résistent à tout; bouclier vulnérable perd 1s par gros dégât
              const resistanceMult = baseResistanceMult;
              if (isTalentShield || isSuperInvuln) {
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
                powerupShield.current = Math.max(0, powerupShield.current - getShieldResistanceDurationDecrease());
                if (powerupShield.current <= 0) {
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
            }
            syncHudStats(true);
            return false;
          }
        }

        return hazard.y < canvas.height + 40;
      });

      // B. MOVEMENT & COLLECT OF GEMS
      // Safe anti-lag reward stack: sanitize values & coordinates and merge nearby clusters cleanly
      if (gems.current.length > 65) {
        const mergePass = (inputGems: Gem[], mergeDistance: number, passTag: string): Gem[] => {
          const stackedGems: Gem[] = [];
          const processed = new Set<number>();

          for (let i = 0; i < inputGems.length; i++) {
            if (processed.has(i)) continue;
            const g1 = inputGems[i];
            if (!g1 || !Number.isFinite(g1.x) || !Number.isFinite(g1.y)) {
              processed.add(i);
              continue;
            }

            processed.add(i);
            const g1Val = Math.max(1, Math.round(Number(g1.value) || 1));
            let mergedCount = 1;
            let totalValue = g1Val;
            let sumX = g1.x;
            let sumY = g1.y;

            for (let j = i + 1; j < inputGems.length; j++) {
              if (processed.has(j)) continue;
              const g2 = inputGems[j];
              if (!g2 || !Number.isFinite(g2.x) || !Number.isFinite(g2.y)) {
                processed.add(j);
                continue;
              }

              const dx = g2.x - g1.x;
              const dy = g2.y - g1.y;
              if (dx * dx + dy * dy < mergeDistance * mergeDistance) {
                processed.add(j);
                const g2Val = Math.max(1, Math.round(Number(g2.value) || 1));
                mergedCount++;
                totalValue += g2Val;
                sumX += g2.x;
                sumY += g2.y;
              }
            }

            if (mergedCount > 1) {
              const safeTotal = Math.max(1, totalValue);
              const safeRadius = Math.min(24, 9 + Math.log2(safeTotal) * 3.0);
              stackedGems.push({
                id: `stacked_${passTag}_${i}_${Math.round(timestamp)}`,
                x: sumX / mergedCount,
                y: sumY / mergedCount,
                radius: Number.isFinite(safeRadius) ? safeRadius : 14,
                speed: Math.max(1.7, (Number(g1.speed) || 2.0) - 0.15),
                value: safeTotal,
                type: 'emerald',
                color: '#34d399',
              });
            } else {
              stackedGems.push({
                ...g1,
                value: g1Val,
              });
            }
          }
          return stackedGems;
        };

        let merged = mergePass(gems.current, 130, 'p1');
        if (merged.length > 85) {
          merged = mergePass(merged, 240, 'p2');
        }
        gems.current = merged;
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

      // C. MOVEMENT & COLLECT OF POWERUPS (In Raid mode, Magnet only attracts gems, never power-ups)
      powerups.current = powerups.current.filter((pow) => {
        const slowCoeff = powerupSlowMo.current > 0 ? getSlowMoCoefficient() : 1.0;
        if (
          isPlayingRef.current &&
          gameModeRef.current !== 'raid' &&
          powerupMagnet.current > 0 &&
          superPowerupsRef.current.includes('magnet')
        ) {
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
              const hasSuperShield = superPowerupsRef.current.includes('shield');
              const shieldMs = earnedMs;
              powerupShield.current = shieldMs;
              powerupShieldTotalRef.current = shieldMs;
              powerupText = hasSuperShield
                ? `SUPER BOUCLIER ${(shieldMs / 1000).toFixed(1)}s`
                : `BOUCLIER ${(shieldMs / 1000).toFixed(1)}s`;
            } else if (pow.type === 'magnet') {
              powerupMagnet.current = earnedMs;
              powerupText =
                gameModeRef.current === 'raid'
                  ? `AIMANT GEMMES ${(earnedMs / 1000).toFixed(1)}s`
                  : superPowerupsRef.current.includes('magnet')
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
          // Boss glides down to horizontal top formation line, then paces within its assigned lane
          const limitY = enemy.isOrangeGiantBoss ? 142 : (enemy.isMegaBoss ? 130 : 94);
          if (enemy.y < limitY) {
            enemy.y += enemy.vy * (deltaTime / 12);
          } else {
            enemy.x += enemy.vx * slowCoeff * (deltaTime / 12);
            if (enemy.isOrangeGiantBoss && enemy.laneIndex !== undefined) {
              const minX = enemy.laneIndex === 0 ? 105 : Math.max(105, canvas.width * 0.52);
              const maxX = enemy.laneIndex === 0 ? Math.min(canvas.width - 105, canvas.width * 0.48) : canvas.width - 105;
              if (enemy.x <= minX) {
                enemy.x = minX;
                enemy.vx = Math.abs(enemy.vx);
              } else if (enemy.x >= maxX) {
                enemy.x = maxX;
                enemy.vx = -Math.abs(enemy.vx);
              }
            } else if (!enemy.isMegaBoss && enemy.laneIndex !== undefined) {
              const slotCenter = (canvas.width / 4) * (enemy.laneIndex + 1);
              const minX = Math.max(45, slotCenter - 32);
              const maxX = Math.min(canvas.width - 45, slotCenter + 32);
              if (enemy.x <= minX) {
                enemy.x = minX;
                enemy.vx = Math.abs(enemy.vx);
              } else if (enemy.x >= maxX) {
                enemy.x = maxX;
                enemy.vx = -Math.abs(enemy.vx);
              }
            } else {
              const sideLimit = enemy.isOrangeGiantBoss ? 105 : (enemy.isMegaBoss ? 90 : 45);
              if (enemy.x <= sideLimit || enemy.x >= canvas.width - sideLimit) {
                enemy.vx = -enemy.vx; // Bounce off lateral canvas guards
              }
            }
          }
          
          if (enemy.isMegaBoss) {
            // Mega Boss & Giant Orange Boss feature custom 15s firing / 5s cooldown cycle pattern!
            const phaseElapsed = timestamp - (enemy.megaPhaseStartTime || timestamp);
            const cycleTime = 20000; // 15s shoot + 5s rest = 20s
            const currentOffset = phaseElapsed % cycleTime;
            const currentlyShooting = currentOffset < 15000;
            enemy.isMegaShooting = currentlyShooting;

            if (isPlayingRef.current && currentlyShooting) {
              const diff = difficultyRef.current;
              const baseMegaFireInterval = enemy.isOrangeGiantBoss
                ? (diff === 'easy' ? 680 : (diff === 'medium' ? 540 : 380))
                : (diff === 'easy' ? 800 : (diff === 'medium' ? 650 : 450));
              const megaFireInterval = gameModeRef.current !== 'raid'
                ? Math.round(baseMegaFireInterval * 1.25)
                : baseMegaFireInterval;
              
              if (timestamp - enemy.lastShotTime > megaFireInterval) {
                enemy.lastShotTime = timestamp;
                
                if (enemy.isOrangeGiantBoss) {
                  const laneOffsets = diff === 'hard'
                    ? [-60, -40, -20, 0, 20, 40, 60]
                    : [-48, -24, 0, 24, 48];
                  const laneAngles = diff === 'hard'
                    ? [-1.35, -0.9, -0.45, 0, 0.45, 0.9, 1.35]
                    : [-1.1, -0.55, 0, 0.55, 1.1];
                  const laneColors = diff === 'hard'
                    ? ['#f97316', '#fb923c', '#facc15', '#fef08a', '#facc15', '#fb923c', '#f97316']
                    : ['#f97316', '#fb923c', '#facc15', '#fb923c', '#f97316'];
                  const baseVy = diff === 'easy' ? 3.5 : (diff === 'medium' ? 4.1 : 4.8);
                  for (let r = 0; r < laneOffsets.length; r++) {
                    enemyLasers.current.push({
                      id: Math.random().toString(),
                      x: enemy.x + laneOffsets[r],
                      y: enemy.y + 48,
                      vy: baseVy + (r % 2 === 0 ? 0.3 : 0),
                      vx: laneAngles[r],
                      color: laneColors[r],
                      radius: r === Math.floor(laneOffsets.length / 2) ? 7.0 : 5.0,
                    });
                  }
                } else if (diff === 'easy') {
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

                // Giant Orange Boss drops Space Mines & Heavy Warheads (Ogives) in BOTH Classic & Raid
                if (enemy.isOrangeGiantBoss) {
                  if (timestamp - (enemy.lastSpecialOrdnanceTime || 0) > 2650) {
                    enemy.lastSpecialOrdnanceTime = timestamp;
                    if (enemyMines.current.length < 18 && Math.random() < 0.50) {
                      spawnEnemyMineCloud(enemy.x, enemy.y + 42, 1.05);
                    } else {
                      const dxToPlayer = shipPos.current.x - enemy.x;
                      const aimVx = Math.max(-1.6, Math.min(1.6, dxToPlayer * 0.0075));
                      enemyLasers.current.push(
                        {
                          id: `orange_wh_${Math.random().toString(36).slice(2)}`,
                          x: enemy.x - 24,
                          y: enemy.y + 40,
                          vx: aimVx - 0.35,
                          vy: 4.1,
                          color: '#ef4444',
                          radius: 8,
                          kind: 'warhead',
                        },
                        {
                          id: `orange_wh_${Math.random().toString(36).slice(2)}`,
                          x: enemy.x + 24,
                          y: enemy.y + 40,
                          vx: aimVx + 0.35,
                          vy: 4.1,
                          color: '#ef4444',
                          radius: 8,
                          kind: 'warhead',
                        }
                      );
                    }
                  }
                } else if (
                  gameModeRef.current === 'raid' &&
                  raidWaveRef.current >= 2 &&
                  timestamp - lastRaidSpecialTime.current > 2400
                ) {
                  lastRaidSpecialTime.current = timestamp;
                  spawnRaidSpecialOrdnance(enemy.x, enemy.y + 38, true);
                } else if (
                  gameModeRef.current !== 'raid' &&
                  (gameTimer.current >= 22000 || score.current >= 1500) &&
                  enemyMines.current.length < 16 &&
                  timestamp - lastClassicBossMineTime.current > 5600
                ) {
                  lastClassicBossMineTime.current = timestamp;
                  spawnEnemyMineCloud(enemy.x, enemy.y + 38, 1.0);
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
              if (gameModeRef.current === 'raid' && raidWaveRef.current >= 2 && Math.random() < 0.45) {
                spawnRaidSpecialOrdnance(enemy.x, enemy.y + 20, true);
              } else if (
                gameModeRef.current !== 'raid' &&
                (gameTimer.current >= 22000 || score.current >= 1500) &&
                enemyMines.current.length < 16 &&
                Math.random() < 0.26
              ) {
                spawnEnemyMineCloud(enemy.x, enemy.y + 22, 1.0);
              }
            }
          }
        } else if (enemy.isKamikaze) {
          // Kamikaze Interceptor AI: descend -> lock onto player -> high-speed ram charge
          if (enemy.kamikazeState === 'descending') {
            enemy.y += enemy.vy * slowCoeff * (deltaTime / 12);
            if (enemy.y >= 88) {
              enemy.kamikazeState = 'locking';
              enemy.kamikazeLockTime = timestamp;
              enemy.kamikazeTargetX = shipPos.current.x;
              enemy.kamikazeTargetY = Math.max(shipPos.current.y, enemy.y + 120);
            }
          } else if (enemy.kamikazeState === 'locking') {
            const elapsed = timestamp - (enemy.kamikazeLockTime || timestamp);
            if (elapsed < 380) {
              enemy.kamikazeTargetX = shipPos.current.x;
              enemy.kamikazeTargetY = Math.max(shipPos.current.y, enemy.y + 120);
            }
            // Telegraph sightline toward locked coordinates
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

            if (elapsed >= 720) {
              const dxT = tx - enemy.x;
              const dyT = Math.max(80, ty - enemy.y);
              const mag = Math.hypot(dxT, dyT) || 1;
              const chargeSpeed = 7.4;
              enemy.vx = (dxT / mag) * chargeSpeed;
              enemy.vy = Math.max(3.4, (dyT / mag) * chargeSpeed);
              enemy.kamikazeState = 'charging';
              playSound('hit');
            }
          } else {
            // Charging rapidly!
            enemy.x += enemy.vx * slowCoeff * (deltaTime / 12);
            enemy.y += enemy.vy * slowCoeff * (deltaTime / 12);
            if (Math.random() < 0.65) {
              particles.current.push({
                x: enemy.x,
                y: enemy.y - 10,
                vx: Math.random() * 1.6 - 0.8,
                vy: -1.5,
                radius: 2.5,
                color: '#f97316',
                alpha: 0.9,
                decay: 0.06,
              });
            }
          }
        } else {
          // Normal ships descending with weaving sinus side-motion
          enemy.y += enemy.vy * slowCoeff * (deltaTime / 12);
          enemy.x += Math.sin((timestamp * 0.003) + enemy.waveOffset) * 1.5 * (deltaTime / 12);
          
          // Moderate fire cadence (standard shot, Raid special weapon, or Classic enemy mine)
          if (isPlayingRef.current && timestamp - enemy.lastShotTime > enemy.fireInterval) {
            enemy.lastShotTime = timestamp;
            if (gameModeRef.current === 'raid' && raidWaveRef.current >= 2 && Math.random() < 0.24) {
              spawnRaidSpecialOrdnance(enemy.x, enemy.y + 12, false);
            } else if (
              gameModeRef.current !== 'raid' &&
              (gameTimer.current >= 22000 || score.current >= 1500) &&
              enemyMines.current.length < 16 &&
              Math.random() < 0.12
            ) {
              spawnEnemyMineCloud(enemy.x, enemy.y + 14, 0.95);
            } else {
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
        }

        // Draw Hostile SpaceFury Invaders Rendering
        ctx.save();
        ctx.translate(enemy.x, enemy.y);
        
        if (enemy.isBoss) {
          if (enemy.isOrangeGiantBoss) {
            // Draw colossal Giant Orange Boss dreadnought!
            ctx.fillStyle = '#1c1008';
            ctx.strokeStyle = '#f97316';
            ctx.lineWidth = 4.5;
            ctx.beginPath();
            ctx.moveTo(0, 58);
            ctx.lineTo(66, 36);
            ctx.lineTo(90, -10);
            ctx.lineTo(94, -42);
            ctx.lineTo(44, -56);
            ctx.lineTo(24, -36);
            ctx.lineTo(0, -24);
            ctx.lineTo(-24, -36);
            ctx.lineTo(-44, -56);
            ctx.lineTo(-94, -42);
            ctx.lineTo(-90, -10);
            ctx.lineTo(-66, 36);
            ctx.closePath();
            ctx.fill();
            ctx.stroke();

            // Outer armor ribs
            ctx.strokeStyle = '#fb923c';
            ctx.lineWidth = 2.0;
            ctx.beginPath();
            ctx.moveTo(-48, 20);
            ctx.lineTo(-22, -16);
            ctx.moveTo(48, 20);
            ctx.lineTo(22, -16);
            ctx.stroke();

            // Molten solar core
            ctx.fillStyle = '#f97316';
            ctx.beginPath();
            ctx.arc(0, 6, 18, 0, Math.PI * 2);
            ctx.fill();

            if (enemy.isMegaShooting) {
              ctx.fillStyle = '#facc15';
              ctx.beginPath();
              ctx.arc(0, 6, 10 + Math.sin(timestamp * 0.05) * 4.5, 0, Math.PI * 2);
              ctx.fill();
            } else {
              ctx.fillStyle = '#fed7aa';
              ctx.beginPath();
              ctx.arc(0, 6, 7, 0, Math.PI * 2);
              ctx.fill();
            }

            // Twin molten wing cannons / thrusters
            ctx.fillStyle = '#fb923c';
            ctx.beginPath();
            ctx.arc(-56, -28, 9, 0, Math.PI * 2);
            ctx.arc(56, -28, 9, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#facc15';
            ctx.beginPath();
            ctx.arc(-32, 18, 6, 0, Math.PI * 2);
            ctx.arc(32, 18, 6, 0, Math.PI * 2);
            ctx.fill();
          } else if (enemy.isMegaBoss) {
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
          const hpPct = Math.max(0, enemy.hp / enemy.maxHp);
          ctx.fillStyle = 'rgba(0,0,0,0.5)';
          const barWidth = enemy.isOrangeGiantBoss ? 148 : (enemy.isMegaBoss ? 120 : 60);
          const barY = enemy.isOrangeGiantBoss ? 66 : (enemy.isMegaBoss ? 55 : 36);
          ctx.fillRect(enemy.x - barWidth / 2, enemy.y - barY, barWidth, 6);
          ctx.fillStyle = enemy.isOrangeGiantBoss ? '#f97316' : (enemy.isMegaBoss ? '#d946ef' : '#ef4444');
          ctx.fillRect(enemy.x - barWidth / 2, enemy.y - barY, barWidth * hpPct, 6);
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 0.5;
          ctx.strokeRect(enemy.x - barWidth / 2, enemy.y - barY, barWidth, 6);
        } else if (enemy.isKamikaze) {
          // Draw aggressive forward-swept crimson/amber Kamikaze Interceptor
          const chargeAngle = enemy.kamikazeState === 'charging'
            ? Math.atan2(enemy.vy, enemy.vx) - Math.PI / 2
            : 0;
          ctx.rotate(chargeAngle);
          ctx.fillStyle = '#450a0a';
          ctx.strokeStyle = enemy.kamikazeState === 'locking' ? '#facc15' : '#f97316';
          ctx.lineWidth = 2.4;
          ctx.beginPath();
          ctx.moveTo(0, 18);
          ctx.lineTo(14, -10);
          ctx.lineTo(4, -5);
          ctx.lineTo(0, -16);
          ctx.lineTo(-4, -5);
          ctx.lineTo(-14, -10);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();

          ctx.fillStyle = '#ef4444';
          ctx.beginPath();
          ctx.arc(0, 3, 4, 0, Math.PI * 2);
          ctx.fill();

          ctx.restore();
          ctx.save();
          const hpPct = enemy.hp / enemy.maxHp;
          ctx.fillStyle = 'rgba(0,0,0,0.5)';
          ctx.fillRect(enemy.x - 14, enemy.y - 22, 28, 4);
          ctx.fillStyle = '#f97316';
          ctx.fillRect(enemy.x - 14, enemy.y - 22, 28 * hpPct, 4);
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
          const contactRadius = enemy.isOrangeGiantBoss ? 105 : (enemy.isMegaBoss ? 90 : (enemy.isBoss ? 45 : 28));

          if (distance < contactRadius) {
            const shipLvl = shipUpgradeLevelRef.current || 0;
            const isTalentShield = activeTalentTimer.current > 0 && shipLvl >= 3;
            const isSuperInvuln = isSuperShieldInvulnerable();
            const baseResistanceMult = shipLvl >= 6 ? 0.35 : shipLvl >= 2 ? 0.55 : shipLvl >= 1 ? 0.80 : 1.0;
            const resistanceMult = gameModeRef.current === 'raid' ? baseResistanceMult + 0.60 : baseResistanceMult;

            if (enemy.isKamikaze) {
              const isRaidMode = gameModeRef.current === 'raid';
              if (isTalentShield || isSuperInvuln || (!isRaidMode && powerupShield.current > 0)) {
                // Talent Shield & Super Bouclier (¾ durée) bloquent 100% dans les 2 modes; Bouclier vulnérable Classique perd 1s
                if (powerupShield.current > 0 && !isTalentShield && !isSuperInvuln) {
                  powerupShield.current = Math.max(0, powerupShield.current - getShieldResistanceDurationDecrease());
                }
                playSound(powerupShield.current <= 0 && !isTalentShield && !isSuperInvuln ? 'shield_break' : 'hit');
                for (let i = 0; i < 20; i++) {
                  particles.current.push({
                    x: enemy.x,
                    y: enemy.y,
                    vx: Math.random() * 8 - 4,
                    vy: Math.random() * 8 - 4,
                    radius: Math.random() * 3.5 + 1,
                    color: '#22d3ee',
                    alpha: 1.0,
                    decay: 0.045,
                  });
                }
                syncHudStats(true);
                return false;
              }

              // Unshielded (or Raid vulnerable shield-piercing) Kamikaze impact
              const diff = difficultyRef.current;
              const classicKamiDmg = diff === 'easy' ? 16 : (diff === 'medium' ? 20 : 25);
              const kamiDmg = isRaidMode
                ? (powerupShield.current > 0 ? 24 : 52)
                : classicKamiDmg;
              if (isRaidMode && powerupShield.current > 0) {
                powerupShield.current = Math.max(0, powerupShield.current - getShieldResistanceDurationDecrease());
              }
              integrity.current = Math.max(0, integrity.current - kamiDmg);
              playSound('shield_break');
              for (let i = 0; i < 24; i++) {
                particles.current.push({
                  x: enemy.x,
                  y: enemy.y,
                  vx: Math.random() * 10 - 5,
                  vy: Math.random() * 10 - 5,
                  radius: Math.random() * 3.8 + 1.2,
                  color: i % 2 === 0 ? '#f97316' : '#ef4444',
                  alpha: 1.0,
                  decay: 0.04,
                });
              }
              particles.current.push({
                x: enemy.x,
                y: enemy.y - 18,
                vx: 0,
                vy: -1.4,
                radius: 0,
                color: '#f97316',
                alpha: 1.4,
                decay: 0.025,
                text: `-${kamiDmg}% KAMIKAZE ! 💥`,
              });
              if (integrity.current <= 0) {
                isPlayingRef.current = false;
                playSound('gameover');
                onGameOverRef.current(score.current, runGems.current);
              }
              syncHudStats(true);
              return false;
            }

            if (isTalentShield || isSuperInvuln) {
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
              powerupShield.current = Math.max(0, powerupShield.current - getShieldResistanceDurationDecrease());
              
              if (powerupShield.current <= 0) {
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
              const baseDmg = gameModeRef.current !== 'raid'
                ? (enemy.isMegaBoss ? 70 : (enemy.isBoss ? 28 : 14))
                : (enemy.isMegaBoss ? 100 : (enemy.isBoss ? 40 : 20));
              const finalDmg = Math.max(1, Math.floor(baseDmg * resistanceMult));
              integrity.current = Math.max(0, integrity.current - finalDmg);
              playSound('hit');
            }
            
            enemy.hp -= 40; // deal mutual collision damage to invaders as well
            if (enemy.hp <= 0) {
              spawnEnemyDefeatLoot(enemy, true);
              if (enemy.isBoss) {
                bossActive.current = enemies.current.some((other) => other.id !== enemy.id && other.isBoss);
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

        // Keep Boss on screen in all cases, basic fighters & kamikazes fall off bottom/sides
        if (enemy.isBoss) {
          return true; // Unbypassable, doesn't fall off
        }
        if (enemy.isKamikaze && (enemy.x < -60 || enemy.x > canvas.width + 60)) {
          return false;
        }
        return enemy.y < canvas.height + 30;
      });
      bossActive.current = enemies.current.some(e => e.isBoss);

      // E. MOVEMENT OF ENEMY LASERS & RAID SPECIAL ORDNANCE (WARHEADS, DESTRUCTOR LASERS, TORPEDOES)
      enemyLasers.current = enemyLasers.current.filter((bul) => {
        const slowCoeff = powerupSlowMo.current > 0 ? getSlowMoCoefficient() : 1.0;
        bul.y += bul.vy * slowCoeff * (deltaTime / 12);
        bul.x += (bul.vx || 0) * slowCoeff * (deltaTime / 12);

        const kind = bul.kind || 'standard';
        if (kind === 'warhead') {
          ctx.save();
          ctx.translate(bul.x, bul.y);
          ctx.fillStyle = '#facc15';
          ctx.beginPath();
          ctx.arc(0, -8, 3.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#ef4444';
          ctx.strokeStyle = '#fb923c';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(0, 10);
          ctx.lineTo(6, -3);
          ctx.lineTo(3, -8);
          ctx.lineTo(-3, -8);
          ctx.lineTo(-6, -3);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        } else if (kind === 'destructor_laser') {
          ctx.save();
          ctx.fillStyle = 'rgba(217, 70, 239, 0.45)';
          ctx.fillRect(bul.x - 4.5, bul.y - 14, 9, 28);
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(bul.x - 1.8, bul.y - 12, 3.6, 24);
          ctx.restore();
        } else if (kind === 'torpedo') {
          ctx.save();
          ctx.translate(bul.x, bul.y);
          ctx.strokeStyle = 'rgba(56, 189, 248, 0.7)';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(0, 0, bul.radius + 3 + Math.sin(timestamp * 0.03) * 1.5, 0, Math.PI * 2);
          ctx.stroke();
          ctx.fillStyle = '#0f172a';
          ctx.strokeStyle = '#fb923c';
          ctx.lineWidth = 2.2;
          ctx.beginPath();
          ctx.moveTo(0, 12);
          ctx.lineTo(7, 2);
          ctx.lineTo(5, -9);
          ctx.lineTo(-5, -9);
          ctx.lineTo(-7, 2);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.arc(0, 1, 3.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        } else if (kind === 'shrapnel') {
          ctx.save();
          ctx.translate(bul.x, bul.y);
          ctx.rotate(timestamp * 0.02);
          ctx.fillStyle = '#fb923c';
          ctx.strokeStyle = '#fef08a';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(0, -6);
          ctx.lineTo(5, 2);
          ctx.lineTo(-4, 5);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        } else {
          // Draw standard red plasma pulse particles
          ctx.fillStyle = bul.color;
          ctx.beginPath();
          ctx.arc(bul.x, bul.y, bul.radius, 0, Math.PI * 2);
          ctx.fill();
        }

        // Check hit onto player ship
        if (isPlayingRef.current) {
          const dx = bul.x - shipPos.current.x;
          const dy = bul.y - shipPos.current.y;
          const distance = Math.sqrt(dx * dx + dy * dy);

          if (distance < bul.radius + 15) {
            if (kind === 'warhead' || kind === 'destructor_laser' || kind === 'torpedo') {
              applyRaidSpecialImpact(kind, bul.x, bul.y);
              syncHudStats(true);
              return false;
            }

            const shipLvl = shipUpgradeLevelRef.current || 0;
            const isTalentShield = activeTalentTimer.current > 0 && shipLvl >= 3;
            const isSuperInvuln = isSuperShieldInvulnerable();
            const baseResistanceMult = shipLvl >= 6 ? 0.35 : shipLvl >= 2 ? 0.55 : shipLvl >= 1 ? 0.80 : 1.0;
            const resistanceMult = gameModeRef.current === 'raid' ? baseResistanceMult + 0.60 : baseResistanceMult;

            if (isTalentShield || isSuperInvuln) {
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
              // Bouclier normal (ou Super Bouclier dans son dernier ¼) : pénalité de 1s par gros dégât (shrapnel), sinon léger
              const loss = kind === 'shrapnel' ? getShieldResistanceDurationDecrease() : 333;
              powerupShield.current = Math.max(0, powerupShield.current - loss);
              
              if (powerupShield.current <= 0) {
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
              const dmgValue = kind === 'shrapnel'
                ? (gameModeRef.current === 'raid' ? 20 : 10)
                : (gameModeRef.current === 'raid'
                  ? (diff === 'easy' ? 6 : (diff === 'medium' ? 8 : 10))
                  : (diff === 'easy' ? 5 : (diff === 'medium' ? 6 : 8)));
              const finalDmg = Math.max(1, Math.floor(dmgValue * (kind === 'shrapnel' ? 1.0 : resistanceMult)));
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

        return bul.y < canvas.height + 24 && bul.y > -24 && bul.x > -24 && bul.x < canvas.width + 24;
      });

      // E2. ENEMY SPACE MINES IN RAID MODE (WAVE 2+)
      enemyMines.current = enemyMines.current.filter((em) => {
        const slowCoeff = powerupSlowMo.current > 0 ? getSlowMoCoefficient() : 1.0;
        em.life -= deltaTime;
        if (em.life <= 0) return false;

        em.x += em.vx * slowCoeff * (deltaTime / 12);
        em.y += em.vy * slowCoeff * (deltaTime / 12);
        em.spin += 0.05 * (deltaTime / 12);

        if (em.x < 18) {
          em.x = 18;
          em.vx = Math.abs(em.vx);
        } else if (em.x > canvas.width - 18) {
          em.x = canvas.width - 18;
          em.vx = -Math.abs(em.vx);
        }

        // Draw spiked hostile space mine
        ctx.save();
        ctx.translate(em.x, em.y);
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(0, 0, em.radius + 4 + Math.sin(timestamp * 0.025) * 1.5, 0, Math.PI * 2);
        ctx.stroke();

        ctx.rotate(em.spin);
        ctx.strokeStyle = '#ef4444';
        ctx.fillStyle = '#1e293b';
        ctx.lineWidth = 2.0;
        for (let sp = 0; sp < 6; sp++) {
          const a = (sp / 6) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * (em.radius + 4), Math.sin(a) * (em.radius + 4));
          ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(0, 0, em.radius * 0.72, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = Math.sin(timestamp * 0.02) > 0 ? '#facc15' : '#ef4444';
        ctx.beginPath();
        ctx.arc(0, 0, 3.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        if (isPlayingRef.current) {
          const d = Math.hypot(em.x - shipPos.current.x, em.y - shipPos.current.y);
          if (d < em.radius + 16) {
            detonateEnemyMine(em, false);
            return false;
          }
        }

        return em.y < canvas.height + 30;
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
            // Impact! (Super Destructor destroys hazards immediately in classic; capped damage in Raid)
            if (laser.isDestructor) {
              haz.hp = gameModeRef.current === 'raid' ? haz.hp - Math.max(laser.damage * 1.6, 12) : 0;
            } else {
              haz.hp -= laser.damage;
            }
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

              if (haz.isExplosive) {
                triggerExplosiveAsteroidBlast(haz, false);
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
          const limit = en.isOrangeGiantBoss ? 96 : (en.isMegaBoss ? 80 : (en.isBoss ? 40 : 18));

          if (dist < limit) {
            if (laser.isDestructor) {
              if (gameModeRef.current === 'raid') {
                en.hp -= Math.max(laser.damage * 1.4, 38);
              } else {
                en.hp = en.isBoss ? en.hp - Math.max(laser.damage, 160) : 0;
              }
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
              spawnEnemyDefeatLoot(en, true);
              enemies.current.splice(e, 1);
              if (en.isBoss) {
                bossActive.current = enemies.current.some((other) => other.isBoss);
              }
            }

            syncHudStats(false);
            if (laser.isLightning) {
              return true; // piercing!
            }
            return false;
          }
        }

        // 3. Check hitting hostile space mines (detonates on hit; damages player if within ~100px)
        for (let m = 0; m < enemyMines.current.length; m++) {
          const em = enemyMines.current[m];
          const mdx = laser.x - em.x;
          const mdy = laser.y - em.y;
          if (Math.hypot(mdx, mdy) < em.radius + laser.radius + 7) {
            enemyMines.current.splice(m, 1);
            detonateEnemyMine(em, true);
            if (laser.isLightning) {
              return true;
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

        // Check collision with non-player bodies (hazards, enemies, or enemy explosive mines)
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
            const limit = en.isOrangeGiantBoss ? 94 : (en.isMegaBoss ? 80 : (en.isBoss ? 42 : 22));
            const d = Math.hypot(mine.x - en.x, mine.y - en.y);
            if (d < mine.radius + limit) {
              detonated = true;
              break;
            }
          }
        }
        if (!detonated) {
          for (let m = 0; m < enemyMines.current.length; m++) {
            const em = enemyMines.current[m];
            const d = Math.hypot(mine.x - em.x, mine.y - em.y);
            if (d < mine.radius + em.radius + 8) {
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
          const superMineMult = hasSuperMine ? 2.5 : 1;
          const blastDamage = Math.round((95 + (mineDmgLvl - 1) * 70) * superMineMult);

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
                if (haz.isExplosive) {
                  triggerExplosiveAsteroidBlast(haz, false);
                }
                return false;
              }
            }
            return true;
          });

          enemies.current = enemies.current.filter((en) => {
            const limit = en.isOrangeGiantBoss ? 90 : (en.isMegaBoss ? 75 : (en.isBoss ? 38 : 20));
            if (Math.hypot(mine.x - en.x, mine.y - en.y) <= blastRadius + limit) {
              en.hp -= blastDamage;
              if (en.hp <= 0) {
                spawnEnemyDefeatLoot(en, true);
                if (en.isBoss) {
                  bossActive.current = enemies.current.some((other) => other.id !== en.id && other.isBoss);
                }
                return false;
              }
            }
            return true;
          });

          // Destroy hostile space mines caught in our mine's blast without harming the player
          enemyMines.current = enemyMines.current.filter((em) => {
            if (Math.hypot(mine.x - em.x, mine.y - em.y) <= blastRadius + em.radius + 6) {
              for (let sp = 0; sp < 10; sp++) {
                particles.current.push({
                  x: em.x,
                  y: em.y,
                  vx: Math.random() * 6 - 3,
                  vy: Math.random() * 6 - 3,
                  radius: Math.random() * 2.5 + 1,
                  color: sp % 2 === 0 ? '#facc15' : '#fb923c',
                  alpha: 1.0,
                  decay: 0.05,
                });
              }
              return false;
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
          const mRadius = getMagnetRadius();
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

        // Visual EMP static feedback around player ship when inside an EMP zone
        if (isEmpJammedRef.current) {
          ctx.save();
          ctx.translate(shipPos.current.x, shipPos.current.y);
          ctx.strokeStyle = Math.sin(timestamp * 0.03) > 0 ? '#22d3ee' : '#818cf8';
          ctx.lineWidth = 1.6;
          ctx.setLineDash([4, 4]);
          ctx.beginPath();
          ctx.arc(0, 0, 24, 0, Math.PI * 2);
          ctx.stroke();
          ctx.font = 'bold 9px "Orbitron", sans-serif';
          ctx.textAlign = 'center';
          ctx.fillStyle = '#67e8f9';
          ctx.fillText('⚡ BROUILLAGE EMP', 0, 34);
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

            // Background box
            ctx.fillStyle = 'rgba(2, 6, 23, 0.82)';
            ctx.strokeStyle = hudColor;
            ctx.lineWidth = 1.4;
            ctx.fillRect(canvas.width * 0.1, 40, canvas.width * 0.8, 22);
            ctx.strokeRect(canvas.width * 0.1, 40, canvas.width * 0.8, 22);

            // Progress bar
            const pct = Math.max(0, Math.min(1, curHp / totalMaxHp));
            ctx.fillStyle = hudColor;
            ctx.fillRect(canvas.width * 0.12, 43, (canvas.width * 0.76) * pct, 16);

            // Text values overlay
            ctx.font = '9px "Orbitron", sans-serif';
            ctx.fillStyle = '#ffffff';
            ctx.fillText(`${hudLabel} : ${Math.ceil(pct * 100)}%`, canvas.width / 2, 51);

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

          const mineMaxCd = 15000;
          const minePct = mineCooldown.current <= 0 ? 1 : (1 - mineCooldown.current / mineMaxCd);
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
