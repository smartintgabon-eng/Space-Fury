/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Shield, Magnet, Clock, Gem, AlertCircle, Heart, Zap, Pause, Play, Cpu, Keyboard, Activity, Info, Trophy } from 'lucide-react';
import { MainMenu } from './components/MainMenu';
import { GameOver } from './components/GameOver';
import { GameCanvas } from './components/GameCanvas';
import { setSoundEnabled, playSound } from './utils/audio';
import { Ship, UpgradesState, PowerUpType, GameMode } from './types';
import { AccountManager } from './components/AccountManager';
import { MultiplayerMenu } from './components/MultiplayerMenu';
import { MultiplayerGameCanvas } from './components/MultiplayerGameCanvas';

// Distinctive SpaceFury futuristic spaceship registry
const SHIPS: Ship[] = [
  { id: 'neon-cyan', name: 'Alpha Neon', color: '#06b6d4', glow: '#22d3ee', cost: 0, iconName: 'Rocket' },
  { id: 'neon-pink', name: 'Vortex Rose', color: '#f9a8d4', glow: '#fce7f3', cost: 600, iconName: 'Flame' },
  { id: 'neon-gold', name: 'Phoenix Or', color: '#f59e0b', glow: '#fbbf24', cost: 950, iconName: 'Plane' },
  { id: 'pinkie-jet', name: 'Pinkie Jet', color: '#ec4899', glow: '#f472b6', cost: 1500, iconName: 'Plane' },
  { id: 'phoenix-vert', name: 'Phoenix Vert', color: '#84cc16', glow: '#eab308', cost: 3080, iconName: 'Rocket' },
  { id: 'eclair-diamant', name: 'Éclair Diamant', color: '#0ea5e9', glow: '#bae6fd', cost: 3460, iconName: 'Zap' },
  { id: 'orion-jet', name: 'Orion Jet', color: '#f97316', glow: '#ef4444', cost: 5900, iconName: 'Plane' },
  { id: 'faucon-4', name: 'Faucon 4', color: '#ffffff', glow: '#ef4444', cost: 7600, iconName: 'Rocket' },
  { id: 'split-fire', name: 'Split Fire', color: '#f97316', glow: '#3b82f6', cost: 9000, iconName: 'Flame' },
  { id: 'fire-light', name: 'Fire Light', color: '#ff1e1e', glow: '#f87171', cost: 10000, iconName: 'Flame' }
];

const DEFAULT_UPGRADES: UpgradesState = {
  shield: { duration: 1, spawn: 1, power: 1 },
  magnet: { duration: 1, spawn: 1, power: 1 },
  slowmo: { duration: 1, spawn: 1, power: 1 },
  repair: { duration: 1, spawn: 1, power: 1 },
  shoot: { duration: 1, spawn: 1, power: 1 },
  bomb: { duration: 1, spawn: 1, power: 1 },
  mine: { duration: 1, spawn: 1, power: 1, damage: 1 }
};

const DEFAULT_UNLOCKED_POWERUPS: PowerUpType[] = ['shield'];
const POWERUP_UNLOCK_ORDER: PowerUpType[] = ['shield', 'magnet', 'slowmo', 'repair', 'shoot', 'bomb', 'mine'];
const SUPER_POWERUP_ORDER: PowerUpType[] = ['shield', 'magnet', 'repair', 'shoot', 'mine'];
const SUPER_POWERUP_COSTS: Partial<Record<PowerUpType, number>> = {
  shield: 20000,
  magnet: 25000,
  repair: 35000,
  shoot: 40000,
  mine: 50000,
};

export default function App() {
  // Game state controllers
  const [gameState, setGameState] = useState<'menu' | 'playing' | 'gameover'>('menu');
  const [runId, setRunId] = useState<number>(0);
  const [selectedGameMode, setSelectedGameMode] = useState<GameMode>('infinite');
  const [currentWave, setCurrentWave] = useState<number>(1);

  // Clock time string updated every second
  const [timeString, setTimeString] = useState<string>('');
  useEffect(() => {
    const updateTime = () => {
      const now = new Date();
      setTimeString(now.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    };
    updateTime();
    const interval = setInterval(updateTime, 1000);
    return () => clearInterval(interval);
  }, []);
  
  // User Accounts & Multiplayer State
  const [username, setUsername] = useState<string | null>(() => {
    return localStorage.getItem('spacefury_username');
  });
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const [isMultiplayerOpen, setIsMultiplayerOpen] = useState(false);
  const [multiplayerState, setMultiplayerState] = useState<{
    mode: 'coop' | 'pvp';
    gameMode: GameMode;
    roomCode: string;
    isHost: boolean;
    players: any[];
    ws: WebSocket;
  } | null>(null);

  // Upgrades workshop levels
  const [upgrades, setUpgrades] = useState<UpgradesState>(() => {
    try {
      const saved = localStorage.getItem('spacex_upgrades');
      return saved ? { ...DEFAULT_UPGRADES, ...JSON.parse(saved) } : DEFAULT_UPGRADES;
    } catch {
      return DEFAULT_UPGRADES;
    }
  });

  const [unlockedPowerups, setUnlockedPowerups] = useState<PowerUpType[]>(() => {
    try {
      const saved = localStorage.getItem('spacefury_unlocked_powerups');
      const parsed = saved ? JSON.parse(saved) : null;
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed.includes('shield') ? parsed : ['shield', ...parsed];
      }
      return DEFAULT_UNLOCKED_POWERUPS;
    } catch {
      return DEFAULT_UNLOCKED_POWERUPS;
    }
  });

  const [superPowerups, setSuperPowerups] = useState<PowerUpType[]>(() => {
    try {
      const saved = localStorage.getItem('spacefury_super_powerups');
      const parsed = saved ? JSON.parse(saved) : null;
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });

  const [activeSuperPowerups, setActiveSuperPowerups] = useState<PowerUpType[]>(() => {
    try {
      const savedActive = localStorage.getItem('spacefury_active_super_powerups');
      if (savedActive !== null) {
        const parsed = JSON.parse(savedActive);
        return Array.isArray(parsed) ? parsed : [];
      }
      const savedOwned = localStorage.getItem('spacefury_super_powerups');
      const parsedOwned = savedOwned ? JSON.parse(savedOwned) : null;
      return Array.isArray(parsedOwned) ? parsedOwned : [];
    } catch {
      return [];
    }
  });

  const SHIP_UPGRADES_MIGRATION_KEY = 'spacefury_ship_upgrades_reset_v5';

  const [shipUpgrades, setShipUpgrades] = useState<Record<string, number>>(() => {
    try {
      const migrated = localStorage.getItem(SHIP_UPGRADES_MIGRATION_KEY);
      if (!migrated) {
        localStorage.setItem('spacefury_ship_upgrades', JSON.stringify({}));
        localStorage.setItem(SHIP_UPGRADES_MIGRATION_KEY, '1');
        return {};
      }
      const saved = localStorage.getItem('spacefury_ship_upgrades');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });

  // High scores & persistent currencies
  const [totalGems, setTotalGems] = useState<number>(() => {
    return parseInt(localStorage.getItem('cosmic_total_gems') || '0', 10);
  });
  const [bestScore, setBestScore] = useState<number>(() => {
    return parseInt(localStorage.getItem('cosmic_best_score') || '0', 10);
  });
  const [unlockedShipsIds, setUnlockedShipsIds] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('cosmic_unlocked_ships');
      return saved ? JSON.parse(saved) : ['neon-cyan'];
    } catch {
      return ['neon-cyan'];
    }
  });
  const [selectedShipIndex, setSelectedShipIndex] = useState<number>(() => {
    return parseInt(localStorage.getItem('cosmic_selected_ship') || '0', 10);
  });
  const [soundEnabled, setSoundEnabledState] = useState<boolean>(() => {
    const saved = localStorage.getItem('cosmic_sound_enabled');
    return saved !== 'false';
  });
  const [usedPromoCodes, setUsedPromoCodes] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('spacefury_used_promo_codes');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Load account-specific progress
  const loadUserProgress = (name: string) => {
    try {
      const saved = localStorage.getItem(`spacefury_account_${name}`);
      if (saved) {
        const data = JSON.parse(saved);
        setTotalGems(data.totalGems ?? 0);
        setBestScore(data.bestScore ?? 0);
        setUnlockedShipsIds(data.unlockedShips ?? ['neon-cyan']);
        setSelectedShipIndex(data.selectedShip ?? 0);
        setUpgrades({ ...DEFAULT_UPGRADES, ...(data.upgrades ?? {}) });
        const accPowerups = Array.isArray(data.unlockedPowerups) && data.unlockedPowerups.length > 0
          ? (data.unlockedPowerups.includes('shield') ? data.unlockedPowerups : ['shield', ...data.unlockedPowerups])
          : DEFAULT_UNLOCKED_POWERUPS;
        setUnlockedPowerups(accPowerups);
        const migratedShipUpgs = data.shipUpgradesV5Reset ? (data.shipUpgrades ?? {}) : {};
        setShipUpgrades(migratedShipUpgs);
        if (!data.shipUpgradesV5Reset) {
          localStorage.setItem(
            `spacefury_account_${name}`,
            JSON.stringify({ ...data, shipUpgrades: {}, shipUpgradesV5Reset: true })
          );
        }
        const ownedSupers: PowerUpType[] = Array.isArray(data.superPowerups) ? data.superPowerups : [];
        setSuperPowerups(ownedSupers);
        const activeSupers: PowerUpType[] = Array.isArray(data.activeSuperPowerups)
          ? data.activeSuperPowerups.filter((p: PowerUpType) => ownedSupers.includes(p))
          : ownedSupers;
        setActiveSuperPowerups(activeSupers);
        setUsedPromoCodes(data.usedPromoCodes ?? []);
      } else {
        // First login: save current progression under this brand new account name!
        saveUserProgress(name, totalGems, bestScore, unlockedShipsIds, selectedShipIndex, upgrades, usedPromoCodes, unlockedPowerups, shipUpgrades, superPowerups, activeSuperPowerups);
      }
    } catch (e) {
      console.error("Error loading account progress", e);
    }
  };

  // Save account progress helper
  const saveUserProgress = (
    name: string | null,
    gems: number,
    score: number,
    ships: string[],
    selected: number,
    upg: UpgradesState,
    promoCodes: string[],
    powerupsUnlocked: PowerUpType[],
    shipUpgs: Record<string, number>,
    superPows: PowerUpType[],
    activeSuperPows: PowerUpType[]
  ) => {
    localStorage.setItem('cosmic_total_gems', String(gems));
    localStorage.setItem('cosmic_best_score', String(score));
    localStorage.setItem('cosmic_unlocked_ships', JSON.stringify(ships));
    localStorage.setItem('cosmic_selected_ship', String(selected));
    localStorage.setItem('spacex_upgrades', JSON.stringify(upg));
    localStorage.setItem('spacefury_used_promo_codes', JSON.stringify(promoCodes));
    localStorage.setItem('spacefury_unlocked_powerups', JSON.stringify(powerupsUnlocked));
    localStorage.setItem('spacefury_ship_upgrades', JSON.stringify(shipUpgs));
    localStorage.setItem('spacefury_super_powerups', JSON.stringify(superPows));
    localStorage.setItem('spacefury_active_super_powerups', JSON.stringify(activeSuperPows));

    if (name) {
      const data = {
        totalGems: gems,
        bestScore: score,
        unlockedShips: ships,
        selectedShip: selected,
        upgrades: upg,
        usedPromoCodes: promoCodes,
        unlockedPowerups: powerupsUnlocked,
        shipUpgrades: shipUpgs,
        shipUpgradesV5Reset: true,
        superPowerups: superPows,
        activeSuperPowerups: activeSuperPows
      };
      localStorage.setItem(`spacefury_account_${name}`, JSON.stringify(data));
    }
  };

  // Rebirth Progress resetting function
  const handleRebirth = () => {
    setTotalGems(0);
    setBestScore(0);
    setUnlockedShipsIds(['neon-cyan']);
    setSelectedShipIndex(0);
    setUpgrades(DEFAULT_UPGRADES);
    setUnlockedPowerups(DEFAULT_UNLOCKED_POWERUPS);
    setShipUpgrades({});
    setSuperPowerups([]);
    setActiveSuperPowerups([]);
    setUsedPromoCodes([]);

    localStorage.setItem('cosmic_total_gems', '0');
    localStorage.setItem('cosmic_best_score', '0');
    localStorage.setItem('cosmic_unlocked_ships', JSON.stringify(['neon-cyan']));
    localStorage.setItem('cosmic_selected_ship', '0');
    localStorage.setItem('spacex_upgrades', JSON.stringify(DEFAULT_UPGRADES));
    localStorage.setItem('spacefury_unlocked_powerups', JSON.stringify(DEFAULT_UNLOCKED_POWERUPS));
    localStorage.setItem('spacefury_ship_upgrades', JSON.stringify({}));
    localStorage.setItem('spacefury_super_powerups', JSON.stringify([]));
    localStorage.setItem('spacefury_active_super_powerups', JSON.stringify([]));
    localStorage.setItem('spacefury_used_promo_codes', JSON.stringify([]));

    if (username) {
      const data = {
        totalGems: 0,
        bestScore: 0,
        unlockedShips: ['neon-cyan'],
        selectedShip: 0,
        upgrades: DEFAULT_UPGRADES,
        unlockedPowerups: DEFAULT_UNLOCKED_POWERUPS,
        shipUpgrades: {},
        shipUpgradesV5Reset: true,
        superPowerups: [],
        activeSuperPowerups: [],
        usedPromoCodes: []
      };
      localStorage.setItem(`spacefury_account_${username}`, JSON.stringify(data));
    }
    playSound('shield_break');
  };

  // Auto-save progress effect whenever states change
  useEffect(() => {
    saveUserProgress(username, totalGems, bestScore, unlockedShipsIds, selectedShipIndex, upgrades, usedPromoCodes, unlockedPowerups, shipUpgrades, superPowerups, activeSuperPowerups);
  }, [username, totalGems, bestScore, unlockedShipsIds, selectedShipIndex, upgrades, usedPromoCodes, unlockedPowerups, shipUpgrades, superPowerups, activeSuperPowerups]);

  // Robust visibility or exit window save
  useEffect(() => {
    const handleAutoSave = () => {
      saveUserProgress(username, totalGems, bestScore, unlockedShipsIds, selectedShipIndex, upgrades, usedPromoCodes, unlockedPowerups, shipUpgrades, superPowerups, activeSuperPowerups);
    };
    window.addEventListener('beforeunload', handleAutoSave);
    window.addEventListener('visibilitychange', handleAutoSave);
    return () => {
      window.removeEventListener('beforeunload', handleAutoSave);
      window.removeEventListener('visibilitychange', handleAutoSave);
    };
  }, [username, totalGems, bestScore, unlockedShipsIds, selectedShipIndex, upgrades, usedPromoCodes, unlockedPowerups, shipUpgrades, superPowerups, activeSuperPowerups]);

  // Initialize account load if username exists
  useEffect(() => {
    if (username) {
      loadUserProgress(username);
    }
  }, []);

  // Current active session parameters
  const [currentScore, setCurrentScore] = useState<number>(0);
  const [currentGems, setCurrentGems] = useState<number>(0);
  const [currentIntegrity, setCurrentIntegrity] = useState<number>(100);
  const [isNewRecordThisRun, setIsNewRecordThisRun] = useState<boolean>(false);
  const [isPaused, setIsPaused] = useState<boolean>(false);

  // Active powerup feedback cycles (remaining seconds)
  const [powerupDurations, setPowerupDurations] = useState<{
    shield: number;
    magnet: number;
    slowmo: number;
    shoot: number;
  }>({ shield: 0, magnet: 0, slowmo: 0, shoot: 0 });

  // Sync Audio Setting globally
  useEffect(() => {
    setSoundEnabled(soundEnabled);
    localStorage.setItem('cosmic_sound_enabled', String(soundEnabled));
  }, [soundEnabled]);

  // Handle Select Ship
  const handleSelectShip = (index: number) => {
    setSelectedShipIndex(index);
    localStorage.setItem('cosmic_selected_ship', String(index));
    playSound('collect'); // Play short interactive chime
  };

  // Handle Buy Ship
  const handleBuyShip = (id: string, cost: number) => {
    if (totalGems >= cost && !unlockedShipsIds.includes(id)) {
      const newGemsVal = totalGems - cost;
      const updatedUnlocked = [...unlockedShipsIds, id];
      
      setTotalGems(newGemsVal);
      setUnlockedShipsIds(updatedUnlocked);
      
      localStorage.setItem('cosmic_total_gems', String(newGemsVal));
      localStorage.setItem('cosmic_unlocked_ships', JSON.stringify(updatedUnlocked));
      
      playSound('powerup'); // Buy sound cue
    }
  };

  // Next power-up unlock cost: starts at 500, +500 per unlocked power-up beyond Shield
  const extraUnlockedPowerupsCount = unlockedPowerups.filter(p => p !== 'shield').length;
  const nextPowerupUnlockCost = 500 + extraUnlockedPowerupsCount * 500;

  // Handle Unlocking a Power-up in the Atelier (strictly sequential)
  const handleUnlockPowerup = (type: keyof UpgradesState) => {
    const idx = POWERUP_UNLOCK_ORDER.indexOf(type);
    if (idx <= 0) return;
    const prerequisitesMet = POWERUP_UNLOCK_ORDER.slice(0, idx).every(prev => unlockedPowerups.includes(prev));
    if (!prerequisitesMet) return;

    if (!unlockedPowerups.includes(type) && totalGems >= nextPowerupUnlockCost) {
      const newGemsVal = totalGems - nextPowerupUnlockCost;
      const updated = [...unlockedPowerups, type];
      setTotalGems(newGemsVal);
      setUnlockedPowerups(updated);
      localStorage.setItem('cosmic_total_gems', String(newGemsVal));
      localStorage.setItem('spacefury_unlocked_powerups', JSON.stringify(updated));
      playSound('powerup');
    }
  };

  // Check if ALL initial power-ups are unlocked and 100% maxed out (5/5 on every stat)
  const areAllClassicPowerupsMaxed =
    POWERUP_UNLOCK_ORDER.every((p) => unlockedPowerups.includes(p)) &&
    upgrades.shield.duration >= 5 && upgrades.shield.spawn >= 5 && upgrades.shield.power >= 5 &&
    upgrades.magnet.duration >= 5 && upgrades.magnet.spawn >= 5 && upgrades.magnet.power >= 5 &&
    upgrades.slowmo.duration >= 5 && upgrades.slowmo.spawn >= 5 && upgrades.slowmo.power >= 5 &&
    upgrades.repair.spawn >= 5 && upgrades.repair.power >= 5 &&
    upgrades.shoot.duration >= 5 && upgrades.shoot.spawn >= 5 && upgrades.shoot.power >= 5 &&
    upgrades.bomb.power >= 5 &&
    upgrades.mine.power >= 5 && (upgrades.mine.damage || 1) >= 5;

  // Handle sequential purchase of Super Power-Ups once all classic power-ups are maxed
  const handleBuySuperPowerup = (type: PowerUpType) => {
    if (!areAllClassicPowerupsMaxed) return;
    const idx = SUPER_POWERUP_ORDER.indexOf(type);
    if (idx < 0 || superPowerups.includes(type)) return;
    const prerequisitesMet = SUPER_POWERUP_ORDER.slice(0, idx).every((prev) => superPowerups.includes(prev));
    if (!prerequisitesMet) return;
    const cost = SUPER_POWERUP_COSTS[type];
    if (!cost || totalGems < cost) return;

    const newGemsVal = totalGems - cost;
    const updatedSuper = [...superPowerups, type];
    const updatedActiveSuper = activeSuperPowerups.includes(type)
      ? activeSuperPowerups
      : [...activeSuperPowerups, type];
    setTotalGems(newGemsVal);
    setSuperPowerups(updatedSuper);
    setActiveSuperPowerups(updatedActiveSuper);
    localStorage.setItem('cosmic_total_gems', String(newGemsVal));
    localStorage.setItem('spacefury_super_powerups', JSON.stringify(updatedSuper));
    localStorage.setItem('spacefury_active_super_powerups', JSON.stringify(updatedActiveSuper));
    playSound('powerup');
  };

  // Toggle between Classic power-up and purchased Super Power-Up version (mutually exclusive per power-up)
  const handleToggleSuperPowerup = (type: PowerUpType, useSuper: boolean) => {
    if (!superPowerups.includes(type)) return;
    const isCurrentlySuper = activeSuperPowerups.includes(type);
    if (isCurrentlySuper === useSuper) return;

    const updatedActiveSuper = useSuper
      ? [...activeSuperPowerups, type]
      : activeSuperPowerups.filter((item) => item !== type);
    setActiveSuperPowerups(updatedActiveSuper);
    localStorage.setItem('spacefury_active_super_powerups', JSON.stringify(updatedActiveSuper));
    playSound('collect');
  };

  // Handle Individual Ship Upgrade (Lv1: 10000, Lv2: 15000, Lv3: 20000, Lv4: 25000, Lv5: 30000, Lv6: 35000)
  const handleUpgradeShip = (shipId: string) => {
    const currentLvl = shipUpgrades[shipId] || 0;
    if (currentLvl >= 6 || !unlockedShipsIds.includes(shipId)) return;
    const cost =
      currentLvl === 0 ? 10000
      : currentLvl === 1 ? 15000
      : currentLvl === 2 ? 20000
      : currentLvl === 3 ? 25000
      : currentLvl === 4 ? 30000
      : 35000;
    if (totalGems >= cost) {
      const newGemsVal = totalGems - cost;
      const updatedShipUpgrades = {
        ...shipUpgrades,
        [shipId]: currentLvl + 1
      };
      setTotalGems(newGemsVal);
      setShipUpgrades(updatedShipUpgrades);
      localStorage.setItem('cosmic_total_gems', String(newGemsVal));
      localStorage.setItem('spacefury_ship_upgrades', JSON.stringify(updatedShipUpgrades));
      playSound('powerup');
    }
  };

  // Handle Buying Power-up Upgrades in the Atelier
  const handleUpgradePowerup = (type: keyof UpgradesState, stat: 'duration' | 'spawn' | 'power' | 'damage', cost: number) => {
    if (!unlockedPowerups.includes(type)) return;
    const currentVal = upgrades[type]?.[stat] || 1;
    const expectedCost = stat === 'damage' ? 100 + (currentVal - 1) * 100 : cost;
    if (totalGems >= expectedCost) {
      if (currentVal < 5) {
        const newGemsVal = totalGems - expectedCost;
        const updatedUpgrades = {
          ...upgrades,
          [type]: {
            ...upgrades[type],
            [stat]: currentVal + 1
          }
        };
        setTotalGems(newGemsVal);
        setUpgrades(updatedUpgrades);
        localStorage.setItem('cosmic_total_gems', String(newGemsVal));
        localStorage.setItem('spacex_upgrades', JSON.stringify(updatedUpgrades));
        playSound('powerup');
      }
    }
  };

  // Turn Sound On/Off
  const handleToggleSound = () => {
    setSoundEnabledState((prev) => !prev);
  };

  const hasSavedRunRef = useRef<boolean>(false);

  // Commit session score & emeralds once per run (used by both Game Over and Pause -> Return to Menu)
  const commitRunRewards = (finalScore: number, finalGems: number): boolean => {
    if (hasSavedRunRef.current) return false;
    hasSavedRunRef.current = true;

    const cleanFinalScore = Math.max(0, Math.floor(finalScore || 0));
    const cleanFinalGems = Math.max(0, Math.floor(finalGems || 0));
    const isNewRecord = cleanFinalScore > bestScore;
    const nextBest = isNewRecord ? cleanFinalScore : bestScore;
    const nextTotalGems = totalGems + cleanFinalGems;

    if (isNewRecord) {
      setBestScore(nextBest);
    }
    if (cleanFinalGems > 0) {
      setTotalGems(nextTotalGems);
    }

    saveUserProgress(
      username,
      nextTotalGems,
      nextBest,
      unlockedShipsIds,
      selectedShipIndex,
      upgrades,
      usedPromoCodes,
      unlockedPowerups,
      shipUpgrades,
      superPowerups,
      activeSuperPowerups
    );

    return isNewRecord;
  };

  const activeShip = SHIPS[selectedShipIndex] || SHIPS[0];
  const activeShipLevel = shipUpgrades?.[activeShip?.id ?? ''] || 0;
  const isRaidUnlocked = activeShipLevel >= 2;

  // Start active takeoff in the chosen game mode
  const handleStartGame = (modeOverride?: GameMode) => {
    const modeToStart = modeOverride ?? selectedGameMode;
    if (modeToStart === 'raid' && !isRaidUnlocked) return;

    setSelectedGameMode(modeToStart);
    hasSavedRunRef.current = false;
    setCurrentScore(0);
    setCurrentGems(0);
    setCurrentIntegrity(100);
    setCurrentWave(1);
    setIsNewRecordThisRun(false);
    setIsPaused(false);
    setPowerupDurations({ shield: 0, magnet: 0, slowmo: 0, shoot: 0 });
    setRunId((prev) => prev + 1);
    
    setGameState('playing');
  };

  // Handle collision collapse
  const handleGameOver = (finalScore: number, finalGems: number) => {
    const isNewRec = commitRunRewards(finalScore, finalGems);
    setIsNewRecordThisRun(isNewRec);
    setGameState('gameover');
  };

  // Handle exiting an in-progress run via the Pause menu
  const handleExitFromPause = () => {
    playSound('collect');
    commitRunRewards(currentScore, currentGems);
    setIsPaused(false);
    setPowerupDurations({ shield: 0, magnet: 0, slowmo: 0, shoot: 0 });
    setGameState('menu');
  };

  // High velocity callbacks from canvas engine
  const handleUpdateStats = (score: number, gems: number, integrity: number) => {
    setCurrentScore(Math.floor(score));
    setCurrentGems(Math.floor(gems));
    setCurrentIntegrity(Math.floor(integrity));
  };

  // Powerup status reports from 2D thread
  const handlePowerUpStatus = (powerUp: string, duration: number) => {
    setPowerupDurations((prev) =>
      prev[powerUp as keyof typeof prev] === duration
        ? prev
        : {
            ...prev,
            [powerUp]: duration,
          }
    );
  };

  // Promo Code verification & award system
  const handleApplyPromoCode = (code: string) => {
    const cleanCode = code.trim().toLowerCase();

    if (cleanCode === 'jspace14v') {
      setTotalGems(prev => prev + 8000);
      setUnlockedShipsIds(prev => prev.includes('phoenix-vert') ? prev : [...prev, 'phoenix-vert']);
      playSound('powerup');
      return { 
        success: true, 
        message: 'Félicitations ! Vous avez déverrouillé le "Phoenix Vert" et obtenu 8000 Émeraudes ! 🚀✨' 
      };
    } 
    
    if (cleanCode === 'dapp12b') {
      setTotalGems(prev => prev + 8000);
      setUnlockedShipsIds(prev => prev.includes('eclair-diamant') ? prev : [...prev, 'eclair-diamant']);
      playSound('powerup');
      return { 
        success: true, 
        message: 'Félicitations ! Vous avez déverrouillé l’"Éclair Diamant" et obtenu 8000 Émeraudes ! ⚡💎' 
      };
    } 
    
    if (cleanCode === 'money@dj24') {
      setTotalGems(prev => prev + 1500);
      playSound('powerup');
      return { 
        success: true, 
        message: 'Félicitations ! Vous avez obtenu 1500 Émeraudes supplémentaires ! 💚💰' 
      };
    }

    return { success: false, message: 'Code promo invalide.' };
  };

  // Helper formatting score with sleek zeros
  const formatScore = (val: number) => {
    return String(val).padStart(5, '0');
  };

  const activeWeapon = {
    'neon-cyan': { type: 'FUSION MONO-LASER', action: 'Faisceau colossal continu' },
    'neon-pink': { type: 'DOUBLE FULGURANCE', action: 'Double-tir rose azimuté' },
    'neon-gold': { type: 'TRIPLE ONDE SACRÉE', action: 'Ondes de choc dorées' },
    'pinkie-jet': { type: 'RAFALE ROSE', action: '3 rafales continues roses' },
    'phoenix-vert': { type: 'BURST PLASMA QUADRUPLE', action: '4 rangées de plasma vert haute énergie' },
    'eclair-diamant': { type: 'ÉCLAIR PERFORANT', action: 'Lasers traversant obstacles' },
    'orion-jet': { type: 'TRIPLE INCENDIAIRE', action: 'Tir triple incendiaire' },
    'faucon-4': { type: 'QUADRUPLE LOURD', action: 'Projectiles blancs massifs' },
    'split-fire': { type: 'TRIPLE SUR-CADENCÉ', action: 'Tir triple sur-cadencé' },
    'fire-light': { type: 'QUADRUPLE FEU ROUGE', action: '4 rafales continues feu rouge vif' }
  }[activeShip.id] || { type: 'LASER UNIFIÉ', action: 'Surcharges de plasma standard' };

  return (
    <div className="w-full h-[100dvh] overflow-hidden bg-[#070716] flex items-center justify-center gap-6 relative select-none p-0 md:p-4 text-slate-100 font-rajdhani">
      
      {/* BACKGROUND GRAPHIC ORNAMENT FOR DESKTOP SESSIONS */}
      <div className="absolute inset-0 z-0 opacity-15 pointer-events-none hidden md:block overflow-hidden">
        <div className="absolute top-[20%] left-[10%] w-[380px] h-[380px] bg-cyan-700/30 rounded-full blur-[120px] animate-pulse" />
        <div className="absolute bottom-[20%] right-[10%] w-[420px] h-[420px] bg-pink-700/30 rounded-full blur-[140px] animate-pulse" style={{ animationDuration: '8s' }} />
      </div>

      {/* LEFT SIDEBAR: INSTRUMENTS DE BORD / COCKPIT COUPLING (Only on lg screens) */}
      <div className="hidden lg:flex flex-col justify-between w-64 h-[95dvh] max-h-[860px] bg-[#050514]/95 border border-cyan-500/20 p-5 rounded-3xl shadow-xl shadow-cyan-950/20 shrink-0 select-none overflow-hidden relative">
        {/* Tech Corner brackets */}
        <div className="absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-cyan-500/40" />
        <div className="absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-cyan-500/10" />
        <div className="absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 border-cyan-500/10" />
        <div className="absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 border-cyan-500/40" />
        
        {/* TOP STATUS HEADER */}
        <div>
          <div className="flex items-center gap-2 mb-1.5">
            <span className="w-2 h-2 rounded-full bg-cyan-500 animate-ping" />
            <h3 className="font-orbitron font-black text-xs tracking-widest text-cyan-400">
              CONSOLE PILOTE
            </h3>
          </div>
          <div className="text-[10px] text-slate-400 font-mono flex flex-col gap-1 border-b border-slate-900 pb-3">
            <div className="flex justify-between">
              <span>HULL STATUS :</span>
              <span className={currentIntegrity <= 25 ? 'text-red-500 animate-pulse font-bold' : 'text-cyan-400'}>
                {gameState === 'playing' ? `${currentIntegrity}%` : 'DOCKING_OK'}
              </span>
            </div>
            <div className="flex justify-between">
              <span>PILOT :</span>
              <span className="text-white font-semibold truncate max-w-[100px]">
                {username || 'ANONYMOUS'}
              </span>
            </div>
            <div className="flex justify-between">
              <span>TIME TCK :</span>
              <span className="text-cyan-300">{timeString || '00:00:00'}</span>
            </div>
            <div className="flex justify-between">
              <span>SIGNAL :</span>
              <span className="text-emerald-400">ONLINE // SECURE</span>
            </div>
          </div>
        </div>

        {/* SHIP HOLOGRAPHIC DIAGNOSTIC */}
        <div className="my-3">
          <div className="text-[10px] font-orbitron font-bold text-slate-500 tracking-wider mb-2 uppercase">
            REPRÉSENTATION HOLOGRAPHIQUE
          </div>
          
          <div className="w-full aspect-video border border-slate-800/80 rounded-2xl bg-slate-950/85 relative flex flex-col justify-center items-center p-2 overflow-hidden shadow-inner group">
            {/* Hologram horizontal line scanlines overlay */}
            <div className="absolute inset-0 bg-[linear-gradient(rgba(18,16,16,0)_50%,rgba(0,0,0,0.25)_50%)] bg-[length:100%_4px] pointer-events-none opacity-20" />
            
            <motion.div
              key={activeShip.id}
              animate={{ 
                y: [0, -6, 0],
                rotate: [0, 4, -4, 0],
                filter: [
                  `drop-shadow(0 0 6px ${activeShip.color}aa)`,
                  `drop-shadow(0 0 15px ${activeShip.glow})`,
                  `drop-shadow(0 0 6px ${activeShip.color}aa)`
                ]
              }}
              transition={{ repeat: Infinity, duration: 4.5, ease: "easeInOut" }}
              className="z-10 flex items-center justify-center transform scale-110"
            >
              <svg width="100" height="54" viewBox="0 0 120 64" fill="none" xmlns="http://www.w3.org/2000/svg">
                <motion.path 
                  animate={{ opacity: [0.7, 1.0, 0.7], scaleX: [0.95, 1.3, 0.95] }}
                  transition={{ repeat: Infinity, duration: 0.12 }}
                  d="M12 32 L2 27 L2 37 Z" 
                  fill={activeShip.color} 
                />
                <path d="M14 32 L8 30 L8 34 Z" fill="#ffffff" />
                <path d="M15 22 Q45 13 85 23 L98 32 L85 41 Q45 51 15 42 Z" fill="#0b0f19" stroke={activeShip.color} strokeWidth="3.2" />
                <path d="M42 20 L22 2 L38 2 L56 18 Z" fill={activeShip.color} />
                <path d="M42 44 L22 62 L38 62 L56 46 Z" fill={activeShip.color} />
                <path d="M30 32 L80 32" stroke={activeShip.glow} strokeWidth="3" strokeLinecap="round" />
                <path d="M68 23 Q78 25 86 32 Q78 39 68 41 Z" fill="#ffffff" opacity="0.9" />
              </svg>
            </motion.div>
            
            <div className="absolute bottom-1.5 left-2 right-2 flex justify-between items-center text-[8px] font-mono tracking-widest text-slate-500">
              <span>HOLO_REG: {activeShip.id.toUpperCase()}</span>
              <span className="animate-pulse" style={{ color: activeShip.color }}>SCANNING...</span>
            </div>
          </div>
        </div>

        {/* SHIP SPECIFICATIONS CARD */}
        <div className="flex flex-col gap-2 bg-slate-900/30 p-3 rounded-2xl border border-slate-900">
          <div className="flex items-center gap-1.5">
            <Cpu className="w-3.5 h-3.5 text-cyan-400" />
            <span className="text-[10px] font-orbitron font-extrabold tracking-widest text-slate-400">CARACTÉRISTIQUES</span>
          </div>
          <div className="text-[11px] leading-relaxed">
            <div className="text-white font-bold">{activeShip.name}</div>
            <div className="text-cyan-400 font-mono text-[9px] uppercase tracking-wider mb-1.5">{activeWeapon.type}</div>
            <div className="text-slate-400 text-[10px]">
              <span className="text-amber-400 font-bold">TALENT ULTIME :</span><br />
              {activeWeapon.action}
            </div>
          </div>
        </div>

        {/* LOG BOOK / STATS AT BOTTOM */}
        <div className="border-t border-slate-900 pt-3 flex flex-col gap-2 mt-auto">
          <div className="flex justify-between items-center text-[11px]">
            <span className="text-slate-400 flex items-center gap-1">
              <Trophy className="w-3 h-3 text-amber-500" /> MEILLEUR SCORE :
            </span>
            <span className="font-orbitron font-black text-cyan-400">{bestScore}</span>
          </div>
          <div className="flex justify-between items-center text-[11px]">
            <span className="text-slate-400 flex items-center gap-1">
              <Gem className="w-3 h-3 text-emerald-400" /> ÉMERAUDES GLOBAL :
            </span>
            <span className="font-orbitron font-black text-emerald-400">{totalGems}</span>
          </div>
        </div>
      </div>

      {/* COMPACT CABINET GAME CONTAINER ASPECT RATIO */}
      <div 
        id="game-container" 
        className="relative w-full max-w-md h-full md:max-h-[860px] md:h-[95dvh] bg-slate-950 md:rounded-3xl md:border md:border-cyan-500/50 overflow-hidden flex flex-col justify-between p-4 neon-border shadow-2xl relative"
      >
        
        {/* DYNAMIC CANVAS ENGINE */}
        {multiplayerState ? (
          <MultiplayerGameCanvas
            mode={multiplayerState.mode}
            gameMode={multiplayerState.gameMode}
            roomCode={multiplayerState.roomCode}
            isHost={multiplayerState.isHost}
            initialPlayers={multiplayerState.players}
            ws={multiplayerState.ws}
            myUsername={username || 'Pilote'}
            activeShip={activeShip}
            upgrades={upgrades}
            unlockedPowerups={unlockedPowerups}
            superPowerups={activeSuperPowerups}
            shipUpgradeLevel={shipUpgrades[activeShip.id] || 0}
            difficulty="medium"
            onUpdateStats={handleUpdateStats}
            onGameOver={(finalScore, finalGems) => {
              commitRunRewards(finalScore, finalGems);
              if (multiplayerState.ws.readyState === WebSocket.OPEN) {
                multiplayerState.ws.close();
              }
              setMultiplayerState(null);
              setGameState('menu');
            }}
          />
        ) : (
          <GameCanvas
            isPlaying={gameState === 'playing' && !isPaused}
            isPaused={gameState === 'playing' && isPaused}
            runId={runId}
            activeShip={activeShip}
            upgrades={upgrades}
            unlockedPowerups={unlockedPowerups}
            superPowerups={activeSuperPowerups}
            shipUpgradeLevel={shipUpgrades[activeShip.id] || 0}
            gameMode={selectedGameMode}
            onGameOver={handleGameOver}
            onUpdateStats={handleUpdateStats}
            onPowerUpStatus={handlePowerUpStatus}
            onWaveChange={setCurrentWave}
            difficulty="medium"
          />
        )}

        {/* HUD TELEMETRY LAYER (VISIBLE ONLY WHEN FLYING) */}
        {gameState === 'playing' && !multiplayerState && (
          <div className="relative z-10 w-full flex flex-col justify-between h-full pointer-events-none">
                        {/* TOP METRIC DECK ROW */}
            <div className="w-full flex justify-between items-center bg-slate-950/40 p-1.5 rounded-2xl backdrop-blur-sm border border-slate-900/40">
              {/* Telemetry Ticker Score */}
              <div className="bg-slate-950/80 backdrop-blur-md border border-slate-800/80 px-3 py-1 rounded-xl flex flex-col pointer-events-auto shadow-[0_4px_10px_rgba(0,0,0,0.4)]">
                <span className="text-slate-500 text-[8px] tracking-widest uppercase font-black">
                  SCORE
                </span>
                <span id="score-val" className="font-orbitron font-black text-xs text-cyan-400 tracking-wide">
                  {formatScore(currentScore)}
                </span>
              </div>

              {/* PAUSE BUTTON (Center Item) */}
              <button
                onClick={() => {
                  playSound('collect');
                  setIsPaused(!isPaused);
                }}
                className="w-12 h-12 rounded-full flex items-center justify-center bg-slate-950/95 border-2 border-cyan-500/50 text-cyan-400 pointer-events-auto hover:bg-cyan-950 text-xl font-bold transition-all shadow-[0_0_15px_rgba(6,182,212,0.3)] cursor-pointer active:scale-90"
                title="Pause"
              >
                {isPaused ? (
                  <Play className="w-5 h-5 text-emerald-400 animate-pulse" fill="currentColor" />
                ) : (
                  <Pause className="w-5 h-5 text-cyan-400" fill="currentColor" />
                )}
              </button>

              {/* Gemstone collection counters */}
              <div className="bg-slate-950/80 backdrop-blur-md border border-slate-800/80 px-3 py-1 rounded-xl flex flex-col items-end pointer-events-auto shadow-[0_4px_10px_rgba(0,0,0,0.4)]">
                <span className="text-slate-500 text-[8px] tracking-widest uppercase font-black">
                  ÉMERAUDES
                </span>
                <span id="gems-val" className="font-orbitron font-black text-xs text-emerald-400 flex items-center gap-1 tracking-wide">
                  <Gem className="w-3.5 h-3.5 text-emerald-400" />
                  {currentGems}
                </span>
              </div>
            </div>

            {/* Raid Mode Wave Bar */}
            {selectedGameMode === 'raid' && (
              <div className="w-full flex items-center justify-between px-3 py-1.5 mt-1.5 rounded-xl bg-slate-950/75 border border-red-500/35 text-[11px] font-orbitron">
                <span className="font-black text-red-400 uppercase tracking-wider tabular-nums">
                  Raid · Vague {currentWave}
                </span>
                <span className="font-bold text-emerald-400 tabular-nums">
                  Palier +5 000 💎 : Vague {Math.ceil(currentWave / 5) * 5}
                </span>
              </div>
            )}

            {/* Active Multiplier Counts / Badges Row */}
            <div id="bonus-indicator" className="w-full flex flex-col gap-1.5 py-1 items-center mt-1.5 min-h-[44px]">
              <AnimatePresence>
                {powerupDurations.shield > 0 && (
                  <motion.div
                    key="shield-dur"
                    initial={{ scale: 0.6, opacity: 0, y: -10 }}
                    animate={{ scale: 1, opacity: 1, y: 0 }}
                    exit={{ scale: 0.6, opacity: 0 }}
                    className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-cyan-950/90 border border-cyan-400 text-cyan-300 font-orbitron font-extrabold text-[9px] tracking-wider uppercase backdrop-blur shadow-[0_0_10px_rgba(34,211,238,0.2)] pointer-events-auto"
                  >
                    <Shield className="w-3.5 h-3.5 text-cyan-400 animate-pulse" />
                    BOUCLIER 🛡️ : {powerupDurations.shield}s
                  </motion.div>
                )}
                {powerupDurations.magnet > 0 && (
                  <motion.div
                    key="magnet-dur"
                    initial={{ scale: 0.6, opacity: 0, y: -10 }}
                    animate={{ scale: 1, opacity: 1, y: 0 }}
                    exit={{ scale: 0.6, opacity: 0 }}
                    className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-amber-950/90 border border-amber-400 text-amber-300 font-orbitron font-extrabold text-[9px] tracking-wider uppercase backdrop-blur shadow-[0_0_10px_rgba(245,158,11,0.2)] pointer-events-auto"
                  >
                    <Magnet className="w-3.5 h-3.5 text-amber-400" />
                    AIMANT 🧲 : {powerupDurations.magnet}s
                  </motion.div>
                )}
                {powerupDurations.slowmo > 0 && (
                  <motion.div
                    key="slowmo-dur"
                    initial={{ scale: 0.6, opacity: 0, y: -10 }}
                    animate={{ scale: 1, opacity: 1, y: 0 }}
                    exit={{ scale: 0.6, opacity: 0 }}
                    className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-purple-950/90 border border-purple-400 text-purple-300 font-orbitron font-extrabold text-[9px] tracking-wider uppercase backdrop-blur shadow-[0_0_10px_rgba(168,85,247,0.2)] pointer-events-auto"
                  >
                    <Clock className="w-3.5 h-3.5 text-purple-400" />
                    RALENTI ⏱️ : {powerupDurations.slowmo}s
                  </motion.div>
                )}
                {powerupDurations.shoot > 0 && (
                  <motion.div
                    key="shoot-dur"
                    initial={{ scale: 0.6, opacity: 0, y: -10 }}
                    animate={{ scale: 1, opacity: 1, y: 0 }}
                    exit={{ scale: 0.6, opacity: 0 }}
                    className="flex items-center gap-1.5 px-2 py-1 rounded-lg bg-red-950/90 border border-red-500 text-red-300 font-orbitron font-extrabold text-[9px] tracking-wider uppercase backdrop-blur shadow-[0_0_10px_rgba(239,68,68,0.2)] pointer-events-auto"
                  >
                    <Zap className="w-3.5 h-3.5 text-red-400 animate-pulse" />
                    TIR LASER 💥 : {powerupDurations.shoot}s
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* LOWER HULL INTEGRITY DECK PANEL */}
            <div className="w-full mb-1 mt-auto pointer-events-auto">
              <div className="bg-slate-950/80 backdrop-blur-md border border-slate-800/80 p-2.5 rounded-xl w-full flex items-center justify-between gap-3 shadow-[0_-4px_12px_rgba(0,0,0,0.4)] relative overflow-hidden">
                {/* Visual red edge warnings for severe statuses */}
                {currentIntegrity <= 25 && (
                  <div className="absolute inset-0 border border-red-500/50 bg-red-500/5 pointer-events-none animate-pulse" />
                )}
                
                <span className={`text-[12px] uppercase font-bold tracking-widest flex items-center gap-1.5 shrink-0 ${currentIntegrity <= 25 ? 'text-red-400 animate-pulse' : 'text-slate-300'}`}>
                  <Shield className="w-4 h-4 text-cyan-400" />
                  INTÉGRITÉ
                </span>
                
                {/* Colored Dynamic percentage state slider */}
                <div className="flex-1 bg-slate-950 h-3 rounded-full overflow-hidden border border-slate-800 relative">
                  <motion.div 
                    initial={{ width: "100%" }}
                    animate={{ width: `${currentIntegrity}%` }}
                    transition={{ duration: 0.15 }}
                    className={`h-full rounded-full transition-colors duration-300 ${
                      currentIntegrity > 55 
                        ? 'bg-gradient-to-r from-emerald-500 to-green-400' 
                        : currentIntegrity > 25 
                          ? 'bg-gradient-to-r from-yellow-500 to-amber-400' 
                          : 'bg-gradient-to-r from-red-600 to-red-500 animate-pulse'
                    }`}
                  />
                </div>
                
                <span className={`text-[11px] font-orbitron font-extrabold tracking-widest shrink-0 ${currentIntegrity <= 25 ? 'text-red-400 animate-pulse' : 'text-slate-300'}`}>
                  {currentIntegrity}%
                </span>
              </div>
            </div>

          </div>
        )}

        {/* OVERLAYS SYSTEM WITH ANTIMATION FLOWS */}
        <AnimatePresence mode="wait">
          {/* Pause overlay */}
          {isPaused && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              transition={{ duration: 0.3 }}
              className="absolute inset-0 bg-slate-950/95 z-20 flex flex-col justify-between p-6 text-white text-center layout-container"
            >
              {/* HEADER AREA */}
              <div className="mt-12 flex flex-col items-center">
                <motion.div
                  animate={{ scale: [1, 1.06, 1] }}
                  transition={{ repeat: Infinity, duration: 2.5, ease: "easeInOut" }}
                  className="mb-4 flex items-center justify-center w-20 h-20 rounded-full bg-cyan-900/45 border-4 border-cyan-500 shadow-[0_0_20px_rgba(6,182,212,0.45)]"
                >
                  <Pause className="w-8 h-8 text-cyan-400" fill="currentColor" />
                </motion.div>
                
                <h2 className="text-3xl font-black font-orbitron text-cyan-400 tracking-wider">
                  VOL EN PAUSE
                </h2>
                <p className="text-slate-400 text-sm mt-1.5 max-w-xs leading-relaxed px-2">
                  La progression de votre vaisseau stellaire est suspendue temporairement.
                </p>
              </div>

              {/* DETAILED STATS CARD */}
              <motion.div 
                initial={{ y: 20, opacity: 0 }}
                animate={{ y: 0, opacity: 1 }}
                transition={{ delay: 0.15 }}
                className="my-6 space-y-4 bg-[#090b16]/90 border border-slate-800 p-5 rounded-2xl max-w-xs mx-auto w-full backdrop-blur-sm shadow-[0_4px_22px_rgba(0,0,0,0.6)]"
              >
                {/* CURRENT SCORE */}
                <div className="flex justify-between items-center px-1">
                  <span className="text-slate-400 font-medium text-sm">Score actuel :</span>
                  <span className="font-orbitron font-black text-2xl text-cyan-400">
                    {currentScore.toLocaleString()}
                  </span>
                </div>

                {/* EMERALDS COLLECTED */}
                <div className="flex justify-between items-center px-1">
                  <span className="text-slate-400 font-medium text-sm">Émeraudes en soute :</span>
                  <span className="font-orbitron font-black text-xl text-emerald-400 flex items-center gap-1">
                    <Gem className="w-4 h-4 text-emerald-400 animate-pulse" />
                    {currentGems}
                  </span>
                </div>

                <div className="border-t border-slate-800 my-2"></div>

                {/* ACTIVE SHIP & MODE DETAIL */}
                <div className="flex justify-between items-center px-1 py-0.5">
                  <span className="text-slate-400 font-semibold text-xs">Niveau :</span>
                  <span className={`font-orbitron font-bold text-xs uppercase tracking-wider tabular-nums ${selectedGameMode === 'raid' ? 'text-red-400' : 'text-cyan-300'}`}>
                    {selectedGameMode === 'raid' ? `Raid · Vague ${currentWave}` : 'Infini'}
                  </span>
                </div>
                <div className="flex justify-between items-center px-1 py-0.5">
                  <span className="text-slate-400 font-semibold text-xs">Vaisseau piloté :</span>
                  <span className="text-cyan-300 font-orbitron font-bold text-xs uppercase tracking-widest">
                    {activeShip.name}
                  </span>
                </div>
              </motion.div>

              {/* ACTION CONTROLS PANEL */}
              <div className="space-y-3 max-w-xs mx-auto w-full pb-6">
                {/* Resume playing button */}
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => {
                    playSound('collect');
                    setIsPaused(false);
                  }}
                  className="w-full bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-orbitron font-black text-lg py-4 rounded-xl shadow-lg shadow-cyan-500/20 transition-all uppercase tracking-widest border border-cyan-300/30 flex items-center justify-center gap-2 cursor-pointer"
                >
                  REPRENDRE LE VOL
                  <Play className="w-5 h-5 text-white" fill="currentColor" />
                </motion.button>

                {/* Exit back to hangar (saves collected emeralds and best score) */}
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={handleExitFromPause}
                  className="w-full bg-slate-900/80 hover:bg-slate-800 text-slate-300 font-semibold py-3 rounded-xl transition-all border border-slate-800 flex items-center justify-center gap-2 cursor-pointer"
                >
                  RETOUR AU MENU
                </motion.button>
              </div>
              
              {/* Bottom spacer for layout balance */}
              <div></div>
            </motion.div>
          )}

          {gameState === 'menu' && (
            <MainMenu
              key="menu"
              ships={SHIPS}
              selectedShipIndex={selectedShipIndex}
              unlockedShipsIds={unlockedShipsIds}
              totalGems={totalGems}
              bestScore={bestScore}
              soundEnabled={soundEnabled}
              upgrades={upgrades}
              unlockedPowerups={unlockedPowerups}
              superPowerups={superPowerups}
              activeSuperPowerups={activeSuperPowerups}
              areAllClassicPowerupsMaxed={areAllClassicPowerupsMaxed}
              onBuySuperPowerup={handleBuySuperPowerup}
              onToggleSuperPowerup={handleToggleSuperPowerup}
              nextPowerupUnlockCost={nextPowerupUnlockCost}
              onUnlockPowerup={handleUnlockPowerup}
              shipUpgrades={shipUpgrades}
              onUpgradeShip={handleUpgradeShip}
              onUpgradePowerup={handleUpgradePowerup}
              onSelectShip={handleSelectShip}
              onBuyShip={handleBuyShip}
              onStartGame={() => {
                playSound('powerup');
                handleStartGame('infinite');
              }}
              isRaidUnlocked={isRaidUnlocked}
              onStartRaid={() => {
                playSound('powerup');
                handleStartGame('raid');
              }}
              onToggleSound={handleToggleSound}
              username={username}
              onOpenAccount={() => setIsAccountOpen(true)}
              onOpenMultiplayer={() => setIsMultiplayerOpen(true)}
            />
          )}

          {gameState === 'gameover' && (
            <GameOver
              key="gameover"
              score={currentScore}
              gems={currentGems}
              isNewRecord={isNewRecordThisRun}
              gameMode={selectedGameMode}
              wave={currentWave}
              onRestart={() => handleStartGame(selectedGameMode)}
              onHome={() => setGameState('menu')}
            />
          )}
        </AnimatePresence>

        {/* ACCOUNT MANAGER DIALOG */}
        <AccountManager
          isOpen={isAccountOpen}
          onClose={() => setIsAccountOpen(false)}
          username={username}
          totalGems={totalGems}
          bestScore={bestScore}
          onLogin={(name) => {
            setUsername(name);
            localStorage.setItem('spacefury_username', name);
            loadUserProgress(name);
          }}
          onLogout={() => {
            setUsername(null);
            localStorage.removeItem('spacefury_username');
          }}
          onRebirth={handleRebirth}
          onApplyPromoCode={handleApplyPromoCode}
        />

        {/* MULTIPLAYER HUB DIALOG */}
        {isMultiplayerOpen && username && (
          <MultiplayerMenu
            username={username}
            selectedShipId={activeShip.id}
            shipUpgradeLevel={shipUpgrades[activeShip.id] || 0}
            onClose={() => setIsMultiplayerOpen(false)}
            onStartMultiplayerGame={(mode, roomCode, isHost, players, ws, gameMode) => {
              hasSavedRunRef.current = false;
              setSelectedGameMode(gameMode);
              setCurrentScore(0);
              setCurrentGems(0);
              setCurrentIntegrity(100);
              setIsMultiplayerOpen(false);
              setMultiplayerState({
                mode,
                gameMode,
                roomCode,
                isHost,
                players,
                ws
              });
            }}
          />
        )}

      </div>

      {/* RIGHT SIDEBAR: UPGRADES WORKSHOP & CONTROLS STATION (Only on lg screens) */}
      <div className="hidden lg:flex flex-col justify-between w-64 h-[95dvh] max-h-[860px] bg-[#050514]/95 border border-pink-500/20 p-5 rounded-3xl shadow-xl shadow-pink-950/20 shrink-0 select-none overflow-hidden relative">
        {/* Tech Corner brackets */}
        <div className="absolute top-0 left-0 w-4 h-4 border-t-2 border-l-2 border-pink-500/40" />
        <div className="absolute top-0 right-0 w-4 h-4 border-t-2 border-r-2 border-pink-500/10" />
        <div className="absolute bottom-0 left-0 w-4 h-4 border-b-2 border-l-2 border-pink-500/10" />
        <div className="absolute bottom-0 right-0 w-4 h-4 border-b-2 border-r-2 border-pink-500/40" />

        {/* WORKSHOP LEVEL INDICATOR */}
        <div>
          <div className="flex items-center gap-2 mb-2">
            <Activity className="w-3.5 h-3.5 text-pink-400" />
            <h3 className="font-orbitron font-black text-xs tracking-widest text-pink-400">
              ATELIER D'ARMES
            </h3>
          </div>
          
          <div className="flex flex-col gap-3">
            {[
              { label: 'Bouclier 🛡️', lvl: upgrades.shield.duration },
              { label: 'Aimant 🧲', lvl: upgrades.magnet.power },
              { label: 'Ralenti ⏱️', lvl: upgrades.slowmo.power },
              { label: 'Tir Laser ⚡', lvl: upgrades.shoot.power },
              { label: 'Soin 🩹', lvl: upgrades.repair.power },
            ].map((upg, i) => (
              <div key={i} className="text-[10px] font-mono">
                <div className="flex justify-between text-slate-400 mb-1">
                  <span>{upg.label.toUpperCase()}</span>
                  <span className="text-pink-400 font-bold font-orbitron">LVL {upg.lvl}/5</span>
                </div>
                {/* 5-step grid row visualizer */}
                <div className="grid grid-cols-5 gap-1">
                  {[1, 2, 3, 4, 5].map((step) => (
                    <div 
                      key={step} 
                      className={`h-1.5 rounded-sm transition-all duration-300 ${
                        step <= upg.lvl 
                          ? 'bg-pink-500 shadow-[0_0_5px_rgba(236,72,153,0.8)]' 
                          : 'bg-slate-900 border border-slate-800'
                      }`}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* CONTROLS GUIDE STATION */}
        <div className="flex flex-col gap-2.5 bg-slate-900/30 p-3.5 rounded-2xl border border-slate-900/80 my-4">
          <div className="flex items-center gap-1.5 border-b border-slate-900 pb-1.5">
            <Keyboard className="w-3.5 h-3.5 text-pink-400" />
            <span className="text-[10px] font-orbitron font-extrabold tracking-widest text-slate-300">COMMANDES PILOTE</span>
          </div>
          
          <div className="flex flex-col gap-2 text-[11px] text-slate-400">
            <div className="flex items-center justify-between gap-2">
              <span>Se déplacer :</span>
              <div className="flex gap-1">
                <span className="px-1 py-0.5 bg-slate-950 border border-slate-800 rounded text-slate-300 font-bold font-mono text-[9px]">←</span>
                <span className="px-1 py-0.5 bg-slate-950 border border-slate-800 rounded text-slate-300 font-bold font-mono text-[9px]">→</span>
                <span className="px-1 py-0.5 bg-slate-950 border border-slate-800 rounded text-slate-300 font-bold font-mono text-[9px]">↑</span>
                <span className="px-1 py-0.5 bg-slate-950 border border-slate-800 rounded text-slate-300 font-bold font-mono text-[9px]">↓</span>
              </div>
            </div>
            
            <div className="flex items-center justify-between gap-2 text-[9px]">
              <span>Touches clavier :</span>
              <span className="text-white font-mono font-bold bg-slate-950 border border-slate-800 px-1.5 py-0.5 rounded">Z Q S D</span>
            </div>

            <div className="flex items-center justify-between gap-2">
              <span>Tirer Ultimate :</span>
              <span className="text-white font-mono font-bold bg-slate-950 border border-slate-800 px-2 py-0.5 rounded text-[9px]">ESPACE</span>
            </div>

            <div className="text-[9px] text-slate-500 italic mt-1 leading-normal border-t border-slate-900/60 pt-1.5">
              💡 Vous pouvez aussi glisser le curseur ou presser l'écran tactile pour un guidage ultra-précis !
            </div>
          </div>
        </div>

        {/* SMART TV & DEVICE FOOTER NOTICE */}
        <div className="border-t border-slate-900 pt-3 text-[10px] text-slate-500 font-mono text-center flex flex-col gap-0.5">
          <div className="flex justify-center items-center gap-1">
            <Info className="w-3 h-3 text-slate-500" />
            <span>AFFICHAGE AUTO-ADAPTÉ</span>
          </div>
          <div>CONSOLE / TV / PC / PHONE</div>
        </div>
      </div>

    </div>
  );
}
