import React, { Suspense, lazy } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import ErrorBoundary from './pages/ErrorBoundary';
import { ToastProvider } from './components/ui/Toast';
import AxiosInterceptor from './components/AxiosInterceptor';
import { SessionProvider } from './context/SessionContext';
import Home from './pages/Home';

const Explore = lazy(() => import('./pages/Explore'));
const Movies = lazy(() => import('./pages/Movies'));
const Series = lazy(() => import('./pages/Series'));
const Anime = lazy(() => import('./pages/Anime'));
const Regional = lazy(() => import('./pages/Regional'));
const MovieDetail = lazy(() => import('./pages/MovieDetail'));
const SeriesDetail = lazy(() => import('./pages/SeriesDetail'));
const PersonDetail = lazy(() => import('./pages/PersonDetail'));
const Search = lazy(() => import('./pages/Search'));
const TimeSlotPicker = lazy(() => import('./pages/TimeSlotPicker'));
const MoodExplorer = lazy(() => import('./pages/MoodExplorer'));
const GenreBlender = lazy(() => import('./pages/GenreBlender'));
const CastMixer = lazy(() => import('./pages/CastMixer'));
const MovieComparator = lazy(() => import('./pages/MovieComparator'));
const Surprise = lazy(() => import('./pages/Surprise'));
const MovieNight = lazy(() => import('./pages/MovieNight'));
const Calendar = lazy(() => import('./pages/Calendar'));
const Preferences = lazy(() => import('./pages/Preferences'));
const NotFound = lazy(() => import('./pages/NotFound'));

function PageFallback() {
  return (
    <div className="min-h-[60vh] flex items-center justify-center text-sm text-[#b5b6ba]" aria-busy="true">
      Loading…
    </div>
  );
}

function App() {
  const location = useLocation();

  return (
    <ErrorBoundary>
      <SessionProvider>
        <div className="min-h-screen flex flex-col bg-[#0c0d0e] text-[#fbf7ef] relative">
          <ToastProvider>
            <AxiosInterceptor />
            <Navbar />

            <main id="main-content" className="flex-grow">
              <Suspense fallback={<PageFallback />}>
                <AnimatePresence mode="wait">
                  <Routes location={location} key={location.pathname}>
                    <Route path="/" element={<Home />} />
                    <Route path="/explore" element={<Explore />} />
                    <Route path="/movies" element={<Movies />} />
                    <Route path="/series" element={<Series />} />
                    <Route path="/anime" element={<Anime />} />
                    <Route path="/regional" element={<Regional />} />
                    <Route path="/movies/:sourceId" element={<MovieDetail />} />
                    <Route path="/series/:sourceId" element={<SeriesDetail />} />
                    <Route path="/people/:id" element={<PersonDetail />} />
                    <Route path="/search" element={<Search />} />
                    <Route path="/time-slot" element={<TimeSlotPicker />} />
                    <Route path="/moods" element={<MoodExplorer />} />
                    <Route path="/genre-blender" element={<GenreBlender />} />
                    <Route path="/cast-mixer" element={<CastMixer />} />
                    <Route path="/compare" element={<MovieComparator />} />
                    <Route path="/surprise" element={<Surprise />} />
                    <Route path="/movie-night" element={<MovieNight />} />
                    <Route path="/calendar" element={<Calendar />} />
                    <Route path="/preferences" element={<Preferences />} />
                    <Route path="*" element={<NotFound />} />
                  </Routes>
                </AnimatePresence>
              </Suspense>
            </main>

            <Footer />
          </ToastProvider>
        </div>
      </SessionProvider>
    </ErrorBoundary>
  );
}

export default App;
