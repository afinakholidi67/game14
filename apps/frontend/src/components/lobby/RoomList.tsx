import type { PublicRoom } from '../../types';

interface Props {
  rooms: PublicRoom[];
  onJoin: (roomId: string) => void;
  myPlayerId: string;
}

export default function RoomList({ rooms, onJoin, myPlayerId }: Props) {
  if (rooms.length === 0) {
    return (
      <div className="bg-gray-800 rounded-2xl border border-gray-700 p-12 text-center">
        <div className="text-4xl mb-3">🃏</div>
        <p className="text-gray-400 font-medium">No public rooms right now</p>
        <p className="text-gray-600 text-sm mt-1">Create one to start playing!</p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {rooms.map(room => {
        const isMember = room.players.some(p => p.id === myPlayerId);
        const isFull = room.players.length >= room.maxPlayers;
        return (
          <div key={room.id} className="bg-gray-800 rounded-xl border border-gray-700 p-4 flex items-center gap-4">
            <div className="flex-1">
              <div className="flex items-center gap-2 mb-1">
                <span className="font-semibold text-white">Room #{room.code}</span>
                {room.hasJokers && <span className="text-xs bg-purple-900 text-purple-300 px-2 py-0.5 rounded-full">Jokers</span>}
              </div>
              <div className="text-sm text-gray-400 flex items-center gap-3">
                <span>
                  {room.players.map(p => p.nickname).join(', ')}
                </span>
                <span className="text-gray-600">•</span>
                <span className={isFull ? 'text-red-400' : 'text-green-400'}>
                  {room.players.length}/{room.maxPlayers} players
                </span>
              </div>
            </div>
            <button
              onClick={() => onJoin(room.id)}
              disabled={isFull || isMember}
              className="btn-primary text-sm"
            >
              {isMember ? 'In Room' : isFull ? 'Full' : 'Join →'}
            </button>
          </div>
        );
      })}
    </div>
  );
}
