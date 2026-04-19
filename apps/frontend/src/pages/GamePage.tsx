import { useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useWebSocket } from '../hooks/useWebSocket';
import { useGameState } from '../hooks/useGameState';
import GameTable from '../components/game/GameTable';
import type { Card, ServerMessage } from '../types';

export default function GamePage() {
  const { playerId, token, sessionId, guestNickname } = useAuth();
  const navigate = useNavigate();
  const { isConnected, send, addHandler } = useWebSocket();
  const { gameState, myHand, drawnCard, chatMessages, roundOver, gameOver, error, handleServerMessage, clearError } = useGameState();

  // Authenticate/reconnect when WS connects
  useEffect(() => {
    if (!isConnected) return;
    if (token) {
      send({ type: 'AUTH_CONNECT', payload: { token } });
    } else if (sessionId) {
      send({ type: 'GUEST_CONNECT', payload: { nickname: guestNickname ?? 'Guest', sessionId } });
    }
  }, [isConnected, token, sessionId, guestNickname, send]);

  const handleMessage = useCallback((message: ServerMessage) => {
    handleServerMessage(message);
    if (message.type === 'ROOM_LEFT' || message.type === 'ROOM_JOINED' || message.type === 'ROOM_CREATED') {
      navigate('/lobby');
    }
  }, [handleServerMessage, navigate]);

  useEffect(() => { return addHandler(handleMessage); }, [addHandler, handleMessage]);

  function handleDraw(from: 'deck' | 'discard') {
    send({ type: 'DRAW_CARD', payload: { from } });
  }

  function handlePlayMelds(melds: Card[][]) {
    if (melds.some(meld => meld.length < 3)) return;
    send({ type: 'PLAY_MELD', payload: { melds } });
  }

  function handleAddToMeld(meldId: string, cards: Card[]) {
    send({ type: 'ADD_TO_MELD', payload: { meldId, cards } });
  }

  function handleDiscard(card: Card) {
    send({ type: 'DISCARD', payload: { card } });
  }

  function handleChat(message: string) {
    send({ type: 'CHAT_MESSAGE', payload: { message } });
  }

  function handleLeaveGame() {
    send({ type: 'LEAVE_ROOM', payload: {} });
  }

  if (!gameState) {
    return (
      <div className="min-h-screen bg-gray-900 flex items-center justify-center">
        <div className="text-center">
          <div className="w-16 h-16 border-4 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4" />
          <p className="text-gray-400 mb-4">Waiting for game to start…</p>
          <button onClick={handleLeaveGame} className="btn-secondary text-sm">← Back to Lobby</button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gray-900 flex flex-col p-4 gap-4">
      <GameTable
        gameState={gameState}
        myHand={myHand}
        drawnCard={drawnCard}
        myPlayerId={playerId ?? ''}
        chatMessages={chatMessages}
        error={error}
        roundOver={roundOver}
        gameOver={gameOver}
        onDraw={handleDraw}
        onPlayMelds={handlePlayMelds}
        onAddToMeld={handleAddToMeld}
        onDiscard={handleDiscard}
        onChat={handleChat}
        onLeave={handleLeaveGame}
        onClearError={clearError}
      />
    </div>
  );
}
