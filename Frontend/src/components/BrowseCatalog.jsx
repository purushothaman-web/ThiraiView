import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { fetchBrowse } from '../api/catalogApi';
import { useSession } from '../context/SessionContext';
import { LANGUAGE_OPTIONS } from '../utils/media';
import { RouteShell, CardGridSkeleton, SectionError, EmptyState } from './StateViews';
import MediaCard from './MediaCard';

const SORT_OPTIONS = [
  { id: 'featured', label: 'Featured' },
  { id: 'newest', label: 'Newest first' },
  { id: 'rating', label: 'Top rated' },
  { id: 'shortest', label: 'Shortest (loaded subset)' },
];

export default function BrowseCatalog({
  catalogType = 'movie',
  eyebrow = 'Catalogue',
  title = 'MOVIES',
  description = '',
  crossLinks = [],
}) {
  const { preferences } = useSession();
  const [searchParams, setSearchParams] = useSearchParams();

  const urlLang = searchParams.get('language');
  const activeLanguage = urlLang || preferences.preferredLanguage || 'all';
  const activeSort = searchParams.get('sort') || 'featured';
  const activeYear = searchParams.get('year') || '';

  const [items, setItems] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalResults, setTotalResults] = useState(null);
  const [classificationNote, setClassificationNote] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState(null);

  const reqRef = useRef(0);

  const updateFilter = (key, value) => {
    const next = new URLSearchParams(searchParams);
    if (!value || value === 'all' || value === 'featured') {
      next.delete(key);
    } else {
      next.set(key, value);
    }
    setSearchParams(next, { replace: true });
  };

  const resetFilters = () => {
    setSearchParams({}, { replace: true });
  };

  const loadPage = async (targetPage, append = false) => {
    const reqId = ++reqRef.current;
    const controller = new AbortController();
    if (append) setLoadingMore(true);
    else setLoading(true);
    setError(null);

    try {
      const data = await fetchBrowse(
        {
          type: catalogType,
          language: activeLanguage,
          sort: activeSort,
          year: activeYear || undefined,
          region: preferences.region,
          page: targetPage,
        },
        { signal: controller.signal }
      );
      if (reqRef.current !== reqId) return;

      setPage(data.page || targetPage);
      setTotalPages(data.totalPages || 1);
      setTotalResults(data.totalResults ?? null);
      setClassificationNote(data.classificationNote || null);

      if (append) {
        setItems((prev) => {
          const seen = new Set(prev.map((i) => i.key));
          const merged = [...prev];
          for (const item of data.results || []) {
            if (!seen.has(item.key)) {
              seen.add(item.key);
              merged.push(item);
            }
          }
          return merged;
        });
      } else {
        setItems(data.results || []);
      }
      setLoading(false);
      setLoadingMore(false);
    } catch (err) {
      if (reqRef.current !== reqId || err?.code === 'ERR_CANCELED') return;
      setError('Could not load titles for this view.');
      setLoading(false);
      setLoadingMore(false);
    }

    return () => controller.abort();
  };

  useEffect(() => {
    document.title = `${title} — ThiraiView`;
    const cleanupPromise = loadPage(1, false);
    return () => {
      reqRef.current += 1;
      if (typeof cleanupPromise === 'function') cleanupPromise();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [catalogType, activeLanguage, activeSort, activeYear, preferences.region]);

  return (
    <RouteShell className="max-w-[1480px] mx-auto px-4 sm:px-6 min-[1121px]:px-[6vw] py-10 pb-24 space-y-8">
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-2">
          <p className="eyebrow">{eyebrow}</p>
          <h1 className="font-display text-5xl sm:text-7xl text-[#fbf7ef]">{title}</h1>
          {description && <p className="text-sm text-[#b5b6ba] max-w-2xl">{description}</p>}
          {classificationNote && (
            <p className="text-xs text-[#ffad61]/90">{classificationNote}</p>
          )}
        </div>

        {crossLinks.length > 0 && (
          <div className="flex flex-wrap gap-2">
            {crossLinks.map((lnk) => (
              <Link key={lnk.to} to={lnk.to} className="btn-ghost text-xs min-h-[38px]">
                {lnk.label}
              </Link>
            ))}
          </div>
        )}
      </header>

      {/* Filter & Sort Controls */}
      <div className="rounded-2xl bg-[#151617] border border-white/10 p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2">
            <label htmlFor="browse-lang" className="text-xs font-bold text-[#b5b6ba]">
              Language
            </label>
            <select
              id="browse-lang"
              value={activeLanguage}
              onChange={(e) => updateFilter('language', e.target.value)}
              className="rounded-lg bg-[#0c0d0e] border border-white/15 px-3 py-2 text-sm text-[#fbf7ef] min-h-[40px]"
            >
              {LANGUAGE_OPTIONS.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </select>
          </div>

          <div className="flex items-center gap-2">
            <label htmlFor="browse-sort" className="text-xs font-bold text-[#b5b6ba]">
              Sort
            </label>
            <select
              id="browse-sort"
              value={activeSort}
              onChange={(e) => updateFilter('sort', e.target.value)}
              className="rounded-lg bg-[#0c0d0e] border border-white/15 px-3 py-2 text-sm text-[#fbf7ef] min-h-[40px]"
            >
              {SORT_OPTIONS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>

          {activeYear && (
            <button
              type="button"
              onClick={() => updateFilter('year', '')}
              className="px-3 py-1.5 rounded-full bg-[#ffad61]/15 text-[#ffad61] text-xs font-bold"
            >
              Year: {activeYear} ×
            </button>
          )}
        </div>

        <div className="text-xs text-[#b5b6ba] font-semibold">
          {totalResults !== null ? `${totalResults.toLocaleString()} results` : ''}
        </div>
      </div>

      {/* Grid */}
      {loading ? (
        <CardGridSkeleton count={8} aspect="portrait" />
      ) : error && items.length === 0 ? (
        <SectionError title="Catalogue unavailable" message={error} onRetry={() => loadPage(1, false)} />
      ) : items.length === 0 ? (
        <EmptyState
          title="No titles match these filters"
          message="Try resetting the language or year filter to see more titles."
          actionLabel="Reset filters"
          onAction={resetFilters}
        />
      ) : (
        <>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
            {items.map((item) => (
              <MediaCard key={item.key} item={item} aspect="portrait" />
            ))}
          </div>

          {error && (
            <SectionError title="Could not load more" message={error} onRetry={() => loadPage(page + 1, true)} />
          )}

          {page < totalPages && (
            <div className="flex justify-center pt-4">
              <button
                type="button"
                disabled={loadingMore}
                onClick={() => loadPage(page + 1, true)}
                className="cta-amber disabled:opacity-60"
              >
                {loadingMore ? 'Loading more…' : 'Load more'}
              </button>
            </div>
          )}
        </>
      )}
    </RouteShell>
  );
}
