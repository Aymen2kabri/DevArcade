import { Player, AvatarType, Particle } from '../types';
import { 
  PHYSICS, PLAYER_RADIUS, ARENA_RADIUS, MIN_ARENA_RADIUS, 
  SHRINK_START_TIME, SHRINK_DURATION, KEY_CODES, AVATARS, KILL_MESSAGES, SPOKEN_DEATH_MESSAGES
} from '../constants';
import { soundService } from './SoundService';

export class GameEngine {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  
  players: Player[] = [];
  particles: Particle[] = [];
  localPlayerId: string;
  
  gameTime: number = 0; // Seconds
  currentArenaRadius: number = ARENA_RADIUS;
  winner: Player | null = null;
  isGameOver: boolean = false;
  
  fightStarted: boolean = false; 

  lastFrameTime: number = 0;
  animationFrameId: number | null = null;
  keys: Set<string> = new Set();
  
  // Track who hit whom: Map<VictimID, { AttackerID, Time }>
  lastHitMap: Map<string, { attackerId: string, time: number }> = new Map();
  
  onGameOver: (winner: Player) => void;

  constructor(
    canvas: HTMLCanvasElement, 
    localPlayerName: string,
    localAvatar: AvatarType,
    botCount: number,
    onGameOver: (winner: Player) => void
  ) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.onGameOver = onGameOver;
    
    // Enable smoothing for crisp HD look, disable for pixel art look
    this.ctx.imageSmoothingEnabled = true;

    // Initialize Players
    this.localPlayerId = 'local-player';
    this.players.push(this.createPlayer(this.localPlayerId, localPlayerName, localAvatar, true));

    // Initialize Bots
    const botAvatars = Object.keys(AVATARS).filter(a => a !== localAvatar) as AvatarType[];
    for (let i = 0; i < botCount; i++) {
        const avatar = botAvatars[i % botAvatars.length];
        this.players.push(this.createPlayer(`bot-${i}`, `Bot ${i+1}`, avatar, false));
    }

    this.resetPositions();

    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
  }

  private createPlayer(id: string, name: string, avatar: AvatarType, isLocal: boolean): Player {
    return {
      id,
      name,
      avatar,
      isLocal,
      pos: { x: 0, y: 0 },
      vel: { x: 0, y: 0 },
      radius: PLAYER_RADIUS,
      isAlive: true,
      kills: 0
    };
  }

  private resetPositions() {
    const count = this.players.length;
    const startRadius = ARENA_RADIUS * 0.6;
    const angleStep = (Math.PI * 2) / count;

    this.players.forEach((p, i) => {
        const angle = angleStep * i;
        p.pos.x = Math.cos(angle) * startRadius;
        p.pos.y = Math.sin(angle) * startRadius;
        p.vel.x = 0;
        p.vel.y = 0;
    });
  }

  start() {
    this.lastFrameTime = performance.now();
    this.loop(this.lastFrameTime);
  }

  stop() {
    if (this.animationFrameId) {
      cancelAnimationFrame(this.animationFrameId);
    }
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    this.keys.add(e.key);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.key);
  };

  private loop = (timestamp: number) => {
    const dt = (timestamp - this.lastFrameTime) / 1000; // Seconds
    this.lastFrameTime = timestamp;

    if (!this.isGameOver) {
        this.update(dt);
    }
    this.draw();

    this.animationFrameId = requestAnimationFrame(this.loop);
  };

  private update(dt: number) {
    this.gameTime += dt;

    if (this.gameTime >= SHRINK_START_TIME && !this.fightStarted) {
        this.fightStarted = true;
        soundService.speak("Fight!");
        
        // Visual Flare
        for(let i=0; i<30; i++) {
             this.particles.push({
              id: Math.random().toString(),
              pos: { x: (Math.random()-0.5)*ARENA_RADIUS, y: (Math.random()-0.5)*ARENA_RADIUS },
              vel: { x: 0, y: 0 },
              color: '#EF4444',
              life: 2.0,
              maxLife: 2.0,
              size: Math.random() * 10
          });
        }
    }

    if (this.gameTime > SHRINK_START_TIME) {
        const shrinkProgress = Math.min(1, (this.gameTime - SHRINK_START_TIME) / SHRINK_DURATION);
        this.currentArenaRadius = ARENA_RADIUS - (shrinkProgress * (ARENA_RADIUS - MIN_ARENA_RADIUS));
    }

    const localPlayer = this.players.find(p => p.id === this.localPlayerId);
    if (localPlayer && localPlayer.isAlive) {
        let ax = 0;
        let ay = 0;
        if (KEY_CODES.LEFT.some(k => this.keys.has(k))) ax -= PHYSICS.ACCEL;
        if (KEY_CODES.RIGHT.some(k => this.keys.has(k))) ax += PHYSICS.ACCEL;
        if (KEY_CODES.UP.some(k => this.keys.has(k))) ay -= PHYSICS.ACCEL;
        if (KEY_CODES.DOWN.some(k => this.keys.has(k))) ay += PHYSICS.ACCEL;

        localPlayer.vel.x += ax;
        localPlayer.vel.y += ay;
    }

    this.players.forEach(p => {
        if (!p.isAlive) return;

        if (!p.isLocal) {
            this.updateBot(p);
        }

        const speed = Math.hypot(p.vel.x, p.vel.y);
        if (speed > PHYSICS.MAX_SPEED) {
            p.vel.x = (p.vel.x / speed) * PHYSICS.MAX_SPEED;
            p.vel.y = (p.vel.y / speed) * PHYSICS.MAX_SPEED;
        }

        p.pos.x += p.vel.x;
        p.pos.y += p.vel.y;

        p.vel.x *= PHYSICS.FRICTION;
        p.vel.y *= PHYSICS.FRICTION;
    });

    for (let i = 0; i < this.players.length; i++) {
        for (let j = i + 1; j < this.players.length; j++) {
            const p1 = this.players[i];
            const p2 = this.players[j];
            if (!p1.isAlive || !p2.isAlive) continue;

            const dx = p2.pos.x - p1.pos.x;
            const dy = p2.pos.y - p1.pos.y;
            const dist = Math.hypot(dx, dy);
            const minDist = p1.radius + p2.radius;

            if (dist < minDist) {
                // Record Last Hit
                this.lastHitMap.set(p1.id, { attackerId: p2.id, time: this.gameTime });
                this.lastHitMap.set(p2.id, { attackerId: p1.id, time: this.gameTime });

                const nx = dx / dist;
                const ny = dy / dist;
                const dvx = p2.vel.x - p1.vel.x;
                const dvy = p2.vel.y - p1.vel.y;
                const impactSpeed = dvx * nx + dvy * ny;

                if (impactSpeed < 0) {
                    const impulse = -(1 + PHYSICS.BOUNCE) * impactSpeed / (1/PHYSICS.MASS + 1/PHYSICS.MASS);
                    const impX = impulse * nx;
                    const impY = impulse * ny;

                    p1.vel.x -= impX / PHYSICS.MASS;
                    p1.vel.y -= impY / PHYSICS.MASS;
                    p2.vel.x += impX / PHYSICS.MASS;
                    p2.vel.y += impY / PHYSICS.MASS;
                    
                    if (Math.abs(impulse) > 2) soundService.playBonk();
                }

                const overlap = minDist - dist;
                const separationX = nx * overlap * 0.5;
                const separationY = ny * overlap * 0.5;
                p1.pos.x -= separationX;
                p1.pos.y -= separationY;
                p2.pos.x += separationX;
                p2.pos.y += separationY;
            }
        }
    }

    let aliveCount = 0;
    let lastAlive = null;

    this.players.forEach(p => {
        if (!p.isAlive) return;

        const distFromCenter = Math.hypot(p.pos.x, p.pos.y);
        if (distFromCenter > this.currentArenaRadius) {
            if (this.gameTime < SHRINK_START_TIME) {
                // Bounce Mode
                const angle = Math.atan2(p.pos.y, p.pos.x);
                p.pos.x = Math.cos(angle) * (this.currentArenaRadius - 1);
                p.pos.y = Math.sin(angle) * (this.currentArenaRadius - 1);
                
                const nx = -Math.cos(angle);
                const ny = -Math.sin(angle);
                
                const dot = p.vel.x * nx + p.vel.y * ny;
                p.vel.x = p.vel.x - 2 * dot * nx;
                p.vel.y = p.vel.y - 2 * dot * ny;
                p.vel.x *= 0.5;
                p.vel.y *= 0.5;
            } else {
                this.eliminatePlayer(p);
            }
        } else {
            aliveCount++;
            lastAlive = p;
        }
    });

    if (aliveCount <= 1 && this.players.length > 1 && !this.isGameOver && this.gameTime > SHRINK_START_TIME) {
        this.isGameOver = true;
        this.winner = lastAlive;
        // Record survival time for the winner as the current time
        if (this.winner) {
            this.winner.eliminatedAt = this.gameTime;
        }
        soundService.playWin();
        setTimeout(() => {
             if (this.winner) this.onGameOver(this.winner);
        }, 2000); 
    } else if (aliveCount === 0 && !this.isGameOver) {
        this.isGameOver = true;
        this.onGameOver({ name: "NO ONE", avatar: "BUG" } as any);
    }

    this.updateParticles();
  }

  private updateBot(bot: Player) {
    const distFromCenter = Math.hypot(bot.pos.x, bot.pos.y);
    const angleToCenter = Math.atan2(-bot.pos.y, -bot.pos.x);

    if (distFromCenter > this.currentArenaRadius * 0.8) {
         bot.vel.x += Math.cos(angleToCenter) * PHYSICS.ACCEL * 1.5;
         bot.vel.y += Math.sin(angleToCenter) * PHYSICS.ACCEL * 1.5;
         return;
    }

    let target = null;
    let minTargetDist = Infinity;
    this.players.forEach(p => {
        if (p.id !== bot.id && p.isAlive) {
            const d = Math.hypot(p.pos.x - bot.pos.x, p.pos.y - bot.pos.y);
            if (d < minTargetDist) {
                minTargetDist = d;
                target = p;
            }
        }
    });

    if (target) {
        const dx = target.pos.x - bot.pos.x;
        const dy = target.pos.y - bot.pos.y;
        const angleToTarget = Math.atan2(dy, dx);
        
        if (Math.random() > 0.1) {
             bot.vel.x += Math.cos(angleToTarget) * PHYSICS.ACCEL;
             bot.vel.y += Math.sin(angleToTarget) * PHYSICS.ACCEL;
        }
    }
  }

  private eliminatePlayer(p: Player) {
      p.isAlive = false;
      p.eliminatedAt = this.gameTime;
      p.killMessage = KILL_MESSAGES[Math.floor(Math.random() * KILL_MESSAGES.length)];
      soundService.playElimination();

      // Check for killer
      const lastHit = this.lastHitMap.get(p.id);
      if (lastHit && (this.gameTime - lastHit.time) < 5.0) { // 5 second assist window
          const killer = this.players.find(k => k.id === lastHit.attackerId);
          if (killer && killer.isAlive) {
              killer.kills++;
          }
      }
      
      // FUNNY VOICE OVER
      const voiceLine = SPOKEN_DEATH_MESSAGES[Math.floor(Math.random() * SPOKEN_DEATH_MESSAGES.length)];
      soundService.speak(voiceLine);

      for (let i = 0; i < 20; i++) {
          const angle = Math.random() * Math.PI * 2;
          const speed = Math.random() * 5 + 2;
          this.particles.push({
              id: Math.random().toString(),
              pos: { x: p.pos.x, y: p.pos.y },
              vel: { x: Math.cos(angle) * speed, y: Math.sin(angle) * speed },
              color: AVATARS[p.avatar].color,
              life: 1.0,
              maxLife: 1.0,
              size: Math.random() * 5 + 3
          });
      }
  }

  private updateParticles() {
      this.particles = this.particles.filter(p => p.life > 0);
      this.particles.forEach(p => {
          p.pos.x += p.vel.x;
          p.pos.y += p.vel.y;
          p.life -= 0.02;
          p.size *= 0.95;
      });
  }

  private draw() {
    const w = this.canvas.width;
    const h = this.canvas.height;
    
    // Clear & Background - Sky (Mario Blue)
    this.ctx.fillStyle = '#60A5FA'; 
    this.ctx.fillRect(0, 0, w, h);
    
    // Clouds
    this.ctx.fillStyle = '#FFFFFF';
    this.ctx.globalAlpha = 0.6;
    const cloudOffset = (this.gameTime * 20) % w;
    this.drawCloud(w * 0.2 - cloudOffset, h * 0.2, 60);
    this.drawCloud(w * 0.8 - cloudOffset, h * 0.6, 80);
    this.drawCloud(w * 1.5 - cloudOffset, h * 0.3, 70);
    this.ctx.globalAlpha = 1.0;

    // Draw Survival List (Top Left)
    this.ctx.save();
    
    // List eliminated players
    const deadPlayers = this.players.filter(p => !p.isAlive).sort((a,b) => (b.eliminatedAt || 0) - (a.eliminatedAt || 0));
    let startY = 100;
    this.ctx.font = 'bold 12px "Space Mono"';
    this.ctx.textAlign = 'left';
    
    deadPlayers.forEach(p => {
        const time = (p.eliminatedAt || 0).toFixed(1);
        
        // Background strip
        this.ctx.fillStyle = 'rgba(15, 23, 42, 0.6)'; // Slate-900 transparent
        this.ctx.fillRect(10, startY - 14, 220, 22);
        
        // Border
        this.ctx.strokeStyle = '#334155';
        this.ctx.strokeRect(10, startY - 14, 220, 22);

        // Text
        this.ctx.fillStyle = '#EF4444'; // Red text for name
        this.ctx.fillText(`☠ ${p.name}`, 20, startY + 1);
        
        this.ctx.fillStyle = '#FACC15'; // Yellow for time
        this.ctx.textAlign = 'right';
        this.ctx.fillText(`${time}s`, 220, startY + 1);
        this.ctx.textAlign = 'left';
        
        startY += 26;
    });
    this.ctx.restore();

    this.ctx.save();
    this.ctx.translate(w/2, h/2);
    
    const scale = Math.min(w, h) / (ARENA_RADIUS * 2.5);
    this.ctx.scale(scale, scale);

    // Draw Arena Floor (High Contrast White/Grey)
    this.ctx.beginPath();
    this.ctx.arc(0, 0, this.currentArenaRadius, 0, Math.PI * 2);
    this.ctx.fillStyle = '#F8FAFC'; // Slate 50 (Very light grey/white)
    this.ctx.fill();
    this.ctx.lineWidth = 10;
    this.ctx.strokeStyle = '#94A3B8'; // Slate 400 Edge
    this.ctx.stroke();

    // Circuit Patterns (Subtle Traces for clearer image)
    this.ctx.save();
    this.ctx.clip(); 
    this.ctx.strokeStyle = 'rgba(56, 189, 248, 0.2)'; // Sky 400 with low opacity
    this.ctx.lineWidth = 2; // Thinner lines
    this.ctx.beginPath();
    const gridSize = 100;
    for (let x = -ARENA_RADIUS; x < ARENA_RADIUS; x+= gridSize) {
        this.ctx.moveTo(x, -ARENA_RADIUS);
        this.ctx.lineTo(x, ARENA_RADIUS);
    }
    for (let y = -ARENA_RADIUS; y < ARENA_RADIUS; y+= gridSize) {
        this.ctx.moveTo(-ARENA_RADIUS, y);
        this.ctx.lineTo(ARENA_RADIUS, y);
    }
    this.ctx.stroke();
    
    // Simple Chips (Dark accents, kept minimal)
    this.ctx.fillStyle = '#CBD5E1'; // Slate 300
    this.ctx.fillRect(-50, -50, 100, 100);
    this.ctx.fillRect(200, 100, 60, 40);
    this.ctx.fillRect(-200, -200, 80, 80);
    this.ctx.restore();

    // BORDERS
    if (this.gameTime < SHRINK_START_TIME) {
        // WARM UP: Electrified Blue Border
        this.ctx.beginPath();
        this.ctx.arc(0, 0, this.currentArenaRadius, 0, Math.PI * 2);
        this.ctx.strokeStyle = '#3B82F6'; // Blue-500
        this.ctx.lineWidth = 15;
        this.ctx.setLineDash([30, 20]);
        this.ctx.lineDashOffset = -this.gameTime * 40; // Faster animation
        this.ctx.stroke();
        this.ctx.setLineDash([]);
        
        // Glow
        this.ctx.shadowBlur = 20;
        this.ctx.shadowColor = '#3B82F6';
        this.ctx.stroke();
        this.ctx.shadowBlur = 0;

    } else if (this.gameTime > SHRINK_START_TIME && this.gameTime < SHRINK_START_TIME + SHRINK_DURATION) {
        // SHRINK: Flashing Red
        this.ctx.beginPath();
        this.ctx.arc(0, 0, this.currentArenaRadius, 0, Math.PI * 2);
        this.ctx.strokeStyle = `rgba(239, 68, 68, ${Math.sin(this.gameTime * 10) * 0.5 + 0.5})`;
        this.ctx.lineWidth = 15;
        this.ctx.stroke();
    }

    // Shadows & Player Highlights
    this.players.forEach(p => {
        if (!p.isAlive) return;
        
        // Local player has a highlight glow under them
        if (p.isLocal) {
            this.ctx.fillStyle = 'rgba(34, 197, 94, 0.4)'; // Green-500 Glow
            this.ctx.beginPath();
            this.ctx.ellipse(p.pos.x, p.pos.y, p.radius * 1.5, p.radius * 1.5, 0, 0, Math.PI * 2);
            this.ctx.fill();
        }

        this.ctx.fillStyle = 'rgba(0,0,0,0.2)'; // Standard shadow
        this.ctx.beginPath();
        this.ctx.ellipse(p.pos.x + 5, p.pos.y + 5, p.radius, p.radius * 0.8, 0, 0, Math.PI * 2);
        this.ctx.fill();
    });

    // Players
    this.players.forEach(p => {
        if (!p.isAlive) return;
        
        // Body
        this.ctx.fillStyle = AVATARS[p.avatar].color;
        this.ctx.beginPath();
        this.ctx.arc(p.pos.x, p.pos.y, p.radius, 0, Math.PI * 2);
        this.ctx.fill();
        
        // Outline (Green for local player, Black for others)
        if (p.isLocal) {
             this.ctx.strokeStyle = '#22C55E'; // Green-500
             this.ctx.lineWidth = 6;
        } else {
             this.ctx.strokeStyle = '#000000';
             this.ctx.lineWidth = 4;
        }
        this.ctx.stroke();
        
        // Icon
        this.ctx.fillStyle = 'white';
        this.ctx.font = `${p.radius}px Arial`;
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';
        this.ctx.fillText(AVATARS[p.avatar].icon, p.pos.x, p.pos.y);

        // Name Tag (Dark Text on White)
        this.ctx.font = 'bold 12px "Press Start 2P"';
        this.ctx.fillStyle = '#1E293B'; // Dark Slate
        this.ctx.fillText(p.name, p.pos.x, p.pos.y - p.radius - 12);
        
        // "YOU" Indicator above Local Player
        if (p.isLocal) {
             this.ctx.fillStyle = '#22C55E'; // Green-500
             this.ctx.beginPath();
             const indicatorY = p.pos.y - p.radius - 40 - (Math.sin(this.gameTime * 10) * 5); // Bouncing, moved up to clear text
             this.ctx.moveTo(p.pos.x, indicatorY + 12); // Tip
             this.ctx.lineTo(p.pos.x - 10, indicatorY);   // Left
             this.ctx.lineTo(p.pos.x + 10, indicatorY);   // Right
             this.ctx.fill();
             
             // Outline to arrow for high contrast against white floor
             this.ctx.strokeStyle = '#14532D'; // Green-900 (Dark) border
             this.ctx.lineWidth = 3;
             this.ctx.stroke();
        }

        // Kill Count
        if (p.kills > 0) {
             this.ctx.fillStyle = '#EA580C'; // Orange
             this.ctx.font = 'bold 12px monospace';
             this.ctx.fillText(`★ ${p.kills}`, p.pos.x, p.pos.y + p.radius + 18);
        }
    });

    // Particles
    this.particles.forEach(p => {
        this.ctx.fillStyle = p.color;
        this.ctx.globalAlpha = p.life;
        this.ctx.fillRect(p.pos.x - p.size/2, p.pos.y - p.size/2, p.size, p.size);
        this.ctx.globalAlpha = 1.0;
    });

    // Eliminated Messages
    this.players.forEach(p => {
        if (!p.isAlive && p.eliminatedAt && this.gameTime - p.eliminatedAt < 2) {
            this.ctx.fillStyle = '#EF4444';
            this.ctx.font = 'bold 20px "Press Start 2P"';
            this.ctx.textAlign = 'center';
            this.ctx.fillText(p.killMessage || "ELIMINATED", p.pos.x, p.pos.y);
        }
    });

    this.ctx.restore();
  }

  private drawCloud(x: number, y: number, r: number) {
      this.ctx.beginPath();
      this.ctx.arc(x, y, r, 0, Math.PI * 2);
      this.ctx.arc(x - r*0.5, y + r*0.2, r*0.7, 0, Math.PI * 2);
      this.ctx.arc(x + r*0.5, y + r*0.2, r*0.7, 0, Math.PI * 2);
      this.ctx.fill();
  }
}