import { Buffer } from 'node:buffer';
import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { fetchPortalData, login, PortalSessionExpired, resumePortalSession } from '../server/pesuPortal.js';
import { fetchMobilePortalData, loginMobile, renewMobile } from '../server/pesuMobile.js';
import { handleMaterials } from '../server/materials.js';

const SESSION_SECONDS = 30 * 24 * 60 * 60;
const IV_BYTES = 12;
const TAG_BYTES = 16;

function sealSession(key, session) {
  const iv = randomBytes(IV_BYTES);
  const cipher = createCipheriv('aes-256-gcm', key, iv);
  const payload = JSON.stringify(session);
  const encrypted = Buffer.concat([cipher.update(payload, 'utf8'), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64url');
}

function openSession(key, token, username) {
  if (!token) return null;
  try {
    const value = Buffer.from(token, 'base64url');
    const decipher = createDecipheriv('aes-256-gcm', key, value.subarray(0, IV_BYTES));
    const bodyOffset = IV_BYTES + TAG_BYTES;
    decipher.setAuthTag(value.subarray(IV_BYTES, bodyOffset));
    const payload = Buffer.concat([decipher.update(value.subarray(bodyOffset)), decipher.final()]);
    const session = JSON.parse(payload.toString('utf8'));
    return session.username === username && session.expiresAt > Date.now() ? session : null;
  } catch {
    return null;
  }
}

function readCookie(header, name) {
  const prefix = `${name}=`;
  const pair = header?.split(';').map((part) => part.trim()).find((part) => part.startsWith(prefix));
  return pair?.slice(prefix.length);
}

async function loginWeb(username, password, fetchImpl) {
  const session = await login(username, password, fetchImpl);
  if (!session.ok) throw new PortalSessionExpired();
  return { jar: session.jar, data: await fetchPortalData(session, fetchImpl) };
}

async function refreshWeb(jar, fetchImpl) {
  const session = await resumePortalSession(jar, fetchImpl);
  return fetchPortalData(session, fetchImpl);
}

function hasWebResource(data, resource) {
  if (resource === 'materials') return !!data;
  if (resource === 'seating') return Array.isArray(data?.seating?.entries);
  return !data?.results?.error && Array.isArray(data?.results?.provisional);
}

export function createPesuPortalHandler({ secret = process.env.PESU_SESSION_SECRET, secure = true, fetchImpl = fetch } = {}) {
  const key = /^[a-f0-9]{64}$/i.test(secret || '') ? Buffer.from(secret, 'hex') : null;
  const cookieName = secure ? '__Host-pesu-session' : 'pesu-dev-session';
  const renewalName = secure ? '__Host-pesu-renewal' : 'pesu-dev-renewal';
  const webName = secure ? '__Host-pesu-web' : 'pesu-dev-web';
  const cookieAttributes = `Path=/; HttpOnly; SameSite=Strict${secure ? '; Secure' : ''}`;
  const formatCookie = (name, value, maxAge) => `${name}=${value}; Max-Age=${maxAge}; ${cookieAttributes}`;

  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    const send = (status, data) => {
      res.statusCode = status;
      res.end(JSON.stringify(data));
    };

    const origin = req.headers.origin;
    const sameOrigin = origin === `https://${req.headers.host}` || (!secure && origin === `http://${req.headers.host}`);
    if (origin && !sameOrigin) return send(403, { ok: false, error: 'Cross-origin request denied.' });

    if (req.method === 'DELETE') {
      res.setHeader('Set-Cookie', [cookieName, renewalName, webName].map((name) => formatCookie(name, '', 0)));
      return send(200, { ok: true });
    }
    if (req.method !== 'POST') {
      res.setHeader('Allow', 'POST, DELETE');
      return send(405, { ok: false, error: 'Method not allowed.' });
    }
    if (!key) {
      return send(503, { ok: false, error: 'PESU session storage is unavailable.' });
    }

    const { username, password, webResource } = req.body || {};
    if (typeof username !== 'string' || !username || (password !== undefined && (typeof password !== 'string' || !password))) {
      return send(400, { ok: false, error: 'Invalid PESU Academy credentials.' });
    }
    if (webResource !== undefined && (!password || !['provisional', 'seating', 'materials'].includes(webResource))) {
      return send(400, { ok: false, error: 'Invalid PESU web refresh request.' });
    }

    try {
      if (password !== undefined) {
        const webLogin = loginWeb(username, password, fetchImpl);
        const startMobileLogin = () => loginMobile(username, password, fetchImpl);
        // Let a failed web-only refresh leave the student's mobile grant alone.
        const mobileLogin = webResource
          ? webLogin.then(({ data }) => hasWebResource(data, webResource) ? startMobileLogin() : null, () => null)
          : startMobileLogin();
        const [web, mobile] = await Promise.allSettled([
          webLogin, mobileLogin,
        ]);
        const webSession = web.value;
        const mobileSession = mobile.value;
        if (webResource && !hasWebResource(webSession?.data, webResource)) {
          if (web.reason instanceof PortalSessionExpired) {
            return send(401, { ok: false, error: 'PESU Academy did not accept the web sign-in. Check your password and try again.' });
          }
          const missing = { seating: 'a seating table', provisional: 'provisional results', materials: 'a web session' }[webResource];
          return send(502, { ok: false, error: `PESU Academy did not return ${missing}. Try again in a moment.` });
        }
        if (!webSession && !mobileSession) {
          if (web.reason instanceof PortalSessionExpired && mobile.reason instanceof PortalSessionExpired) {
            return send(401, { ok: false, error: 'Could not sign in to PESU Academy. Please check your credentials.' });
          }
          throw new Error('PESU Academy login failed.');
        }
        const data = webSession?.data || await fetchMobilePortalData(mobileSession.accessToken, fetchImpl);
        const session = { username, expiresAt: Date.now() + SESSION_SECONDS * 1000, id: randomBytes(16).toString('hex') };
        const mobileToken = mobileSession?.refreshToken;
        const jar = webSession?.jar;
        const sessionCookie = (credentials) => formatCookie(cookieName, sealSession(key, { ...session, ...credentials }), SESSION_SECONDS);
        const combined = sessionCookie({ mobileToken, jar });
        if (!mobileToken && !jar) throw new Error('PESU did not provide a reusable session.');

        let cookies = [combined];
        if (combined.length > 4096) {
          if (mobileToken && jar) {
            const mobileCookie = sessionCookie({ mobileToken });
            const webCookie = formatCookie(webName, sealSession(key, { ...session, jar }), SESSION_SECONDS);
            cookies = [mobileCookie, webCookie];
          }
          if (cookies.some((cookie) => cookie.length > 4096)) {
            cookies = [mobileToken && sessionCookie({ mobileToken }), jar && sessionCookie({ jar })]
              .filter((cookie) => cookie && cookie.length <= 4096).slice(0, 1);
          }
          if (!cookies.length) throw new Error('PESU did not provide a reusable session.');
        }
        res.setHeader('Set-Cookie', cookies);
        return send(200, data);
      }

      const session = openSession(key, readCookie(req.headers.cookie, cookieName), username);
      if (!session) throw new PortalSessionExpired();
      const savedRenewal = openSession(key, readCookie(req.headers.cookie, renewalName), username);
      const renewal = savedRenewal?.id === session.id ? savedRenewal : null;
      const savedWeb = session.jar ? null : openSession(key, readCookie(req.headers.cookie, webName), username);
      const jar = session.jar || (savedWeb?.id === session.id ? savedWeb?.jar : null);
      const mobileToken = renewal?.mobileToken || session.mobileToken;
      const webWasExpired = renewal?.webExpired === true;
      let webError;

      if (!req.body.materials && jar && !webWasExpired) {
        try {
          return send(200, await refreshWeb(jar, fetchImpl));
        } catch (error) {
          webError = error;
        }
      }
      if (!mobileToken && !req.body.materials) throw webError || new PortalSessionExpired();

      const saveRenewal = (token, webExpired) => {
        if (token === mobileToken && webExpired === webWasExpired) return;
        // A renewal stays tied to the initial cookie and its original deadline. A late
        // refresh response cannot restore a signed-out session on its own.
        const sealed = sealSession(key, { username, id: session.id, expiresAt: session.expiresAt, mobileToken: token, webExpired });
        const remaining = Math.ceil((session.expiresAt - Date.now()) / 1000);
        const cookie = formatCookie(renewalName, sealed, remaining);
        if (remaining > 0 && cookie.length <= 4096) res.setHeader('Set-Cookie', cookie);
      };

      if (req.body.materials) {
        if (!jar || webWasExpired) throw new PortalSessionExpired();
        return await handleMaterials(req.body.materials, {
          jar, fetchImpl, send, res,
          issue: resource => sealSession(key, {
            username, sessionId: session.id, resource, expiresAt: session.expiresAt,
          }),
          read(token) {
            const value = openSession(key, token, username);
            return value?.sessionId === session.id ? value.resource : null;
          },
        });
      }

      let refreshedToken = mobileToken;
      try {
        const mobile = await renewMobile(mobileToken, fetchImpl);
        refreshedToken = mobile.refreshToken;
        const data = await fetchMobilePortalData(mobile.accessToken, fetchImpl);
        saveRenewal(refreshedToken, webWasExpired || webError instanceof PortalSessionExpired);
        return send(200, data);
      } catch (mobileError) {
        if (jar && !webError) {
          try {
            const data = await refreshWeb(jar, fetchImpl);
            saveRenewal(refreshedToken, false);
            return send(200, data);
          } catch (error) {
            webError = error;
          }
        }
        saveRenewal(refreshedToken, webWasExpired || webError instanceof PortalSessionExpired);
        throw webError && !(webError instanceof PortalSessionExpired) ? webError : mobileError;
      }
    } catch (error) {
      if (res.headersSent) return res.destroy();
      if (error instanceof PortalSessionExpired) {
        return send(401, { ok: false, error: 'Your PESU Academy session ended. Sign in again to refresh your data.' });
      }
      return send(502, { ok: false, error: 'Could not reach the PESU Academy portal. Please try again later.' });
    }
  };
}

export default createPesuPortalHandler();
