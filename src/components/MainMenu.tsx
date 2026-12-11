/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion } from 'motion/react';
import { Rocket, Gem, Volume2, VolumeX, Sparkles, Trophy, Plus, Shield, Zap, Sparkle, Eye, RefreshCw, Users, Download } from 'lucide-react';
import { SkinsSelector } from './SkinsSelector';
import { Ship, UpgradesState, PowerUpType } from '../types';
import { playSound } from '../utils/audio';

interface MainMenuProps {
  ships: Ship[];
  selectedShipIndex: number;
  unlockedShipsIds: string[];
  totalGems: number;
  bestScore: number;
  soundEnabled: boolean;
  upgrades: UpgradesState;
  unlockedPowerups: PowerUpType[];
  superPowerups: PowerUpType[];
  activeSuperPowerups: PowerUpType[];
  areAllClassicPowerupsMaxed: boolean;
  onBuySuperPowerup: (type: PowerUpType) => void;
  onToggleSuperPowerup: (type: PowerUpType, useSuper: boolean) => void;
  nextPowerupUnlockCost: number;
  onUnlockPowerup: (type: keyof UpgradesState) => void;
  shipUpgrades: Record<string, number>;
  onUpgradeShip: (shipId: string) => void;
  onUpgradePowerup: (type: keyof UpgradesState, stat: 'duration' | 'spawn' | 'power' | 'damage', cost: number) => void;
  onSelectShip: (index: number) => void;
  onBuyShip: (id: string, cost: number) => void;
  onStartGame: () => void;
  isRaidUnlocked?: boolean;
  onStartRaid?: () => void;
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
  unlockedPowerups,
  superPowerups,
  activeSuperPowerups,
  areAllClassicPowerupsMaxed,
  onBuySuperPowerup,
  onToggleSuperPowerup,
  nextPowerupUnlockCost,
  onUnlockPowerup,
  shipUpgrades,
  onUpgradeShip,
  onUpgradePowerup,
  onSelectShip,
  onBuyShip,
  onStartGame,
  isRaidUnlocked = false,
  onStartRaid,
  onToggleSound,
  username,
  onOpenAccount,
  onOpenMultiplayer,
}) => {
  const [menuTab, setMenuTab] = useState<'decoller' | 'hangar' | 'atelier'>('decoller');
  const [previewShipIndex, setPreviewShipIndex] = useState<number>(selectedShipIndex);

  useEffect(() => {
    setPreviewShipIndex(selectedShipIndex);
  }, [selectedShipIndex]);

  const activeShip = menuTab === 'hangar' ? (ships[previewShipIndex] || ships[0]) : (ships[selectedShipIndex] || ships[0]);

  const [deferredPrompt, setDeferredPrompt] = useState<any>(null);
  const [isInstallable, setIsInstallable] = useState(false);
  const [isInstalled, setIsInstalled] = useState(false);

  useEffect(() => {
    // Check if app is running in standalone mode (already installed)
    if (window.matchMedia('(display-mode: standalone)').matches || (window.navigator as any).standalone) {
      setIsInstalled(true);
    }

    // Force check for updates when returning to Main Menu
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.getRegistration().then(reg => {
        if (reg) {
          reg.update();
        }
      });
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
      alert("L'installation PWA n'est pas disponible pour le moment (ou déjà installée).");
      return;
    }
    
    try {
      await deferredPrompt.prompt();
      playSound('collect');
      const { outcome } = await deferredPrompt.userChoice;
      if (outcome === 'accepted') {
        setIsInstalled(true);
        setIsInstallable(false);
      }
      setDeferredPrompt(null);
    } catch (err) {
      console.error('Erreur lors de l\'installation:', err);
      alert("Impossible de lancer l'installation. Vérifiez les paramètres de votre navigateur.");
    }
  };

  const getUpgradeCost = (currentLvl: number) => {
    if (currentLvl >= 5) return 99999;
    return 30 + (currentLvl - 1) * 10; // Lv1->2: 30, Lv2->3: 40, Lv3->4: 50, Lv4->5: 60
  };

  const getDamageUpgradeCost = (currentLvl: number) => {
    if (currentLvl >= 5) return 99999;
    return 100 + (currentLvl - 1) * 100; // Lv1->2: 100, Lv2->3: 200, Lv3->4: 300, Lv4->5: 400
  };

  const powerupMeta: Array<{
    id: keyof UpgradesState;
    name: string;
    desc: string;
    durationLabel: string;
    powerLabel: string;
    damageLabel?: string;
    hasDuration: boolean;
    hasSpawn: boolean;
    hasDamage?: boolean;
  }> = [
    {
      id: 'shield' as keyof UpgradesState,
      name: 'Bouclier 🛡️',
      desc: 'Bloque les collisions dures.',
      durationLabel: 'Durée',
      powerLabel: 'Résistance',
      hasDuration: true,
      hasSpawn: true,
    },
    {
      id: 'magnet' as keyof UpgradesState,
      name: 'Aimant 🧲',
      desc: 'Attire toutes les émeraudes.',
      durationLabel: 'Durée',
      powerLabel: 'Portée',
      hasDuration: true,
      hasSpawn: true,
    },
    {
      id: 'slowmo' as keyof UpgradesState,
      name: 'Ralenti ⏱️',
      desc: 'Ralentit le défilement.',
      durationLabel: 'Durée',
      powerLabel: 'Efficacité',
      hasDuration: true,
      hasSpawn: true,
    },
    {
      id: 'repair' as keyof UpgradesState,
      name: 'Soin 🩹',
      desc: 'Répare l’intégrité du vaisseau.',
      durationLabel: 'Chance',
      powerLabel: 'PV Soin',
      hasDuration: false,
      hasSpawn: true,
    },
    {
      id: 'shoot' as keyof UpgradesState,
      name: 'Tirs Lasers ⚡',
      desc: 'Détruit les menaces en continu.',
      durationLabel: 'Durée',
      powerLabel: 'Puissance',
      hasDuration: true,
      hasSpawn: true,
    },
    {
      id: 'bomb' as keyof UpgradesState,
      name: 'Bombe 💣',
      desc: 'Activation manuelle uniquement : repousse et détruit tout devant (clic vaisseau/badge, recharge 10s).',
      durationLabel: 'Durée',
      powerLabel: 'Puissance',
      hasDuration: false,
      hasSpawn: false,
    },
    {
      id: 'mine' as keyof UpgradesState,
      name: 'Mine Spatiale ✴️',
      desc: 'Activation manuelle uniquement : disperse des mines explosives (4 +2/niv, recharge 15s).',
      durationLabel: 'Durée',
      powerLabel: 'Mines',
      damageLabel: 'Puissance',
      hasDuration: false,
      hasSpawn: false,
      hasDamage: true,
    },
  ];

  const superPowerupMeta: Record<
    PowerUpType,
    { title: string; desc: string; cost?: number; comingSoon?: boolean }
  > = {
    shield: {
      title: 'Super Bouclier Résistant',
      desc: 'Résiste à tout tant que le temps d’activation n’est pas écoulé.',
      cost: 20000,
    },
    magnet: {
      title: 'Super Aimant à Power-Up',
      desc: 'Attire uniquement les power-ups (sans les émeraudes).',
      cost: 25000,
    },
    slowmo: {
      title: 'Super Ralenti',
      desc: 'Coming Soon...',
      comingSoon: true,
    },
    repair: {
      title: 'Super Soin Complet',
      desc: 'Remplit directement toute la jauge d’intégrité à 100%.',
      cost: 35000,
    },
    shoot: {
      title: 'Super Tir Laser Destructeur',
      desc: 'Élimine directement pendant la première moitié du temps actif.',
      cost: 40000,
    },
    bomb: {
      title: 'Super Bombe',
      desc: 'Coming Soon...',
      comingSoon: true,
    },
    mine: {
      title: 'Super Mines Explosion Massive',
      desc: 'Déclenche une explosion massive à très large portée.',
      cost: 50000,
    },
  };

  const superBuyOrder: PowerUpType[] = ['shield', 'magnet', 'repair', 'shoot', 'mine'];

  const getTalentFullDesc = (ship: Ship) => {
    const tSec = (shipUpgrades?.[ship.id] || 0) >= 5 ? 30 : 20;
    switch (ship.id) {
      case 'neon-cyan': return `Surcharge continue de mono-lasers cyan ultra épais et de force colossale (dure ${tSec}s, recharge 10s).`;
      case 'neon-pink': return `Double-tir continu rose azimuté rapide et ultra-destructeur (dure ${tSec}s, recharge 12s).`;
      case 'neon-gold': return `Sacré Tir : 3 rangées continues d'ondes de choc dorées dévastatrices (dure ${tSec}s, recharge 14s).`;
      case 'pinkie-jet': return `Pinkie Jet : 3 rafales continues roses à haute énergie (dure ${tSec}s, recharge 15s).`;
      case 'phoenix-vert': return `Phoenix Vert : 4 rangées continues de projectiles plasma haute température (dure ${tSec}s, recharge 15s).`;
      case 'eclair-diamant': return `Tir quadruple : 4 rangées continues d'éclairs azurs transperçant les obstacles (dure ${tSec}s, recharge 15s).`;
      case 'orion-jet': return `Orion Jet : Tir triple incendiaire à cadence ultra-rapide destructrice (dure ${tSec}s, recharge 17s).`;
      case 'faucon-4': return `Faucon 4 : 4 rangées continues de projectiles blancs lourds infligeant d'immenses vagues de dégâts (dure ${tSec}s, recharge 18s).`;
      case 'split-fire': return `Split Fire : Tir triple sur-cadencé associant FORCE de choc et cadence d'énergie (dure ${tSec}s, recharge 20s).`;
      case 'fire-light': return `Fire Light : 4 rafales continues de feu rouge vif dévastatrices (dure ${tSec}s, recharge 20s).`;
      default: return `Active une arme continue dévastatrice d’une durée de ${tSec} sec.`;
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
              previewShipIndex={previewShipIndex}
              unlockedShipsIds={unlockedShipsIds}
              totalGems={totalGems}
              onPreviewShip={(index) => {
                setPreviewShipIndex(index);
                if (unlockedShipsIds.includes(ships[index].id)) {
                  onSelectShip(index);
                }
              }}
            />

            {/* Ship Details Details Card */}
            <div 
              className="mt-3 bg-slate-900 border p-3 rounded-2xl text-left shadow-lg"
              style={{ borderColor: `${activeShip.color}40` }}
            >
              <div className="flex justify-between items-start mb-1">
                <div className="flex items-center gap-1 text-cyan-400 font-orbitron font-black text-xs uppercase">
                  <Sparkle className="w-3.5 h-3.5" style={{ color: activeShip.color }} />
                  TALENT ACTIF :
                </div>
                {!unlockedShipsIds.includes(activeShip.id) && (
                  <button
                    onClick={() => {
                      if (totalGems >= activeShip.cost) {
                        onBuyShip(activeShip.id, activeShip.cost);
                        onSelectShip(previewShipIndex);
                      }
                    }}
                    disabled={totalGems < activeShip.cost}
                    className={`font-orbitron font-black text-xs px-3 py-1.5 rounded-lg shadow-md transition-colors ${
                      totalGems >= activeShip.cost 
                        ? 'bg-blue-500 hover:bg-lime-500 active:bg-lime-500 text-white cursor-pointer' 
                        : 'bg-slate-800 text-slate-500 cursor-not-allowed'
                    }`}
                  >
                    ACHETER
                  </button>
                )}
              </div>
              <p className="text-[10.5px] text-slate-300 font-semibold leading-relaxed">
                {getTalentFullDesc(activeShip)}
              </p>
              <div className="mt-2 text-[9px] text-slate-500 italic block border-t border-slate-850 pt-1.5 flex items-center gap-1">
                🔋 Recharge en combat en récoltant l’énergie spatiale. Charge à 100% pour presser <span className="bg-slate-800 text-white rounded px-1 not-italic font-bold">ESPACE</span> ou <span className="bg-slate-800 text-white rounded px-1 not-italic font-bold">CLIC</span>.
              </div>

              {/* Individual Ship Upgrades (Lv1: 10k +20%, Lv2: 15k +25%, Lv3: 20k Bouclier, Lv4: 25k Anti-Balles, Lv5: 30k Talent 30s, Lv6: 35k +20%) */}
              {unlockedShipsIds.includes(activeShip.id) && (() => {
                const currentShipLvl = shipUpgrades?.[activeShip.id] || 0;
                const nextShipCost =
                  currentShipLvl === 0 ? 10000
                  : currentShipLvl === 1 ? 15000
                  : currentShipLvl === 2 ? 20000
                  : currentShipLvl === 3 ? 25000
                  : currentShipLvl === 4 ? 30000
                  : currentShipLvl === 5 ? 35000
                  : 0;
                const nextPerkLabel = currentShipLvl === 0
                  ? 'Lv1 : +20% Résistance'
                  : currentShipLvl === 1
                    ? 'Lv2 : +25% Résistance'
                    : currentShipLvl === 2
                      ? 'Lv3 : Bouclier Talent'
                      : currentShipLvl === 3
                        ? 'Lv4 : Talent Anti-Balles'
                        : currentShipLvl === 4
                          ? 'Lv5 : Talent 30s'
                          : currentShipLvl === 5
                            ? 'Lv6 : +20% Résistance'
                            : 'MAX';
                const canAffordShipUpgrade = currentShipLvl < 6 && totalGems >= nextShipCost;

                return (
                  <div className="mt-2.5 pt-2.5 border-t border-slate-800 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-orbitron font-black text-amber-400 uppercase tracking-wider flex items-center gap-1">
                        <Shield className="w-3 h-3 text-amber-400" />
                        Amélioration Vaisseau (Lv {currentShipLvl}/6)
                      </span>
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5, 6].map((step) => (
                          <div
                            key={step}
                            className={`w-2.5 h-1.5 rounded-full transition-all ${
                              step <= currentShipLvl
                                ? 'bg-amber-400 shadow-[0_0_6px_rgba(251,191,36,0.7)]'
                                : 'bg-slate-800'
                            }`}
                          />
                        ))}
                      </div>
                    </div>

                    <div className="grid grid-cols-2 gap-1 text-[8.5px]">
                      <div className={`px-1.5 py-1 rounded-lg border text-center font-bold ${currentShipLvl >= 1 ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300' : 'bg-slate-950/60 border-slate-800 text-slate-500'}`}>
                        Lv1: +20% Rés.
                      </div>
                      <div className={`px-1.5 py-1 rounded-lg border text-center font-bold ${currentShipLvl >= 2 ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300' : 'bg-slate-950/60 border-slate-800 text-slate-500'}`}>
                        Lv2: +25% Rés.
                      </div>
                      <div className={`px-1.5 py-1 rounded-lg border text-center font-bold ${currentShipLvl >= 3 ? 'bg-cyan-950/50 border-cyan-400/50 text-cyan-300' : 'bg-slate-950/60 border-slate-800 text-slate-500'}`}>
                        Lv3: Bouclier Talent
                      </div>
                      <div className={`px-1.5 py-1 rounded-lg border text-center font-bold ${currentShipLvl >= 4 ? 'bg-pink-950/50 border-pink-400/50 text-pink-300' : 'bg-slate-950/60 border-slate-800 text-slate-500'}`}>
                        Lv4: Anti-Balles
                      </div>
                      <div className={`px-1.5 py-1 rounded-lg border text-center font-bold ${currentShipLvl >= 5 ? 'bg-amber-950/50 border-amber-400/50 text-amber-300' : 'bg-slate-950/60 border-slate-800 text-slate-500'}`}>
                        Lv5: Talent 30s
                      </div>
                      <div className={`px-1.5 py-1 rounded-lg border text-center font-bold ${currentShipLvl >= 6 ? 'bg-emerald-950/50 border-emerald-400/50 text-emerald-300' : 'bg-slate-950/60 border-slate-800 text-slate-500'}`}>
                        Lv6: +20% Rés.
                      </div>
                    </div>

                    {currentShipLvl < 6 ? (
                      <button
                        onClick={() => onUpgradeShip(activeShip.id)}
                        disabled={!canAffordShipUpgrade}
                        className={`w-full py-2 px-3 rounded-xl font-orbitron font-black text-[10px] flex items-center justify-between transition-all border ${
                          canAffordShipUpgrade
                            ? 'bg-gradient-to-r from-amber-500/20 to-yellow-500/20 hover:from-amber-500/35 hover:to-yellow-500/35 border-amber-400/50 text-amber-300 cursor-pointer'
                            : 'bg-slate-950/70 border-slate-800 text-slate-500 cursor-not-allowed'
                        }`}
                      >
                        <span>{nextPerkLabel}</span>
                        <span className="flex items-center gap-1 text-emerald-400">
                          <Gem className="w-3 h-3" />
                          {nextShipCost.toLocaleString()}
                        </span>
                      </button>
                    ) : (
                      <div className="w-full py-1.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-400 font-orbitron font-black text-[9.5px] text-center uppercase tracking-widest">
                        Vaisseau Max (+65% Rés., Bouclier, Anti-Balles & 30s)
                      </div>
                    )}
                  </div>
                );
              })()}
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

            {powerupMeta.map((p, idx) => {
              const upgradeGroup = upgrades?.[p.id] || { duration: 1, spawn: 1, power: 1 };
              const isPowerupUnlocked = unlockedPowerups.includes(p.id);
              const prevPowerups = powerupMeta.slice(0, idx);
              const prevPowerup = idx > 0 ? powerupMeta[idx - 1] : null;
              const isNextToUnlock = !isPowerupUnlocked && prevPowerups.every((prev) => unlockedPowerups.includes(prev.id));
              const canUnlock = isNextToUnlock && totalGems >= nextPowerupUnlockCost;
              const statColumnsCount = (p.hasDuration ? 1 : 0) + (p.hasSpawn ? 1 : 0) + (p.hasDamage ? 1 : 0) + 1;

              return (
                <div key={p.id} className={`bg-slate-900 border p-3 rounded-2xl space-y-2.5 ${isPowerupUnlocked ? 'border-slate-850' : 'border-slate-800/70 opacity-95'}`}>
                  <div className="flex justify-between items-start border-b border-slate-800/80 pb-1.5">
                    <div className="flex flex-col">
                      <div className="flex items-center gap-2">
                        <span className="font-orbitron font-black text-xs text-white">{p.name}</span>
                        {p.id === 'mine' && isPowerupUnlocked && (
                          <span className="text-[8.5px] font-bold px-1.5 py-0.5 rounded bg-rose-500/15 text-rose-300 border border-rose-500/30">
                            {4 + ((upgradeGroup.power || 1) - 1) * 2} mines
                          </span>
                        )}
                      </div>
                      <span className="text-[9px] text-slate-400 font-semibold mt-0.5">{p.desc}</span>
                    </div>
                  </div>
                  
                  {!isPowerupUnlocked ? (
                    isNextToUnlock ? (
                      <div className="flex items-center justify-between gap-2 bg-slate-950/70 p-2.5 rounded-xl border border-slate-800">
                        <span className="text-[9.5px] text-slate-400 font-semibold uppercase tracking-wider">
                          🔒 Verrouillé
                        </span>
                        <button
                          onClick={() => onUnlockPowerup(p.id)}
                          disabled={!canUnlock}
                          className={`px-3 py-1.5 rounded-lg font-orbitron font-black text-[10px] flex items-center gap-1 border transition-all ${
                            canUnlock
                              ? 'bg-emerald-600/25 hover:bg-emerald-600/80 text-emerald-300 hover:text-white border-emerald-500/40 cursor-pointer'
                              : 'bg-slate-900 text-slate-500 border-slate-800 cursor-not-allowed'
                          }`}
                        >
                          Débloquer
                          <Gem className="w-3 h-3 text-emerald-400" />
                          {nextPowerupUnlockCost.toLocaleString()}
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center justify-between gap-2 bg-slate-950/50 p-2.5 rounded-xl border border-slate-800/60">
                        <span className="text-[9px] text-slate-500 font-semibold">
                          🔒 Débloquer d’abord : {prevPowerup?.name}
                        </span>
                        <span className="text-[8.5px] font-orbitron font-bold text-slate-600 uppercase">
                          VERROUILLÉ
                        </span>
                      </div>
                    )
                  ) : (
                  <div className={`grid ${statColumnsCount === 3 ? 'grid-cols-3' : statColumnsCount === 2 ? 'grid-cols-2' : 'grid-cols-1'} gap-2 text-[9.5px]`}>
                    {/* STAT Duration upgraded */}
                    {p.hasDuration && (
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
                    )}

                    {/* STAT Spawn chance upgraded */}
                    {p.hasSpawn && (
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
                    )}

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

                    {/* STAT Damage upgraded (Space Mines Puissance: 100 + 100/lvl) */}
                    {p.hasDamage && (() => {
                      const currentDamageLvl = upgradeGroup.damage || 1;
                      const dmgCost = getDamageUpgradeCost(currentDamageLvl);
                      return (
                        <div className="flex flex-col space-y-1 bg-slate-950/60 p-2 rounded-xl border border-slate-850">
                          <span className="text-slate-400 font-bold truncate">{p.damageLabel || 'Puissance'}</span>
                          <div className="flex items-center space-x-0.5 my-1">
                            {[1, 2, 3, 4, 5].map((idx) => (
                              <div
                                key={idx}
                                className={`w-1.5 h-1.5 rounded-full ${
                                  idx <= currentDamageLvl ? 'bg-orange-400 shadow-[0_0_4px_#fb923c]' : 'bg-slate-800'
                                }`}
                              />
                            ))}
                          </div>
                          {currentDamageLvl < 5 ? (
                            <button
                              onClick={() => onUpgradePowerup(p.id, 'damage', dmgCost)}
                              className="mt-1 bg-emerald-600/20 hover:bg-emerald-600/80 text-emerald-300 hover:text-white px-1.5 py-1 rounded-lg text-[9px] font-bold flex items-center justify-center gap-0.5 border border-emerald-500/20 cursor-pointer transition-colors"
                            >
                              <Gem className="w-2.5 h-2.5 text-emerald-400" />
                              {dmgCost}
                            </button>
                          ) : (
                            <span className="text-[8px] text-yellow-500 font-bold block mt-1 uppercase text-center bg-yellow-500/10 rounded py-0.5 border border-yellow-500/20">MAX</span>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                  )}

                  {/* SUPER POWER-UP SLOT (unlocks sequentially once all classic power-ups are maxed) */}
                  {(() => {
                    const sMeta = superPowerupMeta[p.id];
                    if (sMeta.comingSoon) {
                      return (
                        <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2 bg-slate-950/40 px-2.5 py-2 rounded-xl border border-slate-800/60">
                          <div className="flex flex-col">
                            <span className="text-[9.5px] font-orbitron font-black text-slate-400 flex items-center gap-1">
                              <Sparkles className="w-3 h-3 text-slate-500" />
                              {sMeta.title}
                            </span>
                            <span className="text-[8.5px] text-slate-500 font-semibold">Super Power-Up</span>
                          </div>
                          <span className="text-[9px] font-orbitron font-bold uppercase tracking-wider px-2 py-1 rounded-lg bg-slate-900 border border-slate-800 text-slate-500">
                            Coming Soon...
                          </span>
                        </div>
                      );
                    }

                    const isSuperOwned = superPowerups.includes(p.id);
                    const isSuperActive = isSuperOwned && activeSuperPowerups.includes(p.id);
                    const superIdx = superBuyOrder.indexOf(p.id);
                    const prevSuperId = superIdx > 0 ? superBuyOrder[superIdx - 1] : null;
                    const isPrevSuperOwned = superIdx === 0 || superBuyOrder.slice(0, superIdx).every((prevId) => superPowerups.includes(prevId));
                    const canBuySuper = areAllClassicPowerupsMaxed && !isSuperOwned && isPrevSuperOwned && typeof sMeta.cost === 'number' && totalGems >= sMeta.cost;

                    if (isSuperOwned) {
                      return (
                        <div
                          className={`pt-2 border-t flex flex-col gap-2 px-2.5 py-2 rounded-xl border transition-all ${
                            isSuperActive
                              ? 'border-amber-400/45 bg-gradient-to-r from-amber-950/45 to-fuchsia-950/30'
                              : 'border-cyan-500/35 bg-slate-950/70'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div className="flex flex-col">
                              <span
                                className={`text-[9.5px] font-orbitron font-black flex items-center gap-1 ${
                                  isSuperActive ? 'text-amber-300' : 'text-cyan-300'
                                }`}
                              >
                                <Sparkles className={`w-3 h-3 ${isSuperActive ? 'text-amber-400' : 'text-cyan-400'}`} />
                                {sMeta.title}
                              </span>
                              <span className="text-[8.5px] text-slate-300/90 font-medium">
                                {isSuperActive ? sMeta.desc : `Version classique active : ${p.desc}`}
                              </span>
                            </div>
                          </div>

                          <div className="grid grid-cols-2 gap-1.5 bg-slate-950/80 p-1 rounded-lg border border-slate-800/90">
                            <button
                              type="button"
                              onClick={() => onToggleSuperPowerup(p.id, false)}
                              className={`py-1 px-2 rounded-md font-orbitron font-black text-[8.5px] uppercase tracking-wider transition-all cursor-pointer ${
                                !isSuperActive
                                  ? 'bg-cyan-500/25 text-cyan-200 border border-cyan-400/50 shadow-[0_0_8px_rgba(34,211,238,0.2)]'
                                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
                              }`}
                            >
                              Classique {!isSuperActive ? '• Actif' : ''}
                            </button>
                            <button
                              type="button"
                              onClick={() => onToggleSuperPowerup(p.id, true)}
                              className={`py-1 px-2 rounded-md font-orbitron font-black text-[8.5px] uppercase tracking-wider transition-all cursor-pointer ${
                                isSuperActive
                                  ? 'bg-amber-500/25 text-amber-200 border border-amber-400/50 shadow-[0_0_8px_rgba(251,191,36,0.2)]'
                                  : 'text-slate-400 hover:text-slate-200 border border-transparent'
                              }`}
                            >
                              Super {isSuperActive ? '• Actif' : ''}
                            </button>
                          </div>
                        </div>
                      );
                    }

                    if (!isPowerupUnlocked || !areAllClassicPowerupsMaxed) {
                      return (
                        <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2 bg-slate-950/45 px-2.5 py-2 rounded-xl border border-slate-800/60">
                          <div className="flex flex-col">
                            <span className="text-[9px] font-orbitron font-bold text-slate-400">
                              🔒 {sMeta.title}
                            </span>
                            <span className="text-[8px] text-slate-500 font-medium">
                              Requiert tous les power-ups initiaux au max complet
                            </span>
                          </div>
                          <span className="text-[8.5px] font-orbitron font-bold text-slate-500 flex items-center gap-0.5 shrink-0">
                            <Gem className="w-2.5 h-2.5 text-emerald-500/60" />
                            {sMeta.cost?.toLocaleString()}
                          </span>
                        </div>
                      );
                    }

                    if (!isPrevSuperOwned) {
                      return (
                        <div className="pt-2 border-t border-slate-800/80 flex items-center justify-between gap-2 bg-slate-950/50 px-2.5 py-2 rounded-xl border border-slate-800/70">
                          <div className="flex flex-col">
                            <span className="text-[9px] font-orbitron font-bold text-slate-400">
                              🔒 {sMeta.title}
                            </span>
                            <span className="text-[8px] text-slate-500 font-medium">
                              Achetez d’abord : {prevSuperId ? superPowerupMeta[prevSuperId].title : ''}
                            </span>
                          </div>
                          <span className="text-[8.5px] font-orbitron font-bold text-slate-500 flex items-center gap-0.5 shrink-0">
                            <Gem className="w-2.5 h-2.5 text-emerald-500/60" />
                            {sMeta.cost?.toLocaleString()}
                          </span>
                        </div>
                      );
                    }

                    return (
                      <div className="pt-2 border-t border-amber-500/20 flex items-center justify-between gap-2 bg-amber-950/20 px-2.5 py-2 rounded-xl border border-amber-500/30">
                        <div className="flex flex-col">
                          <span className="text-[9.5px] font-orbitron font-black text-amber-300 flex items-center gap-1">
                            <Sparkles className="w-3 h-3 text-amber-400" />
                            {sMeta.title}
                          </span>
                          <span className="text-[8px] text-slate-300 font-medium">{sMeta.desc}</span>
                        </div>
                        <button
                          onClick={() => onBuySuperPowerup(p.id)}
                          disabled={!canBuySuper}
                          className={`px-2.5 py-1.5 rounded-lg font-orbitron font-black text-[9.5px] flex items-center gap-1 border transition-all shrink-0 ${
                            canBuySuper
                              ? 'bg-gradient-to-r from-amber-500/30 to-yellow-500/30 hover:from-amber-500/50 hover:to-yellow-500/50 text-amber-200 border-amber-400/60 cursor-pointer shadow-[0_0_10px_rgba(251,191,36,0.2)]'
                              : 'bg-slate-900 text-slate-500 border-slate-800 cursor-not-allowed'
                          }`}
                        >
                          <Gem className="w-3 h-3 text-emerald-400" />
                          {sMeta.cost?.toLocaleString()}
                        </button>
                      </div>
                    );
                  })()}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* CORE CONTROL DRIVE DECK BAR AT THE GROUND */}
      <div className="mt-2 shrink-0 space-y-2">
        {menuTab === 'decoller' ? (
          isRaidUnlocked && onStartRaid ? (
            <div className="grid grid-cols-3 gap-1.5 max-w-sm mx-auto w-full">
              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                id="btn-play"
                onClick={onStartGame}
                className="flex items-center justify-center gap-1 bg-gradient-to-r from-red-600 to-orange-500 hover:from-red-500 hover:to-orange-400 text-white font-orbitron font-black text-[10px] sm:text-[11px] py-3.5 px-1.5 rounded-xl shadow-lg shadow-red-500/25 transition-all uppercase tracking-wider border border-red-400/25 cursor-pointer whitespace-nowrap"
              >
                SOLO <Rocket className="w-3 h-3 shrink-0" />
              </motion.button>

              <motion.button
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.98 }}
                id="btn-survie"
                onClick={onStartRaid}
                className="flex items-center justify-center gap-1 bg-gradient-to-r from-purple-600 to-fuchsia-600 hover:from-purple-500 hover:to-fuchsia-500 text-white font-orbitron font-black text-[10px] sm:text-[11px] py-3.5 px-1.5 rounded-xl shadow-lg shadow-purple-500/25 transition-all uppercase tracking-wider border border-purple-400/30 cursor-pointer whitespace-nowrap"
              >
                SURVIE <Shield className="w-3 h-3 shrink-0" />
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
                className="flex items-center justify-center gap-1 bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-orbitron font-black text-[10px] sm:text-[11px] py-3.5 px-1.5 rounded-xl shadow-lg shadow-cyan-600/25 transition-all uppercase tracking-wider border border-cyan-400/25 cursor-pointer animate-pulse whitespace-nowrap"
              >
                MULTIJOUEUR <Users className="w-3 h-3 shrink-0" />
              </motion.button>
            </div>
          ) : (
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
          )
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
        {deferredPrompt && (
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
    </motion.div>
  );
};
