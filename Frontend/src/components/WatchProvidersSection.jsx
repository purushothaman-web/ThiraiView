import React, { useState } from 'react';
import { ExternalLink, RefreshCw, Tv } from 'lucide-react';
import { REGION_OPTIONS } from '../utils/media';

function ProviderGroup({ label, items }) {
  if (!items || items.length === 0) return null;
  return (
    <div>
      <p className="text-xs font-bold uppercase tracking-wider text-[#b5b6ba] mb-2.5">{label}</p>
      <div className="flex flex-wrap gap-2.5">
        {items.map((p) => (
          <div
            key={p.providerId}
            className="inline-flex items-center gap-2.5 rounded-xl bg-[#0c0d0e] border border-white/10 px-3 py-2"
          >
            {p.logoPath ? (
              <img
                src={`https://image.tmdb.org/t/p/w92${p.logoPath}`}
                alt={p.providerName}
                className="w-7 h-7 rounded-md object-cover shrink-0"
                loading="lazy"
              />
            ) : (
              <Tv size={18} className="text-[#ffad61]" aria-hidden="true" />
            )}
            <span className="text-sm font-semibold text-[#fbf7ef]">{p.providerName}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function WatchProvidersSection({
  providerOffers,
  region,
  onRegionChange,
  loading = false,
  error = null,
  onRetry,
}) {
  const [regionBusy, setRegionBusy] = useState(false);

  const handleSelect = async (e) => {
    const nextRegion = e.target.value;
    setRegionBusy(true);
    try {
      await onRegionChange(nextRegion);
    } finally {
      setRegionBusy(false);
    }
  };

  const fetchedLabel = providerOffers?.fetchedAt
    ? new Date(providerOffers.fetchedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    : null;

  return (
    <section aria-labelledby="where-to-watch-heading" className="rounded-2xl bg-[#151617] border border-white/10 p-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-5">
        <div>
          <p className="eyebrow mb-1">Availability</p>
          <h2 id="where-to-watch-heading" className="font-display text-3xl text-[#fbf7ef]">
            WHERE TO WATCH
          </h2>
          {fetchedLabel && (
            <p className="text-xs text-[#b5b6ba] mt-1">Checked for {region} at {fetchedLabel}</p>
          )}
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="provider-region-select" className="text-xs font-semibold text-[#b5b6ba]">
            Region
          </label>
          <select
            id="provider-region-select"
            value={region}
            onChange={handleSelect}
            disabled={loading || regionBusy}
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

      {error ? (
        <div className="flex items-center justify-between gap-4 rounded-xl bg-[#0c0d0e] border border-white/10 p-4">
          <p className="text-sm text-[#b5b6ba]">{error}</p>
          {onRetry && (
            <button type="button" onClick={onRetry} className="btn-ghost text-xs min-h-[38px]">
              <RefreshCw size={14} aria-hidden="true" />
              <span>Retry</span>
            </button>
          )}
        </div>
      ) : loading || regionBusy ? (
        <div className="h-20 rounded-xl bg-white/5 animate-pulse" aria-busy="true" />
      ) : !providerOffers || !providerOffers.available ? (
        <div className="rounded-xl bg-[#0c0d0e] border border-white/10 p-4 text-sm text-[#b5b6ba]">
          {providerOffers?.supportedRegion === false
            ? `Provider listings are not reported for ${region} on this title.`
            : `No streaming, rental, or purchase offers reported for ${region} right now.`}
        </div>
      ) : (
        <div className="space-y-5">
          <ProviderGroup label="Subscription" items={providerOffers.flatrate} />
          <ProviderGroup label="Rent" items={providerOffers.rent} />
          <ProviderGroup label="Buy" items={providerOffers.buy} />
        </div>
      )}

      <div className="mt-5 pt-4 border-t border-white/10 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#b5b6ba]">
        <span>Provider data sourced from TMDB and attributed to JustWatch. Subscription access is not free.</span>
        {providerOffers?.link && (
          <a
            href={providerOffers.link}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 font-semibold text-[#ffad61] hover:underline shrink-0"
          >
            <span>View offers on TMDB / JustWatch</span>
            <ExternalLink size={13} aria-hidden="true" />
          </a>
        )}
      </div>
    </section>
  );
}
