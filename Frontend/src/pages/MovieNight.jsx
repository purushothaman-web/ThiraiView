import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, Link } from 'react-router-dom';
import { Search, X, Lock, RotateCcw, Users, Trophy } from 'lucide-react';
import { motion } from 'framer-motion';
import { fetchAutocomplete, fetchMultiByKeys } from '../api/catalogApi';
import { useSession } from '../context/SessionContext';
import { parseTypedKey, getDetailPath, getPosterUrl } from '../utils/media';
import { RouteShell, EmptyState } from '../components/StateViews';
import ShareAction from '../components/ShareAction';
import { EASE_CINEMA } from '../motion/variants';

export default function MovieNight() {
  const {
    preferences,
    effectiveMotion,
    ballotKeys,
    setBallotKeys,
    removeBallotKey,
    setBallotActiveVotes,
  } = useSession();
  const [searchParams, setSearchParams] = useSearchParams();

  const [voterCount, setVoterCount] = useState(3);
  const [candidates, setCandidates] = useState([]);
  const [loading, setLoading] = useState(false);

  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState([]);

  // Private in-memory ballot state (never persisted to storage or URL)
  const [votes, setVotes] = useState({}); // { [key]: count }
  const [currentVoter, setCurrentVoter] = useState(1);
  const [votingStarted, setVotingStarted] = useState(false);
  const [votingComplete, setVotingComplete] = useState(false);
  const [ballotModalOpen, setBallotModalOpen] = useState(false);
  const [voteLockedThisTurn, setVoteLockedThisTurn] = useState(false);

  const openBallotBtnRef = useRef(null);

  useEffect(() => {
    document.title = 'Movie Night — ThiraiView';
  }, []);

  // Import ?keys= on mount (always fresh zero-vote ballot)
  useEffect(() => {
    const raw = searchParams.get('keys');
    if (!raw) return;
    const valid = [];
    const seen = new Set();
    for (const p of raw.split(',')) {
      const parsed = parseTypedKey(p);
      if (parsed && !seen.has(parsed.key) && valid.length < 4) {
        seen.add(parsed.key);
        valid.push(parsed.key);
      }
    }
    if (valid.length > 0) {
      setBallotKeys(valid);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (ballotKeys.length > 0) {
      setSearchParams({ keys: ballotKeys.join(',') }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  }, [ballotKeys, setSearchParams]);

  useEffect(() => {
    setBallotActiveVotes(votingStarted && !votingComplete);
  }, [votingStarted, votingComplete, setBallotActiveVotes]);

  useEffect(() => {
    if (ballotKeys.length === 0) {
      setCandidates([]);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    fetchMultiByKeys(ballotKeys, { region: preferences.region, signal: controller.signal })
      .then((res) => {
        setCandidates(res || []);
        setLoading(false);
      })
      .catch((err) => {
        if (err?.code !== 'ERR_CANCELED') setLoading(false);
      });
    return () => controller.abort();
  }, [ballotKeys, preferences.region]);

  useEffect(() => {
    const trimmed = query.trim();
    if (!trimmed) {
      setSuggestions([]);
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      fetchAutocomplete(trimmed, { type: 'multi', signal: controller.signal })
        .then((res) => setSuggestions(res || []))
        .catch(() => {});
    }, 220);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const resetVoting = () => {
    setVotes({});
    setCurrentVoter(1);
    setVotingStarted(false);
    setVotingComplete(false);
    setBallotModalOpen(false);
    setVoteLockedThisTurn(false);
  };

  const confirmEditIfActive = () => {
    if (!votingStarted || votingComplete) return true;
    const ok = window.confirm('Voting is in progress. Changing candidates or voter count will reset current votes. Continue?');
    if (ok) resetVoting();
    return ok;
  };

  const handleAddCandidate = (item) => {
    setQuery('');
    setSuggestions([]);
    if (ballotKeys.includes(item.key) || ballotKeys.length >= 4) return;
    if (!confirmEditIfActive()) return;
    setBallotKeys((prev) => [...prev, item.key]);
  };

  const handleRemoveCandidate = (key) => {
    if (!confirmEditIfActive()) return;
    removeBallotKey(key);
  };

  const handleVoterCountChange = (count) => {
    if (count === voterCount) return;
    if (!confirmEditIfActive()) return;
    setVoterCount(count);
  };

  const handleCastVote = (key) => {
    if (voteLockedThisTurn) return;
    setVoteLockedThisTurn(true);
    setVotingStarted(true);

    setVotes((prev) => ({
      ...prev,
      [key]: (prev[key] || 0) + 1,
    }));

    setBallotModalOpen(false);
    if (currentVoter >= voterCount) {
      setVotingComplete(true);
    } else {
      setCurrentVoter((v) => v + 1);
    }
    setVoteLockedThisTurn(false);
    openBallotBtnRef.current?.focus();
  };

  const handleRestartWithConfirm = () => {
    if (window.confirm('Restart voting with the same candidates and group size?')) {
      resetVoting();
    }
  };

  const validCandidates = candidates.filter((c) => !c.unavailable);
  const canStartVoting = validCandidates.length >= 2 && validCandidates.length <= 4;

  const maxVotes = votingComplete
    ? Math.max(0, ...validCandidates.map((c) => votes[c.key] || 0))
    : 0;
  const leaders = votingComplete
    ? validCandidates.filter((c) => (votes[c.key] || 0) === maxVotes && maxVotes > 0)
    : [];

  const resultSummaryText = votingComplete
    ? `Movie Night Result (${voterCount} voters): ${leaders.map((l) => l.title).join(' & ')} (${maxVotes} votes)`
    : '';

  return (
    <RouteShell className="max-w-5xl mx-auto px-4 sm:px-6 py-10 pb-24 space-y-8">
      <header className="space-y-2">
        <p className="eyebrow">Pass-Device Private Ballot</p>
        <h1 className="font-display text-5xl sm:text-7xl text-[#fbf7ef]">MOVIE NIGHT</h1>
        <p className="text-sm text-[#b5b6ba] max-w-2xl">
          Participants share one device. Each voter opens a private ballot, picks once, and passes the device before results are revealed. Refreshing resets active votes.
        </p>
      </header>

      {/* Setup: Voters & Candidate Picker */}
      <section className="rounded-2xl bg-[#151617] border border-white/10 p-6 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-2 flex-wrap">
            <Users size={18} className="text-[#ffad61]" aria-hidden="true" />
            <span className="text-xs font-bold uppercase tracking-wider text-[#b5b6ba] mr-2">
              Voters (2–6):
            </span>
            {[2, 3, 4, 5, 6].map((n) => (
              <button
                key={n}
                type="button"
                aria-pressed={voterCount === n}
                onClick={() => handleVoterCountChange(n)}
                className={`w-10 h-10 rounded-full text-sm font-bold ${
                  voterCount === n
                    ? 'bg-[#ffad61] text-[#101414]'
                    : 'bg-[#0c0d0e] text-[#fbf7ef] border border-white/15'
                }`}
              >
                {n}
              </button>
            ))}
          </div>

          {ballotKeys.length >= 2 && (
            <ShareAction
              entity={{
                type: 'movie-night',
                keys: ballotKeys,
                title: 'Movie Night Candidates',
                text: `Vote on tonight's picks on ThiraiView`,
              }}
              variant="ghost"
              label="Share candidates"
            />
          )}
        </div>

        <div className="relative max-w-xl">
          <Search size={18} className="absolute left-4 top-1/2 -translate-y-1/2 text-[#b5b6ba]" aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            disabled={ballotKeys.length >= 4}
            placeholder={ballotKeys.length >= 4 ? 'Maximum 4 candidates added' : 'Nominate a film or series (2–4)…'}
            aria-label="Nominate title for Movie Night"
            className="w-full rounded-full bg-[#0c0d0e] border border-white/15 focus:border-[#ffad61] pl-11 pr-4 py-3 text-sm text-[#fbf7ef]"
          />
          {suggestions.length > 0 && (
            <ul
              role="listbox"
              aria-label="Candidate suggestions"
              className="absolute z-30 mt-2 w-full rounded-2xl bg-[#151617] border border-white/15 shadow-2xl max-h-72 overflow-y-auto divide-y divide-white/10"
            >
              {suggestions.map((s) => (
                <li key={s.key}>
                  <button
                    type="button"
                    onClick={() => handleAddCandidate(s)}
                    className="w-full flex items-center justify-between gap-3 p-3 text-left hover:bg-white/10"
                  >
                    <span className="text-sm font-bold text-[#fbf7ef]">{s.title}</span>
                    <span className="text-xs text-[#b5b6ba]">{s.mediaType === 'tv' ? 'Series' : 'Film'}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Candidate List */}
        {loading ? (
          <div className="h-24 rounded-xl bg-white/5 animate-pulse" aria-busy="true" />
        ) : candidates.length === 0 ? (
          <EmptyState
            title="No candidates nominated yet"
            message="Search above or click Nominate on any film or series to add 2 to 4 candidates."
          />
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {candidates.map((c) => (
              <div
                key={c.key}
                className="rounded-xl bg-[#0c0d0e] border border-white/10 p-3 flex items-center justify-between gap-3"
              >
                {c.unavailable ? (
                  <span className="text-xs text-red-400">Unavailable ({c.key})</span>
                ) : (
                  <div className="flex items-center gap-3 min-w-0">
                    {getPosterUrl(c.posterPath, 'w185') && (
                      <img src={getPosterUrl(c.posterPath, 'w185')} alt="" className="w-10 h-14 rounded object-cover shrink-0" />
                    )}
                    <div className="min-w-0">
                      <Link to={getDetailPath(c)} className="text-sm font-bold text-[#fbf7ef] hover:text-[#ffad61] truncate block">
                        {c.title}
                      </Link>
                      <span className="text-xs text-[#b5b6ba]">
                        {c.mediaType === 'tv' ? 'Series' : 'Film'} {c.year ? `· ${c.year}` : ''}
                      </span>
                    </div>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => handleRemoveCandidate(c.key)}
                  aria-label={`Remove ${c.title || c.key}`}
                  className="w-8 h-8 rounded-full flex items-center justify-center hover:bg-white/10 text-[#b5b6ba]"
                >
                  <X size={15} aria-hidden="true" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Voting Turn or Final Tally */}
      {!canStartVoting ? (
        <div className="rounded-2xl bg-[#151617] border border-white/10 p-6 text-center text-sm text-[#b5b6ba]">
          Add at least <strong className="text-[#fbf7ef]">2 valid candidates</strong> to enable private voting.
        </div>
      ) : !votingComplete ? (
        <section aria-label="Pass-device voting" className="rounded-3xl bg-[#151617] border border-[#ffad61]/40 p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-full bg-[#ffad61]/15 text-[#ffad61] flex items-center justify-center mx-auto">
            <Lock size={22} aria-hidden="true" />
          </div>
          <p className="eyebrow">Private Turn</p>
          <h2 className="font-display text-4xl sm:text-5xl text-[#fbf7ef]">
            VOTER {currentVoter} OF {voterCount}
          </h2>
          <p className="text-sm text-[#b5b6ba] max-w-md mx-auto">
            Hand the device to Voter {currentVoter}. Choices are hidden until you open your private ballot.
          </p>
          <div className="pt-2 flex flex-wrap justify-center gap-3">
            <button
              ref={openBallotBtnRef}
              type="button"
              onClick={() => setBallotModalOpen(true)}
              className="cta-amber"
            >
              Open private ballot
            </button>
            {votingStarted && (
              <button type="button" onClick={handleRestartWithConfirm} className="btn-ghost">
                <RotateCcw size={15} aria-hidden="true" />
                <span>Restart</span>
              </button>
            )}
          </div>
        </section>
      ) : (
        <section aria-label="Voting results" className="rounded-3xl bg-[#151617] border border-[#ffad61]/40 p-6 sm:p-8 space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-full bg-[#ffad61]/20 text-[#ffad61] flex items-center justify-center">
                <Trophy size={22} aria-hidden="true" />
              </div>
              <div>
                <p className="eyebrow">{leaders.length > 1 ? 'Tied Result' : 'Winner'}</p>
                <h2 className="font-display text-3xl sm:text-4xl text-[#fbf7ef]">
                  {leaders.map((l) => l.title).join(' & ')}
                </h2>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <ShareAction
                entity={{
                  type: 'movie-night',
                  keys: ballotKeys,
                  title: 'Movie Night Result',
                  resultSummary: resultSummaryText,
                }}
                variant="ghost"
                label="Share result"
              />
              <button type="button" onClick={handleRestartWithConfirm} className="btn-ghost">
                <RotateCcw size={15} aria-hidden="true" />
                <span>Restart voting</span>
              </button>
            </div>
          </div>

          <div className="space-y-3">
            {validCandidates.map((c) => {
              const count = votes[c.key] || 0;
              const pct = voterCount > 0 ? Math.round((count / voterCount) * 100) : 0;
              const isLeader = leaders.some((l) => l.key === c.key);
              return (
                <div key={c.key} className="rounded-xl bg-[#0c0d0e] border border-white/10 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <Link to={getDetailPath(c)} className="font-bold text-sm text-[#fbf7ef] hover:text-[#ffad61]">
                      {c.title}
                    </Link>
                    <span className={`text-sm font-bold tabular-nums ${isLeader ? 'text-[#ffad61]' : 'text-[#b5b6ba]'}`}>
                      {count} {count === 1 ? 'vote' : 'votes'} ({pct}%)
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-white/10 overflow-hidden">
                    <motion.div
                      initial={effectiveMotion ? { width: '0%' } : false}
                      animate={{ width: `${pct}%` }}
                      transition={{ duration: effectiveMotion ? 0.45 : 0, ease: EASE_CINEMA }}
                      className={`h-full rounded-full ${isLeader ? 'bg-[#ffad61]' : 'bg-white/40'}`}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Private Ballot Modal */}
      {ballotModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/90 backdrop-blur-md"
          role="presentation"
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="private-ballot-title"
            className="w-full max-w-lg rounded-2xl bg-[#151617] border border-white/20 p-6 space-y-5 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="eyebrow">Voter {currentVoter} of {voterCount}</p>
                <h2 id="private-ballot-title" className="text-xl font-bold text-[#fbf7ef]">
                  Cast your private vote
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setBallotModalOpen(false)}
                aria-label="Close ballot without voting"
                className="w-9 h-9 rounded-full flex items-center justify-center bg-white/10 hover:bg-white/20"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>

            <div className="space-y-2.5">
              {validCandidates.map((c) => (
                <button
                  key={c.key}
                  type="button"
                  disabled={voteLockedThisTurn}
                  onClick={() => handleCastVote(c.key)}
                  className="w-full flex items-center justify-between gap-3 rounded-xl bg-[#0c0d0e] border border-white/15 hover:border-[#ffad61] p-4 text-left transition-colors"
                >
                  <div>
                    <p className="font-bold text-[#fbf7ef]">{c.title}</p>
                    <p className="text-xs text-[#b5b6ba]">
                      {c.mediaType === 'tv' ? 'TV Series' : 'Film'} {c.year ? `· ${c.year}` : ''}
                    </p>
                  </div>
                  <span className="px-3 py-1 rounded-full bg-[#ffad61]/15 text-[#ffad61] text-xs font-bold">
                    Vote
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </RouteShell>
  );
}
