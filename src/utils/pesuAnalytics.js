import { SemesterPresets } from '../constants/presets.js';
import { mapProfileToPreset, parseSemester } from './pesuMapping.js';
import { findBestPreset, mergeSemesterSubjects, normalizeName } from './resultsImport.js';

function resultSemester(entry) {
  return parseSemester(entry.semester) ?? parseSemester(entry.semesterLabel);
}

function getFirstYearCycle(subjects) {
  const names = subjects.map(({ name }) => normalizeName(name));
  const physics = names.some((name) => /\bengineering physics\b/.test(name));
  const chemistry = names.some((name) => /\bengineering chemistry\b/.test(name));
  if (physics === chemistry) return null;
  return physics ? 'Physics Cycle' : 'Chemistry Cycle';
}

export function getImportedPesuPreset(profile, semester, subjects) {
  const mapping = mapProfileToPreset({ ...profile, semester });
  if (mapping.presetName || mapping.status === 'no-preset') return mapping.presetName;

  if (mapping.status === 'cycle-choice') {
    const cycle = getFirstYearCycle(subjects);
    if (cycle) return cycle;
  }

  const candidates = mapping.cycleOptions ?? Object.keys(SemesterPresets).filter((name) =>
    name.endsWith(` Sem ${semester}`)
  );
  const best = findBestPreset(subjects, candidates);
  if (!best || best.matched < 2 || best.matched * 2 < subjects.length || best.score < best.matched * 0.75) return null;
  const alternative = findBestPreset(subjects, candidates.filter((name) => name !== best.name));
  if (alternative && alternative.matched === best.matched && best.score - alternative.score < 0.1) return null;
  return best.name;
}

export function getCalculatorPresetName(subjects, profile, portalData) {
  const imported = subjects[0]?.pesuPresetName;
  if (Object.hasOwn(SemesterPresets, imported) && subjects.every((subject) => subject.pesuPresetName === imported)) {
    return imported;
  }

  const presets = Object.entries(SemesterPresets).filter(([, roster]) => roster.length === subjects.length);
  const ordered = presets.find(([, roster]) => roster.every((subject, index) => subject.name === subjects[index]?.name));
  if (ordered) return ordered[0];

  const subjectNames = new Set(subjects.map((subject) => subject?.name));
  const unordered = presets.find(([, roster]) => roster.every((subject) => subjectNames.has(subject.name)));
  if (unordered) return unordered[0];

  // Lists saved before imports stored a preset can be identified against the cached portal roster.
  const final = portalData?.results?.final;
  if (!subjects.length || !Array.isArray(final)) return 'Custom/Other';
  const names = subjects.map(({ name }) => normalizeName(name)).sort();
  const provisional = portalData.results.provisional;
  let savedPreset = null;
  for (const result of final) {
    const semester = resultSemester(result);
    if (!semester) continue;
    const provisionalResult = Array.isArray(provisional)
      ? provisional.find((entry) => resultSemester(entry) === semester)
      : null;
    const roster = mergeSemesterSubjects(result, provisionalResult);
    if (roster.length !== names.length) continue;
    const rosterNames = roster.map(({ name }) => normalizeName(name)).sort();
    if (names.every((name, index) => name === rosterNames[index])) {
      const presetName = getImportedPesuPreset(profile, semester, roster);
      if (!presetName) continue;
      if (savedPreset && savedPreset !== presetName) return 'Custom/Other';
      savedPreset = presetName;
    }
  }
  return savedPreset ?? 'Custom/Other';
}

export function getPesuPresetAnalytics(profile, portalData) {
  const attendance = Array.isArray(portalData.attendance) ? portalData.attendance : [];
  const profileSemester = parseSemester(profile.semester ?? profile.sem);
  const semester = profileSemester ?? Math.max(0, ...attendance.map((entry) => parseSemester(entry.semester) ?? 0));
  const mapping = mapProfileToPreset({ ...profile, semester });
  let presetName = mapping.presetName ?? 'Unknown';
  if (mapping.status === 'cycle-choice') {
    const final = portalData.results?.final;
    const currentResults = Array.isArray(final) ? final.find((entry) => resultSemester(entry) === semester) : null;
    const currentAttendance = attendance.find((entry) => parseSemester(entry.semester) === semester);
    presetName = getFirstYearCycle([...(currentResults?.subjects ?? []), ...(currentAttendance?.subjects ?? [])])
      ?? 'First-year cycle unknown';
  }

  return {
    preset_name: presetName,
    ...(semester && { pesu_semester: `Sem ${semester}` }),
  };
}
