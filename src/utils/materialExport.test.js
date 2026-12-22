import { expect, it, vi } from 'vitest';
import { PDFDocument, PDFName } from 'pdf-lib';
import JSZip from 'jszip';
import { exportMaterials } from './materialExport';

it('retries an interrupted transfer and retains the Computer Networks file number', async () => {
  vi.useFakeTimers();
  try {
    const fetchFile = vi.fn().mockRejectedValueOnce(new TypeError('Interrupted'))
      .mockResolvedValueOnce(new Response('%PDF-test'));
    const item = { unit: 'Unit 1', name: 'Transport', type: 'Slides', number: 6 };
    const result = exportMaterials([item], 'UE25CS243A Computer Networks', 'single',
      fetchFile, new AbortController().signal, () => {});
    await vi.runAllTimersAsync();
    expect((await result).name).toBe('6_CN_unit_1_slides_Transport.pdf');
    expect(fetchFile).toHaveBeenCalledTimes(2);
  } finally {
    vi.useRealTimers();
  }
});

it('merges in selection order with bookmarks and keeps Office files in the unit folder', async () => {
  const source = await PDFDocument.create();
  source.addPage();
  const pdf = await source.save();
  const office = await new JSZip().file('ppt/presentation.xml', '<presentation/>').generateAsync({ type: 'uint8array' });
  const items = ['First', 'Second', 'Deck'].map((name, index) => ({
    name, number: index + 1, unit: 'Unit 1', type: 'Slides', token: name,
  }));
  const output = await exportMaterials(items, 'CS101', 'merge',
    token => new Response(token === 'Deck' ? office : pdf), new AbortController().signal, () => {});
  const zip = await JSZip.loadAsync(await output.blob.arrayBuffer());
  expect(zip.file(/\.pptx$/)[0].name).toBe('Unit 1/Slides/3_CS101_unit_1_slides_Deck.pptx');
  const helper = await zip.file('merge_office_files.py').async('string');
  expect(helper).toContain('Unit 1/Slides/CS101_unit_1_slides_combined.pdf');
  expect(helper).not.toContain('__GROUPS__');
  expect(zip.file('run_merge_windows.bat')).toBeTruthy();
  expect(zip.file('run_merge_linux.sh')).toBeTruthy();
  const merged = await PDFDocument.load(await zip.file(/\.pdf$/)[0].async('uint8array'));
  expect(merged.getPageCount()).toBe(2);
  const outline = merged.catalog.lookup(PDFName.of('Outlines'));
  expect(outline.lookup(PDFName.of('Count')).asNumber()).toBe(2);
  expect(outline.lookup(PDFName.of('First')).lookup(PDFName.of('Title')).decodeText()).toBe('First');
});

it('keeps successful files and recovers only the failed originals with their original numbers', async () => {
  const items = ['First', 'Second'].map((name, index) => ({
    name, number: index + 1, unit: 'Unit 2', topic: 'Unit 2: Transport Layer', type: 'Notes', token: name,
  }));
  const run = (rows, mode, fetchFile) => exportMaterials(rows, 'CN', mode, fetchFile, new AbortController().signal, () => {});
  const partial = await run(items, 'zip', token => {
    if (token === 'Second') throw Object.assign(new Error('Missing'), { status: 404 });
    return new Response('%PDF-first');
  });
  expect(partial.failures).toEqual([items[1]]);
  const recovered = await run(partial.failures, 'recovery', () => new Response('%PDF-second'));
  expect(recovered.name).toBe('CN_unit_2_notes_TL_recovered.zip');
  const zip = await JSZip.loadAsync(await recovered.blob.arrayBuffer());
  expect(zip.file(/\.pdf$/).map(file => file.name)).toEqual(['Unit 2/Notes/2_CN_unit_2_notes_TL_Second.pdf']);
});
