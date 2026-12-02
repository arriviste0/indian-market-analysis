'use client';

import React from 'react';
import type { StreamMeta } from './sse';

export type ConnectionState = 'connecting' | 'live' | 'idle' | 'paused' | 'reconnecting';

type WithStream<T> = T & {
  stream?: StreamMeta;
};

type UseMarketStreamOptions<T> = {
  streamUrl: string;
  fallbackUrl: string;
  enabled: boolean;
  forceLive: boolean;
  onData?: (payload: WithStream<T>, prev: WithStream<T> | null) => void;
};

export function useMarketStream<T>({
  streamUrl,
  fallbackUrl,
  enabled,
  forceLive,
  onData,
}: UseMarketStreamOptions<T>) {
  const [data, setData] = React.useState<WithStream<T> | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [refreshing, setRefreshing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [connectionState, setConnectionState] = React.useState<ConnectionState>('connecting');
  const [streamMeta, setStreamMeta] = React.useState<StreamMeta | null>(null);

  const onDataRef = React.useRef(onData);
  onDataRef.current = onData;

  const latestRef = React.useRef<WithStream<T> | null>(null);

  const applyPayload = React.useCallback((payload: WithStream<T>) => {
    const prev = latestRef.current;
    latestRef.current = payload;
    setData(payload);
    if (payload.stream) {
      setStreamMeta(payload.stream);
      setConnectionState(payload.stream.active ? 'live' : 'idle');
    }
    setError(null);
    setLoading(false);
    onDataRef.current?.(payload, prev);
  }, []);

  const refresh = React.useCallback(async () => {
    setRefreshing(true);
    try {
      setError(null);
      const res = await fetch(fallbackUrl, { cache: 'no-store' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const json: WithStream<T> = await res.json();
      applyPayload(json);
    } catch (e) {
      setError((e as Error).message || 'Failed to fetch live market data');
      setLoading(false);
    } finally {
      setRefreshing(false);
    }
  }, [applyPayload, fallbackUrl]);

  React.useEffect(() => {
    if (!enabled) {
      setConnectionState('paused');
      if (!latestRef.current) {
        void refresh();
      }
      return;
    }

    if (typeof EventSource === 'undefined') {
      void refresh();
      const id = setInterval(() => void refresh(), forceLive ? 5000 : 60000);
      return () => clearInterval(id);
    }

    setConnectionState(latestRef.current ? 'reconnecting' : 'connecting');
    const target = forceLive
      ? `${streamUrl}${streamUrl.includes('?') ? '&' : '?'}force=1`
      : streamUrl;
    const es = new EventSource(target);

    const handleEvent = (ev: MessageEvent) => {
      try {
        const parsed: WithStream<T> = JSON.parse(ev.data);
        applyPayload(parsed);
      } catch {
        // ignore malformed chunk
      }
    };

    es.addEventListener('snapshot', handleEvent);
    es.addEventListener('tick', handleEvent);
    es.addEventListener('stream-error', (ev: MessageEvent) => {
      try {
        const parsed = JSON.parse(ev.data);
        if (parsed?.message) setError(parsed.message);
      } catch {
        setError('Live stream error');
      }
    });

    es.onerror = () => {
      setConnectionState('reconnecting');
      if (!latestRef.current) {
        void refresh();
      }
    };

    return () => {
      es.close();
    };
  }, [applyPayload, enabled, forceLive, refresh, streamUrl]);

  return {
    data,
    loading,
    refreshing,
    error,
    connectionState,
    streamMeta,
    refresh,
  };
}
