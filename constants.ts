import { GameId, AvatarType } from './types';

export const GAMES_CONFIG = [
  {
    id: 'MERGE_CONFLICT' as GameId,
    title: 'Merge Conflict',
    description: 'Physics sumo. Bump devs off the shrinking branch!',
    color: 'text-green-400',
    borderColor: 'border-green-500',
    bgColor: 'bg-green-900/20',
    icon: 'GIT',
    ready: true
  },
  {
    id: 'WHO_BROKE_THE_BUILD' as GameId,
    title: 'Who Broke The Build?',
    description: 'Hot Potato Tag. Pass the bug before the server crashes!',
    color: 'text-red-500',
    borderColor: 'border-red-600',
    bgColor: 'bg-red-900/20',
    icon: 'BUG',
    ready: true
  }
];

export const AVATARS: Record<AvatarType, { label: string, color: string, icon: string, desc: string }> = {
  DUCK: { label: 'Rubber Duck', color: '#FACC15', icon: '🦆', desc: 'Debugs the un-debuggable' },
  MUG: { label: 'Hot Coffee', color: '#E5E7EB', icon: '☕', desc: 'Fuel for the code' }, // Darker grey for visibility
  HOODIE: { label: 'Anon Hacker', color: '#374151', icon: '🕵️', desc: 'In the mainframe' },
  LAPTOP: { label: 'Work Laptop', color: '#94A3B8', icon: '💻', desc: 'Needs a restart' },
  SERVER: { label: 'Prod Server', color: '#1E293B', icon: '🖥️', desc: 'Do not touch' },
  STACK: { label: 'Full Stack', color: '#D97706', icon: '🥞', desc: 'Buttered up' },
  BEARD: { label: 'Senior Beard', color: '#78350F', icon: '🧔', desc: 'Wisdom & crumbs' },
  CAT: { label: 'Office Cat', color: '#9CA3AF', icon: '🐱', desc: 'Walks on keyboard' },
};

// Physics & Game Settings
export const TICK_RATE = 60;
export const PLAYER_RADIUS = 24;
export const ARENA_RADIUS = 500; // Initial radius
export const MIN_ARENA_RADIUS = 100;
export const SHRINK_START_TIME = 10; // Seconds before shrink starts
export const SHRINK_DURATION = 30; // Seconds to reach min size

export const PHYSICS = {
  ACCEL: 0.8,
  MAX_SPEED: 12,
  FRICTION: 0.96, // 1.0 = no friction
  BOUNCE: 1.5, // Elasticity of collisions (1.0 = conserve energy, >1.0 = extra bounce)
  MASS: 1.0,
};

export const KEY_CODES = {
  LEFT: ['ArrowLeft', 'a', 'A'],
  RIGHT: ['ArrowRight', 'd', 'D'],
  UP: ['ArrowUp', 'w', 'W'],
  DOWN: ['ArrowDown', 's', 'S'],
};

export const KILL_MESSAGES = [
  "GIT PUSH REJECTED",
  "404 NOT FOUND",
  "SEGMENTATION FAULT",
  "MERGE CONFLICT",
  "BUILD FAILED",
  "NULL POINTER EXCEPTION",
  "CONNECTION TIMED OUT"
];

export const SPOKEN_DEATH_MESSAGES = [
  "Oof, deleted!",
  "Fatal Error!",
  "System Crash!",
  "I am deprecated!",
  "Blue screen!",
  "Ctrl Alt Delete!",
  "Bug squashed!",
  "Runtime error!",
  "Garbage collected!",
  "4 0 4, player not found!",
  "Stack overflow!",
  "Connection lost!",
  "Rage quit detected!",
  "Critical failure!",
  "Access denied!"
];

// WBTB MAP CONFIG
// 1 = Wall, 0 = Floor, T = Teleporter
export const MAZE_LAYOUT = [
  "11111111111111111",
  "1T.0.....1.....T1",
  "1.1.1111.1.1111.1",
  "1.1.0..1.0.1..0.1",
  "1.1111.1.1.1.1111",
  "1......0.0.0....1",
  "1.111.1111111.1.1",
  "1.1...0..1..0.1.1",
  "1.1.1111.0.1111.1",
  "1.0......1......1",
  "1111.111.1.111.11",
  "1....1...0...1..1",
  "1.1111.11111.1111",
  "1T.....0...0...T1",
  "11111111111111111",
];

export const WBTB_CONFIG = {
  TILE_SIZE: 64,
  PLAYER_SPEED: 6, // Base speed (snappy, no accel)
  INFECTED_SPEED_MULT: 1.1,
  IMMUNITY_DURATION: 0.5, // Seconds
  ROUND_PAUSE: 3, // Seconds between elimination
};