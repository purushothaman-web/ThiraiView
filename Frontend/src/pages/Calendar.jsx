import React, { useState, useEffect, useMemo } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, CalendarDays } from 'lucide-react';
import { fetchCalendar } from '../api/catalogApi';
import { useSession } from '../context/SessionContext';
import { REGION_OPTIONS, formatDateOnly, getDetailPath, getPosterUrl } from '../utils/media';
import { RouteShell, CardGridSkeleton, SectionError, EmptyState } from '../components/StateViews';
import ShareAction from '../components/ShareAction';

function getCurrentMonthStr() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function shiftMonth(monthStr, delta) {
  const [y, m] = monthStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1 + delta, 1));
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
}

function formatMonthLabel(monthStr) {
  const [y, m] = monthStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, 1));
  return dt.toLocaleDateString('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
}

export default function Calendar() {
  const { preferences, updatePreferences } = useSession();
  const [searchParams, setSearchParams] = useSearchParams();

  const initialMonth = searchParams.get('month');
  const validMonth = initialMonth && /^[0-9]{4}-(0[1-9]|1[0-2])$/.test(initialMonth)
    ? initialMonth
    : getCurrentMonthStr();

  const region = searchParams.get('region') || preferences.region || 'IN';

  const [month, setMonth] = useState(validMonth);
  const [entries, setEntries] = useState([]);
  const [warnings, setWarnings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    document.title = `Release Calendar (${formatMonthLabel(month)}) — ThiraiView`;
  }, [month]);

  const loadCalendar = (targetMonth, targetRegion) => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    fetchCalendar({ month: targetMonth, region: targetRegion }, { signal: controller.signal })
      .then((res) => {
        setEntries(res.results || []);
        setWarnings(res.warnings || []);
        setLoading(false);
      })
      .catch((err) => {
        if (err?.code === 'ERR_CANCELED') return;
        setError('Could not load release calendar.');
        setLoading(false);
      });
    return () => controller.abort();
  };

  useEffect(() => {
    setSearchParams({ month, region }, { replace: true });
    return loadCalendar(month, region);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [month, region]);

  const groupedByDay = useMemo(() => {
    const map = new Map();
    for (const item of entries) {
      if (!item.eventDate) continue;
      if (!map.has(item.eventDate)) map.set(item.eventDate, []);
      map.get(item.eventDate).push(item);
    }
    return Array.from(map.entries());
  }, [entries]);

  return (
    <RouteShell className="max-w-[1480px] mx-auto px-4 sm:px-6 min-[1121px]:px-[6vw] py-10 pb-24 space-y-8">
      <header className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-2">
          <p className="eyebrow">Upcoming & Regional Dates</p>
          <h1 className="font-display text-5xl sm:text-7xl text-[#fbf7ef]">RELEASE CALENDAR</h1>
          <p className="text-sm text-[#b5b6ba] max-w-2xl">
            Regional theatrical dates and original TV premiere dates. Schedule dates do not imply current streaming availability.
          </p>
        </div>

        <ShareAction
          entity={{
            type: 'calendar',
            month,
            region,
            title: `ThiraiView Release Calendar — ${formatMonthLabel(month)} (${region})`,
            eventDate: month,
          }}
          variant="ghost"
          label="Share month"
        />
      </header>

      {/* Controls */}
      <div className="rounded-2xl bg-[#151617] border border-white/10 p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMonth((m) => shiftMonth(m, -1))}
            aria-label="Previous month"
            className="w-10 h-10 rounded-full bg-[#0c0d0e] border border-white/15 hover:border-[#ffad61] flex items-center justify-center"
          >
            <ChevronLeft size={18} aria-hidden="true" />
          </button>

          <span className="font-display text-2xl sm:text-3xl px-3 text-[#fbf7ef] min-w-[180px] text-center">
            {formatMonthLabel(month)}
          </span>

          <button
            type="button"
            onClick={() => setMonth((m) => shiftMonth(m, 1))}
            aria-label="Next month"
            className="w-10 h-10 rounded-full bg-[#0c0d0e] border border-white/15 hover:border-[#ffad61] flex items-center justify-center"
          >
            <ChevronRight size={18} aria-hidden="true" />
          </button>

          <button
            type="button"
            onClick={() => setMonth(getCurrentMonthStr())}
            className="btn-ghost text-xs min-h-[38px] ml-2"
          >
            Today
          </button>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="calendar-region" className="text-xs font-bold text-[#b5b6ba]">
            Region
          </label>
          <select
            id="calendar-region"
            value={region}
            onChange={(e) => {
              const r = e.target.value;
              updatePreferences({ region: r });
              setSearchParams({ month, region: r }, { replace: true });
            }}
            className="rounded-lg bg-[#0c0d0e] border border-white/15 px-3 py-2 text-sm text-[#fbf7ef] min-h-[40px]"
          >
            {REGION_OPTIONS.map((r) => (
              <option key={r.code} value={r.code}>
                {r.label}
              </option>
            ))}
          </select>
        </div>
      </div>

      {warnings.length > 0 && (
        <div className="rounded-xl bg-[#ffad61]/10 border border-[#ffad61]/30 px-4 py-3 text-xs text-[#ffad61]">
          {warnings.join(' ')}
        </div>
      )}

      {loading ? (
        <CardGridSkeleton count={6} aspect="landscape" />
      ) : error ? (
        <SectionError title="Calendar unavailable" message={error} onRetry={() => loadCalendar(month, region)} />
      ) : groupedByDay.length === 0 ? (
        <EmptyState
          title={`No dated releases for ${formatMonthLabel(month)}`}
          message="Try another month or switch regions."
          actionLabel="Jump to current month"
          onAction={() => setMonth(getCurrentMonthStr())}
        />
      ) : (
        <div className="space-y-8">
          {groupedByDay.map(([dateStr, dayItems]) => (
            <section key={dateStr} aria-label={formatDateOnly(dateStr)} className="space-y-3">
              <div className="flex items-center gap-2 border-b border-white/10 pb-2">
                <CalendarDays size={16} className="text-[#ffad61]" aria-hidden="true" />
                <h2 className="text-sm font-bold uppercase tracking-wider text-[#fbf7ef]">
                  {formatDateOnly(dateStr, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}
                </h2>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                {dayItems.map((item) => {
                  const poster = getPosterUrl(item.posterPath, 'w185');
                  return (
                    <article
                      key={`${item.key}-${dateStr}`}
                      className="rounded-xl bg-[#151617] border border-white/10 p-3.5 flex items-center gap-3.5 justify-between"
                    >
                      <Link to={getDetailPath(item)} className="flex items-center gap-3.5 min-w-0 flex-1 group">
                        {poster ? (
                          <img src={poster} alt={item.title} className="w-12 h-[72px] rounded-md object-cover shrink-0" loading="lazy" />
                        ) : (
                          <div className="w-12 h-[72px] rounded-md bg-[#0c0d0e] shrink-0" />
                        )}
                        <div className="min-w-0">
                          <p className="text-sm font-bold text-[#fbf7ef] group-hover:text-[#ffad61] truncate">
                            {item.title}
                          </p>
                          <p className="text-xs text-[#ffad61] font-semibold mt-0.5">{item.eventKind}</p>
                          <p className="text-[11px] text-[#b5b6ba] mt-0.5">{item.dateBasis}</p>
                        </div>
                      </Link>

                      <ShareAction
                        entity={{
                          type: item.mediaType === 'tv' ? 'series' : 'movie',
                          sourceId: item.sourceId,
                          title: item.title,
                          text: `${item.title} (${item.eventKind} on ${item.eventDate}) on ThiraiView`,
                        }}
                        variant="icon"
                        className="!w-9 !h-9 shrink-0"
                      />
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </RouteShell>
  );
}
