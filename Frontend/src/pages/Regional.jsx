import React from 'react';
import BrowseCatalog from '../components/BrowseCatalog';

export default function Regional() {
  return (
    <BrowseCatalog
      catalogType="indian"
      eyebrow="Across India"
      title="INDIAN CINEMA"
      description="Films originating from India across Tamil, Malayalam, Hindi, Telugu, and Kannada."
      crossLinks={[
        { to: '/movies', label: 'All movies' },
        { to: '/series', label: 'TV series' },
      ]}
    />
  );
}
