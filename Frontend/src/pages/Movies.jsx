import React from 'react';
import BrowseCatalog from '../components/BrowseCatalog';

export default function Movies() {
  return (
    <BrowseCatalog
      catalogType="movie"
      eyebrow="Feature Films"
      title="MOVIES"
      description="Explore feature films across languages, filter by release year, or sort by runtime and rating."
      crossLinks={[
        { to: '/regional', label: 'Indian cinema' },
        { to: '/anime', label: 'Anime' },
        { to: '/time-slot', label: 'Time finder' },
      ]}
    />
  );
}
