import type { PublicGameState } from '../../types';

interface Props {
  gameState: PublicGameState;
  myPlayerId: string;
  myHasOpened: boolean;
}

export default function GameInfo({ gameState, myPlayerId, myHasOpened }: Props) {
  const myPlayer = gameState.players.find(p => p.id === myPlayerId);
  const currentPlayer = gameState.players.find(p => p.id === gameState.currentPlayerId);
  const isMyTurn = gameState.currentPlayerId === myPlayerId;

  return (
    <div className="flex items-center gap-4 text-sm flex-wrap">
      <div className="flex items-center gap-2">
        <span className="text-gray-500">Round {gameState.roundNumber}/{gameState.totalRounds}</span>
        <span className="text-gray-600">·</span>
        <span className="text-gray-500">Turn {gameState.turnNumber}</span>
        <span className="text-gray-600">·</span>
        <span className={`font-medium ${isMyTurn ? 'text-yellow-400' : 'text-gray-300'}`}>
          {isMyTurn ? '⭐ Your turn' : `${currentPlayer?.nickname ?? '?'}'s turn`}
        </span>
      </div>

      <div className="flex items-center gap-2">
        <span className={`px-2 py-0.5 rounded-full text-xs font-medium ${
          gameState.phase === 'draw' ? 'bg-blue-900 text-blue-300' :
          gameState.phase === 'play' ? 'bg-purple-900 text-purple-300' :
          'bg-orange-900 text-orange-300'
        }`}>
          {gameState.phase.toUpperCase()}
        </span>
      </div>

      <div className="flex items-center gap-1 text-gray-500">
        <span>🂠</span>
        <span>{gameState.deck.remaining}</span>
      </div>

      {myPlayer && (
        <div className={`ml-auto px-2 py-0.5 rounded-full text-xs font-medium ${
          myHasOpened ? 'bg-green-900 text-green-300' : 'bg-gray-700 text-gray-400'
        }`}>
          {myHasOpened ? '✓ Opened' : '○ Not opened'}
        </div>
      )}
    </div>
  );
}
