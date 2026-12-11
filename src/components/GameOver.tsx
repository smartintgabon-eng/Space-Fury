/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { motion } from 'motion/react';
import { RefreshCw, Home, AlertOctagon, Trophy, Gem, Award } from 'lucide-react';

import { GameMode } from '../types';

interface GameOverProps {
  score: number;
  gems: number;
  isNewRecord: boolean;
  gameMode?: GameMode;
  wave?: number;
  onRestart: () => void;
  onHome: () => void;
}

export const GameOver: React.FC<GameOverProps> = ({
  score,
  gems,
  isNewRecord,
  gameMode = 'infinite',
  wave = 1,
  onRestart,
  onHome,
}) => {
  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      exit={{ opacity: 0, scale: 0.95 }}
      transition={{ duration: 0.3 }}
      className="absolute inset-0 bg-slate-950/95 z-20 flex flex-col justify-between p-6 text-white text-center layout-container"
    >
      {/* HEADER CRASH ALERT CAROUSEL */}
      <div className="mt-12 flex flex-col items-center">
        <motion.div
          animate={{ scale: [1, 1.1, 1] }}
          transition={{ repeat: Infinity, duration: 2, ease: "easeInOut" }}
          className="mb-4 flex items-center justify-center w-20 h-20 rounded-full bg-red-600 border-4 border-red-500 shadow-[0_0_20px_rgba(239,68,68,0.6)]"
        >
          <span className="font-orbitron font-black text-4xl text-white select-none">!</span>
        </motion.div>
        
        <h2 className="text-3xl font-black font-orbitron text-red-500 tracking-wider">
          COLLISION !
        </h2>
        <p className="text-slate-400 text-sm mt-1.5 max-w-xs leading-relaxed px-2">
          Ton vaisseau a été endommagé par un débris spatial.
        </p>
      </div>

      {/* DETAILED DRILLDOWN SCORE CARD */}
      <motion.div 
        initial={{ y: 20, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.2 }}
        className="my-6 space-y-4 bg-[#090b16]/90 border border-slate-800 p-5 rounded-2xl max-w-xs mx-auto w-full backdrop-blur-sm shadow-[0_4px_22px_rgba(0,0,0,0.6)]"
      >
        {/* MODE / WAVE SECTION */}
        <div className="flex justify-between items-center px-1">
          <span className="text-slate-400 font-medium text-sm">Niveau de jeu :</span>
          <span className={`font-orbitron font-black text-xs uppercase tracking-wider tabular-nums ${gameMode === 'raid' ? 'text-red-400' : 'text-cyan-400'}`}>
            {gameMode === 'raid' ? `Raid · Vague ${wave}` : 'Infini'}
          </span>
        </div>

        {/* SCORE SECTION */}
        <div className="flex justify-between items-center px-1">
          <span className="text-slate-400 font-medium text-sm">Score de la manche :</span>
          <span id="end-score" className="font-orbitron font-black text-2xl text-cyan-400 tabular-nums">
            {score.toLocaleString()}
          </span>
        </div>

        {/* GEMS COLLECTED SECTION */}
        <div className="flex justify-between items-center px-1">
          <span className="text-slate-400 font-medium text-sm">Émeraudes récoltées :</span>
          <span id="end-gems" className="font-orbitron font-black text-xl text-emerald-400 flex items-center gap-1 tabular-nums">
            <Gem className="w-4 h-4 text-emerald-400 animate-pulse" />
            {gems.toLocaleString()}
          </span>
        </div>

        <div className="border-t border-slate-800 my-2"></div>

        {/* CONDITIONAL NEW RECORD HIGHLIGHT */}
        <div className="flex justify-between items-center px-1 py-0.5">
          <span className="text-slate-400 font-semibold text-xs">Nouveau record ?</span>
          {isNewRecord ? (
            <span
              className="px-2.5 py-1 rounded bg-pink-600 text-white text-[10px] font-black tracking-widest uppercase font-orbitron shadow-[0_0_8px_rgba(236,72,153,0.3)]"
            >
              RECORD !
            </span>
          ) : (
            <span id="end-no-record" className="text-slate-400 text-xs font-semibold">
              Non
            </span>
          )}
        </div>
      </motion.div>

      {/* ACTION CONTROLS PANEL */}
      <div className="space-y-3 max-w-xs mx-auto w-full pb-6">
        {/* Restart/Recommencer button */}
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          id="btn-restart"
          onClick={onRestart}
          className="w-full bg-gradient-to-r from-emerald-500 to-teal-600 hover:from-emerald-400 hover:to-teal-500 text-white font-orbitron font-black text-lg py-4 rounded-xl shadow-lg shadow-emerald-500/20 transition-all uppercase tracking-widest border border-emerald-300/30 flex items-center justify-center gap-2 cursor-pointer"
        >
          RECOMMENCER
          <RefreshCw className="w-5 h-5" />
        </motion.button>

        {/* Home/Exit back to principal hangar */}
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          id="btn-menu"
          onClick={onHome}
          className="w-full bg-slate-900/80 hover:bg-slate-800 text-slate-300 font-semibold py-3 rounded-xl transition-all border border-slate-800 flex items-center justify-center gap-2 cursor-pointer"
        >
          Retour au Menu Principal
          <Home className="w-4 h-4 text-slate-400" />
        </motion.button>
      </div>
      
      {/* Bottom spacer for clean layouts */}
      <div></div>
    </motion.div>
  );
};
