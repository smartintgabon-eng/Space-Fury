/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { Rocket, Gem, Volume2, VolumeX, Sparkles, Trophy, Plus, Shield, Zap, Sparkle, Eye, RefreshCw, Users, Download } from 'lucide-react';
import { SkinsSelector } from './SkinsSelector';
import { Ship, UpgradesState } from '../types';
import { playSound } from '../utils/audio';

interface MainMenuProps {
  ships: Ship[];
  selectedShipIndex: number;
  unlockedShipsIds: string[];
  totalGems: number;
  bestScore: number;
  soundEnabled: boolean;
  upgrades: UpgradesState;
  onUpgradePowerup: (type: keyof UpgradesState, stat: 'duration' | 'spawn' | 'power', cost: number) => void;
  onSelectShip: (index: number) => void;
  onBuyShip: (id: string, cost: number) => void;
  onStartGame: () => void;
  onToggleSound: () => void;
  username: string | null;
  onOpenAccount: () => void;
  onOpenMultiplayer: () => void;
}

export const MainMenu: React.FC<MainMenuProps> = ({
  ships,
  selectedShipIndex,
  unlockedShipsIds,
  totalGems,
  bestScore,
  soundEnabled,
  upgrades,
  onUpgradePowerup,
  onSelectShip,
  onBuyShip,
  onStartGame,
  onToggleSound,
  username,
  onOpenAccount,
  onOpenMultiplayer,
}) => {
  const [menuTab, setMenuTab] = useState<'decoller' | 'hangar' | 'atelier'>('decoller');
  const activeShip = ships[selectedShipIndex] || ships[0];

  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isInstallable, setIsInstallable] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);

  const [showInstallModal, setShowInstallModal] = useState(false);

  useEffect(() => {
    // Check if app is running in standalone mode (already installed)
    if (window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone) {
      setIsInstalled(true);
    }

    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e);
      setIsInstallable(true);
    };

    const handleAppInstalled = () => {
      setIsInstalled(true);
      setIsInstallable(false);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
    };
  }, []);

  const handleInstallClick = async () => {
    if (!deferredPrompt) {
      setShowInstallModal(true);
      return;
    }
    playSound('collect');
    
    try {
      await deferredPrompt.prompt();
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
        setIsInstallable(false);
      }
      setDeferredPrompt(null);
    } catch (err) {
      console.error('Erreur lors de l\'installation:', err);
    }
  };

  const getUpgradeCost = (currentLvl: number) => {
    switch (currentLvl) {
      case 1: return 15;
      case 2: return 35;
      case 3: return 75;
      case 4: return 150;
      default: return 99999;
    }
  };

  const powerupMeta = [
    {
      id: 'shield' as keyof UpgradesState,
      name: 'Shield / Bouclier 🛡️',
      desc: 'Bloque les collisions dures.',
      durationLabel: 'Durée',
      powerLabel: 'Blindage %',
    },
    {
      id: 'magnet' as keyof UpgradesState,
      name: 'Magnet / Aimant 🧲',
      desc: 'Attire toutes les émeraudes.',
      durationLabel: 'Durée',
      powerLabel: 'Portée',
    },
    {
      id: 'slowmo' as keyof UpgradesState,
      name: 'SlowMo / Ralenti ⏱️',
      desc: 'Ralentit le défilement.',
      durationLabel: 'Durée',
      powerLabel: 'Efficacité',
    },
    {
      id: 'repair' as keyof UpgradesState,
      name: 'Blindage+ / Soin 🩹',
      desc: 'Répare l’intégrité du vaisseau.',
      durationLabel: 'Chance',
      powerLabel: 'PV Soin',
    },
    {
      id: 'shoot' as keyof UpgradesState,
      name: 'Shoot / Tirs Lasers ⚡',
      desc: 'Détruit les menaces en continu.',
      durationLabel: 'Durée',
      powerLabel: 'Fréquence',
    },
  ];

  const getTalentFullDesc = (ship: Ship) => {
    switch (ship.id) {
      case 'neon-cyan': return "Surcharge continue de mono-lasers cyan ultra épais et de force colossale (dure 20s, recharge 10s).";
      case 'neon-pink': return "Double-tir continu rose azimuté rapide et ultra-destructeur (dure 20s, recharge 12s).";
      case 'neon-gold': return "Sacré Tir : 3 rangées continues d'ondes de choc dorées dévastatrices (dure 20s, recharge 14s).";
      case 'phoenix-vert': return "Phoenix Vert : 3 rangées continues de projectiles plasma haute température (dure 20s, recharge 15s).";
      case 'eclair-diamant': return "Tir quadruple : 4 rangées continues d'éclairs azurs transperçant les obstacles (dure 20s, recharge 15s).";
      case 'orion-jet': return "Orion Jet : Tir triple incendiaire à cadence ultra-rapide destructrice (dure 20s, recharge 17s).";
      case 'faucon-4': return "Faucon 4 : 4 rangées continues de projectiles blancs lourds infligeant d'immenses vagues de dégâts (dure 20s, recharge 18s).";
      case 'split-fire': return "Split Fire : Tir triple sur-cadencé associant FORCE de choc et cadence d'énergie (dure 20s, recharge 20s).";
      default: return 'Active une arme continue dévastatrice d’une durée de 20 sec.';
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.3 }}
      className="absolute inset-0 bg-slate-950/98 z-30 flex flex-col justify-between p-4 text-white text-center layout-container overflow-y-auto"
    >
      {/* HEADER TITLE */}
      <div className="mt-1 shrink-0">
        <h1 
          className="text-4xl font-black tracking-widest font-orbitron uppercase text-slate-100 flex items-center justify-center gap-2"
          style={{ 
            textShadow: `0 0 16px ${activeShip.color}`
          }}
        >
          <Rocket className="w-8 h-8 rotate-45" style={{ color: activeShip.color }} />
          SpaceFury
        </h1>
        
        <h2 className="text-[10px] sm:text-xs font-bold tracking-widest font-orbitron text-cyan-400 uppercase mt-0.5 flex items-center justify-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5" />
           AVENTURE GALACTIQUE 
        </h2>

        {/* PROFILE PILOTE & RENAISSANCE SHORTCUT */}
        <div className="mt-2.5 flex justify-center gap-2 max-w-xs mx-auto text-[11px] font-orbitron font-extrabold shrink-0 z-20 relative">
          <button
            onClick={() => {
              playSound('collect');
              onOpenAccount();
            }}
            className="flex-1 flex items-center justify-center gap-1.5 px-3 py-1.5 bg-slate-900 hover:bg-slate-800 border border-slate-800/80 rounded-xl text-slate-300 hover:text-white transition-all cursor-pointer truncate max-w-[170px]"
          >
            <span>👤</span>
            <span className="truncate">{username ? username : 'Compte / Se connecter'}</span>
          </button>
          
          <button
            onClick={() => {
              playSound('collect');
              onOpenAccount();
            }}
            className="flex items-center justify-center gap-1 px-3 py-1.5 bg-yellow-950/25 hover:bg-yellow-950/45 border border-yellow-500/25 hover:border-yellow-500/45 rounded-xl text-yellow-400 transition-all cursor-pointer"
            title="Renaissance"
          >
            <RefreshCw className="w-3.5 h-3.5 animate-spin" style={{ animationDuration: '8s' }} />
            <span>Renaissance</span>
          </button>
        </div>
      </div>

      {/* Pinned Emerald Indicator - Positioned elegantly right above the tab navigation menu, immune to scrolling */}
      <div className="flex justify-center mt-1 shrink-0 z-25">
        <div 
          className="flex items-center gap-1.5 px-3 py-1 bg-emerald-950/90 border border-emerald-500/35 rounded-full text-[10.5px] text-emerald-400 font-extrabold shadow-[0_0_8px_#10b98125] animate-fade-in backdrop-blur-md"
        >
          <Gem className="w-3.5 h-3.5 text-emerald-400 animate-pulse" />
          <span className="font-orbitron font-black tracking-wider">{totalGems.toLocaleString()} ÉMERAUDES</span>
        </div>
      </div>

      {/* MODERN MULTI-TAB NAVIGATION SYSTEM */}
      <div className="grid grid-cols-3 bg-slate-900 border border-slate-800 rounded-xl max-w-md w-full mx-auto p-1 text-[11px] font-orbitron font-extrabold my-2 shrink-0">
        <button
          onClick={() => setMenuTab('decoller')}
          className={`py-2 rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            menuTab === 'decoller'
              ? 'bg-gradient-to-r from-red-600 to-orange-600 text-white shadow-md shadow-red-500/20 font-black'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Zap className="w-3.5 h-3.5" />
          DÉCOLLER
        </button>
        <button
          onClick={() => setMenuTab('hangar')}
          className={`py-2 rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            menuTab === 'hangar'
              ? 'bg-gradient-to-r from-cyan-600 to-blue-600 text-white shadow-md shadow-cyan-600/20 font-black'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <Rocket className="w-3.5 h-3.5" />
          HANGAR
        </button>
        <button
          onClick={() => setMenuTab('atelier')}
          className={`py-2 rounded-lg transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
            menuTab === 'atelier'
              ? 'bg-gradient-to-r from-emerald-600 to-green-600 text-white shadow-md shadow-emerald-500/20 font-black'
              : 'text-slate-400 hover:text-white'
          }`}
        >
          <svg className="w-3.5 h-3.5" stroke="currentColor" fill="none" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.73 1.73 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"></path>
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2.5" d="M15 12a3 3 0 11-6 0 3 3 0 016 0z"></path>
          </svg>
          ATELIER
        </button>
      </div>

      {/* CORE DISPLAY WORKSPACE */}
      <div className="flex-1 my-1 overflow-y-auto max-h-[300px] sm:max-h-[380px] px-1 select-none flex flex-col items-center">
        {menuTab === 'decoller' && (
          <div className="w-full max-w-sm space-y-3 flex flex-col justify-center items-center">
            
            {/* Visual Capsule Port/Screen showing current ship */}
            <div 
              className="w-full aspect-[16/9] border rounded-2xl bg-slate-900/40 relative flex flex-col justify-center items-center p-4 transition-all duration-300 animate-fade-in"
              style={{ 
                borderColor: `${activeShip.color}40`,
                boxShadow: `inset 0 0 20px ${activeShip.color}15, 0 8px 16px rgba(0,0,0,0.4)`
              }}
            >
              {/* Space Background Grid Accent */}
              <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,var(--tw-gradient-stops))] from-slate-900/10 via-slate-950/100 to-slate-950/0 pointer-events-none rounded-2xl" />
              
              {/* Spinning particle stars decoration behind */}
              <div className="absolute inset-0 opacity-20 overflow-hidden rounded-2xl pointer-events-none">
                <div className="absolute top-1/4 left-1/4 w-0.5 h-0.5 bg-white rounded-full animate-ping" />
                <div className="absolute bottom-1/3 right-1/4 w-1 h-1 bg-cyan-400 rounded-full animate-pulse" />
              </div>

              {/* Spaceship Animated SVG */}
              <motion.div
                key={activeShip.id}
                animate={{ 
                  y: [0, -6, 0],
                  filter: [
                    `drop-shadow(0 0 6px ${activeShip.color}bb)`,
                    `drop-shadow(0 0 16px ${activeShip.glow})`,
                    `drop-shadow(0 0 6px ${activeShip.color}bb)`
                  ]
                }}
                transition={{ repeat: Infinity, duration: 2.2, ease: "easeInOut" }}
                className="z-10"
              >
                <svg width="105" height="55" viewBox="0 0 120 64" fill="none" xmlns="http://www.w3.org/2000/svg">
                  {/* Fire exhaust particle effects */}
                  <motion.path 
                    animate={{ opacity: [0.7, 1.0, 0.7], scaleX: [0.95, 1.3, 0.95] }}
                    transition={{ repeat: Infinity, duration: 0.12 }}
                    d="M12 32 L2 27 L2 37 Z" 
                    fill={activeShip.color} 
                  />
                  <path d="M14 32 L8 30 L8 34 Z" fill="#ffffff" />
                  {/* Hull shape */}
                  <path d="M15 22 Q45 13 85 23 L98 32 L85 41 Q45 51 15 42 Z" fill="#0b0f19" stroke={activeShip.color} strokeWidth="3.2" />
                  {/* Stabilizers */}
                  <path d="M42 20 L22 2 L38 2 L56 18 Z" fill={activeShip.color} />
                  <path d="M42 44 L22 62 L38 62 L56 46 Z" fill={activeShip.color} />
                  {/* Core laser channel */}
                  <path d="M30 32 L80 32" stroke={activeShip.glow} strokeWidth="3" strokeLinecap="round" />
                  <path d="M68 23 Q78 25 86 32 Q78 39 68 41 Z" fill="#ffffff" opacity="0.9" />
                </svg>
              </motion.div>

              {/* Title & Badge */}
              <div className="z-10 mt-3 text-center">
                <h3 
                  className="text-lg font-orbitron font-black uppercase tracking-wider"
                  style={{
                    color: activeShip.color,
                    textShadow: `0 0 10px ${activeShip.color}cc`
                  }}
                >
                  {activeShip.name}
                </h3>
              </div>
            </div>

            {/* Spec Badge */}
            <div className="w-full bg-slate-900 border border-slate-800/80 rounded-xl p-3 text-left">
              <span className="font-orbitron font-extrabold text-[10px] text-yellow-500 uppercase tracking-widest block mb-0.5 flex items-center gap-1">
                <Sparkle className="w-3 h-3 text-yellow-500 fill-yellow-500 animate-spin" />
                ARME SPÉCIALE ACTIVE (20 SEC) :
              </span>
              <p className="text-[10.5px] text-slate-300 font-semibold leading-relaxed">
                {getTalentFullDesc(activeShip)}
              </p>
            </div>

            {/* Statistics Table */}
            <div className="w-full grid grid-cols-2 gap-2 text-xs">
              <div className="bg-slate-900 border border-slate-800 p-2 rounded-xl flex flex-col justify-center items-center">
                <span className="text-[8.5px] text-slate-500 font-bold uppercase tracking-wider flex items-center gap-1">
                  <Trophy className="w-3 h-3 text-yellow-500 fill-yellow-500/20" /> RECORD SCORE
                </span>
                <span className="font-orbitron font-extrabold text-white text-base">
                  {bestScore.toLocaleString()}
                </span>
              </div>
              <div className="bg-slate-900 border border-slate-800 p-2 rounded-xl flex flex-col justify-center items-center">
                <span className="text-[8.5px] text-slate-500 font-bold uppercase tracking-wider flex items-center gap-1">
                  <Gem className="w-3 h-3 text-emerald-400" /> ÉMERAUDES
                </span>
                <span className="font-orbitron font-extrabold text-emerald-400 text-base">
                  {totalGems.toLocaleString()}
                </span>
              </div>
            </div>
            
          </div>
        )}

        {menuTab === 'hangar' && (
          <div className="w-full max-w-sm animate-fade-in relative pt-2">
            <h3 className="text-[10px] text-cyan-400 font-black tracking-widest uppercase mb-2 text-center">
              SÉLECTIONNE ET DÉVERROUILLE TES VAISSEAUX
            </h3>
            
            <SkinsSelector
              ships={ships}
              selectedShipIndex={selectedShipIndex}
              unlockedShipsIds={unlockedShipsIds}
              totalGems={totalGems}
              onSelectShip={onSelectShip}
              onBuyShip={onBuyShip}
            />

            {/* Ship Details Details Card */}
            <div 
              className="mt-3 bg-slate-900 border p-3 rounded-2xl text-left shadow-lg"
              style={{ borderColor: `${activeShip.color}40` }}
            >
              <div className="flex items-center gap-1 text-cyan-400 font-orbitron font-black text-xs uppercase mb-1">
                <Sparkle className="w-3.5 h-3.5" style={{ color: activeShip.color }} />
                TALENT ACTIF SUR-CADENCÉ :
              </div>
              <p className="text-[10.5px] text-slate-300 font-semibold leading-relaxed">
                {getTalentFullDesc(activeShip)}
              </p>
              <div className="mt-2 text-[9px] text-slate-500 italic block border-t border-slate-850 pt-1.5 flex items-center gap-1">
                🔋 Recharge en combat en récoltant l’énergie spatiale. Charge à 100% pour presser <span className="bg-slate-800 text-white rounded px-1 not-italic font-bold">ESPACE</span> ou <span className="bg-slate-800 text-white rounded px-1 not-italic font-bold">CLIC</span>.
              </div>
            </div>
          </div>
        )}

        {menuTab === 'atelier' && (
          <div className="w-full max-w-sm space-y-3 py-1 pb-4 text-left animate-fade-in relative pt-2">
            <div className="bg-emerald-950/20 border border-emerald-500/10 p-2.5 rounded-xl text-center mb-1">
              <span className="text-[10px] text-emerald-400 font-black uppercase tracking-widest flex items-center justify-center gap-1">
                <Gem className="w-3.5 h-3.5 animate-bounce" />
                Atelier SpaceFury d'Upgrades 🛠️
              </span>
              <p className="text-[9.5px] text-slate-400 mt-0.5 font-medium">
                Améliore la durée, la chance de drop et l'ampleur des power-ups !
              </p>
            </div>

            {powerupMeta.map((p) => {
              const upgradeGroup = upgrades[p.id];
              return (
                <div key={p.id} className="bg-slate-900 border border-slate-850 p-3 rounded-2xl space-y-2.5">
                  <div className="flex justify-between items-start border-b border-slate-800/80 pb-1.5">
                    <div className="flex flex-col">
                      <span className="font-orbitron font-black text-xs text-white">{p.name}</span>
                      <span className="text-[9px] text-slate-400 font-semibold mt-0.5">{p.desc}</span>
                    </div>
                  </div>
                  
                  <div className="grid grid-cols-3 gap-2 text-[9.5px]">
                    {/* STAT Duration upgraded */}
                    <div className="flex flex-col space-y-1 bg-slate-950/60 p-2 rounded-xl border border-slate-850">
                      <span className="text-slate-400 font-bold truncate">{p.durationLabel}</span>
                      <div className="flex items-center space-x-0.5 my-1">
                        {[1, 2, 3, 4, 5].map((idx) => (
                          <div
                            key={idx}
                            className={`w-1.5 h-1.5 rounded-full ${
                              idx <= upgradeGroup.duration ? 'bg-cyan-400 shadow-[0_0_4px_#22d3ee]' : 'bg-slate-800'
                            }`}
                          />
                        ))}
                      </div>
                      {upgradeGroup.duration < 5 ? (
                        <button
                          onClick={() => onUpgradePowerup(p.id, 'duration', getUpgradeCost(upgradeGroup.duration))}
                          className="mt-1 bg-emerald-600/20 hover:bg-emerald-600/80 text-emerald-300 hover:text-white px-1.5 py-1 rounded-lg text-[9px] font-bold flex items-center justify-center gap-0.5 border border-emerald-500/20 cursor-pointer transition-colors"
                        >
                          <Gem className="w-2.5 h-2.5 text-emerald-400" />
                          {getUpgradeCost(upgradeGroup.duration)}
                        </button>
                      ) : (
                        <span className="text-[8px] text-yellow-500 font-bold block mt-1 uppercase text-center bg-yellow-500/10 rounded py-0.5 border border-yellow-500/20">MAX</span>
                      )}
                    </div>

                    {/* STAT Spawn chance upgraded */}
                    <div className="flex flex-col space-y-1 bg-slate-950/60 p-2 rounded-xl border border-slate-850">
                      <span className="text-slate-400 font-bold truncate">Apparition</span>
                      <div className="flex items-center space-x-0.5 my-1">
                        {[1, 2, 3, 4, 5].map((idx) => (
                          <div
                            key={idx}
                            className={`w-1.5 h-1.5 rounded-full ${
                              idx <= upgradeGroup.spawn ? 'bg-emerald-400 shadow-[0_0_4px_#34d399]' : 'bg-slate-800'
                            }`}
                          />
                        ))}
                      </div>
                      {upgradeGroup.spawn < 5 ? (
                        <button
                          onClick={() => onUpgradePowerup(p.id, 'spawn', getUpgradeCost(upgradeGroup.spawn))}
                          className="mt-1 bg-emerald-600/20 hover:bg-emerald-600/80 text-emerald-300 hover:text-white px-1.5 py-1 rounded-lg text-[9px] font-bold flex items-center justify-center gap-0.5 border border-emerald-500/20 cursor-pointer transition-colors"
                        >
                          <Gem className="w-2.5 h-2.5 text-emerald-400" />
                          {getUpgradeCost(upgradeGroup.spawn)}
                        </button>
                      ) : (
                        <span className="text-[8px] text-yellow-500 font-bold block mt-1 uppercase text-center bg-yellow-500/10 rounded py-0.5 border border-yellow-500/20">MAX</span>
                      )}
                    </div>

                    {/* STAT Power/Ampleur upgraded */}
                    <div className="flex flex-col space-y-1 bg-slate-950/60 p-2 rounded-xl border border-slate-850">
                      <span className="text-slate-400 font-bold truncate">{p.powerLabel}</span>
                      <div className="flex items-center space-x-0.5 my-1">
                        {[1, 2, 3, 4, 5].map((idx) => (
                          <div
                            key={idx}
                            className={`w-1.5 h-1.5 rounded-full ${
                              idx <= upgradeGroup.power ? 'bg-pink-400 shadow-[0_0_4px_#f472b6]' : 'bg-slate-800'
                            }`}
                          />
                        ))}
                      </div>
                      {upgradeGroup.power < 5 ? (
                        <button
                          onClick={() => onUpgradePowerup(p.id, 'power', getUpgradeCost(upgradeGroup.power))}
                          className="mt-1 bg-emerald-600/20 hover:bg-emerald-600/80 text-emerald-300 hover:text-white px-1.5 py-1 rounded-lg text-[9px] font-bold flex items-center justify-center gap-0.5 border border-emerald-500/20 cursor-pointer transition-colors"
                        >
                          <Gem className="w-2.5 h-2.5 text-emerald-400" />
                          {getUpgradeCost(upgradeGroup.power)}
                        </button>
                      ) : (
                        <span className="text-[8px] text-yellow-500 font-bold block mt-1 uppercase text-center bg-yellow-500/10 rounded py-0.5 border border-yellow-500/20">MAX</span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* CORE CONTROL DRIVE DECK BAR AT THE GROUND */}
      <div className="mt-2 shrink-0 space-y-2">
        {menuTab === 'decoller' ? (
          <div className="grid grid-cols-2 gap-2 max-w-xs mx-auto w-full">
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              id="btn-play"
              onClick={onStartGame}
              className="flex items-center justify-center gap-1.5 bg-gradient-to-r from-red-600 to-orange-500 hover:from-red-500 hover:to-orange-400 text-white font-orbitron font-black text-xs py-4 px-1 rounded-xl shadow-lg shadow-red-500/25 transition-all uppercase tracking-wider border border-red-400/25 cursor-pointer"
            >
              SOLO <Rocket className="w-3.5 h-3.5" />
            </motion.button>

            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              id="btn-multi"
              onClick={() => {
                playSound('collect');
                if (!username) {
                  onOpenAccount();
                } else {
                  onOpenMultiplayer();
                }
              }}
              className="flex items-center justify-center gap-1.5 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-orbitron font-black text-xs py-4 px-1 rounded-xl shadow-lg shadow-cyan-600/25 transition-all uppercase tracking-wider border border-cyan-400/25 cursor-pointer animate-pulse"
            >
              MULTIJOUEUR <Users className="w-3.5 h-3.5" />
            </motion.button>
          </div>
        ) : (
          <motion.button
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
            id="btn-play"
            onClick={onStartGame}
            className="w-full max-w-xs mx-auto flex items-center justify-center gap-2 bg-gradient-to-r from-red-600 to-orange-500 hover:from-red-500 hover:to-orange-400 text-white font-orbitron font-black text-sm py-4 px-6 rounded-xl shadow-lg shadow-red-500/35 transition-all uppercase tracking-widest border border-red-400/35 cursor-pointer"
          >
            DÉCOLLER SOLO <Rocket className="w-4 h-4" />
          </motion.button>
        )}
        
        <p className="text-slate-500 text-[9.5px] max-w-xs mx-auto leading-relaxed">
          Dirige ton vaisseau royal SpaceFury au doigt ou avec ton curseur.
        </p>

        {/* PWA Install Button */}
        {(!isInstalled) && (
          <div className="w-full max-w-xs mx-auto mt-2 mb-1 px-1">
            <motion.button
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              onClick={handleInstallClick}
              className="w-full flex items-center justify-center gap-2 bg-gradient-to-r from-cyan-950/40 via-cyan-900/20 to-blue-950/40 hover:from-cyan-900/30 hover:to-blue-900/30 text-cyan-400 hover:text-cyan-300 font-orbitron font-black text-[10px] py-2.5 px-4 rounded-xl border border-cyan-500/20 hover:border-cyan-400/40 shadow-md shadow-cyan-950/40 transition-all cursor-pointer uppercase tracking-widest"
            >
              <Download className="w-3.5 h-3.5 animate-bounce" />
              Installer l'application (PWA)
            </motion.button>
          </div>
        )}

        {/* Bottom helper sound/toggle bar */}
        <div className="flex flex-col items-center gap-2 text-[10px] text-slate-500 border-t border-slate-900/60 pt-2 pb-0.5">
          <button
            onClick={onToggleSound}
            id="btn-toggle-sound"
            className={`hover:text-white transition flex items-center gap-1 ${soundEnabled ? 'text-cyan-400 font-semibold' : ''}`}
          >
            {soundEnabled ? (
              <>
                <Volume2 className="w-3.5 h-3.5 text-cyan-400" />
                Sons : Activés
              </>
            ) : (
              <>
                <VolumeX className="w-3.5 h-3.5 text-slate-500" />
                Sons : Désactivés
              </>
            )}
          </button>
          <div className="text-[9px] font-orbitron tracking-wider text-slate-600 mt-1">
            Jgames @ 2026 DJ society
          </div>
        </div>
      </div>

      {/* Custom Install Instructions Modal */}
      {showInstallModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm">
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="bg-slate-900 border border-cyan-500/30 rounded-2xl p-6 max-w-sm w-full shadow-2xl relative"
          >
            <h3 className="text-xl font-orbitron font-black text-cyan-400 mb-4 flex items-center gap-2">
              <Download className="w-5 h-5" />
              Installation de SpaceFury
            </h3>
            
            <div className="space-y-4 text-sm text-slate-300">
              <p className="bg-orange-500/10 text-orange-400 border border-orange-500/20 p-3 rounded-lg text-xs leading-relaxed">
                ⚠️ <strong className="font-bold">L'installation automatique est bloquée.</strong> Vous visualisez actuellement le jeu dans un environnement de prévisualisation (iframe), ce qui empêche le navigateur d'afficher la fenêtre d'installation native pour des raisons de sécurité.
              </p>
              
              <div className="bg-slate-800/50 p-4 rounded-lg border border-slate-700/50 space-y-3">
                <p className="font-semibold text-white">Pour installer l'application :</p>
                
                <ol className="list-decimal pl-5 space-y-2 text-xs">
                  <li>
                    Ouvrez cette application dans un <strong className="text-cyan-400">nouvel onglet</strong> de votre navigateur. (Cherchez une icône <strong className="text-cyan-400">↗️</strong> ou copiez le lien).
                  </li>
                  <li className="pt-2">
                    Une fois dans le nouvel onglet :
                    <ul className="list-disc pl-4 mt-1 space-y-1 text-slate-400">
                      <li><strong className="text-white">Android / Chrome :</strong> Cliquez sur le bouton "Installer l'application" ou cherchez l'option "Installer l'application" dans le menu (⋮).</li>
                      <li><strong className="text-white">iOS / Safari :</strong> Appuyez sur le bouton de partage (Carré avec flèche) puis sur "Sur l'écran d'accueil".</li>
                    </ul>
                  </li>
                </ol>
              </div>
            </div>
            
            <button
              onClick={() => setShowInstallModal(false)}
              className="mt-6 w-full py-3 bg-slate-800 hover:bg-slate-700 text-white font-orbitron font-bold rounded-xl transition-colors"
            >
              J'ai compris
            </button>
          </motion.div>
        </div>
      )}
    </motion.div>
  );
};
