import React, { useEffect } from 'react';
import { Link } from 'react-router-dom';
import { CurtainMark } from '../components/CurtainMark';
import { RouteShell } from '../components/StateViews';

export default function NotFound() {
  useEffect(() => {
    document.title = 'Page Not Found — ThiraiView';
  }, []);

  return (
    <RouteShell className="max-w-2xl mx-auto px-4 py-20 text-center space-y-6">
      <CurtainMark size={52} className="mx-auto" />
      <p className="eyebrow">404 · Off Screen</p>
      <h1 className="font-display text-6xl sm:text-8xl text-[#fbf7ef]">SCENE NOT FOUND</h1>
      <p className="text-sm sm:text-base text-[#b5b6ba] max-w-md mx-auto">
        The path you requested does not match any film, series, or discovery tool in ThiraiView.
      </p>
      <div className="flex flex-wrap justify-center gap-3 pt-2">
        <Link to="/" className="cta-amber">Return Home</Link>
        <Link to="/search" className="btn-ghost">Search Catalogue</Link>
        <Link to="/explore" className="btn-ghost">Explore Tools</Link>
      </div>
    </RouteShell>
  );
}
