import { useState } from 'react';

interface Props {
  onClose: () => void;
  onCreate: (options: { maxPlayers: number; isPublic: boolean; hasJokers: boolean }) => void;
}

export default function CreateRoomModal({ onClose, onCreate }: Props) {
  const [maxPlayers, setMaxPlayers] = useState(4);
  const [isPublic, setIsPublic] = useState(true);
  const [hasJokers, setHasJokers] = useState(false);

  function handleCreate() {
    onCreate({ maxPlayers, isPublic, hasJokers });
    onClose();
  }

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-gray-800 rounded-2xl border border-gray-700 p-6 w-full max-w-sm shadow-2xl animate-slide-up">
        <h2 className="text-xl font-bold text-white mb-5">Create Room</h2>

        <div className="space-y-4">
          <div>
            <label className="block text-sm text-gray-400 mb-2">Max Players: {maxPlayers}</label>
            <input
              type="range" min={2} max={6} value={maxPlayers}
              onChange={e => setMaxPlayers(Number(e.target.value))}
              className="w-full accent-blue-500"
            />
            <div className="flex justify-between text-xs text-gray-600 mt-1">
              <span>2</span><span>6</span>
            </div>
          </div>

          <label className="flex items-center gap-3 cursor-pointer">
            <input type="checkbox" checked={isPublic} onChange={e => setIsPublic(e.target.checked)}
              className="w-4 h-4 accent-blue-500" />
            <span className="text-gray-300">Public room (visible in lobby)</span>
          </label>

          <label className="flex items-center gap-3 cursor-pointer">
            <input type="checkbox" checked={hasJokers} onChange={e => setHasJokers(e.target.checked)}
              className="w-4 h-4 accent-blue-500" />
            <span className="text-gray-300">Include Jokers (wild cards)</span>
          </label>
        </div>

        <div className="flex gap-3 mt-6">
          <button onClick={onClose} className="btn-secondary flex-1">Cancel</button>
          <button onClick={handleCreate} className="btn-primary flex-1">Create →</button>
        </div>
      </div>
    </div>
  );
}
