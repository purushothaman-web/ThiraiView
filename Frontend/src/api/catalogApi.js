import apiClient from './axiosInstance';

export async function fetchCollection(type, params = {}, { signal } = {}) {
  const { data } = await apiClient.get(`/catalog/collection/${type}`, {
    params,
    signal,
    suppressToast: true,
  });
  return data;
}

export async function fetchBrowse(params = {}, { signal } = {}) {
  const { data } = await apiClient.get('/catalog/browse', {
    params,
    signal,
    suppressToast: true,
  });
  return data;
}

export async function fetchMovieDetail(sourceId, { region = 'IN', signal } = {}) {
  const { data } = await apiClient.get(`/catalog/movies/${encodeURIComponent(sourceId)}`, {
    params: { region },
    signal,
    suppressToast: true,
  });
  return data;
}

export async function fetchMovieDNA(sourceId, { signal } = {}) {
  const { data } = await apiClient.get(`/catalog/dna/${encodeURIComponent(sourceId)}`, {
    signal,
    suppressToast: true,
  });
  return data;
}

export async function fetchSeriesDetail(sourceId, { region = 'IN', signal } = {}) {
  const { data } = await apiClient.get(`/catalog/series/${encodeURIComponent(sourceId)}`, {
    params: { region },
    signal,
    suppressToast: true,
  });
  return data;
}

export async function fetchSeasonDetail(sourceId, seasonNumber, { signal } = {}) {
  const { data } = await apiClient.get(`/catalog/series/${encodeURIComponent(sourceId)}/seasons/${seasonNumber}`, {
    signal,
    suppressToast: true,
  });
  return data;
}

export async function fetchPersonDetail(id, { signal } = {}) {
  const { data } = await apiClient.get(`/catalog/people/${id}`, {
    signal,
    suppressToast: true,
  });
  return data;
}

export async function searchPeople(q, { signal } = {}) {
  const { data } = await apiClient.get('/catalog/people/search', {
    params: { q },
    signal,
    suppressToast: true,
  });
  return data;
}

export async function searchCatalog(params = {}, { signal } = {}) {
  const { data } = await apiClient.get('/catalog/search', {
    params,
    signal,
    suppressToast: true,
  });
  return data;
}

export async function fetchAutocomplete(q, { type = 'multi', signal } = {}) {
  const { data } = await apiClient.get('/catalog/autocomplete', {
    params: { q, type },
    signal,
    suppressToast: true,
  });
  return data;
}

export async function fetchTimeSlot(params = {}, { signal } = {}) {
  const { data } = await apiClient.get('/catalog/time-slot', {
    params,
    signal,
    suppressToast: true,
  });
  return data;
}

export async function fetchMoods(params = {}, { signal } = {}) {
  const { data } = await apiClient.get('/catalog/moods', {
    params,
    signal,
    suppressToast: true,
  });
  return data;
}

export async function fetchByCast(params = {}, { signal } = {}) {
  const { data } = await apiClient.get('/catalog/discover/cast', {
    params,
    signal,
    suppressToast: true,
  });
  return data;
}

export async function fetchByGenres(params = {}, { signal } = {}) {
  const { data } = await apiClient.get('/catalog/genres', {
    params,
    signal,
    suppressToast: true,
  });
  return data;
}

export async function fetchMultiByKeys(keys, { region = 'IN', signal } = {}) {
  if (!keys || keys.length === 0) return [];
  const { data } = await apiClient.get('/catalog/multi', {
    params: { keys: keys.join(','), region },
    signal,
    suppressToast: true,
  });
  return data;
}

export async function fetchCalendar(params = {}, { signal } = {}) {
  const { data } = await apiClient.get('/catalog/calendar', {
    params,
    signal,
    suppressToast: true,
  });
  return data;
}
