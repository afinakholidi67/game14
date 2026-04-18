import { useReducer, useCallback } from 'react';
import type { Card, ChatMessage, PublicGameState, ServerMessage } from '../types';

interface GameStateSlice {
  gameState: PublicGameState | null;
  myHand: Card[];
  drawnCard: Card | null;
  chatMessages: ChatMessage[];
  gameOver: { winner: string; scores: Record<string, number> } | null;
  error: string | null;
}

type Action =
  | { type: 'GAME_STARTED'; gameState: PublicGameState; yourHand: Card[]; drawnCard: Card | null }
  | { type: 'GAME_STATE_UPDATE'; gameState: PublicGameState }
  | { type: 'YOUR_HAND'; hand: Card[]; drawnCard: Card | null }
  | { type: 'GAME_OVER'; winner: string; scores: Record<string, number> }
  | { type: 'CHAT'; msg: ChatMessage }
  | { type: 'ERROR'; message: string }
  | { type: 'CLEAR_ERROR' }
  | { type: 'CLEAR_GAME_OVER' }
  | { type: 'RESET' };

function reducer(state: GameStateSlice, action: Action): GameStateSlice {
  switch (action.type) {
    case 'GAME_STARTED':
      return {
        ...state,
        gameState: action.gameState,
        myHand: action.yourHand,
        drawnCard: action.drawnCard,
        gameOver: null,
        error: null,
      };
    case 'GAME_STATE_UPDATE':
      return { ...state, gameState: action.gameState };
    case 'YOUR_HAND':
      return { ...state, myHand: action.hand, drawnCard: action.drawnCard };
    case 'GAME_OVER':
      return { ...state, gameOver: { winner: action.winner, scores: action.scores } };
    case 'CHAT':
      return { ...state, chatMessages: [...state.chatMessages, action.msg] };
    case 'ERROR':
      return { ...state, error: action.message };
    case 'CLEAR_ERROR':
      return { ...state, error: null };
    case 'CLEAR_GAME_OVER':
      return { ...state, gameOver: null };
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
      case 'MOVE_RESULT':
        if (!message.payload.success && message.payload.error) {
          dispatch({ type: 'ERROR', message: message.payload.error });
        }
        break;
      case 'GAME_OVER':
        dispatch({ type: 'GAME_OVER', winner: message.payload.winner, scores: message.payload.scores });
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
    clearGameOver: () => dispatch({ type: 'CLEAR_GAME_OVER' }),
    resetGame: () => dispatch({ type: 'RESET' }),
  };
}
