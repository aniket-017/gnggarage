import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Language } from '@gng/shared';
import { api, setToken, setUnauthorizedHandler, type Garage, type User } from './api';
import { dictionaries, type TKey } from './i18n';
import { storage } from './storage';

const TOKEN_KEY = 'gng.token';
const LANG_KEY = 'gng.lang';

type Session = {
  ready: boolean;
  signedIn: boolean;
  user: User | null;
  garage: Garage | null;
  /** Replace the garage after a settings save or logo upload. */
  setGarage: (g: Garage) => void;
  lang: Language;
  t: (key: TKey) => string;
  signIn: (token: string, user: User, garage: Garage) => Promise<void>;
  signOut: () => Promise<void>;
  setLang: (lang: Language) => Promise<void>;
  /** Bumped after any save, so screens know to reload. */
  dataVersion: number;
  refresh: () => void;
  /** The job card on screen right now; voice commands apply to it. */
  activeJobId: string | null;
  setActiveJobId: (id: string | null) => void;
  screen: string;
  setScreen: (s: string) => void;
};

const Ctx = createContext<Session | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);
  const [user, setUser] = useState<User | null>(null);
  const [garage, setGarage] = useState<Garage | null>(null);
  const [lang, setLangState] = useState<Language>('hi');
  const [dataVersion, setDataVersion] = useState(0);
  const [activeJobId, setActiveJobIdState] = useState<string | null>(null);
  const [screen, setScreenState] = useState('home');
  const setActiveJobId = useCallback((id: string | null) => {
    setActiveJobIdState((prev) => (prev === id ? prev : id));
  }, []);
  const setScreen = useCallback((s: string) => {
    setScreenState((prev) => (prev === s ? prev : s));
  }, []);

  const signOut = useCallback(async () => {
    await storage.del(TOKEN_KEY);
    setToken(null);
    setUser(null);
    setGarage(null);
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(() => void signOut());
    (async () => {
      const savedLang = ((await storage.get(LANG_KEY)) as Language | null);
      if (savedLang) setLangState(savedLang);
      const t = await storage.get(TOKEN_KEY);
      if (t) {
        setToken(t);
        try {
          const me = await api.me();
          setUser(me.user);
          setGarage(me.garage);
          if (!savedLang) setLangState(me.garage.language);
        } catch (e) {
          // Offline: keep the token, show the app; screens will show the offline message.
          if ((e as { status?: number }).status === 401) await signOut();
          else setUser({ id: '', phone: '', name: null, role: 'owner' });
        }
      }
      setReady(true);
    })();
  }, [signOut]);

  const signIn = useCallback(async (token: string, u: User, g: Garage) => {
    await storage.set(TOKEN_KEY, token);
    await storage.set(LANG_KEY, g.language);
    setToken(token);
    setUser(u);
    setGarage(g);
    setLangState(g.language);
  }, []);

  const setLang = useCallback(async (l: Language) => {
    setLangState(l);
    await storage.set(LANG_KEY, l);
    try {
      const { garage: g } = await api.updateGarage({ language: l });
      setGarage(g);
    } catch {
      // Saved locally; server copy updates next time.
    }
  }, []);

  const t = useCallback(
    (key: TKey) => dictionaries[lang][key] ?? dictionaries.en[key],
    [lang],
  );
  const refresh = useCallback(() => setDataVersion((v) => v + 1), []);

  const value = useMemo<Session>(
    () => ({
      ready,
      signedIn: !!user,
      user,
      garage,
      setGarage,
      lang,
      t,
      signIn,
      signOut,
      setLang,
      dataVersion,
      refresh,
      activeJobId,
      setActiveJobId,
      screen,
      setScreen,
    }),
    [ready, user, garage, lang, t, signIn, signOut, setLang, dataVersion, refresh, activeJobId, setActiveJobId, screen, setScreen],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useSession() {
  const s = useContext(Ctx);
  if (!s) throw new Error('useSession must be inside SessionProvider');
  return s;
}

/** Turn an API error into a sentence for the mechanic. */
export function errorText(e: unknown, t: Session['t']): string {
  const msg = (e as Error)?.message;
  if (msg === 'offline') return t('offline');
  return msg && msg !== 'error' ? msg : t('error');
}
