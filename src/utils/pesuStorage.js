const PESU_DATA_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const PESU_USERNAME_KEY = 'pesu_username';

export function isPESUCacheFresh() {
  const savedAt = Number(localStorage.getItem('pesu_saved_at'));
  return savedAt > 0 && Date.now() - savedAt < PESU_DATA_TTL_MS;
}

export function readFreshPESUStorage(key) {
  return isPESUCacheFresh() ? localStorage.getItem(key) : null;
}

export function retainSavedPortalData(data) {
  const needsProvisional = data.results && !Array.isArray(data.results.provisional);
  const needsSeating = !Array.isArray(data.seating?.entries);
  if (!needsProvisional && !needsSeating) return data;

  let saved;
  try {
    saved = JSON.parse(readFreshPESUStorage('pesu_portal_data'));
  } catch {
    return data;
  }
  const lastSynced = readFreshPESUStorage('pesu_last_synced');
  const portalData = { ...data };

  if (needsProvisional && saved?.results?.provisional?.length) {
    portalData.results = {
      ...data.results,
      provisional: saved.results.provisional,
      provisionalSavedAt: saved.results.provisionalSavedAt || lastSynced,
    };
  }
  if (needsSeating && saved?.seating?.entries?.length) {
    portalData.seating = { entries: saved.seating.entries, savedAt: saved.seating.savedAt || lastSynced };
  }
  return portalData;
}

export function clearPESUStorage() {
  ['pesu_profile', 'pesu_portal_data', 'pesu_last_synced', 'pesu_saved_at', PESU_USERNAME_KEY]
    .forEach((key) => localStorage.removeItem(key));
}
