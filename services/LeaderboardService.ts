import { GameId, LeaderboardEntry, AvatarType } from '../types';

const STORAGE_KEY = 'DEV_ARCADE_LEADERBOARD';

class LeaderboardService {
  getScores(gameId: GameId): LeaderboardEntry[] {
    try {
      const stored = localStorage.getItem(`${STORAGE_KEY}_${gameId}`);
      if (stored) {
        return JSON.parse(stored);
      }
    } catch (e) {
      console.warn('Failed to load leaderboard', e);
    }
    return [];
  }

  isNewRecord(gameId: GameId, score: number): boolean {
    const scores = this.getScores(gameId);
    // If empty, any score > 0 is a record. 
    // If not empty but < 5 entries, it's a record.
    // Otherwise, must beat the lowest.
    if (scores.length < 5) return score > 0;
    return score > scores[scores.length - 1].score;
  }

  addScore(gameId: GameId, entry: LeaderboardEntry) {
    const scores = this.getScores(gameId);
    scores.push(entry);
    // Sort descending by score
    scores.sort((a, b) => b.score - a.score);
    // Keep top 5
    const top5 = scores.slice(0, 5);
    
    try {
      localStorage.setItem(`${STORAGE_KEY}_${gameId}`, JSON.stringify(top5));
    } catch (e) {
      console.warn('Failed to save leaderboard', e);
    }
  }
}

export const leaderboardService = new LeaderboardService();
