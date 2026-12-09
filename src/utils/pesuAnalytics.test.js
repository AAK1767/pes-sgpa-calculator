import { describe, expect, it } from 'vitest';
import { SemesterPresets } from '../constants/presets.js';
import { getCalculatorPresetName, getImportedPesuPreset, getPesuPresetAnalytics } from './pesuAnalytics.js';

describe('PESU preset analytics', () => {
  it('returns only the preset and semester when student results are present', () => {
    const profile = { semester: 'Sem 4', branch: 'Computer Science', srn: 'private-student-id' };
    const portalData = {
      results: {
        final: [{ semester: 3, sgpa: '8.92', subjects: [{ esaGrade: 'A' }] }],
      },
    };

    expect(getPesuPresetAnalytics(profile, portalData)).toEqual({
      preset_name: 'CSE Sem 4',
      pesu_semester: 'Sem 4',
    });
  });

  it('detects the first-year cycle from current-semester course names only', () => {
    const portalData = {
      attendance: [{ semester: 'Sem 2', subjects: [{ name: 'Mathematics' }] }],
      results: {
        final: [
          { semester: 1, subjects: [{ name: 'Engineering Chemistry' }] },
          {
            semesterLabel: 'Sem 2',
            sgpa: '9.4',
            subjects: [{ name: 'Engineering Physics', esaGrade: 'S', components: [{ label: 'ISA 1', score: 39 }] }],
          },
        ],
      },
    };

    expect(getPesuPresetAnalytics({}, portalData)).toEqual({
      preset_name: 'Physics Cycle',
      pesu_semester: 'Sem 2',
    });
  });
});

describe('PESU import preset classification', () => {
  const profile = { semester: 'Sem 5', branch: 'Computer Science' };
  const subjects = [{ name: 'Data Structures and Applications' }, { name: 'Intro to Operating Systems' }];

  it('uses the selected results semester even when the profile is in a later semester', () => {
    expect(getImportedPesuPreset(profile, 3, subjects)).toBe('CSE Sem 3');
    expect(getImportedPesuPreset(profile, null, subjects)).toBeNull();
  });

  it('can identify a preset from courses when the profile has no branch', () => {
    const courses = SemesterPresets['ECE Sem 4'];
    expect(getImportedPesuPreset({}, 4, courses)).toBe('ECE Sem 4');
    expect(getImportedPesuPreset({}, 4, [{ name: 'Elective' }])).toBeNull();
  });

  it('preserves the saved import preset when the portal cache is unavailable', () => {
    const savedSubjects = subjects.map((subject) => ({ ...subject, pesuPresetName: 'CSE Sem 3' }));
    expect(getCalculatorPresetName(savedSubjects, null, null)).toBe('CSE Sem 3');
  });

  it('recovers the preset of an older import by matching the cached portal roster', () => {
    const portalData = { results: { final: [{ semesterLabel: 'Sem-3', subjects }] } };
    expect(getCalculatorPresetName([...subjects].reverse(), profile, portalData)).toBe('CSE Sem 3');
    expect(getCalculatorPresetName([{ name: 'Custom seminar' }], profile, portalData)).toBe('Custom/Other');
  });
});
