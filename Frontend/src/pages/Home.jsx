import React, { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  Smile,
  Columns2,
  Shuffle,
  UsersRound,
  ArrowRight,
  Clock,
  Film,
  Tv,
} from 'lucide-react';
import { fetchCollection, fetchMovieDetail, fetchTimeSlot } from '../api/catalogApi';
import { useSession } from '../context/SessionContext';
import { getBackdropUrl, getPosterUrl, formatRuntime } from '../utils/media';
import HeroBanner from '../components/HeroBanner';
import MediaCard from '../components/MediaCard';
import { CardGridSkeleton, SectionError, RouteShell } from '../components/StateViews';
import { EASE_CINEMA } from '../motion/variants';

const QUICK_MINUTES = [90, 120, 150];

const DISCOVER_SHORTCUTS = [
  {
    to: '/moods',
    title: 'Mood explorer',
    desc: 'Match Tense, Reflective, Curious, Adrenaline or Uplifting picks.',
    icon: Smile,
  },
  {
    to: '/compare',
    title: 'Compare',
    desc: 'Line up two to four films or series side by side.',
    icon: Columns2,
  },
  {
    to: '/surprise',
    title: 'Surprise me',
    desc: 'Spin a blind or revealed pick from the live catalogue.',
    icon: Shuffle,
  },
  {
    to: '/cast-mixer',
    title: 'Cast mixer',
    desc: 'Combine actors and directors to uncover shared credits.',
    icon: UsersRound,
  },
];

export default function Home() {
  const {
    preferences,
    effectiveMotion,
    curtainPlayed,
    setCurtainPlayed,
    premiereKeys,
    setPremiereKeys,
  } = useSession();

  const [showCurtain, setShowCurtain] = useState(() => !curtainPlayed && effectiveMotion);

  const [premiereItems, setPremiereItems] = useState([]);
  const [premiereLoading, setPremiereLoading] = useState(true);
  const [premiereError, setPremiereError] = useState(null);

  const [indianItems, setIndianItems] = useState([]);
  const [indianLoading, setIndianLoading] = useState(true);
  const [indianError, setIndianError] = useState(null);

  const [spotlight, setSpotlight] = useState(null); // { director, film }

  const [quickMinutes, setQuickMinutes] = useState(120);
  const [deckItems, setDeckItems] = useState([]);
  const [deckLoading, setDeckLoading] = useState(true);
  const [deckError, setDeckError] = useState(null);

  const [seriesItems, setSeriesItems] = useState([]);
  const [seriesLoading, setSeriesLoading] = useState(true);
  const [seriesError, setSeriesError] = useState(null);

  useEffect(() => {
    document.title = 'ThiraiView — Cinema Discovery';
    if (!curtainPlayed) {
      setCurtainPlayed(true);
    }
  }, [curtainPlayed, setCurtainPlayed]);

  useEffect(() => {
    if (!effectiveMotion) {
      setShowCurtain(false);
    }
  }, [effectiveMotion]);

  const loadPremiereAndIndian = useCallback(async (signal) => {
    setPremiereLoading(true);
    setPremiereError(null);
    setIndianLoading(true);
    setIndianError(null);

    const [trendRes, indRes] = await Promise.allSettled([
      fetchCollection('trending', { region: preferences.region }, { signal }),
      fetchCollection('indian', { region: preferences.region }, { signal }),
    ]);

    if (trendRes.status === 'fulfilled') {
      const candidates = (trendRes.value || []).filter((m) => m.backdropPath || m.posterPath);
      let chosen = [];
      if (premiereKeys.length > 0) {
        const byKey = new Map(candidates.map((c) => [c.key, c]));
        chosen = premiereKeys.map((k) => byKey.get(k)).filter(Boolean);
      }
      if (chosen.length === 0) {
        chosen = candidates.slice(0, 4);
        if (chosen.length > 0) {
          setPremiereKeys(chosen.map((c) => c.key));
        }
      }
      setPremiereItems(chosen);
      setPremiereLoading(false);

      // Hydrate spotlight from first Indian or trending film
      const spotlightCandidate = (indRes.status === 'fulfilled' && indRes.value?.[0]) || chosen[0];
      if (spotlightCandidate) {
        fetchMovieDetail(spotlightCandidate.sourceId, { region: preferences.region, signal })
          .then((detail) => {
            if (detail?.directors?.[0]) {
              setSpotlight({ director: detail.directors[0], film: detail });
            }
          })
          .catch(() => {});
      }
    } else if (trendRes.reason?.code !== 'ERR_CANCELED') {
      setPremiereError('Could not load tonight’s premiere.');
      setPremiereLoading(false);
    }

    if (indRes.status === 'fulfilled') {
      setIndianItems((indRes.value || []).slice(0, 4));
      setIndianLoading(false);
    } else if (indRes.reason?.code !== 'ERR_CANCELED') {
      setIndianError('Could not load Indian cinema highlights.');
      setIndianLoading(false);
    }
  }, [preferences.region, premiereKeys, setPremiereKeys]);

  const loadSeries = useCallback(async (signal) => {
    setSeriesLoading(true);
    setSeriesError(null);
    try {
      const data = await fetchCollection('trending', { mediaType: 'tv', region: preferences.region }, { signal });
      setSeriesItems((data || []).slice(0, 4));
      setSeriesLoading(false);
    } catch (err) {
      if (err?.code === 'ERR_CANCELED') return;
      setSeriesError('Could not load series in focus.');
      setSeriesLoading(false);
    }
  }, [preferences.region]);

  useEffect(() => {
    const controller = new AbortController();
    loadPremiereAndIndian(controller.signal);
    loadSeries(controller.signal);
    return () => controller.abort();
  }, [loadPremiereAndIndian, loadSeries]);

  useEffect(() => {
    const controller = new AbortController();
    setDeckLoading(true);
    setDeckError(null);
    fetchTimeSlot(
      {
        minutesAvailable: quickMinutes,
        buffer: 0,
        grace: false,
        mode: 'single',
        region: preferences.region,
        language: preferences.preferredLanguage,
      },
      { signal: controller.signal }
    )
      .then((res) => {
        const fitting = (res.results || [])
          .filter((m) => m.runtime && m.runtime <= quickMinutes)
          .sort((a, b) => b.runtime - a.runtime)
          .slice(0, 3);
        setDeckItems(fitting);
        setDeckLoading(false);
      })
      .catch((err) => {
        if (err?.code === 'ERR_CANCELED') return;
        setDeckError('Could not load timed picks.');
        setDeckLoading(false);
      });
    return () => controller.abort();
  }, [quickMinutes, preferences.region, preferences.preferredLanguage]);

  return (
    <RouteShell className="pb-24">
      {/* First-visit Opening Curtain (pointer-inert) */}
      {showCurtain && (
        <div className="fixed inset-0 z-50 pointer-events-none" aria-hidden="true">
          <motion.div
            initial={{ y: '0%' }}
            animate={{ y: '-105%' }}
            transition={{ duration: 1.2, ease: EASE_CINEMA }}
            onAnimationComplete={() => setShowCurtain(false)}
            className="absolute top-0 left-0 right-0 h-[50vh] bg-[#0c0d0e]"
          />
          <motion.div
            initial={{ y: '0%' }}
            animate={{ y: '105%' }}
            transition={{ duration: 1.2, ease: EASE_CINEMA }}
            className="absolute bottom-0 left-0 right-0 h-[50vh] bg-[#0c0d0e]"
          />
        </div>
      )}

      {/* 1. Cinematic Premiere */}
      <HeroBanner
        items={premiereItems}
        loading={premiereLoading}
        error={premiereError}
        onRetry={() => loadPremiereAndIndian()}
      />

      <div className="max-w-[1480px] mx-auto px-4 sm:px-6 min-[1121px]:px-[6vw] space-y-16 sm:space-y-20 mt-14">
        {/* 2. Across India */}
        <section aria-labelledby="across-india-heading">
          <div className="flex items-end justify-between gap-4 mb-6">
            <div>
              <p className="eyebrow mb-1">Regional Cinema</p>
              <h2 id="across-india-heading" className="font-display text-4xl sm:text-5xl text-[#fbf7ef]">
                ACROSS INDIA
              </h2>
            </div>
            <Link to="/regional" className="inline-flex items-center gap-1.5 text-sm font-bold text-[#ffad61] hover:underline">
              <span>View all</span>
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>

          {indianLoading ? (
            <CardGridSkeleton count={4} aspect="landscape" />
          ) : indianError ? (
            <SectionError title="Across India unavailable" message={indianError} onRetry={() => loadPremiereAndIndian()} />
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
              {indianItems.map((item) => (
                <MediaCard key={item.key} item={item} aspect="responsive" />
              ))}
            </div>
          )}
        </section>

        {/* 3. Director Spotlight */}
        {spotlight && (
          <section aria-labelledby="director-spotlight-heading" className="grid grid-cols-1 md:grid-cols-2 gap-8 md:gap-12 items-center">
            <div className="order-2 md:order-1 space-y-4">
              <p className="eyebrow">Director Spotlight / {spotlight.director.name}</p>
              <h2 id="director-spotlight-heading" className="font-display text-4xl sm:text-6xl text-[#fbf7ef]">
                {spotlight.film.title}
              </h2>
              <p className="text-sm sm:text-base text-[#b5b6ba] leading-relaxed max-w-[48ch]">
                {spotlight.film.overview || `Directed by ${spotlight.director.name}. Explore the filmography and full production details.`}
              </p>
              <div className="pt-2 flex flex-wrap gap-3">
                <Link to={`/people/${spotlight.director.id}`} className="cta-amber">
                  Meet the director
                </Link>
                <Link to={`/movies/${spotlight.film.sourceId}`} className="btn-ghost">
                  Film details
                </Link>
              </div>
            </div>

            <motion.div
              className="order-1 md:order-2 flex justify-center md:justify-end"
              initial={effectiveMotion ? { opacity: 0, y: 24 } : false}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, amount: 0.25 }}
              transition={{ duration: effectiveMotion ? 0.9 : 0, ease: EASE_CINEMA }}
            >
              <Link
                to={`/movies/${spotlight.film.sourceId}`}
                aria-label={`Explore ${spotlight.film.title}`}
                className="block w-full max-w-[380px] aspect-[3/4] arch-clip border border-white/15 bg-[#151617]"
              >
                {getPosterUrl(spotlight.film.posterPath, 'w780') || getBackdropUrl(spotlight.film.backdropPath, 'w780') ? (
                  <img
                    src={getPosterUrl(spotlight.film.posterPath, 'w780') || getBackdropUrl(spotlight.film.backdropPath, 'w780')}
                    alt={spotlight.film.title}
                    loading="lazy"
                    className="w-full h-full object-cover hover:scale-[1.03] transition-transform duration-300"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center">
                    <Film size={48} className="text-[#ffad61]/50" aria-hidden="true" />
                  </div>
                )}
              </Link>
            </motion.div>
          </section>
        )}

        {/* 4. What Fits Tonight (Interactive Fanned Poster Deck) */}
        <section
          aria-labelledby="what-fits-heading"
          className="rounded-3xl bg-[#151617] border border-white/10 p-6 sm:p-10 grid grid-cols-1 lg:grid-cols-2 gap-10 items-center"
        >
          <div className="space-y-5">
            <div>
              <p className="eyebrow mb-1">Time Finder · Strict Fit</p>
              <h2 id="what-fits-heading" className="font-display text-4xl sm:text-6xl text-[#fbf7ef]">
                WHAT FITS TONIGHT?
              </h2>
              <p className="text-sm text-[#b5b6ba] mt-2 max-w-[44ch]">
                Exact runtime matching with zero hidden buffer. Pick your window to preview up to three films that finish on time.
              </p>
            </div>

            <div className="flex flex-wrap gap-2.5" role="group" aria-label="Select available minutes">
              {QUICK_MINUTES.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  aria-pressed={quickMinutes === mins}
                  onClick={() => setQuickMinutes(mins)}
                  className={`px-5 py-2.5 rounded-full text-sm font-bold transition-colors min-h-[44px] ${
                    quickMinutes === mins
                      ? 'bg-[#ffad61] text-[#101414]'
                      : 'bg-[#0c0d0e] text-[#fbf7ef] border border-white/15 hover:border-[#ffad61]'
                  }`}
                >
                  {mins} min
                </button>
              ))}
            </div>

            <div>
              <Link
                to={`/time-slot?minutes=${quickMinutes}&buffer=0`}
                className="cta-amber"
              >
                <Clock size={17} aria-hidden="true" />
                <span>Fine-tune my time</span>
              </Link>
            </div>
          </div>

          {/* Fanned Poster Deck */}
          <div className="relative min-h-[320px] sm:min-h-[360px] flex items-center justify-center overflow-hidden rounded-2xl bg-[#0c0d0e]/60 border border-white/5 p-4">
            {deckLoading ? (
              <div className="w-44 aspect-[2/3] rounded-xl bg-white/5 animate-pulse" aria-busy="true" />
            ) : deckError ? (
              <p className="text-sm text-[#b5b6ba] text-center">{deckError}</p>
            ) : deckItems.length === 0 ? (
              <div className="text-center max-w-xs space-y-2">
                <p className="text-sm font-bold text-[#fbf7ef]">No strict fit in {quickMinutes} min</p>
                <p className="text-xs text-[#b5b6ba]">
                  None of the sampled popular titles fit within {quickMinutes} minutes. Open Fine-tune my time to allow a 15-minute grace window or adjust filters.
                </p>
              </div>
            ) : (
              <div className="relative w-full h-[300px] sm:h-[330px] flex items-center justify-center">
                {deckItems.map((film, idx) => {
                  // idx 0 is foreground centered; rear cards fan left (-42%, -12deg) and right (+42%, +12deg)
                  const isFront = idx === 0;
                  const xOffset = isFront ? '0%' : idx === 1 ? '-42%' : '42%';
                  const rotateDeg = isFront ? 0 : idx === 1 ? -12 : 12;
                  const zIndex = isFront ? 30 : idx === 1 ? 20 : 10;
                  const poster = getPosterUrl(film.posterPath, 'w500');

                  return (
                    <motion.div
                      key={film.key}
                      initial={effectiveMotion ? { opacity: 0, y: 60, scale: 0.76 } : false}
                      animate={{
                        opacity: 1,
                        y: isFront ? 0 : 12,
                        x: xOffset,
                        rotate: rotateDeg,
                        scale: isFront ? 1 : 0.9,
                      }}
                      transition={{ duration: effectiveMotion ? 0.65 : 0, ease: EASE_CINEMA }}
                      style={{ zIndex }}
                      className="absolute w-40 sm:w-48 aspect-[2/3] rounded-xl overflow-hidden border border-white/20 bg-[#151617] shadow-2xl"
                    >
                      <Link
                        to={`/movies/${film.sourceId}`}
                        aria-label={`${film.title} (${formatRuntime(film.runtime)})`}
                        className="block w-full h-full group"
                      >
                        {poster ? (
                          <img src={poster} alt={film.title} className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300" />
                        ) : (
                          <div className="w-full h-full flex items-center justify-center p-3 text-center text-xs font-bold">
                            {film.title}
                          </div>
                        )}
                        <div className="absolute inset-x-0 bottom-0 p-2.5 bg-gradient-to-t from-black via-black/80 to-transparent">
                          <p className="text-xs font-bold text-[#fbf7ef] truncate">{film.title}</p>
                          <p className="text-[11px] font-bold text-[#ffad61]">{formatRuntime(film.runtime)}</p>
                        </div>
                      </Link>
                    </motion.div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* 5. More Ways to Discover */}
        <section aria-labelledby="more-ways-heading">
          <div className="flex items-end justify-between gap-4 mb-6">
            <div>
              <p className="eyebrow mb-1">Decision Tools</p>
              <h2 id="more-ways-heading" className="font-display text-4xl sm:text-5xl text-[#fbf7ef]">
                MORE WAYS TO DISCOVER
              </h2>
            </div>
            <Link to="/explore" className="inline-flex items-center gap-1.5 text-sm font-bold text-[#ffad61] hover:underline">
              <span>All 12 tools</span>
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            {DISCOVER_SHORTCUTS.map((tool) => {
              const Icon = tool.icon;
              return (
                <Link
                  key={tool.to}
                  to={tool.to}
                  className="rounded-2xl bg-[#151617] border border-white/10 hover:border-[#ffad61]/60 p-5 flex flex-col justify-between gap-4 transition-colors"
                >
                  <div className="w-11 h-11 rounded-full bg-[#ffad61]/15 text-[#ffad61] flex items-center justify-center">
                    <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
                  </div>
                  <div>
                    <h3 className="text-base font-bold text-[#fbf7ef]">{tool.title}</h3>
                    <p className="text-xs text-[#b5b6ba] mt-1 leading-relaxed">{tool.desc}</p>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>

        {/* 6. Series in Focus */}
        <section aria-labelledby="series-focus-heading">
          <div className="flex items-end justify-between gap-4 mb-6">
            <div>
              <p className="eyebrow mb-1">Television</p>
              <h2 id="series-focus-heading" className="font-display text-4xl sm:text-5xl text-[#fbf7ef]">
                SERIES IN FOCUS
              </h2>
            </div>
            <Link to="/series" className="inline-flex items-center gap-1.5 text-sm font-bold text-[#ffad61] hover:underline">
              <span>Browse all series</span>
              <ArrowRight size={16} aria-hidden="true" />
            </Link>
          </div>

          {seriesLoading ? (
            <CardGridSkeleton count={4} aspect="landscape" />
          ) : seriesError ? (
            <SectionError title="Series unavailable" message={seriesError} onRetry={() => loadSeries()} />
          ) : (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
              {seriesItems.map((item) => (
                <MediaCard key={item.key} item={item} aspect="responsive" />
              ))}
            </div>
          )}
        </section>
      </div>
    </RouteShell>
  );
}
