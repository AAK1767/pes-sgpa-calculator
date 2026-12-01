import { describe, expect, it } from 'vitest';
import { gradeOutcomes } from './quickSgpa';

const scheme = [
  { grade: 'A', gp: 4, min: 90 },
  { grade: 'C', gp: 2, min: 70 },
  { grade: 'B', gp: 3, min: 80 },
  { grade: 'F', gp: 0, min: 0 },
];
const subject = { id: 1, credits: 4 };
const rows = [
  { id: 1, grade: 'C', gp: 2, credits: 4 },
  { id: 2, grade: 'B', gp: 3, credits: 2 },
  { id: 3, grade: '', credits: 4 },
];

describe('one-subject forecast', () => {
  it('holds the other selections fixed and weights the varied subject exactly once', () => {
    const result = gradeOutcomes(rows, subject, scheme, 3);
    expect(result.credits).toBe(6);
    expect(result.needed).toMatchObject({ grade: 'B', sgpa: 3 });
    expect(result.options.find(g => g.grade === 'A').sgpa).toBeCloseTo(22 / 6);
    expect(gradeOutcomes(rows.slice(1), subject, scheme, 3)).toEqual(result);
  });
  it('uses the unrounded SGPA and distinguishes an impossible target from a low target', () => {
    expect(gradeOutcomes(rows, subject, scheme, 3.67).needed).toBeNull();
    expect(gradeOutcomes(rows, subject, scheme, 0.5).needed.grade).toBe('C');
  });
  it('includes a selected failing grade and ignores subjects without credits', () => {
    const failed = [{ id: 2, grade: 'F', gp: 0, credits: 2 }];
    expect(gradeOutcomes(failed, subject, scheme, 2).needed.grade).toBe('B');
    expect(gradeOutcomes(rows, { ...subject, credits: 0 }, scheme, 2).options).toEqual([]);
  });
});
