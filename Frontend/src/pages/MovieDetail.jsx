import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useNavigate, useLocation, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Columns2,
  UserPlus,
  Play,
  Clock,
  RefreshCw,
  Film,
  Check,
  AlertCircle,
} from 'lucide-react';
import { fetchMovieDetail, fetchMovieDNA } from '../api/catalogApi';
import { useSession } from '../context/SessionContext';
import {
  getBackdropUrl,
  getPosterUrl,
  formatRuntime,
  formatDateOnly,
  hasNonLatinScript,
} from '../utils/media';
import { RouteShell, CardGridSkeleton, SectionError } from '../components/StateViews';
import ShareAction from '../components/ShareAction';
import RadarChart from '../components/RadarChart';
import CastList from '../components/CastList';
import TrailerModal from '../components/TrailerModal';
import WatchProvidersSection from '../components/WatchProvidersSection';
import MediaCard from '../components/MediaCard';
import CapacityConflictModal from '../components/CapacityConflictModal';
import { useToastNotifications } from '../hooks/useToast';
import { EASE_CINEMA } from '../motion/variants';

export default function MovieDetail() {
  const { sourceId } = useParams();
  const navigate = useNavigate();
  const location = useLocation();
  const { showSuccess, showInfo } = useToastNotifications();
  const {
    preferences,
    updatePreferences,
    effectiveMotion,
    compareKeys,
    addCompareKey,
    replaceCompareKey,
    ballotKeys,
    addBallotKey,
    replaceBallotKey,
    ballotActiveVotes,
    setBallotActiveVotes,
    timeWindow,
  } = useSession();

  const isValidSourceId = typeof sourceId === 'string' && /^tmdb:[1-9][0-9]*$/.test(sourceId);
  const movieKey = isValidSourceId ? `movie:${sourceId.slice(5)}` : null;

  const [movie, setMovie] = useState(null);
  const [loading, setLoading] = useState(isValidSourceId);
  const [errorState, setErrorState] = useState(null); // { type: '404' | 'offline' | 'error', message }
  const [dna, setDna] = useState(null);
  const [dnaLoading, setDnaLoading] = useState(false);
  const [dnaError, setDnaError] = useState(null);

  const [overviewExpanded, setOverviewExpanded] = useState(false);
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [backdropFailed, setBackdropFailed] = useState(false);
  const [posterFailed, setPosterFailed] = useState(false);

  const [providerOffers, setProviderOffers] = useState(null);
  const [providerLoading, setProviderLoading] = useState(false);
  const [providerError, setProviderError] = useState(null);

  const [conflictModal, setConflictModal] = useState(null); // 'compare' | 'nominate' | null

  const requestIdRef = useRef(0);

  const loadMovie = useCallback(async (regionOverride) => {
    if (!isValidSourceId) return;
    const reqId = ++requestIdRef.current;
    const controller = new AbortController();

    setLoading(true);
    setErrorState(null);
    setDna(null);
    setDnaError(null);
    setOverviewExpanded(false);
    setTrailerOpen(false);
    setBackdropFailed(false);
    setPosterFailed(false);
    setProviderError(null);

    try {
      const activeRegion = regionOverride || preferences.region || 'IN';
      const data = await fetchMovieDetail(sourceId, { region: activeRegion, signal: controller.signal });
      if (requestIdRef.current !== reqId) return;

      setMovie(data);
      setProviderOffers(data.providerOffers || null);
      setLoading(false);

      document.title = `${data.title}${data.year ? ` (${data.year})` : ''} — ThiraiView`;

      // Load DNA independently so hero renders immediately
      setDnaLoading(true);
      fetchMovieDNA(sourceId, { signal: controller.signal })
        .then((dnaData) => {
          if (requestIdRef.current !== reqId) return;
          setDna(dnaData);
          setDnaLoading(false);
        })
        .catch(() => {
          if (requestIdRef.current !== reqId) return;
          setDnaError('Film DNA could not be computed right now.');
          setDnaLoading(false);
        });
    } catch (err) {
      if (requestIdRef.current !== reqId) return;
      if (err?.code === 'ERR_CANCELED') return;
      setLoading(false);
      if (err?.response?.status === 404) {
        setErrorState({ type: '404', message: 'This film could not be found in the catalogue.' });
      } else if (!err?.response) {
        setErrorState({ type: 'offline', message: 'Network unavailable. Check your connection and retry.' });
      } else {
        setErrorState({ type: 'error', message: err.response?.data?.error || 'Unable to load film details.' });
      }
    }

    return () => controller.abort();
  }, [isValidSourceId, sourceId, preferences.region]);

  useEffect(() => {
    setMovie(null);
    setProviderOffers(null);
    setTrailerOpen(false);
    if (!isValidSourceId) {
      setLoading(false);
      document.title = 'Invalid film link — ThiraiView';
      return;
    }
    const cleanupPromise = loadMovie();
    return () => {
      requestIdRef.current += 1;
      if (typeof cleanupPromise === 'function') cleanupPromise();
    };
  }, [sourceId, isValidSourceId, loadMovie]);

  const handleRegionChange = async (nextRegion) => {
    updatePreferences({ region: nextRegion });
    setProviderLoading(true);
    setProviderError(null);
    try {
      const data = await fetchMovieDetail(sourceId, { region: nextRegion });
      setProviderOffers(data.providerOffers || null);
    } catch {
      setProviderError(`Could not refresh availability for ${nextRegion}.`);
    } finally {
      setProviderLoading(false);
    }
  };

  const handleBack = () => {
    if (location.state?.from) {
      navigate(location.state.from);
    } else if (window.history.length > 1) {
      navigate(-1);
    } else {
      navigate('/movies');
    }
  };

  const handleCompare = () => {
    if (!movieKey) return;
    if (compareKeys.includes(movieKey)) {
      navigate(`/compare?keys=${compareKeys.join(',')}`);
      return;
    }
    const res = addCompareKey(movieKey);
    if (res.status === 'added') {
      showSuccess(`${movie.title} added to comparison.`);
      const next = [...compareKeys, movieKey];
      navigate(`/compare?keys=${next.join(',')}`);
    } else if (res.status === 'full') {
      setConflictModal('compare');
    }
  };

  const handleNominate = () => {
    if (!movieKey) return;
    if (ballotKeys.includes(movieKey)) {
      navigate(`/movie-night?keys=${ballotKeys.join(',')}`);
      return;
    }
    if (ballotActiveVotes) {
      const ok = window.confirm('Voting has already started. Adding a nomination will reset active votes. Continue?');
      if (!ok) return;
      setBallotActiveVotes(false);
    }
    const res = addBallotKey(movieKey);
    if (res.status === 'added') {
      showSuccess(`${movie.title} nominated for Movie Night.`);
      const next = [...ballotKeys, movieKey];
      navigate(`/movie-night?keys=${next.join(',')}`);
    } else if (res.status === 'full') {
      setConflictModal('nominate');
    }
  };

  if (!isValidSourceId) {
    return (
      <RouteShell className="max-w-3xl mx-auto px-4 py-16">
        <div className="rounded-2xl bg-[#151617] border border-white/15 p-8 text-center">
          <AlertCircle size={36} className="text-[#ffad61] mx-auto mb-3" aria-hidden="true" />
          <h1 className="font-display text-4xl text-[#fbf7ef] mb-2">INVALID FILM LINK</h1>
          <p className="text-sm text-[#b5b6ba] mb-6">
            The film identifier "{sourceId}" is malformed. Valid links use the format <code className="text-[#ffad61]">tmdb:123</code>.
          </p>
          <div className="flex flex-wrap justify-center gap-3">
            <Link to="/movies" className="cta-amber">Browse Movies</Link>
            <Link to="/search" className="btn-ghost">Search Catalogue</Link>
          </div>
        </div>
      </RouteShell>
    );
  }

  if (loading) {
    return (
      <RouteShell className="pb-20">
        <div className="h-[68svh] bg-[#151617] animate-pulse relative">
          <div className="max-w-[1480px] mx-auto px-4 sm:px-6 min-[1121px]:px-[6vw] pt-28 space-y-4">
            <div className="h-4 w-32 bg-white/10 rounded" />
            <div className="h-16 w-2/3 bg-white/10 rounded" />
            <div className="h-4 w-1/2 bg-white/10 rounded" />
          </div>
        </div>
        <div className="max-w-[1480px] mx-auto px-4 sm:px-6 min-[1121px]:px-[6vw] mt-10">
          <CardGridSkeleton count={4} aspect="portrait" />
        </div>
      </RouteShell>
    );
  }

  if (errorState) {
    return (
      <RouteShell className="max-w-3xl mx-auto px-4 py-16">
        <div className="rounded-2xl bg-[#151617] border border-white/15 p-8 text-center">
          <Film size={36} className="text-[#ffad61] mx-auto mb-3" aria-hidden="true" />
          <h1 className="font-display text-4xl text-[#fbf7ef] mb-2">
            {errorState.type === '404' ? 'TITLE UNAVAILABLE' : 'COULD NOT LOAD FILM'}
          </h1>
          <p className="text-sm text-[#b5b6ba] mb-6">{errorState.message}</p>
          <div className="flex flex-wrap justify-center gap-3">
            {errorState.type !== '404' && (
              <button type="button" onClick={() => loadMovie()} className="cta-amber">
                <RefreshCw size={16} aria-hidden="true" />
                <span>Retry</span>
              </button>
            )}
            <Link to="/movies" className="btn-ghost">Browse Movies</Link>
            <Link to="/search" className="btn-ghost">Search</Link>
          </div>
        </div>
      </RouteShell>
    );
  }

  if (!movie) return null;

  const backdropUrl = !backdropFailed ? getBackdropUrl(movie.backdropPath, 'w1280') : null;
  const posterUrl = !posterFailed ? getPosterUrl(movie.posterPath, 'w500') : null;
  const runtimeLabel = formatRuntime(movie.runtime);
  const primaryGenre = movie.genres?.[0]?.name || null;
  const trailerKey = movie.videos?.primaryTrailerKey || null;
  const isLongOverview = (movie.overview || '').length > 220;
  const displayedOverview =
    isLongOverview && !overviewExpanded ? `${movie.overview.slice(0, 220).trim()}…` : movie.overview;

  const recommendations = (movie.similar?.length ? movie.similar : dna?.similar || [])
    .filter((item) => item && item.id !== movie.id)
    .slice(0, 5);

  const inCompare = compareKeys.includes(movieKey);
  const onBallot = ballotKeys.includes(movieKey);
  const nonLatinTitle = hasNonLatinScript(movie.title);

  return (
    <RouteShell className="pb-20">
      {/* Cinematic Hero */}
      <section className="relative min-h-[65svh] md:min-h-[75svh] flex items-end pt-24 pb-12 overflow-hidden bg-[#0c0d0e]">
        {backdropUrl ? (
          <motion.img
            src={backdropUrl}
            alt=""
            aria-hidden="true"
            onError={() => setBackdropFailed(true)}
            initial={effectiveMotion ? { opacity: 0, scale: 1.04 } : false}
            animate={{ opacity: 0.72, scale: 1 }}
            transition={{ duration: effectiveMotion ? 0.85 : 0, ease: EASE_CINEMA }}
            className="absolute inset-0 w-full h-full object-cover object-center md:object-[70%_30%]"
          />
        ) : posterUrl ? (
          <img
            src={posterUrl}
            alt=""
            aria-hidden="true"
            onError={() => setPosterFailed(true)}
            className="absolute right-0 top-0 h-full w-full md:w-1/2 object-cover opacity-45"
          />
        ) : null}

        {/* Directional contrast scrims */}
        <div className="absolute inset-0 bg-gradient-to-r from-[#0c0d0e] via-[#0c0d0e]/80 to-transparent pointer-events-none" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0c0d0e] via-[#0c0d0e]/35 to-[#0c0d0e]/50 pointer-events-none" />

        <div className="relative z-10 w-full max-w-[1480px] mx-auto px-4 sm:px-6 min-[1121px]:px-[6vw]">
          <button
            type="button"
            onClick={handleBack}
            className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#b5b6ba] hover:text-[#ffad61] mb-6 min-h-[36px]"
          >
            <ArrowLeft size={15} aria-hidden="true" />
            <span>Back</span>
          </button>

          <div className="max-w-3xl">
            <p className="eyebrow mb-2">
              {movie.year ? `${movie.year} · ` : ''}Motion Picture
              {movie.certification ? ` · ${movie.certification}` : ''}
            </p>

            <h1
              className={`font-display text-[clamp(44px,8vw,112px)] text-[#fbf7ef] break-words ${
                nonLatinTitle ? '' : 'font-display-latin'
              }`}
            >
              {movie.title}
            </h1>

            {movie.originalTitle && movie.originalTitle !== movie.title && (
              <p className="text-base text-[#b5b6ba] mt-1 font-medium">{movie.originalTitle}</p>
            )}

            {/* Metadata row */}
            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-[#b5b6ba] mt-4">
              {movie.languageName && <span className="text-[#fbf7ef] font-semibold">{movie.languageName}</span>}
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
              {movie.voteAverage !== null && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#ffad61] font-bold">
                    {movie.voteAverage.toFixed(1)}/10
                  </span>
                  <span>({movie.voteCount.toLocaleString()} votes)</span>
                </>
              )}
            </div>

            {/* Expandable synopsis */}
            {movie.overview ? (
              <div className="mt-5 max-w-[52ch]">
                <p className="text-sm sm:text-base text-[#fbf7ef]/90 leading-relaxed">
                  {displayedOverview}
                </p>
                {isLongOverview && (
                  <button
                    type="button"
                    onClick={() => setOverviewExpanded((v) => !v)}
                    className="mt-1.5 text-xs font-bold text-[#ffad61] hover:underline"
                  >
                    {overviewExpanded ? 'Show less' : 'Read more'}
                  </button>
                )}
              </div>
            ) : (
              <p className="mt-5 text-sm text-[#b5b6ba]">No synopsis is available for this title yet.</p>
            )}

            {/* Decision Action Strip */}
            <div className="mt-7 flex flex-wrap items-center gap-3">
              <ShareAction
                entity={{
                  type: 'movie',
                  sourceId: movie.sourceId,
                  title: movie.title,
                  text: `${movie.title}${movie.year ? ` (${movie.year})` : ''} on ThiraiView`,
                }}
                variant="amber"
                label="Share"
              />

              <button type="button" onClick={handleCompare} className="btn-ghost">
                {inCompare ? (
                  <Check size={16} className="text-[#ffad61]" aria-hidden="true" />
                ) : (
                  <Columns2 size={16} strokeWidth={1.8} aria-hidden="true" />
                )}
                <span>{inCompare ? 'In comparison' : 'Compare'}</span>
              </button>

              <button type="button" onClick={handleNominate} className="btn-ghost">
                {onBallot ? (
                  <Check size={16} className="text-[#ffad61]" aria-hidden="true" />
                ) : (
                  <UserPlus size={16} strokeWidth={1.8} aria-hidden="true" />
                )}
                <span>{onBallot ? 'On ballot' : 'Nominate'}</span>
              </button>

              {trailerKey ? (
                <button
                  type="button"
                  onClick={() => setTrailerOpen(true)}
                  className="btn-ghost"
                >
                  <Play size={16} strokeWidth={1.8} aria-hidden="true" />
                  <span>Play trailer</span>
                </button>
              ) : (
                <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-full border border-white/10 text-xs text-[#b5b6ba]">
                  Trailer unavailable
                </span>
              )}

              <Link
                to={`/time-slot?pinned=${encodeURIComponent(movieKey)}&minutes=${timeWindow.minutes}&buffer=${timeWindow.buffer}`}
                className="btn-ghost"
              >
                <Clock size={16} strokeWidth={1.8} aria-hidden="true" />
                <span>Check fit</span>
              </Link>
            </div>
          </div>
        </div>
      </section>

      {/* Main Content Below Hero */}
      <div className="max-w-[1480px] mx-auto px-4 sm:px-6 min-[1121px]:px-[6vw] space-y-12 mt-8">
        {/* 1. Film DNA */}
        <section aria-labelledby="film-dna-heading" className="rounded-2xl bg-[#151617] border border-white/10 p-6">
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-5">
            <div>
              <p className="eyebrow mb-1">Tone & Texture</p>
              <h2 id="film-dna-heading" className="font-display text-3xl text-[#fbf7ef]">
                FILM DNA
              </h2>
            </div>
            {movie.genres?.length > 0 && (
              <div className="flex flex-wrap gap-2" aria-label="Genres">
                {movie.genres.map((g) => (
                  <Link
                    key={g.id}
                    to={`/genre-blender?type=movie&genres=${g.id}`}
                    className="px-3.5 py-1.5 rounded-full bg-[#0c0d0e] border border-white/15 hover:border-[#ffad61] text-xs font-semibold text-[#fbf7ef] transition-colors"
                  >
                    {g.name}
                  </Link>
                ))}
              </div>
            )}
          </div>

          {dnaLoading ? (
            <div className="h-48 rounded-xl bg-white/5 animate-pulse" aria-busy="true" />
          ) : dnaError ? (
            <SectionError
              title="Film DNA unavailable"
              message={dnaError}
              onRetry={() => {
                setDnaError(null);
                setDnaLoading(true);
                fetchMovieDNA(sourceId)
                  .then((d) => {
                    setDna(d);
                    setDnaLoading(false);
                  })
                  .catch(() => {
                    setDnaError('Film DNA could not be computed right now.');
                    setDnaLoading(false);
                  });
              }}
            />
          ) : dna?.available ? (
            <>
              <RadarChart vector={dna.vector} percentages={dna.percentages} />
              <p className="text-xs text-[#b5b6ba] mt-4">{dna.explanation}</p>
            </>
          ) : (
            <p className="text-sm text-[#b5b6ba]">
              {dna?.reason || 'Film DNA is unavailable because genre metadata is missing.'}
            </p>
          )}
        </section>

        {/* 2. Directed by and Cast */}
        <section aria-labelledby="cast-heading">
          <h2 id="cast-heading" className="font-display text-3xl text-[#fbf7ef] mb-4">
            CREW & CAST
          </h2>
          <CastList directors={movie.directors} cast={movie.cast} />
        </section>

        {/* 3. Where to watch */}
        <WatchProvidersSection
          providerOffers={providerOffers}
          region={preferences.region}
          onRegionChange={handleRegionChange}
          loading={providerLoading}
          error={providerError}
          onRetry={() => handleRegionChange(preferences.region)}
        />

        {/* 4. Film Information */}
        <section aria-labelledby="film-info-heading" className="rounded-2xl bg-[#151617] border border-white/10 p-6">
          <p className="eyebrow mb-1">Production Details</p>
          <h2 id="film-info-heading" className="font-display text-3xl text-[#fbf7ef] mb-5">
            FILM INFORMATION
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-[140px_1fr] gap-6 items-start">
            {posterUrl && (
              <img
                src={posterUrl}
                alt={`${movie.title} poster`}
                loading="lazy"
                className="hidden md:block w-[140px] aspect-[2/3] object-cover rounded-[10px] border border-white/10"
              />
            )}
            <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
              {movie.originalTitle && (
                <div>
                  <dt className="text-xs font-bold uppercase tracking-wider text-[#b5b6ba]">Original title</dt>
                  <dd className="text-[#fbf7ef] font-semibold mt-0.5">{movie.originalTitle}</dd>
                </div>
              )}
              {movie.releaseDate && (
                <div>
                  <dt className="text-xs font-bold uppercase tracking-wider text-[#b5b6ba]">Release date</dt>
                  <dd className="text-[#fbf7ef] font-semibold mt-0.5">{formatDateOnly(movie.releaseDate)}</dd>
                </div>
              )}
              {movie.languageName && (
                <div>
                  <dt className="text-xs font-bold uppercase tracking-wider text-[#b5b6ba]">Original language</dt>
                  <dd className="text-[#fbf7ef] font-semibold mt-0.5">{movie.languageName}</dd>
                </div>
              )}
              {runtimeLabel && (
                <div>
                  <dt className="text-xs font-bold uppercase tracking-wider text-[#b5b6ba]">Runtime</dt>
                  <dd className="text-[#fbf7ef] font-semibold mt-0.5">{runtimeLabel} ({movie.runtime} min)</dd>
                </div>
              )}
              {movie.languages?.length > 0 && (
                <div>
                  <dt className="text-xs font-bold uppercase tracking-wider text-[#b5b6ba]">Spoken languages</dt>
                  <dd className="text-[#fbf7ef] font-semibold mt-0.5">
                    {movie.languages.map((l) => l.name).join(', ')}
                  </dd>
                </div>
              )}
              {movie.productionCountries?.length > 0 && (
                <div>
                  <dt className="text-xs font-bold uppercase tracking-wider text-[#b5b6ba]">Production countries</dt>
                  <dd className="text-[#fbf7ef] font-semibold mt-0.5">
                    {movie.productionCountries.map((c) => c.name).join(', ')}
                  </dd>
                </div>
              )}
            </dl>
          </div>
        </section>

        {/* 5. More like this */}
        <section aria-labelledby="more-like-this-heading">
          <div className="flex items-end justify-between gap-4 mb-5">
            <div>
              <p className="eyebrow mb-1">Next up</p>
              <h2 id="more-like-this-heading" className="font-display text-3xl text-[#fbf7ef]">
                MORE LIKE THIS
              </h2>
            </div>
            <Link to="/explore" className="text-xs font-bold text-[#ffad61] hover:underline">
              Explore all tools
            </Link>
          </div>

          {recommendations.length > 0 ? (
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
              {recommendations.map((rec) => (
                <MediaCard
                  key={rec.key || rec.sourceId}
                  item={rec}
                  aspect="portrait"
                  subtitle={rec.recommendationSource || 'Similar title'}
                />
              ))}
            </div>
          ) : (
            <div className="rounded-xl bg-[#151617] border border-white/10 p-6 flex items-center justify-between gap-4">
              <p className="text-sm text-[#b5b6ba]">No related recommendations available for this title yet.</p>
              <Link to="/explore" className="btn-ghost text-xs">Explore</Link>
            </div>
          )}
        </section>
      </div>

      <TrailerModal
        isOpen={trailerOpen}
        onClose={() => setTrailerOpen(false)}
        videoKey={trailerKey}
        title={movie.title}
      />

      <CapacityConflictModal
        isOpen={conflictModal !== null}
        title={conflictModal === 'compare' ? 'Comparison is full (4/4)' : 'Movie night ballot is full (4/4)'}
        currentKeys={conflictModal === 'compare' ? compareKeys : ballotKeys}
        newTitle={movie.title}
        onReplace={(oldKey) => {
          if (conflictModal === 'compare') {
            replaceCompareKey(oldKey, movieKey);
            showInfo(`Replaced ${oldKey} in comparison.`);
            setConflictModal(null);
            navigate('/compare');
          } else {
            replaceBallotKey(oldKey, movieKey);
            showInfo(`Replaced ${oldKey} on ballot.`);
            setConflictModal(null);
            navigate('/movie-night');
          }
        }}
        onCancel={() => setConflictModal(null)}
      />
    </RouteShell>
  );
}
