import { useReducer, useCallback } from 'react';
import type { Card, ChatMessage, GameOverPayload, PublicGameState, RoundOverPayload, ServerMessage } from '../types';

interface GameStateSlice {
  gameState: PublicGameState | null;
  myHand: Card[];
  drawnCard: Card | null;
  chatMessages: ChatMessage[];
  roundOver: RoundOverPayload | null;
  gameOver: GameOverPayload | null;
  error: string | null;
}

type Action =
  | { type: 'GAME_STARTED'; gameState: PublicGameState; yourHand: Card[]; drawnCard: Card | null }
  | { type: 'GAME_STATE_UPDATE'; gameState: PublicGameState }
  | { type: 'YOUR_HAND'; hand: Card[]; drawnCard: Card | null }
  | { type: 'ROUND_OVER'; payload: RoundOverPayload }
  | { type: 'GAME_OVER'; payload: GameOverPayload }
  | { type: 'CHAT'; msg: ChatMessage }
  | { type: 'ERROR'; message: string }
  | { type: 'CLEAR_ERROR' }
  | { type: 'RESET' };

function reducer(state: GameStateSlice, action: Action): GameStateSlice {
  switch (action.type) {
    case 'GAME_STARTED':
      return {
        ...state,
        gameState: action.gameState,
        myHand: action.yourHand,
        drawnCard: action.drawnCard,
        roundOver: null,
        gameOver: null,
        error: null,
      };
    case 'GAME_STATE_UPDATE':
      return { ...state, gameState: action.gameState };
    case 'YOUR_HAND':
      return { ...state, myHand: action.hand, drawnCard: action.drawnCard };
    case 'GAME_OVER':
      return { ...state, gameOver: action.payload };
    case 'ROUND_OVER':
      return { ...state, roundOver: action.payload };
    case 'CHAT':
      return { ...state, chatMessages: [...state.chatMessages, action.msg] };
    case 'ERROR':
      return { ...state, error: action.message };
    case 'CLEAR_ERROR':
      return { ...state, error: null };
    case 'RESET':
      return initial;
    default:
      return state;
  }
}

const initial: GameStateSlice = {
  gameState: null,
  myHand: [],
  drawnCard: null,
  chatMessages: [],
  roundOver: null,
  gameOver: null,
  error: null,
};

export function useGameState() {
  const [state, dispatch] = useReducer(reducer, initial);

  const handleServerMessage = useCallback((message: ServerMessage) => {
    switch (message.type) {
      case 'GAME_STARTED':
        dispatch({
          type: 'GAME_STARTED',
          gameState: message.payload.gameState,
          yourHand: message.payload.yourHand,
          drawnCard: message.payload.drawnCard,
        });
        break;
      case 'GAME_STATE_UPDATE':
        dispatch({ type: 'GAME_STATE_UPDATE', gameState: message.payload.gameState });
        break;
      case 'YOUR_HAND':
        dispatch({ type: 'YOUR_HAND', hand: message.payload.hand, drawnCard: message.payload.drawnCard });
        break;
      case 'GAME_OVER':
        dispatch({ type: 'GAME_OVER', payload: message.payload });
        break;
      case 'ROUND_OVER':
        dispatch({ type: 'ROUND_OVER', payload: message.payload });
        break;
      case 'CHAT_MESSAGE':
        dispatch({ type: 'CHAT', msg: message.payload });
        break;
      case 'ERROR':
        dispatch({ type: 'ERROR', message: message.payload.message });
        break;
    }
  }, []);

  return {
    ...state,
    handleServerMessage,
    clearError: () => dispatch({ type: 'CLEAR_ERROR' }),
    resetGame: () => dispatch({ type: 'RESET' }),
  };
}
