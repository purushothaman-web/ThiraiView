import React, { useState, useEffect, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { UserRound, UsersRound, RefreshCw, AlertCircle } from 'lucide-react';
import { fetchPersonDetail } from '../api/catalogApi';
import { getProfileUrl, formatDateOnly } from '../utils/media';
import { RouteShell, CardGridSkeleton } from '../components/StateViews';
import ShareAction from '../components/ShareAction';
import MediaCard from '../components/MediaCard';

const FILTERS = [
  { id: 'all', label: 'All' },
  { id: 'acting', label: 'Acting' },
  { id: 'directing', label: 'Directing' },
  { id: 'movie', label: 'Movies' },
  { id: 'tv', label: 'TV Series' },
];

export default function PersonDetail() {
  const { id } = useParams();
  const isValidId = typeof id === 'string' && /^[1-9][0-9]*$/.test(id);

  const [person, setPerson] = useState(null);
  const [loading, setLoading] = useState(isValidId);
  const [error, setError] = useState(null);
  const [filter, setFilter] = useState('all');
  const [bioExpanded, setBioExpanded] = useState(false);
  const [imgFailed, setImgFailed] = useState(false);

  const reqRef = useRef(0);

  const loadPerson = () => {
    if (!isValidId) return;
    const reqId = ++reqRef.current;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setImgFailed(false);
    setBioExpanded(false);

    fetchPersonDetail(id, { signal: controller.signal })
      .then((data) => {
        if (reqRef.current !== reqId) return;
        setPerson(data);
        setLoading(false);
        document.title = `${data.name} — ThiraiView`;
      })
      .catch((err) => {
        if (reqRef.current !== reqId || err?.code === 'ERR_CANCELED') return;
        setLoading(false);
        setError(err?.response?.status === 404 ? 'Person not found.' : 'Could not load person profile.');
      });

    return () => controller.abort();
  };

  useEffect(() => {
    setPerson(null);
    if (!isValidId) {
      setLoading(false);
      return;
    }
    return loadPerson();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id, isValidId]);

  if (!isValidId) {
    return (
      <RouteShell className="max-w-3xl mx-auto px-4 py-16">
        <div className="rounded-2xl bg-[#151617] border border-white/15 p-8 text-center">
          <AlertCircle size={36} className="text-[#ffad61] mx-auto mb-3" aria-hidden="true" />
          <h1 className="font-display text-4xl text-[#fbf7ef] mb-2">INVALID PROFILE LINK</h1>
          <Link to="/search" className="cta-amber mt-4">Search Catalogue</Link>
        </div>
      </RouteShell>
    );
  }

  if (loading) {
    return (
      <RouteShell className="max-w-[1480px] mx-auto px-4 sm:px-6 min-[1121px]:px-[6vw] py-10 space-y-8">
        <div className="h-44 rounded-2xl bg-[#151617] animate-pulse" />
        <CardGridSkeleton count={8} aspect="portrait" />
      </RouteShell>
    );
  }

  if (error || !person) {
    return (
      <RouteShell className="max-w-3xl mx-auto px-4 py-16">
        <div className="rounded-2xl bg-[#151617] border border-white/15 p-8 text-center">
          <UserRound size={36} className="text-[#ffad61] mx-auto mb-3" aria-hidden="true" />
          <h1 className="font-display text-4xl text-[#fbf7ef] mb-2">PROFILE UNAVAILABLE</h1>
          <p className="text-sm text-[#b5b6ba] mb-6">{error}</p>
          <button type="button" onClick={loadPerson} className="cta-amber">
            <RefreshCw size={16} aria-hidden="true" />
            <span>Retry</span>
          </button>
        </div>
      </RouteShell>
    );
  }

  const profileUrl = !imgFailed ? getProfileUrl(person.profilePath, 'w342') : null;
  const isLongBio = (person.biography || '').length > 320;
  const displayedBio = isLongBio && !bioExpanded ? `${person.biography.slice(0, 320).trim()}…` : person.biography;

  const filteredCredits = (person.filmography || []).filter((item) => {
    if (filter === 'acting') return item.isActing;
    if (filter === 'directing') return item.isDirecting;
    if (filter === 'movie') return item.mediaType === 'movie';
    if (filter === 'tv') return item.mediaType === 'tv';
    return true;
  });

  const initials = person.name
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

  return (
    <RouteShell className="max-w-[1480px] mx-auto px-4 sm:px-6 min-[1121px]:px-[6vw] py-10 pb-24 space-y-10">
      {/* Header Profile */}
      <section className="rounded-2xl bg-[#151617] border border-white/10 p-6 sm:p-8 flex flex-col md:flex-row gap-6 md:gap-8 items-start">
        {profileUrl ? (
          <img
            src={profileUrl}
            alt={person.name}
            onError={() => setImgFailed(true)}
            className="w-32 h-32 sm:w-40 sm:h-40 rounded-2xl object-cover bg-[#0c0d0e] border border-white/15 shrink-0"
          />
        ) : (
          <div className="w-32 h-32 sm:w-40 sm:h-40 rounded-2xl bg-[#0c0d0e] border border-white/15 flex items-center justify-center font-display text-4xl text-[#ffad61] shrink-0">
            {initials}
          </div>
        )}

        <div className="flex-1 min-w-0 space-y-3">
          <div>
            {person.knownForDepartment && <p className="eyebrow mb-1">{person.knownForDepartment}</p>}
            <h1 className="font-display text-4xl sm:text-6xl text-[#fbf7ef]">{person.name}</h1>
          </div>

          <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-[#b5b6ba]">
            {person.birthday && <span>Born {formatDateOnly(person.birthday)}</span>}
            {person.placeOfBirth && <span>{person.placeOfBirth}</span>}
          </div>

          {person.biography ? (
            <div className="max-w-[65ch]">
              <p className="text-sm text-[#fbf7ef]/90 leading-relaxed">{displayedBio}</p>
              {isLongBio && (
                <button
                  type="button"
                  onClick={() => setBioExpanded((v) => !v)}
                  className="mt-1.5 text-xs font-bold text-[#ffad61] hover:underline"
                >
                  {bioExpanded ? 'Show less' : 'Read full biography'}
                </button>
              )}
            </div>
          ) : (
            <p className="text-sm text-[#b5b6ba]">No biography available.</p>
          )}

          <div className="pt-2 flex flex-wrap gap-3">
            <ShareAction
              entity={{
                type: 'person',
                id: person.id,
                title: person.name,
                text: `Explore ${person.name}'s filmography on ThiraiView`,
              }}
              variant="amber"
              label="Share profile"
            />
            <Link to={`/cast-mixer?ids=${person.id}`} className="btn-ghost">
              <UsersRound size={16} aria-hidden="true" />
              <span>Open in Cast mixer</span>
            </Link>
          </div>
        </div>
      </section>

      {/* Filmography */}
      <section aria-labelledby="filmography-heading" className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <h2 id="filmography-heading" className="font-display text-3xl text-[#fbf7ef]">
            FILMOGRAPHY ({filteredCredits.length})
          </h2>

          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter filmography">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                type="button"
                aria-pressed={filter === f.id}
                onClick={() => setFilter(f.id)}
                className={`px-3.5 py-2 rounded-full text-xs font-bold transition-colors min-h-[38px] ${
                  filter === f.id
                    ? 'bg-[#ffad61] text-[#101414]'
                    : 'bg-[#151617] text-[#fbf7ef] border border-white/15 hover:border-[#ffad61]/60'
                }`}
              >
                {f.label}
              </button>
            ))}
            {filter !== 'all' && (
              <button
                type="button"
                onClick={() => setFilter('all')}
                className="btn-ghost text-xs min-h-[38px] px-3"
              >
                Reset
              </button>
            )}
          </div>
        </div>

        {filteredCredits.length > 0 ? (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
            {filteredCredits.map((work) => (
              <MediaCard
                key={work.key}
                item={work}
                aspect="portrait"
                subtitle={work.roles?.join(' · ') || null}
              />
            ))}
          </div>
        ) : (
          <div className="rounded-xl bg-[#151617] border border-white/10 p-8 text-center text-sm text-[#b5b6ba]">
            No credits match the selected filter.
          </div>
        )}
      </section>
    </RouteShell>
  );
}
