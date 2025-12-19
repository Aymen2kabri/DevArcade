export type GameId = 'MERGE_CONFLICT' | 'WHO_BROKE_THE_BUILD';

export enum GameState {
  MENU = 'MENU',
  LOBBY = 'LOBBY',
  WAITING = 'WAITING',
  PLAYING = 'PLAYING',
  GAME_OVER = 'GAME_OVER'
}

export type AvatarType = 
  | 'DUCK' | 'MUG' | 'HOODIE' | 'LAPTOP' 
  | 'SERVER' | 'STACK' | 'BEARD' | 'CAT';

export interface Position {
  x: number;
  y: number;
}

export interface Velocity {
  x: number;
  y: number;
}

// Minimal profile for Lobby
export interface PlayerProfile {
  id: string;
  name: string;
  avatar: AvatarType;
  isHost: boolean;
}

export interface Player {
  id: string;
  name: string;
  avatar: AvatarType;
  pos: Position;
  vel: Velocity;
  radius: number;
  isAlive: boolean;
  isLocal: boolean;
  kills: number; // Track Knockouts
  eliminatedAt?: number;
  killMessage?: string;
  // WBTB Specific
  isInfected?: boolean;
  immuneUntil?: number; // Timestamp
  lastTeleportTime?: number; // Timestamp for cooldown
}

export interface Particle {
  id: string;
  pos: Position;
  vel: Velocity;
  color: string;
  life: number;
  maxLife: number;
  size: number;
}

export interface LeaderboardEntry {
  name: string;
  score: number;
  avatar: AvatarType;
  date: string;
}