import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Pause, Play, RotateCcw, Trash2, Film } from 'lucide-react';
import { useSession } from '../context/SessionContext';
import { LANGUAGE_OPTIONS, REGION_OPTIONS } from '../utils/media';
import { RouteShell } from '../components/StateViews';
import { useToastNotifications } from '../hooks/useToast';

export default function Preferences() {
  const {
    preferences,
    osReducedMotion,
    effectiveMotion,
    updatePreferences,
    toggleMotionPause,
    resetPreferences,
    clearSession,
    ballotActiveVotes,
  } = useSession();
  const { showSuccess } = useToastNotifications();

  useEffect(() => {
    document.title = 'Preferences — ThiraiView';
  }, []);

  const handleClearSession = () => {
    if (ballotActiveVotes) {
      if (!window.confirm('A Movie Night vote is currently in progress. Clearing the session will erase active votes. Continue?')) {
        return;
      }
    }
    clearSession();
    showSuccess('Session preferences and temporary selections cleared.');
  };

  return (
    <RouteShell className="max-w-3xl mx-auto px-4 sm:px-6 py-10 pb-24 space-y-8">
      <header className="space-y-2">
        <p className="eyebrow">Session Controls</p>
        <h1 className="font-display text-5xl sm:text-7xl text-[#fbf7ef]">PREFERENCES</h1>
        <p className="text-sm text-[#b5b6ba]">
          Account-free session settings. Explicit URL filters always take precedence over your default preferences.
        </p>
      </header>

      <div className="rounded-2xl bg-[#151617] border border-white/10 divide-y divide-white/10">
        {/* Motion control */}
        <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-bold text-[#fbf7ef]">Cinematic motion</h2>
            <p className="text-xs text-[#b5b6ba] mt-1">
              {osReducedMotion
                ? 'Reduced motion is enforced by your operating system settings.'
                : effectiveMotion
                  ? 'Animations and transitions are active.'
                  : 'Motion is paused for this session.'}
            </p>
          </div>
          <button
            type="button"
            disabled={osReducedMotion}
            onClick={toggleMotionPause}
            aria-pressed={preferences.motionPaused || osReducedMotion}
            className="btn-ghost shrink-0 disabled:opacity-50"
          >
            {preferences.motionPaused || osReducedMotion ? (
              <>
                <Play size={16} aria-hidden="true" />
                <span>Resume motion</span>
              </>
            ) : (
              <>
                <Pause size={16} aria-hidden="true" />
                <span>Pause motion</span>
              </>
            )}
          </button>
        </div>

        {/* Preferred language */}
        <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <label htmlFor="pref-language" className="text-base font-bold text-[#fbf7ef] block">
              Preferred movie language
            </label>
            <p className="text-xs text-[#b5b6ba] mt-1">Used as the default filter in Browse, Mood Explorer, and Time Finder.</p>
          </div>
          <select
            id="pref-language"
            value={preferences.preferredLanguage}
            onChange={(e) => updatePreferences({ preferredLanguage: e.target.value })}
            className="rounded-lg bg-[#0c0d0e] border border-white/15 px-3 py-2.5 text-sm text-[#fbf7ef] min-h-[42px]"
          >
            {LANGUAGE_OPTIONS.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
        </div>

        {/* Provider region */}
        <div className="p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <label htmlFor="pref-region" className="text-base font-bold text-[#fbf7ef] block">
              Provider & calendar region
            </label>
            <p className="text-xs text-[#b5b6ba] mt-1">Controls regional streaming/rental offers and release calendar dates.</p>
          </div>
          <select
            id="pref-region"
            value={preferences.region}
            onChange={(e) => updatePreferences({ region: e.target.value })}
            className="rounded-lg bg-[#0c0d0e] border border-white/15 px-3 py-2.5 text-sm text-[#fbf7ef] min-h-[42px]"
          >
            {REGION_OPTIONS.map((r) => (
              <option key={r.code} value={r.code}>
                {r.label}
              </option>
            ))}
          </select>
        </div>

        {/* Actions */}
        <div className="p-6 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={() => {
                resetPreferences();
                showSuccess('Preferences reset to defaults.');
              }}
              className="btn-ghost text-xs"
            >
              <RotateCcw size={15} aria-hidden="true" />
              <span>Reset preferences</span>
            </button>

            <button
              type="button"
              onClick={handleClearSession}
              className="btn-ghost text-xs text-red-300 border-red-400/30 hover:border-red-400"
            >
              <Trash2 size={15} aria-hidden="true" />
              <span>Clear session</span>
            </button>
          </div>

          <Link to="/movies" className="cta-amber">
            <Film size={16} aria-hidden="true" />
            <span>Open movies</span>
          </Link>
        </div>
      </div>
    </RouteShell>
  );
}
