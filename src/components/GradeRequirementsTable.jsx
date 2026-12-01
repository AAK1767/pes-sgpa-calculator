import { useState } from 'react';
import { Check, X } from 'lucide-react';

const grades = [['E', 40], ['D', 50], ['C', 60], ['B', 70], ['A', 80], ['S', 90]];

export default function GradeRequirementsTable({ rows, className = '' }) {
  const [selected, setSelected] = useState('A');
  const columnClass = grade => selected === 'all' || selected === grade ? 'text-center' : 'hidden text-center md:table-cell';
  return (
    <div className={'space-y-3 ' + className}>
      <label className="flex items-center gap-3 text-sm md:hidden">Target grade
        <select className="input w-auto" value={selected} onChange={event => setSelected(event.target.value)}>
          {grades.map(([grade, cutoff]) => <option key={grade} value={grade}>{grade} ({cutoff})</option>)}
          <option value="all">All grades</option>
        </select>
      </label>
      <div className="overflow-x-auto">
      <table className={selected === 'all' ? 'table-clean min-w-[42rem] md:min-w-0' : 'table-clean'}>
        <thead>
          <tr>
            <th scope="col" className="sticky left-0 bg-surface md:static">Subject</th>
            {grades.map(([grade, cutoff]) => (
              <th key={grade} scope="col" className={columnClass(grade)}>
                {selected !== 'all' && <span className="md:hidden">ESA needed</span>}
                <span className={selected === 'all' ? '' : 'hidden md:inline'}>{grade} ({cutoff})</span>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((sub) => (
            <tr key={sub.id}>
              <td className="sticky left-0 max-w-[40vw] bg-surface md:static md:max-w-none">
                <div className="break-words font-medium" title={sub.name}>{sub.name}</div>
                <div className="text-xs text-ink-3">{sub.credits} credits &middot; ESA out of {sub.esaMax}</div>
              </td>

              {grades.map(([grade]) => {
                const req = sub.gradeRequirements.find((g) => g.grade === grade);
                const isa2MiniLine = req?.showIsa2Needed ? (
                  req.isa2Needed === null ? (
                    <div className="text-xs leading-none text-bad">ISA 2: not possible</div>
                  ) : (
                    <div className="num text-xs leading-none text-ink-3">ISA 2: {req.isa2Needed}/{req.isa2Max}</div>
                  )
                ) : null;
                return (
                  <td key={grade} className={columnClass(grade)}>
                    {!req?.possible ? (
                      <div className="space-y-1">
                        <X className="mx-auto h-4 w-4 text-bad" aria-label="Not possible" />
                        {isa2MiniLine}
                      </div>
                    ) : req.alreadyAchieved ? (
                      <div className="space-y-1">
                        <Check className="mx-auto h-4 w-4 text-good" aria-label="Already achieved" />
                        {isa2MiniLine}
                      </div>
                    ) : (
                      <div className="space-y-1">
                        <span className={`num font-semibold ${req.requiresRounding || req.hard ? 'text-warn' : 'text-ink'}`}>
                          {req.requiredEsa}
                          {req.requiresRounding && '*'}
                        </span>
                        {req.minimumEsa !== null && req.minimumEsa < req.requiredEsa && (
                          <div className="num text-xs text-ink-3">({req.minimumEsa})</div>
                        )}
                        {isa2MiniLine}
                      </div>
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      </div>

      <div className="flex flex-wrap gap-x-5 gap-y-1 border-t border-line pt-3 text-xs text-ink-3">
        <span className="flex items-center gap-1"><Check className="h-3.5 w-3.5 text-good" /> Already achieved</span>
        <span className="flex items-center gap-1"><X className="h-3.5 w-3.5 text-bad" /> Not possible</span>
        <span><span className="font-medium text-warn">Amber</span> = above 75, or needs rounding luck (*)</span>
        <span><span className="num">(xx)</span> best case with rounding</span>
      </div>
    </div>
  );
}
