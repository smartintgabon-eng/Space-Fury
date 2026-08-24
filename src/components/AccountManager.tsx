/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { User, LogIn, LogOut, RefreshCw, X, Check, Award, Sparkles, Gem } from 'lucide-react';
import { playSound } from '../utils/audio';

interface AccountManagerProps {
  isOpen: boolean;
  onClose: () => void;
  username: string | null;
  totalGems: number;
  bestScore: number;
  onLogin: (name: string) => void;
  onLogout: () => void;
  onRebirth: () => void;
  onApplyPromoCode: (code: string) => { success: boolean; message: string };
}

export const AccountManager: React.FC<AccountManagerProps> = ({
  isOpen,
  onClose,
  username,
  totalGems,
  bestScore,
  onLogin,
  onLogout,
  onRebirth,
  onApplyPromoCode,
}) => {
  const [inputName, setInputName] = useState('');
  const [showRebirthConfirm, setShowRebirthConfirm] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [promoCodeInput, setPromoCodeInput] = useState('');
  const [promoFeedback, setPromoFeedback] = useState<{ success: boolean; message: string } | null>(null);

  useEffect(() => {
    if (promoFeedback) {
      const timer = setTimeout(() => {
        setPromoFeedback(null);
      }, 3000);
      return () => clearTimeout(timer);
    }
  }, [promoFeedback]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = inputName.trim();
    if (!cleanName) {
      setErrorMsg('Le nom d\'utilisateur ne peut pas être vide.');
      return;
    }
    if (cleanName.length < 3) {
      setErrorMsg('Le nom d\'utilisateur doit contenir au moins 3 caractères.');
      return;
    }
    if (cleanName.length > 15) {
      setErrorMsg('Le nom d\'utilisateur ne peut pas dépasser 15 caractères.');
      return;
    }
    setErrorMsg('');
    onLogin(cleanName);
    playSound('powerup');
    setInputName('');
  };

  const handleRebirthClick = () => {
    playSound('collect');
    setShowRebirthConfirm(true);
  };

  const handleConfirmRebirth = () => {
    playSound('shield_break');
    onRebirth();
    setShowRebirthConfirm(false);
    onClose();
  };

  if (!isOpen) return null;

  return (
    <div className="absolute inset-0 bg-slate-950/95 z-50 flex flex-col justify-center p-6 text-white text-center font-rajdhani overflow-y-auto">
      <div className="max-w-md w-full mx-auto bg-slate-900 border-2 border-cyan-500/40 rounded-3xl p-6 shadow-[0_0_30px_rgba(6,182,212,0.25)] relative">
        {/* Close Button */}
        <button
          onClick={() => {
            playSound('collect');
            onClose();
          }}
          className="absolute top-4 right-4 text-slate-400 hover:text-white hover:scale-110 transition-transform cursor-pointer"
        >
          <X className="w-6 h-6" />
        </button>

        {!showRebirthConfirm ? (
          <div className="space-y-5">
            {/* Header */}
            <div className="flex flex-col items-center">
              <div className="mb-2 flex items-center justify-center w-16 h-16 rounded-full bg-cyan-950 border-2 border-cyan-500 shadow-[0_0_15px_rgba(6,182,212,0.3)]">
                <User className="w-8 h-8 text-cyan-400" />
              </div>
              <h2 className="text-2xl font-black font-orbitron text-cyan-400 tracking-wider">
                PROFIL PILOTE
              </h2>
              <p className="text-slate-400 text-xs mt-0.5">
                Gérez votre compte et votre progression stellaire
              </p>
            </div>

            {/* Current Account Card */}
            {username ? (
              <div className="bg-slate-950/80 border border-slate-800 p-4 rounded-2xl text-left space-y-3">
                <div className="flex justify-between items-center">
                  <span className="text-xs text-slate-500 font-bold uppercase tracking-wider">PILOTE ACTIF</span>
                  <span className="bg-emerald-500/10 text-emerald-400 border border-emerald-500/20 px-2 py-0.5 rounded text-[9px] font-orbitron font-black tracking-wider uppercase">CONNECTÉ</span>
                </div>
                <div className="font-orbitron font-black text-xl text-white tracking-wide truncate">
                  👤 {username}
                </div>

                <div className="border-t border-slate-900 my-2 pt-2 grid grid-cols-2 gap-2 text-xs">
                  <div className="bg-slate-900/60 p-2 rounded-xl border border-slate-800/50 flex flex-col items-center">
                    <span className="text-[9px] text-slate-500 font-bold uppercase">Score Record</span>
                    <span className="font-orbitron font-extrabold text-white text-sm">{bestScore.toLocaleString()}</span>
                  </div>
                  <div className="bg-slate-900/60 p-2 rounded-xl border border-slate-800/50 flex flex-col items-center">
                    <span className="text-[9px] text-slate-500 font-bold uppercase">Émeraudes</span>
                    <span className="font-orbitron font-extrabold text-emerald-400 text-sm flex items-center gap-0.5">
                      <Gem className="w-3 h-3" />
                      {totalGems.toLocaleString()}
                    </span>
                  </div>
                </div>

                <button
                  onClick={() => {
                    playSound('collect');
                    onLogout();
                  }}
                  className="w-full mt-2 bg-red-950/30 hover:bg-red-900/40 text-red-400 border border-red-500/20 py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 cursor-pointer transition-colors"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  Se déconnecter
                </button>
              </div>
            ) : (
              <form onSubmit={handleSubmit} className="space-y-3">
                <div className="text-left">
                  <label className="text-xs text-slate-400 font-bold uppercase tracking-widest block mb-1.5 ml-1">
                    Saisir un nom de pilote
                  </label>
                  <input
                    type="text"
                    value={inputName}
                    onChange={(e) => setInputName(e.target.value)}
                    placeholder="Ex: Sébastien, NovaPilot..."
                    className="w-full bg-slate-950 border-2 border-slate-800 focus:border-cyan-500/70 text-white rounded-xl px-4 py-3 text-sm focus:outline-none transition-all font-orbitron font-semibold tracking-wide"
                  />
                  {errorMsg && (
                    <p className="text-red-400 text-[11px] font-bold mt-1 ml-1">{errorMsg}</p>
                  )}
                </div>

                <button
                  type="submit"
                  className="w-full bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-orbitron font-black text-sm py-3.5 rounded-xl shadow-lg shadow-cyan-500/20 transition-all uppercase tracking-widest border border-cyan-300/30 flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <LogIn className="w-4 h-4" />
                  Créer / Se connecter
                </button>
              </form>
            )}

            {/* Promo Code Entry Form */}
            <div className="border-t border-slate-800/80 pt-4 text-left space-y-2">
              <label className="text-xs text-slate-400 font-bold uppercase tracking-widest block ml-1">
                🎟️ Code Promo Récompense
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={promoCodeInput}
                  onChange={(e) => {
                    setPromoCodeInput(e.target.value);
                    setPromoFeedback(null);
                  }}
                  placeholder="Saisir un code promo..."
                  className="flex-1 bg-slate-950 border-2 border-slate-800 focus:border-cyan-500/70 text-white rounded-xl px-3 py-2 text-xs focus:outline-none transition-all font-orbitron font-semibold tracking-wider"
                />
                <button
                  type="button"
                  onClick={() => {
                    playSound('collect');
                    if (!promoCodeInput.trim()) return;
                    const res = onApplyPromoCode(promoCodeInput);
                    setPromoFeedback(res);
                    if (res.success) {
                      setPromoCodeInput('');
                    }
                  }}
                  className="bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-orbitron font-black text-xs px-4 py-2 rounded-xl shadow-md transition-all uppercase cursor-pointer"
                >
                  Valider
                </button>
              </div>
              {promoFeedback && (
                <p className={`text-[11px] font-bold mt-1 ml-1 leading-normal ${promoFeedback.success ? 'text-emerald-400' : 'text-red-400'}`}>
                  {promoFeedback.message}
                </p>
              )}
            </div>

            {/* Rebirth / Renaissance Button */}
            <div className="border-t border-slate-800/80 pt-4 space-y-2">
              <div className="text-xs text-slate-500 font-medium leading-relaxed">
                Le bouton <span className="text-amber-400 font-bold">RENAISSANCE</span> réinitialisera toute votre progression (score, émeraudes, vaisseaux déverrouillés, améliorations d'atelier) mais conservera votre nom de pilote.
              </div>
              <button
                onClick={handleRebirthClick}
                className="w-full bg-gradient-to-r from-amber-600/20 to-yellow-600/20 hover:from-amber-600/40 hover:to-yellow-600/40 text-yellow-400 border border-yellow-500/30 py-3.5 rounded-xl text-xs font-orbitron font-extrabold tracking-widest flex items-center justify-center gap-2 cursor-pointer transition-all uppercase"
              >
                <RefreshCw className="w-3.5 h-3.5 animate-spin" style={{ animationDuration: '6s' }} />
                Renaissance (Réinitialiser)
              </button>
            </div>
          </div>
        ) : (
          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            className="space-y-5 py-2"
          >
            {/* Rebirth Confirmation Modal screen */}
            <div className="flex flex-col items-center">
              <div className="mb-2 flex items-center justify-center w-16 h-16 rounded-full bg-yellow-950 border-2 border-yellow-500 shadow-[0_0_15px_rgba(234,179,8,0.3)]">
                <RefreshCw className="w-8 h-8 text-yellow-400 animate-spin" style={{ animationDuration: '4s' }} />
              </div>
              <h2 className="text-2xl font-black font-orbitron text-yellow-500 tracking-wider uppercase">
                CONFIRMER LA RENAISSANCE
              </h2>
            </div>

            <div className="bg-slate-950/90 border border-yellow-500/20 p-4 rounded-2xl text-slate-300 text-xs leading-relaxed space-y-3">
              <p className="font-extrabold text-amber-400 text-sm">
                ⚠️ ATTENTION : CETTE ACTION EST IRRÉVERSIBLE !
              </p>
              <p>
                En renaissant dans le flot cosmique :
              </p>
              <ul className="text-left space-y-1.5 list-disc pl-4 font-semibold text-slate-400">
                <li>Vos <span className="text-emerald-400">émeraudes</span> seront remises à <span className="text-white">0</span>.</li>
                <li>Votre <span className="text-cyan-400">record de score</span> sera remis à <span className="text-white">0</span>.</li>
                <li>Tous les <span className="text-white">vaisseaux</span> achetés seront reverrouillés.</li>
                <li>Toutes les <span className="text-emerald-400">améliorations d'atelier</span> seront remises au niveau 1.</li>
                <li>Votre nom de pilote <span className="text-yellow-400">👤 {username || 'Invité'}</span> sera conservé intact.</li>
              </ul>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <button
                onClick={() => {
                  playSound('collect');
                  setShowRebirthConfirm(false);
                }}
                className="bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold py-3.5 rounded-xl text-xs uppercase cursor-pointer"
              >
                Annuler
              </button>
              <button
                onClick={handleConfirmRebirth}
                className="bg-gradient-to-r from-red-600 to-orange-500 hover:from-red-500 hover:to-orange-400 text-white font-orbitron font-black py-3.5 rounded-xl text-xs uppercase tracking-wider shadow-lg shadow-red-500/20 cursor-pointer flex items-center justify-center gap-1.5"
              >
                <Check className="w-4 h-4" />
                Renaître maintenant
              </button>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
};
