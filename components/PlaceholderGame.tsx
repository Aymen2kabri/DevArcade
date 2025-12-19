import React from 'react';
import { Construction, ArrowLeft } from 'lucide-react';

interface PlaceholderGameProps {
  title: string;
  onBack: () => void;
}

const PlaceholderGame: React.FC<PlaceholderGameProps> = ({ title, onBack }) => {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center z-10 relative">
      <div className="absolute top-8 left-8">
        <button 
          onClick={onBack}
          className="flex items-center gap-2 text-slate-400 hover:text-white transition-colors font-mono"
        >
          <ArrowLeft className="w-5 h-5" />
          EXIT GAME
        </button>
      </div>

      <div className="text-center animate-pulse">
        <Construction className="w-24 h-24 text-yellow-500 mx-auto mb-6" />
        <h2 className="text-4xl font-bold text-white arcade-font mb-4">{title}</h2>
        <div className="bg-yellow-500/10 border border-yellow-500/50 p-6 rounded-lg max-w-md mx-auto">
          <p className="text-yellow-400 font-mono mb-2">
            WARNING: FEATURE NOT DEPLOYED
          </p>
          <p className="text-slate-400 font-mono text-sm">
            The developers are currently drinking coffee and fixing merge conflicts.
            Please check back in the next sprint.
          </p>
        </div>
      </div>
    </div>
  );
};

export default PlaceholderGame;
