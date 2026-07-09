/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { Rocket, Zap, Plane, ShieldAlert, Sparkles, Gem } from 'lucide-react';
import { Ship } from '../types';

// Let's create an elegant icon mapper
const IconMap: Record<string, React.ComponentType<any>> = {
  Rocket: Rocket,
  Zap: Zap,
  Plane: Plane,
  Flame: Sparkles,
};

interface SkinsSelectorProps {
  ships: Ship[];
  selectedShipIndex: number;
  unlockedShipsIds: string[];
  totalGems: number;
  onSelectShip: (index: number) => void;
  onBuyShip: (id: string, cost: number) => void;
}

export const SkinsSelector: React.FC<SkinsSelectorProps> = ({
  ships,
  selectedShipIndex,
  unlockedShipsIds,
  totalGems,
  onSelectShip,
  onBuyShip,
}) => {
  return (
    <div className="my-6">
      <p className="text-sm text-cyan-300 font-bold mb-3 tracking-widest uppercase flex items-center justify-center gap-2">
        <Sparkles className="w-4 h-4 text-cyan-400 animate-pulse" />
        CHOISIS TON VAISSEAU
      </p>
      
      <div className="flex justify-start sm:justify-center gap-3 md:gap-4 overflow-x-auto py-3 px-3 min-w-0" id="ship-selector">
        {ships.map((ship, index) => {
          const isUnlocked = unlockedShipsIds.includes(ship.id);
          const isSelected = selectedShipIndex === index;
          const IconComponent = IconMap[ship.iconName] || Rocket;

          return (
            <button
              key={ship.id}
              className={`flex flex-col items-center justify-between p-3 rounded-xl border-2 w-24 h-28 transform transition-all duration-300 relative shrink-0 ${
                isSelected
                  ? 'border-cyan-400 bg-cyan-950/40 text-cyan-300 scale-105 shadow-[0_0_15px_rgba(34,211,238,0.25)]'
                  : isUnlocked
                  ? 'border-slate-800 bg-slate-900/60 text-slate-400 hover:border-slate-700 hover:text-slate-300 cursor-pointer'
                  : 'border-slate-900 bg-slate-950/40 text-slate-500 hover:border-slate-800 cursor-pointer'
              }`}
              onClick={() => {
                if (isUnlocked) {
                  onSelectShip(index);
                } else if (totalGems >= ship.cost) {
                  onBuyShip(ship.id, ship.cost);
                  onSelectShip(index);
                }
              }}
              aria-label={`Select ship ${ship.name}`}
            >
              {/* Ship Icon with Glow */}
              <div 
                className="text-2xl mt-1 transition-transform duration-300"
                style={{
                  color: ship.color,
                  filter: `drop-shadow(0 0 6px ${ship.color})`
                }}
              >
                <IconComponent className="w-8 h-8" />
              </div>

              {/* Status/Cost Ticker */}
              <div className="text-center w-full mt-2">
                <div className="text-[10px] font-bold truncate w-full tracking-wide">
                  {ship.name}
                </div>
                {isSelected ? (
                  <span className="text-[9px] font-black text-cyan-400 uppercase tracking-widest block mt-1 animate-pulse">
                    Équipé
                  </span>
                ) : isUnlocked ? (
                  <span className="text-[9px] text-slate-400 uppercase tracking-widest block mt-1">
                    Choisir
                  </span>
                ) : (
                  <span className="text-[9px] text-amber-500 font-bold uppercase tracking-wider flex items-center justify-center gap-0.5 mt-1">
                    <Gem className="w-2.5 h-2.5 text-emerald-400" />
                    {ship.cost}
                  </span>
                )}
              </div>

              {/* Padlock for Locked Ships */}
              {!isUnlocked && (
                <div className="absolute top-1 right-1">
                  <span className="text-[8px] bg-slate-950/90 text-amber-500 px-1 py-0.5 rounded border border-amber-500/30">
                    LOCKED
                  </span>
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
};
