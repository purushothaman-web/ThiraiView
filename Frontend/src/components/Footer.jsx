import React from 'react';
import { Link } from 'react-router-dom';
import { CurtainMark } from './CurtainMark';

export default function Footer() {
  return (
    <footer className="border-t border-white/10 bg-[#0c0d0e] text-[#b5b6ba] pb-24 min-[1121px]:pb-10 pt-10">
      <div className="max-w-[1480px] mx-auto px-4 sm:px-6 min-[1121px]:px-[5vw] flex flex-col md:flex-row items-start md:items-center justify-between gap-6">
        <div className="flex items-start gap-3">
          <CurtainMark size={30} />
          <div>
            <p className="text-sm font-bold text-[#fbf7ef]">ThiraiView</p>
            <p className="text-xs text-[#b5b6ba] max-w-md mt-1">
              Free, account-free cinema discovery. Film, series, and people data provided by TMDB. Regional streaming and rental offers attributed via JustWatch.
            </p>
          </div>
        </div>

        <nav aria-label="Footer" className="flex flex-wrap gap-x-6 gap-y-2 text-xs font-semibold">
          <Link to="/explore" className="hover:text-[#ffad61]">Explore all tools</Link>
          <Link to="/calendar" className="hover:text-[#ffad61]">Release calendar</Link>
          <Link to="/time-slot" className="hover:text-[#ffad61]">Time finder</Link>
          <Link to="/compare" className="hover:text-[#ffad61]">Compare</Link>
          <Link to="/preferences" className="hover:text-[#ffad61]">Preferences</Link>
        </nav>
      </div>
    </footer>
  );
}
