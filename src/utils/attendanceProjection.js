// Per-subject "classes remaining" projection from the PESU timetable + calendar
// of events. This feeds the existing Attendance planner (see
// src/utils/attendanceCalculations.js) — it does NOT re-implement any of the
// planning math, it only estimates how many sessions of each subject are still
// left before teaching ends.
//
// Rules (confirmed by the user, 2026-08-23):
//   • Teaching ends at ISA 2 — count only the window [today, ISA 2 start).
//     ISA 2 itself and everything after it (LWD, project days, ESA, …) is ignored.
//   • Saturdays and Sundays are always off.
//   • Holidays (isHoliday) and ISA 1 / ESA exam windows (matched by NAME, because
//     the portal's isClass / eventType flags are unreliable) are excluded.
//   • FAM / CCM / PTM are NORMAL class days (they aren't holidays and don't match
//     the exam name pattern, so they're counted automatically).
//
// The result is always an EDITABLE ESTIMATE: first-year calendars differ and
// off-timetable classes happen, so the UI lets the student adjust the number.

/* ------------------------------ date helpers ----------------------------- */
// Work purely on ISO "YYYY-MM-DD" strings. Date(UTC) is only used for weekday /
// arithmetic, which is timezone-neutral when built from explicit parts.

function isoToUtc(iso) {
  const [y, m, d] = String(iso || '').split('-').map(Number);
  if (!y || !m || !d) return null;
  return new Date(Date.UTC(y, m - 1, d));
}

export function addDaysIso(iso, delta) {
  const dt = isoToUtc(iso);
  if (!dt) return iso;
  dt.setUTCDate(dt.getUTCDate() + delta);
  return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}-${String(dt.getUTCDate()).padStart(2, '0')}`;
}

// 0 = Sunday … 6 = Saturday (matches JS getUTCDay). The timetable stores day
// 1 = Monday … 6 = Saturday, so for Mon–Fri the weekday number equals the
// timetable day directly.
export function isoWeekday(iso) {
  const dt = isoToUtc(iso);
  return dt ? dt.getUTCDay() : null;
}

// Today's date as a local ISO string (student's own timezone), avoiding the
// UTC-shift you'd get from new Date().toISOString().
export function todayIsoLocal(now = new Date()) {
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

function timeToSeconds(value) {
  const match = String(value || '').trim().match(/^(\d{1,2})(?::(\d{2}))?(?::(\d{2}))?\s*(AM|PM)?$/i);
  if (!match) return null;
  let hours = Number(match[1]);
  const minutes = Number(match[2] || 0);
  const seconds = Number(match[3] || 0);
  const meridiem = match[4]?.toUpperCase();
  if (minutes > 59 || seconds > 59 || hours > (meridiem ? 12 : 23)) return null;
  if (meridiem) {
    if (hours === 12) hours = 0;
    if (meridiem === 'PM') hours += 12;
  }
  return hours * 60 * 60 + minutes * 60 + seconds;
}

function isSlotOver(entry, timetable, now) {
  if (!now) return false;
  const slot = (timetable?.slots || []).find((item) => item.slot === entry.slot);
  const endSeconds = timeToSeconds(slot?.end);
  if (endSeconds === null) return null;
  return endSeconds <= (now.getHours() * 60 * 60 + now.getMinutes() * 60 + now.getSeconds());
}

/* ------------------------------ event matching ---------------------------- */
const EXAM_NAME_RE = /\b(ISA|ESA)\b/i;      // any internal/end-semester exam window
const ISA2_NAME_RE = /\bISA\s*-?\s*2\b/i;   // ISA 2 / ISA-2 / ISA2
const ESA_NAME_RE = /\bESA\b/i;

// Start ISO of the first event whose name matches `re` (chronologically).
function firstStartMatching(events, re) {
  let best = null;
  for (const e of events) {
    if (!e || !e.start || !re.test(e.name || '')) continue;
    if (best === null || e.start < best) best = e.start;
  }
  return best;
}

export function findIsa2Start(events) {
  if (!Array.isArray(events)) return null;
  return firstStartMatching(events, ISA2_NAME_RE);
}

export function filterAttendanceCalendar(calendar, semester) {
  if (!calendar || !Array.isArray(calendar.events)) return calendar;

  const semesterNumber = String(semester || '').match(/\d+/)?.[0];
  const keepSportsAndHealth = semesterNumber === '1' || semesterNumber === '2';
  const events = calendar.events.filter((event) => {
    if (!/\bS\s*&\s*H\b/i.test(event?.name || '')) return true;
    return keepSportsAndHealth;
  });

  return events.length === calendar.events.length ? calendar : { ...calendar, events };
}

export function filterAttendanceCalendarForDisplay(calendar, semester) {
  const filtered = filterAttendanceCalendar(calendar, semester);
  const semesterNumber = String(semester || '').match(/\d+/)?.[0];
  if (semesterNumber !== '1' && semesterNumber !== '2') return filtered;

  if (!Array.isArray(filtered?.events)) return filtered;
  const events = filtered.events.filter((event) => {
    const name = event?.name || '';
    return /\bS\s*&\s*H\b/i.test(name) || !/\b(ISA|ESA)\s*-?\s*[12]?\b/i.test(name);
  });
  return events.length === filtered.events.length ? filtered : { ...filtered, events };
}

// Inclusive list of ISO dates spanning an event (start..end).
function eachIso(startIso, endIso) {
  const out = [];
  if (!startIso) return out;
  const end = endIso && endIso >= startIso ? endIso : startIso;
  let cur = startIso;
  for (let guard = 0; cur <= end && guard < 400; guard++) {
    out.push(cur);
    cur = addDaysIso(cur, 1);
  }
  return out;
}

// The set of dates with no regular classes: holidays + ISA/ESA exam windows.
export function excludedDateSet(events) {
  const set = new Set();
  if (!Array.isArray(events)) return set;
  for (const e of events) {
    if (!e || !e.start) continue;
    const isExam = EXAM_NAME_RE.test(e.name || '');
    if (e.isHoliday || isExam) {
      for (const d of eachIso(e.start, e.end)) set.add(d);
    }
  }
  return set;
}

/* --------------------------- teaching-day window -------------------------- */
// ISO dates in [fromIso, capIso) that are actual teaching days:
//   Mon–Fri, not a holiday, not inside an ISA/ESA window.
export function computeTeachingDates({ events, fromIso, capIso }) {
  const out = [];
  if (!fromIso || !capIso || fromIso >= capIso) return out;
  const excluded = excludedDateSet(events);
  let cur = fromIso;
  for (let guard = 0; cur < capIso && guard < 400; guard++) {
    const wd = isoWeekday(cur);
    if (wd !== 0 && wd !== 6 && !excluded.has(cur)) out.push(cur);
    cur = addDaysIso(cur, 1);
  }
  return out;
}

// For each teaching date, add up how many timetable slots each subject has that
// weekday. Keyed by course code (falling back to name).
export function weekStart(date) {
  return addDaysIso(date, -((isoWeekday(date) + 6) % 7));
}

// Expand the portal's single weekly timetable into dated occurrences. Keep
// edits attached to the course and slot so a resync cannot transfer a skip
// to a different class occupying the same period.
function buildDatedSessions(timetable, dates, { todayIso, now, plan, sourceWeek }) {
  const byDay = new Map();
  const times = new Map((timetable.slots || []).map(slot => [slot.slot, slot]));
  for (const entry of timetable.entries || []) {
    if (!entry.code && !entry.name) continue;
    const entries = byDay.get(entry.day) || [];
    const base = JSON.stringify([entry.day, entry.slot, entry.code || entry.name]);
    const duplicate = entries.filter(item => item.base === base).length;
    entries.push({ ...entry, base, id: base + '/' + duplicate, start: times.get(entry.slot)?.start });
    byDay.set(entry.day, entries);
  }
  const sessions = {};
  for (const date of dates) {
    const entries = byDay.get(isoWeekday(date)) || [];
    if (date === todayIso && entries.length && entries.every(e => isSlotOver(e, timetable, now) === true)) continue;
    const edits = plan?.dates?.[date];
    const extra = Array.isArray(edits?.extra) ? edits.extra : [];
    sessions[date] = [...entries, ...extra].map(entry => ({
      ...entry, state: sourceWeek && weekStart(date) !== sourceWeek && plan?.once?.[entry.id] === sourceWeek
        ? 'other-week' : edits?.states?.[entry.id] || 'attend',
    }));
  }
  return sessions;
}

function countSessions(days) {
  const counts = new Map();
  for (const entries of Object.values(days)) {
    for (const entry of entries) {
      if (entry.state === 'cancelled' || entry.state === 'other-week') continue;
      const key = entry.code || entry.name;
      const item = counts.get(key) || { code: entry.code || '', name: entry.name || '', remaining: 0, skipped: 0 };
      item.remaining++;
      if (entry.state === 'skip') item.skipped++;
      counts.set(key, item);
    }
  }
  return counts;
}

export function projectPerSubjectSessions(timetable, teachingDates, options = {}) {
  return countSessions(buildDatedSessions(timetable || {}, teachingDates, options));
}

/* -------------------------------- orchestrator ---------------------------- */
// Returns:
//   { available, reason, windowStart, windowEnd (exclusive), isa2Start,
//     teachingDayCount, totalSessions, perSubject: [{code,name,remaining}],
//     byCode: { [code]: remaining } }
// `reason` explains why a projection couldn't be made ('no-timetable',
// 'no-calendar', 'no-cap', 'past-window').
export function buildAttendanceProjection({
  timetable,
  calendar,
  todayIso,
  endDate,
  now = new Date(),
  excludeTodayClasses = false,
  plan,
  sourceWeek,
} = {}) {
  const result = {
    available: false, reason: '', windowStart: null, windowEnd: null,
    isa2Start: null, teachingDayCount: 0, totalSessions: 0,
    perSubject: [], byCode: {}, byDate: {}, skippedByCode: {},
  };

  if (!timetable || !Array.isArray(timetable.entries) || timetable.entries.length === 0) {
    result.reason = 'no-timetable';
    return result;
  }
  if (!calendar || !Array.isArray(calendar.events) || calendar.events.length === 0) {
    result.reason = 'no-calendar';
    return result;
  }

  const events = calendar.events;
  const isa2Start = findIsa2Start(events);
  result.isa2Start = isa2Start;

  // Cap teaching at ISA 2. If the calendar doesn't publish ISA 2 (e.g. some
  // first-year calendars), fall back to ESA start, then to the day after the
  // calendar's own end date.
  const esaStart = firstStartMatching(events, ESA_NAME_RE);
  const calEndExcl = calendar.calendar?.end ? addDaysIso(calendar.calendar.end, 1) : null;
  const customEndExclusive = endDate ? addDaysIso(endDate, 1) : null;
  const capExclusive = customEndExclusive || isa2Start || esaStart || calEndExcl;
  if (!capExclusive) {
    result.reason = 'no-cap';
    return result;
  }

  // Count from today (or the semester start if we're somehow before it).
  const calStart = calendar.calendar?.start || null;
  const baseToday = todayIso || todayIsoLocal(now);
  const fromIso = (calStart && baseToday < calStart) ? calStart : baseToday;
  if (fromIso >= capExclusive) {
    result.reason = 'past-window';
    result.windowStart = fromIso;
    result.windowEnd = capExclusive;
    return result;
  }

  const teachingDates = computeTeachingDates({ events, fromIso, capIso: capExclusive });
  result.byDate = buildDatedSessions(timetable, teachingDates, {
    todayIso: excludeTodayClasses ? baseToday : null, now, plan, sourceWeek,
  });
  const counts = countSessions(result.byDate);
  const perSubject = [...counts.values()];

  result.available = true;
  result.windowStart = fromIso;
  result.windowEnd = capExclusive; // exclusive
  result.teachingDayCount = teachingDates.length;
  result.totalSessions = perSubject.reduce((a, s) => a + s.remaining, 0);
  result.perSubject = perSubject;
  result.skippedByCode = Object.fromEntries(perSubject.map(s => [s.code || s.name, s.skipped]));
  result.byCode = Object.fromEntries(perSubject.map((s) => [s.code || s.name, s.remaining]));
  return result;
}
