import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import { ChevronLeft, ChevronRight, Shuffle, RefreshCw, Film } from 'lucide-react';
import { getBackdropUrl, getPosterUrl, formatRuntime, hasNonLatinScript } from '../utils/media';
import { useSession } from '../context/SessionContext';
import ShareAction from './ShareAction';
import { EASE_CINEMA } from '../motion/variants';

export default function HeroBanner({
  items = [],
  loading = false,
  error = null,
  onRetry,
}) {
  const { effectiveMotion } = useSession();
  const [activeIndex, setActiveIndex] = useState(0);
  const [failedImages, setFailedImages] = useState(() => new Set());
  const touchStartX = useRef(null);

  const count = items.length;
  const safeIndex = count > 0 ? activeIndex % count : 0;
  const active = count > 0 ? items[safeIndex] : null;

  useEffect(() => {
    if (activeIndex >= count && count > 0) {
      setActiveIndex(0);
    }
  }, [count, activeIndex]);

  const goPrev = () => {
    if (count <= 1) return;
    setActiveIndex((i) => (i - 1 + count) % count);
  };

  const goNext = () => {
    if (count <= 1) return;
    setActiveIndex((i) => (i + 1) % count);
  };

  const handleKeyDown = (e) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      goPrev();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      goNext();
    }
  };

  const handleTouchStart = (e) => {
    touchStartX.current = e.touches?.[0]?.clientX ?? null;
  };

  const handleTouchEnd = (e) => {
    if (touchStartX.current === null) return;
    const endX = e.changedTouches?.[0]?.clientX ?? null;
    if (endX === null) return;
    const diff = touchStartX.current - endX;
    if (Math.abs(diff) > 40) {
      if (diff > 0) goNext();
      else goPrev();
    }
    touchStartX.current = null;
  };

  if (loading) {
    return (
      <section
        aria-label="Tonight's premiere"
        className="relative min-h-[76svh] md:min-h-[82svh] bg-[#151617] animate-pulse flex items-end pb-14"
      >
        <div className="w-full max-w-[1480px] mx-auto px-4 sm:px-6 min-[1121px]:px-[6vw] space-y-4">
          <div className="h-3 w-36 bg-white/10 rounded" />
          <div className="h-16 w-2/3 max-w-xl bg-white/10 rounded" />
          <div className="h-4 w-1/2 max-w-md bg-white/10 rounded" />
        </div>
      </section>
    );
  }

  if (error || !active) {
    return (
      <section
        aria-label="Tonight's premiere"
        className="relative min-h-[60svh] bg-[#151617] border-b border-white/10 flex items-center pt-24 pb-12"
      >
        <div className="w-full max-w-[1480px] mx-auto px-4 sm:px-6 min-[1121px]:px-[6vw]">
          <p className="eyebrow mb-2">Tonight&apos;s Premiere</p>
          <h1 className="font-display text-5xl sm:text-7xl text-[#fbf7ef] mb-3">
            CINEMA DISCOVERY
          </h1>
          <p className="text-sm text-[#b5b6ba] max-w-md mb-6">
            {error || 'Featured premiere titles are temporarily unavailable. You can retry or explore the catalogue below.'}
          </p>
          <div className="flex flex-wrap gap-3">
            {onRetry && (
              <button type="button" onClick={onRetry} className="cta-amber">
                <RefreshCw size={16} aria-hidden="true" />
                <span>Retry premiere</span>
              </button>
            )}
            <Link to="/explore" className="btn-ghost">
              Explore tools
            </Link>
          </div>
        </div>
      </section>
    );
  }

  const rawBackdrop = getBackdropUrl(active.backdropPath, 'w1280') || getPosterUrl(active.posterPath, 'w780');
  const backdropUrl = rawBackdrop && !failedImages.has(active.key) ? rawBackdrop : null;
  const runtimeLabel = formatRuntime(active.runtime);
  const primaryGenre = active.genres?.[0]?.name || null;
  const nonLatin = hasNonLatinScript(active.title);
  const ordinal = `${String(safeIndex + 1).padStart(2, '0')} / ${String(count).padStart(2, '0')}`;

  return (
    <section
      aria-label="Tonight's premiere"
      tabIndex={0}
      onKeyDown={handleKeyDown}
      onTouchStart={handleTouchStart}
      onTouchEnd={handleTouchEnd}
      className="relative min-h-[76svh] md:min-h-[82svh] flex items-end pt-24 pb-20 md:pb-12 overflow-hidden bg-[#0c0d0e] focus:outline-none"
    >
      <AnimatePresence mode="sync">
        {backdropUrl ? (
          <motion.img
            key={active.key}
            src={backdropUrl}
            alt=""
            aria-hidden="true"
            fetchPriority="high"
            onError={() => setFailedImages((prev) => new Set(prev).add(active.key))}
            initial={effectiveMotion ? { opacity: 0 } : false}
            animate={{ opacity: 0.78 }}
            exit={effectiveMotion ? { opacity: 0 } : undefined}
            transition={{ duration: effectiveMotion ? 0.45 : 0, ease: EASE_CINEMA }}
            className="absolute inset-0 w-full h-[62svh] md:h-full object-cover object-center md:object-[70%_25%]"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-[#1b1917] via-[#0c0d0e] to-[#0c0d0e] flex items-center justify-end pr-[10vw] opacity-40">
            <Film size={120} strokeWidth={1} className="text-[#ffad61]/30" aria-hidden="true" />
          </div>
        )}
      </AnimatePresence>

      {/* Independent contrast scrims */}
      <div className="absolute inset-0 bg-gradient-to-r from-[#0c0d0e] via-[#0c0d0e]/75 to-transparent pointer-events-none" />
      <div className="absolute inset-0 bg-gradient-to-t from-[#0c0d0e] via-[#0c0d0e]/30 to-[#0c0d0e]/45 pointer-events-none" />

      <div className="relative z-10 w-full max-w-[1480px] mx-auto px-4 sm:px-6 min-[1121px]:px-[6vw] flex flex-col lg:flex-row lg:items-end justify-between gap-8 pt-[20svh] md:pt-0">
        {/* Left copy block */}
        <div className="max-w-[540px]">
          <p className="eyebrow mb-2.5">Tonight&apos;s Premiere</p>

          <AnimatePresence mode="wait">
            <motion.div
              key={active.key}
              initial={effectiveMotion ? { opacity: 0, y: 14 } : false}
              animate={{ opacity: 1, y: 0 }}
              exit={effectiveMotion ? { opacity: 0, y: -8 } : undefined}
              transition={{ duration: effectiveMotion ? 0.5 : 0, ease: EASE_CINEMA }}
            >
              <h1
                className={`font-display text-[clamp(48px,8.5vw,136px)] text-[#fbf7ef] break-words ${
                  nonLatin ? '' : 'font-display-latin'
                }`}
              >
                {active.title}
              </h1>

              <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-[#b5b6ba] mt-3">
                {active.languageName && <span className="text-[#fbf7ef] font-semibold">{active.languageName}</span>}
                {primaryGenre && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{primaryGenre}</span>
                  </>
                )}
                {runtimeLabel && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{runtimeLabel}</span>
                  </>
                )}
                {active.year && (
                  <>
                    <span aria-hidden="true">·</span>
                    <span>{active.year}</span>
                  </>
                )}
              </div>

              {active.overview && (
                <p className="text-sm sm:text-base text-[#fbf7ef]/85 leading-relaxed mt-4 max-w-[430px] line-clamp-3">
                  {active.overview}
                </p>
              )}
            </motion.div>
          </AnimatePresence>

          <div className="mt-6 flex flex-wrap items-center gap-3">
            <Link to={`/movies/${active.sourceId}`} className="cta-amber">
              Explore film
            </Link>

            <ShareAction
              entity={{
                type: 'movie',
                sourceId: active.sourceId,
                title: active.title,
                text: `Tonight's premiere on ThiraiView: ${active.title}`,
              }}
              variant="icon"
            />

            <Link
              to="/surprise"
              aria-label="Surprise me with a random pick"
              title="Surprise me"
              className="inline-flex items-center justify-center w-11 h-11 rounded-full bg-white/10 hover:bg-white/20 border border-white/15 text-[#fbf7ef] transition-colors"
            >
              <Shuffle size={18} strokeWidth={1.8} aria-hidden="true" />
            </Link>
          </div>
        </div>

        {/* Right carousel controls + thumbnails */}
        {count > 1 && (
          <div className="flex flex-col items-start lg:items-end gap-3 shrink-0">
            <div className="flex items-center gap-3">
              <span className="text-xs font-bold tracking-widest text-[#b5b6ba] tabular-nums">
                {ordinal}
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={goPrev}
                  aria-label="Previous premiere film"
                  className="w-10 h-10 rounded-full bg-[#151617]/80 hover:bg-white/20 border border-white/15 flex items-center justify-center text-[#fbf7ef]"
                >
                  <ChevronLeft size={18} aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={goNext}
                  aria-label="Next premiere film"
                  className="w-10 h-10 rounded-full bg-[#151617]/80 hover:bg-white/20 border border-white/15 flex items-center justify-center text-[#fbf7ef]"
                >
                  <ChevronRight size={18} aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2.5 overflow-x-auto max-w-full pb-1" role="tablist" aria-label="Select premiere film">
              {items.map((item, idx) => {
                const isSelected = idx === safeIndex;
                const thumbUrl = getBackdropUrl(item.backdropPath, 'w300') || getPosterUrl(item.posterPath, 'w185');
                return (
                  <button
                    key={item.key}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    aria-label={`Show ${item.title}`}
                    onClick={() => setActiveIndex(idx)}
                    className={`relative w-24 sm:w-28 aspect-[1.52/1] rounded-lg overflow-hidden border-2 transition-all shrink-0 ${
                      isSelected
                        ? 'border-[#ffad61] scale-[1.03]'
                        : 'border-white/15 opacity-70 hover:opacity-100'
                    }`}
                  >
                    {thumbUrl ? (
                      <img src={thumbUrl} alt="" className="w-full h-full object-cover" />
                    ) : (
                      <div className="w-full h-full bg-[#151617] flex items-center justify-center text-[10px] px-1 text-[#b5b6ba]">
                        {item.title}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
