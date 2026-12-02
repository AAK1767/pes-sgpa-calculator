import { afterEach, describe, expect, it, vi } from 'vitest';
import { createPesuPortalHandler } from '../api/pesu-portal.js';

const username = 'PES1UG23CS001';
const password = 'example-password';
const origin = 'https://calculator.example';
const profilePage = '<meta name="_csrf" content="token"><div>studentProfilePESU</div>';
const loginPage = '<form action="j_spring_security_check"><input name="j_password"></form>';
const cookieName = '__Host-pesu-session';

function mockPortal({ mobile = false, web = true, seating = 'published', largeCredentials = false } = {}) {
  let profile = web ? profilePage : loginPage;
  let refreshToken = largeCredentials ? 'm'.repeat(2600) : 'initial-mobile-grant';
  const webCookie = largeCredentials ? 'w'.repeat(500) : 'pesu-session-value';
  let rotatedToken = '';
  const upstream = vi.fn(async (url, options) => {
    const { pathname: path, searchParams } = new URL(url);
    if (path.endsWith('/mobilelogin/auth')) {
      if (!mobile) return new Response(null, { status: 401 });
      return Response.json({ mobileJsonObject: { login: 'SUCCESS' }, accessToken: 'initial-access', refreshToken });
    }
    if (path.endsWith('/mobilelogin/refresh')) {
      if (JSON.parse(options.body).refreshToken !== refreshToken || !refreshToken) {
        return new Response(null, { status: 401 });
      }
      if (rotatedToken) refreshToken = rotatedToken;
      const response = Response.json({ accessToken: 'renewed-access', refreshToken: rotatedToken });
      rotatedToken = '';
      return response;
    }
    if (path.endsWith('/mobile/dispatcher')) {
      if (!['Bearer initial-access', 'Bearer renewed-access'].includes(options.headers.Authorization)) return new Response(null, { status: 401 });
      const { action, mode, batchClassId, BatchClassId, fetchId } = Object.fromEntries(options.body);
      const course = { subjectCode: 'UE26CS141', subjectName: 'Programming' };
      const semesterStart = Date.UTC(2026, 7, 14, 18, 30);
      switch (`${action}/${mode}`) {
        case '18/1': return Response.json([{ batchClassId: 3, classBatchSectionId: 15, className: 'Sem-3' }]);
        case '18/6': return Response.json({ ATTENDANCE_LIST: batchClassId === '3' ? [
          { ...course, AttendedClasses: 9, TotalClasses: 10, AttendancePercenrage: '90.00' },
        ] : [] });
        case '16/1': return Response.json([{ ...course, day: 1, timeSlotOrder: 2, startTime: '08:45:12', endTime: '09:45:12' }]);
        case '14/1': return Response.json([{ name: 'Founders Day', startDate: semesterStart, endDate: semesterStart + 86400000, isHoliday: 1 }]);
        case '7/6': return Response.json({ StudentSemesterWise: [{ BatchClassId: 3 }] });
        case '7/7': return Response.json({
          RESULTS: BatchClassId === '3' ? [{ ...course, grade: 'A', Credits: 4, EarnedCredit: 4 }] : [],
          CGPA_SEMESTERWISE: [{ SGPA: '9.00', CGPA: '8.50' }],
        });
        case '53/19': return Response.json(fetchId === '3-15' ? [{ ...course, ISAMaster: 'ISA 1', marks: 37, maxISAMarks: 40 }] : []);
        default: return new Response(null, { status: 404 });
      }
    }
    if (path.endsWith('/j_spring_security_check')) {
      if (!web) return new Response(loginPage, { status: 503 });
      return new Response(profilePage, { headers: { 'Set-Cookie': `JSESSIONID=${webCookie}; HttpOnly` } });
    }
    if (path.endsWith('/s/studentProfilePESU')) return new Response(profile);
    if (searchParams.get('controllerMode') === '6404') {
      if (seating === 'missing') return new Response('<div>Unexpected seating page</div>');
      const row = seating === 'published' ? '<tr><td>Mock ESA</td><td>TEST123</td><td>01-Dec 2026</td><td>08-30 AM - 10-00 AM</td><td>6</td><td>Test Block</td></tr>' : '';
      return new Response(`<table id="seatinginfo">
        <thead><tr><th>Assessment Name</th><th>Course Code</th><th>Date</th><th>Time</th><th>Terminal</th><th>Block</th></tr></thead>
        <tbody>${row}</tbody>
      </table>`);
    }
    return new Response('<meta name="_csrf" content="token">');
  });
  const handler = createPesuPortalHandler({ secret: 'a1'.repeat(32), fetchImpl: upstream });

  async function request({ method = 'POST', user = username, pass, cookie, webResource, requestOrigin = origin } = {}) {
    const headers = new Headers();
    const res = {
      setHeader: (key, value) => {
        headers.delete(key);
        for (const item of [value].flat()) headers.append(key, item);
      },
      end: (raw) => { res.body = JSON.parse(raw); },
    };
    await handler({ method, headers: { cookie, origin: requestOrigin, host: 'calculator.example' }, body: { username: user, password: pass, webResource } }, res);
    return { status: res.statusCode, body: res.body, headers };
  }

  async function signIn() {
    const response = await request({ pass: password });
    expect(response.status).toBe(200);
    const [setCookie] = response.headers.getSetCookie();
    return { response, setCookie, cookie: setCookie.split(';')[0] };
  }

  return {
    request, signIn, upstream,
    expire: () => { profile = loginPage; },
    restoreWeb: () => { profile = profilePage; },
    expireMobile: () => { refreshToken = ''; },
    rotateMobile: (nextToken) => { rotatedToken = nextToken; },
  };
}

afterEach(() => vi.restoreAllMocks());

describe('PESU session cookie', () => {
  it('sets a 30-day protected cookie and refreshes with the portal session alone', async () => {
    const portal = mockPortal();
    const { response, setCookie, cookie } = await portal.signIn();
    expect(response.headers.get('cache-control')).toBe('no-store');
    expect(response.body.seating.entries[0]).toMatchObject({ courseCode: 'TEST123', terminal: '6', block: 'Test Block' });
    expect(portal.upstream.mock.calls.some(([url, options]) => {
      const { searchParams } = new URL(url);
      return searchParams.get('menuId') === '655' && searchParams.get('controllerMode') === '6404' && options.method === 'GET';
    })).toBe(true);
    expect(setCookie).toMatch(/^__Host-pesu-session=[\w-]+; Max-Age=2592000; Path=\/; HttpOnly; SameSite=Strict; Secure$/);
    expect(setCookie).not.toContain('pesu-session-value');
    expect(JSON.stringify(response.body)).not.toContain('pesu-session-value');
    portal.upstream.mockClear();

    const refresh = await portal.request({ cookie });
    expect(refresh.status).toBe(200);
    expect(refresh.headers.has('set-cookie')).toBe(false);
    expect(portal.upstream.mock.calls[0][1].headers.Cookie).toBe('JSESSIONID=pesu-session-value');
    expect(portal.upstream.mock.calls.some(([url]) => url.includes('j_spring_security_check'))).toBe(false);
  });

  it('rejects expired, altered, missing and mismatched cookies before calling PESU', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000);
    const portal = mockPortal();
    const { cookie } = await portal.signIn();
    portal.upstream.mockClear();
    const token = cookie.slice(cookieName.length + 1);
    const changed = `${cookieName}=${token[0] === 'A' ? 'B' : 'A'}${token.slice(1)}`;

    expect((await portal.request()).status).toBe(401);
    expect((await portal.request({ cookie: changed })).status).toBe(401);
    expect((await portal.request({ cookie, user: 'other-student' })).status).toBe(401);
    now.mockReturnValue(1_800_000_000_000 + 30 * 24 * 60 * 60 * 1000);
    expect((await portal.request({ cookie })).status).toBe(401);
    expect(portal.upstream).not.toHaveBeenCalled();
  });

  it('requests sign-in when PESU returns the login form before producing academic data', async () => {
    const portal = mockPortal();
    const { cookie } = await portal.signIn();
    portal.upstream.mockClear();
    portal.expire();

    const refresh = await portal.request({ cookie });
    expect(refresh.status).toBe(401);
    expect(refresh.body.error).toContain('Sign in again');
    expect(portal.upstream).toHaveBeenCalledTimes(1);
  });

  it('clears the cookie on sign-out and rejects cross-origin sign-out requests', async () => {
    const portal = mockPortal();
    const denied = await portal.request({ method: 'DELETE', requestOrigin: 'https://elsewhere.example' });
    expect(denied.status).toBe(403);
    expect(denied.headers.has('set-cookie')).toBe(false);

    const logout = await portal.request({ method: 'DELETE' });
    expect(logout.status).toBe(200);
    expect(logout.headers.getSetCookie()).toEqual([cookieName, '__Host-pesu-renewal', '__Host-pesu-web'].map(
      (name) => `${name}=; Max-Age=0; Path=/; HttpOnly; SameSite=Strict; Secure`,
    ));
  });

  it('uses the mobile API for sign-in and refresh when web sign-in fails', async () => {
    const portal = mockPortal({ mobile: true, web: false });
    const { response, cookie } = await portal.signIn();
    expect(response.body.attendance[0].subjects[0]).toMatchObject({ attended: 9, total: 10 });
    expect((await portal.request({ cookie })).status).toBe(200);
  });

  it('retries the web session when mobile renewal fails after an earlier switch to mobile', async () => {
    const portal = mockPortal({ mobile: true });
    const { cookie } = await portal.signIn();
    portal.expire();
    const mobile = await portal.request({ cookie });
    const renewal = mobile.headers.getSetCookie()[0].split(';')[0];
    portal.expireMobile();
    portal.restoreWeb();

    const refresh = await portal.request({ cookie: `${cookie}; ${renewal}` });
    expect(refresh.status).toBe(200);
    expect(refresh.body.seating.entries[0].courseCode).toBe('TEST123');
  });

  it('keeps both sessions available when they exceed one browser cookie', async () => {
    const portal = mockPortal({ mobile: true, largeCredentials: true });
    const { response } = await portal.signIn();
    const cookies = response.headers.getSetCookie();
    expect(cookies).toHaveLength(2);
    expect(cookies[1]).toMatch(/^__Host-pesu-web=/);
    const sessionCookies = cookies.map((header) => header.split(';')[0]).join('; ');

    expect((await portal.request({ cookie: sessionCookies })).body.seating.entries[0].courseCode).toBe('TEST123');
    portal.expire();
    expect((await portal.request({ cookie: sessionCookies })).body.attendance[0].subjects[0].attended).toBe(9);
  });

  it('keeps the current session when seating sign-in returns no seating table', async () => {
    const portal = mockPortal({ mobile: true, seating: 'missing' });
    const { cookie } = await portal.signIn();
    portal.upstream.mockClear();

    const refresh = await portal.request({ cookie, pass: password, webResource: 'seating' });
    expect(refresh.status).toBe(502);
    expect(refresh.body.error).toContain('did not return a seating table');
    expect(refresh.headers.has('set-cookie')).toBe(false);
    expect(portal.upstream.mock.calls.some(([url]) => url.includes('/mobilelogin/auth'))).toBe(false);
  });

  it('accepts a valid empty seating table after signing in again', async () => {
    const portal = mockPortal({ seating: 'empty' });
    const refresh = await portal.request({ pass: password, webResource: 'seating' });
    expect(refresh.status).toBe(200);
    expect(refresh.body.seating).toEqual({ entries: [] });
  });

  it('continues syncing academic data after the web session expires without replaying the password', async () => {
    const now = vi.spyOn(Date, 'now').mockReturnValue(1_800_000_000_000);
    const portal = mockPortal({ mobile: true });
    const { cookie } = await portal.signIn();
    portal.expire();
    portal.upstream.mockClear();
    now.mockReturnValue(1_800_000_000_000 + 3 * 86400000);

    const refresh = await portal.request({ cookie });
    expect(refresh.status).toBe(200);
    expect(refresh.headers.get('set-cookie')).toMatch(/^__Host-pesu-renewal=[\w-]+; Max-Age=2332800;/);
    expect(refresh.body.attendance[0].subjects[0]).toMatchObject({ attended: 9, total: 10 });
    expect(refresh.body.timetable.entries[0]).toMatchObject({ day: 1, slot: 2 });
    expect(refresh.body.calendar.events[0]).toMatchObject({ start: '2026-08-15', end: '2026-08-15', isHoliday: true });
    expect(refresh.body.results.final[0].subjects[0]).toMatchObject({
      components: [{ label: 'ISA 1', score: 37, max: 40 }, { label: 'ESA', grade: 'A' }],
    });
    expect(refresh.body.results).not.toHaveProperty('provisional');
    expect(portal.upstream.mock.calls.some(([url]) => /j_spring_security_check|mobilelogin\/auth/.test(url))).toBe(false);
    expect(JSON.stringify(refresh.body)).not.toMatch(/initial-mobile-grant|renewed-access|example-password/);
  });

  it('retains a rotated refresh token without extending the session or making it usable alone', async () => {
    const portal = mockPortal({ mobile: true });
    const { cookie } = await portal.signIn();
    portal.expire();
    portal.rotateMobile('rotated-mobile-grant');
    const refresh = await portal.request({ cookie });
    const renewal = refresh.headers.get('set-cookie').split(';')[0];

    expect((await portal.request({ cookie: renewal })).status).toBe(401);
    expect((await portal.request({ cookie: `${cookie}; ${renewal}` })).status).toBe(200);
    portal.expireMobile();
    expect((await portal.request({ cookie: `${cookie}; ${renewal}` })).status).toBe(401);
  });
});
