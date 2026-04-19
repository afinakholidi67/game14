import { useEffect, useRef, useState } from 'react';
import type { Card, ChatMessage, GameOverPayload, Meld, PublicGameState, RoundOverPayload } from '../../types';
import OtherPlayers from './OtherPlayers';
import DeckArea from './DeckArea';
import MeldArea from './MeldArea';
import PlayerHand from './PlayerHand';
import ChatPanel from './ChatPanel';
import GameInfo from './GameInfo';
import ActiveCard from './ActiveCard';
import {
  captureDropZones,
  detectDropTarget,
  type DropTargetType,
  type DropZonesSnapshot,
} from './dropDetection';

interface DragPreviewState {
  target: DropTargetType;
  canMeld: boolean;
}

interface Props {
  gameState: PublicGameState;
  myHand: Card[];
  drawnCard: Card | null;
  myPlayerId: string;
  chatMessages: ChatMessage[];
  error: string | null;
  roundOver: RoundOverPayload | null;
  gameOver: GameOverPayload | null;
  onDraw: (from: 'deck' | 'discard') => void;
  onPlayMelds: (melds: Card[][]) => void;
  onAddToMeld: (meldId: string, cards: Card[]) => void;
  onDiscard: (card: Card) => void;
  onChat: (message: string) => void;
  onLeave: () => void;
  onClearError: () => void;
}

export default function GameTable({
  gameState,
  myHand,
  drawnCard,
  myPlayerId,
  chatMessages,
  error,
  roundOver,
  gameOver,
  onDraw,
  onPlayMelds,
  onAddToMeld,
  onDiscard,
  onChat,
  onLeave,
  onClearError,
}: Props) {
  const isMyTurn = gameState.currentPlayerId === myPlayerId;
  const myPlayer = gameState.players.find(p => p.id === myPlayerId);
  const myHasOpened = myPlayer?.hasOpened ?? false;
  const [isDragActive, setIsDragActive] = useState(false);
  const [activeCardInvalidDrop, setActiveCardInvalidDrop] = useState(false);
  const [dragPreview, setDragPreview] = useState<DragPreviewState>({ target: 'none', canMeld: false });
  const [activeInsertIndex, setActiveInsertIndex] = useState<number | null>(null);
  const [drawnCardInserted, setDrawnCardInserted] = useState(false);
  const lastDrawnCardId = useRef<string | null>(null);
  const dropZonesRef = useRef<DropZonesSnapshot | null>(null);
  const handCentersRef = useRef<number[] | null>(null);

  useEffect(() => {
    if (!drawnCard) {
      setActiveInsertIndex(null);
      setDrawnCardInserted(false);
      setDragPreview({ target: 'none', canMeld: false });
      lastDrawnCardId.current = null;
      return;
    }
    if (lastDrawnCardId.current !== drawnCard.id) {
      setActiveInsertIndex(null);
      setDrawnCardInserted(false);
      lastDrawnCardId.current = drawnCard.id;
    }
  }, [drawnCard]);

  useEffect(() => {
    if (isDragActive || drawnCardInserted) return;
    setDragPreview({ target: 'none', canMeld: false });
    setActiveInsertIndex(null);
  }, [isDragActive, drawnCardInserted]);

  function captureHandCenters() {
    const handRect = dropZonesRef.current?.handRect;
    if (!handRect) return [];
    return Array.from(document.querySelectorAll<HTMLElement>('[data-hand-card-slot="true"]'))
      .filter(el => !drawnCard || el.dataset.cardId !== drawnCard.id)
      .filter(el => {
        const rect = el.getBoundingClientRect();
        return rect.right >= handRect.left && rect.left <= handRect.right;
      })
      .map(el => {
        const rect = el.getBoundingClientRect();
        return rect.left + rect.width / 2;
      });
  }

  function computeHandInsertIndex(clientX: number) {
    const centers = handCentersRef.current ?? [];
    if (centers.length === 0) return 0;
    if (clientX < centers[0]) return 0;
    for (let i = 1; i < centers.length; i += 1) {
      if (clientX < (centers[i - 1] + centers[i]) / 2) return i;
    }
    return centers.length;
  }

  function handleDragActivityChange(active: boolean) {
    setIsDragActive(active);
    if (active) {
      dropZonesRef.current = captureDropZones();
      handCentersRef.current = captureHandCenters();
      return;
    }
    dropZonesRef.current = null;
    handCentersRef.current = null;
  }

  function handleAddToMeld(meldId: string, cards: Card[]) {
    onAddToMeld(meldId, cards);
  }

  function resolveTableDropTarget(point: { x: number; y: number }) {
    const target = detectDropTarget(point, dropZonesRef.current);
    if (target.type === 'meld') return { type: 'meld' as const, meldId: target.meldId };
    if (target.type === 'table') return { type: 'table' as const };
    return { type: 'none' as const };
  }

  function updateDrawnCardPreview(card: Card, point: { x: number; y: number }) {
    const target = detectDropTarget(point, dropZonesRef.current);
    if (target.type === 'hand') {
      setActiveInsertIndex(computeHandInsertIndex(point.x));
      setDragPreview({ target: 'hand', canMeld: false });
      return;
    }

    setActiveInsertIndex(null);
    if (target.type === 'discard') {
      setDragPreview({ target: 'discard', canMeld: false });
      return;
    }
    if (target.type === 'meld') {
      setDragPreview({ target: 'meld', canMeld: false });
      return;
    }
    if (target.type === 'table') {
      setDragPreview({ target: 'table', canMeld: false });
      return;
    }
    setDragPreview({ target: 'none', canMeld: false });
  }

  function handleActiveCardDrop(card: Card, point: { x: number; y: number }) {
    const detected = detectDropTarget(point, dropZonesRef.current);
    if (detected.type === 'hand') {
      setActiveInsertIndex(computeHandInsertIndex(point.x));
      setDrawnCardInserted(true);
      setDragPreview({ target: 'none', canMeld: false });
      return true;
    }
    if (detected.type === 'discard') {
      setDrawnCardInserted(false);
      setActiveInsertIndex(null);
      setDragPreview({ target: 'none', canMeld: false });
      onDiscard(card);
      return true;
    }

    const target = resolveTableDropTarget(point);
    if (target.type === 'meld') {
      setDrawnCardInserted(false);
      setActiveInsertIndex(null);
      setDragPreview({ target: 'none', canMeld: false });
      handleAddToMeld(target.meldId!, [card]);
      return true;
    }
    if (target.type === 'table') {
      setDragPreview({ target: 'none', canMeld: false });
      setActiveCardInvalidDrop(true);
      window.setTimeout(() => setActiveCardInvalidDrop(false), 280);
      return true;
    }
    setDragPreview({ target: 'none', canMeld: false });
    setActiveCardInvalidDrop(true);
    window.setTimeout(() => setActiveCardInvalidDrop(false), 280);
    return false;
  }

  const formatDelta = (delta: number) => (delta >= 0 ? `+${delta}` : `${delta}`);

  return (
    <div className="flex gap-4 h-full">
      {/* Main game area */}
      <div className="flex-1 flex flex-col gap-4 min-w-0">
        {/* Game info bar */}
        <div className="bg-gray-800/80 rounded-xl border border-gray-700 px-4 py-2">
          <GameInfo gameState={gameState} myPlayerId={myPlayerId} myHasOpened={myHasOpened} />
        </div>

        {/* Notifications */}
        {error && (
          <div className="bg-red-900/50 border border-red-500 text-red-300 px-4 py-2 rounded-xl text-sm flex items-center justify-between">
            <span>⚠️ {error}</span>
            <button onClick={onClearError} className="text-red-400 hover:text-red-300 ml-3">✕</button>
          </div>
        )}

        {roundOver && (
          <div className="bg-blue-900/40 border border-blue-500 text-blue-200 px-4 py-3 rounded-xl">
            <p className="font-semibold text-sm">
              Round {roundOver.roundNumber} complete — {roundOver.winner}
              {roundOver.isFullHandWin ? ' (full-hand finish: -40)' : ' (win bonus: -20)'}
            </p>
            <div className="mt-2 text-xs space-y-1">
              {roundOver.breakdown.map(entry => (
                <div key={entry.playerId} className="flex items-center justify-between">
                  <span>{entry.nickname}</span>
                  <span className={entry.delta <= 0 ? 'text-green-300' : 'text-red-300'}>
                    {formatDelta(entry.delta)} (total: {entry.totalScore})
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}

        {gameOver && (
          <div className="bg-green-900/50 border border-green-500 text-green-300 px-4 py-4 rounded-xl text-center">
            <div className="text-2xl mb-2">🏆</div>
            <p className="font-bold text-lg">
              {gameOver.winners.length > 1
                ? `Winners: ${gameOver.winners.join(', ')}`
                : `${gameOver.winners[0] ?? 'Winner'} wins!`}
            </p>
            <div className="text-sm mt-2 text-green-400 space-y-1">
              {gameOver.ranking.map((entry, index) => (
                <div key={entry.playerId}>
                  {index + 1}. {entry.nickname}: {entry.score}
                  {entry.isWinner ? ' 🏆' : ''}
                </div>
              ))}
            </div>
            <button onClick={onLeave} className="btn-primary mt-3 text-sm">Back to Lobby</button>
          </div>
        )}

        {/* Other players */}
        <OtherPlayers players={gameState.players} myPlayerId={myPlayerId} currentPlayerId={gameState.currentPlayerId} />

        {/* Deck + Discard */}
        <div className="flex items-start gap-6">
          <DeckArea
            deckCount={gameState.deck.remaining}
            discardPile={gameState.discardPile}
            isMyTurn={isMyTurn}
            phase={gameState.phase}
            mustDrawFromDeck={gameState.mustDrawFromDeck}
            hasDrawnCard={Boolean(drawnCard)}
            discardDropActive={dragPreview.target === 'discard'}
            onDraw={onDraw}
          />
          {drawnCard && !drawnCardInserted && (
            <div className="flex flex-col items-center">
              <div className="text-xs text-blue-200 mb-1 uppercase tracking-wide">Insert drawn card</div>
              <ActiveCard
                card={drawnCard}
                canAct={isMyTurn && gameState.phase === 'play'}
                invalidDrop={activeCardInvalidDrop}
                onDragMove={updateDrawnCardPreview}
                onDrop={handleActiveCardDrop}
                onDragActivityChange={handleDragActivityChange}
              />
              <p className="text-xs text-gray-500 mt-1">Drag to hand, table, or discard pile</p>
            </div>
          )}
        </div>

        {/* Meld area */}
        <MeldArea
          melds={gameState.melds as Meld[]}
          hasOpened={myHasOpened}
          isMyTurn={isMyTurn}
          phase={gameState.phase}
          isDragActive={isDragActive}
          dropPreviewTarget={dragPreview.target}
          showGhostMeld={dragPreview.target === 'table' && dragPreview.canMeld}
        />

        {/* Player hand */}
        <PlayerHand
          hand={myHand}
          activeDrawnCard={drawnCard}
          activeInsertIndex={activeInsertIndex}
          drawnCardInserted={drawnCardInserted}
          isMyTurn={isMyTurn}
          phase={gameState.phase}
          hasOpened={myHasOpened}
          onDiscard={onDiscard}
          onPlayMelds={onPlayMelds}
          onAddToMeld={handleAddToMeld}
          onActiveInsertIndexChange={setActiveInsertIndex}
          onDragActivityChange={handleDragActivityChange}
          onDragPreviewChange={setDragPreview}
        />
      </div>

      {/* Right sidebar: Chat */}
      <div className="w-64 shrink-0 flex flex-col gap-3">
        <button onClick={onLeave} className="btn-secondary text-sm">
          ← Leave Game
        </button>
        <ChatPanel messages={chatMessages} myPlayerId={myPlayerId} onSend={onChat} />

        {/* Scores */}
        <div className="bg-gray-800 rounded-xl border border-gray-700 p-3">
          <h4 className="text-xs font-medium text-gray-500 mb-2 uppercase tracking-wide">
            Scoreboard · Round {gameState.roundNumber}/{gameState.totalRounds}
          </h4>
          {gameState.players.map(p => (
            <div key={p.id} className="flex items-center justify-between py-1">
              <div className="flex items-center gap-1">
                <span className={`w-2 h-2 rounded-full ${p.isConnected ? 'bg-green-400' : 'bg-red-400'}`} />
                <span className={`text-sm ${p.id === myPlayerId ? 'text-blue-300 font-medium' : 'text-gray-300'}`}>
                  {p.nickname}{p.isGuest ? ' 👻' : ''}
                </span>
              </div>
              <div className="flex items-center gap-2 text-xs text-gray-500">
                {p.hasOpened && <span className="text-green-400">✓</span>}
                <span>{p.handCount}🃏</span>
                <span className="text-gray-300 font-medium">{p.score}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
