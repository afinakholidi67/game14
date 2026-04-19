import type { GameState, Player } from '../types.js';
import { updateUserStats } from '../auth.js';
import { TOTAL_ROUNDS, calculateRoundScores, createGame } from '../gameEngine.js';
import { deleteRoom, getRoom, setRoomStatus, updateRoomGameState } from '../roomManager.js';
import { broadcastToRoom, sanitizeGameState, sendToPlayer } from './shared.js';

function getScoreMap(players: Player[]): Record<string, number> {
  const scores: Record<string, number> = {};
  for (const player of players) {
    scores[player.id] = player.score;
  }
  return scores;
}

function getFinalRanking(players: Player[]) {
  const sorted = [...players].sort((a, b) => a.score - b.score || a.nickname.localeCompare(b.nickname));
  const winningScore = sorted[0]?.score;
  return sorted.map(player => ({
    playerId: player.id,
    nickname: player.nickname,
    score: player.score,
    isWinner: player.score === winningScore,
  }));
}

export async function handleRoundOver(
  roomId: string,
  state: GameState,
  winnerId: string,
  isFullHandWin: boolean,
): Promise<void> {
  const room = getRoom(roomId);
  if (!room) return;

  const { players: scoredPlayers, breakdown } = calculateRoundScores(state.players, winnerId, isFullHandWin);
  const winner = scoredPlayers.find(player => player.id === winnerId);
  const roundResult = {
    roundNumber: state.roundNumber,
    winnerId,
    winnerNickname: winner?.nickname ?? winnerId,
    isFullHandWin,
    breakdown,
  };

  const scoredState: GameState = {
    ...state,
    players: scoredPlayers,
    roundHistory: [...state.roundHistory, roundResult],
    turnOpenedPlayerId: null,
  };
  updateRoomGameState(roomId, scoredState);

  const scores = getScoreMap(scoredPlayers);
  broadcastToRoom(roomId, {
    type: 'ROUND_OVER',
    payload: {
      roundNumber: state.roundNumber,
      winnerId,
      winner: winner?.nickname ?? winnerId,
      isFullHandWin,
      breakdown,
      scores,
    },
  });

  if (state.roundNumber >= state.totalRounds) {
    setRoomStatus(roomId, 'finished');
    const ranking = getFinalRanking(scoredPlayers);
    const winnerIds = ranking.filter(entry => entry.isWinner).map(entry => entry.playerId);
    const winners = ranking.filter(entry => entry.isWinner).map(entry => entry.nickname);

    for (const player of scoredPlayers) {
      if (!player.isGuest) {
        await updateUserStats(player.id, winnerIds.includes(player.id));
      }
    }

    broadcastToRoom(roomId, {
      type: 'GAME_OVER',
      payload: {
        winners,
        winnerIds,
        ranking,
        scores,
      },
    });

    setTimeout(() => deleteRoom(roomId), 60_000);
    return;
  }

  const nextRoundState = createGame(
    scoredPlayers.map(player => player.id),
    room.hasJokers,
    {
      roundNumber: state.roundNumber + 1,
      totalRounds: TOTAL_ROUNDS,
      existingPlayers: scoredPlayers.map(player => ({
        id: player.id,
        nickname: player.nickname,
        isGuest: player.isGuest,
        isReady: player.isReady,
        isConnected: player.isConnected,
        score: player.score,
      })),
      roundHistory: scoredState.roundHistory,
    },
  );

  updateRoomGameState(roomId, nextRoundState);
  for (const player of nextRoundState.players) {
    sendToPlayer(player.id, {
      type: 'GAME_STARTED',
      payload: {
        gameState: sanitizeGameState(nextRoundState),
        yourHand: player.hand,
        drawnCard: null,
      },
    });
  }
}
