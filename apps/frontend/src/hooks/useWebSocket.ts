import { useCallback, useEffect, useRef, useState } from 'react';
import type { ClientMessage, ServerMessage } from '../types';

const WS_URL =
  normalizeWsUrl(
    import.meta.env.VITE_WS_URL
      ?? `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.hostname}:3002`,
  );

type Handler = (message: ServerMessage) => void;

function normalizeWsUrl(url: string): string {
  if (url.startsWith('http://')) return url.replace(/^http:\/\//, 'ws://');
  if (url.startsWith('https://')) return url.replace(/^https:\/\//, 'wss://');
  return url;
}

export function useWebSocket() {
  const wsRef = useRef<WebSocket | null>(null);
  const handlersRef = useRef<Set<Handler>>(new Set());
  const reconnectTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [isConnected, setIsConnected] = useState(false);
  const retryCount = useRef(0);

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN) return;

    const ws = new WebSocket(WS_URL);
    wsRef.current = ws;

    ws.onopen = () => {
      setIsConnected(true);
      retryCount.current = 0;
      console.log('[WS] Connected');
    };

    ws.onmessage = (event: MessageEvent) => {
      try {
        const message = JSON.parse(event.data as string) as ServerMessage;
        handlersRef.current.forEach(h => h(message));
      } catch (error) {
        console.error('[WS] Failed to parse message', error);
      }
    };

    ws.onclose = () => {
      setIsConnected(false);
      wsRef.current = null;
      // Exponential back-off (max 30 s)
      const delay = Math.min(1000 * 2 ** retryCount.current, 30_000);
      retryCount.current++;
      console.log(`[WS] Disconnected — reconnecting in ${delay}ms`);
      reconnectTimer.current = setTimeout(connect, delay);
    };

    ws.onerror = (e) => console.error('[WS] Error:', e);
  }, []);

  useEffect(() => {
    connect();
    return () => {
      if (reconnectTimer.current) clearTimeout(reconnectTimer.current);
      wsRef.current?.close();
    };
  }, [connect]);

  const send = useCallback((message: ClientMessage) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(message));
    }
  }, []);

  const addHandler = useCallback((handler: Handler): (() => void) => {
    handlersRef.current.add(handler);
    return () => { handlersRef.current.delete(handler); };
  }, []);

  return { isConnected, send, addHandler };
}
