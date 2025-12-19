import React, { useEffect, useRef, useState } from 'react';
import { GameEngine } from '../services/GameEngine';
import { WBTBEngine } from '../services/WBTBEngine';
import { soundService } from '../services/SoundService';
import { Volume2, VolumeX, LogOut } from 'lucide-react';
import { GameId, AvatarType, Player, PlayerProfile } from '../types';
import { SHRINK_START_TIME, SHRINK_DURATION } from '../constants';

interface GameScreenProps {
  gameId: GameId;
  playerName: string;
  settings: { botCount: number, localAvatar: AvatarType, players: PlayerProfile[] };
  onGameOver: (winner: Player) => void;
  onLeave: () => void;
}

const GameScreen: React.FC<GameScreenProps> = ({ gameId, playerName, settings, onGameOver, onLeave }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const engineRef = useRef<GameEngine | WBTBEngine | null>(null);
  const [time, setTime] = useState(0);
  const [status, setStatus] = useState("SAFE");
  const [soundEnabled, setSoundEnabled] = useState(true);

  useEffect(() => {
    if (!canvasRef.current) return;

    const canvas = canvasRef.current;
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;

    let engine: GameEngine | WBTBEngine;

    if (gameId === 'WHO_BROKE_THE_BUILD') {
        engine = new WBTBEngine(
            canvas,
            playerName,
            settings.localAvatar,
            settings.botCount,
            settings.players, // Pass lobby players
            (winner) => {
                engineRef.current?.stop();
                onGameOver(winner);
            }
        );
    } else {
        // MERGE CONFLICT (Default)
        engine = new GameEngine(
            canvas,
            playerName,
            settings.localAvatar,
            settings.botCount,
            (winner) => {
                engineRef.current?.stop();
                onGameOver(winner);
            }
        );
    }
    
    engineRef.current = engine;
    engine.start();

    // Timer Interval for HUD (Only needed for Merge Conflict HUD logic)
    const interval = setInterval(() => {
        if (engine.isGameOver) return;
        const t = engine.gameTime;
        setTime(Math.floor(t));
        
        if (gameId === 'MERGE_CONFLICT') {
             if (t < SHRINK_START_TIME) setStatus("WARM UP");
             else if (t < SHRINK_START_TIME + 2) setStatus("MERGE CONFLICT DETECTED!");
             else if (t < SHRINK_START_TIME + SHRINK_DURATION) setStatus("SHRINKING!");
             else setStatus("SUDDEN DEATH");
        } else {
             setStatus("WHO BROKE THE BUILD?");
        }

    }, 100);

    const handleResize = () => {
       canvas.width = window.innerWidth;
       canvas.height = window.innerHeight;
       if (engineRef.current) {
          engineRef.current.canvas = canvas;
       }
    };
    window.addEventListener('resize', handleResize);

    return () => {
      engineRef.current?.stop();
      window.removeEventListener('resize', handleResize);
      clearInterval(interval);
    };
  }, [gameId, playerName, settings, onGameOver]);

  const toggleSound = () => {
    const newVal = !soundEnabled;
    setSoundEnabled(newVal);
    soundService.toggle(newVal);
  };

  const handleLeave = () => {
    engineRef.current?.stop();
    onLeave();
  };

  return (
    <div className="relative w-full h-screen bg-slate-900 overflow-hidden cursor-none">
      <canvas ref={canvasRef} className="block w-full h-full" />
      
      {/* HUD - Specific to Merge Conflict (WBTB draws its own HUD on canvas) */}
      {gameId === 'MERGE_CONFLICT' && (
        <div className="absolute top-4 left-1/2 -translate-x-1/2 flex flex-col items-center pointer-events-none w-full max-w-md">
            {status === "WARM UP" ? (
               <div className="w-full text-center">
                 <div className="bg-gradient-to-r from-purple-600 via-pink-500 to-purple-600 px-8 py-3 rounded-t-lg border-4 border-white/20 shadow-lg animate-pulse">
                    <h1 className="font-black arcade-font text-3xl text-white tracking-widest drop-shadow-md">
                      WARM UP
                    </h1>
                 </div>
                 <div className="bg-black/80 px-4 py-2 rounded-b-lg border-x-4 border-b-4 border-white/20 backdrop-blur-sm">
                    <p className="text-pink-300 font-mono text-lg font-bold">
                      SAFETY WALLS DROPPING IN: <span className="text-white">{(SHRINK_START_TIME - time).toFixed(1)}s</span>
                    </p>
                 </div>
               </div>
            ) : (
              <div className="bg-slate-900/80 backdrop-blur px-8 py-3 rounded-xl border-4 border-red-500/50 text-center shadow-xl">
                 <div className={`font-bold arcade-font text-2xl ${
                     status.includes("DETECTED") ? "text-red-500 animate-ping" : "text-yellow-400 animate-pulse"
                 }`}>
                    {status}
                </div>
                <div className="text-slate-400 font-mono text-sm mt-1">
                   DEADLINE APPROACHING
                </div>
              </div>
            )}
        </div>
      )}

      {/* Banner for WBTB */}
      {gameId === 'WHO_BROKE_THE_BUILD' && (
         <div className="absolute top-4 left-1/2 -translate-x-1/2 bg-black/80 border-y-4 border-red-500 w-full text-center py-2 pointer-events-none">
             <h1 className="text-2xl font-bold text-red-500 arcade-font animate-pulse">WHO BROKE THE BUILD?</h1>
         </div>
      )}

      {/* Controls / Footer */}
      <div className="absolute top-4 right-4 pointer-events-auto">
        <button 
          onClick={handleLeave}
          className="p-2 bg-red-900/80 text-red-200 rounded hover:bg-red-800 transition-colors border border-red-700 flex items-center gap-2 mb-2"
          title="Leave Game"
        >
          <LogOut className="w-5 h-5"/>
        </button>
        <button 
          onClick={toggleSound}
          className="p-2 bg-slate-800/80 text-slate-300 rounded hover:bg-slate-700 transition-colors border border-slate-600"
        >
          {soundEnabled ? <Volume2 className="w-5 h-5"/> : <VolumeX className="w-5 h-5"/>}
        </button>
      </div>

      <div className="absolute bottom-6 left-6 pointer-events-none opacity-50">
         <div className="text-slate-800 font-mono text-xs space-y-1 bg-white/50 p-2 rounded">
            <p><span className="font-bold border border-slate-800 px-1 rounded">WASD / ARROWS</span> to Move</p>
            {gameId === 'MERGE_CONFLICT' && <p>Don't fall off the branch!</p>}
            {gameId === 'WHO_BROKE_THE_BUILD' && <p>Pass the bug before time runs out!</p>}
         </div>
      </div>
    </div>
  );
};

export default GameScreen;