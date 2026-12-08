import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { errorText, useSession } from './session';

/**
 * Load data for a screen; reloads on focus and after any save (dataVersion).
 * Effect deps are primitives only so setState cannot retrigger a fetch loop.
 */
export function useLoad<T>(fn: () => Promise<T>, deps: unknown[] = []) {
  const { dataVersion, t } = useSession();
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [reloadTick, setReloadTick] = useState(0);

  const fnRef = useRef(fn);
  fnRef.current = fn;
  const tRef = useRef(t);
  tRef.current = t;
  const dataRef = useRef<T | null>(null);

  const depKey = deps.map((d) => (d == null ? '' : String(d))).join('\0');

  useFocusEffect(
    useCallback(() => {
      let cancelled = false;

      (async () => {
        try {
          const d = await fnRef.current();
          if (cancelled) return;
          dataRef.current = d;
          setData(d);
          setError(null);
        } catch (e) {
          if (cancelled) return;
          if (dataRef.current == null) setError(errorText(e, tRef.current));
        } finally {
          if (!cancelled) {
            setLoading(false);
            setRefreshing(false);
          }
        }
      })();

      return () => {
        cancelled = true;
      };
    }, [dataVersion, depKey, reloadTick]),
  );

  const reload = useCallback(() => {
    setRefreshing(true);
    setReloadTick((n) => n + 1);
  }, []);

  return { data, error, loading, refreshing, reload, setData };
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
