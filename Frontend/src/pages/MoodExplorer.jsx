import React, { useState, useEffect } from 'react';
import { fetchMoods } from '../api/catalogApi';
import { useSession } from '../context/SessionContext';
import { RouteShell, CardGridSkeleton, SectionError, EmptyState } from '../components/StateViews';
import MediaCard from '../components/MediaCard';

const MOODS = [
  { id: 'Tense', desc: 'Thrillers, mysteries & crime' },
  { id: 'Reflective', desc: 'Drama, romance & history' },
  { id: 'Curious', desc: 'Sci-fi, puzzles & documentaries' },
  { id: 'Adrenaline', desc: 'Action & high-momentum adventure' },
  { id: 'Uplifting', desc: 'Warm comedies & family' },
];

export default function MoodExplorer() {
  const { preferences } = useSession();
  const [mood, setMood] = useState('Tense');
  const [energy, setEnergy] = useState('High');
  const [pace, setPace] = useState('Medium');

  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    document.title = 'Mood Explorer — ThiraiView';
  }, []);

  const loadMoods = () => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    fetchMoods(
      { mood, energy, pace, language: preferences.preferredLanguage },
      { signal: controller.signal }
    )
      .then((res) => {
        setResults(res.results || []);
        setLoading(false);
      })
      .catch((err) => {
        if (err?.code === 'ERR_CANCELED') return;
        setError('Could not load mood recommendations.');
        setLoading(false);
      });
    return () => controller.abort();
  };

  useEffect(() => {
    return loadMoods();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mood, energy, pace, preferences.preferredLanguage]);

  return (
    <RouteShell className="max-w-[1480px] mx-auto px-4 sm:px-6 min-[1121px]:px-[6vw] py-10 pb-24 space-y-8">
      <header className="space-y-2">
        <p className="eyebrow">Explainable Ranking</p>
        <h1 className="font-display text-5xl sm:text-7xl text-[#fbf7ef]">MOOD EXPLORER</h1>
        <p className="text-sm text-[#b5b6ba] max-w-2xl">
          Every match is ranked transparently by mood genre overlap, your preferred language, and selected pacing.
        </p>
      </header>

      <section className="rounded-2xl bg-[#151617] border border-white/10 p-6 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5" role="radiogroup" aria-label="Select mood">
          {MOODS.map((m) => (
            <button
              key={m.id}
              type="button"
              role="radio"
              aria-checked={mood === m.id}
              onClick={() => setMood(m.id)}
              className={`rounded-xl p-4 text-left border transition-colors ${
                mood === m.id
                  ? 'bg-[#ffad61] text-[#101414] border-[#ffad61]'
                  : 'bg-[#0c0d0e] text-[#fbf7ef] border-white/15 hover:border-[#ffad61]/60'
              }`}
            >
              <p className="font-bold text-sm">{m.id}</p>
              <p className={`text-xs mt-1 ${mood === m.id ? 'text-[#101414]/80' : 'text-[#b5b6ba]'}`}>{m.desc}</p>
            </button>
          ))}
        </div>

        <div className="flex flex-wrap gap-6 pt-3 border-t border-white/10">
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-[#b5b6ba]">Energy:</span>
            {['High', 'Low'].map((e) => (
              <button
                key={e}
                type="button"
                aria-pressed={energy === e}
                onClick={() => setEnergy(e)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold min-h-[36px] ${
                  energy === e ? 'bg-[#ffad61] text-[#101414]' : 'bg-[#0c0d0e] text-[#fbf7ef] border border-white/15'
                }`}
              >
                {e}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-bold text-[#b5b6ba]">Pace:</span>
            {['Fast', 'Medium', 'Slow'].map((p) => (
              <button
                key={p}
                type="button"
                aria-pressed={pace === p}
                onClick={() => setPace(p)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold min-h-[36px] ${
                  pace === p ? 'bg-[#ffad61] text-[#101414]' : 'bg-[#0c0d0e] text-[#fbf7ef] border border-white/15'
                }`}
              >
                {p}
              </button>
            ))}
          </div>
        </div>
      </section>

      {loading ? (
        <CardGridSkeleton count={8} aspect="portrait" />
      ) : error ? (
        <SectionError title="Mood explorer unavailable" message={error} onRetry={loadMoods} />
      ) : results.length === 0 ? (
        <EmptyState
          title="No matches for this combination"
          message="Try switching pace to Medium or changing your preferred language."
          actionLabel="Reset pace"
          onAction={() => setPace('Medium')}
        />
      ) : (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
          {results.map((item) => (
            <MediaCard
              key={item.key}
              item={item}
              aspect="portrait"
              subtitle={item.reasons?.join(' · ') || `Score ${item.moodScore}`}
            />
          ))}
        </div>
      )}
    </RouteShell>
  );
}
