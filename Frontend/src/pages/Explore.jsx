import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import {
  Clock,
  Smile,
  Columns2,
  Shuffle,
  UsersRound,
  Layers,
  CalendarDays,
  Users,
  Film,
  Tv,
  Search,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import { fetchCollection } from '../api/catalogApi';
import { useSession } from '../context/SessionContext';
import { RouteShell, CardGridSkeleton, SectionError } from '../components/StateViews';
import MediaCard from '../components/MediaCard';

const TOOLS = [
  { to: '/time-slot', title: 'Time finder', desc: 'Match films or episodes to your exact available minutes.', icon: Clock },
  { to: '/moods', title: 'Mood explorer', desc: 'Explainable ranking across Tense, Reflective, Curious, Adrenaline & Uplifting.', icon: Smile },
  { to: '/compare', title: 'Compare', desc: 'Side-by-side comparison of 2 to 4 films or series.', icon: Columns2 },
  { to: '/surprise', title: 'Surprise me', desc: 'Spin a blind or revealed pick from the catalogue.', icon: Shuffle },
  { to: '/cast-mixer', title: 'Cast mixer', desc: 'Blend up to 4 actors or directors to find shared credits.', icon: UsersRound },
  { to: '/genre-blender', title: 'Genre blender', desc: 'Intersect or combine film and series genres.', icon: Layers },
  { to: '/calendar', title: 'Release calendar', desc: 'Monthly regional film releases and TV premieres.', icon: CalendarDays },
  { to: '/movie-night', title: 'Movie night', desc: 'Pass-device private voting for 2 to 6 people.', icon: Users },
  { to: '/regional', title: 'Indian cinema', desc: 'Tamil, Malayalam, Hindi, Telugu & Kannada cinema.', icon: Film },
  { to: '/anime', title: 'Anime', desc: 'Japanese animation films and series.', icon: Sparkles },
  { to: '/search', title: 'Search', desc: 'Search films, series, and people in any script.', icon: Search },
  { to: '/preferences', title: 'Preferences', desc: 'Motion control, preferred language, and provider region.', icon: SlidersHorizontal },
];

const COLLECTIONS = [
  { id: 'trending', label: 'Trending' },
  { id: 'top_rated', label: 'Top Rated' },
  { id: 'upcoming', label: 'Upcoming' },
  { id: 'action', label: 'Action' },
  { id: 'comedy', label: 'Comedy' },
  { id: 'scifi', label: 'Sci-Fi' },
  { id: 'horror', label: 'Horror' },
];

const ARCHIVE_YEARS = [2025, 2024, 2020, 2015, 2010, 2000, 1995];

export default function Explore() {
  const { preferences } = useSession();
  const [activeCollection, setActiveCollection] = useState('trending');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    document.title = 'Explore — ThiraiView';
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    fetchCollection(activeCollection, { region: preferences.region }, { signal: controller.signal })
      .then((data) => {
        setItems((data || []).slice(0, 8));
        setLoading(false);
      })
      .catch((err) => {
        if (err?.code === 'ERR_CANCELED') return;
        setError('Could not load this collection.');
        setLoading(false);
      });
    return () => controller.abort();
  }, [activeCollection, preferences.region]);

  return (
    <RouteShell className="max-w-[1480px] mx-auto px-4 sm:px-6 min-[1121px]:px-[6vw] py-10 pb-24 space-y-14">
      <header className="space-y-2">
        <p className="eyebrow">All 12 Discovery Tools</p>
        <h1 className="font-display text-5xl sm:text-7xl text-[#fbf7ef]">EXPLORE</h1>
        <p className="text-sm sm:text-base text-[#b5b6ba] max-w-2xl">
          Every way to narrow down what to watch tonight—from exact time windows and Film DNA blends to pass-device group voting.
        </p>
      </header>

      {/* 12 Discovery Tools */}
      <section aria-label="Discovery tools">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3 sm:gap-4">
          {TOOLS.map((tool) => {
            const Icon = tool.icon;
            return (
              <Link
                key={tool.to}
                to={tool.to}
                className="rounded-2xl bg-[#151617] border border-white/10 hover:border-[#ffad61]/60 p-5 flex items-start gap-4 transition-colors"
              >
                <div className="w-11 h-11 rounded-full bg-[#ffad61]/15 text-[#ffad61] flex items-center justify-center shrink-0">
                  <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-bold text-[#fbf7ef]">{tool.title}</h2>
                  <p className="text-xs text-[#b5b6ba] mt-1 leading-relaxed">{tool.desc}</p>
                </div>
              </Link>
            );
          })}
        </div>
      </section>

      {/* Archive by Release Year */}
      <section aria-labelledby="archive-heading" className="rounded-2xl bg-[#151617] border border-white/10 p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-4">
          <div>
            <p className="eyebrow mb-1">Dated Archive</p>
            <h2 id="archive-heading" className="font-display text-3xl text-[#fbf7ef]">
              FROM THE ARCHIVE
            </h2>
          </div>
          <Link to="/movies" className="text-xs font-bold text-[#ffad61] hover:underline">
            Full movie catalogue
          </Link>
        </div>
        <div className="flex flex-wrap gap-2">
          {ARCHIVE_YEARS.map((yr) => (
            <Link
              key={yr}
              to={`/movies?year=${yr}`}
              className="px-4 py-2 rounded-full bg-[#0c0d0e] border border-white/15 hover:border-[#ffad61] text-sm font-bold text-[#fbf7ef] transition-colors"
            >
              {yr}
            </Link>
          ))}
        </div>
      </section>

      {/* Curated Collections */}
      <section aria-labelledby="collections-heading" className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <p className="eyebrow mb-1">Curated Shelves</p>
            <h2 id="collections-heading" className="font-display text-3xl text-[#fbf7ef]">
              COLLECTIONS
            </h2>
          </div>

          <div className="flex flex-wrap gap-2" role="tablist" aria-label="Select collection">
            {COLLECTIONS.map((col) => (
              <button
                key={col.id}
                type="button"
                role="tab"
                aria-selected={activeCollection === col.id}
                onClick={() => setActiveCollection(col.id)}
                className={`px-3.5 py-2 rounded-full text-xs font-bold transition-colors min-h-[38px] ${
                  activeCollection === col.id
                    ? 'bg-[#ffad61] text-[#101414]'
                    : 'bg-[#151617] text-[#fbf7ef] border border-white/15 hover:border-[#ffad61]/60'
                }`}
              >
                {col.label}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <CardGridSkeleton count={8} aspect="portrait" />
        ) : error ? (
          <SectionError title="Collection unavailable" message={error} onRetry={() => setActiveCollection(activeCollection)} />
        ) : (
          <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
            {items.map((item) => (
              <MediaCard key={item.key} item={item} aspect="portrait" />
            ))}
          </div>
        )}
      </section>
    </RouteShell>
  );
}
