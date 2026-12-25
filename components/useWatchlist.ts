'use client';

import { useCallback, useEffect, useState } from 'react';

export type VerdictTag = 'HEALTHY' | 'DEGRADED' | 'CRITICAL';

export interface SavedAccount {
  address: string;
  endpoint?: string;
  lastVerdict?: VerdictTag;
  savedAt: number;
}

interface StoredWatchlist {
  miners: SavedAccount[];
  agents: SavedAccount[];
  recentMiners: string[];
  recentAgents: string[];
}

const STORAGE_KEY = 'flop-doctor-watchlist-v1';

const EMPTY_STATE: StoredWatchlist = {
  miners: [],
  agents: [],
  recentMiners: [],
  recentAgents: [],
};

function safeRead(): StoredWatchlist {
  if (typeof window === 'undefined') return EMPTY_STATE;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return EMPTY_STATE;
    const parsed = JSON.parse(raw) as Partial<StoredWatchlist>;
    return {
      miners: Array.isArray(parsed.miners) ? parsed.miners.slice(0, 12) : [],
      agents: Array.isArray(parsed.agents) ? parsed.agents.slice(0, 8) : [],
      recentMiners: Array.isArray(parsed.recentMiners) ? parsed.recentMiners.slice(0, 5) : [],
      recentAgents: Array.isArray(parsed.recentAgents) ? parsed.recentAgents.slice(0, 5) : [],
    };
  } catch {
    return EMPTY_STATE;
  }
}

function safeWrite(state: StoredWatchlist) {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {}
}

export function useWatchlist() {
  const [state, setState] = useState<StoredWatchlist>(EMPTY_STATE);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setState(safeRead());
    setHydrated(true);
  }, []);

  const update = useCallback((fn: (prev: StoredWatchlist) => StoredWatchlist) => {
    setState((prev) => {
      const next = fn(prev);
      safeWrite(next);
      return next;
    });
  }, []);

  const isMinerSaved = useCallback(
    (address: string) => state.miners.some((m) => m.address === address),
    [state.miners]
  );

  const isAgentSaved = useCallback(
    (address: string) => state.agents.some((a) => a.address === address),
    [state.agents]
  );

  const toggleMiner = useCallback(
    (address: string, endpoint?: string, lastVerdict?: VerdictTag) => {
      const clean = address.trim();
      if (!clean) return;
      update((prev) => {
        const exists = prev.miners.some((m) => m.address === clean);
        if (exists) {
          return { ...prev, miners: prev.miners.filter((m) => m.address !== clean) };
        }
        const entry: SavedAccount = {
          address: clean,
          endpoint: endpoint?.trim() || undefined,
          lastVerdict,
          savedAt: Date.now(),
        };
        return { ...prev, miners: [entry, ...prev.miners].slice(0, 12) };
      });
    },
    [update]
  );

  const removeMiner = useCallback(
    (address: string) => {
      update((prev) => ({
        ...prev,
        miners: prev.miners.filter((m) => m.address !== address),
      }));
    },
    [update]
  );

  const toggleAgent = useCallback(
    (address: string, lastVerdict?: VerdictTag) => {
      const clean = address.trim();
      if (!clean) return;
      update((prev) => {
        const exists = prev.agents.some((a) => a.address === clean);
        if (exists) {
          return { ...prev, agents: prev.agents.filter((a) => a.address !== clean) };
        }
        const entry: SavedAccount = {
          address: clean,
          lastVerdict,
          savedAt: Date.now(),
        };
        return { ...prev, agents: [entry, ...prev.agents].slice(0, 8) };
      });
    },
    [update]
  );

  const removeAgent = useCallback(
    (address: string) => {
      update((prev) => ({
        ...prev,
        agents: prev.agents.filter((a) => a.address !== address),
      }));
    },
    [update]
  );

  const recordMinerScan = useCallback(
    (address: string, verdict: VerdictTag) => {
      const clean = address.trim();
      if (!clean) return;
      update((prev) => ({
        ...prev,
        miners: prev.miners.map((m) =>
          m.address === clean ? { ...m, lastVerdict: verdict } : m
        ),
        recentMiners: [clean, ...prev.recentMiners.filter((x) => x !== clean)].slice(0, 5),
      }));
    },
    [update]
  );

  const recordAgentScan = useCallback(
    (address: string, verdict: VerdictTag) => {
      const clean = address.trim();
      if (!clean) return;
      update((prev) => ({
        ...prev,
        agents: prev.agents.map((a) =>
          a.address === clean ? { ...a, lastVerdict: verdict } : a
        ),
        recentAgents: [clean, ...prev.recentAgents.filter((x) => x !== clean)].slice(0, 5),
      }));
    },
    [update]
  );

  return {
    hydrated,
    savedMiners: state.miners,
    savedAgents: state.agents,
    recentMiners: state.recentMiners,
    recentAgents: state.recentAgents,
    isMinerSaved,
    isAgentSaved,
    toggleMiner,
    removeMiner,
    toggleAgent,
    removeAgent,
    recordMinerScan,
    recordAgentScan,
  };
}
