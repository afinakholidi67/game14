import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useWebSocket } from '../hooks/useWebSocket';
import RoomList from '../components/lobby/RoomList';
import CreateRoomModal from '../components/lobby/CreateRoomModal';
import JoinPrivateRoom from '../components/lobby/JoinPrivateRoom';
import type { PublicRoom, ServerMessage } from '../types';

export default function LobbyPage() {
  const { user, isGuest, guestNickname, token, playerId, sessionId, setGuestInfo, logout } = useAuth();
  const navigate = useNavigate();
  const { isConnected, send, addHandler } = useWebSocket();
  const [rooms, setRooms] = useState<PublicRoom[]>([]);
  const [currentRoom, setCurrentRoom] = useState<PublicRoom | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isReady, setIsReady] = useState(false);

  const nickname = user?.nickname ?? guestNickname ?? 'Player';

  // Authenticate on connect
  useEffect(() => {
    if (!isConnected) return;
    if (token) {
      send({ type: 'AUTH_CONNECT', payload: { token } });
    } else if (sessionId) {
      send({ type: 'GUEST_CONNECT', payload: { nickname, sessionId } });
    }
  }, [isConnected, token, sessionId, nickname, send]);

  // Poll public rooms every 5 s
  useEffect(() => {
    if (!isConnected) return;
    send({ type: 'GET_PUBLIC_ROOMS', payload: {} });
    const id = setInterval(() => send({ type: 'GET_PUBLIC_ROOMS', payload: {} }), 5000);
    return () => clearInterval(id);
  }, [isConnected, send]);

  const handleMessage = useCallback((msg: ServerMessage) => {
    switch (msg.type) {
      case 'SESSION_CREATED':
        if (isGuest) {
          setGuestInfo(msg.payload.playerId, msg.payload.nickname, msg.payload.sessionId);
        }
        break;
      case 'PUBLIC_ROOMS': setRooms(msg.payload.rooms); break;
      case 'ROOM_CREATED':
      case 'ROOM_JOINED': setCurrentRoom(msg.payload.room); setError(null); break;
      case 'ROOM_LEFT': setCurrentRoom(null); setIsReady(false); break;
      case 'ROOM_UPDATED': setCurrentRoom(msg.payload.room); break;
      case 'GAME_STARTED': navigate('/game'); break;
      case 'ERROR': setError(msg.payload.message); break;
    }
  }, [isGuest, navigate, setGuestInfo]);

  useEffect(() => { return addHandler(handleMessage); }, [addHandler, handleMessage]);

  function handleCreate(opts: { maxPlayers: number; isPublic: boolean; hasJokers: boolean }) {
    send({ type: 'CREATE_ROOM', payload: opts });
  }

  function handleToggleReady() {
    const next = !isReady;
    setIsReady(next);
    send({ type: 'PLAYER_READY', payload: { ready: next } });
  }

  return (
    <div className="min-h-screen bg-gray-900 flex flex-col">
      {/* Header */}
      <header className="bg-gray-800/80 backdrop-blur border-b border-gray-700 px-6 py-3">
        <div className="max-w-6xl mx-auto flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="text-2xl">🃏</span>
            <h1 className="text-xl font-bold text-white">Game 14</h1>
          </div>
          <div className="flex items-center gap-4">
            <span className={`w-2 h-2 rounded-full ${isConnected ? 'bg-green-400' : 'bg-red-400 animate-pulse'}`} />
            <span className="text-sm text-gray-300">
              {nickname}{isGuest && <span className="text-gray-500 text-xs ml-1">(Guest)</span>}
            </span>
            {user && <span className="text-xs text-gray-500">{user.wins}W/{user.losses}L</span>}
            <button onClick={logout} className="text-sm text-gray-500 hover:text-red-400 transition-colors">
              Logout
            </button>
          </div>
        </div>
      </header>

      <div className="flex-1 max-w-6xl mx-auto w-full px-6 py-6 flex gap-6">
        {/* Left: room list or waiting room */}
        <div className="flex-1">
          {currentRoom ? (
            <div className="bg-gray-800 rounded-2xl border border-gray-700 p-6">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h2 className="text-xl font-bold text-white">Room #{currentRoom.code}</h2>
                  <p className="text-gray-400 text-sm">Share the code to invite friends</p>
                </div>
                <div className="flex items-center gap-2">
                  <div className="bg-gray-900 rounded-lg px-4 py-2 font-mono text-xl text-white tracking-widest">
                    {currentRoom.code}
                  </div>
                  <button onClick={() => navigator.clipboard.writeText(currentRoom.code)} className="btn-secondary text-sm">
                    📋 Copy
                  </button>
                </div>
              </div>

              {/* Players */}
              <div className="grid grid-cols-2 gap-3 mb-6">
                {currentRoom.players.map(p => (
                  <div key={p.id} className={`bg-gray-900 rounded-xl p-4 flex items-center gap-3 ${p.id === currentRoom.hostId ? 'border border-yellow-600/50' : ''}`}>
                    <div className="w-10 h-10 bg-blue-700 rounded-full flex items-center justify-center text-white font-bold">
                      {p.nickname[0].toUpperCase()}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-medium text-white">{p.nickname}</span>
                        {p.id === currentRoom.hostId && <span className="text-xs text-yellow-400">👑</span>}
                        {p.isGuest && <span className="text-xs text-gray-500">Guest</span>}
                      </div>
                      <span className={`text-xs ${p.isReady ? 'text-green-400' : 'text-gray-500'}`}>
                        {p.isReady ? '✓ Ready' : 'Not ready'}
                      </span>
                    </div>
                  </div>
                ))}
                {Array.from({ length: currentRoom.maxPlayers - currentRoom.players.length }).map((_, i) => (
                  <div key={i} className="bg-gray-900/50 rounded-xl p-4 flex items-center gap-3 border border-dashed border-gray-700">
                    <div className="w-10 h-10 rounded-full bg-gray-800 flex items-center justify-center text-gray-600">?</div>
                    <span className="text-gray-600 text-sm">Waiting…</span>
                  </div>
                ))}
              </div>

              <div className="flex items-center gap-3 flex-wrap">
                <button onClick={handleToggleReady} className={isReady ? 'btn-danger' : 'btn-success'}>
                  {isReady ? '✕ Not Ready' : '✓ Ready'}
                </button>
                {currentRoom.hostId === playerId && (
                  <button
                    onClick={() => send({ type: 'START_GAME', payload: {} })}
                    disabled={!currentRoom.players.every(p => p.isReady) || currentRoom.players.length < 2}
                    className="btn-primary"
                  >
                    ▶ Start Game
                  </button>
                )}
                <button onClick={() => send({ type: 'LEAVE_ROOM', payload: {} })} className="btn-secondary">
                  ← Leave
                </button>
                <span className="text-xs text-gray-500 ml-auto">
                  {currentRoom.players.filter(p => p.isReady).length}/{currentRoom.players.length} ready
                </span>
              </div>

              {currentRoom.players.length < 2 && (
                <p className="text-yellow-400 text-sm mt-3">⚠️ Need at least 2 players to start</p>
              )}
            </div>
          ) : (
            <div>
              <div className="flex items-center justify-between mb-4">
                <h2 className="text-xl font-bold text-white">Public Rooms</h2>
                <div className="flex items-center gap-3">
                  <JoinPrivateRoom onJoin={code => send({ type: 'JOIN_ROOM', payload: { code } })} />
                  <button onClick={() => setShowCreate(true)} className="btn-primary">+ Create Room</button>
                </div>
              </div>

              {error && (
                <div className="bg-red-900/50 border border-red-500 text-red-300 px-4 py-3 rounded-lg text-sm mb-4">
                  {error}
                  <button onClick={() => setError(null)} className="ml-2 text-red-400">×</button>
                </div>
              )}

              <RoomList rooms={rooms} onJoin={id => send({ type: 'JOIN_ROOM', payload: { roomId: id } })} myPlayerId={playerId ?? ''} />
            </div>
          )}
        </div>

        {/* Right: How to play */}
        <div className="w-72 shrink-0">
          <div className="bg-gray-800 rounded-2xl border border-gray-700 p-5 sticky top-6">
            <h3 className="font-bold text-white mb-4">📖 How to Play</h3>
            <div className="space-y-3 text-sm text-gray-400">
              <div><div className="text-white font-medium mb-1">Objective</div><p>Empty your hand by playing melds.</p></div>
              <div><div className="text-white font-medium mb-1">Opening</div><p>First melds must total <strong className="text-yellow-400">≥51 points</strong>.</p></div>
              <div>
                <div className="text-white font-medium mb-1">Melds</div>
                <p><strong className="text-purple-400">Set:</strong> 3–4 same value, different suits</p>
                <p className="mt-1"><strong className="text-orange-400">Sequence:</strong> 3+ same suit consecutive</p>
              </div>
              <div><div className="text-white font-medium mb-1">Values</div><p>A=1 or 10 · 2–10=face · J/Q/K=10</p></div>
              <div>
                <div className="text-white font-medium mb-1">Turn</div>
                <ol className="list-decimal list-inside space-y-1">
                  <li>Draw from deck or discard</li>
                  <li>Play melds or add to existing</li>
                  <li>Discard one card</li>
                </ol>
              </div>
            </div>
          </div>
        </div>
      </div>

      {showCreate && <CreateRoomModal onClose={() => setShowCreate(false)} onCreate={handleCreate} />}
    </div>
  );
}
