import { useState } from 'react';

interface Props { onJoin: (code: string) => void }

export default function JoinPrivateRoom({ onJoin }: Props) {
  const [code, setCode] = useState('');
  const [show, setShow] = useState(false);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = code.trim().toUpperCase();
    if (trimmed.length === 6) {
      onJoin(trimmed);
      setCode('');
      setShow(false);
    }
  }

  if (!show) {
    return (
      <button onClick={() => setShow(true)} className="btn-secondary text-sm">
        🔒 Join Private
      </button>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex gap-2">
      <input
        type="text"
        value={code}
        onChange={e => setCode(e.target.value.toUpperCase())}
        placeholder="ROOM CODE"
        maxLength={6}
        className="px-3 py-2 bg-gray-900 border border-gray-600 rounded-lg text-white placeholder-gray-500 font-mono tracking-widest uppercase text-sm w-32 focus:outline-none focus:border-blue-500"
        autoFocus
      />
      <button type="submit" disabled={code.trim().length !== 6} className="btn-primary text-sm">Join</button>
      <button type="button" onClick={() => setShow(false)} className="btn-secondary text-sm">✕</button>
    </form>
  );
}
