import { useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { errorText, useSession } from './session';

/** Load data for a screen; reloads on focus and after any save (dataVersion). */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const { dataVersion, t } = useSession();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const fnRef = useRef(fn);
  fnRef.current = fn;

  const run = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) setRefreshing(true);
      try {
        const d = await fnRef.current();
        setData(d);
        setError(null);
      } catch (e) {
        setError(errorText(e, t));
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [t],
  );

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => void run(), [dataVersion, run, ...deps]);
  useFocusEffect(
    useCallback(() => {
      void run();
    }, [run]),
  );

  return { data, error, loading, refreshing, reload: () => run(true), setData };
}

/** Tell the voice engine which screen/job is showing. */
export function useScreenContext(screen: string, jobId: string | null = null) {
  const { setScreen, setActiveJobId } = useSession();
  useFocusEffect(
    useCallback(() => {
      setScreen(screen);
      setActiveJobId(jobId);
    }, [screen, jobId, setScreen, setActiveJobId]),
  );
}
