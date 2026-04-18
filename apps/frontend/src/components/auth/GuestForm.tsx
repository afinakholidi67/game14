import { useState } from 'react';

interface Props {
  onConnect: (nickname: string) => void;
  loading: boolean;
}

export default function GuestForm({ onConnect, loading }: Props) {
  const [nickname, setNickname] = useState('');
  const error = nickname.trim().length > 0 && nickname.trim().length < 2 ? 'At least 2 characters' : '';

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (nickname.trim().length >= 2) onConnect(nickname.trim());
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <div>
        <label className="block text-sm text-gray-400 mb-1">Nickname</label>
        <input
          type="text"
          value={nickname}
          onChange={e => setNickname(e.target.value)}
          placeholder="Enter your nickname"
          maxLength={20}
          className="w-full px-3 py-2 bg-gray-900 border border-gray-600 rounded-lg text-white placeholder-gray-500 focus:outline-none focus:border-blue-500"
        />
        {error && <p className="text-red-400 text-xs mt-1">{error}</p>}
      </div>
      <button
        type="submit"
        disabled={loading || nickname.trim().length < 2}
        className="btn-primary w-full"
      >
        {loading ? 'Connecting…' : '🎮 Play as Guest'}
      </button>
      <p className="text-xs text-gray-500 text-center">No account required. Jump straight in!</p>
    </form>
  );
}
