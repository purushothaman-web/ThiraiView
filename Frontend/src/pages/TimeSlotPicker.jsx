import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Clock, ArrowLeftRight, AlertCircle, RefreshCw } from 'lucide-react';
import { fetchTimeSlot } from '../api/catalogApi';
import { useSession } from '../context/SessionContext';
import { computeMinutesBetween, formatClockFromOffset } from '../utils/timeUtils';
import { formatRuntime, getPosterUrl } from '../utils/media';
import { RouteShell, CardGridSkeleton, SectionError, EmptyState } from '../components/StateViews';
import MediaCard from '../components/MediaCard';

const PRESETS = [90, 120, 150, 180, 210, 240];
const BUFFERS = [0, 5, 10, 15, 30];

export default function TimeSlotPicker() {
  const { preferences, setTimeWindow } = useSession();
  const [searchParams] = useSearchParams();

  const urlMinutes = searchParams.get('minutes');
  const urlBuffer = searchParams.get('buffer');
  const pinnedKey = searchParams.get('pinned') || '';

  const initialMinutes = urlMinutes && /^[0-9]+$/.test(urlMinutes) ? Math.min(1440, Math.max(1, Number(urlMinutes))) : 120;
  const initialBuffer = urlBuffer !== null && /^[0-9]+$/.test(urlBuffer) ? Math.min(60, Math.max(0, Number(urlBuffer))) : 10;

  const [inputMode, setInputMode] = useState('duration'); // 'duration' | 'clock'
  const [minutes, setMinutes] = useState(initialMinutes);
  const [customInput, setCustomInput] = useState(String(initialMinutes));
  const [startTime, setStartTime] = useState('21:30');
  const [endTime, setEndTime] = useState('23:30');
  const [clockInfo, setClockInfo] = useState({ valid: true, minutes: 120, crossedMidnight: false });

  const [buffer, setBuffer] = useState(initialBuffer);
  const [grace, setGrace] = useState(false);
  const [mode, setMode] = useState('single'); // 'single' | 'pair'

  const [data, setData] = useState(null);
  const [swappedPairs, setSwappedPairs] = useState(() => new Set());
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const reqRef = useRef(0);

  useEffect(() => {
    document.title = 'Time Finder — ThiraiView';
  }, []);

  useEffect(() => {
    setTimeWindow({ minutes, buffer, grace });
  }, [minutes, buffer, grace, setTimeWindow]);

  const handleClockChange = (nextStart, nextEnd) => {
    setStartTime(nextStart);
    setEndTime(nextEnd);
    const res = computeMinutesBetween(nextStart, nextEnd);
    setClockInfo(res);
    if (res.valid) {
      setMinutes(res.minutes);
      setCustomInput(String(res.minutes));
    }
  };

  const handleCustomChange = (val) => {
    setCustomInput(val);
    if (/^[1-9][0-9]*$/.test(val.trim())) {
      const n = Number(val.trim());
      if (n >= 1 && n <= 1440) {
        setMinutes(n);
      }
    }
  };

  const loadPlan = () => {
    if (inputMode === 'clock' && !clockInfo.valid) return;
    if (!Number.isInteger(minutes) || minutes < 1 || minutes > 1440) return;

    const reqId = ++reqRef.current;
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    fetchTimeSlot(
      {
        minutesAvailable: minutes,
        buffer,
        grace,
        mode,
        region: preferences.region,
        language: preferences.preferredLanguage,
        pinnedKey: pinnedKey || undefined,
      },
      { signal: controller.signal }
    )
      .then((res) => {
        if (reqRef.current !== reqId) return;
        setData(res);
        setSwappedPairs(new Set());
        setLoading(false);
      })
      .catch((err) => {
        if (reqRef.current !== reqId || err?.code === 'ERR_CANCELED') return;
        setError(err?.response?.data?.error || 'Could not compute time-slot recommendations.');
        setLoading(false);
      });

    return () => controller.abort();
  };

  useEffect(() => {
    return loadPlan();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [minutes, buffer, grace, mode, preferences.region, preferences.preferredLanguage, pinnedKey]);

  const togglePairOrder = (pairKey) => {
    setSwappedPairs((prev) => {
      const next = new Set(prev);
      if (next.has(pairKey)) next.delete(pairKey);
      else next.add(pairKey);
      return next;
    });
  };

  const nowClock = new Date().toTimeString().slice(0, 5);
  const referenceStart = inputMode === 'clock' && clockInfo.valid ? startTime : nowClock;

  return (
    <RouteShell className="max-w-[1480px] mx-auto px-4 sm:px-6 min-[1121px]:px-[6vw] py-10 pb-24 space-y-8">
      <header className="space-y-2">
        <p className="eyebrow">Exact Runtime Planning</p>
        <h1 className="font-display text-5xl sm:text-7xl text-[#fbf7ef]">TIME FINDER</h1>
        <p className="text-sm text-[#b5b6ba] max-w-2xl">
          Match single films or double features to your exact window. No hidden overtime—every buffer and overrun is shown explicitly.
        </p>
      </header>

      {/* Controls Panel */}
      <section aria-label="Time window controls" className="rounded-2xl bg-[#151617] border border-white/10 p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Time input mode">
            <button
              type="button"
              aria-pressed={inputMode === 'duration'}
              onClick={() => setInputMode('duration')}
              className={`px-4 py-2 rounded-full text-xs font-bold min-h-[38px] ${
                inputMode === 'duration' ? 'bg-[#ffad61] text-[#101414]' : 'bg-[#0c0d0e] text-[#fbf7ef] border border-white/15'
              }`}
            >
              Duration presets
            </button>
            <button
              type="button"
              aria-pressed={inputMode === 'clock'}
              onClick={() => setInputMode('clock')}
              className={`px-4 py-2 rounded-full text-xs font-bold min-h-[38px] ${
                inputMode === 'clock' ? 'bg-[#ffad61] text-[#101414]' : 'bg-[#0c0d0e] text-[#fbf7ef] border border-white/15'
              }`}
            >
              Start & Finish time
            </button>
          </div>

          <div className="flex flex-wrap gap-2" role="group" aria-label="Feature mode">
            <button
              type="button"
              aria-pressed={mode === 'single'}
              onClick={() => setMode('single')}
              className={`px-4 py-2 rounded-full text-xs font-bold min-h-[38px] ${
                mode === 'single' ? 'bg-[#ffad61] text-[#101414]' : 'bg-[#0c0d0e] text-[#fbf7ef] border border-white/15'
              }`}
            >
              Single film
            </button>
            <button
              type="button"
              aria-pressed={mode === 'pair'}
              onClick={() => setMode('pair')}
              className={`px-4 py-2 rounded-full text-xs font-bold min-h-[38px] ${
                mode === 'pair' ? 'bg-[#ffad61] text-[#101414]' : 'bg-[#0c0d0e] text-[#fbf7ef] border border-white/15'
              }`}
            >
              Double feature
            </button>
          </div>
        </div>

        {inputMode === 'duration' ? (
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((p) => (
                <button
                  key={p}
                  type="button"
                  aria-pressed={minutes === p}
                  onClick={() => {
                    setMinutes(p);
                    setCustomInput(String(p));
                  }}
                  className={`px-4 py-2 rounded-full text-sm font-bold min-h-[42px] ${
                    minutes === p ? 'bg-[#ffad61] text-[#101414]' : 'bg-[#0c0d0e] text-[#fbf7ef] border border-white/15 hover:border-[#ffad61]'
                  }`}
                >
                  {p} min
                </button>
              ))}
            </div>

            <div className="flex items-center gap-2 ml-auto">
              <label htmlFor="custom-minutes" className="text-xs font-bold text-[#b5b6ba]">
                Custom (min)
              </label>
              <input
                id="custom-minutes"
                type="number"
                min={1}
                max={1440}
                value={customInput}
                onChange={(e) => handleCustomChange(e.target.value)}
                className="w-24 rounded-lg bg-[#0c0d0e] border border-white/15 px-3 py-2 text-sm text-[#fbf7ef]"
              />
            </div>
          </div>
        ) : (
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2">
              <label htmlFor="start-clock" className="text-xs font-bold text-[#b5b6ba]">Start</label>
              <input
                id="start-clock"
                type="time"
                value={startTime}
                onChange={(e) => handleClockChange(e.target.value, endTime)}
                className="rounded-lg bg-[#0c0d0e] border border-white/15 px-3 py-2 text-sm text-[#fbf7ef]"
              />
            </div>
            <div className="flex items-center gap-2">
              <label htmlFor="end-clock" className="text-xs font-bold text-[#b5b6ba]">Finish</label>
              <input
                id="end-clock"
                type="time"
                value={endTime}
                onChange={(e) => handleClockChange(startTime, e.target.value)}
                className="rounded-lg bg-[#0c0d0e] border border-white/15 px-3 py-2 text-sm text-[#fbf7ef]"
              />
            </div>

            {clockInfo.valid ? (
              <span className="text-sm font-bold text-[#ffad61]">
                {clockInfo.minutes} min available
                {clockInfo.crossedMidnight && ' (+1 day)'}
              </span>
            ) : (
              <span className="text-xs font-semibold text-red-400">{clockInfo.error}</span>
            )}
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-4 pt-4 border-t border-white/10">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold text-[#b5b6ba] mr-1">
              {mode === 'pair' ? 'Intermission buffer:' : 'Buffer:'}
            </span>
            {BUFFERS.map((b) => (
              <button
                key={b}
                type="button"
                aria-pressed={buffer === b}
                onClick={() => setBuffer(b)}
                className={`px-3 py-1.5 rounded-full text-xs font-bold min-h-[36px] ${
                  buffer === b ? 'bg-[#ffad61] text-[#101414]' : 'bg-[#0c0d0e] text-[#fbf7ef] border border-white/15'
                }`}
              >
                {b} min
              </button>
            ))}
          </div>

          <label className="inline-flex items-center gap-2.5 text-sm font-semibold text-[#fbf7ef] cursor-pointer">
            <input
              type="checkbox"
              checked={grace}
              onChange={(e) => setGrace(e.target.checked)}
              className="w-4 h-4 accent-[#ffad61]"
            />
            <span>Allow 15 min over</span>
          </label>
        </div>
      </section>

      {/* Pinned Title Check */}
      {data?.pinned && (
        <section aria-label="Pinned title check" className="rounded-2xl bg-[#151617] border border-[#ffad61]/40 p-5">
          <p className="eyebrow mb-1">Pinned Title Check</p>
          {data.pinned.unavailable ? (
            <div className="flex items-center gap-2 text-sm text-[#b5b6ba]">
              <AlertCircle size={16} className="text-[#ffad61]" aria-hidden="true" />
              <span>{data.pinned.reason}</span>
            </div>
          ) : (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div>
                <h2 className="text-lg font-bold text-[#fbf7ef]">{data.pinned.title}</h2>
                <p className="text-xs text-[#b5b6ba] mt-0.5">
                  Runtime: {data.pinned.runtime ? `${formatRuntime(data.pinned.runtime)} (${data.pinned.runtime}m)` : 'Unknown'} · Buffer: {buffer}m
                </p>
              </div>
              <div className="text-sm font-bold text-[#ffad61]">
                {data.pinned.fit?.valid ? data.pinned.fit.reason : 'Fit cannot be verified (runtime unknown)'}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Results */}
      {loading ? (
        <CardGridSkeleton count={8} aspect="portrait" />
      ) : error ? (
        <SectionError title="Time planning failed" message={error} onRetry={loadPlan} />
      ) : mode === 'pair' ? (
        data?.pairs?.length > 0 ? (
          <div className="space-y-4">
            <p className="text-xs text-[#b5b6ba]">{data.coverage?.note}</p>
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {data.pairs.map((pair) => {
                const swapped = swappedPairs.has(pair.pairKey);
                const first = swapped ? pair.second : pair.first;
                const second = swapped ? pair.first : pair.second;
                const finish = formatClockFromOffset(referenceStart, pair.requiredMinutes);

                return (
                  <article key={pair.pairKey} className="rounded-2xl bg-[#151617] border border-white/10 p-5 space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-xs font-bold text-[#ffad61]">{pair.fitReason}</span>
                      <button
                        type="button"
                        onClick={() => togglePairOrder(pair.pairKey)}
                        className="btn-ghost text-xs min-h-[34px] px-3"
                      >
                        <ArrowLeftRight size={14} aria-hidden="true" />
                        <span>Swap order</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-2 gap-3">
                      {[first, second].map((film, i) => (
                        <Link
                          key={film.key}
                          to={`/movies/${film.sourceId}`}
                          className="flex items-center gap-3 rounded-xl bg-[#0c0d0e] border border-white/10 hover:border-[#ffad61] p-2.5"
                        >
                          {getPosterUrl(film.posterPath, 'w185') && (
                            <img
                              src={getPosterUrl(film.posterPath, 'w185')}
                              alt={film.title}
                              className="w-11 h-16 rounded object-cover shrink-0"
                            />
                          )}
                          <div className="min-w-0">
                            <p className="text-[10px] font-bold uppercase text-[#b5b6ba]">Feature {i + 1}</p>
                            <p className="text-sm font-bold text-[#fbf7ef] truncate">{film.title}</p>
                            <p className="text-xs text-[#ffad61]">{formatRuntime(film.runtime)}</p>
                          </div>
                        </Link>
                      ))}
                    </div>

                    <div className="text-xs text-[#b5b6ba] flex flex-wrap justify-between gap-2 pt-2 border-t border-white/10">
                      <span>
                        {first.runtime}m + {pair.intermissionMinutes}m break + {second.runtime}m = {pair.requiredMinutes}m
                      </span>
                      {finish && (
                        <span>
                          Est. finish: <strong className="text-[#fbf7ef]">{finish.time}{finish.nextDay ? ' (+1 day)' : ''}</strong>
                        </span>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        ) : (
          <EmptyState
            title="No double features fit this window"
            message="Try increasing your available minutes, reducing the intermission buffer, or enabling the 15-minute grace toggle."
            actionLabel="Switch to Single film"
            onAction={() => setMode('single')}
          />
        )
      ) : data?.results?.length > 0 ? (
        <div className="space-y-4">
          <p className="text-xs text-[#b5b6ba]">{data.coverage?.note}</p>
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
            {data.results.map((film) => {
              const finish = formatClockFromOffset(referenceStart, film.requiredMinutes);
              return (
                <MediaCard
                  key={film.key}
                  item={film}
                  aspect="portrait"
                  subtitle={`${film.fitReason}${finish ? ` · Ends ${finish.time}${finish.nextDay ? ' (+1d)' : ''}` : ''}`}
                />
              );
            })}
          </div>
        </div>
      ) : (
        <EmptyState
          title={`No sampled films fit in ${minutes} minutes`}
          message="Try allowing 15 minutes over, lowering your buffer, or choosing a longer window."
          actionLabel="Allow 15 min over"
          onAction={() => setGrace(true)}
        />
      )}
    </RouteShell>
  );
}
