import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams } from 'react-router-dom';
import { RotateCcw } from 'lucide-react';
import { fetchByGenres, fetchCollection } from '../api/catalogApi';
import { MOVIE_GENRE_LIST, TV_GENRE_LIST } from '../utils/media';
import { RouteShell, CardGridSkeleton, SectionError, EmptyState } from '../components/StateViews';
import MediaCard from '../components/MediaCard';

export default function GenreBlender() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialType = searchParams.get('type') === 'tv' ? 'tv' : 'movie';
  const initialGenres = (searchParams.get('genres') || '')
    .split(',')
    .map(Number)
    .filter(Boolean)
    .slice(0, 4);

  const [mediaType, setMediaType] = useState(initialType);
  const [selectedIds, setSelectedIds] = useState(initialGenres);
  const [matchMode, setMatchMode] = useState('all'); // 'all' | 'any'

  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const reqRef = useRef(0);

  const dictionary = mediaType === 'tv' ? TV_GENRE_LIST : MOVIE_GENRE_LIST;

  useEffect(() => {
    document.title = 'Genre Blender — ThiraiView';
  }, []);

  const switchMediaType = (nextType) => {
    setMediaType(nextType);
    setSelectedIds([]);
    setSearchParams({ type: nextType }, { replace: true });
  };

  const toggleGenre = (id) => {
    setSelectedIds((prev) => {
      let next;
      if (prev.includes(id)) {
        next = prev.filter((g) => g !== id);
      } else if (prev.length >= 4) {
        return prev;
      } else {
        next = [...prev, id];
      }
      const params = new URLSearchParams();
      params.set('type', mediaType);
      if (next.length > 0) params.set('genres', next.join(','));
      setSearchParams(params, { replace: true });
      return next;
    });
  };

  const loadResults = () => {
    const reqId = ++reqRef.current;
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    const promise =
      selectedIds.length === 0
        ? fetchCollection('popular', { mediaType }, { signal: controller.signal })
        : fetchByGenres(
            { ids: selectedIds.join(','), match: matchMode, type: mediaType },
            { signal: controller.signal }
          );

    promise
      .then((res) => {
        if (reqRef.current !== reqId) return;
        setResults(res || []);
        setLoading(false);
      })
      .catch((err) => {
        if (reqRef.current !== reqId || err?.code === 'ERR_CANCELED') return;
        setError('Could not blend genres right now.');
        setLoading(false);
      });

    return () => controller.abort();
  };

  useEffect(() => {
    return loadResults();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mediaType, selectedIds, matchMode]);

  return (
    <RouteShell className="max-w-[1480px] mx-auto px-4 sm:px-6 min-[1121px]:px-[6vw] py-10 pb-24 space-y-8">
      <header className="space-y-2">
        <p className="eyebrow">Up to 4 Genres</p>
        <h1 className="font-display text-5xl sm:text-7xl text-[#fbf7ef]">GENRE BLENDER</h1>
        <p className="text-sm text-[#b5b6ba] max-w-2xl">
          Combine up to four genres using intersection (All) or union (Any) across movies or TV series.
        </p>
      </header>

      <section className="rounded-2xl bg-[#151617] border border-white/10 p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex gap-2" role="group" aria-label="Media type">
            {['movie', 'tv'].map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={mediaType === t}
                onClick={() => switchMediaType(t)}
                className={`px-4 py-2 rounded-full text-xs font-bold min-h-[38px] ${
                  mediaType === t ? 'bg-[#ffad61] text-[#101414]' : 'bg-[#0c0d0e] text-[#fbf7ef] border border-white/15'
                }`}
              >
                {t === 'movie' ? 'Movies' : 'TV Series'}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-[#b5b6ba] mr-1">
              Selected ({selectedIds.length}/4):
            </span>
            {['all', 'any'].map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={matchMode === m}
                onClick={() => setMatchMode(m)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold min-h-[36px] ${
                  matchMode === m ? 'bg-[#ffad61] text-[#101414]' : 'bg-[#0c0d0e] text-[#fbf7ef] border border-white/15'
                }`}
              >
                {m === 'all' ? 'All (Intersection)' : 'Any (Union)'}
              </button>
            ))}
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSelectedIds([]);
                  setSearchParams({ type: mediaType }, { replace: true });
                }}
                className="btn-ghost text-xs min-h-[36px] px-3"
              >
                <RotateCcw size={13} aria-hidden="true" />
                <span>Reset</span>
              </button>
            )}
          </div>
        </div>

        <div className="flex flex-wrap gap-2" role="group" aria-label="Select genres">
          {dictionary.map((g) => {
            const active = selectedIds.includes(g.id);
            const disabled = !active && selectedIds.length >= 4;
            return (
              <button
                key={g.id}
                type="button"
                aria-pressed={active}
                disabled={disabled}
                onClick={() => toggleGenre(g.id)}
                className={`px-4 py-2 rounded-full text-xs font-bold transition-colors min-h-[38px] ${
                  active
                    ? 'bg-[#ffad61] text-[#101414]'
                    : 'bg-[#0c0d0e] text-[#fbf7ef] border border-white/15 hover:border-[#ffad61]'
                } disabled:opacity-40`}
              >
                {g.name}
              </button>
            );
          })}
        </div>
      </section>

      {loading ? (
        <CardGridSkeleton count={8} aspect="portrait" />
      ) : error ? (
        <SectionError title="Genre blender failed" message={error} onRetry={loadResults} />
      ) : results.length === 0 ? (
        <EmptyState
          title="No titles match all selected genres"
          message={
            matchMode === 'all' && selectedIds.length > 1
              ? 'This combination has no intersection. Try switching to Any (Union) or removing a genre.'
              : 'No titles matched this genre selection.'
          }
          actionLabel={matchMode === 'all' ? 'Switch to Any' : 'Reset'}
          onAction={() => (matchMode === 'all' ? setMatchMode('any') : setSelectedIds([]))}
        />
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          {results.map((item) => (
            <MediaCard
              key={item.key}
              item={item}
              aspect="portrait"
              subtitle={item.matchedGenres?.length ? `Matches: ${item.matchedGenres.join(', ')}` : null}
            />
          ))}
        </div>
      )}
    </RouteShell>
  );
}
