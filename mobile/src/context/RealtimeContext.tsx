import React, { createContext, useContext, useEffect, useRef, useState, useCallback } from 'react';
import { resolveWebSocketUrl } from '../utils/serverConfig';
import { useAuth } from './AuthContext';
import { getMyNotifications } from '../api/endpoints';

export interface RealtimeEvent {
  type: string;
  table?: string;
  action?: string;
  record?: any;
  timestamp?: string;
}

interface RealtimeContextValue {
  isConnected: boolean;
  unreadCount: number;
  refreshUnreadCount: () => Promise<void>;
  subscribe: (table: string, handler: (evt: RealtimeEvent) => void) => () => void;
}

const RealtimeContext = createContext<RealtimeContextValue | undefined>(undefined);

export const RealtimeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { isAuthenticated } = useAuth();
  const [isConnected, setIsConnected] = useState(false);
  const [unreadCount, setUnreadCount] = useState(0);
  const subsRef = useRef<Map<string, Set<(evt: RealtimeEvent) => void>>>(new Map());
  const wsRef = useRef<WebSocket | null>(null);

  const refreshUnreadCount = useCallback(async () => {
    if (!isAuthenticated) {
      setUnreadCount(0);
      return;
    }
    try {
      const res = await getMyNotifications();
      const list = res.data?.notifications || [];
      const unread =
        typeof res.data?.unreadCount === 'number'
          ? res.data.unreadCount
          : list.filter((n: any) => !n.read && !n.is_read).length;
      setUnreadCount(unread);
    } catch {
      // ignore offline
    }
  }, [isAuthenticated]);

  useEffect(() => {
    refreshUnreadCount();
  }, [refreshUnreadCount]);

  useEffect(() => {
    if (!isAuthenticated) return;
    let active = true;
    let reconnectTimer: ReturnType<typeof setTimeout> | undefined;
    let failedAttempts = 0;

    const wsUrl = resolveWebSocketUrl();
    if (!wsUrl) {
      // Serverless cloud backend (e.g. Vercel): avoid futile /ws retries that can trigger DDoS challenges;
      // gently refresh unread notifications on visibility return or every 60s instead.
      const pollId = setInterval(() => {
        if (active && typeof document !== 'undefined' && document.visibilityState === 'visible') {
          void refreshUnreadCount();
        }
      }, 60_000);
      return () => {
        active = false;
        clearInterval(pollId);
      };
    }

    const connect = () => {
      if (!active || failedAttempts >= 3) return;
      let opened = false;
      try {
        const ws = new WebSocket(wsUrl);
        wsRef.current = ws;

        ws.onopen = () => {
          opened = true;
          failedAttempts = 0;
          if (active) setIsConnected(true);
        };

        ws.onmessage = (event) => {
          try {
            const payload = JSON.parse(event.data) as RealtimeEvent;
            if (payload.table) {
              subsRef.current.get(payload.table)?.forEach((cb) => cb(payload));
              if (payload.table === 'notifications') {
                refreshUnreadCount();
              }
            }
          } catch {}
        };

        ws.onclose = () => {
          if (!active) return;
          setIsConnected(false);
          if (!opened) failedAttempts += 1;
          if (failedAttempts < 3) {
            const delay = Math.min(30_000, 5000 * Math.pow(2, failedAttempts));
            reconnectTimer = setTimeout(connect, delay);
          }
        };

        ws.onerror = () => {
          ws.close();
        };
      } catch {
        failedAttempts += 1;
        if (failedAttempts < 3) {
          reconnectTimer = setTimeout(connect, 10_000);
        }
      }
    };

    connect();

    return () => {
      active = false;
      if (reconnectTimer) clearTimeout(reconnectTimer);
      wsRef.current?.close();
    };
  }, [isAuthenticated, refreshUnreadCount]);

  const subscribe = useCallback((table: string, handler: (evt: RealtimeEvent) => void) => {
    if (!subsRef.current.has(table)) {
      subsRef.current.set(table, new Set());
    }
    subsRef.current.get(table)!.add(handler);
    return () => {
      subsRef.current.get(table)?.delete(handler);
    };
  }, []);

  return (
    <RealtimeContext.Provider value={{ isConnected, unreadCount, refreshUnreadCount, subscribe }}>
      {children}
    </RealtimeContext.Provider>
  );
};

export function useRealtime(): RealtimeContextValue {
  const ctx = useContext(RealtimeContext);
  if (!ctx) throw new Error('useRealtime must be used within RealtimeProvider');
  return ctx;
}
