import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { Shuffle, Eye, EyeOff, RefreshCw, Sparkles } from 'lucide-react';
import { fetchBrowse } from '../api/catalogApi';
import { useSession } from '../context/SessionContext';
import { getDetailPath, getPosterUrl, formatRuntime } from '../utils/media';
import { RouteShell, SectionError, EmptyState } from '../components/StateViews';
import ShareAction from '../components/ShareAction';

export default function Surprise() {
  const { preferences, effectiveMotion } = useSession();
  const [mediaType, setMediaType] = useState('movie');
  const [blindMode, setBlindMode] = useState(false);
  const [revealed, setRevealed] = useState(true);

  const [pool, setPool] = useState([]);
  const [currentPick, setCurrentPick] = useState(null);
  const [spinning, setSpinning] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    document.title = 'Surprise Me — ThiraiView';
  }, []);

  const pickNextFromPool = useCallback((items, lastKey) => {
    if (!items || items.length === 0) return null;
    if (items.length === 1) return items[0];
    const candidates = items.filter((i) => i.key !== lastKey);
    const chosen = candidates[Math.floor(Math.random() * candidates.length)];
    return chosen || items[0];
  }, []);

  const loadPool = useCallback(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    fetchBrowse(
      {
        type: mediaType,
        language: preferences.preferredLanguage,
        region: preferences.region,
        page: 1,
      },
      { signal: controller.signal }
    )
      .then((res) => {
        const list = res.results || [];
        setPool(list);
        setCurrentPick((prev) => pickNextFromPool(list, prev?.key));
        setRevealed(!blindMode);
        setLoading(false);
      })
      .catch((err) => {
        if (err?.code === 'ERR_CANCELED') return;
        setError('Could not load titles for Surprise Me.');
        setLoading(false);
      });
    return () => controller.abort();
  }, [mediaType, preferences.preferredLanguage, preferences.region, blindMode, pickNextFromPool]);

  useEffect(() => {
    return loadPool();
  }, [loadPool]);

  const handleSpin = () => {
    if (pool.length === 0) return;
    setRevealed(!blindMode);
    if (!effectiveMotion) {
      setCurrentPick((prev) => pickNextFromPool(pool, prev?.key));
      return;
    }
    setSpinning(true);
    setTimeout(() => {
      setCurrentPick((prev) => pickNextFromPool(pool, prev?.key));
      setSpinning(false);
    }, 650);
  };

  const toggleBlind = () => {
    const next = !blindMode;
    setBlindMode(next);
    setRevealed(!next);
  };

  const poster = currentPick && revealed ? getPosterUrl(currentPick.posterPath, 'w500') : null;

  return (
    <RouteShell className="max-w-4xl mx-auto px-4 sm:px-6 py-10 pb-24 space-y-8">
      <header className="space-y-2">
        <p className="eyebrow">Instant Decision</p>
        <h1 className="font-display text-5xl sm:text-7xl text-[#fbf7ef]">SURPRISE ME</h1>
        <p className="text-sm text-[#b5b6ba]">
          Spin a random pick without repeats—or turn on Blind Pick to commit before seeing the title.
        </p>
      </header>

      <div className="rounded-2xl bg-[#151617] border border-white/10 p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex gap-2">
          {['movie', 'tv'].map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={mediaType === t}
              onClick={() => setMediaType(t)}
              className={`px-4 py-2 rounded-full text-xs font-bold min-h-[38px] ${
                mediaType === t ? 'bg-[#ffad61] text-[#101414]' : 'bg-[#0c0d0e] text-[#fbf7ef] border border-white/15'
              }`}
            >
              {t === 'movie' ? 'Movies' : 'TV Series'}
            </button>
          ))}
        </div>

        <button
          type="button"
          aria-pressed={blindMode}
          onClick={toggleBlind}
          className={`btn-ghost text-xs min-h-[38px] ${blindMode ? 'border-[#ffad61] text-[#ffad61]' : ''}`}
        >
          {blindMode ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
          <span>Blind pick: {blindMode ? 'On' : 'Off'}</span>
        </button>
      </div>

      {loading ? (
        <div className="h-80 rounded-2xl bg-[#151617] animate-pulse" aria-busy="true" />
      ) : error ? (
        <SectionError title="Surprise Me unavailable" message={error} onRetry={loadPool} />
      ) : !currentPick ? (
        <EmptyState
          title="No candidates in this scope"
          message="Try switching between Movies and TV Series or resetting your language preference."
          actionLabel="Retry"
          onAction={loadPool}
        />
      ) : (
        <article className="rounded-3xl bg-[#151617] border border-white/15 p-6 sm:p-8 grid grid-cols-1 md:grid-cols-[220px_1fr] gap-6 items-center">
          <div className="aspect-[2/3] w-44 md:w-full mx-auto rounded-xl overflow-hidden bg-[#0c0d0e] border border-white/10 flex items-center justify-center">
            {spinning ? (
              <div className="text-center p-4 space-y-2">
                <Sparkles size={32} className="text-[#ffad61] mx-auto animate-spin" aria-hidden="true" />
                <p className="text-xs font-bold text-[#b5b6ba]">Selecting…</p>
              </div>
            ) : !revealed ? (
              <div className="text-center p-4 space-y-2">
                <EyeOff size={32} className="text-[#ffad61] mx-auto" aria-hidden="true" />
                <p className="text-xs font-bold uppercase tracking-wider text-[#ffad61]">Blind Pick</p>
                <p className="text-xs text-[#b5b6ba]">Identity hidden until reveal</p>
              </div>
            ) : poster ? (
              <img src={poster} alt={currentPick.title} className="w-full h-full object-cover" />
            ) : (
              <span className="text-xs text-[#b5b6ba] p-3 text-center">{currentPick.title}</span>
            )}
          </div>

          <div className="space-y-4">
            {!revealed ? (
              <>
                <p className="eyebrow">Mystery {currentPick.mediaType === 'tv' ? 'Series' : 'Film'}</p>
                <h2 className="font-display text-4xl text-[#fbf7ef]">HIDDEN SELECTION</h2>
                <div className="flex flex-wrap gap-2 text-xs text-[#b5b6ba]">
                  {currentPick.genres?.map((g) => (
                    <span key={g.id} className="px-3 py-1 rounded-full bg-[#0c0d0e] border border-white/10">
                      {g.name}
                    </span>
                  ))}
                  {currentPick.languageName && (
                    <span className="px-3 py-1 rounded-full bg-[#0c0d0e] border border-white/10">
                      {currentPick.languageName}
                    </span>
                  )}
                  {currentPick.year && (
                    <span className="px-3 py-1 rounded-full bg-[#0c0d0e] border border-white/10">
                      {currentPick.year}
                    </span>
                  )}
                </div>
                <div className="pt-2 flex flex-wrap gap-3">
                  <button type="button" onClick={() => setRevealed(true)} className="cta-amber">
                    <Eye size={16} aria-hidden="true" />
                    <span>Reveal pick</span>
                  </button>
                  <button type="button" onClick={handleSpin} className="btn-ghost">
                    <Shuffle size={16} aria-hidden="true" />
                    <span>Spin again</span>
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="eyebrow">
                  {currentPick.mediaType === 'tv' ? 'TV Series' : 'Motion Picture'}
                  {currentPick.year ? ` · ${currentPick.year}` : ''}
                </p>
                <h2 className="font-display text-4xl sm:text-5xl text-[#fbf7ef]">{currentPick.title}</h2>
                <div className="flex flex-wrap gap-2 text-xs text-[#b5b6ba]">
                  {currentPick.languageName && <span>{currentPick.languageName}</span>}
                  {currentPick.runtime && <span>· {formatRuntime(currentPick.runtime)}</span>}
                  {currentPick.genres?.length > 0 && (
                    <span>· {currentPick.genres.map((g) => g.name).join(', ')}</span>
                  )}
                </div>
                {currentPick.overview && (
                  <p className="text-sm text-[#fbf7ef]/85 line-clamp-3">{currentPick.overview}</p>
                )}

                {pool.length === 1 && (
                  <p className="text-xs text-[#ffad61]">Only one matching title is available in this scope.</p>
                )}

                <div className="pt-2 flex flex-wrap items-center gap-3">
                  <Link to={getDetailPath(currentPick)} className="cta-amber">
                    Explore title
                  </Link>
                  <button type="button" onClick={handleSpin} className="btn-ghost" disabled={spinning}>
                    <RefreshCw size={16} aria-hidden="true" />
                    <span>Spin again</span>
                  </button>
                  <ShareAction
                    entity={{
                      type: currentPick.mediaType === 'tv' ? 'series' : 'movie',
                      sourceId: currentPick.sourceId,
                      title: currentPick.title,
                    }}
                    variant="icon"
                  />
                </div>
              </>
            )}
          </div>
        </article>
      )}
    </RouteShell>
  );
}
