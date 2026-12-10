import { apiRequest } from '../api';
import type { RosterMember } from '../rosters/roster';
import type { simulateBattle } from './battle';

export type Replay = ReturnType<typeof simulateBattle>;
export type BattlePlayer = {
  displayName: string | null;
  avatarUrl: string | null;
  members: RosterMember[];
};
export type MultiplayerMatch = {
  attacker: BattlePlayer;
  defender: BattlePlayer;
  replay: Replay;
  attackerCoins: number;
  defenderCoins: number;
  rematchAt: string | null;
};

export type DefenseSummary = {
  members: RosterMember[];
  since: string | null;
  coinsEarned: number;
};

export type LeaderboardEntry = {
  rank: number;
  displayName: string;
  wins: number;
  raidWins?: number;
  randomWins?: number;
  you: boolean;
};

export type Leaderboard = {
  leaders: LeaderboardEntry[];
  standing: LeaderboardEntry | null;
};

export function getLeaderboard(token: string) {
  return apiRequest<Leaderboard>('/battles/leaderboard', token);
}

export function getDefenseSummary(token: string) {
  return apiRequest<DefenseSummary>('/battles/defense', token);
}

export function playMultiplayerBattle(token: string, requestId: string, rosterId: string, friendCode?: string) {
  return apiRequest<MultiplayerMatch>('/battles', token, { requestId, rosterId, friendCode });
}
