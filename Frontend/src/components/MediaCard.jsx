import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Film, Tv } from 'lucide-react';
import { getPosterUrl, getBackdropUrl, formatRuntime, formatEpisodeRuntimeRange, getDetailPath, hasNonLatinScript } from '../utils/media';
import ShareAction from './ShareAction';

export default function MediaCard({
  item,
  aspect = 'portrait',
  subtitle = null,
  showShare = true,
  className = '',
}) {
  const [imgError, setImgError] = useState(false);
  const location = useLocation();

  if (!item) return null;

  const isTV = item.mediaType === 'tv';
  const detailPath = getDetailPath(item);
  const imageUrl =
    aspect === 'landscape'
      ? getBackdropUrl(item.backdropPath, 'w780') || getPosterUrl(item.posterPath, 'w500')
      : getPosterUrl(item.posterPath, 'w500') || getBackdropUrl(item.backdropPath, 'w780');

  const runtimeLabel = isTV
    ? formatEpisodeRuntimeRange(item.episodeRuntimeRange)
    : formatRuntime(item.runtime);

  const metaParts = [
    isTV ? 'Series' : 'Film',
    item.year || null,
    runtimeLabel,
    item.languageName || null,
  ].filter(Boolean);

  const shareEntity = {
    type: isTV ? 'series' : 'movie',
    sourceId: item.sourceId,
    title: item.title,
    text: `${item.title}${item.year ? ` (${item.year})` : ''} on ThiraiView`,
  };

  const aspectClass =
    aspect === 'landscape'
      ? 'aspect-[1.52/1]'
      : aspect === 'responsive'
        ? 'aspect-[0.83/1] sm:aspect-[1.52/1]'
        : 'aspect-[0.83/1]';

  const nonLatin = hasNonLatinScript(item.title);

  return (
    <article
      className={`group relative flex flex-col rounded-[10px] bg-[#151617] border border-white/10 transition-transform duration-200 hover:-translate-y-1 focus-within:border-[#ffad61]/60 ${className}`}
    >
      <div className={`relative w-full ${aspectClass} media-clip bg-[#1a1b1d]`}>
        <Link
          to={detailPath}
          state={{ from: `${location.pathname}${location.search}`, cardTitle: item.title }}
          aria-label={`Open ${item.title}`}
          className="block w-full h-full focus-visible:outline-none"
        >
          {imageUrl && !imgError ? (
            <img
              src={imageUrl}
              alt={item.title}
              loading="lazy"
              decoding="async"
              onError={() => setImgError(true)}
              className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
            />
          ) : (
            <div className="w-full h-full flex flex-col items-center justify-center p-4 text-center bg-gradient-to-b from-[#1e2023] to-[#111214]">
              {isTV ? (
                <Tv size={28} strokeWidth={1.5} className="text-[#ffad61]/70 mb-2" aria-hidden="true" />
              ) : (
                <Film size={28} strokeWidth={1.5} className="text-[#ffad61]/70 mb-2" aria-hidden="true" />
              )}
              <span className="text-xs font-semibold text-[#fbf7ef]/80 line-clamp-3">
                {item.title}
              </span>
            </div>
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#0c0d0e]/80 via-transparent to-transparent opacity-70 pointer-events-none" />
        </Link>

        {item.voteAverage !== null && item.voteAverage !== undefined && (
          <span
            className="absolute top-2.5 left-2.5 px-2 py-0.5 rounded-md bg-[#0c0d0e]/80 border border-white/15 text-[11px] font-bold text-[#ffad61] pointer-events-none"
            aria-label={`Rated ${item.voteAverage} out of 10`}
          >
            {item.voteAverage.toFixed(1)}
          </span>
        )}

        {showShare && (
          <div className="absolute top-2 right-2 z-10">
            <ShareAction entity={shareEntity} variant="icon" className="!w-9 !h-9 bg-[#0c0d0e]/75 hover:bg-[#0c0d0e]" />
          </div>
        )}
      </div>

      <div className="p-3.5 flex-1 flex flex-col justify-between gap-1.5">
        <div>
          <Link
            to={detailPath}
            state={{ from: `${location.pathname}${location.search}` }}
            className="block font-semibold text-[15px] leading-snug text-[#fbf7ef] hover:text-[#ffad61] transition-colors break-words"
          >
            <span className={nonLatin ? '' : ''}>{item.title}</span>
          </Link>
          {item.originalTitle && item.originalTitle !== item.title && (
            <p className="text-xs text-[#b5b6ba] truncate mt-0.5">{item.originalTitle}</p>
          )}
        </div>

        <div className="text-xs text-[#b5b6ba] flex flex-wrap items-center gap-x-1.5 gap-y-0.5">
          {metaParts.map((part, idx) => (
            <React.Fragment key={`${part}-${idx}`}>
              {idx > 0 && <span aria-hidden="true">·</span>}
              <span>{part}</span>
            </React.Fragment>
          ))}
        </div>

        {subtitle && (
          <p className="text-[11px] text-[#ffad61]/90 font-medium mt-0.5 line-clamp-2">{subtitle}</p>
        )}
      </div>
    </article>
  );
}
