import { useEffect, useRef, useState } from 'react';
import type { ChatMessage } from '../../types';

interface Props {
  messages: ChatMessage[];
  myPlayerId: string;
  onSend: (message: string) => void;
}

export default function ChatPanel({ messages, myPlayerId, onSend }: Props) {
  const [text, setText] = useState('');
  const [collapsed, setCollapsed] = useState(false);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages]);

  function handleSend(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = text.trim();
    if (trimmed) {
      onSend(trimmed);
      setText('');
    }
  }

  return (
    <div className={`bg-gray-800 border border-gray-700 rounded-2xl flex flex-col transition-all ${collapsed ? 'h-12' : 'h-80'}`}>
      <button
        onClick={() => setCollapsed(c => !c)}
        className="flex items-center justify-between px-4 py-3 text-sm font-medium text-gray-300 hover:text-white"
      >
        <span>💬 Chat</span>
        <span>{collapsed ? '▲' : '▼'}</span>
      </button>

      {!collapsed && (
        <>
          <div className="flex-1 overflow-y-auto px-3 py-2 space-y-1 text-sm">
            {messages.length === 0 && (
              <p className="text-gray-600 text-center py-4">No messages yet</p>
            )}
            {messages.map((msg, i) => (
              <div key={i} className={`flex gap-2 ${msg.playerId === myPlayerId ? 'justify-end' : ''}`}>
                {msg.playerId !== myPlayerId && (
                  <span className="text-blue-400 font-medium shrink-0">{msg.nickname}:</span>
                )}
                <span className={`rounded-lg px-2 py-0.5 max-w-48 break-words ${
                  msg.playerId === myPlayerId
                    ? 'bg-blue-700 text-white'
                    : 'bg-gray-700 text-gray-200'
                }`}>
                  {msg.message}
                </span>
              </div>
            ))}
            <div ref={bottomRef} />
          </div>

          <form onSubmit={handleSend} className="flex w-full min-w-0 gap-2 p-3 border-t border-gray-700">
            <input
              type="text"
              value={text}
              onChange={e => setText(e.target.value)}
              placeholder="Say something…"
              maxLength={200}
              className="flex-1 min-w-0 px-3 py-1.5 bg-gray-900 border border-gray-600 rounded-lg text-white placeholder-gray-500 text-sm focus:outline-none focus:border-blue-500"
            />
            <button type="submit" disabled={!text.trim()} className="btn-primary shrink-0 whitespace-nowrap text-sm py-1.5 px-2 sm:px-3">
              Send
            </button>
          </form>
        </>
      )}
    </div>
  );
}
