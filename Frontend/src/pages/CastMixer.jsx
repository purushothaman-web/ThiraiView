import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Search, X, UserRound } from 'lucide-react';
import { searchPeople, fetchByCast, fetchPersonDetail } from '../api/catalogApi';
import { getProfileUrl } from '../utils/media';
import { RouteShell, CardGridSkeleton, SectionError, EmptyState } from '../components/StateViews';
import MediaCard from '../components/MediaCard';

export default function CastMixer() {
  const [searchParams, setSearchParams] = useSearchParams();
  const initialIds = (searchParams.get('ids') || '')
    .split(',')
    .map(Number)
    .filter((n) => Number.isInteger(n) && n > 0)
    .slice(0, 4);

  const [selectedPeople, setSelectedPeople] = useState([]);
  const [matchMode, setMatchMode] = useState('all'); // 'all' | 'any'
  const [mediaType, setMediaType] = useState('movie'); // 'movie' | 'tv'

  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  const reqRef = useRef(0);

  useEffect(() => {
    document.title = 'Cast Mixer — ThiraiView';
  }, []);

  // Hydrate initial ?ids= from PersonDetail
  useEffect(() => {
    if (initialIds.length === 0) return;
    Promise.allSettled(initialIds.map((id) => fetchPersonDetail(id))).then((settled) => {
      const hydrated = settled
        .filter((s) => s.status === 'fulfilled' && s.value)
        .map((s) => s.value);
      if (hydrated.length > 0) setSelectedPeople(hydrated);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Autocomplete people
  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSuggestions([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      searchPeople(trimmed, { signal: controller.signal })
        .then((res) => setSuggestions(res || []))
        .catch(() => {});
    }, 220);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  // Fetch credits when selection changes
  useEffect(() => {
    if (selectedPeople.length === 0) {
      setResults([]);
      setLoading(false);
      return;
    }
    const reqId = ++reqRef.current;
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    const idsStr = selectedPeople.map((p) => p.id).join(',');
    setSearchParams({ ids: idsStr }, { replace: true });

    fetchByCast(
      { ids: idsStr, match: matchMode, type: mediaType },
      { signal: controller.signal }
    )
      .then((res) => {
        if (reqRef.current !== reqId) return;
        setResults(res || []);
        setLoading(false);
      })
      .catch((err) => {
        if (reqRef.current !== reqId || err?.code === 'ERR_CANCELED') return;
        setError('Could not load shared credits.');
        setLoading(false);
      });

    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedPeople, matchMode, mediaType]);

  const addPerson = (person) => {
    if (selectedPeople.some((p) => p.id === person.id) || selectedPeople.length >= 4) return;
    setSelectedPeople((prev) => [...prev, person]);
    setQuery('');
    setSuggestions([]);
  };

  const removePerson = (id) => {
    const next = selectedPeople.filter((p) => p.id !== id);
    setSelectedPeople(next);
    if (next.length === 0) setSearchParams({}, { replace: true });
  };

  return (
    <RouteShell className="max-w-[1480px] mx-auto px-4 sm:px-6 min-[1121px]:px-[6vw] py-10 pb-24 space-y-8">
      <header className="space-y-2">
        <p className="eyebrow">Actors & Directors</p>
        <h1 className="font-display text-5xl sm:text-7xl text-[#fbf7ef]">CAST MIXER</h1>
        <p className="text-sm text-[#b5b6ba] max-w-2xl">
          Select up to four actors or directors to discover shared films or TV series.
        </p>
      </header>

      <section className="rounded-2xl bg-[#151617] border border-white/10 p-6 space-y-5">
        <div className="relative max-w-xl">
          <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#b5b6ba]" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            disabled={selectedPeople.length >= 4}
            placeholder={selectedPeople.length >= 4 ? 'Maximum 4 people selected' : 'Search actor or director…'}
            aria-label="Search actor or director"
            className="w-full rounded-full bg-[#0c0d0e] border border-white/15 focus:border-[#ffad61] pl-11 pr-4 py-3 text-sm text-[#fbf7ef]"
          />

          {suggestions.length > 0 && (
            <ul
              role="listbox"
              aria-label="Matching people"
              className="absolute z-30 mt-2 w-full rounded-2xl bg-[#151617] border border-white/15 shadow-2xl max-h-72 overflow-y-auto divide-y divide-white/10"
            >
              {suggestions.map((p) => {
                const avatar = getProfileUrl(p.profilePath, 'w185');
                return (
                  <li key={p.id}>
                    <button
                      type="button"
                      onClick={() => addPerson(p)}
                      className="w-full flex items-center gap-3 p-3 text-left hover:bg-white/10"
                    >
                      {avatar ? (
                        <img src={avatar} alt="" className="w-10 h-10 rounded-full object-cover shrink-0" />
                      ) : (
                        <div className="w-10 h-10 rounded-full bg-[#0c0d0e] flex items-center justify-center shrink-0">
                          <UserRound size={16} className="text-[#ffad61]" aria-hidden="true" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#fbf7ef] truncate">{p.name}</p>
                        <p className="text-xs text-[#b5b6ba] truncate">
                          {[p.knownForDepartment, p.knownFor].filter(Boolean).join(' · ')}
                        </p>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Selected Chips */}
        {selectedPeople.length > 0 && (
          <div className="flex flex-wrap gap-2.5">
            {selectedPeople.map((p) => (
              <div
                key={p.id}
                className="inline-flex items-center gap-2 rounded-full bg-[#0c0d0e] border border-[#ffad61]/50 pl-3 pr-1.5 py-1.5"
              >
                <Link to={`/people/${p.id}`} className="text-xs font-bold text-[#fbf7ef] hover:text-[#ffad61]">
                  {p.name}
                </Link>
                <button
                  type="button"
                  onClick={() => removePerson(p.id)}
                  aria-label={`Remove ${p.name}`}
                  className="w-6 h-6 rounded-full flex items-center justify-center hover:bg-white/15 text-[#b5b6ba]"
                >
                  <X size={14} aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 pt-3 border-t border-white/10">
          <div className="flex gap-2">
            {['movie', 'tv'].map((t) => (
              <button
                key={t}
                type="button"
                aria-pressed={mediaType === t}
                onClick={() => setMediaType(t)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold min-h-[36px] ${
                  mediaType === t ? 'bg-[#ffad61] text-[#101414]' : 'bg-[#0c0d0e] text-[#fbf7ef] border border-white/15'
                }`}
              >
                {t === 'movie' ? 'Movies' : 'TV Series'}
              </button>
            ))}
          </div>

          <div className="flex gap-2">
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
                {m === 'all' ? 'All selected' : 'Any selected'}
              </button>
            ))}
          </div>
        </div>
      </section>

      {selectedPeople.length === 0 ? (
        <EmptyState
          title="Pick at least one actor or director"
          message="Search above to add up to four people and explore their shared filmography."
        />
      ) : loading ? (
        <CardGridSkeleton count={8} aspect="portrait" />
      ) : error ? (
        <SectionError title="Could not load credits" message={error} />
      ) : results.length === 0 ? (
        <EmptyState
          title="No shared credits found"
          message={
            matchMode === 'all' && selectedPeople.length > 1
              ? 'These people do not appear together in the same title. Try switching to Any selected.'
              : 'No matching credits found.'
          }
          actionLabel={matchMode === 'all' ? 'Switch to Any selected' : 'Clear all'}
          onAction={() => (matchMode === 'all' ? setMatchMode('any') : setSelectedPeople([]))}
        />
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          {results.map((item) => (
            <MediaCard
              key={item.key}
              item={item}
              aspect="portrait"
              subtitle={
                item.matchedPeople?.length
                  ? item.matchedPeople.map((mp) => `${mp.name} (${mp.roles?.join(', ') || 'Credit'})`).join(' · ')
                  : null
              }
            />
          ))}
        </div>
      )}
    </RouteShell>
  );
}
