import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Search, X, Users, RefreshCw } from 'lucide-react';
import { fetchAutocomplete, fetchMultiByKeys } from '../api/catalogApi';
import { useSession } from '../context/SessionContext';
import {
  parseTypedKey,
  getDetailPath,
  getPosterUrl,
  formatRuntime,
  formatEpisodeRuntimeRange,
} from '../utils/media';
import { RouteShell, EmptyState } from '../components/StateViews';
import ShareAction from '../components/ShareAction';
import CapacityConflictModal from '../components/CapacityConflictModal';

export default function MovieComparator() {
  const { preferences, compareKeys, setCompareKeys, removeCompareKey, replaceCompareKey } = useSession();
  const [searchParams, setSearchParams] = useSearchParams();

  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [omittedNotice, setOmittedNotice] = useState(null);
  const [pendingReplaceKey, setPendingReplaceKey] = useState(null);

  useEffect(() => {
    document.title = 'Compare — ThiraiView';
  }, []);

  // Sync URL ?keys= -> SessionContext on mount
  useEffect(() => {
    const raw = searchParams.get('keys');
    if (!raw) return;
    const parts = raw.split(',').map((s) => s.trim()).filter(Boolean);
    const valid = [];
    const seen = new Set();
    let skipped = 0;

    for (const p of parts) {
      const parsed = parseTypedKey(p);
      if (parsed && !seen.has(parsed.key) && valid.length < 4) {
        seen.add(parsed.key);
        valid.push(parsed.key);
      } else {
        skipped += 1;
      }
    }
    if (skipped > 0) {
      setOmittedNotice(`${skipped} invalid, duplicate, or excess key(s) were omitted.`);
    }
    if (valid.length > 0) {
      setCompareKeys(valid);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Keep URL synced with compareKeys
  useEffect(() => {
    if (compareKeys.length > 0) {
      setSearchParams({ keys: compareKeys.join(',') }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  }, [compareKeys, setSearchParams]);

  // Hydrate compareKeys
  const hydrate = () => {
    if (compareKeys.length === 0) {
      setItems([]);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    fetchMultiByKeys(compareKeys, { region: preferences.region, signal: controller.signal })
      .then((res) => {
        setItems(res || []);
        setLoading(false);
      })
      .catch((err) => {
        if (err?.code === 'ERR_CANCELED') return;
        setLoading(false);
      });
    return () => controller.abort();
  };

  useEffect(() => {
    return hydrate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [compareKeys, preferences.region]);

  // Autocomplete
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSuggestions([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetchAutocomplete(trimmed, { type: 'multi', signal: controller.signal })
        .then((res) => setSuggestions(res || []))
        .catch(() => {});
    }, 220);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const handleSelectSuggestion = (item) => {
    setQuery('');
    setSuggestions([]);
    if (compareKeys.includes(item.key)) return;
    if (compareKeys.length >= 4) {
      setPendingReplaceKey(item.key);
      return;
    }
    setCompareKeys((prev) => [...prev, item.key]);
  };

  // Local comparison highlights (ties remain tied)
  const highlights = useMemo(() => {
    const validMovies = items.filter((i) => !i.unavailable && i.mediaType === 'movie' && typeof i.runtime === 'number');
    const minRuntime = validMovies.length >= 2 ? Math.min(...validMovies.map((m) => m.runtime)) : null;

    const rated = items.filter((i) => !i.unavailable && typeof i.voteAverage === 'number');
    const maxRating = rated.length >= 2 ? Math.max(...rated.map((r) => r.voteAverage)) : null;

    const prefLang = preferences.preferredLanguage !== 'all' ? preferences.preferredLanguage.split('-')[0] : null;
    return { minRuntime, maxRating, prefLang };
  }, [items, preferences.preferredLanguage]);

  return (
    <RouteShell className="max-w-[1480px] mx-auto px-4 sm:px-6 min-[1121px]:px-[6vw] py-10 pb-24 space-y-8">
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-2">
          <p className="eyebrow">Side-by-Side Decision</p>
          <h1 className="font-display text-5xl sm:text-7xl text-[#fbf7ef]">COMPARE</h1>
          <p className="text-sm text-[#b5b6ba]">
            Compare 2 to 4 films or TV series side by side, then share or send them straight to Movie Night.
          </p>
        </div>

        {compareKeys.length >= 2 && (
          <div className="flex flex-wrap gap-3">
            <ShareAction
              entity={{
                type: 'compare',
                keys: compareKeys,
                title: 'ThiraiView Comparison',
                text: `Compare ${items.filter((i) => !i.unavailable).map((i) => i.title).join(' vs ')} on ThiraiView`,
              }}
              variant="ghost"
              label="Share comparison"
            />
            <Link
              to={`/movie-night?keys=${compareKeys.join(',')}`}
              className="cta-amber"
            >
              <Users size={16} aria-hidden="true" />
              <span>Put to a vote</span>
            </Link>
          </div>
        )}
      </header>

      {/* Autocomplete Picker */}
      <section className="rounded-2xl bg-[#151617] border border-white/10 p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-xl">
            <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#b5b6ba]" aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Add a movie or series to compare (2–4 titles)…"
              aria-label="Search title to add to comparison"
              className="w-full rounded-full bg-[#0c0d0e] border border-white/15 focus:border-[#ffad61] pl-11 pr-4 py-3 text-sm text-[#fbf7ef]"
            />
            {suggestions.length > 0 && (
              <ul
                role="listbox"
                aria-label="Title suggestions"
                className="absolute z-30 mt-2 w-full rounded-2xl bg-[#151617] border border-white/15 shadow-2xl max-h-72 overflow-y-auto divide-y divide-white/10"
              >
                {suggestions.map((s) => (
                  <li key={s.key}>
                    <button
                      type="button"
                      onClick={() => handleSelectSuggestion(s)}
                      className="w-full flex items-center justify-between gap-3 p-3 text-left hover:bg-white/10"
                    >
                      <span className="text-sm font-bold text-[#fbf7ef]">{s.title}</span>
                      <span className="text-xs text-[#b5b6ba]">
                        {s.mediaType === 'tv' ? 'Series' : 'Film'} {s.year ? `· ${s.year}` : ''}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
          <span className="text-xs font-bold text-[#b5b6ba]">{compareKeys.length} / 4 selected</span>
        </div>

        {omittedNotice && (
          <p className="text-xs text-[#ffad61]">{omittedNotice}</p>
        )}
      </section>

      {compareKeys.length < 2 ? (
        <EmptyState
          title={compareKeys.length === 0 ? 'Pick at least two titles to compare' : 'Add one more title to compare'}
          message="Use the search box above or click Compare on any movie or series page."
        />
      ) : loading ? (
        <div className="h-72 rounded-2xl bg-[#151617] animate-pulse" aria-busy="true" />
      ) : (
        <div className="overflow-x-auto rounded-2xl bg-[#151617] border border-white/10" role="region" aria-label="Comparison table">
          <table className="w-full min-w-[680px] text-sm border-collapse text-left">
            <thead>
              <tr className="border-b border-white/15">
                <th scope="col" className="p-4 w-40 text-xs font-bold uppercase tracking-wider text-[#b5b6ba]">
                  Title
                </th>
                {items.map((item) => (
                  <th key={item.key} scope="col" className="p-4 align-top min-w-[180px]">
                    {item.unavailable ? (
                      <div className="space-y-2">
                        <p className="text-xs font-bold text-red-400">Unavailable ({item.key})</p>
                        <div className="flex gap-2">
                          <button type="button" onClick={hydrate} className="btn-ghost text-xs min-h-[32px] px-2.5">
                            <RefreshCw size={12} aria-hidden="true" />
                            <span>Retry</span>
                          </button>
                          <button type="button" onClick={() => removeCompareKey(item.key)} className="btn-ghost text-xs min-h-[32px] px-2.5">
                            Remove
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-2">
                        <Link to={getDetailPath(item)} className="group flex items-start gap-3">
                          {getPosterUrl(item.posterPath, 'w185') && (
                            <img
                              src={getPosterUrl(item.posterPath, 'w185')}
                              alt={item.title}
                              className="w-12 h-[72px] rounded object-cover shrink-0"
                            />
                          )}
                          <div>
                            <span className="font-bold text-[#fbf7ef] group-hover:text-[#ffad61] block leading-snug">
                              {item.title}
                            </span>
                            <span className="text-xs text-[#b5b6ba] font-normal">
                              {item.mediaType === 'tv' ? 'TV Series' : 'Film'}
                            </span>
                          </div>
                        </Link>
                        <button
                          type="button"
                          onClick={() => removeCompareKey(item.key)}
                          aria-label={`Remove ${item.title} from comparison`}
                          className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10 text-[#b5b6ba] shrink-0"
                        >
                          <X size={15} aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </th>
                ))}
              </tr>
            </thead>

            <tbody className="divide-y divide-white/10">
              <tr>
                <th scope="row" className="p-4 text-xs font-bold uppercase text-[#b5b6ba]">Runtime</th>
                {items.map((item) => {
                  if (item.unavailable) return <td key={item.key} className="p-4 text-[#b5b6ba]">—</td>;
                  const isShortest = item.mediaType === 'movie' && highlights.minRuntime !== null && item.runtime === highlights.minRuntime;
                  const label = item.mediaType === 'tv'
                    ? formatEpisodeRuntimeRange(item.episodeRuntimeRange) || 'Unknown'
                    : formatRuntime(item.runtime) || 'Unknown';
                  return (
                    <td key={item.key} className="p-4">
                      <span className="font-semibold text-[#fbf7ef]">{label}</span>
                      {isShortest && (
                        <span className="ml-2 px-2 py-0.5 rounded-full bg-[#ffad61]/20 text-[#ffad61] text-[10px] font-bold">
                          Shortest film
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>

              <tr>
                <th scope="row" className="p-4 text-xs font-bold uppercase text-[#b5b6ba]">Rating</th>
                {items.map((item) => {
                  if (item.unavailable) return <td key={item.key} className="p-4 text-[#b5b6ba]">—</td>;
                  const isHighest = highlights.maxRating !== null && item.voteAverage === highlights.maxRating;
                  return (
                    <td key={item.key} className="p-4">
                      {item.voteAverage !== null ? (
                        <>
                          <span className="font-bold text-[#fbf7ef]">{item.voteAverage.toFixed(1)}/10</span>
                          <span className="text-xs text-[#b5b6ba] ml-1">({item.voteCount.toLocaleString()})</span>
                          {isHighest && (
                            <span className="ml-2 px-2 py-0.5 rounded-full bg-[#ffad61]/20 text-[#ffad61] text-[10px] font-bold">
                              Higher rated
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="text-[#b5b6ba]">Unknown</span>
                      )}
                    </td>
                  );
                })}
              </tr>

              <tr>
                <th scope="row" className="p-4 text-xs font-bold uppercase text-[#b5b6ba]">Year</th>
                {items.map((item) => (
                  <td key={item.key} className="p-4 text-[#fbf7ef]">
                    {item.unavailable ? '—' : item.year || 'Unknown'}
                  </td>
                ))}
              </tr>

              <tr>
                <th scope="row" className="p-4 text-xs font-bold uppercase text-[#b5b6ba]">Language</th>
                {items.map((item) => {
                  if (item.unavailable) return <td key={item.key} className="p-4 text-[#b5b6ba]">—</td>;
                  const langMatch = highlights.prefLang && item.originalLanguage === highlights.prefLang;
                  return (
                    <td key={item.key} className="p-4">
                      <span className="text-[#fbf7ef]">{item.languageName || 'Unknown'}</span>
                      {langMatch && (
                        <span className="ml-2 px-2 py-0.5 rounded-full bg-[#ffad61]/20 text-[#ffad61] text-[10px] font-bold">
                          Language match
                        </span>
                      )}
                    </td>
                  );
                })}
              </tr>

              <tr>
                <th scope="row" className="p-4 text-xs font-bold uppercase text-[#b5b6ba]">Genres</th>
                {items.map((item) => (
                  <td key={item.key} className="p-4 text-[#b5b6ba] text-xs">
                    {item.unavailable ? '—' : item.genres?.map((g) => g.name).join(', ') || 'Unknown'}
                  </td>
                ))}
              </tr>

              <tr>
                <th scope="row" className="p-4 text-xs font-bold uppercase text-[#b5b6ba]">Director / Creator</th>
                {items.map((item) => {
                  if (item.unavailable) return <td key={item.key} className="p-4 text-[#b5b6ba]">—</td>;
                  const names = (item.directors?.length ? item.directors : item.creators || []).map((p) => p.name).join(', ');
                  return <td key={item.key} className="p-4 text-[#fbf7ef] text-xs">{names || 'Unknown'}</td>;
                })}
              </tr>

              <tr>
                <th scope="row" className="p-4 text-xs font-bold uppercase text-[#b5b6ba]">Availability ({preferences.region})</th>
                {items.map((item) => {
                  if (item.unavailable) return <td key={item.key} className="p-4 text-[#b5b6ba]">—</td>;
                  const offers = item.providerOffers;
                  const summary = offers?.available
                    ? [...(offers.flatrate || []), ...(offers.rent || []), ...(offers.buy || [])]
                        .slice(0, 3)
                        .map((p) => p.providerName)
                        .join(', ')
                    : 'No offers reported';
                  return <td key={item.key} className="p-4 text-xs text-[#b5b6ba]">{summary}</td>;
                })}
              </tr>
            </tbody>
          </table>
        </div>
      )}

      <CapacityConflictModal
        isOpen={pendingReplaceKey !== null}
        currentKeys={compareKeys}
        newTitle={pendingReplaceKey}
        onReplace={(oldKey) => {
          replaceCompareKey(oldKey, pendingReplaceKey);
          setPendingReplaceKey(null);
        }}
        onCancel={() => setPendingReplaceKey(null)}
      />
    </RouteShell>
  );
}
