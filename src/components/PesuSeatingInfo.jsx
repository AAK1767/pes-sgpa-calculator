import { useEffect, useState } from 'react';
import { nextSeatingChange, orderSeatingExams } from '../utils/seatingInfo';

const EMPTY_ENTRIES = [];
const MAX_TIMER_DELAY_MS = 2 ** 31 - 1;

function ExamList({ exams }) {
  return (
    <ul className="space-y-2">
      {exams.map((exam, index) => (
        <li key={`${exam.courseCode}-${exam.date}-${exam.time}-${index}`} className="inset p-3 sm:p-4">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink">{exam.assessment || exam.courseCode}</p>
              {exam.assessment && <p className="mt-0.5 text-xs text-ink-3">{exam.courseCode}</p>}
            </div>
            {exam.status === 'in-progress' && <span className="chip text-good">In progress</span>}
            {exam.status === 'upcoming' && <span className="chip">Upcoming</span>}
          </div>
          <p className="mt-3 text-sm text-ink-2">{[exam.date, exam.time && `${exam.time} IST`].filter(Boolean).join(' · ')}</p>
          <dl className="mt-3 flex flex-wrap gap-x-6 gap-y-2">
            <div>
              <dt className="text-xs text-ink-3">Block</dt>
              <dd className="text-sm font-medium text-ink">{exam.block || '—'}</dd>
            </div>
            <div>
              <dt className="text-xs text-ink-3">Terminal</dt>
              <dd className="num text-sm font-medium text-ink">{exam.terminal || '—'}</dd>
            </div>
          </dl>
        </li>
      ))}
    </ul>
  );
}

export default function PesuSeatingInfo({ seating, onSignInFor, onRetry, isSyncing }) {
  const entries = seating?.entries ?? EMPTY_ENTRIES;
  const [now, setNow] = useState(Date.now);

  useEffect(() => {
    const next = nextSeatingChange(entries, now);
    if (!Number.isFinite(next)) return;
    const timeout = setTimeout(() => setNow(Date.now()), Math.min(MAX_TIMER_DELAY_MS, Math.max(0, next - Date.now())));
    return () => clearTimeout(timeout);
  }, [entries, now]);

  const exams = orderSeatingExams(entries, now);
  const scheduled = exams.filter((exam) => exam.status === 'in-progress' || exam.status === 'upcoming');
  const completed = exams.filter((exam) => exam.status === 'completed');
  const unknown = exams.filter((exam) => exam.status === 'time-unavailable');
  const needsSignIn = !seating || !!seating.savedAt || (seating.error && !onRetry);

  return (
    <div className="space-y-4" id="seating-section" tabIndex={-1}>
      {needsSignIn && (
        <div className="notice notice-info flex flex-wrap items-center justify-between gap-3 text-xs">
          <p>
            {seating?.savedAt && `Showing seating info saved on ${new Date(seating.savedAt).toLocaleString()}. `}
            Sign in to get the latest seating info.
          </p>
          <button id="pesu-seating-sign-in" type="button" onClick={() => onSignInFor?.('seating')} disabled={!onSignInFor} className="btn btn-secondary btn-sm">
            Sign in again
          </button>
        </div>
      )}
      {seating?.error && onRetry && (
        <div className="notice notice-info flex flex-wrap items-center justify-between gap-3 text-xs">
          <p>Couldn’t load seating info from PESU Academy.</p>
          <button type="button" onClick={onRetry} disabled={isSyncing} className="btn btn-secondary btn-sm">
            {isSyncing ? 'Refreshing…' : 'Try again'}
          </button>
        </div>
      )}
      {scheduled.length > 0 && <ExamList exams={scheduled} />}
      {exams.length > 0 && scheduled.length === 0 && <p className="text-sm text-ink-3">No upcoming exams.</p>}
      {completed.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold text-ink">Completed exams</h3>
          <ExamList exams={completed} />
        </section>
      )}
      {unknown.length > 0 && (
        <section className="space-y-2">
          <h3 className="text-sm font-semibold text-ink">Exam time unavailable</h3>
          <ExamList exams={unknown} />
        </section>
      )}
      {seating?.entries?.length === 0 && !needsSignIn && (
        <p className="py-6 text-center text-sm text-ink-3">PESU Academy hasn’t posted any seating assignments.</p>
      )}
    </div>
  );
}
