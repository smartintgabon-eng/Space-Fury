/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Shield, Magnet, Clock, Gem, AlertCircle, Heart, Zap, Pause, Play } from 'lucide-react';
import { MainMenu } from './components/MainMenu';
import { GameOver } from './components/GameOver';
import { GameCanvas } from './components/GameCanvas';
import { setSoundEnabled, playSound } from './utils/audio';
import { Ship, UpgradesState } from './types';
import { AccountManager } from './components/AccountManager';
import { MultiplayerMenu } from './components/MultiplayerMenu';
import { MultiplayerGameCanvas } from './components/MultiplayerGameCanvas';

// Distinctive SpaceFury futuristic spaceship registry
const SHIPS: Ship[] = [
  { id: 'neon-cyan', name: 'Alpha Neon', color: '#06b6d4', glow: '#22d3ee', cost: 0, iconName: 'Rocket' },
  { id: 'neon-pink', name: 'Vortex Rose', color: '#ec4899', glow: '#f472b6', cost: 600, iconName: 'Flame' },
  { id: 'neon-gold', name: 'Phoenix Or', color: '#f59e0b', glow: '#fbbf24', cost: 950, iconName: 'Plane' },
  { id: 'phoenix-vert', name: 'Phoenix Vert', color: '#84cc16', glow: '#eab308', cost: 3080, iconName: 'Rocket' },
  { id: 'eclair-diamant', name: 'Éclair Diamant', color: '#0ea5e9', glow: '#bae6fd', cost: 3460, iconName: 'Zap' },
  { id: 'orion-jet', name: 'Orion Jet', color: '#f97316', glow: '#ef4444', cost: 5900, iconName: 'Plane' },
  { id: 'faucon-4', name: 'Faucon 4', color: '#ffffff', glow: '#ef4444', cost: 7600, iconName: 'Rocket' },
  { id: 'split-fire', name: 'Split Fire', color: '#f97316', glow: '#3b82f6', cost: 9000, iconName: 'Flame' }
];

const DEFAULT_UPGRADES: UpgradesState = {
  shield: { duration: 1, spawn: 1, power: 1 },
  magnet: { duration: 1, spawn: 1, power: 1 },
  slowmo: { duration: 1, spawn: 1, power: 1 },
  repair: { duration: 1, spawn: 1, power: 1 },
  shoot: { duration: 1, spawn: 1, power: 1 }
};

export default function App() {
  // Game state controllers
  const [gameState, setGameState] = useState<'menu' | 'playing' | 'gameover'>('menu');
  
  // User Accounts & Multiplayer State
  const [username, setUsername] = useState<string | null>(() => {
    return localStorage.getItem('spacefury_username');
  });
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const [isMultiplayerOpen, setIsMultiplayerOpen] = useState(false);
  const [multiplayerState, setMultiplayerState] = useState<{
    mode: 'coop' | 'pvp';
    roomCode: string;
    isHost: boolean;
    players: any[];
    ws: WebSocket;
  } | null>(null);

  // Upgrades workshop levels
  const [upgrades, setUpgrades] = useState<UpgradesState>(() => {
    try {
      const saved = localStorage.getItem('spacex_upgrades');
      return saved ? JSON.parse(saved) : DEFAULT_UPGRADES;
    } catch {
      return DEFAULT_UPGRADES;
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
        setUpgrades(data.upgrades ?? DEFAULT_UPGRADES);
      } else {
        // First login: save current progression under this brand new account name!
        saveUserProgress(name, totalGems, bestScore, unlockedShipsIds, selectedShipIndex, upgrades);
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
    upg: UpgradesState
  ) => {
    localStorage.setItem('cosmic_total_gems', String(gems));
    localStorage.setItem('cosmic_best_score', String(score));
    localStorage.setItem('cosmic_unlocked_ships', JSON.stringify(ships));
    localStorage.setItem('cosmic_selected_ship', String(selected));
    localStorage.setItem('spacex_upgrades', JSON.stringify(upg));

    if (name) {
      const data = {
        totalGems: gems,
        bestScore: score,
        unlockedShips: ships,
        selectedShip: selected,
        upgrades: upg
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

    localStorage.setItem('cosmic_total_gems', '0');
    localStorage.setItem('cosmic_best_score', '0');
    localStorage.setItem('cosmic_unlocked_ships', JSON.stringify(['neon-cyan']));
    localStorage.setItem('cosmic_selected_ship', '0');
    localStorage.setItem('spacex_upgrades', JSON.stringify(DEFAULT_UPGRADES));

    if (username) {
      const data = {
        totalGems: 0,
        bestScore: 0,
        unlockedShips: ['neon-cyan'],
        selectedShip: 0,
        upgrades: DEFAULT_UPGRADES
      };
      localStorage.setItem(`spacefury_account_${username}`, JSON.stringify(data));
    }
    playSound('shield_break');
  };

  // Auto-save progress effect whenever states change
  useEffect(() => {
    saveUserProgress(username, totalGems, bestScore, unlockedShipsIds, selectedShipIndex, upgrades);
  }, [username, totalGems, bestScore, unlockedShipsIds, selectedShipIndex, upgrades]);

  // Robust visibility or exit window save
  useEffect(() => {
    const handleAutoSave = () => {
      saveUserProgress(username, totalGems, bestScore, unlockedShipsIds, selectedShipIndex, upgrades);
    };
    window.addEventListener('beforeunload', handleAutoSave);
    window.addEventListener('visibilitychange', handleAutoSave);
    return () => {
      window.removeEventListener('beforeunload', handleAutoSave);
      window.removeEventListener('visibilitychange', handleAutoSave);
    };
  }, [username, totalGems, bestScore, unlockedShipsIds, selectedShipIndex, upgrades]);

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

  // Handle Buying Power-up Upgrades in the Atelier
  const handleUpgradePowerup = (type: keyof UpgradesState, stat: 'duration' | 'spawn' | 'power', cost: number) => {
    if (totalGems >= cost) {
      const currentVal = upgrades[type][stat];
      if (currentVal < 5) {
        const newGemsVal = totalGems - cost;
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

  // Start active takeoff
  const handleStartGame = () => {
    setCurrentScore(0);
    setCurrentGems(0);
    setCurrentIntegrity(100);
    setIsNewRecordThisRun(false);
    setIsPaused(false);
    setPowerupDurations({ shield: 0, magnet: 0, slowmo: 0, shoot: 0 });
    
    setGameState('playing');
  };

  // Handle collision collapse
  const handleGameOver = (finalScore: number, finalGems: number) => {
    let flagNewRecord = false;
    const cleanFinalScore = Math.floor(finalScore);
    const cleanFinalGems = Math.floor(finalGems);
    let newBest = bestScore;
    
    if (cleanFinalScore > bestScore) {
      newBest = cleanFinalScore;
      setBestScore(cleanFinalScore);
      localStorage.setItem('cosmic_best_score', String(cleanFinalScore));
      flagNewRecord = true;
      setIsNewRecordThisRun(true);
    }
    
    // Add collected gems
    const updatedTotalGems = totalGems + cleanFinalGems;
    setTotalGems(updatedTotalGems);
    localStorage.setItem('cosmic_total_gems', String(updatedTotalGems));
    
    setGameState('gameover');
  };

  // High velocity callbacks from canvas engine
  const handleUpdateStats = (score: number, gems: number, integrity: number) => {
    setCurrentScore(Math.floor(score));
    setCurrentGems(Math.floor(gems));
    setCurrentIntegrity(Math.floor(integrity));
  };

  // Powerup status reports from 2D thread
  const handlePowerUpStatus = (powerUp: string, duration: number) => {
    setPowerupDurations((prev) => ({
      ...prev,
      [powerUp]: duration,
    }));
  };

  const activeShip = SHIPS[selectedShipIndex] || SHIPS[0];

  // Helper formatting score with sleek zeros
  const formatScore = (val: number) => {
    return String(val).padStart(5, '0');
  };

  return (
    <div className="w-full h-[100dvh] overflow-hidden bg-[#070716] flex items-center justify-center relative select-none p-0 md:p-4 text-slate-100 font-rajdhani">
      
      {/* BACKGROUND GRAPHIC ORNAMENT FOR DESKTOP SESSIONS */}
      <div className="absolute inset-0 z-0 opacity-15 pointer-events-none hidden md:block overflow-hidden">
        <div className="absolute top-[20%] left-[10%] w-[380px] h-[380px] bg-cyan-700/30 rounded-full blur-[120px] animate-pulse" />
        <div className="absolute bottom-[20%] right-[10%] w-[420px] h-[420px] bg-pink-700/30 rounded-full blur-[140px] animate-pulse" style={{ animationDuration: '8s' }} />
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
            roomCode={multiplayerState.roomCode}
            isHost={multiplayerState.isHost}
            initialPlayers={multiplayerState.players}
            ws={multiplayerState.ws}
            myUsername={username || 'Pilote'}
            onGameOver={() => {
              if (multiplayerState.ws.readyState === WebSocket.OPEN) {
                multiplayerState.ws.close();
              }
              setMultiplayerState(null);
              setGameState('menu');
            }}
            selectedShipId={activeShip.id}
          />
        ) : (
          <GameCanvas
            isPlaying={gameState === 'playing' && !isPaused}
            activeShip={activeShip}
            upgrades={upgrades}
            onGameOver={handleGameOver}
            onUpdateStats={handleUpdateStats}
            onPowerUpStatus={handlePowerUpStatus}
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

                {/* ACTIVE SHIP DETAIL */}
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

                {/* Exit back to hangar */}
                <motion.button
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.98 }}
                  onClick={() => {
                    playSound('collect');
                    setIsPaused(false);
                    setGameState('menu');
                  }}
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
              onUpgradePowerup={handleUpgradePowerup}
              onSelectShip={handleSelectShip}
              onBuyShip={handleBuyShip}
              onStartGame={handleStartGame}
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
              onRestart={handleStartGame}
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
        />

        {/* MULTIPLAYER HUB DIALOG */}
        {isMultiplayerOpen && username && (
          <MultiplayerMenu
            username={username}
            selectedShipId={activeShip.id}
            onClose={() => setIsMultiplayerOpen(false)}
            onStartMultiplayerGame={(mode, roomCode, isHost, players, ws) => {
              setIsMultiplayerOpen(false);
              setMultiplayerState({
                mode,
                roomCode,
                isHost,
                players,
                ws
              });
            }}
          />
        )}

      </div>
    </div>
  );
}
