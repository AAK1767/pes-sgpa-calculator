import { parseDocument, DomUtils } from 'htmlparser2';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { BASE, controller, cookieHeader, PortalSessionExpired, resumePortalSession } from './pesuPortal.js';

const academy = new URL(BASE).origin;
const files = 'https://files.pesuacademy.com';
const label = node => DomUtils.textContent(node).replace(/\s+/g, ' ').trim();

function elements(raw, match) {
  const html = raw.trim().startsWith('"') ? JSON.parse(raw) : raw;
  return DomUtils.findAll(match, parseDocument(html).children);
}

function navigation(html, pattern) {
  const rows = new Map();
  for (const node of elements(html, node => !!node.attribs.onclick)) {
    const match = pattern.exec(node.attribs.onclick);
    if (!match || rows.has(match[1])) continue;
    let row = node;
    while (row && row.name !== 'tr') row = row.parent;
    const cell = row && DomUtils.findOne(child => child.name === 'td', row.children);
    const name = node.attribs.title || label(cell || node) || label(node.parent);
    rows.set(match[1], { id: match[1], name, subject: match[2], classNo: match[4] });
  }
  return [...rows.values()];
}

function allowedUrl(value, base = BASE + '/') {
  if (!value || !URL.canParse(value, base)) return null;
  const url = new URL(value, base);
  url.hash = '';
  if (url.username || url.password) return null;
  if (url.origin === files || (url.origin === academy &&
      /^\/Academy\/[as]\/referenceMeterials\/download(?:slide)?coursedoc\/[\w.-]+$/i.test(url.pathname))) {
    return url.href;
  }
  return null;
}

const hasClass = (node, name) => node.attribs?.class?.split(/\s+/).includes(name);

export function parseMcqs(html, issue) {
  const root = parseDocument(html);
  if (DomUtils.findOne(node => node.name === 'input' && node.attribs.type === 'password', root.children)) {
    throw new PortalSessionExpired();
  }
  const controls = DomUtils.findAll(node => ['script', 'style', 'iframe', 'object'].includes(node.name), root.children);
  controls.forEach(DomUtils.removeElement);
  const stems = DomUtils.findAll(node => hasClass(node, 'qstn-elem-set'), root.children);
  if (!stems.length) {
    if (/no\s+mcqs?\s+content\s+to\s+display/i.test(label(root))) return [];
    throw new Error('Unexpected MCQ response');
  }

  function content(node) {
    if (!node) throw new Error('Missing MCQ content');
    const copy = node.cloneNode(true);
    DomUtils.findAll(child => child.name === 'input', copy.children).forEach(DomUtils.removeElement);
    for (const image of DomUtils.findAll(child => child.name === 'img', copy.children)) {
      const src = image.attribs['data-src'] || image.attribs.src;
      if (!src) throw new Error('Missing diagram');
      if (/^data:image\//i.test(src)) continue;
      const url = new URL(src, BASE + '/');
      if (url.username || url.password || ![academy, files].includes(url.origin) ||
          (url.origin === academy && !url.pathname.startsWith('/Academy/'))) {
        throw new Error('Unsupported diagram source');
      }
      image.attribs = { 'data-token': issue({ action: 'diagram', url: url.href }), width: image.attribs.width || '' };
    }
    if (!label(copy) && !DomUtils.findOne(child => ['img', 'svg', 'math'].includes(child.name), copy.children)) {
      throw new Error('Empty MCQ content');
    }
    return DomUtils.getInnerHTML(copy);
  }

  return stems.map(stem => {
    const prompt = content(DomUtils.findOne(node => hasClass(node, 'qstn-content'), stem.children));
    const options = [];
    const answers = [];
    let multiple = false;
    for (let row = stem.next; row && !hasClass(row, 'qstn-elem-set'); row = row.next) {
      if (!row.children) continue;
      const inputs = DomUtils.findAll(node => node.name === 'input' && ['checkbox', 'radio'].includes(node.attribs.type), row.children);
      for (const input of inputs) {
        let parent = input.parent;
        while (parent && parent.name !== 'label') parent = parent.parent;
        if (input.attribs.type === 'checkbox') multiple = true;
        if (input.attribs.value === 'true') answers.push(String.fromCharCode(65 + options.length));
        options.push(content(parent));
      }
    }
    if (options.length < 2) throw new Error('Incomplete MCQ options');
    return { prompt, options, multiple: multiple || answers.length > 1, answer: answers.join(', ') || 'Unavailable' };
  });
}

export function materialLinks(html) {
  const found = new Map();
  for (const node of elements(html, node => node.attribs.onclick || node.attribs.href || node.name === 'iframe')) {
    const { onclick = '', href, src, title } = node.attribs;
    const doc = onclick.match(/\bdownload(?:coursedoc|doc|file)\s*\(\s*['"]([\w-]+)['"]/i);
    const slide = onclick.match(/loadIframe\s*\(\s*['"]([^'"]+)/i);
    const url = allowedUrl(doc ? BASE + '/s/referenceMeterials/downloadcoursedoc/' + doc[1] : slide?.[1] || href || src);
    if (url && !found.has(url)) found.set(url, { url, name: label(node) || title || '' });
  }
  return [...found.values()];
}

async function streamFile(url, { jar, fetchImpl, res }, diagram = false) {
  const signal = AbortSignal.timeout(90000);
  for (let hop = 0; hop < 5; hop++) {
    const headers = new URL(url).origin === academy ? { Cookie: cookieHeader(jar) } : {};
    const response = await fetchImpl(url, { headers, redirect: 'manual', signal });
    if (response.status >= 300 && response.status < 400) {
      await response.body?.cancel();
      const location = response.headers.get('location');
      if (/\/login\b/i.test(location)) throw new PortalSessionExpired();
      url = allowedUrl(location, url);
      if (!url) throw new Error('Unexpected file redirect');
      continue;
    }
    const type = response.headers.get('content-type') || '';
    if (!response.ok || !response.body || /html|json|^(text|application)\/xml\b/i.test(type)) {
      await response.body?.cancel();
      if ([401, 403].includes(response.status) || /html/i.test(type)) throw new PortalSessionExpired();
      throw new Error('File unavailable');
    }
    if (diagram && !/^image\/(png|gif|jpe?g|webp|bmp|svg\+xml)(;|$)/i.test(type)) {
      await response.body.cancel();
      throw new Error('Invalid diagram');
    }
    res.setHeader('Content-Type', diagram ? type : 'application/octet-stream');
    res.setHeader('Content-Disposition', 'attachment');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const filename = response.headers.get('content-disposition') || '';
    const ext = filename.match(/\.([a-z0-9]{1,8})["']?\s*(?:;|$)/i)?.[1];
    if (ext) res.setHeader('X-File-Extension', ext);
    return pipeline(Readable.fromWeb(response.body), res);
  }
  throw new Error('Too many redirects');
}

export async function handleMaterials({ action, semester, token, type }, context) {
  const { send, jar, fetchImpl, issue, read } = context;
  const invalid = () => send(400, { error: 'Reload course materials and try again.' });
  const list = items => send(200, { ok: true, items });
  if (action === 'courses' && typeof semester === 'string' && /^\d+$/.test(semester)) {
    const session = await resumePortalSession(jar, fetchImpl);
    const body = { controllerMode: '6403', actionType: '38', id: semester, menuId: '653' };
    const html = await controller(session, { body }, fetchImpl);
    const courses = navigation(html, /clickOnCourseContent\s*\(\s*['"](\d+)['"]/i);
    return list(courses.map(c => ({
      name: c.name, token: issue({ action: 'units', subject: c.id, csrf: session.csrf }),
    })));
  }
  const resource = read(token);
  if (!resource || resource.action !== action) return invalid();
  if (action === 'download') return streamFile(resource.url, context);
  if (action === 'diagram') return streamFile(resource.url, context, true);
  const { subject, unit, lesson, csrf } = resource;
  const get = (actionType, fields) => controller({ jar, csrf }, {
    method: 'GET', query: new URLSearchParams({ controllerMode: '6403', actionType, menuId: '653', ...fields }),
  }, fetchImpl);
  if (action === 'units') {
    const html = await get('42', { id: subject });
    const units = navigation(html, /handleclassUnit\s*\(\s*['"](\d+)['"]/i);
    return list(units.map(item => ({
      name: item.name, token: issue({ action: 'classes', subject, unit: item.id, csrf }),
    })));
  }
  if (action === 'classes') {
    const html = await get('43', { coursecontentid: unit, selectedData: subject, subType: '1' });
    const classes = navigation(html, /handleclasscoursecontentunit\s*\(\s*['"]([\w-]+)['"]\s*,\s*['"](\d+)['"]\s*,\s*['"](\d+)['"]\s*,\s*['"]?(\d+)/i);
    return list(classes.map(item => ({
      name: item.name, token: issue({ action: 'files', subject: item.subject, lesson: item.id, unit, classNo: item.classNo, csrf }),
    })));
  }
  if (action === 'files' && type === '8') {
    const html = await get('60', { id: type, selectedData: subject, unitid: lesson,
      coursecontentid: unit, classno: resource.classNo, subType: '3' });
    return list(parseMcqs(html, issue));
  }
  if (action !== 'files' || !['2', '3', '5', '6', '7'].includes(type)) return invalid();
  const query = new URLSearchParams({
    url: 'studentProfilePESUAdmin', controllerMode: '6403', actionType: '60',
    selectedData: subject, id: type, unitid: lesson,
  });
  const html = await controller({ jar, csrf }, { method: 'GET', query }, fetchImpl);
  return list(materialLinks(html).map(({ name, url }) => ({
    name, token: issue({ action: 'download', url }),
  })));
}
