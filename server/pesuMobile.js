import { clean, normalizeCalendarEvents, PortalSessionExpired, toIsoDate } from './pesuPortal.js';

// Request and response fields documented in pesu-dev/oauth2's resource API design.
const BASE = 'https://www.pesuacademy.com/MAcademy/mobile';
const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

async function request(fetchImpl, path, body, headers = {}) {
  const response = await fetchImpl(`${BASE}/${path}`, {
    method: 'POST',
    headers: { Accept: 'application/json', 'X-Client-Type': 'MOBILE', 'User-Agent': 'okhttp/3.12.1', ...headers },
    body,
    redirect: 'error',
    signal: AbortSignal.timeout(15000),
  });
  if ([401, 403].includes(response.status) || (path.endsWith('/refresh') && response.status === 400)) {
    throw new PortalSessionExpired();
  }
  if (!response.ok) throw new Error(`PESU Academy returned HTTP ${response.status}.`);
  const data = await response.json();
  if (data?.mobileAppTokenError === 'ERROR') throw new PortalSessionExpired();
  return data;
}

function form(fields) {
  const body = new FormData();
  for (const [key, value] of Object.entries(fields)) body.set(key, String(value));
  return body;
}

export async function loginMobile(username, password, fetchImpl = fetch) {
  const data = await request(fetchImpl, 'mobilelogin/auth', form({
    userName: username, password, j_appId: 'YES', instId: '1,6,7,14',
  }));
  if (data?.mobileJsonObject?.login !== 'SUCCESS') throw new PortalSessionExpired();
  const accessToken = data.accessToken || data.mobileJsonObject.accessToken;
  if (typeof accessToken !== 'string' || !accessToken) throw new Error('PESU did not issue mobile access.');
  return { accessToken, refreshToken: typeof data.refreshToken === 'string' ? data.refreshToken : '' };
}

export async function renewMobile(refreshToken, fetchImpl = fetch) {
  const data = await request(fetchImpl, 'mobilelogin/refresh', JSON.stringify({ refreshToken }), {
    'Content-Type': 'application/json',
  });
  if (typeof data?.accessToken !== 'string' || !data.accessToken) throw new PortalSessionExpired();
  return {
    accessToken: data.accessToken,
    refreshToken: typeof data.refreshToken === 'string' && data.refreshToken ? data.refreshToken : refreshToken,
  };
}

function matchingRows(value, matches, depth = 0) {
  if (depth > 5) return [];
  if (typeof value === 'string' && /^[{[]/.test(value.trimStart())) {
    try { return matchingRows(JSON.parse(value), matches, depth + 1); } catch { return []; }
  }
  if (!value || typeof value !== 'object') return [];
  if (!Array.isArray(value) && matches(value)) return [value];
  return Object.values(value).flatMap((item) => matchingRows(item, matches, depth + 1));
}

function dispatch(fetchImpl, accessToken, action, mode, menuId, fields = {}) {
  const body = form({ action, mode, ...(menuId ? { menuId } : {}), randomNum: Math.random(), ...fields });
  return request(fetchImpl, 'dispatcher', body, { Authorization: `Bearer ${accessToken}` });
}

const str = (value) => typeof value === 'string' || typeof value === 'number' ? clean(String(value)) : '';
function number(value) {
  const raw = str(value);
  return /^\d+(?:\.\d+)?$/.test(raw) ? Number(raw) : null;
}

function course(row) {
  return {
    code: str(row.subjectCode || row.SubjectCode || row.courseCode || row.CourseCode || row.subCode),
    name: str(row.subjectName || row.SubjectName || row.courseName || row.CourseName || row.subName),
  };
}

function attendanceRows(payload) {
  return matchingRows(payload?.ATTENDANCE_LIST, (row) => !!course(row).code).map((row) => {
    const attended = number(row.AttendedClasses ?? row.attendedClasses);
    const total = number(row.TotalClasses ?? row.totalClasses);
    const percentage = str(row.AttendancePercenrage ?? row.AttendancePercentage ?? row.attendancePercentage);
    return { ...course(row), attended, total, attendedTotal: attended != null && total != null ? `${attended}/${total}` : 'NA', percentage: percentage.replace(/%$/, '') || 'NA' };
  });
}

function timetableRows(payload) {
  const slots = new Map();
  const entries = [];
  for (const row of matchingRows(payload, (item) => 'day' in item && 'startTime' in item && !!course(item).code)) {
    if (row.day == null || row.day === '') continue;
    const day = Number(row.day) || 7;
    const start = str(row.startTime).slice(0, 5);
    const end = str(row.endTime).slice(0, 5);
    if (Number(row.isHistory) === 1 || !DAYS[day - 1] || !/^\d\d:\d\d$/.test(start) || !/^\d\d:\d\d$/.test(end)) continue;
    const fallbackSlot = Number(`${start.replace(':', '')}${end.replace(':', '')}`) + 1000;
    let slot = number(row.timeSlotOrder) ?? fallbackSlot;
    if (slots.has(slot) && (slots.get(slot).start !== start || slots.get(slot).end !== end)) slot = fallbackSlot;
    slots.set(slot, { slot, start, end });
    entries.push({ ...course(row), day, dayName: DAYS[day - 1], slot, faculty: [str(row.facultyName)].filter(Boolean) });
  }
  entries.sort((a, b) => a.day - b.day || slots.get(a.slot).start.localeCompare(slots.get(b.slot).start));
  return { days: DAYS, slots: [...slots.values()], entries };
}

function istDate(value) {
  if (typeof value !== 'number') return toIsoDate(value);
  const date = new Date(value + 330 * 60000);
  return Number.isNaN(date.getTime()) ? null : date.toISOString().slice(0, 10);
}

function semesterResults(semester, isa, esa) {
  const subjects = new Map();
  for (const row of matchingRows(isa, (item) => typeof item.ISAMaster === 'string' && !!course(item).code)) {
    const { code, name } = course(row);
    if (!subjects.has(code)) subjects.set(code, { code, name, components: [], esaGrade: null, credits: null });
    const score = number(row.marks);
    if (score != null) subjects.get(code).components.push({ label: str(row.ISAMaster), score, max: number(row.maxISAMarks) });
  }
  const grades = matchingRows(esa?.RESULTS, (row) => !!course(row).code);
  for (const row of grades) {
    const { code, name } = course(row);
    const grade = str(row.grade || row.Grade);
    const credits = { earned: number(row.EarnedCredit ?? row.EarnedCredits), total: number(row.Credits) };
    const subject = subjects.get(code) || { code, name, components: [] };
    subject.esaGrade = grade || null;
    subject.credits = credits.earned != null && credits.total != null ? credits : null;
    if (grade) subject.components.push({ label: 'ESA', grade });
    subjects.set(code, subject);
  }
  const [summary] = matchingRows(esa?.CGPA_SEMESTERWISE, (row) => 'SGPA' in row || 'CGPA' in row);
  const earned = grades.map((row) => number(row.EarnedCredit ?? row.EarnedCredits));
  return {
    semid: semester.batchClassId,
    semesterLabel: semester.semester,
    semester: str(grades[0]?.Semester) || semester.semester,
    esaDescription: str(grades[0]?.Description) || null,
    earnedCredits: earned.length && earned.every((credits) => credits != null) ? earned.reduce((sum, credits) => sum + credits, 0) : null,
    sgpa: str(summary?.SGPA) || null,
    cgpa: str(summary?.CGPA) || null,
    subjects: [...subjects.values()],
  };
}

export async function fetchMobilePortalData(accessToken, fetchImpl = fetch) {
  const get = (action, mode, menuId, fields) => dispatch(fetchImpl, accessToken, action, mode, menuId, fields);
  const [semesterList, timetable, calendar, published] = await Promise.all([
    get(18, 1, 11100), get(16, 1, 11105, { callMethod: 'background' }), get(14, 1), get(7, 6, 11162),
  ]);
  const publishedRows = matchingRows(published?.StudentSemesterWise, (row) => row.BatchClassId != null);
  const publishedIds = new Set(publishedRows.map((row) => str(row.BatchClassId)));
  const semesters = matchingRows(semesterList, (row) => row.batchClassId != null && typeof row.className === 'string')
    .sort((a, b) => (number(b.batchClassOrder) || 0) - (number(a.batchClassOrder) || 0));
  if (!semesters.length && !Array.isArray(semesterList)) throw new Error('Unexpected PESU semester response.');

  const attendance = [];
  const final = [];
  for (const row of semesters) {
    const batchClassId = str(row.batchClassId);
    const classBatchSectionId = str(row.classBatchSectionId);
    const semester = { batchClassId, semester: str(row.className) };
    const [held, isa, esa] = await Promise.all([
      get(18, 6, 11169, { batchClassId }),
      classBatchSectionId ? get(53, 19, 11171, { batchClassId, classBatchSectionId, fetchId: `${batchClassId}-${classBatchSectionId}` }) : null,
      publishedIds.has(batchClassId) ? get(7, 7, 11162, { BatchClassId: batchClassId }) : null,
    ]);
    attendance.push({ ...semester, subjects: attendanceRows(held) });
    const results = semesterResults(semester, isa, esa);
    if (results.subjects.length) final.push(results);
  }
  return {
    ok: true,
    timetable: timetableRows(timetable),
    attendance,
    results: { final },
    calendar: normalizeCalendarEvents(matchingRows(calendar, (row) => typeof row.name === 'string' && 'startDate' in row), istDate),
  };
}
