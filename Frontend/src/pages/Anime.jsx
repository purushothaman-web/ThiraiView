import React from 'react';
import BrowseCatalog from '../components/BrowseCatalog';

export default function Anime() {
  return (
    <BrowseCatalog
      catalogType="anime"
      eyebrow="Japanese Animation"
      title="ANIME"
      description="Japanese animation films and series from the live catalogue."
      crossLinks={[
        { to: '/movies', label: 'All movies' },
        { to: '/series', label: 'All series' },
      ]}
    />
  );
}
