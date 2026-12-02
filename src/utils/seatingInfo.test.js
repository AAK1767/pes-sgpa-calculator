import { describe, expect, it } from 'vitest';
import { nextSeatingChange, orderSeatingExams } from './seatingInfo';

const entries = [
  { courseCode: 'OLDER', startsAt: 1000, endsAt: 2000 },
  { courseCode: 'FUTURE', startsAt: 10000, endsAt: 12000 },
  { courseCode: 'PAST', startsAt: 3000, endsAt: 4000 },
  { courseCode: 'NEXT', startsAt: 8000, endsAt: 9000 },
  { courseCode: 'CURRENT', startsAt: 5000, endsAt: 7000 },
  { courseCode: 'UNSCHEDULED', startsAt: null, endsAt: null },
];

describe('seating order', () => {
  it('holds the current exam above future exams and puts older exams below both', () => {
    const result = orderSeatingExams(entries, 6000);
    expect(result.map((exam) => [exam.courseCode, exam.status])).toEqual([
      ['CURRENT', 'in-progress'], ['NEXT', 'upcoming'], ['FUTURE', 'upcoming'],
      ['PAST', 'completed'], ['OLDER', 'completed'], ['UNSCHEDULED', 'time-unavailable'],
    ]);
  });

  it('promotes the next exam at the previous end time and tracks the next clock change', () => {
    expect(nextSeatingChange(entries, 6999)).toBe(7000);
    expect(orderSeatingExams(entries, 7000).map((exam) => exam.courseCode)).toEqual([
      'NEXT', 'FUTURE', 'CURRENT', 'PAST', 'OLDER', 'UNSCHEDULED',
    ]);
    expect(nextSeatingChange(entries, 7000)).toBe(8000);
    expect(orderSeatingExams(entries, 8000)[0]).toMatchObject({ courseCode: 'NEXT', status: 'in-progress' });
  });
});
