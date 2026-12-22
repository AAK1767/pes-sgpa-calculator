import JSZip from 'jszip';
import { addMergeHelpers } from './materialOffice';
import { PDFDocument, PDFHexString, PDFName } from 'pdf-lib';

const safe = value => value.replace(/[\\/:*?"<>|]/g, '_').replace(/\s+/g, ' ').trim().slice(0, 90).replace(/[. ]+$/, '');

async function identify(bytes, hint) {
  if (!/^(pdf|pptx?|docx?|xlsx?|od[pts]|epub|zip|rar|7z|csv|txt|jpg|jpeg|png|webp|rtf)$/i.test(hint)) hint = '';
  const header = new TextDecoder().decode(bytes.subarray(0, 8));
  if (header.startsWith('%PDF')) return 'pdf';
  if (header.startsWith('PK')) {
    try {
      const archive = await JSZip.loadAsync(bytes);
      if (archive.file('ppt/presentation.xml')) return 'pptx';
      if (archive.file('word/document.xml')) return 'docx';
      if (archive.file('xl/workbook.xml')) return 'xlsx';
    } catch { /* Keep the original bytes for unsupported archives. */ }
    return hint && hint !== 'pdf' ? hint : 'zip';
  }
  if (hint && hint !== 'pdf') return hint;
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) return 'doc';
  return 'bin';
}

function bookmarks(pdf, entries) {
  const context = pdf.context;
  const root = context.nextRef();
  const refs = entries.map(() => context.nextRef());
  entries.forEach(({ title, page }, index) => {
    const node = context.obj({
      Title: PDFHexString.fromText(title), Parent: root, Dest: [page.ref, PDFName.of('Fit')],
    });
    if (index) node.set(PDFName.of('Prev'), refs[index - 1]);
    if (refs[index + 1]) node.set(PDFName.of('Next'), refs[index + 1]);
    context.assign(refs[index], node);
  });
  context.assign(root, context.obj({ Type: 'Outlines', First: refs[0], Last: refs.at(-1), Count: refs.length }));
  pdf.catalog.set(PDFName.of('Outlines'), root);
}

const courseNames = {
  UE25CS242A: 'OS', UE25CS243A: 'CN', UE25CS251A: 'DLCD',
  UE25CS252A: 'DSA', UE25MA242A: 'MFAD', UZ25UZ221A: 'CIE L1',
};

async function readFile(item, fetchFile, signal, progress) {
  for (let attempt = 0; ; attempt++) {
    signal.throwIfAborted();
    try {
      const response = await fetchFile(item.token);
      const bytes = new Uint8Array(await response.arrayBuffer());
      if (!bytes.length) throw new Error('Empty download. Try again.');
      return { bytes, response };
    } catch (error) {
      signal.throwIfAborted();
      if (attempt >= 2 || (error.status && error.status < 500)) throw error;
      progress('Retrying ' + item.name + ' (' + (attempt + 1) + ' of 2)…');
      await new Promise(resolve => setTimeout(resolve, 750 * (attempt + 1)));
    }
  }
}

function baseName(course, item) {
  const words = item.topic?.replace(/^unit\s*[-:]?\s*\d+/i, '').match(/[a-z0-9]+/gi) || [];
  const initials = words.filter(word => !/^(a|an|of|the|and|to|in|for|on)$/i.test(word))
    .map(word => word[0].toUpperCase()).join('');
  const type = { 'Question banks': 'qb', 'Q&A': 'qa' }[item.type] || item.type.toLowerCase();
  const unit = item.unit.toLowerCase().replace(' ', '_');
  return [safe(course), unit, type, initials].filter(Boolean).join('_');
}

export async function exportMaterials(items, course, mode, fetchFile, signal, progress, report = () => {}) {
  const code = course.toUpperCase().match(/U[EZ]\d{2}[A-Z]{2}\d{3}[A-Z]/)?.[0];
  course = courseNames[code] || code || course;
  const zip = new JSZip();
  const failures = [];
  const officeGroups = [];
  let total = 0;
  let fallback = 0;
  let completed = 0;
  const groups = new Map();
  for (const item of items) {
    const folder = item.unit + '/' + item.type;
    if (!groups.has(folder)) groups.set(folder, []);
    groups.get(folder).push(item);
  }
  for (const [folder, group] of groups) {
    const merged = mode === 'merge' ? await PDFDocument.create() : null;
    const outline = [];
    const sources = [];
    const base = baseName(course, group[0]);
    const pdfPath = folder + '/' + base + '.pdf';
    const titles = new Set();
    const duplicates = new Set();
    for (const item of group) {
      if (titles.has(item.name)) duplicates.add(item.name);
      titles.add(item.name);
    }
    for (const item of group) {
      signal.throwIfAborted();
      progress('Downloading ' + (++completed) + ' of ' + items.length + ' · ' + item.name);
      report(item, 'Downloading…');
      let file;
      try {
        file = await readFile(item, fetchFile, signal, progress);
      } catch (error) {
        signal.throwIfAborted();
        report(item, 'Failed');
        if (mode === 'single' || error.status === 401) throw error;
        failures.push(item);
        continue;
      }
      const { bytes, response } = file;
      total += bytes.length;
      if (total > 180 * 1024 * 1024 && items.length > 1) {
        throw new Error('This selection exceeds 180 MB. Download fewer files at a time.');
      }
      const hint = response.headers.get('X-File-Extension') || item.name.match(/\.([a-z0-9]{1,8})$/i)?.[1];
      const ext = await identify(bytes, hint?.toLowerCase());
      const title = safe(item.name.replace(/\.[a-z0-9]{1,8}$/i, ''));
      const name = item.number + '_' + base + '_' + title + '.' + ext;
      if (mode === 'single') {
        report(item, 'Downloaded');
        return { name, blob: new Blob([bytes]) };
      }
      if (merged && ext === 'pdf') {
        try {
          const source = await PDFDocument.load(bytes);
          const pages = await merged.copyPages(source, source.getPageIndices());
          if (pages.length) {
            const start = merged.getPageCount();
            pages.forEach(page => merged.addPage(page));
            const bookmark = duplicates.has(item.name) && item.lesson && item.lesson !== item.name
              ? item.name + ' [' + item.lesson + ']' : item.name;
            outline.push({ title: bookmark, page: pages[0] });
            sources.push({ path: pdfPath, pages: [start, start + pages.length], title: bookmark });
            report(item, pages.length + (pages.length === 1 ? ' page merged' : ' pages merged'));
            continue;
          }
        } catch { /* Include unreadable PDFs as originals. */ }
        fallback++;
      }
      const path = folder + '/' + name;
      zip.file(path, bytes);
      if (/^(pdf|docx?|pptx?)$/.test(ext)) sources.push(path);
      report(item, 'Zipped .' + ext);
    }
    if (outline.length) {
      bookmarks(merged, outline);
      const bytes = await merged.save();
      if (groups.size === 1 && !Object.keys(zip.files).length) {
        return { name: base + '.pdf', blob: new Blob([bytes], { type: 'application/pdf' }), failures };
      }
      zip.file(pdfPath, bytes);
    }
    if (sources.some(path => typeof path === 'string' && /\.(docx?|pptx?)$/.test(path))) {
      const hasPdf = sources.some(path => typeof path !== 'string' || path.endsWith('.pdf'));
      officeGroups.push({
        output: folder + '/' + base + (hasPdf ? '_combined.pdf' : '_office_merged.pdf'),
        files: sources,
      });
    }
  }
  signal.throwIfAborted();
  if (failures.length === items.length) return { failures };
  addMergeHelpers(zip, officeGroups);
  progress('Creating ZIP…');
  const units = new Set(items.map(item => item.unit));
  const types = [...new Set(items.map(item => item.type.toLowerCase().replace(/ /g, '_')))];
  const bundle = groups.size === 1 ? baseName(course, items[0])
    : [safe(course), units.size > 1 ? 'all_units' : items[0].unit.replace(' ', '_'), types.join('-')].join('_');
  const suffix = { merge: '', zip: '_originals', recovery: '_recovered' }[mode];
  return {
    name: bundle + suffix + '.zip',
    blob: await zip.generateAsync({ type: 'blob' }), fallback, failures,
  };
}
