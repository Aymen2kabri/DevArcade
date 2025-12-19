import { Player, AvatarType, Particle, PlayerProfile } from '../types';
import { KEY_CODES, AVATARS, MAZE_LAYOUT, WBTB_CONFIG, SPOKEN_DEATH_MESSAGES } from '../constants';
import { soundService } from './SoundService';
import { multiplayerService } from './MultiplayerService';

export class WBTBEngine {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  
  // Offscreen Buffer for Map
  mapCache: HTMLCanvasElement | null = null;
  
  players: Player[] = [];
  particles: Particle[] = [];
  localPlayerId: string;
  isHost: boolean;
  
  // Game State
  gameTime: number = 0;
  roundTimer: number = 20;
  isRoundActive: boolean = true;
  isPaused: boolean = false;
  isGameOver: boolean = false;
  winner: Player | null = null;
  
  // Map Parsed
  walls: {x: number, y: number, w: number, h: number}[] = [];
  teleporters: {x: number, y: number}[] = [];
  spawns: {x: number, y: number}[] = [];

  lastFrameTime: number = 0;
  animationFrameId: number | null = null;
  keys: Set<string> = new Set();
  
  onGameOver: (winner: Player) => void;

  constructor(
    canvas: HTMLCanvasElement, 
    localPlayerName: string,
    localAvatar: AvatarType,
    botCount: number,
    initialPlayers: PlayerProfile[],
    onGameOver: (winner: Player) => void
  ) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false })!;
    this.onGameOver = onGameOver;
    this.ctx.imageSmoothingEnabled = false;

    // Use Multiplayer ID
    this.localPlayerId = multiplayerService.playerId;
    this.isHost = multiplayerService.isHost;

    this.parseMap();
    this.createMapCache();

    // 1. Initialize Humans from Lobby
    if (initialPlayers && initialPlayers.length > 0) {
        initialPlayers.forEach(p => {
             const isLocal = p.id === this.localPlayerId;
             this.players.push(this.createPlayer(p.id, p.name, p.avatar, isLocal));
        });
    } else {
        // Fallback for single player / testing without lobby
        this.players.push(this.createPlayer(this.localPlayerId, localPlayerName, localAvatar, true));
    }

    // 2. Initialize Bots
    const botAvatars = Object.keys(AVATARS).filter(a => a !== localAvatar) as AvatarType[];
    for (let i = 0; i < botCount; i++) {
        const avatar = botAvatars[i % botAvatars.length];
        this.players.push(this.createPlayer(`bot-${i}`, `Bot ${i+1}`, avatar, false));
    }

    // Multiplayer Listeners
    multiplayerService.on('PLAYER_UPDATE', this.handlePlayerUpdate);
    multiplayerService.on('HOST_STATE', this.handleHostState);

    // Only host determines spawn/infection initially
    if (this.isHost) {
        this.startRound();
    }
    
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
  }

  // --- MULTIPLAYER HANDLERS ---
  private handlePlayerUpdate = (data: { id: string, pos: {x: number, y: number}, vel: {x: number, y: number} }) => {
      // ONLY HOST should process raw updates from clients
      if (!this.isHost) return;

      const p = this.players.find(player => player.id === data.id);
      if (p) {
          p.pos.x = data.pos.x;
          p.pos.y = data.pos.y;
          p.vel.x = data.vel.x;
          p.vel.y = data.vel.y;
      }
  };

  private handleHostState = (state: any) => {
      if (this.isHost) return; // Host trusts self

      // Sync Timer
      this.roundTimer = state.roundTimer;
      this.isPaused = state.isPaused;
      
      // Sync Bots
      state.bots.forEach((bState: any) => {
          const b = this.players.find(p => p.id === bState.id);
          if (b) {
              b.pos = bState.pos;
              b.isInfected = bState.isInfected;
              b.isAlive = bState.isAlive;
          }
      });

      // Sync Humans (Positions + Status)
      // Since Star Topology: Client A -> Host -> Client B
      // Client B relies on Host State to know where Client A is.
      state.humans.forEach((hState: any) => {
          // Do not overwrite our own local prediction with server state (naive client prediction)
          if (hState.id === this.localPlayerId) {
             const me = this.players.find(p => p.id === this.localPlayerId);
             if (me) {
                 me.isInfected = hState.isInfected; // Status is authoritative
                 me.isAlive = hState.isAlive;
                 // Ignore Pos/Vel for self to avoid jitter
             }
             return; 
          }

          const h = this.players.find(p => p.id === hState.id);
          if (h) {
             h.pos = hState.pos; // Sync position from host
             h.vel = hState.vel;
             h.isInfected = hState.isInfected;
             h.isAlive = hState.isAlive;
          }
      });
  };

  private createMapCache() {
    const mapW = MAZE_LAYOUT[0].length * WBTB_CONFIG.TILE_SIZE;
    const mapH = MAZE_LAYOUT.length * WBTB_CONFIG.TILE_SIZE;
    
    this.mapCache = document.createElement('canvas');
    this.mapCache.width = mapW;
    this.mapCache.height = mapH;
    const mCtx = this.mapCache.getContext('2d')!;
    
    mCtx.fillStyle = '#020617';
    mCtx.fillRect(0, 0, mapW, mapH);
    
    mCtx.strokeStyle = '#1e293b';
    mCtx.lineWidth = 2;
    mCtx.beginPath();
    for (let x=0; x<=mapW; x+=WBTB_CONFIG.TILE_SIZE) {
        mCtx.moveTo(x, 0); mCtx.lineTo(x, mapH);
    }
    for (let y=0; y<=mapH; y+=WBTB_CONFIG.TILE_SIZE) {
        mCtx.moveTo(0, y); mCtx.lineTo(mapW, y);
    }
    mCtx.stroke();

    mCtx.shadowBlur = 15;
    mCtx.shadowColor = '#3B82F6';
    mCtx.fillStyle = '#1e3a8a';
    mCtx.strokeStyle = '#60A5FA';
    mCtx.lineWidth = 4;

    this.walls.forEach(w => {
        mCtx.fillRect(w.x, w.y, w.w, w.h);
        mCtx.strokeRect(w.x, w.y, w.w, w.h);
    });
    
    mCtx.shadowBlur = 0;
  }

  private parseMap() {
    const TILE = WBTB_CONFIG.TILE_SIZE;
    MAZE_LAYOUT.forEach((row, y) => {
        row.split('').forEach((char, x) => {
            const posX = x * TILE;
            const posY = y * TILE;
            if (char === '1') {
                this.walls.push({ x: posX, y: posY, w: TILE, h: TILE });
            } else if (char === 'T') {
                this.teleporters.push({ x: posX + TILE/2, y: posY + TILE/2 });
                this.spawns.push({ x: posX + TILE/2, y: posY + TILE/2 });
            } else {
                if (Math.random() > 0.8) this.spawns.push({ x: posX + TILE/2, y: posY + TILE/2 });
            }
        });
    });
  }

  private createPlayer(id: string, name: string, avatar: AvatarType, isLocal: boolean): Player {
    return {
      id,
      name,
      avatar,
      isLocal,
      pos: { x: 0, y: 0 },
      vel: { x: 0, y: 0 },
      radius: 20, 
      isAlive: true,
      kills: 0,
      isInfected: false,
      immuneUntil: 0,
      lastTeleportTime: 0
    };
  }

  private startRound() {
    const activePlayers = this.players.filter(p => p.isAlive);
    activePlayers.forEach(p => {
        const spawn = this.spawns[Math.floor(Math.random() * this.spawns.length)];
        p.pos.x = spawn.x;
        p.pos.y = spawn.y;
        p.isInfected = false;
        p.immuneUntil = 0;
        p.lastTeleportTime = 0;
    });

    const victim = activePlayers[Math.floor(Math.random() * activePlayers.length)];
    if (victim) {
        victim.isInfected = true;
        soundService.speak("System breach detected!");
    }

    this.roundTimer = 15 + Math.random() * 15;
    this.isPaused = false;
    
    // Host broadcasts initial state immediately
    this.broadcastHostState();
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
    // Cleanup multiplayer listeners
    multiplayerService.off('PLAYER_UPDATE', this.handlePlayerUpdate);
    multiplayerService.off('HOST_STATE', this.handleHostState);
  }

  private handleKeyDown = (e: KeyboardEvent) => {
    this.keys.add(e.key);
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.key);
  };

  private loop = (timestamp: number) => {
    const dt = Math.min((timestamp - this.lastFrameTime) / 1000, 0.05); 
    this.lastFrameTime = timestamp;

    if (!this.isPaused && !this.isGameOver) {
        this.update(dt);
    }
    this.draw();

    this.animationFrameId = requestAnimationFrame(this.loop);
  };

  private update(dt: number) {
    if (this.isHost) {
        this.gameTime += dt;
        this.roundTimer -= dt;

        // Handle Timer Sound (Host only, but could be client if synced well)
        if (this.roundTimer < 5 && this.roundTimer > 0) {
            if (Math.floor(this.roundTimer * 4) !== Math.floor((this.roundTimer + dt) * 4)) {
                soundService.playTick(1 - (this.roundTimer / 5));
            }
        } else if (this.roundTimer > 0) {
            if (Math.floor(this.roundTimer) !== Math.floor(this.roundTimer + dt)) {
                soundService.playTick(0);
            }
        }

        if (this.roundTimer <= 0) {
            this.handleExplosion();
            // Don't return, keep simulating rest
        }
    }

    // 1. Move Local Player
    const localPlayer = this.players.find(p => p.id === this.localPlayerId);
    if (localPlayer && localPlayer.isAlive) {
        let dx = 0;
        let dy = 0;
        const speed = WBTB_CONFIG.PLAYER_SPEED * (localPlayer.isInfected ? WBTB_CONFIG.INFECTED_SPEED_MULT : 1.0);
        
        if (KEY_CODES.LEFT.some(k => this.keys.has(k))) dx -= speed;
        if (KEY_CODES.RIGHT.some(k => this.keys.has(k))) dx += speed;
        if (KEY_CODES.UP.some(k => this.keys.has(k))) dy -= speed;
        if (KEY_CODES.DOWN.some(k => this.keys.has(k))) dy += speed;

        this.movePlayer(localPlayer, dx, dy);
        
        // Anti-Stuck
        if (this.checkWallCollision(localPlayer)) {
            const TILE = WBTB_CONFIG.TILE_SIZE;
            const tileCenterX = Math.floor(localPlayer.pos.x / TILE) * TILE + TILE/2;
            const tileCenterY = Math.floor(localPlayer.pos.y / TILE) * TILE + TILE/2;
            localPlayer.pos.x += (tileCenterX - localPlayer.pos.x) * 0.2;
            localPlayer.pos.y += (tileCenterY - localPlayer.pos.y) * 0.2;
        }

        // Broadcast Movement
        multiplayerService.send('PLAYER_UPDATE', {
            id: localPlayer.id,
            pos: localPlayer.pos,
            vel: localPlayer.vel
        });
    }

    // 2. Host Moves Bots & Checks Collisions
    if (this.isHost) {
        this.players.filter(p => p.id.startsWith('bot-') && p.isAlive).forEach(bot => {
            this.updateBot(bot);
            if (this.checkWallCollision(bot)) {
                const TILE = WBTB_CONFIG.TILE_SIZE;
                bot.pos.x += (Math.floor(bot.pos.x / TILE) * TILE + TILE/2 - bot.pos.x) * 0.2;
                bot.pos.y += (Math.floor(bot.pos.y / TILE) * TILE + TILE/2 - bot.pos.y) * 0.2;
            }
        });

        // Host authoritative collision/infection check
        this.checkCollisions();
        
        // Broadcast World State (Including ALL humans so they see each other)
        this.broadcastHostState();
    }
    
    this.updateParticles();
  }

  private broadcastHostState() {
      // Send every frame is heavy, maybe throttle? For P2P it's okay for <10 players
      multiplayerService.send('HOST_STATE', {
          roundTimer: this.roundTimer,
          isPaused: this.isPaused,
          bots: this.players.filter(p => p.id.startsWith('bot-')).map(b => ({
              id: b.id, pos: b.pos, isInfected: b.isInfected, isAlive: b.isAlive
          })),
          // IMPORTANT: Send Human positions too so clients see each other!
          humans: this.players.filter(p => !p.id.startsWith('bot-')).map(h => ({
              id: h.id, 
              pos: h.pos,
              vel: h.vel,
              isInfected: h.isInfected, 
              isAlive: h.isAlive
          }))
      });
  }

  private movePlayer(p: Player, dx: number, dy: number) {
    p.pos.x += dx;
    if (this.checkWallCollision(p)) p.pos.x -= dx;

    p.pos.y += dy;
    if (this.checkWallCollision(p)) p.pos.y -= dy;
    
    p.pos.x = Math.max(0, Math.min(this.canvas.width, p.pos.x));
    p.pos.y = Math.max(0, Math.min(this.canvas.height, p.pos.y));
  }

  private checkWallCollision(p: Player): boolean {
    const halfSize = p.radius - 2; 
    const pLeft = p.pos.x - halfSize;
    const pRight = p.pos.x + halfSize;
    const pTop = p.pos.y - halfSize;
    const pBottom = p.pos.y + halfSize;

    for (const w of this.walls) {
        const wPad = 4; 
        if (pRight > w.x + wPad && pLeft < w.x + w.w - wPad && pBottom > w.y + wPad && pTop < w.y + w.h - wPad) {
            return true;
        }
    }
    return false;
  }

  private updateBot(bot: Player) {
      const infected = this.players.find(p => p.isInfected && p.isAlive);
      let target = null;
      let mode = 'IDLE';

      if (bot.isInfected) {
          let minD = Infinity;
          this.players.forEach(p => {
              if (p.id !== bot.id && p.isAlive && !p.isInfected) {
                  const d = Math.hypot(p.pos.x - bot.pos.x, p.pos.y - bot.pos.y);
                  if (d < minD) { minD = d; target = p; }
              }
          });
          mode = 'CHASE';
      } else if (infected) {
          target = infected;
          mode = 'FLEE';
      }

      let dx = 0;
      let dy = 0;
      const speed = WBTB_CONFIG.PLAYER_SPEED * (bot.isInfected ? WBTB_CONFIG.INFECTED_SPEED_MULT : 1.0) * 0.9;

      if (target) {
          const angle = Math.atan2(target.pos.y - bot.pos.y, target.pos.x - bot.pos.x);
          if (mode === 'CHASE') {
              dx = Math.cos(angle) * speed;
              dy = Math.sin(angle) * speed;
          } else {
              dx = -Math.cos(angle) * speed;
              dy = -Math.sin(angle) * speed;
          }
      } else {
          dx = (Math.random() - 0.5) * speed;
          dy = (Math.random() - 0.5) * speed;
      }
      this.movePlayer(bot, dx, dy);
  }

  private checkCollisions() {
      const now = this.gameTime;
      const active = this.players.filter(p => p.isAlive);

      // Player vs Player (Infection)
      const infected = active.find(p => p.isInfected);
      if (infected) {
          // Electrical Glitch Particles (Visuals on Host, Sync logic)
          if (Math.random() > 0.3) {
             const angle = Math.random() * Math.PI * 2;
             const dist = 25;
             this.particles.push({
                  id: Math.random().toString(),
                  pos: { x: infected.pos.x + Math.cos(angle) * dist, y: infected.pos.y + Math.sin(angle) * dist },
                  vel: { x: 0, y: 0 },
                  color: Math.random() > 0.5 ? '#FACC15' : '#EF4444',
                  life: 0.2, maxLife: 0.2, size: 2
              });
          }

          if (now > (infected.immuneUntil || 0)) {
              for (const other of active) {
                  if (other.id !== infected.id) {
                      const dist = Math.hypot(infected.pos.x - other.pos.x, infected.pos.y - other.pos.y);
                      if (dist < infected.radius + other.radius) {
                          infected.isInfected = false;
                          infected.immuneUntil = now + WBTB_CONFIG.IMMUNITY_DURATION;
                          
                          other.isInfected = true;
                          other.immuneUntil = now + WBTB_CONFIG.IMMUNITY_DURATION;
                          
                          soundService.playZap();
                          
                          // Push
                          const angle = Math.atan2(other.pos.y - infected.pos.y, other.pos.x - infected.pos.x);
                          const pushDist = 15;
                          const originalX = other.pos.x;
                          const originalY = other.pos.y;
                          
                          other.pos.x += Math.cos(angle) * pushDist;
                          other.pos.y += Math.sin(angle) * pushDist;

                          if (this.checkWallCollision(other)) {
                              other.pos.x = originalX;
                              other.pos.y = originalY;
                          }
                          break; 
                      }
                  }
              }
          }
      }

      // Teleporters
      active.forEach(p => {
          if (now < (p.lastTeleportTime || 0)) return;
          this.teleporters.forEach(t => {
              const d = Math.hypot(p.pos.x - t.x, p.pos.y - t.y);
              if (d < 15) {
                  const dest = this.teleporters[Math.floor(Math.random() * this.teleporters.length)];
                  if (dest !== t || this.teleporters.length === 1) {
                       p.pos.x = dest.x;
                       p.pos.y = dest.y;
                       p.lastTeleportTime = now + 1.5; 
                       soundService.playZap();
                  }
              }
          });
      });
  }

  private handleExplosion() {
      const infected = this.players.find(p => p.isInfected && p.isAlive);
      if (infected) {
          infected.isAlive = false;
          infected.eliminatedAt = 0;
          soundService.playCrash();
          
          const msg = SPOKEN_DEATH_MESSAGES[Math.floor(Math.random() * SPOKEN_DEATH_MESSAGES.length)];
          soundService.speak(msg);

          for (let i = 0; i < 50; i++) {
              const angle = Math.random() * Math.PI * 2;
              const speed = Math.random() * 8 + 2;
              this.particles.push({
                  id: Math.random().toString(),
                  pos: { x: infected.pos.x, y: infected.pos.y },
                  vel: { x: Math.cos(angle) * speed, y: Math.sin(angle) * speed },
                  color: '#EF4444',
                  life: 1.0, maxLife: 1.0, size: Math.random()*8
              });
          }
      }

      const survivors = this.players.filter(p => p.isAlive);
      if (survivors.length <= 1) {
          this.isGameOver = true;
          this.winner = survivors[0] || null;
          setTimeout(() => {
              if (this.winner) this.onGameOver(this.winner);
              else this.onGameOver({ name: "SERVER MELTDOWN", avatar: "SERVER" } as any);
          }, 2000);
      } else {
          this.isPaused = true;
          setTimeout(() => {
              if (this.isHost) this.startRound();
          }, WBTB_CONFIG.ROUND_PAUSE * 1000);
      }
  }

  private updateParticles() {
      this.particles = this.particles.filter(p => p.life > 0);
      this.particles.forEach(p => {
          p.pos.x += p.vel.x;
          p.pos.y += p.vel.y;
          p.life -= 0.05;
          p.size *= 0.9;
      });
  }

  private draw() {
    const w = this.canvas.width;
    const h = this.canvas.height;
    
    this.ctx.fillStyle = '#020617'; 
    this.ctx.fillRect(0, 0, w, h);

    // Camera follow local player
    this.ctx.save();
    
    const mapW = MAZE_LAYOUT[0].length * WBTB_CONFIG.TILE_SIZE;
    const mapH = MAZE_LAYOUT.length * WBTB_CONFIG.TILE_SIZE;
    const scale = Math.min(w / mapW, h / mapH) * 0.9;
    const offsetX = (w - mapW * scale) / 2;
    const offsetY = (h - mapH * scale) / 2;

    this.ctx.translate(offsetX, offsetY);
    this.ctx.scale(scale, scale);

    if (this.mapCache) {
        this.ctx.drawImage(this.mapCache, 0, 0);
    }

    this.teleporters.forEach(t => {
        this.ctx.fillStyle = '#9333EA';
        this.ctx.globalAlpha = 0.5 + Math.sin(this.gameTime * 10) * 0.2;
        this.ctx.beginPath();
        this.ctx.arc(t.x, t.y, 15, 0, Math.PI*2);
        this.ctx.fill();
        this.ctx.globalAlpha = 1.0;
        
        this.ctx.strokeStyle = 'white';
        this.ctx.lineWidth = 2;
        this.ctx.beginPath();
        this.ctx.arc(t.x, t.y, 10 + Math.sin(this.gameTime*5)*5, 0, Math.PI*2);
        this.ctx.stroke();
    });

    this.players.forEach(p => {
        if (!p.isAlive) return;

        this.ctx.save();
        this.ctx.translate(p.pos.x, p.pos.y);

        if (p.isInfected) {
            const shake = 3;
            this.ctx.translate((Math.random()-0.5)*shake, (Math.random()-0.5)*shake);
            this.ctx.fillStyle = '#EF4444';
            this.ctx.globalAlpha = 0.5;
            this.ctx.fillRect(-p.radius-2, -p.radius-2, p.radius*2+4, p.radius*2+4);
            this.ctx.globalAlpha = 1.0;
        }

        this.ctx.fillStyle = AVATARS[p.avatar].color;
        this.ctx.fillRect(-p.radius, -p.radius, p.radius*2, p.radius*2);
        
        this.ctx.strokeStyle = p.isLocal ? '#22C55E' : '#000000';
        this.ctx.lineWidth = 4;
        this.ctx.strokeRect(-p.radius, -p.radius, p.radius*2, p.radius*2);
        
        this.ctx.fillStyle = 'white';
        this.ctx.font = `${p.radius}px "Space Mono"`;
        this.ctx.textAlign = 'center';
        this.ctx.textBaseline = 'middle';
        this.ctx.fillText(AVATARS[p.avatar].icon, 0, 2);

        this.ctx.restore();

        this.ctx.font = 'bold 10px "Space Mono"';
        this.ctx.fillStyle = p.isInfected ? '#EF4444' : '#FFFFFF';
        this.ctx.textAlign = 'center';
        this.ctx.fillText(p.name, p.pos.x, p.pos.y - 30);

        if (p.isInfected) {
            this.ctx.fillStyle = '#EF4444';
            this.ctx.font = 'bold 12px "Press Start 2P"';
            const yOffset = Math.sin(this.gameTime * 20) * 5;
            this.ctx.fillText("BUG", p.pos.x, p.pos.y - 45 + yOffset);
            this.ctx.fillText("⚠️", p.pos.x, p.pos.y - 60 + yOffset);
        }
    });

    this.particles.forEach(p => {
        this.ctx.fillStyle = p.color;
        this.ctx.globalAlpha = p.life;
        if (p.color === '#FACC15') {
            this.ctx.fillRect(p.pos.x, p.pos.y, p.size * 2, p.size / 2);
        } else {
            this.ctx.fillRect(p.pos.x - p.size/2, p.pos.y - p.size/2, p.size, p.size);
        }
        this.ctx.globalAlpha = 1.0;
    });

    this.ctx.restore();

    // UI
    this.ctx.save();
    this.ctx.translate(w/2, 50);
    this.ctx.fillStyle = 'rgba(0,0,0,0.5)';
    this.ctx.font = 'bold 48px "Press Start 2P"';
    this.ctx.textAlign = 'center';
    this.ctx.fillText(this.isPaused ? "NEXT ROUND..." : this.roundTimer.toFixed(2), 4, 4);
    
    this.ctx.fillStyle = this.roundTimer < 5 ? '#EF4444' : '#FACC15';
    if (this.isPaused) {
        this.ctx.fillText("NEXT ROUND...", 0, 0);
    } else {
        this.ctx.fillText(this.roundTimer.toFixed(2), 0, 0);
    }
    this.ctx.restore();

    // Sidebar
    this.ctx.save();
    this.ctx.translate(w - 220, 50);
    
    this.ctx.fillStyle = 'rgba(15, 23, 42, 0.9)';
    this.ctx.strokeStyle = '#334155';
    this.ctx.lineWidth = 4;
    this.ctx.fillRect(0, 0, 200, 300);
    this.ctx.strokeRect(0, 0, 200, 300);

    this.ctx.fillStyle = '#60A5FA';
    this.ctx.font = 'bold 12px "Press Start 2P"';
    this.ctx.textAlign = 'center';
    this.ctx.fillText("SERVER STATUS", 100, 30);

    this.ctx.textAlign = 'left';
    this.ctx.font = '12px "Space Mono"';
    let y = 60;
    this.players.forEach(p => {
        let color = '#22C55E'; 
        let status = '[STABLE]';
        
        if (!p.isAlive) {
            color = '#64748B'; 
            status = '[CRASHED]';
        } else if (p.isInfected) {
            color = '#EF4444'; 
            status = '[CRITICAL!]';
        }

        this.ctx.fillStyle = color;
        this.ctx.fillText(p.name, 10, y);
        this.ctx.textAlign = 'right';
        this.ctx.fillText(status, 190, y);
        this.ctx.textAlign = 'left';
        
        if (!p.isAlive) {
            this.ctx.beginPath();
            this.ctx.strokeStyle = color;
            this.ctx.lineWidth = 2;
            this.ctx.moveTo(10, y-4);
            this.ctx.lineTo(190, y-4);
            this.ctx.stroke();
        }

        y += 25;
    });

    this.ctx.restore();
  }
}