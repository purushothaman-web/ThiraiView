import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Search as SearchIcon, X, UserRound } from 'lucide-react';
import { searchCatalog, searchPeople } from '../api/catalogApi';
import { useSession } from '../context/SessionContext';
import { getProfileUrl } from '../utils/media';
import { RouteShell, CardGridSkeleton, SectionError, EmptyState } from '../components/StateViews';
import MediaCard from '../components/MediaCard';

export default function Search() {
  const { preferences } = useSession();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialQuery = searchParams.get('q') || '';

  const [inputValue, setInputValue] = useState(initialQuery);
  const [isComposing, setIsComposing] = useState(false);

  const [titles, setTitles] = useState([]);
  const [people, setPeople] = useState([]);
  const [loading, setLoading] = useState(false);
  const [titleError, setTitleError] = useState(null);
  const [peopleError, setPeopleError] = useState(null);

  const inputRef = useRef(null);
  const reqRef = useRef(0);

  useEffect(() => {
    document.title = 'Search — ThiraiView';
    inputRef.current?.focus();
  }, []);

  const executeSearch = async (rawQuery) => {
    const trimmed = rawQuery.trim();
    if (!trimmed) {
      setTitles([]);
      setPeople([]);
      setTitleError(null);
      setPeopleError(null);
      setLoading(false);
      return;
    }

    const reqId = ++reqRef.current;
    const controller = new AbortController();
    setLoading(true);
    setTitleError(null);
    setPeopleError(null);

    const [multiRes, peopleRes] = await Promise.allSettled([
      searchCatalog({ q: trimmed, type: 'multi', region: preferences.region }, { signal: controller.signal }),
      searchPeople(trimmed, { signal: controller.signal }),
    ]);

    if (reqRef.current !== reqId) return;

    if (multiRes.status === 'fulfilled') {
      setTitles(multiRes.value?.results || []);
    } else if (multiRes.reason?.code !== 'ERR_CANCELED') {
      setTitleError('Could not load title results.');
    }

    if (peopleRes.status === 'fulfilled') {
      setPeople(peopleRes.value || []);
    } else if (peopleRes.reason?.code !== 'ERR_CANCELED') {
      setPeopleError('Could not load people results.');
    }

    setLoading(false);
  };

  useEffect(() => {
    if (isComposing) return;
    const trimmed = inputValue.trim();
    const timer = setTimeout(() => {
      const next = new URLSearchParams(searchParams);
      if (trimmed) next.set('q', trimmed);
      else next.delete('q');
      setSearchParams(next, { replace: true });
      executeSearch(trimmed);
    }, 250);

    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inputValue, isComposing, preferences.region]);

  const movies = titles.filter((t) => t.mediaType === 'movie');
  const series = titles.filter((t) => t.mediaType === 'tv');
  const hasQuery = inputValue.trim().length > 0;

  return (
    <RouteShell className="max-w-[1480px] mx-auto px-4 sm:px-6 min-[1121px]:px-[6vw] py-10 pb-24 space-y-10">
      <header className="space-y-4">
        <p className="eyebrow">Catalogue Search</p>
        <h1 className="font-display text-5xl sm:text-7xl text-[#fbf7ef]">SEARCH</h1>

        <div className="relative max-w-2xl">
          <SearchIcon
            size={20}
            className="absolute left-4 top-1/2 -translate-y-1/2 text-[#b5b6ba] pointer-events-none"
            aria-hidden="true"
          />
          <input
            ref={inputRef}
            type="search"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            onCompositionStart={() => setIsComposing(true)}
            onCompositionEnd={(e) => {
              setIsComposing(false);
              setInputValue(e.currentTarget.value);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                setInputValue('');
              }
            }}
            placeholder="Search movies, series, actors, directors (any script)…"
            aria-label="Search catalogue"
            className="w-full rounded-full bg-[#151617] border border-white/20 focus:border-[#ffad61] pl-12 pr-12 py-3.5 text-base text-[#fbf7ef] placeholder:text-[#b5b6ba]/70"
          />
          {inputValue && (
            <button
              type="button"
              onClick={() => {
                setInputValue('');
                inputRef.current?.focus();
              }}
              aria-label="Clear search"
              className="absolute right-3 top-1/2 -translate-y-1/2 w-9 h-9 rounded-full flex items-center justify-center hover:bg-white/10 text-[#b5b6ba]"
            >
              <X size={18} aria-hidden="true" />
            </button>
          )}
        </div>
      </header>

      {!hasQuery ? (
        <section aria-label="Browse suggestions" className="space-y-4">
          <p className="text-sm text-[#b5b6ba]">Try searching for a film, series, or person—or jump straight to a browse shelf:</p>
          <div className="flex flex-wrap gap-2.5">
            <Link to="/regional?language=ta" className="btn-ghost text-xs">Tamil cinema</Link>
            <Link to="/regional?language=ml" className="btn-ghost text-xs">Malayalam cinema</Link>
            <Link to="/anime" className="btn-ghost text-xs">Anime</Link>
            <Link to="/time-slot" className="btn-ghost text-xs">Time finder</Link>
            <Link to="/moods" className="btn-ghost text-xs">Mood explorer</Link>
          </div>
        </section>
      ) : loading ? (
        <CardGridSkeleton count={8} aspect="portrait" />
      ) : (
        <div className="space-y-12">
          {/* People Results */}
          {peopleError ? (
            <SectionError title="People search unavailable" message={peopleError} onRetry={() => executeSearch(inputValue)} />
          ) : people.length > 0 && (
            <section aria-labelledby="search-people-heading" className="space-y-4">
              <h2 id="search-people-heading" className="font-display text-3xl text-[#fbf7ef]">
                PEOPLE ({people.length})
              </h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {people.map((p) => {
                  const avatar = getProfileUrl(p.profilePath, 'w185');
                  return (
                    <Link
                      key={p.id}
                      to={`/people/${p.id}`}
                      className="flex items-center gap-3.5 rounded-xl bg-[#151617] border border-white/10 hover:border-[#ffad61]/60 p-3.5 transition-colors"
                    >
                      {avatar ? (
                        <img src={avatar} alt={p.name} className="w-12 h-12 rounded-full object-cover shrink-0" />
                      ) : (
                        <div className="w-12 h-12 rounded-full bg-[#0c0d0e] flex items-center justify-center text-[#ffad61] shrink-0">
                          <UserRound size={20} aria-hidden="true" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-[#fbf7ef] truncate">{p.name}</p>
                        {p.knownForDepartment && (
                          <p className="text-xs text-[#ffad61]">{p.knownForDepartment}</p>
                        )}
                        {p.knownFor && (
                          <p className="text-xs text-[#b5b6ba] truncate">{p.knownFor}</p>
                        )}
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          )}

          {/* Movies */}
          {titleError ? (
            <SectionError title="Title search unavailable" message={titleError} onRetry={() => executeSearch(inputValue)} />
          ) : (
            <>
              {movies.length > 0 && (
                <section aria-labelledby="search-movies-heading" className="space-y-4">
                  <h2 id="search-movies-heading" className="font-display text-3xl text-[#fbf7ef]">
                    MOVIES ({movies.length})
                  </h2>
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                    {movies.map((m) => (
                      <MediaCard key={m.key} item={m} aspect="portrait" />
                    ))}
                  </div>
                </section>
              )}

              {series.length > 0 && (
                <section aria-labelledby="search-series-heading" className="space-y-4">
                  <h2 id="search-series-heading" className="font-display text-3xl text-[#fbf7ef]">
                    TV SERIES ({series.length})
                  </h2>
                  <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
                    {series.map((s) => (
                      <MediaCard key={s.key} item={s} aspect="portrait" />
                    ))}
                  </div>
                </section>
              )}

              {movies.length === 0 && series.length === 0 && people.length === 0 && (
                <EmptyState
                  title={`No matches for "${inputValue.trim()}"`}
                  message="Check the spelling, try an original title, or clear the search to browse by language or mood."
                  actionLabel="Clear search"
                  onAction={() => setInputValue('')}
                />
              )}
            </>
          )}
        </div>
      )}
    </RouteShell>
  );
}
