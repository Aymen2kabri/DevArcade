import React, { useState, useEffect } from 'react';
import { Copy, Play, ArrowLeft, RefreshCw, Trophy, AlertTriangle, Radio, Loader2, Server } from 'lucide-react';
import { AVATARS } from '../constants';
import { AvatarType, PlayerProfile } from '../types';
import { multiplayerService } from '../services/MultiplayerService';

interface WaitingRoomProps {
  roomId: string;
  gameTitle: string;
  isHost: boolean;
  onStart: (settings: { botCount: number, localAvatar: AvatarType, players: PlayerProfile[] }) => void;
  onLeave: () => void;
}

const WaitingRoom: React.FC<WaitingRoomProps> = ({ roomId, gameTitle, isHost, onStart, onLeave }) => {
  const [localAvatar, setLocalAvatar] = useState<AvatarType>('DUCK');
  const [botCount, setBotCount] = useState(3);
  
  // Connection Status
  const [statusMsg, setStatusMsg] = useState('Initializing...');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [serverInstance, setServerInstance] = useState<string>('');

  // Local state
  const [players, setPlayers] = useState<PlayerProfile[]>([]);
  const [localId, setLocalId] = useState('');

  useEffect(() => {
      setLocalId(`p-${Math.floor(Math.random()*10000)}`);
  }, []);

  const randomizeAvatar = () => {
      const keys = Object.keys(AVATARS) as AvatarType[];
      const randomKey = keys[Math.floor(Math.random() * keys.length)];
      setLocalAvatar(randomKey);
  };

  // --- MULTIPLAYER LOBBY LOGIC ---
  useEffect(() => {
    if (!localId) return;

    randomizeAvatar();
    
    const me: PlayerProfile = {
        id: localId,
        name: isHost ? "Host (You)" : "Guest (You)",
        avatar: 'DUCK', 
        isHost
    };

    const handleStatus = (msg: string) => {
        setStatusMsg(msg);
        setErrorMsg(null);
    };

    const handleError = (msg: string) => {
        setErrorMsg(msg);
        setStatusMsg("Connection Failed");
    };

    const handleServerInfo = (info: { instanceId: string }) => {
        setServerInstance(info.instanceId);
    };

    // The Server is the SINGLE SOURCE OF TRUTH.
    // When we get ROOM_STATE, we just replace our list.
    const handleRoomState = (state: { players: PlayerProfile[] }) => {
        console.log('Received State:', state);
        setPlayers(state.players);
    };

    const handleStart = (payload: any) => {
        if (!isHost) {
            onStart({
                botCount: payload.botCount,
                localAvatar: localAvatar, 
                players: payload.players
            });
        }
    };

    multiplayerService.on('STATUS', handleStatus);
    multiplayerService.on('ERROR', handleError);
    multiplayerService.on('SERVER_INFO', handleServerInfo);
    multiplayerService.on('ROOM_STATE', handleRoomState);
    multiplayerService.on('START_GAME', handleStart);

    // Connect and Join
    multiplayerService.connect(roomId, me);

    return () => {
        multiplayerService.off('STATUS', handleStatus);
        multiplayerService.off('ERROR', handleError);
        multiplayerService.off('SERVER_INFO', handleServerInfo);
        multiplayerService.off('ROOM_STATE', handleRoomState);
        multiplayerService.off('START_GAME', handleStart);
        multiplayerService.disconnect();
    };
  }, [roomId, isHost, localId]);

  // Sync Avatar Changes
  useEffect(() => {
      if (!localId || players.length === 0) return;

      // Optimistic update locally
      setPlayers(prev => prev.map(p => p.id === localId ? { ...p, avatar: localAvatar } : p));

      // Tell server (which will then broadcast back the full state to everyone)
      multiplayerService.updateMyProfile({ avatar: localAvatar });

  }, [localAvatar, localId]);


  const handleHostStart = () => {
      const config = {
          botCount,
          localAvatar,
          players: players
      };
      multiplayerService.send('START_GAME', config);
      onStart(config);
  };

  const totalPlayers = players.length + botCount;
  const avatarData = AVATARS[localAvatar];
  const canStart = totalPlayers >= 2; 

  if (!localId) return <div className="h-screen bg-slate-900"></div>; 

  return (
    <div className="h-screen w-full overflow-y-auto bg-slate-900 text-white z-10 relative">
      <div className="min-h-full flex flex-col items-center justify-center p-4 relative">
        <div className="absolute top-8 left-8 z-20">
          <button 
            onClick={onLeave}
            className="flex items-center gap-2 text-slate-400 hover:text-white transition-colors font-mono"
          >
            <ArrowLeft className="w-5 h-5" />
            LEAVE ROOM
          </button>
        </div>

        <div className="max-w-6xl w-full grid grid-cols-1 lg:grid-cols-3 gap-8 p-4 mt-16 lg:mt-0">
          
          <div className="lg:col-span-1 space-y-6">
             <div className="bg-slate-800 border-4 border-slate-700 rounded-xl p-6 text-center shadow-xl relative overflow-hidden">
                <div className={`absolute top-0 left-0 right-0 h-1 ${errorMsg ? 'bg-red-500' : 'bg-green-500 animate-pulse'}`}></div>
                <h2 className="text-2xl font-bold text-yellow-400 arcade-font mb-2 mt-2">{gameTitle}</h2>
                <div className="flex flex-col items-center justify-center gap-2 bg-black/30 p-4 rounded mb-2">
                   <div className="flex items-center gap-2">
                       <span className="font-mono text-slate-400 text-xs">ID:</span>
                       <code className="text-green-400 font-mono select-all text-lg">{roomId}</code>
                       <Copy className="w-4 h-4 text-slate-500 cursor-pointer hover:text-white" onClick={() => navigator.clipboard.writeText(roomId)}/>
                   </div>
                   <div className="flex flex-col items-center gap-1 text-xs font-mono mt-2">
                      {errorMsg ? (
                          <span className="text-red-400 flex items-center gap-1"><AlertTriangle className="w-3 h-3"/> {errorMsg}</span>
                      ) : (
                          <span className="text-slate-400 flex items-center gap-1">
                             {statusMsg.includes('Connected') 
                               ? <Radio className="w-3 h-3 text-green-500" /> 
                               : <Loader2 className="w-3 h-3 animate-spin text-yellow-500" />
                             }
                             {statusMsg}
                          </span>
                      )}
                      {serverInstance && (
                          <div className="flex items-center gap-1 text-slate-600 mt-1">
                              <Server className="w-3 h-3" />
                              <span>Server: {serverInstance}</span>
                          </div>
                      )}
                   </div>
                </div>
                {!isHost && <p className="text-xs text-slate-400 mt-2 animate-pulse">Waiting for Host to start...</p>}
             </div>

             <div className="bg-slate-800 border-4 border-blue-600/50 rounded-xl p-6 shadow-xl">
                <div className="flex items-center gap-2 mb-4 text-blue-400 border-b border-blue-600/30 pb-2">
                   <Trophy className="w-6 h-6" />
                   <h3 className="font-bold arcade-font">PLAYERS ({players.length})</h3>
                </div>
                <div className="space-y-3">
                   {players.map((p, i) => (
                      <div key={p.id} className="flex items-center justify-between font-mono text-sm bg-slate-900/50 p-2 rounded">
                         <div className="flex items-center gap-3">
                            <span className="text-white font-bold">{p.name}</span>
                            {p.isHost && <span className="text-xs bg-yellow-500 text-black px-1 rounded">HOST</span>}
                            {p.id === localId && <span className="text-xs bg-green-500 text-black px-1 rounded">YOU</span>}
                         </div>
                         <div className="text-2xl">{AVATARS[p.avatar]?.icon}</div>
                      </div>
                   ))}
                </div>
             </div>
          </div>

          <div className="lg:col-span-2 bg-slate-800 border-4 border-slate-700 rounded-xl p-8 shadow-2xl flex flex-col gap-8">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-8 h-full">
                  <div className="bg-slate-900/50 rounded-lg p-6 flex flex-col items-center justify-center">
                    <h3 className="text-lg font-bold text-slate-300 uppercase tracking-wider mb-6">Your Avatar</h3>
                    <div className="relative group">
                      <div className="w-32 h-32 rounded-full border-4 flex items-center justify-center text-6xl bg-slate-800 shadow-xl mb-4 transition-all" style={{ borderColor: avatarData.color }}>
                          {avatarData.icon}
                      </div>
                    </div>
                    <h4 className="text-2xl font-bold arcade-font mb-1" style={{ color: avatarData.color }}>{avatarData.label}</h4>
                    <button 
                      onClick={randomizeAvatar}
                      className="flex items-center gap-2 bg-slate-700 hover:bg-slate-600 px-4 py-2 rounded text-white font-mono text-sm transition-colors mt-4"
                    >
                      <RefreshCw className="w-4 h-4" /> Randomize
                    </button>
                  </div>

                  <div className="bg-slate-900/50 rounded-lg p-6 flex flex-col justify-between">
                      <div>
                          <h3 className="text-lg font-bold text-slate-300 uppercase tracking-wider mb-6">Configuration</h3>
                          <div className="space-y-6">
                              <div>
                                  <label className="block text-slate-400 font-mono text-xs mb-2 uppercase">Bot Opponents ({botCount})</label>
                                  {isHost ? (
                                      <input 
                                        type="range" 
                                        min="0" 
                                        max="7" 
                                        value={botCount}
                                        onChange={(e) => setBotCount(parseInt(e.target.value))}
                                        className="w-full accent-green-500 h-2 bg-slate-700 rounded-lg appearance-none cursor-pointer"
                                      />
                                  ) : (
                                      <div className="text-slate-500 font-mono">{botCount} Bots (Host Control)</div>
                                  )}
                              </div>

                              <div className="bg-black/20 p-4 rounded border border-slate-700">
                                 <div className={`flex justify-between font-mono ${canStart ? 'text-green-400' : 'text-red-400'}`}>
                                   <span>Total Players</span>
                                   <span className="font-bold">{totalPlayers} / 8</span>
                                 </div>
                              </div>
                          </div>
                      </div>

                      <div className="mt-8">
                        {isHost ? (
                          <button 
                            onClick={handleHostStart}
                            disabled={!canStart}
                            className={`w-full font-bold py-4 rounded-lg text-xl flex items-center justify-center gap-3 transition-all ${
                                canStart 
                                ? 'bg-green-600 hover:bg-green-500 text-white shadow-[0_0_20px_rgba(34,197,94,0.4)] hover:scale-105' 
                                : 'bg-slate-700 text-slate-500 cursor-not-allowed grayscale'
                            }`}
                          >
                            <Play className="w-6 h-6" />
                            {canStart ? 'START GAME' : 'NEED MORE PLAYERS'}
                          </button>
                        ) : (
                          <div className="text-slate-400 font-mono bg-slate-800 px-6 py-4 rounded-lg border border-slate-700 text-center animate-pulse">
                            Waiting for host to start...
                          </div>
                        )}
                      </div>
                  </div>
              </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default WaitingRoom;