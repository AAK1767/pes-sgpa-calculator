import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Download, FolderOpen } from 'lucide-react';
import McqPractice from './McqPractice';
import { prepareContent } from '../utils/mcqContent';

const heading = 'Course materials (combine slides, notes, QB, QA, MCQs)';

function saveDownload(blob, name) {
  const anchor = document.createElement('a');
  anchor.href = URL.createObjectURL(blob);
  anchor.download = name;
  anchor.click();
  setTimeout(() => URL.revokeObjectURL(anchor.href), 60000);
}

const types = { 2: 'Slides', 3: 'Notes', 5: 'Assignments', 6: 'Question banks', 7: 'Q&A' };

function describeCourse(row, subjects) {
  const raw = row.name.trim();
  const subject = subjects.find(item => item.code && raw.toUpperCase().includes(item.code.toUpperCase()))
    || subjects.find(item => item.name && item.name.toLowerCase() === raw.toLowerCase());
  const code = subject?.code || raw.match(/U[EZ]\d{2}[A-Z]{2}\d{3}[A-Z]?/i)?.[0];
  const title = subject?.name || raw.replace(code || '', '').replace(/^[\s·:()|–—-]+|[\s·:()|–—-]+$/g, '');
  return { ...row, code, name: [title, code].filter(Boolean).join(' · ') || raw };
}

export default function CourseMaterials({ username, onSignIn, semesters, openOnArrival }) {
  const [semester, setSemester] = useState('');
  const [courses, setCourses] = useState([]);
  const [course, setCourse] = useState('');
  const [units, setUnits] = useState([]);
  const [unit, setUnit] = useState('0');
  const [mcqs, setMcqs] = useState(false);
  const [quizzes, setQuizzes] = useState({});
  const [chosen, setChosen] = useState(['2']);
  const [files, setFiles] = useState(null);
  const [excluded, setExcluded] = useState(new Set());
  const [filter, setFilter] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [expired, setExpired] = useState(false);
  const [busy, setBusy] = useState(false);
  const [scanFailures, setScanFailures] = useState([]);
  const [failedFiles, setFailedFiles] = useState([]);
  const [results, setResults] = useState({});
  const [progress, setProgress] = useState(null);
  const job = useRef(null);
  const cache = useRef(new Map());
  const materials = useRef(null);
  useEffect(() => () => job.current?.abort(), []);
  useEffect(() => {
    if (!openOnArrival) return;
    const panel = materials.current;
    panel.open = true;
    panel.querySelector('summary').focus({ preventScroll: true });
    panel.scrollIntoView({ block: 'start', behavior: 'instant' });
  }, [openOnArrival]);

  function resetFiles(clearSelection = true) {
    if (clearSelection) {
      setQuizzes({});
      setMcqs(false);
    }
    setFiles(null);
    if (clearSelection) setExcluded(new Set());
    setScanFailures([]);
    setFailedFiles([]);
    setResults({});
    setFilter('');
    setStatus('');
    setError('');
  }

  async function run(work) {
    if (job.current) return;
    const controller = new AbortController();
    job.current = controller;
    const { signal } = controller;
    setBusy(true);
    setError('');
    setStatus('');
    async function request(action, params) {
      const response = await fetch('/api/pesu-portal', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, signal,
        body: JSON.stringify({ username, materials: { action, ...params } }),
      });
      if (!response.ok) {
        if (response.status === 401) setExpired(true);
        const error = new Error((await response.json()).error || 'Could not load materials.');
        error.status = response.status;
        throw error;
      }
      setExpired(false);
      if (action === 'diagram') return response;
      if (action === 'download') {
        if (response.headers.get('Content-Type') !== 'application/octet-stream') throw new Error('Unexpected file response.');
        return response;
      }
      const { items } = await response.json();
      signal.throwIfAborted();
      return items;
    }
    try {
      await work(request, signal);
    } catch (reason) {
      setStatus(signal.aborted ? 'Cancelled.' : '');
      if (!signal.aborted) setError(reason.message || 'Please try again.');
      setResults({});
    } finally {
      setProgress(null);
      job.current = null;
      setBusy(false);
    }
  }

  function loadCourses(semester) {
    resetFiles();
    setCourse('');
    setCourses([]);
    setUnits([]);
    cache.current.clear();
    run(async request => {
      setStatus('Loading courses…');
      const rows = await request('courses', { semester });
      const subjects = semesters.find(row => String(row.batchClassId) === semester)?.subjects || [];
      setCourses(rows.map(row => describeCourse(row, subjects)));
      setStatus(rows.length ? '' : 'No courses found for this semester.');
    });
  }

  function loadUnits(token) {
    resetFiles();
    setCourse(token);
    setUnits([]);
    setUnit('0');
    cache.current.clear();
    if (!token) return;
    run(async request => {
      setStatus('Loading units…');
      const rows = await request('units', { token });
      setUnits(rows);
      setStatus(rows.length ? '' : 'No units available for this course.');
    });
  }

  function scan(retry = false, nextUnit = unit, nextTypes = chosen) {
    if (!retry) resetFiles(false);
    if (!nextTypes.length) return;
    run(async (request, signal) => {
      const result = [];
      const missing = [];
      async function cached(action, token, type) {
        const key = token + ':' + type;
        if (!cache.current.has(key)) {
          try {
            cache.current.set(key, await request(action, { token, type }));
          } catch (error) {
            signal.throwIfAborted();
            if (error.status === 401 || error.status === 400) throw error;
            missing.push(key);
            return [];
          }
        }
        return cache.current.get(key);
      }
      for (const [index, row] of units.entries()) {
        if (nextUnit !== 'all' && String(index) !== nextUnit) continue;
        const group = 'Unit ' + (index + 1);
        setStatus('Loading ' + group + '…');
        const classes = await cached('classes', row.token);
        for (const [typeIndex, type] of nextTypes.entries()) {
          let number = 0;
          for (const [position, lesson] of classes.entries()) {
            setStatus(group + ' · ' + types[type] + ' · Class ' + (position + 1) + ' of ' + classes.length);
            const unitProgress = (typeIndex + position / classes.length) / nextTypes.length;
            setProgress(nextUnit === 'all' ? (index + unitProgress) / units.length : unitProgress);
            for (const file of await cached('files', lesson.token, type)) {
              result.push({ ...file, name: file.name || lesson.name, lesson: lesson.name, unit: group, topic: row.name, type: types[type], number: ++number });
            }
          }
        }
      }
      setFiles(result);
      if (retry) setFailedFiles(previous => result.filter(file => previous.some(old => old.token === file.token)));
      setScanFailures(missing);
      setStatus(result.length || missing.length ? '' : 'No files found. Try another unit or resource type.');
    });
  }

  function scanMcqs(retry = false, index = unit) {
    const row = units[index];
    const previous = quizzes[index];
    run(async (request, signal) => {
      setStatus('Loading MCQ topics…');
      const classes = retry ? previous.classes : await request('classes', { token: row.token });
      const topics = [];
      const failures = [];
      let start = 1;
      for (const [position, lesson] of classes.entries()) {
        signal.throwIfAborted();
        setProgress(position / classes.length);
        setStatus('MCQs · Topic ' + (position + 1) + ' of ' + classes.length);
        let topic;
        if (retry && !previous.failures.includes(lesson.token)) {
          topic = previous.topics.find(item => item.id === lesson.token);
        } else {
          try {
            const rows = await request('files', { type: '8', token: lesson.token });
            const questions = [];
            for (const question of rows) {
              const prompt = await prepareContent(question.prompt, request);
              const options = [];
              for (const option of question.options) options.push(await prepareContent(option, request));
              questions.push({ ...question, prompt, options });
            }
            if (questions.length) topic = { id: lesson.token, title: lesson.name, questions };
          } catch (error) {
            signal.throwIfAborted();
            if (error.status === 401 || error.status === 400) throw error;
            failures.push(lesson.token);
          }
        }
        if (topic) {
          topics.push({ ...topic, start });
          start += topic.questions.length;
        }
      }
      signal.throwIfAborted();
      setQuizzes(current => ({ ...current, [index]: { topics, failures, classes } }));
      setStatus('');
    });
  }

  function updateTopic(id, changes) {
    setQuizzes(current => {
      const quiz = current[unit];
      const topics = quiz.topics.map(topic => topic.id === id ? { ...topic, ...changes } : topic);
      return { ...current, [unit]: { ...quiz, topics } };
    });
  }

  function downloadMcqs() {
    run(async (_, signal) => {
      setStatus('Creating MCQ PDF…');
      const { createMcqPdf } = await import('../utils/mcqPdf');
      const current = courses.find(row => row.token === course);
      const title = current.name + ' / ' + units[unit].name;
      const bytes = await createMcqPdf(title, quizzes[unit].topics, signal);
      signal.throwIfAborted();
      const filename = (current.code || 'PESU') + '_unit_' + (Number(unit) + 1) + '_mcqs.pdf';
      saveDownload(new Blob([bytes], { type: 'application/pdf' }), filename);
      setStatus('Download started.');
    });
  }

  function download(items, mode) {
    run(async (request, signal) => {
      setStatus('Preparing download…');
      const { exportMaterials } = await import('../utils/materialExport');
      const current = courses.find(row => row.token === course);
      const name = current.code || current.name;
      let completed = 0;
      const output = await exportMaterials(items, name, mode, token => request('download', { token }), signal, setStatus,
        (item, message) => {
          setResults(previous => ({ ...previous, [item.token]: message }));
          if (message !== 'Downloading…') completed++;
          setProgress(completed / items.length);
        });
      signal.throwIfAborted();
      setFailedFiles(previous => [
        ...previous.filter(file => !items.includes(file)), ...(output.failures || []),
      ]);
      if (!output.blob) {
        setStatus('No files downloaded.');
        return;
      }
      saveDownload(output.blob, output.name);
      setStatus(output.fallback ? output.fallback + ' PDFs could not be merged and were included separately.' : 'Download started.');
    });
  }

  const selected = files?.filter(file => !excluded.has(file.token)) || [];
  const groups = new Map();
  for (const file of files || []) {
    const label = file.unit + ' · ' + file.type;
    if (!groups.has(label)) groups.set(label, []);
    groups.get(label).push(file);
  }
  function select(rows, checked) {
    const next = new Set(excluded);
    for (const row of rows) {
      if (checked) next.delete(row.token);
      else next.add(row.token);
    }
    setExcluded(next);
  }
  const matches = file => (file.name + ' ' + file.lesson).toLowerCase().includes(filter.trim().toLowerCase());
  return (
    <details ref={materials} className="panel disclosure scroll-mt-24 text-sm text-ink" id="materials-section" tabIndex={-1}>
      <summary className="panel-pad !text-ink" title={heading}>
        <span className="flex min-w-0 items-center gap-2 text-base font-semibold">
          <FolderOpen size={18} className="shrink-0" aria-hidden="true" />
          <span className="sm:hidden">Course materials</span>
          <span className="hidden min-w-0 break-words sm:inline">{heading}</span>
        </span>
        <ChevronDown className="chev" aria-hidden="true" />
      </summary>
      <div className="px-4 pb-4 md:px-5 md:pb-5">
        <p className="mb-3 leading-relaxed text-ink-2">
          Combine slides, notes, question banks, Q&amp;A, and MCQs. Scans may miss files, and downloads or PDF merges can fail.{' '}
          <a href="#/guide/materials" target="_blank" rel="noopener noreferrer" className="text-accent underline">Read the guide</a>
          {' '}for help. If you need more features, use the full{' '}
          <a href="https://github.com/AAK1767/PESUClaw" target="_blank" rel="noopener noreferrer" className="text-accent underline">PESUClaw extension</a>.
        </p>
        <fieldset disabled={busy} className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-end gap-2">
            <label className="min-w-0 flex-1">Semester
              <select className="input mt-1" value={semester} onChange={event => {
                setSemester(event.target.value);
                loadCourses(event.target.value);
              }}>
                <option value="" disabled>Choose semester</option>
                {semesters.map(row => <option key={row.batchClassId} value={row.batchClassId}>{row.semester}</option>)}
              </select>
            </label>
            {semester && <button className="btn btn-secondary" onClick={() => loadCourses(semester)}>Reload courses</button>}
          </div>
          {!!courses.length && <label className="block">Course
            <select className="input mt-1" value={course} onChange={event => loadUnits(event.target.value)}>
              <option value="">Choose a course</option>
              {courses.map(row => <option key={row.token} value={row.token}>{row.name}</option>)}
            </select>
          </label>}
          {course && !units.length && !busy && <button className="btn btn-secondary" onClick={() => loadUnits(course)}>Reload units</button>}
          {!!units.length && <>
            <div className="flex gap-2" role="group" aria-label="Material category">
              {['Materials', 'MCQs'].map(label => {
                const quizMode = label === 'MCQs';
                const active = mcqs === quizMode;
                return <button key={label} aria-pressed={active} className={'btn btn-sm ' + (active ? 'btn-primary' : 'btn-secondary')}
                  onClick={() => {
                    if (active) return;
                    setMcqs(quizMode);
                    setStatus('');
                    setError('');
                    if (quizMode) {
                      const index = unit === 'all' ? '0' : unit;
                      if (index !== unit) { setUnit(index); resetFiles(false); }
                      if (!quizzes[index]) scanMcqs(false, index);
                    }
                  }}>{label}</button>;
              })}
            </div>
            <label className="block">Unit
              <select className="input mt-1" value={unit} onChange={event => {
                const index = event.target.value;
                setUnit(index);
                if (mcqs) {
                  resetFiles(false);
                  if (!quizzes[index]) scanMcqs(false, index);
                } else scan(false, index);
              }}>
                {units.map((row, i) => <option key={row.token} value={i}>{i + 1} · {row.name}</option>)}
                {!mcqs && <option value="all">All units</option>}
              </select>
            </label>
            {mcqs ? <McqPractice key={unit} quiz={quizzes[unit]} scan={scanMcqs} download={downloadMcqs} update={updateTopic} /> : <>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {Object.entries(types).map(([id, name]) => <label key={id} className="flex min-h-9 items-center gap-2">
                <input type="checkbox" checked={chosen.includes(id)} onChange={event => {
                  const next = event.target.checked ? [...chosen, id].sort() : chosen.filter(value => value !== id);
                  setChosen(next);
                  if (files) scan(false, unit, next);
                  else resetFiles(false);
                }} />{name}{files && chosen.includes(id) && ' (' + files.filter(file => file.type === name).length + ')'}
              </label>)}
            </div>
            <button className="btn btn-secondary" disabled={!chosen.length} onClick={() => {
              if (files) {
                cache.current.clear();
                setExcluded(new Set());
              }
              scan();
            }}>{files ? 'Rescan files' : 'Find files'}</button>
            </>}
          </>}
          {!mcqs && !!files?.length && <>
            {files.length > 5 && <input type="search" className="input" aria-label="Filter files" placeholder="Filter by file or class" value={filter} onChange={event => setFilter(event.target.value)} />}
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-auto">{selected.length} of {files.length} selected</span>
              <button className="btn btn-sm btn-ghost" onClick={() => select(files, true)}>All</button>
              <button className="btn btn-sm btn-ghost" onClick={() => select(files, false)}>None</button>
            </div>
            <div className="max-h-80 divide-y divide-line overflow-y-auto border-y border-line">
              {!files.some(matches) && <p className="py-3">No files match your filter.</p>}
              {[...groups].map(([label, rows]) => {
                const visible = rows.filter(matches);
                if (!visible.length) return null;
                return <details key={label} className="disclosure" open>
                  <summary className="min-h-11 !text-ink">
                    <span>{label} · {rows.filter(row => !excluded.has(row.token)).length}/{rows.length}</span>
                    <ChevronDown className="chev" aria-hidden="true" />
                  </summary>
                  {groups.size > 1 && <div className="flex gap-2">
                    <button className="btn btn-sm btn-ghost" onClick={() => select(rows, true)}>All</button>
                    <button className="btn btn-sm btn-ghost" onClick={() => select(rows, false)}>None</button>
                  </div>}
                  {visible.map(file => <div className="flex items-center gap-2 py-2" key={file.token}>
                    <label className="flex min-w-0 flex-1 items-center gap-3">
                      <input type="checkbox" checked={!excluded.has(file.token)} onChange={event => select([file], event.target.checked)} />
                      <span className="min-w-0 break-words">{file.number}. {file.name}
                        {file.lesson !== file.name && <span className="block text-xs text-ink-2">{file.lesson}</span>}
                        {results[file.token] && <span className="block text-xs font-medium">{results[file.token]}</span>}
                      </span>
                    </label>
                    <button className="btn btn-ghost" aria-label={'Download ' + file.name} onClick={() => download([file], 'single')}><Download size={16} /></button>
                  </div>)}
              </details>;
              })}
            </div>
            <div className="flex flex-wrap gap-2">
              <button className="btn btn-primary" disabled={!selected.length} onClick={() => download(selected, 'merge')}>Merge PDFs</button>
              <button className="btn btn-secondary" disabled={!selected.length} onClick={() => download(selected, 'zip')}>Originals ZIP</button>
            </div>
            <p className="text-xs text-ink-2">PDFs merge by unit and type. Other formats stay in the ZIP. Files pass through the calculator server. Your browser builds the download. Bulk limit is 180 MB.</p>
          </>}
        </fieldset>
        {progress !== null && <progress aria-label="Course materials progress" className="mt-3 w-full accent-accent" value={progress} max="1" />}
        {!mcqs && !!scanFailures.length && <button disabled={busy} className="btn btn-secondary mt-2" onClick={() => scan(true)}>Retry failed scans ({scanFailures.length})</button>}
        {!mcqs && !!failedFiles.length && <button disabled={busy} className="btn btn-secondary mt-2" onClick={() => download(failedFiles, 'recovery')}>Retry failed downloads ({failedFiles.length})</button>}
        <div role="status" className="mt-2 break-words text-ink-2">{status}</div>
        {busy && <button className="btn btn-ghost" onClick={() => job.current?.abort()}>Cancel</button>}
        {error && <p role="alert" className="my-2 text-bad">{error}</p>}
        {expired && <button id="pesu-materials-sign-in" className="btn btn-secondary" onClick={() => onSignIn('materials')}>Sign in for materials</button>}
      </div>
    </details>
  );
}
