import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useParams, useSearchParams, useNavigate, useLocation, Link } from 'react-router-dom';
import { motion } from 'framer-motion';
import {
  ArrowLeft,
  Columns2,
  UserPlus,
  Play,
  Clock,
  RefreshCw,
  Tv,
  Check,
  Eye,
  EyeOff,
  AlertCircle,
} from 'lucide-react';
import { fetchSeriesDetail, fetchSeasonDetail } from '../api/catalogApi';
import { useSession } from '../context/SessionContext';
import {
  getBackdropUrl,
  getPosterUrl,
  getStillUrl,
  formatRuntime,
  formatEpisodeRuntimeRange,
  formatDateOnly,
  hasNonLatinScript,
} from '../utils/media';
import { RouteShell, CardGridSkeleton, SectionError } from '../components/StateViews';
import ShareAction from '../components/ShareAction';
import CastList from '../components/CastList';
import TrailerModal from '../components/TrailerModal';
import WatchProvidersSection from '../components/WatchProvidersSection';
import MediaCard from '../components/MediaCard';
import CapacityConflictModal from '../components/CapacityConflictModal';
import { useToastNotifications } from '../hooks/useToast';
import { EASE_CINEMA } from '../motion/variants';

export default function SeriesDetail() {
  const { sourceId } = useParams();
  const [searchParams, setSearchParams] = useSearchParams();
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
  const seriesKey = isValidSourceId ? `tv:${sourceId.slice(5)}` : null;

  const [series, setSeries] = useState(null);
  const [loading, setLoading] = useState(isValidSourceId);
  const [errorState, setErrorState] = useState(null);

  const [selectedSeason, setSelectedSeason] = useState(null);
  const [seasonData, setSeasonData] = useState(null);
  const [seasonLoading, setSeasonLoading] = useState(false);
  const [seasonError, setSeasonError] = useState(null);
  const [missingTargetNotice, setMissingTargetNotice] = useState(null);

  const [revealedEpisodes, setRevealedEpisodes] = useState(() => new Set());
  const [overviewExpanded, setOverviewExpanded] = useState(false);
  const [trailerOpen, setTrailerOpen] = useState(false);
  const [backdropFailed, setBackdropFailed] = useState(false);

  const [providerOffers, setProviderOffers] = useState(null);
  const [providerLoading, setProviderLoading] = useState(false);
  const [providerError, setProviderError] = useState(null);
  const [conflictModal, setConflictModal] = useState(null);

  const seriesReqRef = useRef(0);
  const seasonReqRef = useRef(0);
  const seasonAbortRef = useRef(null);

  const loadSeason = useCallback(async (seasonNum, targetEpisodeParam = null) => {
    if (!isValidSourceId || seasonNum === null || seasonNum === undefined) return;
    if (seasonAbortRef.current) seasonAbortRef.current.abort();
    const controller = new AbortController();
    seasonAbortRef.current = controller;
    const reqId = ++seasonReqRef.current;

    setSeasonLoading(true);
    setSeasonError(null);
    setRevealedEpisodes(new Set());
    setMissingTargetNotice(null);

    try {
      const data = await fetchSeasonDetail(sourceId, seasonNum, { signal: controller.signal });
      if (seasonReqRef.current !== reqId) return;
      setSeasonData(data);
      setSeasonLoading(false);

      if (targetEpisodeParam) {
        const epNum = Number(targetEpisodeParam);
        const found = data.episodes?.some((e) => e.episodeNumber === epNum);
        if (!found) {
          setMissingTargetNotice(`Episode ${epNum} was not found in Season ${seasonNum}.`);
        } else {
          const el = document.getElementById(`episode-${epNum}`);
          el?.scrollIntoView({ behavior: effectiveMotion ? 'smooth' : 'auto', block: 'center' });
        }
      }
    } catch (err) {
      if (seasonReqRef.current !== reqId || err?.code === 'ERR_CANCELED') return;
      setSeasonLoading(false);
      setSeasonError('Could not load episodes for this season.');
    }
  }, [isValidSourceId, sourceId, effectiveMotion]);

  const loadSeries = useCallback(async () => {
    if (!isValidSourceId) return;
    const reqId = ++seriesReqRef.current;
    const controller = new AbortController();

    setLoading(true);
    setErrorState(null);
    setSeries(null);
    setSeasonData(null);
    setTrailerOpen(false);
    setBackdropFailed(false);
    setOverviewExpanded(false);

    try {
      const data = await fetchSeriesDetail(sourceId, { region: preferences.region || 'IN', signal: controller.signal });
      if (seriesReqRef.current !== reqId) return;

      setSeries(data);
      setProviderOffers(data.providerOffers || null);
      setLoading(false);

      document.title = `${data.title}${data.year ? ` (${data.year})` : ''} — ThiraiView`;

      const seasons = data.seasons || [];
      const reqSeasonStr = searchParams.get('season');
      const reqEpStr = searchParams.get('episode');
      let initialSeason = null;

      if (reqSeasonStr !== null && /^(0|[1-9][0-9]*)$/.test(reqSeasonStr)) {
        const candidate = Number(reqSeasonStr);
        if (seasons.some((s) => s.seasonNumber === candidate)) {
          initialSeason = candidate;
        } else {
          setMissingTargetNotice(`Season ${candidate} is not available for this series.`);
        }
      }

      if (initialSeason === null && seasons.length > 0) {
        const firstRegular = seasons.find((s) => s.seasonNumber > 0 && s.episodeCount > 0) || seasons.find((s) => s.seasonNumber > 0) || seasons[0];
        initialSeason = firstRegular.seasonNumber;
      }

      setSelectedSeason(initialSeason);
      if (initialSeason !== null) {
        loadSeason(initialSeason, reqSeasonStr === String(initialSeason) ? reqEpStr : null);
      }
    } catch (err) {
      if (seriesReqRef.current !== reqId || err?.code === 'ERR_CANCELED') return;
      setLoading(false);
      if (err?.response?.status === 404) {
        setErrorState({ type: '404', message: 'This series could not be found in the catalogue.' });
      } else if (!err?.response) {
        setErrorState({ type: 'offline', message: 'Network unavailable. Check your connection and retry.' });
      } else {
        setErrorState({ type: 'error', message: err.response?.data?.error || 'Unable to load series details.' });
      }
    }

    return () => controller.abort();
  }, [isValidSourceId, sourceId, preferences.region, searchParams, loadSeason]);

  useEffect(() => {
    if (!isValidSourceId) {
      setLoading(false);
      return;
    }
    const cleanup = loadSeries();
    return () => {
      seriesReqRef.current += 1;
      seasonReqRef.current += 1;
      if (seasonAbortRef.current) seasonAbortRef.current.abort();
      if (typeof cleanup === 'function') cleanup();
    };
  }, [sourceId, isValidSourceId, loadSeries]);

  const handleSeasonSelect = (seasonNum) => {
    setSelectedSeason(seasonNum);
    setSearchParams({ season: String(seasonNum) }, { replace: true });
    loadSeason(seasonNum);
  };

  const toggleEpisodeSpoiler = (epNum) => {
    setRevealedEpisodes((prev) => {
      const next = new Set(prev);
      if (next.has(epNum)) next.delete(epNum);
      else next.add(epNum);
      return next;
    });
  };

  const handleRegionChange = async (nextRegion) => {
    updatePreferences({ region: nextRegion });
    setProviderLoading(true);
    setProviderError(null);
    try {
      const data = await fetchSeriesDetail(sourceId, { region: nextRegion });
      setProviderOffers(data.providerOffers || null);
    } catch {
      setProviderError(`Could not refresh availability for ${nextRegion}.`);
    } finally {
      setProviderLoading(false);
    }
  };

  const handleCompare = () => {
    if (!seriesKey) return;
    if (compareKeys.includes(seriesKey)) {
      navigate(`/compare?keys=${compareKeys.join(',')}`);
      return;
    }
    const res = addCompareKey(seriesKey);
    if (res.status === 'added') {
      showSuccess(`${series.title} added to comparison.`);
      navigate(`/compare?keys=${[...compareKeys, seriesKey].join(',')}`);
    } else if (res.status === 'full') {
      setConflictModal('compare');
    }
  };

  const handleNominate = () => {
    if (!seriesKey) return;
    if (ballotKeys.includes(seriesKey)) {
      navigate(`/movie-night?keys=${ballotKeys.join(',')}`);
      return;
    }
    if (ballotActiveVotes) {
      if (!window.confirm('Voting has already started. Adding a nomination will reset active votes. Continue?')) return;
      setBallotActiveVotes(false);
    }
    const res = addBallotKey(seriesKey);
    if (res.status === 'added') {
      showSuccess(`${series.title} nominated for Movie Night.`);
      navigate(`/movie-night?keys=${[...ballotKeys, seriesKey].join(',')}`);
    } else if (res.status === 'full') {
      setConflictModal('nominate');
    }
  };

  if (!isValidSourceId) {
    return (
      <RouteShell className="max-w-3xl mx-auto px-4 py-16">
        <div className="rounded-2xl bg-[#151617] border border-white/15 p-8 text-center">
          <AlertCircle size={36} className="text-[#ffad61] mx-auto mb-3" aria-hidden="true" />
          <h1 className="font-display text-4xl text-[#fbf7ef] mb-2">INVALID SERIES LINK</h1>
          <p className="text-sm text-[#b5b6ba] mb-6">Series links must use the format tmdb:123.</p>
          <Link to="/series" className="cta-amber">Browse Series</Link>
        </div>
      </RouteShell>
    );
  }

  if (loading) {
    return (
      <RouteShell className="pb-20">
        <div className="h-[64svh] bg-[#151617] animate-pulse" />
        <div className="max-w-[1480px] mx-auto px-4 sm:px-6 min-[1121px]:px-[6vw] mt-10">
          <CardGridSkeleton count={4} aspect="landscape" />
        </div>
      </RouteShell>
    );
  }

  if (errorState) {
    return (
      <RouteShell className="max-w-3xl mx-auto px-4 py-16">
        <div className="rounded-2xl bg-[#151617] border border-white/15 p-8 text-center">
          <Tv size={36} className="text-[#ffad61] mx-auto mb-3" aria-hidden="true" />
          <h1 className="font-display text-4xl text-[#fbf7ef] mb-2">
            {errorState.type === '404' ? 'SERIES UNAVAILABLE' : 'COULD NOT LOAD SERIES'}
          </h1>
          <p className="text-sm text-[#b5b6ba] mb-6">{errorState.message}</p>
          <div className="flex flex-wrap justify-center gap-3">
            {errorState.type !== '404' && (
              <button type="button" onClick={loadSeries} className="cta-amber">
                <RefreshCw size={16} aria-hidden="true" />
                <span>Retry</span>
              </button>
            )}
            <Link to="/series" className="btn-ghost">Browse Series</Link>
          </div>
        </div>
      </RouteShell>
    );
  }

  if (!series) return null;

  const backdropUrl = !backdropFailed ? getBackdropUrl(series.backdropPath, 'w1280') : null;
  const posterUrl = getPosterUrl(series.posterPath, 'w500');
  const epRangeLabel = formatEpisodeRuntimeRange(series.episodeRuntimeRange);
  const trailerKey = series.videos?.primaryTrailerKey || null;
  const isLongOverview = (series.overview || '').length > 220;
  const displayedOverview =
    isLongOverview && !overviewExpanded ? `${series.overview.slice(0, 220).trim()}…` : series.overview;
  const nonLatin = hasNonLatinScript(series.title);

  return (
    <RouteShell className="pb-20">
      {/* Series Hero */}
      <section className="relative min-h-[62svh] flex items-end pt-24 pb-12 overflow-hidden bg-[#0c0d0e]">
        {backdropUrl ? (
          <motion.img
            src={backdropUrl}
            alt=""
            aria-hidden="true"
            onError={() => setBackdropFailed(true)}
            initial={effectiveMotion ? { opacity: 0, scale: 1.04 } : false}
            animate={{ opacity: 0.7, scale: 1 }}
            transition={{ duration: effectiveMotion ? 0.85 : 0, ease: EASE_CINEMA }}
            className="absolute inset-0 w-full h-full object-cover object-center md:object-[70%_30%]"
          />
        ) : posterUrl ? (
          <img
            src={posterUrl}
            alt=""
            aria-hidden="true"
            className="absolute right-0 top-0 h-full w-full md:w-1/2 object-cover opacity-40"
          />
        ) : null}

        <div className="absolute inset-0 bg-gradient-to-r from-[#0c0d0e] via-[#0c0d0e]/80 to-transparent pointer-events-none" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#0c0d0e] via-[#0c0d0e]/35 to-[#0c0d0e]/50 pointer-events-none" />

        <div className="relative z-10 w-full max-w-[1480px] mx-auto px-4 sm:px-6 min-[1121px]:px-[6vw]">
          <button
            type="button"
            onClick={() => (location.state?.from ? navigate(location.state.from) : navigate('/series'))}
            className="inline-flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-[#b5b6ba] hover:text-[#ffad61] mb-6 min-h-[36px]"
          >
            <ArrowLeft size={15} aria-hidden="true" />
            <span>Back</span>
          </button>

          <div className="max-w-3xl">
            <p className="eyebrow mb-2">
              {series.year ? `${series.year} · ` : ''}TV Series
              {series.status ? ` · ${series.status}` : ''}
            </p>

            <h1 className={`font-display text-[clamp(42px,7.5vw,104px)] text-[#fbf7ef] break-words ${nonLatin ? '' : 'font-display-latin'}`}>
              {series.title}
            </h1>

            {series.originalTitle && series.originalTitle !== series.title && (
              <p className="text-base text-[#b5b6ba] mt-1 font-medium">{series.originalTitle}</p>
            )}

            <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-sm text-[#b5b6ba] mt-4">
              {series.languageName && <span className="text-[#fbf7ef] font-semibold">{series.languageName}</span>}
              {series.numberOfSeasons > 0 && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{series.numberOfSeasons} {series.numberOfSeasons === 1 ? 'Season' : 'Seasons'}</span>
                </>
              )}
              {epRangeLabel && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{epRangeLabel}</span>
                </>
              )}
              {series.voteAverage !== null && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="text-[#ffad61] font-bold">{series.voteAverage.toFixed(1)}/10</span>
                  <span>({series.voteCount.toLocaleString()} votes)</span>
                </>
              )}
            </div>

            {series.overview && (
              <div className="mt-5 max-w-[52ch]">
                <p className="text-sm sm:text-base text-[#fbf7ef]/90 leading-relaxed">{displayedOverview}</p>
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
            )}

            {series.genres?.length > 0 && (
              <div className="flex flex-wrap gap-2 mt-4">
                {series.genres.map((g) => (
                  <Link
                    key={g.id}
                    to={`/genre-blender?type=tv&genres=${g.id}`}
                    className="px-3 py-1 rounded-full bg-white/10 border border-white/15 hover:border-[#ffad61] text-xs font-semibold text-[#fbf7ef]"
                  >
                    {g.name}
                  </Link>
                ))}
              </div>
            )}

            <div className="mt-7 flex flex-wrap items-center gap-3">
              <ShareAction
                entity={{
                  type: 'series',
                  sourceId: series.sourceId,
                  season: selectedSeason,
                  title: series.title,
                  text: `${series.title} on ThiraiView`,
                }}
                variant="amber"
                label="Share"
              />
              <button type="button" onClick={handleCompare} className="btn-ghost">
                <Columns2 size={16} aria-hidden="true" />
                <span>{compareKeys.includes(seriesKey) ? 'In comparison' : 'Compare'}</span>
              </button>
              <button type="button" onClick={handleNominate} className="btn-ghost">
                <UserPlus size={16} aria-hidden="true" />
                <span>{ballotKeys.includes(seriesKey) ? 'On ballot' : 'Nominate'}</span>
              </button>
              {trailerKey ? (
                <button type="button" onClick={() => setTrailerOpen(true)} className="btn-ghost">
                  <Play size={16} aria-hidden="true" />
                  <span>Play trailer</span>
                </button>
              ) : (
                <span className="px-4 py-2 rounded-full border border-white/10 text-xs text-[#b5b6ba]">
                  Trailer unavailable
                </span>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Main Content */}
      <div className="max-w-[1480px] mx-auto px-4 sm:px-6 min-[1121px]:px-[6vw] space-y-12 mt-8">
        {/* Episodes immediately after hero */}
        <section aria-labelledby="episodes-heading" className="rounded-2xl bg-[#151617] border border-white/10 p-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
            <div>
              <p className="eyebrow mb-1">Episode Guide</p>
              <h2 id="episodes-heading" className="font-display text-3xl text-[#fbf7ef]">
                EPISODES
              </h2>
            </div>

            {series.seasons?.length > 0 && (
              <div className="flex flex-wrap gap-2" role="tablist" aria-label="Seasons">
                {series.seasons.map((s) => {
                  const active = selectedSeason === s.seasonNumber;
                  return (
                    <button
                      key={s.seasonNumber}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      onClick={() => handleSeasonSelect(s.seasonNumber)}
                      className={`px-3.5 py-2 rounded-full text-xs font-bold transition-colors min-h-[38px] ${
                        active
                          ? 'bg-[#ffad61] text-[#101414]'
                          : 'bg-[#0c0d0e] text-[#fbf7ef] border border-white/15 hover:border-[#ffad61]/60'
                      }`}
                    >
                      {s.seasonNumber === 0 ? 'Specials' : `Season ${s.seasonNumber}`}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {missingTargetNotice && (
            <div className="mb-4 rounded-xl bg-[#ffad61]/10 border border-[#ffad61]/40 px-4 py-3 text-xs text-[#ffad61]">
              {missingTargetNotice}
            </div>
          )}

          {seasonLoading ? (
            <div className="space-y-3" aria-busy="true">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-20 rounded-xl bg-white/5 animate-pulse" />
              ))}
            </div>
          ) : seasonError ? (
            <SectionError
              title="Episodes could not be loaded"
              message={seasonError}
              onRetry={() => loadSeason(selectedSeason)}
            />
          ) : !seasonData?.episodes?.length ? (
            <p className="text-sm text-[#b5b6ba]">No episodes listed for this season yet.</p>
          ) : (
            <div className="space-y-3">
              {seasonData.episodes.map((ep) => {
                const revealed = revealedEpisodes.has(ep.episodeNumber);
                const epRuntime = formatRuntime(ep.runtime);
                const stillUrl = revealed ? getStillUrl(ep.stillPath, 'w780') : null;
                const canCheckFit = !ep.isUpcoming && Boolean(ep.runtime);

                return (
                  <article
                    key={ep.key}
                    id={`episode-${ep.episodeNumber}`}
                    className="rounded-xl bg-[#0c0d0e] border border-white/10 p-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1.5 flex-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#b5b6ba]">
                        <span className="font-bold text-[#ffad61]">
                          S{ep.seasonNumber} · E{ep.episodeNumber}
                        </span>
                        {ep.airDate && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{formatDateOnly(ep.airDate)}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>{epRuntime || 'Runtime unknown'}</span>
                        {ep.isUpcoming && (
                          <span className="px-2 py-0.5 rounded-full bg-[#ffad61]/20 text-[#ffad61] font-bold">
                            Upcoming
                          </span>
                        )}
                      </div>

                      <h3 className="text-base font-bold text-[#fbf7ef]">{ep.name}</h3>

                      {revealed ? (
                        <div className="pt-2 space-y-3">
                          {stillUrl && (
                            <img
                              src={stillUrl}
                              alt={`Still from ${ep.name}`}
                              className="w-full max-w-sm aspect-video object-cover rounded-lg border border-white/10"
                            />
                          )}
                          <p className="text-sm text-[#b5b6ba] leading-relaxed">
                            {ep.overview || 'No episode synopsis available.'}
                          </p>
                        </div>
                      ) : (
                        <p className="text-xs text-[#b5b6ba]/80">Plot and episode still concealed to prevent spoilers.</p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => toggleEpisodeSpoiler(ep.episodeNumber)}
                        className="btn-ghost text-xs min-h-[38px] px-3"
                      >
                        {revealed ? <EyeOff size={14} aria-hidden="true" /> : <Eye size={14} aria-hidden="true" />}
                        <span>{revealed ? 'Hide spoilers' : 'Reveal plot & still'}</span>
                      </button>

                      {canCheckFit && (
                        <Link
                          to={`/time-slot?pinned=${encodeURIComponent(ep.key)}&minutes=${timeWindow.minutes}&buffer=${timeWindow.buffer}`}
                          className="btn-ghost text-xs min-h-[38px] px-3"
                        >
                          <Clock size={14} aria-hidden="true" />
                          <span>Check fit</span>
                        </Link>
                      )}

                      <ShareAction
                        entity={{
                          type: 'series',
                          sourceId: series.sourceId,
                          season: ep.seasonNumber,
                          episode: ep.episodeNumber,
                          title: `${series.title} S${ep.seasonNumber}E${ep.episodeNumber}: ${ep.name}`,
                          text: `${series.title} — S${ep.seasonNumber}E${ep.episodeNumber}: ${ep.name} on ThiraiView`,
                        }}
                        variant="icon"
                        className="!w-9 !h-9"
                      />
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        {/* Creators & Cast */}
        <section aria-labelledby="series-cast-heading">
          <h2 id="series-cast-heading" className="font-display text-3xl text-[#fbf7ef] mb-4">
            CREATORS & CAST
          </h2>
          <CastList creators={series.creators} cast={series.cast} />
        </section>

        {/* Where to watch */}
        <WatchProvidersSection
          providerOffers={providerOffers}
          region={preferences.region}
          onRegionChange={handleRegionChange}
          loading={providerLoading}
          error={providerError}
          onRetry={() => handleRegionChange(preferences.region)}
        />

        {/* Related Series */}
        {series.similar?.length > 0 && (
          <section aria-labelledby="series-similar-heading">
            <h2 id="series-similar-heading" className="font-display text-3xl text-[#fbf7ef] mb-5">
              MORE LIKE THIS
            </h2>
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
              {series.similar.slice(0, 5).map((item) => (
                <MediaCard key={item.key} item={item} aspect="portrait" subtitle={item.recommendationSource} />
              ))}
            </div>
          </section>
        )}
      </div>

      <TrailerModal
        isOpen={trailerOpen}
        onClose={() => setTrailerOpen(false)}
        videoKey={trailerKey}
        title={series.title}
      />

      <CapacityConflictModal
        isOpen={conflictModal !== null}
        title={conflictModal === 'compare' ? 'Comparison is full (4/4)' : 'Movie night ballot is full (4/4)'}
        currentKeys={conflictModal === 'compare' ? compareKeys : ballotKeys}
        newTitle={series.title}
        onReplace={(oldKey) => {
          if (conflictModal === 'compare') {
            replaceCompareKey(oldKey, seriesKey);
            showInfo(`Replaced ${oldKey} in comparison.`);
            setConflictModal(null);
            navigate('/compare');
          } else {
            replaceBallotKey(oldKey, seriesKey);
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
