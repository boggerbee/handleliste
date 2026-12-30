import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { errorMessage, supabase } from '@/lib/supabase';

export type RealtimeSource = {
  table: string;
  /** Postgres-filter, f.eks. `list_id=eq.<uuid>`. Brukes for INSERT/UPDATE. */
  filter?: string;
  /**
   * Hent på nytt ved hver sletting i tabellen, også rader vi ikke viser (f.eks. varer når
   * vi viser antall varer per liste). DELETE-hendelser inneholder bare id-en.
   */
  refetchOnAnyDelete?: boolean;
};

type Options<T> = {
  /** Unik nøkkel; endres den, hentes data på nytt og abonnementet byttes. */
  key: string;
  fetcher: () => Promise<T>;
  sources: RealtimeSource[];
  /**
   * Id-er til rader som vises. Supabase kan ikke filtrere DELETE-hendelser, så vi lytter
   * ufiltrert og henter på nytt bare når en slettet rad er en vi viser.
   */
  idsOf?: (data: T) => Iterable<string>;
  enabled?: boolean;
};

/**
 * Henter data og holder dem oppdatert: ved endringer fra Supabase Realtime og når appen
 * kommer tilbake i forgrunnen. `setData` kan brukes for optimistiske oppdateringer.
 */
export function useRealtimeQuery<T>({ key, fetcher, sources, idsOf, enabled = true }: Options<T>) {
  const [state, setState] = useState<{ key: string; data?: T; error: string | null } | null>(null);

  // Hold siste versjon av callbackene uten å starte abonnementet på nytt.
  const fetcherRef = useRef(fetcher);
  const idsOfRef = useRef(idsOf);
  const keyRef = useRef(key);
  const dataRef = useRef<T | undefined>(undefined);

  // Data hører til en bestemt nøkkel; når nøkkelen endres (f.eks. ny uke) vises ikke gamle data.
  const current = state?.key === key ? state : null;
  const data = current?.data;
  const loading = !current;

  useEffect(() => {
    fetcherRef.current = fetcher;
    idsOfRef.current = idsOf;
    keyRef.current = key;
    dataRef.current = data;
  });

  const refetch = useCallback(async () => {
    const fetchKey = keyRef.current;
    try {
      const result = await fetcherRef.current();
      if (fetchKey === keyRef.current) setState({ key: fetchKey, data: result, error: null });
    } catch (e) {
      if (fetchKey === keyRef.current) {
        setState((prev) => ({
          key: fetchKey,
          data: prev?.key === fetchKey ? prev.data : undefined,
          error: errorMessage(e),
        }));
      }
    }
  }, []);

  /** Optimistisk oppdatering av data for gjeldende nøkkel. */
  const setData = useCallback((update: (prev: T | undefined) => T | undefined) => {
    setState((prev) => (prev ? { ...prev, data: update(prev.data) } : prev));
  }, []);

  const sourcesKey = JSON.stringify(sources);

  useEffect(() => {
    if (!enabled) return;
    keyRef.current = key;
    refetch();

    let timer: ReturnType<typeof setTimeout> | undefined;
    const scheduleRefetch = () => {
      clearTimeout(timer);
      timer = setTimeout(refetch, 150);
    };

    const parsedSources: RealtimeSource[] = JSON.parse(sourcesKey);
    const channel = supabase.channel(`rq:${key}:${Math.random().toString(36).slice(2)}`);
    for (const { table, filter, refetchOnAnyDelete } of parsedSources) {
      for (const event of ['INSERT', 'UPDATE'] as const) {
        channel.on('postgres_changes', { event, schema: 'public', table, filter }, scheduleRefetch);
      }
      channel.on('postgres_changes', { event: 'DELETE', schema: 'public', table }, (payload) => {
        const deletedId = (payload.old as { id?: string }).id;
        const current = dataRef.current;
        const ids = current !== undefined && idsOfRef.current ? new Set(idsOfRef.current(current)) : null;
        // Rader uten id (f.eks. medlemstabellene med sammensatt nøkkel) gir alltid ny henting.
        if (refetchOnAnyDelete || !ids || !deletedId || ids.has(deletedId)) scheduleRefetch();
      });
    }
    channel.subscribe();

    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') scheduleRefetch();
    });

    return () => {
      clearTimeout(timer);
      appStateSub.remove();
      supabase.removeChannel(channel);
    };
  }, [key, sourcesKey, enabled, refetch]);

  return { data, setData, error: current?.error ?? null, loading, refetch };
}
