import React from 'react';
import { NavLink, Link, useLocation } from 'react-router-dom';
import {
  House,
  LayoutGrid,
  Film,
  Tv,
  Users,
  Search,
  SlidersHorizontal,
  Pause,
  Play,
} from 'lucide-react';
import { BrandLockup } from './CurtainMark';
import { useSession } from '../context/SessionContext';

const PRIMARY_NAV = [
  { to: '/', label: 'Home', icon: House, end: true },
  { to: '/explore', label: 'Explore', icon: LayoutGrid },
  { to: '/movies', label: 'Movies', icon: Film },
  { to: '/series', label: 'Series', icon: Tv },
  { to: '/movie-night', label: 'Movie night', icon: Users },
];

export default function Navbar() {
  const location = useLocation();
  const { preferences, osReducedMotion, toggleMotionPause, ballotKeys } = useSession();

  const isOverlayPage =
    location.pathname === '/' ||
    location.pathname.startsWith('/movies/') ||
    location.pathname.startsWith('/series/');

  const motionLabel = osReducedMotion
    ? 'Motion reduced by system settings'
    : preferences.motionPaused
      ? 'Resume motion'
      : 'Pause motion';

  return (
    <>
      <a href="#main-content" className="skip-link">
        Skip to main content
      </a>

      <header
        className={`w-full z-40 transition-colors duration-200 ${
          isOverlayPage
            ? 'fixed top-0 left-0 right-0 bg-gradient-to-b from-[#0c0d0e]/90 via-[#0c0d0e]/55 to-transparent'
            : 'sticky top-0 bg-[#0c0d0e]/95 backdrop-blur-md border-b border-white/10'
        }`}
      >
        <div className="max-w-[1480px] mx-auto px-4 sm:px-6 min-[1121px]:px-[5vw] h-[72px] min-[1121px]:h-[92px] flex items-center justify-between gap-4">
          <BrandLockup />

          {/* Desktop 5-item pill nav (> 1120px) */}
          <nav
            aria-label="Primary"
            className="hidden min-[1121px]:flex items-center gap-1 rounded-full bg-[#151617]/80 backdrop-blur-md border border-white/15 p-1.5"
          >
            {PRIMARY_NAV.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `inline-flex items-center gap-2 px-4 py-2 rounded-full text-sm font-semibold transition-colors min-h-[40px] ${
                      isActive
                        ? 'bg-[#ffad61] text-[#101414]'
                        : 'text-[#fbf7ef]/85 hover:text-[#fbf7ef] hover:bg-white/10'
                    }`
                  }
                >
                  <Icon size={17} strokeWidth={1.8} aria-hidden="true" />
                  <span>{item.label}</span>
                  {item.to === '/movie-night' && ballotKeys.length > 0 && (
                    <span className="ml-0.5 px-1.5 py-0.5 text-[10px] font-bold rounded-full bg-[#0c0d0e]/30">
                      {ballotKeys.length}
                    </span>
                  )}
                </NavLink>
              );
            })}
          </nav>

          {/* Right utility icons */}
          <div className="flex items-center gap-2">
            <Link
              to="/search"
              aria-label="Search catalogue"
              title="Search catalogue"
              className={`w-11 h-11 rounded-full flex items-center justify-center border transition-colors ${
                location.pathname === '/search'
                  ? 'bg-[#ffad61] text-[#101414] border-[#ffad61]'
                  : 'bg-[#151617]/80 text-[#fbf7ef] border-white/15 hover:bg-white/15'
              }`}
            >
              <Search size={19} strokeWidth={1.8} aria-hidden="true" />
            </Link>

            <button
              type="button"
              onClick={toggleMotionPause}
              aria-label={motionLabel}
              title={motionLabel}
              aria-pressed={preferences.motionPaused || osReducedMotion}
              disabled={osReducedMotion}
              className={`w-11 h-11 rounded-full flex items-center justify-center border transition-colors ${
                preferences.motionPaused || osReducedMotion
                  ? 'bg-[#ffad61]/20 text-[#ffad61] border-[#ffad61]/50'
                  : 'bg-[#151617]/80 text-[#fbf7ef] border-white/15 hover:bg-white/15'
              } disabled:opacity-60`}
            >
              {preferences.motionPaused || osReducedMotion ? (
                <Play size={18} strokeWidth={1.8} aria-hidden="true" />
              ) : (
                <Pause size={18} strokeWidth={1.8} aria-hidden="true" />
              )}
            </button>

            <Link
              to="/preferences"
              aria-label="Preferences"
              title="Preferences"
              className={`w-11 h-11 rounded-full flex items-center justify-center border transition-colors ${
                location.pathname === '/preferences'
                  ? 'bg-[#ffad61] text-[#101414] border-[#ffad61]'
                  : 'bg-[#151617]/80 text-[#fbf7ef] border-white/15 hover:bg-white/15'
              }`}
            >
              <SlidersHorizontal size={19} strokeWidth={1.8} aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      {/* Fixed Bottom Navigation (<= 1120px) */}
      <nav
        aria-label="Mobile primary"
        className="min-[1121px]:hidden fixed bottom-0 left-0 right-0 z-40 bg-[#0c0d0e]/95 backdrop-blur-md border-t border-white/15 pb-[env(safe-area-inset-bottom)]"
      >
        <div className="grid grid-cols-5 max-w-xl mx-auto">
          {PRIMARY_NAV.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  `flex flex-col items-center justify-center gap-1 py-2 px-1 min-h-[56px] text-[11px] font-semibold transition-colors ${
                    isActive ? 'text-[#ffad61]' : 'text-[#b5b6ba] hover:text-[#fbf7ef]'
                  }`
                }
              >
                <Icon size={20} strokeWidth={1.8} aria-hidden="true" />
                <span className="truncate max-w-full">{item.label}</span>
              </NavLink>
            );
          })}
        </div>
      </nav>
    </>
  );
}
