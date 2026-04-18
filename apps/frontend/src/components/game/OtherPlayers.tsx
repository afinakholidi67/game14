import type { PlayerPublic } from '../../types';
import CardComponent from './CardComponent';

interface FakeCard { id: string; suit: 'spades'; value: 2; label: '2' }

interface Props {
  players: PlayerPublic[];
  myPlayerId: string;
  currentPlayerId: string;
}

export default function OtherPlayers({ players, myPlayerId, currentPlayerId }: Props) {
  const others = players.filter(p => p.id !== myPlayerId);

  if (others.length === 0) return null;

  return (
    <div className="flex gap-4 justify-center flex-wrap">
      {others.map(player => {
        const isActive = player.id === currentPlayerId;
        const fakeCards: FakeCard[] = Array.from({ length: Math.min(player.handCount, 14) }, (_, i) => ({
          id: `fake-${player.id}-${i}`,
          suit: 'spades',
          value: 2,
          label: '2',
        }));

        return (
          <div
            key={player.id}
            className={[
              'bg-gray-800 rounded-xl p-3 border transition-all',
              isActive ? 'border-yellow-500 shadow-lg shadow-yellow-900/30' : 'border-gray-700',
              !player.isConnected ? 'opacity-50' : '',
            ].join(' ')}
          >
            <div className="flex items-center gap-2 mb-2">
              <div className="w-6 h-6 rounded-full bg-blue-700 flex items-center justify-center text-xs font-bold">
                {player.nickname[0].toUpperCase()}
              </div>
              <span className="text-sm font-medium text-white">{player.nickname}</span>
              {player.isGuest && <span className="text-xs text-gray-600">G</span>}
              {isActive && <span className="text-xs text-yellow-400">●</span>}
              {player.hasOpened && <span className="text-xs text-green-400">✓</span>}
              {!player.isConnected && <span className="text-xs text-red-400">⚠</span>}
            </div>
            <div className="flex gap-0.5 flex-wrap max-w-48">
              {fakeCards.slice(0, 8).map(c => (
                <CardComponent key={c.id} card={c} size="sm" hidden />
              ))}
              {player.handCount > 8 && (
                <div className="w-10 h-14 bg-gray-700 rounded-lg border border-gray-600 flex items-center justify-center text-xs text-gray-500">
                  +{player.handCount - 8}
                </div>
              )}
            </div>
            <div className="text-xs text-gray-600 mt-1">{player.handCount} cards</div>
          </div>
        );
      })}
    </div>
  );
}
