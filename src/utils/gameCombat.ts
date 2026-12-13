/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { GameMode, Gem, Hazard, PowerUp, PowerUpType, UpgradesState } from '../types';

export interface Laser {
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
  owner?: string;
}

export interface SpaceMine {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  color: string;
  spin: number;
  owner?: string;
  mineDmgLvl?: number;
  hasSuperMine?: boolean;
}

export interface BombWave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  color: string;
}

export interface Enemy {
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

export type EnemyWeaponKind = 'standard' | 'warhead' | 'destructor_laser' | 'torpedo' | 'shrapnel';

export interface EnemyLaser {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  color: string;
  radius: number;
  kind?: EnemyWeaponKind;
}

export interface EnemyMine {
  id: string;
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  life: number;
  spin: number;
}

export interface EmpZone {
  id: string;
  x: number;
  y: number;
  vy: number;
  radius: number;
  life: number;
  maxLife: number;
  pulsePhase: number;
}

export const SHIP_VISUAL_CONFIG: Record<string, { name: string; color: string; glow: string }> = {
  'neon-cyan': { name: 'Alpha Neon', color: '#06b6d4', glow: '#22d3ee' },
  'neon-pink': { name: 'Vortex Rose', color: '#f9a8d4', glow: '#fce7f3' },
  'neon-gold': { name: 'Phoenix Or', color: '#f59e0b', glow: '#fbbf24' },
  'pinkie-jet': { name: 'Pinkie Jet', color: '#ec4899', glow: '#f472b6' },
  'phoenix-vert': { name: 'Phoenix Vert', color: '#84cc16', glow: '#eab308' },
  'eclair-diamant': { name: 'Éclair Diamant', color: '#0ea5e9', glow: '#bae6fd' },
  'orion-jet': { name: 'Orion Jet', color: '#f97316', glow: '#ef4444' },
  'faucon-4': { name: 'Faucon 4', color: '#ffffff', glow: '#ef4444' },
  'split-fire': { name: 'Split Fire', color: '#f97316', glow: '#3b82f6' },
  'fire-light': { name: 'Fire Light', color: '#ff1e1e', glow: '#f87171' },
};

export function getPowerUpDurationMs(
  upgrades: UpgradesState | undefined,
  type: keyof UpgradesState,
  baseMs = 10000
): number {
  const lvl = upgrades?.[type]?.duration || 1;
  return baseMs + (lvl - 1) * 1600;
}

export function getMagnetRadiusPx(upgrades: UpgradesState | undefined): number {
  const lvl = upgrades?.magnet?.power || 1;
  return 130 + (lvl - 1) * 35;
}

export function getSlowMoCoeff(upgrades: UpgradesState | undefined): number {
  const lvl = upgrades?.slowmo?.power || 1;
  return Math.max(0.18, 0.38 - (lvl - 1) * 0.05);
}

export function getRepairHealPct(upgrades: UpgradesState | undefined): number {
  const lvl = upgrades?.repair?.power || 1;
  return 20 + (lvl - 1) * 5;
}

export function getShootIntervalMs(
  upgrades: UpgradesState | undefined,
  isEmpJammed: boolean
): number {
  const lvl = upgrades?.shoot?.power || 1;
  const classicInterval = Math.max(160, 380 - (lvl - 1) * 55);
  return isEmpJammed ? Math.round(classicInterval * 1.65) : classicInterval;
}

export function getShootDamageVal(upgrades: UpgradesState | undefined): number {
  const lvl = upgrades?.shoot?.power || 1;
  return 25 + (lvl - 1) * 6;
}

export function getNextPowerupIntervalMs(
  upgrades: UpgradesState | undefined,
  type: keyof UpgradesState,
  gameMode: GameMode,
  superPowerups: PowerUpType[]
): number {
  const lvl = upgrades?.[type]?.spawn || 1;
  let baseInterval: number;
  switch (lvl) {
    case 1: baseInterval = 32000 + Math.random() * 8000; break;
    case 2: baseInterval = 20000 + Math.random() * 6000; break;
    case 3: baseInterval = 12000 + Math.random() * 4000; break;
    case 4: baseInterval = 6500 + Math.random() * 2500; break;
    case 5: baseInterval = 3000 + Math.random() * 2000; break;
    default: baseInterval = 32000 + Math.random() * 8000; break;
  }
  const shootRarityMult = type === 'shoot' ? 1 / 0.45 : 1.0;
  if (gameMode === 'raid') {
    return baseInterval * 2.0 * shootRarityMult;
  }
  if (type === 'repair' && superPowerups.includes('repair')) {
    return baseInterval / 0.70;
  }
  return baseInterval * shootRarityMult;
}

export function getGemSpawnIntervalMs(_gameMode: GameMode): number {
  return 1500;
}

export function getTalentCooldownMs(shipId: string): number {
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
}

export function getOrangeGiantBossHp(shipId: string): number {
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
}

export function buildTalentLasers(
  shipId: string,
  shipColor: string,
  px: number,
  py: number,
  owner?: string
): Laser[] {
  const superDmg = 250;
  const uid = () => `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;

  switch (shipId) {
    case 'neon-cyan':
      return [{ id: uid(), x: px, y: py - 22, vx: 0, vy: -20, color: '#22d3ee', radius: 18, damage: superDmg * 1.8, isTalent: true, owner }];
    case 'neon-pink':
      return [
        { id: uid(), x: px - 11, y: py - 18, vx: 0, vy: -18, color: '#fbcfe8', radius: 6, damage: superDmg, isTalent: true, owner },
        { id: uid(), x: px + 11, y: py - 18, vx: 0, vy: -18, color: '#fbcfe8', radius: 6, damage: superDmg, isTalent: true, owner },
      ];
    case 'neon-gold':
      return [
        { id: uid(), x: px - 18, y: py - 18, vx: -0.4, vy: -14, color: '#fbbf24', radius: 9, damage: superDmg, isTalent: true, owner },
        { id: uid(), x: px, y: py - 22, vx: 0, vy: -15, color: '#fbbf24', radius: 10, damage: superDmg * 1.2, isTalent: true, owner },
        { id: uid(), x: px + 18, y: py - 18, vx: 0.4, vy: -14, color: '#fbbf24', radius: 9, damage: superDmg, isTalent: true, owner },
      ];
    case 'pinkie-jet':
      return [
        { id: uid(), x: px - 18, y: py - 18, vx: 0, vy: -17, color: '#ec4899', radius: 7, damage: superDmg, isTalent: true, owner },
        { id: uid(), x: px, y: py - 22, vx: 0, vy: -18, color: '#f472b6', radius: 8, damage: superDmg * 1.1, isTalent: true, owner },
        { id: uid(), x: px + 18, y: py - 18, vx: 0, vy: -17, color: '#ec4899', radius: 7, damage: superDmg, isTalent: true, owner },
      ];
    case 'phoenix-vert':
      return [
        { id: uid(), x: px - 26, y: py - 15, vx: 0, vy: -16, color: '#84cc16', radius: 7, damage: superDmg, isTalent: true, owner },
        { id: uid(), x: px - 9, y: py - 20, vx: 0, vy: -16, color: '#a3e635', radius: 8, damage: superDmg * 1.1, isTalent: true, owner },
        { id: uid(), x: px + 9, y: py - 20, vx: 0, vy: -16, color: '#a3e635', radius: 8, damage: superDmg * 1.1, isTalent: true, owner },
        { id: uid(), x: px + 26, y: py - 15, vx: 0, vy: -16, color: '#84cc16', radius: 7, damage: superDmg, isTalent: true, owner },
      ];
    case 'eclair-diamant':
      return [
        { id: uid(), x: px - 27, y: py - 15, vx: 0, vy: -20, color: '#0ea5e9', radius: 5, damage: superDmg, isLightning: true, isTalent: true, owner },
        { id: uid(), x: px - 9, y: py - 18, vx: 0, vy: -20, color: '#bae6fd', radius: 5, damage: superDmg, isLightning: true, isTalent: true, owner },
        { id: uid(), x: px + 9, y: py - 18, vx: 0, vy: -20, color: '#bae6fd', radius: 5, damage: superDmg, isLightning: true, isTalent: true, owner },
        { id: uid(), x: px + 27, y: py - 15, vx: 0, vy: -20, color: '#0ea5e9', radius: 5, damage: superDmg, isLightning: true, isTalent: true, owner },
      ];
    case 'orion-jet':
      return [
        { id: uid(), x: px - 16, y: py - 18, vx: 0, vy: -25, color: '#f97316', radius: 6, damage: superDmg, isTalent: true, owner },
        { id: uid(), x: px, y: py - 22, vx: 0, vy: -26, color: '#ef4444', radius: 7, damage: superDmg * 1.1, isTalent: true, owner },
        { id: uid(), x: px + 16, y: py - 18, vx: 0, vy: -25, color: '#f97316', radius: 6, damage: superDmg, isTalent: true, owner },
      ];
    case 'faucon-4':
      return [
        { id: uid(), x: px - 25, y: py - 15, vx: 0, vy: -17, color: '#ffffff', radius: 9, damage: superDmg * 1.2, isTalent: true, owner },
        { id: uid(), x: px - 8, y: py - 20, vx: 0, vy: -18, color: '#ef4444', radius: 9, damage: superDmg * 1.2, isTalent: true, owner },
        { id: uid(), x: px + 8, y: py - 20, vx: 0, vy: -18, color: '#ef4444', radius: 9, damage: superDmg * 1.2, isTalent: true, owner },
        { id: uid(), x: px + 25, y: py - 15, vx: 0, vy: -17, color: '#ffffff', radius: 9, damage: superDmg * 1.2, isTalent: true, owner },
      ];
    case 'split-fire':
      return [
        { id: uid(), x: px - 18, y: py - 18, vx: 0, vy: -22, color: '#f97316', radius: 8, damage: superDmg * 1.3, isTalent: true, owner },
        { id: uid(), x: px, y: py - 22, vx: 0, vy: -22, color: '#3b82f6', radius: 9, damage: superDmg * 1.4, isTalent: true, owner },
        { id: uid(), x: px + 18, y: py - 18, vx: 0, vy: -22, color: '#f97316', radius: 8, damage: superDmg * 1.3, isTalent: true, owner },
      ];
    case 'fire-light':
      return [
        { id: uid(), x: px - 26, y: py - 15, vx: 0, vy: -22, color: '#ff1e1e', radius: 8, damage: superDmg * 1.35, isTalent: true, owner },
        { id: uid(), x: px - 9, y: py - 20, vx: 0, vy: -23, color: '#ef4444', radius: 9, damage: superDmg * 1.45, isTalent: true, owner },
        { id: uid(), x: px + 9, y: py - 20, vx: 0, vy: -23, color: '#ef4444', radius: 9, damage: superDmg * 1.45, isTalent: true, owner },
        { id: uid(), x: px + 26, y: py - 15, vx: 0, vy: -22, color: '#ff1e1e', radius: 8, damage: superDmg * 1.35, isTalent: true, owner },
      ];
    default:
      return [{ id: uid(), x: px, y: py - 20, vx: 0, vy: -16, color: shipColor || '#06b6d4', radius: 8, damage: superDmg, isTalent: true, owner }];
  }
}

export function buildNormalShootLasers(
  shipColor: string,
  shootWeaponLvl: number,
  activeLaserDmg: number,
  isSuperDestructor: boolean,
  px: number,
  py: number,
  owner?: string
): Laser[] {
  const uid = () => `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  const color = isSuperDestructor ? '#facc15' : (shipColor || '#ef4444');
  const extraRad = isSuperDestructor ? 2 : 0;

  if (shootWeaponLvl < 3) {
    return [
      { id: uid(), x: px - 6, y: py - 18, vx: 0, vy: -12, color, radius: 4 + extraRad, damage: activeLaserDmg, isDestructor: isSuperDestructor, owner },
      { id: uid(), x: px + 6, y: py - 18, vx: 0, vy: -12, color, radius: 4 + extraRad, damage: activeLaserDmg, isDestructor: isSuperDestructor, owner },
    ];
  } else if (shootWeaponLvl < 5) {
    return [
      { id: uid(), x: px - 8, y: py - 16, vx: -1.0, vy: -12, color, radius: 4.5 + extraRad, damage: activeLaserDmg * 1.1, isDestructor: isSuperDestructor, owner },
      { id: uid(), x: px, y: py - 20, vx: 0, vy: -12.5, color, radius: 4.5 + extraRad, damage: activeLaserDmg * 1.1, isDestructor: isSuperDestructor, owner },
      { id: uid(), x: px + 8, y: py - 16, vx: 1.0, vy: -12, color, radius: 4.5 + extraRad, damage: activeLaserDmg * 1.1, isDestructor: isSuperDestructor, owner },
    ];
  }
  return [
    { id: uid(), x: px - 12, y: py - 14, vx: -2.0, vy: -12, color, radius: 5 + extraRad, damage: activeLaserDmg, isDestructor: isSuperDestructor, owner },
    { id: uid(), x: px - 4, y: py - 20, vx: -0.4, vy: -13, color, radius: 5.5 + extraRad, damage: activeLaserDmg * 1.3, isDestructor: isSuperDestructor, owner },
    { id: uid(), x: px + 4, y: py - 20, vx: 0.4, vy: -13, color, radius: 5.5 + extraRad, damage: activeLaserDmg * 1.3, isDestructor: isSuperDestructor, owner },
    { id: uid(), x: px + 12, y: py - 14, vx: 2.0, vy: -12, color, radius: 5 + extraRad, damage: activeLaserDmg, isDestructor: isSuperDestructor, owner },
  ];
}

export interface DrawShipOpts {
  x: number;
  y: number;
  tiltAngle: number;
  color: string;
  hasPowerupShield: boolean;
  hasSuperShield: boolean;
  hasTalentActive: boolean;
  shipUpgradeLevel: number;
  isEmpJammed: boolean;
  timestamp: number;
  opacity?: number;
  label?: string;
  labelColor?: string;
}

export function drawSpaceFuryShip(ctx: CanvasRenderingContext2D, opts: DrawShipOpts): void {
  const {
    x,
    y,
    tiltAngle,
    color,
    hasPowerupShield,
    hasSuperShield,
    hasTalentActive,
    shipUpgradeLevel,
    isEmpJammed,
    timestamp,
    opacity = 1,
    label,
    labelColor = '#94a3b8',
  } = opts;

  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.translate(x, y);
  ctx.rotate(tiltAngle);

  // Exhaust flame
  ctx.fillStyle = '#f97316';
  ctx.beginPath();
  ctx.moveTo(-6, 8);
  ctx.lineTo(0, 22);
  ctx.lineTo(6, 8);
  ctx.closePath();
  ctx.fill();

  // Exact SpaceFury interceptor hull
  ctx.strokeStyle = color;
  ctx.fillStyle = '#0b0f19';
  ctx.lineWidth = 3.0;

  ctx.beginPath();
  ctx.moveTo(0, -22);
  ctx.lineTo(16, 8);
  ctx.lineTo(5, 8);
  ctx.lineTo(0, 4);
  ctx.lineTo(-5, 8);
  ctx.lineTo(-16, 8);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Pilot cockpit glass
  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -14);
  ctx.lineTo(4, -3);
  ctx.lineTo(0, 2);
  ctx.lineTo(-4, -3);
  ctx.closePath();
  ctx.fill();

  ctx.restore();

  if (hasPowerupShield) {
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.translate(x, y);
    ctx.strokeStyle = hasSuperShield ? '#fbbf24' : '#22d3ee';
    ctx.lineWidth = hasSuperShield ? 3.0 : 2.4;

    ctx.beginPath();
    ctx.arc(0, 0, 27, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = hasSuperShield ? 'rgba(251, 191, 36, 0.14)' : 'rgba(34, 211, 238, 0.12)';
    ctx.fill();

    if (hasSuperShield) {
      ctx.strokeStyle = '#22d3ee';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(0, 0, 31, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (hasTalentActive) {
    const hasTalentShield = shipUpgradeLevel >= 3;
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.translate(x, y);
    ctx.strokeStyle = color;
    ctx.lineWidth = (hasTalentShield ? 3.2 : 2.0) + Math.sin(timestamp * 0.02) * 0.8;

    ctx.beginPath();
    ctx.arc(0, 0, hasTalentShield ? 33 : 31, 0, Math.PI * 2);
    ctx.stroke();

    if (hasTalentShield) {
      ctx.globalAlpha = 0.16 * opacity;
      ctx.fillStyle = color;
      ctx.fill();
      ctx.globalAlpha = opacity;

      ctx.save();
      ctx.rotate(timestamp * 0.004);
      ctx.setLineDash([10, 8]);
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(0, 0, 38, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    ctx.beginPath();
    ctx.lineWidth = 1.0;
    for (let c = 0; c < 6; c++) {
      const rot = (c / 6) * Math.PI * 2 + timestamp * 0.003;
      const r1 = 28 + Math.sin(timestamp * 0.01 + c) * 3;
      const r2 = 36 + Math.cos(timestamp * 0.015 + c) * 3;
      ctx.moveTo(Math.cos(rot) * r1, Math.sin(rot) * r1);
      ctx.lineTo(Math.cos(rot + 0.2) * r2, Math.sin(rot + 0.2) * r2);
    }
    ctx.stroke();
    ctx.restore();
  }

  if (isEmpJammed) {
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.translate(x, y);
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

  if (label) {
    ctx.save();
    ctx.globalAlpha = opacity;
    ctx.font = 'bold 10px "Rajdhani", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = labelColor;
    ctx.fillText(label, x, y - 30);
    ctx.restore();
  }
}

export function drawHazardEntity(ctx: CanvasRenderingContext2D, hazard: Hazard, timestamp: number): void {
  if (hazard.hType === 'comet') {
    ctx.strokeStyle = hazard.isMeteor ? 'rgba(251, 146, 60, 0.55)' : 'rgba(244, 63, 94, 0.35)';
    ctx.lineWidth = hazard.radius * (hazard.isMeteor ? 1.7 : 1.4);
    ctx.beginPath();
    ctx.moveTo(hazard.x, hazard.y);
    const tailLen = hazard.isMeteor ? 56 : 35;
    ctx.lineTo(hazard.x - Math.cos(hazard.angle) * tailLen, hazard.y - Math.sin(hazard.angle) * tailLen);
    ctx.stroke();
  }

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
    const points = 7;
    for (let p = 0; p < points; p++) {
      const angleVal = (p / points) * Math.PI * 2;
      const factor = 0.8 + Math.sin(p * 1.7) * 0.18;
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

  if (hazard.isExplosive) {
    ctx.fillStyle = Math.sin(timestamp * 0.02) > 0 ? '#fb923c' : '#facc15';
    ctx.beginPath();
    ctx.arc(0, 0, Math.max(3, hazard.radius * 0.34), 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export function drawGemEntity(ctx: CanvasRenderingContext2D, gem: Gem): void {
  ctx.save();
  ctx.translate(gem.x, gem.y);
  ctx.fillStyle = gem.color;

  ctx.beginPath();
  ctx.moveTo(0, -gem.radius);
  ctx.lineTo(gem.radius * 0.8, -gem.radius * 0.35);
  ctx.lineTo(gem.radius * 0.5, gem.radius * 0.7);
  ctx.lineTo(0, gem.radius);
  ctx.lineTo(-gem.radius * 0.5, gem.radius * 0.7);
  ctx.lineTo(-gem.radius * 0.8, -gem.radius * 0.35);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.beginPath();
  ctx.moveTo(0, -gem.radius * 0.4);
  ctx.lineTo(gem.radius * 0.3, 0);
  ctx.lineTo(0, gem.radius * 0.4);
  ctx.lineTo(-gem.radius * 0.3, 0);
  ctx.closePath();
  ctx.fill();

  if (gem.value > 5) {
    ctx.fillStyle = '#059669';
    ctx.strokeStyle = '#6ee7b7';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(-gem.radius * 0.38, gem.radius * 0.28, gem.radius * 0.45, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = '#eab308';
    ctx.beginPath();
    ctx.arc(gem.radius * 0.38, gem.radius * 0.28, gem.radius * 0.38, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 9px Inter, monospace';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(`×${gem.value}`, 0, -gem.radius * 0.25);
  }

  ctx.restore();
}

export function drawPowerUpEntity(ctx: CanvasRenderingContext2D, pow: PowerUp): void {
  ctx.save();
  ctx.translate(pow.x, pow.y);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '22px sans-serif';

  let logoSymbol = '🛡️';
  if (pow.type === 'magnet') logoSymbol = '🧲';
  if (pow.type === 'slowmo') logoSymbol = '⏱️';
  if (pow.type === 'repair') logoSymbol = '🩹';
  if (pow.type === 'shoot') logoSymbol = '💥';
  if (pow.type === 'bomb') logoSymbol = '💣';
  if (pow.type === 'mine') logoSymbol = '✴️';

  ctx.fillText(logoSymbol, 0, 1);
  ctx.restore();
}

export function drawEnemyEntity(ctx: CanvasRenderingContext2D, enemy: Enemy, timestamp: number): void {
  ctx.save();
  ctx.translate(enemy.x, enemy.y);

  if (enemy.isBoss) {
    if (enemy.isOrangeGiantBoss) {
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

      ctx.strokeStyle = '#fb923c';
      ctx.lineWidth = 2.0;
      ctx.beginPath();
      ctx.moveTo(-48, 20);
      ctx.lineTo(-22, -16);
      ctx.moveTo(48, 20);
      ctx.lineTo(22, -16);
      ctx.stroke();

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
      ctx.fillStyle = '#0f172a';
      ctx.strokeStyle = '#d946ef';
      ctx.lineWidth = 4.0;
      ctx.beginPath();
      ctx.moveTo(0, 48);
      ctx.lineTo(55, 30);
      ctx.lineTo(75, -10);
      ctx.lineTo(80, -35);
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

      ctx.fillStyle = '#d946ef';
      ctx.beginPath();
      ctx.arc(0, 5, 14, 0, Math.PI * 2);
      ctx.fill();

      if (enemy.isMegaShooting) {
        ctx.fillStyle = '#f43f5e';
        ctx.beginPath();
        ctx.arc(0, 5, 8 + Math.sin(timestamp * 0.05) * 4, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(0, 5, 6, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = '#f43f5e';
      ctx.beginPath();
      ctx.arc(-45, -25, 8, 0, Math.PI * 2);
      ctx.arc(45, -25, 8, 0, Math.PI * 2);
      ctx.fill();
    } else {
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

      ctx.fillStyle = '#f59e0b';
      ctx.beginPath();
      ctx.arc(-20, -10, 5, 0, Math.PI * 2);
      ctx.arc(20, -10, 5, 0, Math.PI * 2);
      ctx.fill();
    }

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
    const hpPct = Math.max(0, enemy.hp / enemy.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(enemy.x - 14, enemy.y - 22, 28, 4);
    ctx.fillStyle = '#f97316';
    ctx.fillRect(enemy.x - 14, enemy.y - 22, 28 * hpPct, 4);
  } else {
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

    ctx.restore();
    ctx.save();
    const hpPct = Math.max(0, enemy.hp / enemy.maxHp);
    ctx.fillStyle = 'rgba(0,0,0,0.5)';
    ctx.fillRect(enemy.x - 14, enemy.y - 20, 28, 4);
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(enemy.x - 14, enemy.y - 20, 28 * hpPct, 4);
  }

  ctx.restore();
}

export function drawEnemyLaserEntity(ctx: CanvasRenderingContext2D, bul: EnemyLaser, timestamp: number): void {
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
    ctx.fillStyle = bul.color;
    ctx.beginPath();
    ctx.arc(bul.x, bul.y, bul.radius, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawEnemyMineEntity(ctx: CanvasRenderingContext2D, em: EnemyMine, timestamp: number): void {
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
}

export function drawSpaceMineEntity(ctx: CanvasRenderingContext2D, mine: SpaceMine): void {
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
}

export function drawEmpZoneEntity(ctx: CanvasRenderingContext2D, zone: EmpZone, timestamp: number): void {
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
}

export function drawPlayerLaserEntity(ctx: CanvasRenderingContext2D, laser: Laser): void {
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
}
