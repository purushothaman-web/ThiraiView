import React from 'react';
import BrowseCatalog from '../components/BrowseCatalog';

export default function Series() {
  return (
    <BrowseCatalog
      catalogType="tv"
      eyebrow="Television"
      title="TV SERIES"
      description="Browse series with season guides, episode runtimes, and spoiler-safe previews."
      crossLinks={[
        { to: '/movies', label: 'Movies' },
        { to: '/anime', label: 'Anime' },
        { to: '/calendar', label: 'Release calendar' },
      ]}
    />
  );
}
