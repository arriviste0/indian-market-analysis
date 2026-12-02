'use client';

import React from 'react';
import { Radio, RefreshCw } from 'lucide-react';
import type { ConnectionState } from '@/lib/use-market-stream';
import type { StreamMeta } from '@/lib/sse';

type StreamControlsProps = {
  connectionState: ConnectionState;
  streamMeta: StreamMeta | null;
  marketOpen: boolean;
  streamEnabled: boolean;
  onToggleStream: (enabled: boolean) => void;
  forceLive: boolean;
  onToggleForceLive: (force: boolean) => void;
  refreshing: boolean;
  onRefresh: () => void;
  updatedAt?: string;
};

export function StreamControls({
  connectionState,
  streamMeta,
  marketOpen,
  streamEnabled,
  onToggleStream,
  forceLive,
  onToggleForceLive,
  refreshing,
  onRefresh,
  updatedAt,
}: StreamControlsProps) {
  const statusBadge = (() => {
    if (connectionState === 'live') {
      return {
        dot: 'bg-[#178A58] animate-pulse',
        wrap: 'border-[#BDE5CF] bg-[#E8F6EF] text-[#146C43]',
        label: streamMeta?.mode === 'forced' ? 'Live Stream (24/7) • 5s' : 'Live Stream • 5s',
      };
    }
    if (connectionState === 'idle') {
      return {
        dot: 'bg-[#8A837C]',
        wrap: 'border-[#E5E2DC] bg-[#FAF9F7] text-[#554F4B]',
        label: 'Market Closed • 60s sync',
      };
    }
    if (connectionState === 'reconnecting' || connectionState === 'connecting') {
      return {
        dot: 'bg-[#D99B26] animate-pulse',
        wrap: 'border-[#F3DFB1] bg-[#FDF6E7] text-[#8F5B24]',
        label: connectionState === 'connecting' ? 'Connecting stream…' : 'Reconnecting…',
      };
    }
    return {
      dot: 'bg-[#8A837C]',
      wrap: 'border-[#E5E2DC] bg-white text-[#6E6863]',
      label: 'Stream Paused',
    };
  })();

  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <span
        className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-semibold tabular ${statusBadge.wrap}`}
      >
        <span className={`h-2 w-2 rounded-full ${statusBadge.dot}`} />
        <Radio className="h-3 w-3" />
        <span>{statusBadge.label}</span>
        {streamMeta && streamMeta.tick > 0 && connectionState === 'live' && (
          <span className="opacity-75">• #{streamMeta.tick}</span>
        )}
      </span>

      <button
        type="button"
        onClick={onRefresh}
        disabled={refreshing}
        className="btn-primary px-4 py-2 text-xs shadow-sm"
      >
        <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
        {refreshing ? 'Syncing…' : 'Sync Now'}
      </button>

      <label className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E2DC] bg-white px-2.5 py-1.5 text-xs text-[#4B4540] cursor-pointer select-none">
        <input
          type="checkbox"
          checked={streamEnabled}
          onChange={(e) => onToggleStream(e.target.checked)}
          className="rounded border-[#CFC9BF] text-[#5B1FD6] focus:ring-[#5B1FD6]"
        />
        Auto Stream
      </label>

      {streamEnabled && !marketOpen && (
        <label
          className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E2DC] bg-white px-2.5 py-1.5 text-xs text-[#4B4540] cursor-pointer select-none"
          title="Stream global & GIFT Nifty quotes every 5s even when NSE/BSE is closed"
        >
          <input
            type="checkbox"
            checked={forceLive}
            onChange={(e) => onToggleForceLive(e.target.checked)}
            className="rounded border-[#CFC9BF] text-[#5B1FD6] focus:ring-[#5B1FD6]"
          />
          Stream 24/7
        </label>
      )}

      {updatedAt && (
        <span className="text-[11px] text-[#7A736D] tabular">
          {new Date(updatedAt).toLocaleTimeString('en-IN', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
            hour12: false,
            timeZone: 'Asia/Kolkata',
          })}{' '}
          IST
        </span>
      )}
    </div>
  );
}
