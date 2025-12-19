import React, { useState } from 'react';
import ArcadeMenu from './components/ArcadeMenu';
import Lobby from './components/Lobby';
import WaitingRoom from './components/WaitingRoom';
import GameScreen from './components/GameScreen';
import { GameState, GameId, Player, AvatarType, PlayerProfile } from './types';
import { GAMES_CONFIG, AVATARS } from './constants';
import { leaderboardService } from './services/LeaderboardService';
import { soundService } from './services/SoundService';
import { Trophy, RefreshCw, Home, Crown, Star } from 'lucide-react';
import { multiplayerService } from './services/MultiplayerService';

const App: React.FC = () => {
  const [gameState, setGameState] = useState<GameState>(GameState.MENU);
  const [activeGameId, setActiveGameId] = useState<GameId>('MERGE_CONFLICT');
  
  const [playerName, setPlayerName] = useState('');
  const [currentRoomId, setCurrentRoomId] = useState('');
  const [isHost, setIsHost] = useState(false);
  
  // Game Data
  const [gameSettings, setGameSettings] = useState<{ botCount: number, localAvatar: AvatarType, players: PlayerProfile[] }>({ botCount: 3, localAvatar: 'DUCK', players: [] });
  const [winner, setWinner] = useState<Player | null>(null);
  const [isNewRecord, setIsNewRecord] = useState(false);

  const activeGameConfig = GAMES_CONFIG.find(g => g.id === activeGameId) || GAMES_CONFIG[0];

  const handleSelectGame = (id: GameId) => {
    setActiveGameId(id);
    setGameState(GameState.LOBBY);
  };

  const handleFastJoin = (roomId: string) => {
    setCurrentRoomId(roomId);
    setPlayerName('Guest'); 
    setIsHost(false);
    setGameState(GameState.WAITING);
  };

  const handleJoinLobby = (name: string, roomId: string) => {
    setPlayerName(name);
    setCurrentRoomId(roomId);
    setIsHost(true);
    setGameState(GameState.WAITING);
  };

  const handleStartGame = (settings: { botCount: number, localAvatar: AvatarType, players: PlayerProfile[] }) => {
    setGameSettings(settings);
    setGameState(GameState.PLAYING);
  };

  const handleGameOver = (winningPlayer: Player) => {
    setWinner(winningPlayer);
    
    const score = winningPlayer.eliminatedAt || 0;
    const isRecord = winningPlayer.isLocal && leaderboardService.isNewRecord(activeGameId, score);
    setIsNewRecord(isRecord);

    if (isRecord) {
        leaderboardService.addScore(activeGameId, {
            name: winningPlayer.name,
            score: score,
            avatar: winningPlayer.avatar,
            date: new Date().toISOString()
        });
        soundService.speak(`New High Score! All hail King ${winningPlayer.name}!`);
    } else if (winningPlayer.isLocal) {
        soundService.speak("Victory!");
    } else {
        soundService.speak("Game Over.");
    }

    setGameState(GameState.GAME_OVER);
  };

  const handleRestart = () => {
    setGameState(GameState.WAITING);
  };

  const handleBackToMenu = () => {
    multiplayerService.disconnect();
    setGameState(GameState.MENU);
  };

  return (
    <div className="min-h-screen text-white">
      {/* MENU STATE */}
      {gameState === GameState.MENU && (
        <ArcadeMenu onSelectGame={handleSelectGame} onFastJoin={handleFastJoin} />
      )}

      {/* LOBBY STATE */}
      {gameState === GameState.LOBBY && (
        <Lobby 
          gameTitle={activeGameConfig.title}
          onJoin={handleJoinLobby} 
          onBack={handleBackToMenu}
        />
      )}

      {/* WAITING STATE */}
      {gameState === GameState.WAITING && (
        <WaitingRoom
          roomId={currentRoomId}
          gameTitle={activeGameConfig.title}
          isHost={isHost}
          onStart={handleStartGame}
          onLeave={handleBackToMenu}
        />
      )}

      {/* PLAYING STATE */}
      {gameState === GameState.PLAYING && (
        <GameScreen 
          gameId={activeGameId}
          playerName={playerName}
          settings={gameSettings} 
          onGameOver={handleGameOver}
          onLeave={handleBackToMenu}
        />
      )}

      {/* GAME OVER STATE */}
      {gameState === GameState.GAME_OVER && winner && (
        <div className="flex flex-col items-center justify-center min-h-screen z-20 relative bg-slate-900/95 backdrop-blur-sm overflow-hidden">
           
           {isNewRecord && (
             <div className="absolute inset-0 pointer-events-none">
                <div className="absolute top-1/4 left-1/4 w-4 h-4 bg-yellow-400 animate-spin rounded-sm"></div>
                <div className="absolute top-1/3 right-1/4 w-3 h-3 bg-red-400 animate-ping rounded-full"></div>
                <div className="absolute bottom-1/4 left-1/3 w-2 h-2 bg-green-400 animate-bounce"></div>
             </div>
           )}

           <div className={`text-center mb-12 transform transition-all duration-1000 ${isNewRecord ? 'scale-110' : ''}`}>
             
             {isNewRecord && (
                <div className="flex flex-col items-center mb-6 animate-bounce">
                    <Crown className="w-16 h-16 text-yellow-400 fill-yellow-400 drop-shadow-[0_0_15px_rgba(250,204,21,0.8)]" />
                    <h2 className="text-4xl font-bold text-yellow-400 arcade-font mt-2 tracking-widest text-shadow-glow">NEW KING DETECTED</h2>
                </div>
             )}

             {!isNewRecord && <h2 className="text-4xl text-white arcade-font mb-4">WINNER</h2>}
             
             <div className="relative inline-block">
                <div className="text-8xl animate-bounce mb-4 filter drop-shadow-2xl">{AVATARS[winner.avatar].icon}</div>
                {isNewRecord && <Star className="absolute -top-4 -right-8 w-12 h-12 text-yellow-400 animate-spin" />}
             </div>

             <h1 className="text-6xl font-bold text-white arcade-font mb-2 text-shadow-lg">
                 {winner.name}
             </h1>
             
             <div className="bg-slate-800/80 rounded-xl p-4 mt-6 inline-block border-2 border-slate-700">
                {activeGameId === 'MERGE_CONFLICT' ? (
                  <>
                    <p className="text-green-400 font-mono text-xl mb-1">MERGED SUCCESSFULLY!</p>
                    <p className="text-yellow-400 font-mono text-lg font-bold">
                      SURVIVED: {(winner.eliminatedAt || 0).toFixed(1)}s
                    </p>
                  </>
                ) : (
                  <>
                     <p className="text-red-400 font-mono text-xl mb-1">DEPLOYMENT STABLE</p>
                     <p className="text-yellow-400 font-mono text-lg font-bold">
                       LAST SURVIVOR
                     </p>
                  </>
                )}
             </div>
           </div>
           
           <div className="flex gap-4 z-30">
             <button 
               onClick={handleRestart}
               className="bg-green-600 hover:bg-green-500 text-white font-bold py-3 px-8 rounded-full flex items-center gap-2 transition-transform hover:scale-105 shadow-lg shadow-green-900/40"
             >
               <RefreshCw className="w-5 h-5" />
               PLAY AGAIN
             </button>
             <button 
               onClick={handleBackToMenu}
               className="bg-slate-700 hover:bg-slate-600 text-slate-300 font-bold py-3 px-8 rounded-full flex items-center gap-2 transition-transform hover:scale-105"
             >
               <Home className="w-5 h-5" />
               MENU
             </button>
           </div>
        </div>
      )}
    </div>
  );
};

export default App;