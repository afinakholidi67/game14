import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useWebSocket } from '../hooks/useWebSocket';
import GuestForm from '../components/auth/GuestForm';
import LoginForm from '../components/auth/LoginForm';
import RegisterForm from '../components/auth/RegisterForm';
import type { ServerMessage } from '../types';

type Tab = 'guest' | 'login' | 'register';

export default function LandingPage() {
  const { setGuestInfo } = useAuth();
  const navigate = useNavigate();
  const { isConnected, send, addHandler } = useWebSocket();
  const [tab, setTab] = useState<Tab>('guest');
  const [guestLoading, setGuestLoading] = useState(false);

  // Try to restore guest session on reconnect
  useEffect(() => {
    if (!isConnected) return;
    const sessionId = localStorage.getItem('session_id');
    if (sessionId) {
      send({ type: 'RECONNECT', payload: { sessionId } });
    }
  }, [isConnected, send]);

  const handleMessage = useCallback((message: ServerMessage) => {
    if (message.type === 'SESSION_CREATED') {
      const { sessionId, playerId, nickname } = message.payload;
      setGuestInfo(playerId, nickname, sessionId);
      setGuestLoading(false);
      navigate('/lobby');
    }
    if (message.type === 'ERROR') setGuestLoading(false);
  }, [setGuestInfo, navigate]);

  useEffect(() => { return addHandler(handleMessage); }, [addHandler, handleMessage]);

  function handleGuestConnect(nickname: string) {
    if (!isConnected) return;
    setGuestLoading(true);
    const existingSession = localStorage.getItem('session_id');
    send({ type: 'GUEST_CONNECT', payload: { nickname, sessionId: existingSession ?? undefined } });
  }

  return (
    <div className="min-h-screen bg-gray-900 flex items-center justify-center p-4">
      {/* Background blobs */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <div className="absolute top-1/4 left-1/4 w-96 h-96 bg-blue-900/20 rounded-full blur-3xl" />
        <div className="absolute bottom-1/4 right-1/4 w-96 h-96 bg-purple-900/20 rounded-full blur-3xl" />
      </div>

      <div className="relative w-full max-w-md">
        {/* Logo */}
        <div className="text-center mb-8">
          <div className="text-7xl mb-3">🃏</div>
          <h1 className="text-5xl font-bold text-white mb-2">Game 14</h1>
          <p className="text-gray-400 text-lg">The Lebanese Rummy Card Game</p>
          <div className="flex items-center justify-center gap-2 mt-3">
            <span className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-400' : 'bg-red-400 animate-pulse'}`} />
            <span className="text-xs text-gray-500">
              {isConnected ? 'Server connected' : 'Connecting…'}
            </span>
          </div>
        </div>

        {/* Auth card */}
        <div className="bg-gray-800/80 backdrop-blur rounded-2xl border border-gray-700 p-6 shadow-2xl">
          <div className="flex rounded-lg bg-gray-900 p-1 mb-6">
            {(['guest', 'login', 'register'] as Tab[]).map(t => (
              <button
                key={t}
                onClick={() => setTab(t)}
                className={`flex-1 py-2 px-3 rounded-md text-sm font-medium transition-all ${
                  tab === t ? 'bg-blue-600 text-white shadow-sm' : 'text-gray-400 hover:text-white'
                }`}
              >
                {t === 'guest' ? '🎮 Guest' : t === 'login' ? '🔑 Login' : '📝 Register'}
              </button>
            ))}
          </div>
          {tab === 'guest' && <GuestForm onConnect={handleGuestConnect} loading={guestLoading || !isConnected} />}
          {tab === 'login' && <LoginForm onSwitch={() => setTab('register')} />}
          {tab === 'register' && <RegisterForm onSwitch={() => setTab('login')} />}
        </div>

        {/* Quick stats */}
        <div className="mt-6 grid grid-cols-3 gap-3 text-center">
          {[
            { icon: '👥', label: '2–6 Players' },
            { icon: '🎯', label: '51 pts to Open' },
            { icon: '🏆', label: 'Empty Hand Wins' },
          ].map(item => (
            <div key={item.label} className="bg-gray-800/50 rounded-xl p-3">
              <div className="text-2xl mb-1">{item.icon}</div>
              <div className="text-xs text-gray-400">{item.label}</div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
