import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { UserRound, ChevronDown, ChevronUp } from 'lucide-react';
import { getProfileUrl } from '../utils/media';

function PersonAvatar({ name, profilePath }) {
  const [failed, setFailed] = useState(false);
  const url = getProfileUrl(profilePath, 'w185');
  const initials = (name || '?')
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();

  if (url && !failed) {
    return (
      <img
        src={url}
        alt={name}
        loading="lazy"
        onError={() => setFailed(true)}
        className="w-14 h-14 rounded-full object-cover bg-[#1e2023] shrink-0"
      />
    );
  }
  return (
    <div
      className="w-14 h-14 rounded-full bg-[#1e2023] border border-white/10 flex items-center justify-center text-sm font-bold text-[#ffad61] shrink-0"
      aria-hidden="true"
    >
      {initials || <UserRound size={20} />}
    </div>
  );
}

export default function CastList({ directors = [], creators = [], cast = [] }) {
  const [expanded, setExpanded] = useState(false);
  const visibleCast = expanded ? cast : cast.slice(0, 6);

  const leadCredits = directors.length > 0 ? directors : creators;
  const leadLabel = directors.length > 0 ? 'Directed by' : 'Created by';

  if (leadCredits.length === 0 && cast.length === 0) {
    return (
      <p className="text-sm text-[#b5b6ba]">Cast and crew credits are not available for this title.</p>
    );
  }

  return (
    <div className="space-y-6">
      {leadCredits.length > 0 && (
        <div>
          <p className="eyebrow mb-2.5">{leadLabel}</p>
          <div className="flex flex-wrap gap-3">
            {leadCredits.map((person) =>
              person.id ? (
                <Link
                  key={`${person.id}-${person.job || 'lead'}`}
                  to={`/people/${person.id}`}
                  className="inline-flex items-center gap-3 rounded-full bg-[#151617] border border-white/15 hover:border-[#ffad61]/60 pr-4 pl-1.5 py-1.5 transition-colors"
                >
                  <PersonAvatar name={person.name} profilePath={person.profilePath} />
                  <div>
                    <span className="text-sm font-bold text-[#fbf7ef] block leading-tight">
                      {person.name}
                    </span>
                    <span className="text-xs text-[#b5b6ba]">{person.job || (directors.length > 0 ? 'Director' : 'Creator')}</span>
                  </div>
                </Link>
              ) : (
                <div
                  key={person.name}
                  className="inline-flex items-center gap-3 rounded-full bg-[#151617] border border-white/10 pr-4 pl-1.5 py-1.5"
                >
                  <PersonAvatar name={person.name} profilePath={person.profilePath} />
                  <span className="text-sm font-bold text-[#fbf7ef]">{person.name}</span>
                </div>
              )
            )}
          </div>
        </div>
      )}

      {cast.length > 0 && (
        <div>
          <div className="flex items-center justify-between gap-4 mb-3">
            <p className="eyebrow">Cast ({cast.length})</p>
            {cast.length > 6 && (
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="btn-ghost min-h-[36px] px-3 text-xs"
              >
                {expanded ? (
                  <>
                    <ChevronUp size={14} aria-hidden="true" />
                    <span>Collapse cast</span>
                  </>
                ) : (
                  <>
                    <ChevronDown size={14} aria-hidden="true" />
                    <span>Show all ({cast.length})</span>
                  </>
                )}
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {visibleCast.map((member, idx) => {
              const inner = (
                <div className="flex items-center gap-3 rounded-xl bg-[#151617] border border-white/10 hover:border-[#ffad61]/50 p-3 transition-colors">
                  <PersonAvatar name={member.name} profilePath={member.profilePath} />
                  <div className="min-w-0">
                    <p className="text-sm font-bold text-[#fbf7ef] truncate">{member.name}</p>
                    {member.character && (
                      <p className="text-xs text-[#b5b6ba] truncate">{member.character}</p>
                    )}
                  </div>
                </div>
              );

              return member.id ? (
                <Link key={`${member.id}-${idx}`} to={`/people/${member.id}`}>
                  {inner}
                </Link>
              ) : (
                <div key={`${member.name}-${idx}`}>{inner}</div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
