/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type GameMode = 'infinite' | 'raid';

export interface Ship {
  id: string;
  name: string;
  color: string;
  glow: string;
  cost: number;
  iconName: 'Rocket' | 'Ship' | 'Flame' | 'Plane' | 'Zap'; // Lucide icon mapping
}

export interface Star {
  x: number;
  y: number;
  size: number;
  speed: number;
  color: string;
}

export type HazardType = 'asteroid' | 'comet' | 'spaceDebris';

export interface Hazard {
  id: string;
  x: number;
  y: number;
  radius: number;
  speed: number;
  angle: number;
  spinSpeed: number;
  spinAngle: number;
  color: string;
  hType: HazardType;
  maxHp: number;
  hp: number;
  isExplosive?: boolean;
  isMeteor?: boolean;
}

export type GemType = 'emerald' | 'sapphire' | 'ruby';

export interface Gem {
  id: string;
  x: number;
  y: number;
  radius: number;
  speed: number;
  value: number;
  type: GemType;
  color: string;
}

export type PowerUpType = 'shield' | 'magnet' | 'slowmo' | 'repair' | 'shoot' | 'bomb' | 'mine';

export interface PowerUpUpgrade {
  duration: number; // Level 1..5
  spawn: number;    // Level 1..5
  power: number;    // Level 1..5
  damage?: number;  // Level 1..5 (used by Mine Spatiale Puissance)
}

export interface UpgradesState {
  shield: PowerUpUpgrade;
  magnet: PowerUpUpgrade;
  slowmo: PowerUpUpgrade;
  repair: PowerUpUpgrade; // Blindage+
  shoot: PowerUpUpgrade; // Tir laser
  bomb: PowerUpUpgrade;  // Bombe frontale
  mine: PowerUpUpgrade;  // Mines spatiales
}

export interface PowerUp {
  id: string;
  x: number;
  y: number;
  radius: number;
  speed: number;
  type: PowerUpType;
  color: string;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  alpha: number;
  decay: number;
  text?: string;
}
