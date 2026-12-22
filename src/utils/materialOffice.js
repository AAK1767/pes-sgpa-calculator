/*! PESUClaw — https://github.com/AAK1767/PESUClaw
MIT License

Copyright (c) 2026 AAK1767

Forked from PESUmate (https://github.com/mohitpaddhariya/PESUmate)
Original Copyright (c) 2026 Mohit Paddhariya

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
function createOfficeMergeScript(groups) {
  var template = String.raw`#!/usr/bin/env python3
"""Merge the bundled PDFs and converted Office files in course order.

Uses LibreOffice when available. On Windows, Microsoft Word/PowerPoint can be
used instead (requires desktop Microsoft Office and pywin32).
Run the included launcher, or:  python -m pip install -r requirements.txt
"""
from pathlib import Path
import platform
import re
import shutil
import subprocess
import sys
import tempfile

try:
    from pypdf import PdfReader, PdfWriter
except ImportError:
    sys.exit('Missing PDF package. Run "python -m pip install pypdf".')

# Each group becomes one merged PDF (paths are relative to this script).
GROUPS = __GROUPS__


def convert_with_libreoffice(source, output_dir, soffice):
    subprocess.run(
  [soffice, '--headless', '--convert-to', 'pdf', '--outdir', str(output_dir), str(source)],
  check=True,
  stdout=subprocess.PIPE,
  stderr=subprocess.PIPE,
  text=True,
    )
    return output_dir / (source.stem + '.pdf')


def convert_with_microsoft_office(source, output_dir):
    try:
  import win32com.client
    except ImportError:
  sys.exit('Microsoft Office fallback needs pywin32. Run "python -m pip install pywin32", then retry.')

    output = output_dir / (source.stem + '.pdf')
    extension = source.suffix.lower()
    if extension in ('.doc', '.docx'):
  word = win32com.client.DispatchEx('Word.Application')
  document = None
  try:
      word.Visible = False
      document = word.Documents.Open(str(source), ReadOnly=True, AddToRecentFiles=False)
      document.ExportAsFixedFormat(str(output), 17)
  finally:
      if document is not None:
          document.Close(False)
      word.Quit()
    elif extension in ('.ppt', '.pptx'):
  powerpoint = win32com.client.DispatchEx('PowerPoint.Application')
  presentation = None
  try:
      presentation = powerpoint.Presentations.Open(str(source), WithWindow=False, ReadOnly=True)
      presentation.SaveAs(str(output), 32)
  finally:
      if presentation is not None:
          presentation.Close()
      powerpoint.Quit()
    else:
  sys.exit(f'Unsupported Office file: {source.name}')
    return output


def bookmark_title(file_name):
    stem = Path(file_name).stem
    return re.sub(r'^\d+_(?:[^_]+_unit_\d+_[^_]+_[^_]+_)?', '', stem) or stem


def main():
    soffice = shutil.which('soffice') or shutil.which('libreoffice')
    use_microsoft_office = not soffice and platform.system() == 'Windows'
    if not soffice and not use_microsoft_office:
  sys.exit('No converter found. Install LibreOffice, or run this on Windows with desktop Microsoft Office and pywin32.')

    bundle_dir = Path(__file__).resolve().parent
    total_files = 0
    with tempfile.TemporaryDirectory(prefix='pesuclaw-') as temp_dir:
  temp_root = Path(temp_dir)
  for group_number, group in enumerate(GROUPS, start=1):
      writer = PdfWriter()
      pdf_readers = {}
      output_path = bundle_dir / group['output']
      temp_output = None
      try:
          for index, entry in enumerate(group['files'], start=1):
              file_name = entry['path'] if isinstance(entry, dict) else entry
              source = bundle_dir / file_name
              if not source.is_file():
                  sys.exit(f'Missing bundled file: {file_name}')
              if isinstance(entry, dict):
                  if source not in pdf_readers:
                      pdf_readers[source] = PdfReader(source)
                  writer.append(pdf_readers[source], pages=tuple(entry['pages']),
                                outline_item=entry['title'], import_outline=False)
                  continue
              pdf_path = source
              if source.suffix.lower() != '.pdf':
                  file_temp_dir = temp_root / f'{group_number}_{index}'
                  file_temp_dir.mkdir()
                  print(f'Converting {file_name} ...')
                  if soffice:
                      pdf_path = convert_with_libreoffice(source, file_temp_dir, soffice)
                  else:
                      pdf_path = convert_with_microsoft_office(source, file_temp_dir)
                  if not pdf_path.is_file():
                      sys.exit(f'Office converter did not create a PDF for: {file_name}')
              writer.append(str(pdf_path), outline_item=bookmark_title(file_name))
          output_path.parent.mkdir(parents=True, exist_ok=True)
          with tempfile.NamedTemporaryFile(dir=output_path.parent, delete=False) as handle:
              temp_output = Path(handle.name)
              writer.write(handle)
          temp_output.replace(output_path)
      finally:
          writer.close()
          if temp_output is not None:
              temp_output.unlink(missing_ok=True)
      count = len(group['files'])
      print(f"Created {group['output']} from {count} file(s).")
      total_files += count

    print(f'Done: {total_files} file(s) merged into {len(GROUPS)} PDF(s).')


if __name__ == '__main__':
    main()
`;
  return template.replace("__GROUPS__", function () {
    return JSON.stringify(groups, null, 4);
  });
}

function createOfficeRequirements() {
  return ["pypdf>=4.0", "pywin32; platform_system == 'Windows'", ""].join(
    "\n",
  );
}

function createWindowsMergeLauncher() {
  return [
    "@echo off",
    "setlocal",
    "py -m pip install -r requirements.txt",
    "if errorlevel 1 python -m pip install -r requirements.txt",
    "if errorlevel 1 (",
    "  pause",
    "  exit /b 1",
    ")",
    "py merge_office_files.py",
    "if errorlevel 1 python merge_office_files.py",
    "pause",
    "",
  ].join("\r\n");
}

function createUnixMergeLauncher() {
  return [
    "#!/usr/bin/env sh",
    "set -eu",
    "python3 -m pip install -r requirements.txt",
    "python3 merge_office_files.py",
    "",
  ].join("\n");
}

export function addMergeHelpers(zip, groups) {
  if (!groups.length) return;
  zip.file("merge_office_files.py", createOfficeMergeScript(groups));
  zip.file("requirements.txt", createOfficeRequirements());
  zip.file("run_merge_windows.bat", createWindowsMergeLauncher());
  zip.file("run_merge_linux.sh", createUnixMergeLauncher());
}
