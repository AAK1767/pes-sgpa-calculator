import { useState } from 'react';
import { GRADE_TABLE_KEY } from '../utils/backup';
import { shortCieName } from '../utils/resultsImport';

const assessmentLabels = { isa1: 'ISA 1', isa2: 'ISA 2', assignment: 'Assignment', lab: 'Lab' };

function MissingMarks({ subject, isa2, onOpenMark }) {
  if (isa2 && (subject.hasIsa2 === false || subject.isa2Entered)) return null;

  const missing = subject.missingInternals.filter(({ field }) => !isa2 || field !== 'isa2');
  const awaitingMarks = !isa2 && subject.awaitingInternals;

  return missing.length > 0 && (
    <div className="mt-1 text-xs text-ink-3">
      <span>Missing marks</span>
      <ul className="flex flex-wrap gap-x-3 gap-y-1">
        {missing.map(({ field, estimate, max }) => {
          const label = subject.customConfig?.labels?.[field] || assessmentLabels[field];
          const assumedMark = isa2 && field !== 'isa1' ? max : estimate;
          return (
            <li key={field} className="max-w-full break-words">
              <button type="button" aria-label={`Enter ${label} marks for ${subject.name}`}
                className="min-h-8 min-w-6 max-w-full break-words py-1 text-left text-accent underline underline-offset-2 md:min-h-6 md:py-0.5"
                onClick={() => onOpenMark(subject.id, field)}>
                {label}
              </button>
              {!awaitingMarks && (
                <span>{assumedMark === null ? ` (uses 0/${max})` : ` (est. ${assumedMark}/${max})`}</span>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function Unreachable() {
  return (
    <span className="text-sm text-bad">
      <span className="hidden md:inline">Unreachable</span>
      <span className="md:hidden"><span aria-hidden="true">×</span><span className="sr-only">Unreachable</span></span>
    </span>
  );
}

const grades = [['E', 40], ['D', 50], ['C', 60], ['B', 70], ['A', 80], ['S', 90]];
const assessments = ['ESA', 'ISA 2'];
const defaultSelection = { exam: 'ESA', esaGrade: 'A', isa2Grade: 'D' };

function loadSelection() {
  try {
    const saved = JSON.parse(localStorage.getItem(GRADE_TABLE_KEY));
    if (!saved) return defaultSelection;
    return {
      exam: assessments.includes(saved.exam) ? saved.exam : defaultSelection.exam,
      esaGrade: saved.esaGrade === 'all' || grades.some(([grade]) => grade === saved.esaGrade)
        ? saved.esaGrade : defaultSelection.esaGrade,
      isa2Grade: ['E', 'D', 'all'].includes(saved.isa2Grade) ? saved.isa2Grade : defaultSelection.isa2Grade,
    };
  } catch {
    return defaultSelection;
  }
}

export default function GradeRequirementsTable({ rows, onOpenMark, className = '' }) {
  const [selection, setSelection] = useState(loadSelection);
  const { exam } = selection;
  const isa2 = exam === 'ISA 2';
  const gradeField = isa2 ? 'isa2Grade' : 'esaGrade';
  const selected = selection[gradeField];

  const updateSelection = (next) => {
    setSelection(next);
    try {
      localStorage.setItem(GRADE_TABLE_KEY, JSON.stringify(next));
    } catch {
      // The table remains usable when browser storage is unavailable.
    }
  };
  const visibleGrades = isa2 ? grades.slice(0, 2) : grades;
  const showMobileMatrix = selected === 'all' && !isa2;
  const columnClass = grade => selected === 'all' || selected === grade ? 'text-center' : 'hidden text-center md:table-cell';
  return (
    <div className={'space-y-3 ' + className}>
      <div className="seg" role="group" aria-label="Assessment">
        {assessments.map(name => <button key={name} type="button" className="seg-item"
          aria-pressed={exam === name} onClick={() => updateSelection({ ...selection, exam: name })}>{name}</button>)}
      </div>
      {isa2 && <p className="text-xs text-ink-3">
        Shows the ISA 2 score needed for E or D before the ESA, using the estimated marks shown in each row.
      </p>}
      {!isa2 && rows.some((row) => row.missingInternals.length > 0 && !row.awaitingInternals) && <p className="text-xs text-ink-3">
        Estimated ESA targets use the assumed marks shown for each subject.
      </p>}
      <label className="flex items-center gap-3 text-sm md:hidden">Target grade
        <select className="input w-auto" value={selected} onChange={event => updateSelection({ ...selection, [gradeField]: event.target.value })}>
          {visibleGrades.map(([grade, cutoff]) => <option key={grade} value={grade}>{grade} ({cutoff})</option>)}
          <option value="all">All grades</option>
        </select>
      </label>
      <div className="relative w-full overflow-x-auto">
      <table className={showMobileMatrix ? 'table-clean max-md:w-[160%] max-md:table-fixed' : 'table-clean'}>
        <thead>
          <tr>
            <th scope="col" className={`sticky left-0 bg-surface md:static ${showMobileMatrix ? 'max-md:w-1/4' : ''}`}>Subject</th>
            {visibleGrades.map(([grade, cutoff]) => (
              <th key={grade} scope="col" className={`${columnClass(grade)} !text-center ${showMobileMatrix ? 'max-md:!px-1' : ''}`}>
                {selected !== 'all' && <span className="md:hidden">{exam} needed</span>}
                <span className={selected === 'all' ? '' : 'hidden md:inline'}>{grade} ({cutoff})</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((sub) => {
            const shortName = shortCieName(sub.name);
            return (
              <tr key={sub.id}>
                <td className="sticky left-0 max-w-[40vw] bg-surface md:static md:max-w-none">
                  <div className="break-words font-medium" title={sub.name}>
                    <span className={shortName ? 'max-md:sr-only' : undefined}>{sub.name}</span>
                    {shortName && <span aria-hidden="true" className="md:hidden">{shortName}</span>}
                  </div>
                  <div className="text-xs text-ink-3">{sub.credits} credits &middot; {isa2 && sub.hasIsa2 === false ? 'No ISA 2' : exam + ' out of ' + (isa2 ? sub.isa2Max : sub.esaMax)}</div>
                  <MissingMarks subject={sub} isa2={isa2} onOpenMark={onOpenMark} />
                </td>

                {visibleGrades.map(([grade]) => {
                  const req = sub.gradeRequirements.find((g) => g.grade === grade);
                  return (
                    <td key={grade} className={`${columnClass(grade)} ${showMobileMatrix ? 'max-md:!px-1' : ''}`}>
                      <div className="space-y-1">
                        {!req ? <span className="text-xs text-ink-3">
                          <span className="hidden md:inline">Grade unavailable</span>
                          <span className="md:hidden" aria-label="Grade unavailable">N/A</span>
                        </span>
                          : isa2 ? (
                            <span className="num text-sm">
                              {sub.hasIsa2 === false ? 'N/A' : sub.isa2Entered ? 'Entered' : req.isa2Needed ?? <Unreachable />}
                            </span>
                          )
                          : sub.awaitingInternals ? <span className="text-xs text-ink-3">Awaiting marks</span>
                          : !req.possible ? <Unreachable />
                          : req.alreadyAchieved ? <span className="text-sm text-good">0</span>
                          : <>
                          <span className={`num font-semibold ${req.requiresRounding || req.hard ? 'text-warn' : 'text-ink'}`}>
                            {req.requiredEsa}
                            {req.requiresRounding && '*'}
                          </span>
                          {req.minimumEsa !== null && req.minimumEsa < req.requiredEsa && (
                            <div className="num text-xs text-ink-3">({req.minimumEsa})</div>
                          )}
                          </>}
                      </div>
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>

      <p className={isa2 ? "text-xs text-ink-3 md:hidden" : "text-xs text-ink-3"}>
        <span className="md:hidden">× means the grade is unreachable.{!isa2 && ' '}</span>
        {!isa2 && 'Parentheses show the minimum with rounding.'}
      </p>
    </div>
  );
}
