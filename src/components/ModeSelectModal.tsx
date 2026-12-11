/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { motion } from 'motion/react';
import { Infinity as InfinityIcon, Skull, Lock, Gem, ShieldAlert, Zap, X, Rocket } from 'lucide-react';
import { GameMode } from '../types';
import { playSound } from '../utils/audio';

interface ModeSelectModalProps {
  isOpen: boolean;
  isRaidUnlocked: boolean;
  activeShipName: string;
  activeShipLevel: number;
  onSelectMode: (mode: GameMode) => void;
  onClose: () => void;
}

export const ModeSelectModal: React.FC<ModeSelectModalProps> = ({
  isOpen,
  isRaidUnlocked,
  activeShipName,
  activeShipLevel,
  onSelectMode,
  onClose,
}) => {
  if (!isOpen) return null;

  return (
    <div
      className="absolute inset-0 bg-slate-950/95 z-40 flex flex-col justify-center p-4 sm:p-6 text-white font-rajdhani overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="mode-select-title"
    >
      <motion.div
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.18 }}
        className="max-w-sm w-full mx-auto bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-2xl relative space-y-4"
      >
        <button
          type="button"
          onClick={() => {
            playSound('collect');
            onClose();
          }}
          aria-label="Fermer"
          className="absolute top-4 right-4 w-10 h-10 flex items-center justify-center rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        <div className="text-left pr-10">
          <h2
            id="mode-select-title"
            className="text-xl font-black font-orbitron text-white tracking-wide"
          >
            Choisir un niveau
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            Sélectionnez votre mode de vol Solo avant le décollage.
          </p>
        </div>

        <div className="space-y-3">
          {/* MODE INFINI */}
          <div className="bg-slate-950/80 border border-cyan-500/30 rounded-xl p-4 space-y-3 text-left">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <InfinityIcon className="w-5 h-5 text-cyan-400 shrink-0" />
                <h3 className="font-orbitron font-black text-base text-cyan-300">
                  Infini
                </h3>
              </div>
              <span className="text-[11px] font-semibold text-cyan-400">
                Classique
              </span>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Le niveau classique progressif. Survivez le plus longtemps possible face aux astéroïdes et escadrons ennemis.
            </p>

            <div className="text-[11px] text-slate-400 flex flex-wrap items-center gap-x-2 gap-y-1">
              <span>Résistance normale</span>
              <span aria-hidden="true">·</span>
              <span>Power-ups standard</span>
            </div>

            <button
              type="button"
              onClick={() => {
                playSound('powerup');
                onSelectMode('infinite');
              }}
              className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-cyan-600 to-blue-600 hover:from-cyan-500 hover:to-blue-500 text-white font-orbitron font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
            >
              <Rocket className="w-4 h-4 shrink-0" />
              Jouer en Infini
            </button>
          </div>

          {/* MODE RAID */}
          <div
            className={`rounded-xl p-4 space-y-3 text-left border ${
              isRaidUnlocked
                ? 'bg-slate-950/85 border-red-500/40'
                : 'bg-slate-950/50 border-slate-800 opacity-90'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                {isRaidUnlocked ? (
                  <Skull className="w-5 h-5 text-red-400 shrink-0" />
                ) : (
                  <Lock className="w-5 h-5 text-slate-500 shrink-0" />
                )}
                <h3
                  className={`font-orbitron font-black text-base ${
                    isRaidUnlocked ? 'text-red-400' : 'text-slate-400'
                  }`}
                >
                  Raid
                </h3>
              </div>
              <span
                className={`text-[11px] font-bold ${
                  isRaidUnlocked ? 'text-amber-400' : 'text-slate-500'
                }`}
              >
                {isRaidUnlocked ? 'Survie extrême' : 'Verrouillé'}
              </span>
            </div>

            <p className="text-xs text-slate-300 leading-relaxed">
              Affrontez des armadas dévastatrices toutes les 5 vagues pour décrocher des primes massives en émeraudes.
            </p>

            <div className="space-y-1 text-[11px] text-slate-300 border-t border-slate-800/80 pt-2">
              <div className="flex items-center justify-between">
                <span className="text-slate-400 flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5 text-red-400 shrink-0" />
                  Résistance vaisseaux
                </span>
                <span className="font-orbitron font-bold text-red-400 tabular-nums">-60 %</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400 flex items-center gap-1.5">
                  <Zap className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  Power-ups en vol
                </span>
                <span className="font-orbitron font-bold text-amber-300 tabular-nums">-50 %</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-400 flex items-center gap-1.5">
                  <Gem className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                  Toutes les 5 vagues
                </span>
                <span className="font-orbitron font-bold text-emerald-400 tabular-nums">+5 000 💎</span>
              </div>
            </div>

            {isRaidUnlocked ? (
              <button
                type="button"
                onClick={() => {
                  playSound('powerup');
                  onSelectMode('raid');
                }}
                className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-red-600 to-orange-600 hover:from-red-500 hover:to-orange-500 text-white font-orbitron font-black text-xs uppercase tracking-wider flex items-center justify-center gap-2 transition-colors cursor-pointer whitespace-nowrap"
              >
                <Skull className="w-4 h-4 shrink-0" />
                Lancer le Raid
              </button>
            ) : (
              <div className="w-full py-2.5 px-3 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 text-[11px] font-semibold flex items-center justify-center gap-1.5 text-center">
                <Lock className="w-3.5 h-3.5 text-slate-500 shrink-0" />
                <span>
                  Requiert {activeShipName} au Lv2+ (actuel : Lv{activeShipLevel})
                </span>
              </div>
            )}
          </div>
        </div>
      </motion.div>
    </div>
  );
};
