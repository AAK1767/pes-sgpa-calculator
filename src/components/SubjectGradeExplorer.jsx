import { useState } from 'react';
import { gradeOutcomes } from '../utils/quickSgpa';
import { markMaximum } from '../utils/calculations';

export default function SubjectGradeExplorer({
  subjects, rows, marks, defaultScheme, target, setTarget, getRequiredESAForGrade, selectGrade,
}) {
  const [chosenId, setChosenId] = useState('');
  if (!subjects.length) return <p className="text-sm text-ink-2">Add a subject to explore its grades.</p>;
  const subject = subjects.find(s => String(s.id) === chosenId) || subjects[0];
  const scheme = subject.customGradeMap || defaultScheme;
  const { options, needed, credits } = gradeOutcomes(rows, subject, scheme, target);
  const selectedGrade = rows.find(row => row.id === subject.id)?.grade;
  const entry = marks[subject.id] || {};
  const hasMark = field => entry[field] != null && entry[field] !== '';
  const hasInternals = ['isa1', 'isa2', 'assignment', 'lab'].some(hasMark);
  const hasExam = subject.esaWeight > 0 && markMaximum(subject, entry, 'esa') > 0;
  const hasTarget = target !== '' && Number(target) > 0;
  const denominator = markMaximum(subject, entry, 'esa');
  const highest = options.at(-1);
  const esaRequirements = new Map();
  if (hasExam && hasInternals) {
    for (const option of options) {
      const estimate = getRequiredESAForGrade(subject, option.min, true, { useMomentumInternals: true });
      esaRequirements.set(option.grade, estimate.safe);
    }
  }

  return (
    <section className="space-y-3 border-t border-line pt-5" aria-label="One-subject forecast">
      <h3 className="text-lg font-semibold">Subject grade forecast</h3>
      <p className="text-sm text-ink-2">Compare semester outcomes with the other subject grades held fixed.</p>
      <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-3 sm:max-w-xl">
        <label className="min-w-0"><span className="label">Subject</span>
          <select className="input" value={subject.id} onChange={event => setChosenId(event.target.value)}>
            {subjects.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
        </label>
        <label><span className="label">Target SGPA</span>
          <input className="input num" type="number" inputMode="decimal" min="0" max="10" step="0.01"
            value={target} onChange={event => setTarget(event.target.value === '' ? '' : Math.min(10, Math.max(0, Number(event.target.value))))} />
        </label>
      </div>
      {highest && hasTarget && <p aria-live="polite" className="inset px-3 py-2 text-sm">
        {needed ? <>With your other picks, <strong>{needed.grade}</strong> is the lowest passing grade in {subject.name} that meets your target. It gives <strong className="num">{needed.sgpa.toFixed(2)} SGPA</strong>.
            {esaRequirements.get(needed.grade) === null && ' This grade is out of reach under the current internal-mark estimate.'}</>
          : <>Even a <strong>{highest.grade}</strong> in {subject.name} gives <strong className="num">{highest.sgpa.toFixed(2)} SGPA</strong>. Raise another subject grade or adjust the target.</>}
      </p>}
      {options.length > 0 ? <>
        <table className="table-clean">
          <thead><tr><th scope="col">Grade</th><th scope="col">SGPA</th>{hasExam && <th scope="col">ESA target / {denominator}</th>}</tr></thead>
          <tbody>{options.slice().reverse().map(option => {
            const requiredEsa = esaRequirements.get(option.grade);
            return <tr key={option.grade}>
              <td><button type="button" className="btn btn-secondary btn-sm num min-w-10 aria-pressed:border-accent aria-pressed:text-accent"
                aria-label={'Try grade ' + option.grade + ' in ' + subject.name} aria-pressed={option.grade === selectedGrade}
                onClick={() => selectGrade(subject.id, option.grade)}>{option.grade}</button></td>
              <td className="num">{option.sgpa.toFixed(2)}</td>
              {hasExam && <td className="num">{requiredEsa === undefined ? '—' : requiredEsa === null ? 'Out of reach' : requiredEsa}</td>}
            </tr>;
          })}</tbody>
        </table>
        <p className="text-xs text-ink-3">Includes {credits} credits. Other subjects with no grade picked are excluded.
          {hasExam && (hasInternals ? ' ESA targets use projected internals. Missing lab and assignment marks are estimated at full credit.' : ' Enter internal marks to see the ESA targets.')}
          {hasExam && hasMark('esa') && ' Recorded ESA: ' + entry.esa + '/' + denominator + '.'}
        </p>
      </> : <p className="text-sm text-ink-2">Set a positive credit value and a grading scheme for this subject.</p>}
    </section>
  );
}
