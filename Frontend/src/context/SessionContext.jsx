import React, { createContext, useContext, useState, useEffect, useCallback, useMemo } from 'react';
import { MotionConfig } from 'framer-motion';
import { parseTypedKey } from '../utils/media';

const SessionContext = createContext(null);

const STORAGE_KEY = 'thiraiview_session_prefs_v1';

const DEFAULT_PREFS = {
  motionPaused: false,
  preferredLanguage: 'all',
  region: 'IN',
};

function readStoredPrefs() {
  try {
    if (typeof window === 'undefined' || !window.sessionStorage) return DEFAULT_PREFS;
    const raw = window.sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw);
    return {
      motionPaused: Boolean(parsed.motionPaused),
      preferredLanguage: typeof parsed.preferredLanguage === 'string' ? parsed.preferredLanguage : 'all',
      region: typeof parsed.region === 'string' && /^[A-Z]{2}$/.test(parsed.region) ? parsed.region : 'IN',
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

function writeStoredPrefs(prefs) {
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
    }
  } catch {
    // Storage denied or full: continue in memory
  }
}

export function SessionProvider({ children }) {
  const [preferences, setPreferences] = useState(readStoredPrefs);
  const [osReducedMotion, setOsReducedMotion] = useState(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });
  const [documentHidden, setDocumentHidden] = useState(() => {
    if (typeof document === 'undefined') return false;
    return document.hidden;
  });

  // Temporary session-only state (above route transitions)
  const [compareKeys, setCompareKeys] = useState([]);
  const [ballotKeys, setBallotKeys] = useState([]);
  const [ballotActiveVotes, setBallotActiveVotes] = useState(false);
  const [premiereKeys, setPremiereKeys] = useState([]);
  const [curtainPlayed, setCurtainPlayed] = useState(false);
  const [timeWindow, setTimeWindow] = useState({ minutes: 120, buffer: 10, grace: false });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e) => setOsReducedMotion(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    if (typeof document === 'undefined') return;
    const onVisibility = () => setDocumentHidden(document.hidden);
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  const updatePreferences = useCallback((patch) => {
    setPreferences((prev) => {
      const next = { ...prev, ...patch };
      writeStoredPrefs(next);
      return next;
    });
  }, []);

  const toggleMotionPause = useCallback(() => {
    updatePreferences({ motionPaused: !preferences.motionPaused });
  }, [preferences.motionPaused, updatePreferences]);

  const resetPreferences = useCallback(() => {
    setPreferences(DEFAULT_PREFS);
    writeStoredPrefs(DEFAULT_PREFS);
  }, []);

  const clearSession = useCallback(() => {
    setCompareKeys([]);
    setBallotKeys([]);
    setBallotActiveVotes(false);
    setPremiereKeys([]);
    setTimeWindow({ minutes: 120, buffer: 10, grace: false });
    resetPreferences();
  }, [resetPreferences]);

  const addCompareKey = useCallback((rawKey) => {
    const parsed = parseTypedKey(rawKey);
    if (!parsed) return { status: 'invalid' };
    if (compareKeys.includes(parsed.key)) return { status: 'duplicate', key: parsed.key };
    if (compareKeys.length >= 4) return { status: 'full', key: parsed.key };
    setCompareKeys((prev) => (prev.includes(parsed.key) || prev.length >= 4 ? prev : [...prev, parsed.key]));
    return { status: 'added', key: parsed.key };
  }, [compareKeys]);

  const replaceCompareKey = useCallback((oldKey, newRawKey) => {
    const parsed = parseTypedKey(newRawKey);
    if (!parsed) return false;
    setCompareKeys((prev) => {
      if (prev.includes(parsed.key)) return prev;
      return prev.map((k) => (k === oldKey ? parsed.key : k));
    });
    return true;
  }, []);

  const removeCompareKey = useCallback((key) => {
    setCompareKeys((prev) => prev.filter((k) => k !== key));
  }, []);

  const addBallotKey = useCallback((rawKey) => {
    const parsed = parseTypedKey(rawKey);
    if (!parsed) return { status: 'invalid' };
    if (ballotKeys.includes(parsed.key)) return { status: 'duplicate', key: parsed.key };
    if (ballotKeys.length >= 4) return { status: 'full', key: parsed.key };
    setBallotKeys((prev) => (prev.includes(parsed.key) || prev.length >= 4 ? prev : [...prev, parsed.key]));
    return { status: 'added', key: parsed.key };
  }, [ballotKeys]);

  const replaceBallotKey = useCallback((oldKey, newRawKey) => {
    const parsed = parseTypedKey(newRawKey);
    if (!parsed) return false;
    setBallotKeys((prev) => {
      if (prev.includes(parsed.key)) return prev;
      return prev.map((k) => (k === oldKey ? parsed.key : k));
    });
    return true;
  }, []);

  const removeBallotKey = useCallback((key) => {
    setBallotKeys((prev) => prev.filter((k) => k !== key));
  }, []);

  const effectiveMotion = !(osReducedMotion || preferences.motionPaused || documentHidden);

  const value = useMemo(
    () => ({
      preferences,
      osReducedMotion,
      documentHidden,
      effectiveMotion,
      updatePreferences,
      toggleMotionPause,
      resetPreferences,
      clearSession,
      compareKeys,
      setCompareKeys,
      addCompareKey,
      replaceCompareKey,
      removeCompareKey,
      ballotKeys,
      setBallotKeys,
      addBallotKey,
      replaceBallotKey,
      removeBallotKey,
      ballotActiveVotes,
      setBallotActiveVotes,
      premiereKeys,
      setPremiereKeys,
      curtainPlayed,
      setCurtainPlayed,
      timeWindow,
      setTimeWindow,
    }),
    [
      preferences,
      osReducedMotion,
      documentHidden,
      effectiveMotion,
      updatePreferences,
      toggleMotionPause,
      resetPreferences,
      clearSession,
      compareKeys,
      addCompareKey,
      replaceCompareKey,
      removeCompareKey,
      ballotKeys,
      addBallotKey,
      replaceBallotKey,
      removeBallotKey,
      ballotActiveVotes,
      premiereKeys,
      curtainPlayed,
      timeWindow,
    ]
  );

  return (
    <SessionContext.Provider value={value}>
      <MotionConfig reducedMotion={effectiveMotion ? 'user' : 'always'}>
        {children}
      </MotionConfig>
    </SessionContext.Provider>
  );
}

// eslint-disable-next-line react-refresh/only-export-components
export function useSession() {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error('useSession must be used within SessionProvider');
  }
  return ctx;
}
