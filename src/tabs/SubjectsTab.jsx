import React from 'react';
import { markMaximum } from '../utils/calculations';
import SubjectGradeExplorer from '../components/SubjectGradeExplorer';
import SavedExamPlans from '../components/SavedExamPlans';
import {
  Settings, ChevronDown, Undo2, Redo2,
  Download, Upload, Eraser, Plus,
  Trash2, RotateCcw, Target, Activity, Zap, AlertTriangle,
  LogIn, Calculator, ArrowRight, FolderOpen,
} from 'lucide-react';

const isFilled = (v) => v !== '' && v !== undefined && v !== null && !Number.isNaN(parseFloat(v));

const darkInkGradeFills = new Set([
  'bg-grade-s', 'bg-grade-a', 'bg-grade-b', 'bg-grade-c', 'bg-grade-d',
  'bg-green-500', 'bg-blue-500', 'bg-indigo-500', 'bg-yellow-500', 'bg-orange-500', 'bg-red-400',
]);

function gradeFill(background, fallback = 'bg-raised text-ink') {
  if (darkInkGradeFills.has(background)) return `${background} text-black`;
  if (background === 'bg-grade-e' || background === 'bg-grade-f') return `${background} text-grade-low-ink`;
  if (background === 'bg-red-600') return 'bg-red-600 text-white';
  return fallback;
}

const formatIsaValue = (value) => {
  if (!Number.isFinite(value)) return '0';
  const trimmed = value.toFixed(3).replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1');
  return trimmed === '' ? '0' : trimmed;
};

function Chevron() {
  return <ChevronDown className="chev" />;
}

// Stacked bar showing how many subjects landed on each grade.
function GradeStrip({ gradeDistribution, GradeMap, count }) {
  return (
    <div className="flex h-8 gap-0.5 overflow-hidden rounded-md">
      {Object.entries(gradeDistribution).map(([grade, n]) => {
        if (n === 0) return null;
        const gradeInfo = GradeMap.find((g) => g.grade === grade);
        return (
          <div
            key={grade}
            className={`flex items-center justify-center text-xs font-semibold ${gradeFill(gradeInfo?.bg)}`}
            style={{ width: `${(n / count) * 100}%` }}
            title={`${grade}: ${n} subject(s)`}
          >
            {grade} &middot; {n}
          </div>
        );
      })}
    </div>
  );
}

function SemesterSummary({ sgpa, targetSgpa, totalCredits, gradeDistribution, GradeMap, count, startedCount, semesterName, sgpaRange }) {
  const complete = Object.values(gradeDistribution).reduce((sum, n) => sum + n, 0);
  const partial = startedCount > 0 && complete < count;
  return (
    <section className="semester-summary" aria-label="Semester overview">
      <div>
        <div className="text-sm font-medium text-ink-2">{partial ? 'Possible semester SGPA' : 'Semester SGPA'}</div>
        <div className="num my-1 text-4xl font-semibold tracking-tight sm:text-5xl">{partial ? sgpaRange.min + '–' + sgpaRange.max : startedCount ? sgpa : '—'}</div>
        <div className="text-xs text-ink-2">{partial ? 'Range across the assessments still to come' : startedCount ? 'All assessment marks entered' : 'Enter your first mark to start'}</div>
      </div>
      <div className="min-w-0">
        <div className="flex flex-wrap justify-between gap-2 text-sm"><strong>{semesterName === 'Custom/Other' ? 'Custom semester' : semesterName}</strong><span className="num text-ink-2">{totalCredits} credits</span></div>
        <div className="semester-progress" aria-label={complete + ' of ' + count + ' subjects complete'}>
          {Array.from({ length: count }, (_, i) => <span key={i} className={i < complete ? 'bg-accent' : i < startedCount ? 'bg-accent/45' : 'bg-line'} />)}
        </div>
        <div className="flex flex-wrap justify-between gap-1 text-xs text-ink-2"><span>{startedCount} of {count} subjects started · {complete} complete</span><span>Target {targetSgpa || '—'}</span></div>
        {complete > 0 && <div className="mt-2"><GradeStrip gradeDistribution={gradeDistribution} GradeMap={GradeMap} count={complete} /></div>}
      </div>
    </section>
  );
}

// One mark entry: "score / max" with the component name and its weight.
function MarkField({ scoreId, label, weight, scoreValue, maxValue, scoreMax, onScore, onMax, emphasised, wide }) {
  return (
    <div className={`rounded-md border bg-canvas/60 p-2 sm:p-3 ${wide ? 'col-span-2 sm:col-span-1' : ''} ${emphasised ? 'border-accent/40' : 'border-line'}`}>
      <div className="mb-1 flex items-baseline justify-between gap-1.5 sm:mb-1.5">
        <span className={`truncate text-sm font-medium ${emphasised ? 'text-accent' : 'text-ink'}`} title={label}>{label}</span>
        <span className="num shrink-0 text-xs text-ink-3">{weight}%</span>
      </div>
      <div className="flex items-center gap-1">
        <input
          id={scoreId}
          type="number"
          inputMode="decimal"
          min="0"
          max={scoreMax}
          step="0.5"
          value={scoreValue}
          onChange={onScore}
          placeholder="Marks"
          aria-label={`${label} marks scored`}
          className="input num min-w-0 px-1 text-center font-semibold"
        />
        <span className="text-ink-3" aria-hidden="true">/</span>
        <input
          type="number"
          inputMode="decimal"
          value={maxValue}
          onChange={onMax}
          aria-label={`${label} maximum marks`}
          className="input num w-12 shrink-0 px-1 text-center text-ink-2 sm:w-14"
        />
      </div>
    </div>
  );
}

function Row({ label, value, strong, tone }) {
  return (
    <div className="flex justify-between gap-3">
      <span className={strong ? 'text-ink' : 'text-ink-2'}>{label}</span>
      <span className={`num font-medium ${tone === 'good' ? 'text-good' : 'text-ink'}`}>{value}</span>
    </div>
  );
}

export default function SubjectsTab({
  subjects,
  marks,
  expandedSubject,
  marksOnlySubject,
  setExpandedSubject,
  undoStack,
  redoStack,
  undo,
  redo,
  exportData,
  importData,
  clearAll,
  loadPreset,
  SemesterPresets,
  GradeMap,
  GradingSchemes,
  totalCredits,
  gradeDistribution,
  semesterName, startedCount, sgpaRange, view, setView,
  getRequiredESAForGrade,
  getSubjectMetrics,
  getGradeInfo,
  getFinalIsaSummary,
  handleMarkChange,
  applySeWeights,
  handleSubjectChange,
  handleWeightChange,
  toggleComponent,
  removeSubject,
  addNewSubject,
  setActiveTab,
  showTemplateBuilder,
  setShowTemplateBuilder,
  manualGrades,
  setManualGrades,
  customTemplate,
  setCustomTemplate,
  addComponentToTemplate,
  removeComponentFromTemplate,
  updateTemplateComponent,
  updateCustomGrade,
  addCustomGrade,
  removeCustomGrade,
  applyCustomTemplate,
  applyGradingSchemeToAll,
  pesuProfile,
  layout = 'classic',
  sgpa = 0,
  targetSgpa = 0,
  setTargetSgpa,
}) {
  const isLoggedIn = !!pesuProfile;
  const isCards = layout === 'cards';
  const [quickMode, setQuickMode] = React.useState('grades');
  const [presetGroup, setPresetGroup] = React.useState('Cycles');
  const [presetSearch, setPresetSearch] = React.useState('');

  const handlePesuImport = () => {
    if (!isLoggedIn) {
      setActiveTab('pesu');
    } else {
      // First ensure user is on the PESU tab
      setActiveTab('pesu');
      // Delay to allow DOM update of tab transition
      setTimeout(() => {
        const section = document.getElementById('academic-data-section');
        if (section) {
          section.scrollIntoView({ behavior: 'smooth' });
        }
      }, 100);
    }
  };

  const planRows = (view === 'plans' ? subjects : []).map(sub => {
    const scheme = sub.customGradeMap || GradeMap;
    const highest = scheme.reduce((best, grade) => grade.gp > best.gp ? grade : best, scheme[0]);
    const selected = manualGrades[sub.id] ?? highest?.grade;
    const grade = scheme.find(g => g.grade === selected);
    const entry = marks[sub.id] || {};
    const max = markMaximum(sub, entry, 'esa');
    let requirement = 'Excluded';
    if (grade) {
      if (isFilled(entry.esa)) {
        requirement = entry.esa + '/' + max + ' entered';
      } else if (!['isa1', 'isa2', 'assignment', 'lab'].some(field => isFilled(entry[field]))) {
        requirement = 'Awaiting internals';
      } else {
        const { safe } = getRequiredESAForGrade(sub, grade.min, true, { useMomentumInternals: true });
        requirement = safe == null ? 'Out of reach' : safe + '/' + max + ' ESA';
      }
    }
    return { id: sub.id, name: sub.name, grade: grade?.grade || '', credits: Number(sub.credits), gp: grade?.gp, requirement };
  });
  const planCredits = planRows.reduce((sum, row) => sum + (row.grade ? row.credits : 0), 0);
  const planPoints = planRows.reduce((sum, row) => sum + (row.gp ?? 0) * row.credits, 0);
  const hypotheticalSgpa = (planCredits ? planPoints / planCredits : 0).toFixed(2);

  const enabledWeightTotal = customTemplate.components.filter((c) => c.enabled).reduce((sum, c) => sum + c.weight, 0);

  // Exam plan draft helpers
  const estimatorGrades = GradeMap.filter((g) => g.gp > 0).map((g) => g.grade);
  const setAllEstimatorGrades = (grade) => {
    const next = {};
    subjects.forEach((sub) => {
      const scheme = sub.customGradeMap || GradeMap;
      if (scheme.some((g) => g.grade === grade)) next[sub.id] = grade;
    });
    setManualGrades((prev) => ({ ...prev, ...next }));
  };
  const useCurrentEstimatorGrades = () => {
    const next = {};
    subjects.forEach((sub) => {
      const { finalScore } = getSubjectMetrics(sub);
      next[sub.id] = getGradeInfo(finalScore, sub).grade;
    });
    setManualGrades(next);
  };
  const estimated = parseFloat(hypotheticalSgpa) || 0;
  const currentSgpaNum = parseFloat(sgpa) || 0;
  const targetSgpaNum = parseFloat(targetSgpa) || 0;
  const formatDelta = (d) => `${d >= 0 ? '+' : ''}${d.toFixed(2)}`;

  return (
    <div className="space-y-4">
      <SemesterSummary sgpa={sgpa} targetSgpa={targetSgpa} totalCredits={totalCredits} gradeDistribution={gradeDistribution}
        GradeMap={GradeMap} count={subjects.length} startedCount={startedCount} semesterName={semesterName} sgpaRange={sgpaRange} />
      <div className="view-switch" role="group" aria-label="Subject workspace">
        <button type="button" aria-pressed={view === 'marks'} onClick={() => setView('marks')}>Enter marks</button>
        <button type="button" aria-pressed={view === 'plans'} onClick={() => setView('plans')}><Calculator className="h-4 w-4" />Quick SGPA calculator</button>
      </div>
      {view === 'marks' && <>
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-2">
        <details className="group relative" id="subject-preset-select">
          <summary className="btn btn-secondary cursor-pointer">
            Load a preset
            <ChevronDown className="h-4 w-4 text-ink-3 transition-transform group-open:rotate-180" />
          </summary>

          <div className="absolute left-0 top-full z-40 mt-2 w-[min(22rem,calc(100vw-2rem))] rounded-lg border border-line bg-surface p-3 shadow-xl shadow-black/40">
            <input
              type="search"
              value={presetSearch}
              onChange={(e) => setPresetSearch(e.target.value)}
              placeholder="Search presets"
              aria-label="Search presets"
              className="input mb-3"
            />

            <div className="mb-3 flex flex-wrap gap-1" role="tablist" aria-label="Preset groups">
              {['Cycles', 'CSE', 'AIML', 'ECE', 'All'].map((group) => (
                <button
                  key={group}
                  type="button"
                  role="tab"
                  aria-selected={presetGroup === group}
                  onClick={() => setPresetGroup(group)}
                  className={`rounded-md px-2.5 py-1.5 text-xs font-medium transition-colors ${presetGroup === group
                    ? 'bg-accent text-accent-ink'
                    : 'text-ink-2 hover:bg-raised hover:text-ink'
                  }`}
                >
                  {group}
                </button>
              ))}
            </div>

            <div className="grid max-h-56 grid-cols-1 gap-1 overflow-y-auto sm:grid-cols-2">
              {Object.keys(SemesterPresets)
                .filter((key) => {
                  if (presetSearch && !key.toLowerCase().includes(presetSearch.toLowerCase())) return false;
                  if (presetGroup === 'All') return true;
                  if (presetGroup === 'Cycles') return key.includes('Cycle');
                  return key.startsWith(`${presetGroup} `);
                })
                .map((key) => (
                  <button
                    key={key}
                    type="button"
                    onClick={(event) => {
                      loadPreset(key);
                      setPresetSearch('');
                      event.currentTarget.closest('details')?.removeAttribute('open');
                    }}
                    className="rounded-md px-2.5 py-2 text-left text-sm text-ink transition-colors hover:bg-raised"
                  >
                    {key}
                  </button>
                ))}
            </div>
          </div>
        </details>

        <button type="button" onClick={handlePesuImport} className="btn btn-ghost btn-sm shrink-0 text-ink-2" title="Optional: fill in subjects from your PESU Academy account">
          <LogIn className="h-3.5 w-3.5" />
          {isLoggedIn ? 'Import from PESU' : 'PESU sign-in'}
        </button>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          <button type="button" onClick={undo} disabled={undoStack.length === 0} className="btn btn-secondary" aria-label="Undo" title="Undo (Ctrl+Z)">
            <Undo2 className="h-4 w-4" /> <span className="hidden sm:inline">Undo</span>
          </button>
          <button type="button" onClick={redo} disabled={redoStack.length === 0} className="btn btn-secondary" aria-label="Redo" title="Redo (Ctrl+Y)">
            <Redo2 className="h-4 w-4" /> <span className="hidden sm:inline">Redo</span>
          </button>
          <details className="group relative">
            <summary className="btn btn-secondary cursor-pointer">
              Backup &amp; reset
              <ChevronDown className="h-4 w-4 text-ink-3 transition-transform group-open:rotate-180" />
            </summary>
            <div className="absolute right-0 top-full z-40 mt-2 w-56 rounded-lg border border-line bg-surface p-1.5 shadow-lg">
              <button type="button" onClick={exportData} className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm text-ink hover:bg-raised" title="Ctrl+S">
                <Download className="h-4 w-4 text-ink-3" /> Export backup file
              </button>
              <label className="flex w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-2 text-sm text-ink hover:bg-raised">
                <Upload className="h-4 w-4 text-ink-3" /> Import backup file
                <input type="file" accept=".json" onChange={importData} className="hidden" aria-label="Import backup file" />
              </label>
              <button type="button" onClick={clearAll} className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm text-bad hover:bg-bad/10">
                <Eraser className="h-4 w-4" /> Clear all subjects
              </button>
            </div>
          </details>
        </div>
      </div>

      {/* Subjects list */}
      <div>
        <h2 className="sr-only">Subjects</h2>
        <p className="mb-2 text-sm text-ink-3">
          {isCards ? 'Type your marks straight into each subject. Open Details for rounding and subject settings.' : 'Select a subject to enter or edit its marks.'}
        </p>
        <div className={isCards ? 'grid grid-cols-1 items-start gap-2.5 lg:grid-cols-2' : 'space-y-2.5'}>
          {subjects.map((subject) => {
            const m = marks[subject.id] || {};
            const { finalScore, rawScore, totalWeight, unroundedScore, cieScaled, cieRounded, esaScaled, esaRounded, labScaled, labRounded } = getSubjectMetrics(subject);
            const gradeInfo = getGradeInfo(finalScore, subject);
            const finalIsa = getFinalIsaSummary(subject);
            const labels = subject.customConfig?.labels;
            const weights = subject.customConfig?.weights;
            const isa1Label = labels?.isa1 || 'ISA 1';
            const isa2Label = labels?.isa2 || 'ISA 2';
            const assignmentLabel = labels?.assignment || 'Assignment';
            const isa1Display = formatIsaValue(finalIsa.isa1);
            const isa2Display = formatIsaValue(finalIsa.isa2);
            const assignmentDisplay = formatIsaValue(finalIsa.assignment);
            const isaTotalDisplay = cieRounded.toString();
            const isaMaxDisplay = formatIsaValue(finalIsa.max);
            const isExpanded = expandedSubject === subject.id;
            const showMarks = isCards || isExpanded || marksOnlySubject === subject.id;
            const hasLabComponent = subject.hasLab || ((weights?.lab ?? 0) > 0);
            const hasAssignmentComponent = subject.hasAssignment || (weights?.assignment > 0);
            const showTotalWeight = hasLabComponent && totalWeight > 100;
            const totalWeightLabel = Number.isInteger(totalWeight) ? totalWeight : totalWeight.toFixed(1);
            const rawScoreLabel = rawScore.toFixed(2).replace(/\.0+$/, '').replace(/(\.\d*?)0+$/, '$1');

            // Mark entry slots, driven by data so each component renders the same way.
            const slots = [
              {
                key: 'isa1', show: subject.hasIsa1 !== false, label: isa1Label,
                weight: subject.customConfig ? weights.isa1 : subject.isaWeight,
                max: markMaximum(subject, m, 'isa1'),
              },
              {
                key: 'isa2', show: subject.hasIsa2 !== false, label: isa2Label,
                weight: subject.customConfig ? weights.isa2 : subject.isaWeight,
                max: markMaximum(subject, m, 'isa2'),
              },
              {
                key: 'assignment', show: hasAssignmentComponent, label: assignmentLabel,
                weight: subject.customConfig ? weights.assignment : subject.assignmentWeight,
                max: markMaximum(subject, m, 'assignment'),
              },
              {
                key: 'lab', show: subject.hasLab || (weights?.lab > 0), label: labels?.lab || 'Lab',
                weight: subject.customConfig ? weights.lab : subject.labWeight,
                max: markMaximum(subject, m, 'lab'),
              },
              {
                key: 'esa', show: true, label: labels?.esa || 'ESA', emphasised: true,
                weight: subject.customConfig ? weights.esa : subject.esaWeight,
                max: markMaximum(subject, m, 'esa'),
              },
            ].filter((s) => s.show);
            const weightFields = subject.customConfig ? slots : slots
              .filter(slot => slot.key !== 'isa2')
              .map(slot => slot.key === 'isa1' ? { ...slot, label: 'Each ISA' } : slot);
            const enteredCount = slots.filter((s) => isFilled(m[s.key])).length;
            const complete = enteredCount === slots.length;
            const scoreDisplay = (
              <>
                <span className={`num block whitespace-nowrap text-2xl font-semibold leading-none ${complete ? 'text-ink' : 'text-ink-2'}`}>
                  {enteredCount ? <>{finalScore}<span className="text-xs font-normal text-ink-3">/100</span></> : '—'}
                </span>
                {showTotalWeight && <span className="num mt-1 block text-xs text-ink-3">Raw: {enteredCount ? rawScoreLabel : '—'}/{totalWeightLabel}</span>}
              </>
            );
            const gradeBadge = enteredCount > 0 ? (
              <span className="flex flex-col items-center" title={complete ? 'Final grade' : 'Grade from entered marks only'}>
                <span className={`flex h-10 w-10 items-center justify-center rounded-md text-lg font-semibold ${gradeFill(gradeInfo.bg)}`}>
                  {gradeInfo.grade}
                </span>
                {!complete && <span className="mt-0.5 text-xs text-ink-3">So far</span>}
              </span>
            ) : null;

            return (
              <div
                key={subject.id}
                data-subject-card
                className={`panel overflow-hidden transition-colors ${isExpanded ? 'border-line-strong' : 'hover:border-line-strong'} ${isCards && isExpanded ? 'lg:col-span-2' : ''}`}
              >
                {/* Cards layout header: name, score and a progress bar. Marks are always visible below. */}
                {isCards && (
                  <div className="p-3 md:p-4">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <h3 className="break-words text-[15px] font-semibold text-ink md:truncate md:text-base" title={subject.name}>{subject.name}</h3>
                        <div className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-3">
                          <span>{subject.credits} credits</span>
                          <span aria-hidden="true">&middot;</span>
                          <span>{enteredCount === 0 ? 'No marks yet' : `${enteredCount} of ${slots.length} entered`}</span>
                          {totalWeight > 100 && <span className="chip">Scaled from {totalWeight}%</span>}
                        </div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2.5">
                        <div className="text-right">
                          {scoreDisplay}
                        </div>
                        {gradeBadge}
                      </div>
                    </div>
                    <div
                      className="mt-2.5 h-1.5 overflow-hidden rounded-full bg-raised"
                      role="img"
                      aria-label={`Score ${finalScore} out of 100`}
                    >
                      <div className={`h-full rounded-full ${enteredCount ? gradeInfo.bg : 'bg-raised !text-ink-3'}`} style={{ width: `${Math.min(100, Math.max(0, Number(finalScore) || 0))}%` }} />
                    </div>
                  </div>
                )}

                {/* Subject header */}
                <h3 className={isCards ? 'hidden' : ''}>
                  <button
                    type="button"
                    className="flex w-full items-center justify-between gap-3 p-3 text-left focus-visible:-outline-offset-2 md:p-4"
                    onClick={() => setExpandedSubject(showMarks ? null : subject.id)}
                    aria-expanded={showMarks}
                  >
                    <span className="min-w-0 flex-1">
                      <span className="block break-words text-[15px] font-semibold text-ink md:truncate md:text-base">{subject.name}</span>
                      <span className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-3">
                        <span>{subject.credits} credits</span>
                        <span aria-hidden="true">&middot;</span>
                        <span>{enteredCount === 0 ? 'No marks yet' : `${enteredCount} of ${slots.length} marks entered`}</span>
                        {totalWeight > 100 && <span className="chip">Scaled from {totalWeight}%</span>}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-3">
                      <span className="text-right">{scoreDisplay}</span>
                      {gradeBadge}
                      <ChevronDown className={`h-5 w-5 text-ink-3 transition-transform ${showMarks ? 'rotate-180' : ''}`} />
                    </span>
                  </button>
                </h3>

                {subject.showSeUpdate && (
                  <div className="notice notice-info mx-3 mb-3 flex items-start gap-2 md:mx-4">
                    <p className="flex-1">
                      <strong className="text-ink">SE now uses 60/40.</strong> Thanks for flagging this!
                      Each ISA counts for 10 marks, the assignment for 40 and the ESA for 40.
                      We kept your entered marks.
                    </p>
                    <button type="button" className="btn btn-ghost btn-sm" onClick={() => handleSubjectChange(subject.id, 'showSeUpdate', false)}>
                      Got it
                    </button>
                  </div>
                )}

                {/* Expanded content */}
                {showMarks && (
                  <div className="space-y-4 border-t border-line p-3 md:p-4">
                    {/* Mark inputs */}
                    <div className={isCards
                      ? 'grid grid-cols-2 gap-2 sm:grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))] sm:gap-2.5'
                      : 'grid grid-cols-2 gap-2 sm:grid-cols-2 sm:gap-2.5 lg:grid-cols-3'}
                    >
                      {slots.map((slot, slotIdx) => (
                        <MarkField
                          key={slot.key}
                          scoreId={`subject-mark-${subject.id}-${slot.key}`}
                          wide={slots.length % 2 === 1 && slotIdx === slots.length - 1}
                          label={slot.label}
                          weight={slot.weight}
                          emphasised={slot.emphasised}
                          scoreValue={marks[subject.id]?.[slot.key] ?? ''}
                          maxValue={m[slot.key + 'Max'] ?? slot.max}
                          scoreMax={slot.max}
                          onScore={(e) => handleMarkChange(subject.id, slot.key, e.target.value)}
                          onMax={(e) => handleMarkChange(subject.id, `${slot.key}Max`, e.target.value)}
                        />
                      ))}
                    </div>

                    {isCards && (
                      <button
                        type="button"
                        onClick={() => setExpandedSubject(isExpanded ? null : subject.id)}
                        aria-expanded={isExpanded}
                        className="-mt-1.5 flex w-full items-center justify-between gap-3 rounded-md px-1 py-1.5 text-left text-sm text-ink-2 transition-colors hover:bg-raised hover:text-ink"
                      >
                        <span>Final ISA <span className="num font-medium text-ink">{isaTotalDisplay}/{isaMaxDisplay}</span></span>
                        <span className="flex items-center gap-1 text-xs">
                          {isExpanded ? 'Hide details' : 'Details & edit'}
                          <ChevronDown className={`h-4 w-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                        </span>
                      </button>
                    )}

                    {isExpanded && (
                    <>
                    {/* Result summary */}
                    <div className="inset space-y-3 p-3 text-sm">
                      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
                        <span className="font-medium text-ink">Final ISA (out of {isaMaxDisplay})</span>
                        <span className="num font-medium text-good">
                          {isaTotalDisplay}/{isaMaxDisplay}
                          <span className="ml-1 font-normal text-ink-3">(unrounded {formatIsaValue(finalIsa.total)})</span>
                        </span>
                      </div>
                      <div className="flex flex-wrap gap-x-4 gap-y-1 text-ink-2">
                        <span>{isa1Label}: <span className="num text-ink">{isa1Display}</span></span>
                        <span>{isa2Label} (reduced): <span className="num text-ink">{isa2Display}</span></span>
                        <span>{assignmentLabel}: <span className="num text-ink">{assignmentDisplay}</span></span>
                      </div>
                      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-t border-line pt-3">
                        <span className="text-ink-2">Total before rounding</span>
                        <span className="num text-ink-2">
                          {totalWeight !== 100 ? (
                            <>
                              ({formatIsaValue(cieScaled)} + {formatIsaValue(esaScaled)}{hasLabComponent ? <> + {formatIsaValue(labScaled)}</> : ''}) / {totalWeight} &times; 100 ={' '}
                            </>
                          ) : (
                            <>{formatIsaValue(cieScaled)} + {formatIsaValue(esaScaled)}{hasLabComponent ? <> + {formatIsaValue(labScaled)}</> : ''} = </>
                          )}
                          <span className="font-semibold text-good">{unroundedScore.toFixed(2)}</span>
                        </span>
                      </div>
                    </div>

                    {/* Detailed rounding breakdown */}
                    <details className="disclosure">
                      <summary>
                        <span>Show rounding breakdown</span>
                        <Chevron />
                      </summary>
                      <div className="inset mt-3 space-y-4 p-4 text-sm">
                        <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
                          <div className="space-y-1.5">
                            <h4 className="font-medium text-ink">Internals (ISA)</h4>
                            <Row label={`${isa1Label}`} value={isa1Display} />
                            <Row label={`${isa2Label} (reduced)`} value={isa2Display} />
                            {hasAssignmentComponent && <Row label={assignmentLabel} value={assignmentDisplay} />}
                            <div className="border-t border-line pt-1.5">
                              <Row label="ISA total (unrounded)" value={`${formatIsaValue(cieScaled)} / ${isaMaxDisplay}`} />
                              <Row label="ISA rounded up" value={`${cieRounded} / ${isaMaxDisplay}`} tone="good" />
                            </div>
                          </div>

                          <div className="space-y-1.5">
                            <h4 className="font-medium text-ink">ESA and lab</h4>
                            <Row label="ESA raw score" value={m.esa !== '' && m.esa !== undefined ? `${m.esa} / ${m.esaMax || subject.esaMax || 100}` : '-'} />
                            <Row label="ESA (unrounded)" value={`${formatIsaValue(esaScaled)} / ${subject.esaWeight}`} />
                            <Row label="ESA rounded up" value={`${esaRounded} / ${subject.esaWeight}`} tone="good" />
                            {hasLabComponent && (
                              <div className="space-y-1.5 border-t border-line pt-1.5">
                                <Row label="Lab raw score" value={m.lab !== '' && m.lab !== undefined ? `${m.lab} / ${m.labMax || 20}` : '-'} />
                                <Row label="Lab (unrounded)" value={`${formatIsaValue(labScaled)} / ${subject.labWeight || 20}`} />
                                <Row label="Lab rounded up" value={`${labRounded} / ${subject.labWeight || 20}`} tone="good" />
                              </div>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-col justify-between gap-3 border-t border-line pt-4 sm:flex-row">
                          <div>
                            <div className="text-ink-2">Total before rounding: <span className="num font-semibold text-ink">{unroundedScore.toFixed(2)}</span></div>
                            <div className="text-xs text-ink-3">Sum of the raw components, scaled to 100</div>
                          </div>
                          <div className="sm:text-right">
                            <div className="text-ink-2">Final score: <span className="num rounded border border-good/30 bg-good/10 px-2 py-0.5 font-semibold text-good">{finalScore}</span></div>
                            <div className="text-xs text-ink-3">Ceil(ISA) + Ceil(Lab) + Ceil(ESA), scaled</div>
                          </div>
                        </div>
                      </div>
                    </details>

                    {/* Edit subject */}
                    <details className="disclosure border-t border-line pt-4">
                      <summary>
                        <span className="flex items-center gap-2"><Settings className="h-4 w-4" /> Edit subject details</span>
                        <Chevron />
                      </summary>
                      <div className="mt-4 grid grid-cols-1 gap-5 md:grid-cols-2">
                        <div className="space-y-3">
                          <div>
                            <label className="label" htmlFor={`name-${subject.id}`}>Name</label>
                            <input
                              id={`name-${subject.id}`}
                              type="text"
                              value={subject.name}
                              onChange={(e) => handleSubjectChange(subject.id, 'name', e.target.value)}
                              className="input"
                            />
                          </div>
                          <div>
                            <label className="label" htmlFor={`credits-${subject.id}`}>Credits</label>
                            <input
                              id={`credits-${subject.id}`}
                              type="number"
                              value={subject.credits}
                              onChange={(e) => handleSubjectChange(subject.id, 'credits', parseFloat(e.target.value) || 0)}
                              className="input"
                            />
                          </div>
                          <div className="flex flex-wrap gap-5 pt-1">
                            <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
                              <input type="checkbox" checked={subject.hasAssignment} onChange={() => toggleComponent(subject.id, 'assignment')} />
                              Has assignment
                            </label>
                            <label className="flex cursor-pointer items-center gap-2 text-sm text-ink">
                              <input type="checkbox" checked={subject.hasLab} onChange={() => toggleComponent(subject.id, 'lab')} />
                              Has lab
                            </label>
                          </div>
                        </div>

                        <div className="space-y-4">
                          <div>
                            <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                              <span className="label">Final ISA {isaMaxDisplay} &middot; ESA {subject.esaWeight}</span>
                              <button type="button" className="btn btn-secondary btn-sm" onClick={() => applySeWeights(subject.id)}>
                                Use SE weights (60/40){hasLabComponent ? ' and disable lab' : ''}
                              </button>
                            </div>
                            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                              {weightFields.map(({ key, label, weight }) => (
                                <label key={key} className="min-w-0 text-xs text-ink-3">
                                  <span className="mb-1 block break-words">{label}</span>
                                  <input
                                    type="number" min="0" step="any" value={weight}
                                    onChange={e => handleWeightChange(subject.id, key, Math.max(0, Number(e.target.value) || 0))}
                                    className="input num"
                                  />
                                </label>
                              ))}
                            </div>
                          </div>

                          {/* Grade cutoff editor */}
                          <details className="disclosure">
                            <summary>
                              <span className="flex items-center gap-2"><Target className="h-4 w-4" /> Adjust grade cutoffs (curve)</span>
                              <Chevron />
                            </summary>
                            <div className="notice notice-info mt-3 space-y-3">
                              <p className="text-xs">If the paper was hard and the cutoffs were lowered, set them here.</p>
                              <div className="grid grid-cols-3 gap-2 sm:grid-cols-6">
                                {(subject.customGradeMap || GradeMap).filter((g) => g.gp > 0).map((g, idx) => (
                                  <div key={g.grade} className="flex flex-col">
                                    <label className={`mb-1 text-center text-xs font-semibold ${g.color || 'text-ink-3'}`} htmlFor={`cut-${subject.id}-${g.grade}`}>
                                      {g.grade} (&ge;)
                                    </label>
                                    <input
                                      id={`cut-${subject.id}-${g.grade}`}
                                      type="number"
                                      value={g.min}
                                      className="input num px-1 text-center"
                                      onChange={(e) => {
                                        const val = parseFloat(e.target.value);
                                        if (isNaN(val)) return;

                                        const currentMap = subject.customGradeMap
                                          ? JSON.parse(JSON.stringify(subject.customGradeMap))
                                          : JSON.parse(JSON.stringify(GradeMap));

                                        currentMap[idx].min = val;

                                        handleSubjectChange(subject.id, 'customGradeMap', currentMap);
                                      }}
                                    />
                                  </div>
                                ))}
                              </div>
                              {subject.customGradeMap && (
                                <button
                                  type="button"
                                  onClick={() => handleSubjectChange(subject.id, 'customGradeMap', null)}
                                  className="flex items-center gap-1.5 text-xs text-ink-2 underline underline-offset-2 hover:text-ink"
                                >
                                  <RotateCcw className="h-3 w-3" /> Reset to standard cutoffs
                                </button>
                              )}
                            </div>
                          </details>

                          <button type="button" onClick={() => removeSubject(subject.id)} className="btn btn-danger w-full">
                            <Trash2 className="h-4 w-4" /> Remove subject
                          </button>
                        </div>
                      </div>
                    </details>
                    </>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <button
          type="button"
          onClick={addNewSubject}
          className="mt-2.5 flex w-full items-center justify-center gap-2 rounded-lg border border-dashed border-line-strong py-3 text-sm font-medium text-ink-2 transition-colors hover:border-accent hover:text-accent"
        >
          <Plus className="h-4 w-4" /> Add a subject
        </button>
      </div>

      {/* Next steps */}
      <div className="flex flex-col items-stretch justify-between gap-3 rounded-lg border border-line bg-surface px-4 py-3 sm:flex-row sm:items-center">
        <span className="text-sm text-ink-2">Done entering marks? Next:</span>
        <div className="flex flex-col gap-2 sm:flex-row">
          <button type="button" onClick={() => setActiveTab('analysis')} className="btn btn-secondary">
            <Activity className="h-4 w-4" /> See what you need in the ESA
          </button>
          <button type="button" onClick={() => setActiveTab('reverse')} className="btn btn-secondary">
            <Target className="h-4 w-4" /> Plan a target SGPA
          </button>
        </div>
      </div>

      <section aria-labelledby="course-materials-heading" className="panel panel-pad flex flex-wrap items-center gap-x-6 gap-y-3">
        <div className="flex min-w-0 flex-1 basis-64 items-start gap-3">
          <FolderOpen className="mt-0.5 h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
          <div>
            <h2 id="course-materials-heading" className="text-base font-semibold">PESU Academy course materials</h2>
            <p className="mt-0.5 text-sm text-ink-2">Download slides, notes and question banks. Practise MCQs and check your answers.</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <a href="#/pesu/materials" className="btn btn-primary">
            Open course materials <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </a>
          <a href="/course-materials.html" className="btn btn-ghost !px-1.5">How it works</a>
        </div>
      </section>

      <div className="panel panel-pad flex items-center justify-between gap-3">
        <details className="disclosure min-w-0 flex-1">
          <summary>
            <span>How this calculator works</span>
            <Chevron />
          </summary>
          <div className="mt-3 space-y-2 text-sm leading-relaxed text-ink-2">
            <p>Works for all semesters. 5-credit courses scale from 120% to 100%.</p>
            <p>
              After entering ISA, lab and assignment marks, open <strong className="font-medium text-ink">ESA targets</strong> to see what to score in the ESA for each grade, or <strong className="font-medium text-ink">SGPA goal</strong> to see what to score across all ESAs to hit a target SGPA.
            </p>
            <p>
              It also works for any college: define your assessment pattern and grading scheme under &ldquo;Not from PES?&rdquo; at the bottom of this page.
            </p>
          </div>
        </details>

      </div>

      </>}
      {view === 'plans' && <section className="panel panel-pad space-y-4">
          <div><h2 className="text-lg font-semibold">Quick SGPA calculator</h2>
            <p className="mt-1 text-sm text-ink-2">Pick an expected grade for each subject to calculate your credit-weighted SGPA instantly. Tap a selected grade to exclude that subject. Subjects start at their highest grade.</p></div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div className="inset p-3">
              <div className="text-xs text-ink-3">SGPA with these grades · {planCredits} credits</div>
              <div className="num mt-1 text-3xl font-semibold leading-none text-accent">{planCredits ? hypotheticalSgpa : '—'}</div>
            </div>
            <div className="inset p-3">
              <div className="text-xs text-ink-3">Compared with your SGPA now ({sgpa})</div>
              <div className={`num mt-1 text-xl font-semibold ${estimated >= currentSgpaNum ? 'text-good' : 'text-bad'}`}>{planCredits ? formatDelta(estimated - currentSgpaNum) : '—'}</div>
            </div>
            <div className="inset p-3">
              <div className="text-xs text-ink-3">{targetSgpaNum > 0 ? `Compared with your target (${targetSgpaNum})` : 'No target set'}</div>
              {targetSgpaNum > 0 ? (
                <div className={`num mt-1 text-xl font-semibold ${estimated >= targetSgpaNum ? 'text-good' : 'text-bad'}`}>{planCredits ? formatDelta(estimated - targetSgpaNum) : '—'}</div>
              ) : (
                <div className="mt-1 text-sm text-ink-3">Set a target in Subject forecast</div>
              )}
            </div>
          </div>

          <div className="seg" role="group" aria-label="Quick calculator mode">
            <button type="button" className="seg-item" aria-pressed={quickMode === 'grades'} onClick={() => setQuickMode('grades')}>Grade selection</button>
            <button type="button" className="seg-item" aria-pressed={quickMode === 'solve'} onClick={() => setQuickMode('solve')}>Subject forecast</button>
          </div>
          {quickMode === 'solve' && <SubjectGradeExplorer subjects={subjects} rows={planRows} marks={marks} defaultScheme={GradeMap}
            target={targetSgpa} setTarget={setTargetSgpa} getRequiredESAForGrade={getRequiredESAForGrade}
            selectGrade={(id, grade) => setManualGrades(prev => ({ ...prev, [id]: grade }))} />}
          {quickMode === 'grades' && <>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="mr-1 text-xs text-ink-3">Set every subject to</span>
            {estimatorGrades.map((grade) => (
              <button
                key={grade}
                type="button"
                onClick={() => setAllEstimatorGrades(grade)}
                className="num min-w-[2rem] rounded-md border border-line-strong bg-surface px-2 py-1 text-xs font-semibold text-ink-2 transition-colors hover:bg-raised hover:text-ink"
              >
                {grade}
              </button>
            ))}
            <button type="button" onClick={useCurrentEstimatorGrades} className="btn btn-ghost btn-sm ml-auto">
              Use my current grades
            </button>
          </div>

          <div className="space-y-2">
            {subjects.length === 0 ? (
              <div className="py-4 text-center text-sm text-ink-3">No subjects added yet.</div>
            ) : (
              subjects.map((sub) => {
                const scheme = sub.customGradeMap || GradeMap;
                const row = planRows.find(item => item.id === sub.id);
                const selectedGrade = row.grade;
                const byPoints = [...scheme].sort((a, b) => a.gp - b.gp);
                const adjacent = byPoints.find(g => g.gp > row.gp) ?? byPoints.findLast(g => g.gp < row.gp);
                const movement = adjacent && planCredits > 0 ? (adjacent.gp - row.gp) * row.credits / planCredits : null;

                return (
                  <div key={sub.id} className="flex flex-col gap-2 rounded-md border border-line bg-canvas/60 p-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
                    <div className="min-w-0 sm:flex-1">
                      <div className="truncate text-sm font-medium text-ink" title={sub.name}>{sub.name}</div>
                      <div className="text-xs text-ink-3">{sub.credits} credits
                        {movement != null && <> · {selectedGrade} → {adjacent.grade} gives {formatDelta(movement)} SGPA</>}
                      </div>
                    </div>
                    <div role="group" aria-label={`Grade for ${sub.name}`} className="flex flex-wrap gap-1">
                      {scheme.map((g) => {
                        const active = selectedGrade === g.grade;
                        return (
                          <button
                            key={g.grade}
                            type="button"
                            aria-pressed={active}
                            title={`${g.grade} = ${g.gp} points${active ? ' (tap again to clear)' : ''}`}
                            onClick={() => setManualGrades((prev) => ({ ...prev, [sub.id]: active ? '' : g.grade }))}
                            className={`num min-w-[2rem] rounded-md border px-2 py-1 text-xs font-semibold transition-colors ${active
                              ? `border-transparent ${gradeFill(g.bg, 'bg-accent text-accent-ink')}`
                              : 'border-line-strong bg-surface text-ink-2 hover:bg-raised hover:text-ink'}`}
                          >
                            {g.grade}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="flex justify-end">
            <button type="button" onClick={() => setManualGrades({})} className="btn btn-ghost btn-sm">
              Reset grades
            </button>
          </div>
          </>}
          <details className="disclosure border-t border-line pt-4">
            <summary>Save or compare two snapshots <Chevron /></summary>
            <SavedExamPlans key={JSON.stringify(subjects.map(s => [s.id, s.name]))}
            rows={planRows} sgpa={hypotheticalSgpa} credits={planCredits} />
          </details>
      </section>}

      {/* Custom template builder */}
      {view === 'marks' && <div className="panel overflow-hidden">
        <button
          type="button"
          onClick={() => setShowTemplateBuilder(!showTemplateBuilder)}
          aria-expanded={showTemplateBuilder}
          className="flex w-full items-center justify-between gap-3 p-4 text-left transition-colors hover:bg-raised/50"
        >
          <span className="flex items-center gap-3">
            <Settings className="h-5 w-5 text-ink-3" />
            <span>
              <span className="block text-sm font-semibold text-ink">Not from PES?</span>
              <span className="block text-xs text-ink-3">Set up your own subject for VTU, IIT or any other college</span>
            </span>
          </span>
          <ChevronDown className={`h-5 w-5 text-ink-3 transition-transform ${showTemplateBuilder ? 'rotate-180' : ''}`} />
        </button>

        {showTemplateBuilder && (
          <div className="space-y-6 border-t border-line p-4">
            <div className="notice notice-warn text-sm">
              <p className="font-medium">Universal mode is experimental.</p>
              <p className="mt-1 text-xs leading-relaxed opacity-90">
                Define your assessment pattern and grading scheme below, then choose &ldquo;Create subject&rdquo;. It may not handle complex custom curriculums or edge cases yet.
              </p>
            </div>

            {/* Step 1 */}
            <section className="space-y-3">
              <h4 className="flex items-center gap-2 text-sm font-semibold text-ink">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-raised text-xs text-ink-2">1</span>
                Subject
              </h4>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="label" htmlFor="tpl-name">Subject name</label>
                  <input
                    id="tpl-name"
                    type="text"
                    value={customTemplate.name}
                    onChange={(e) => setCustomTemplate((prev) => ({ ...prev, name: e.target.value }))}
                    placeholder="e.g. Data Structures"
                    className="input"
                  />
                </div>
                <div>
                  <label className="label" htmlFor="tpl-credits">Credits</label>
                  <input
                    id="tpl-credits"
                    type="number"
                    value={customTemplate.credits}
                    onChange={(e) => setCustomTemplate((prev) => ({ ...prev, credits: parseFloat(e.target.value) || 0 }))}
                    min="1"
                    max="10"
                    className="input"
                  />
                </div>
              </div>
            </section>

            {/* Step 2 */}
            <section className="space-y-3">
              <h4 className="flex items-center gap-2 text-sm font-semibold text-ink">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-raised text-xs text-ink-2">2</span>
                Assessment pattern
              </h4>

              <div className="space-y-2">
                {customTemplate.components.map((comp, idx) => (
                  <div
                    key={idx}
                    className={`flex flex-wrap items-center gap-2 rounded-md border p-2 sm:flex-nowrap ${comp.enabled ? 'border-line bg-canvas/60' : 'border-line bg-canvas/30 opacity-60'}`}
                  >
                    <div className="flex min-w-[120px] flex-grow items-center gap-2">
                      <input
                        type="checkbox"
                        checked={comp.enabled}
                        onChange={(e) => updateTemplateComponent(idx, 'enabled', e.target.checked)}
                        aria-label={`Include ${comp.name}`}
                      />
                      <input
                        type="text"
                        value={comp.name}
                        onChange={(e) => updateTemplateComponent(idx, 'name', e.target.value)}
                        disabled={!comp.enabled}
                        aria-label="Component name"
                        className="min-w-0 flex-1 border-b border-transparent bg-transparent py-1 text-sm text-ink hover:border-line-strong focus:border-accent focus:outline-none"
                      />
                    </div>

                    <div className="ml-auto flex items-center gap-3">
                      <label className="flex items-center gap-1 text-xs text-ink-3">
                        <input
                          type="number"
                          value={comp.weight}
                          onChange={(e) => updateTemplateComponent(idx, 'weight', parseFloat(e.target.value) || 0)}
                          disabled={!comp.enabled}
                          aria-label="Weight in percent"
                          className="input num w-14 px-1 py-1 text-center"
                        />
                        %
                      </label>
                      <label className="flex items-center gap-1 text-xs text-ink-3">
                        Max
                        <input
                          type="number"
                          value={comp.maxMarks}
                          onChange={(e) => updateTemplateComponent(idx, 'maxMarks', parseFloat(e.target.value) || 0)}
                          disabled={!comp.enabled}
                          aria-label="Maximum marks"
                          className="input num w-14 px-1 py-1 text-center"
                        />
                      </label>
                      <button type="button" onClick={() => removeComponentFromTemplate(idx)} className="btn btn-ghost !min-h-0 !p-1.5 text-bad" aria-label={`Remove ${comp.name}`}>
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={addComponentToTemplate}
                className="flex w-full items-center justify-center gap-2 rounded-md border border-dashed border-line-strong py-2 text-sm font-medium text-ink-2 transition-colors hover:border-accent hover:text-accent"
              >
                <Plus className="h-4 w-4" /> Add component
              </button>

              {enabledWeightTotal !== 100 && (
                <div className="notice notice-warn flex items-start gap-2 text-xs">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  <span>Total weight is {enabledWeightTotal}%. PES uses 120%, but 100% is standard.</span>
                </div>
              )}
            </section>

            {/* Step 3 */}
            <section className="space-y-3">
              <h4 className="flex items-center gap-2 text-sm font-semibold text-ink">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-raised text-xs text-ink-2">3</span>
                Grading scheme
              </h4>

              <div>
                <label className="label" htmlFor="tpl-scheme">Start from</label>
                <select
                  id="tpl-scheme"
                  value={customTemplate.gradingScheme}
                  onChange={(e) => {
                    const scheme = e.target.value;
                    setCustomTemplate((prev) => ({
                      ...prev,
                      gradingScheme: scheme,
                      customGrades: scheme === 'Custom'
                        ? prev.customGrades
                        : JSON.parse(JSON.stringify(GradingSchemes[scheme])),
                    }));
                  }}
                  className="input"
                >
                  {Object.keys(GradingSchemes).map((key) => (
                    <option key={key} value={key}>{key}</option>
                  ))}
                </select>
              </div>

              <div className="inset p-3">
                <div className="space-y-2">
                  <div className="grid grid-cols-12 gap-2 px-1 text-xs text-ink-3">
                    <div className="col-span-3">Grade</div>
                    <div className="col-span-4">Min (&ge;)</div>
                    <div className="col-span-4">Points</div>
                    <div className="col-span-1" />
                  </div>

                  {customTemplate.customGrades.sort((a, b) => b.min - a.min).map((g, idx) => (
                    <div key={idx} className="grid grid-cols-12 items-center gap-2">
                      <input
                        type="text"
                        value={g.grade}
                        onChange={(e) => updateCustomGrade(idx, 'grade', e.target.value)}
                        aria-label="Grade letter"
                        className="input col-span-3 px-1 text-center font-semibold"
                      />
                      <input
                        type="number"
                        value={g.min}
                        onChange={(e) => updateCustomGrade(idx, 'min', e.target.value)}
                        aria-label="Minimum score"
                        className="input num col-span-4 px-1 text-center"
                      />
                      <input
                        type="number"
                        value={g.gp}
                        onChange={(e) => updateCustomGrade(idx, 'gp', e.target.value)}
                        aria-label="Grade points"
                        className="input num col-span-4 px-1 text-center"
                      />
                      <button type="button" onClick={() => removeCustomGrade(idx)} className="col-span-1 flex justify-center rounded p-1 text-bad hover:bg-bad/10" aria-label="Remove grade row">
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
                <button type="button" onClick={addCustomGrade} className="btn btn-ghost btn-sm mt-3 w-full">
                  <Plus className="h-4 w-4" /> Add grade row
                </button>
              </div>

              <button type="button" onClick={applyGradingSchemeToAll} className="btn btn-secondary w-full">
                <Zap className="h-4 w-4" /> Apply this scheme to all subjects
              </button>
            </section>

            <div className="border-t border-line pt-4">
              <button type="button" onClick={applyCustomTemplate} className="btn btn-primary w-full">
                <Plus className="h-4 w-4" /> Create subject
              </button>
            </div>
          </div>
        )}
      </div>}
    </div>
  );
}
