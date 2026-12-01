import { describe, expect, it } from 'vitest';
import { GRADE_TABLE_KEY, makeBackup, readBackup, restoreBackup } from './backup';

function memoryStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    get length() { return data.size; },
    key: index => [...data.keys()][index] ?? null,
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key),
  };
}

const subjects = [{ id: 1, name: 'Math' }];
const marks = { 1: { isa1: 0, esa: 82, esaMax: 100 } };

describe('calculator backups', () => {
  it('round-trips every saved calculator category and excludes the portal cache', () => {
    const settings = {
      pes_cgpa_semesters: '[{"id":1,"credits":"24","sgpa":"8.6"}]',
      pes_cgpa_target: '9.2',
      pes_cgpa_excluded_sems: '{"2":true}',
      pes_reverse_target_sgpa: '8.5',
      pes_reverse_locked_subjects: '{"1":75}',
      pes_attendance_mode_status: '{"total":"25","attended":"20","bufferPercent":"80"}',
      pes_attendance_mode_classes_left: '{"classesLeft":"5"}',
      pes_attendance_mode_semester: '{"semesterTotal":"40"}',
      pes_attendance_mode_weekly: '{"weeksLeft":"3","minPerWeek":"2","maxPerWeek":"3"}',
      pes_attendance_mode_miss_planner: '{"misses":"2"}',
      pes_attendance_manual_overrides: '{"Math":{"classesLeft":"4"}}',
      pes_attendance_custom_end_date: '2026-12-05',
      pes_theme_v2: 'dark',
      pes_amoled_v1: '1',
      pes_layout_v1: 'classic',
      [GRADE_TABLE_KEY]: '{"exam":"ISA 2","esaGrade":"B","isa2Grade":"E"}',
      'pes_exam_plans_v1:[[1,"Math"]]': '[{"name":"Plan A","sgpa":"8.5","credits":4,"rows":[{"id":1,"name":"Math"}]},null]',
      'pes_class_plan_v1:["student","3","2026-08-01"]': '{"dates":{"2026-12-01":{"states":{"slot":"skip"}}}}',
    };
    const source = memoryStorage({ ...settings, pesu_portal_data: '{"private":true}', pesu_profile: '{}', pesu_username: 'student' });
    const backup = readBackup(JSON.stringify(makeBackup(source, subjects, marks)));
    expect(Object.keys(backup.settings)).toEqual(Object.keys(settings));

    const destination = memoryStorage({ pesu_profile: '{"existing":true}' });
    restoreBackup(destination, backup);
    for (const [key, value] of Object.entries(settings)) expect(destination.getItem(key)).toBe(value);
    expect(destination.getItem('pes_subjects')).toBe(JSON.stringify(subjects));
    expect(destination.getItem('pes_marks')).toBe(JSON.stringify(marks));
    expect(destination.getItem('pesu_profile')).toBe('{"existing":true}');
  });

  it('accepts older backups and rejects malformed or unrelated settings', () => {
    expect(readBackup(JSON.stringify({ version: '2.0', subjects, marks })).settings).toBeNull();
    for (const settings of [{ pesu_username: 'student' }, { pes_cgpa_semesters: {} }]) {
      expect(() => readBackup(JSON.stringify({ version: '3.0', subjects, marks, settings }))).toThrow();
    }
  });

  it('restores previous values if a browser storage write fails', () => {
    const destination = memoryStorage({ pes_subjects: 'previous', pes_theme_v2: 'light' });
    const set = destination.setItem;
    destination.setItem = (key, value) => {
      if (key === 'pes_theme_v2') throw new Error('Storage quota exceeded');
      set(key, value);
    };
    expect(() => restoreBackup(destination, { subjects, marks, settings: { pes_theme_v2: 'dark' } })).toThrow();
    expect(destination.getItem('pes_subjects')).toBe('previous');
    expect(destination.getItem('pes_marks')).toBeNull();
    expect(destination.getItem('pes_theme_v2')).toBe('light');
  });
});
