import React, { useState, useEffect } from 'react';
import { Gamepad2, Users, Play, Copy, Terminal, ArrowLeft, Network } from 'lucide-react';

interface LobbyProps {
  gameTitle: string;
  onJoin: (name: string, roomId: string) => void;
  onBack: () => void;
}

const Lobby: React.FC<LobbyProps> = ({ gameTitle, onJoin, onBack }) => {
  const [name, setName] = useState('');
  const [roomId, setRoomId] = useState('');
  const [mode, setMode] = useState<'create' | 'join'>('create');
  
  // Hydration fix: Generate ID on mount
  useEffect(() => {
    setRoomId(`ROOM-${Math.floor(Math.random() * 900) + 100}`);
  }, []);
  
  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    // Simple uppercase room IDs are easier to type
    onJoin(name, roomId.trim().toUpperCase());
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-screen z-10 relative">
      <div className="absolute top-8 left-8">
        <button 
          onClick={onBack}
          className="flex items-center gap-2 text-slate-400 hover:text-white transition-colors font-mono"
        >
          <ArrowLeft className="w-5 h-5" />
          BACK TO ARCADE
        </button>
      </div>

      <div className="max-w-md w-full bg-slate-800/80 backdrop-blur-md border border-slate-600/50 p-8 rounded-lg shadow-2xl shadow-black/50">
        
        <div className="flex justify-center mb-6">
          <Gamepad2 className="w-16 h-16 text-cyan-400 animate-pulse" />
        </div>
        
        <h1 className="text-3xl text-center font-bold text-white mb-2 arcade-font tracking-tighter text-shadow-glow">
          {gameTitle}
        </h1>
        <p className="text-center text-slate-400 mb-8 font-mono text-sm">
          &lt;System ready. Initialize session.../&gt;
        </p>

        <div className="flex gap-2 mb-6">
          <button 
            onClick={() => {
                setMode('create');
                setRoomId(`ROOM-${Math.floor(Math.random() * 900) + 100}`);
            }}
            className={`flex-1 py-2 rounded font-bold transition-all ${mode === 'create' ? 'bg-cyan-600 text-white' : 'bg-slate-700 text-slate-400 hover:bg-slate-600'}`}
          >
            Create Room
          </button>
          <button 
             onClick={() => {
                 setMode('join');
                 setRoomId('');
             }}
             className={`flex-1 py-2 rounded font-bold transition-all ${mode === 'join' ? 'bg-purple-600 text-white' : 'bg-slate-700 text-slate-400 hover:bg-slate-600'}`}
          >
            Join Room
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs uppercase tracking-widest text-slate-400 mb-1 font-bold">
              Operator Name
            </label>
            <div className="relative">
              <Terminal className="absolute left-3 top-3 w-4 h-4 text-slate-500" />
              <input 
                type="text" 
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Neo, Hotfix..."
                className="w-full bg-slate-900 border border-slate-700 rounded p-2 pl-10 text-cyan-400 font-mono focus:border-cyan-500 focus:outline-none"
                maxLength={12}
                autoFocus
              />
            </div>
          </div>

          <div>
             <label className="block text-xs uppercase tracking-widest text-slate-400 mb-1 font-bold">
              Room ID
            </label>
            <div className="flex gap-2">
              <input 
                type="text" 
                value={roomId}
                onChange={(e) => setRoomId(e.target.value)}
                readOnly={mode === 'create'}
                placeholder="ENTER ROOM ID"
                className={`flex-1 bg-slate-900 border border-slate-700 rounded p-2 font-mono text-white ${mode === 'create' ? 'cursor-not-allowed opacity-70' : ''}`}
              />
              {mode === 'create' && (
                <button 
                  type="button" 
                  onClick={() => navigator.clipboard.writeText(roomId)}
                  className="bg-slate-700 p-2 rounded hover:bg-slate-600 text-slate-300"
                  title="Copy Room ID"
                >
                  <Copy className="w-5 h-5" />
                </button>
              )}
            </div>
          </div>

          <div className="pt-4">
             <button 
               type="submit" 
               disabled={!name.trim() || !roomId.trim()}
               className="w-full bg-green-500 hover:bg-green-400 disabled:opacity-50 disabled:cursor-not-allowed text-slate-900 font-bold py-3 rounded flex items-center justify-center gap-2 transition-transform active:scale-95 shadow-lg shadow-green-900/20"
             >
               <Play className="w-5 h-5" />
               {mode === 'create' ? 'INITIALIZE SERVER' : 'CONNECT TO SERVER'}
             </button>
          </div>
        </form>

        <div className="mt-6 text-center">
           <div className="inline-flex items-center gap-2 text-xs text-slate-500 bg-slate-900 px-3 py-1 rounded-full border border-slate-800">
             <Network className="w-3 h-3" />
             <span>WebSocket Backend Required (Port 8080)</span>
           </div>
        </div>
      </div>
    </div>
  );
};

export default Lobby;