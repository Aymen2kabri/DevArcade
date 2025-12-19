import React, { useState } from 'react';
import { GAMES_CONFIG } from '../constants';
import { GameId } from '../types';
import { GitBranch, Zap, ArrowRight, PlayCircle } from 'lucide-react';

interface ArcadeMenuProps {
  onSelectGame: (gameId: GameId) => void;
  onFastJoin: (roomId: string) => void;
}

const ArcadeMenu: React.FC<ArcadeMenuProps> = ({ onSelectGame, onFastJoin }) => {
  const [fastJoinId, setFastJoinId] = useState('');

  const handleFastJoin = (e: React.FormEvent) => {
    e.preventDefault();
    if (fastJoinId.trim()) {
      onFastJoin(fastJoinId);
    }
  };

  return (
    <div className="h-screen w-full overflow-y-auto z-10 relative bg-slate-900">
      <div className="min-h-full flex flex-col items-center justify-center p-8">
        <div className="text-center mb-12">
          <h1 className="text-6xl font-bold text-transparent bg-clip-text bg-gradient-to-r from-green-400 to-blue-500 arcade-font mb-4 drop-shadow-[0_0_10px_rgba(74,222,128,0.5)]">
            DEV ARCADE
          </h1>
          <p className="text-slate-400 font-mono text-lg animate-pulse">
            INSERT COIN TO START // SELECT A MODULE
          </p>
        </div>

        {/* Fast Join Section */}
        <div className="w-full max-w-md mb-12">
          <form onSubmit={handleFastJoin} className="flex gap-2 bg-slate-900/80 p-2 rounded-lg border border-slate-700 shadow-lg">
            <div className="pl-3 flex items-center justify-center">
               <Zap className="w-5 h-5 text-yellow-400" />
            </div>
            <input 
              type="text" 
              value={fastJoinId}
              onChange={(e) => setFastJoinId(e.target.value)}
              placeholder="ENTER ROOM ID TO JOIN..."
              className="flex-1 bg-transparent border-none text-white font-mono placeholder-slate-500 focus:ring-0 outline-none uppercase"
            />
            <button 
              type="submit" 
              disabled={!fastJoinId.trim()}
              className="bg-slate-700 hover:bg-slate-600 disabled:opacity-50 text-white p-2 rounded transition-colors"
            >
              <ArrowRight className="w-5 h-5" />
            </button>
          </form>
        </div>

        {/* Featured Game: Merge Conflict */}
        <div className="max-w-2xl w-full">
          {GAMES_CONFIG.map((game) => (
            <button
              key={game.id}
              onClick={() => onSelectGame(game.id)}
              className={`
                w-full relative group overflow-hidden rounded-xl border-4 p-8 transition-all duration-300
                flex flex-col items-center text-center
                bg-slate-800/80 border-green-500 hover:scale-105 hover:shadow-[0_0_30px_rgba(74,222,128,0.3)]
              `}
            >
              {/* Animated Background */}
              <div className="absolute inset-0 bg-gradient-to-b from-green-900/20 to-transparent opacity-50" />
              
              <div className="text-green-400 mb-6 transform group-hover:rotate-12 transition-transform duration-500">
                <GitBranch className="w-24 h-24" />
              </div>

              <h3 className="text-4xl font-bold mb-4 arcade-font text-white drop-shadow-md">
                {game.title}
              </h3>
              
              <p className="text-green-200 text-lg font-mono mb-8 max-w-lg">
                {game.description}
              </p>

              <div className="inline-flex items-center gap-3 px-8 py-4 rounded bg-green-600 text-white font-bold text-xl group-hover:bg-green-500 transition-colors shadow-lg">
                <PlayCircle className="w-8 h-8" />
                START BUMPING
              </div>
            </button>
          ))}
        </div>

        <div className="mt-16 text-slate-600 font-mono text-xs">
          © 199X DEV ARCADE SYSTEMS // ALL RIGHTS RESERVED
        </div>
      </div>
    </div>
  );
};

export default ArcadeMenu;
