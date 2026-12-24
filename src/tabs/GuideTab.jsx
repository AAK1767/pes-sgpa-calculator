import React from 'react';
import { FeedbackForm } from '../components/SupportModals';
import { Github, Download, BookOpen, ChevronDown } from 'lucide-react';

function Chevron() {
  return <ChevronDown className="chev" />;
}

function Topic({ title, children, open, id }) {
  return (
    <details id={id} className="disclosure scroll-mt-24 border-b border-line last:border-b-0" open={open}>
      <summary className="px-4 py-3.5 !text-ink">
        <span className="text-sm font-medium">{title}</span>
        <Chevron />
      </summary>
      <div className="space-y-2 px-4 pb-4 text-sm leading-relaxed text-ink-2">{children}</div>
    </details>
  );
}

function Kbd({ children }) {
  return <kbd className="rounded border border-line-strong bg-raised px-1.5 py-0.5 font-mono text-xs text-ink">{children}</kbd>;
}

export default function GuideTab({ onOpenToffee }) {
  React.useEffect(() => {
    function showMaterials() {
      if (window.location.hash !== '#/guide/materials') return;
      const topic = document.getElementById('materials-guide');
      topic.open = true;
      topic.scrollIntoView({ block: 'start', behavior: 'instant' });
    }
    showMaterials();
    window.addEventListener('hashchange', showMaterials);
    return () => window.removeEventListener('hashchange', showMaterials);
  }, []);
  return (
    <div className="space-y-6">
      {/* Quick start */}
      <section className="panel panel-pad">
        <h2 className="text-base font-semibold text-ink">Quick reference</h2>
        <ol className="mt-3 grid grid-cols-1 gap-3 md:grid-cols-3">
          {[
            ['Enter your marks', 'On Subjects, pick a preset for your cycle or semester, then open a subject and type in the marks you have.'],
            ['ESA requirements', 'On Analysis, see what to score in each ESA for a pass, an A or an S, and the path of least effort to your target.'],
            ['Plan your SGPA', 'On SGPA goal, set the SGPA you want and get the ESA score needed in every subject.'],
          ].map(([title, text], i) => (
            <li key={title} className="inset p-4">
              <div className="num flex h-6 w-6 items-center justify-center rounded-full bg-accent text-xs font-semibold text-accent-ink">{i + 1}</div>
              <div className="mt-2 text-sm font-medium text-ink">{title}</div>
              <p className="mt-1 text-sm text-ink-2">{text}</p>
            </li>
          ))}
        </ol>
      </section>

      {/* Help topics */}
      <section>
        <h2 className="mb-2 text-base font-semibold text-ink">Calculator features</h2>
        <div className="panel">
          <Topic title="Subjects">
            <p>This is where you enter marks. Each subject has settings tucked inside it.</p>
            <p><strong className="font-medium text-ink">Weights and credits.</strong> Open a subject and choose &ldquo;Edit subject details&rdquo;. For Software Engineering, select &ldquo;Use SE weights (60/40)&rdquo;. Each ISA counts for 10 marks, the assignment for 40 and the ESA for 40. You can also edit individual weights and credits.</p>
            <p><strong className="font-medium text-ink">Custom grade cutoffs.</strong> If a hard subject gets a lowered S cutoff of 85, set it under &ldquo;Adjust grade cutoffs&rdquo;. Every page (Analysis, SGPA goal) uses it.</p>
            <p><strong className="font-medium text-ink">Presets.</strong> &ldquo;Load a preset&rdquo; fills in the subjects for a cycle or branch so you don&apos;t type them.</p>
            <p><strong className="font-medium text-ink">Quick SGPA calculator.</strong> On Subjects, pick hypothetical grades to see your credit-weighted SGPA. Choose a subject to see the lowest passing grade that meets your target while your other grades stay fixed. Enter internal marks to see estimated ESA requirements.</p>
          </Topic>

          <Topic title="Analysis">
            <p>A reality check on where you stand and the best way forward.</p>
            <p><strong className="font-medium text-ink">Safe vs minimum.</strong> The safe score is the ESA mark that guarantees the grade, using projections for anything still empty. The minimum is a lower mark that might work because decimals are rounded up.</p>
            <p><strong className="font-medium text-ink">Achievable range.</strong> Your best-case SGPA (100 in every ESA) and worst-case (0 in every ESA).</p>
            <p><strong className="font-medium text-ink">ISA 2 target planner.</strong> Pick an ESA score you would be happy with and see the ISA 2 mark you need. You can override the assumed ESA per subject, and it still works after you&apos;ve entered ISA 2.</p>
            <p><strong className="font-medium text-ink">Path to target.</strong> A step-by-step plan that upgrades the cheapest subjects first, for example &ldquo;score 45 in Chemistry to get an A&rdquo;.</p>
          </Topic>

          <Topic title="SGPA goal">
            <p>You set the SGPA (say 9.0) and it works out the marks you need.</p>
            <p><strong className="font-medium text-ink">Cheapest path (default).</strong> The fewest total marks to hit the target, even if that means 99 in one subject and 40 in another.</p>
            <p><strong className="font-medium text-ink">Shuffle.</strong> A different valid combination of grades.</p>
            <p><strong className="font-medium text-ink">Balanced.</strong> Penalises very high scores so the effort is spread evenly.</p>
            <p><strong className="font-medium text-ink">Locking.</strong> Sure you&apos;ll score at least 85 in Maths? Press the padlock and type it. That score is fixed and the rest are recalculated around it.</p>
            <p className="text-xs text-ink-3">If a target says &ldquo;Impossible&rdquo;, check your marks or lower the target SGPA.</p>
          </Topic>

          <Topic title="Momentum estimates">
            <p>Most calculators treat an empty field (like ISA 2) as zero, which wrecks your predicted SGPA.</p>
            <p>Here, if you have ISA 1 but not ISA 2, we assume you&apos;ll do about as well in ISA 2. Empty Assignment or Lab count as full marks, and an empty ESA is estimated from how you&apos;re doing in the internals. You&apos;ll see a &ldquo;using estimates&rdquo; note on SGPA goal when this happens.</p>
          </Topic>

          <Topic title="Attendance">
            <p>Helps you stay above the 75% minimum and see the effect of skipping before you do it.</p>
            <p><strong className="font-medium text-ink">Start with &ldquo;Where do I stand?&rdquo;.</strong> Enter classes held and attended once and the other calculators reuse them.</p>
            <p><strong className="font-medium text-ink">Interactive planner.</strong> With PESU Academy connected, you get per-subject projections from your own timetable and calendar.</p>
            <p><strong className="font-medium text-ink">Target buffer.</strong> Set a stricter target than 75% for safety. Each calculator shows how many classes you can miss and how many you must attend.</p>
            <p className="text-xs text-ink-3">Your attendance inputs are saved in your browser. Live portal data stays in the session unless you refresh from PESU.</p>
          </Topic>

          <Topic title="CGPA">
            <p>Enter SGPA and credits for completed semesters to get your credit-weighted CGPA.</p>
            <p><strong className="font-medium text-ink">Target planner.</strong> Enter a target CGPA and see the average SGPA you need in the rest. You can leave semesters out of the plan.</p>
            <p><strong className="font-medium text-ink">Checkpoints.</strong> Shows the highest CGPA you can reach overall and by the end of Semester 6 (useful for placements).</p>
            <p><strong className="font-medium text-ink">Credit tracker.</strong> Shows your progress against the 160 credits needed to graduate.</p>
          </Topic>

          <Topic title="Course materials and PESUClaw" id="materials-guide">
            <p>Open <a className="text-accent underline" href="#/pesu">PESU Academy</a>, sign in and expand <strong>Course materials</strong>. Choose a semester and course. Under Materials, select one unit or <strong>All units</strong> to scan the whole course.</p>
            <p><strong>Practise MCQs.</strong> Choose MCQs and a unit, then open a topic. Pick your answers and select <strong>Check answers</strong> to see the score and PESU’s answer key. For multiple answers, select every correct option. Questions without a key are excluded from the score. Try again resets that topic.</p>
            <p><strong>MCQ PDF.</strong> Download the unit’s questions with the answer key at the end. Empty topics are skipped. Retry failed topics before exporting. Loaded questions and your choices stay in memory, so you can practise and export after your session expires. Your answers stay in the browser. Rescanning replaces that unit’s attempt. Changing courses, refreshing the page, leaving the Academy tab or signing out clears practice data.</p>
            <p><strong>Choose files.</strong> Select slides, notes, assignments, question banks or Q&amp;A together. Expand each group to review the file count and use All or None. Search by title or class. Filtering hides rows but keeps your selection. The download icon saves one original file.</p>
            <p><strong>Merge PDFs</strong> keeps course order and adds a bookmark for each source. Each unit and resource type gets its own PDF. Multiple groups or mixed formats produce a ZIP. Files that cannot be merged stay separate.</p>
            <p><strong>Originals ZIP</strong> keeps the source files, including PDFs. File numbers follow the class list even if you skip files. The calculator relays files through its server and builds downloads in your browser. Bulk selections are limited to 180 MB.</p>
            <p><strong>Word and PowerPoint.</strong> For DOC, DOCX, PPT and PPTX files, extract the ZIP and run <code>run_merge_windows.bat</code> or <code>run_merge_linux.sh</code> on your computer. These optional launchers install Python dependencies and run the included helper. You need Python 3 and LibreOffice or desktop Microsoft Office on Windows. The helper combines converted files and PDFs in course order.</p>
            <p><strong>Missing files or failed downloads?</strong> Retry failed scans or downloads, rescan for new uploads, or try one unit at a time. If your web session expires, sign in again. Check PESU Academy for anything missing. Download managers can interrupt file transfers.</p>
            <p><a className="text-accent underline" href="https://github.com/AAK1767/PESUClaw" target="_blank" rel="noopener noreferrer">PESUClaw</a> offers a similar workflow directly inside PESU Academy for Chrome and Firefox. It uses your existing Academy session, follows the active unit, restores it after a full-course download and checks for extension updates. See the <a className="text-accent underline" href="https://github.com/AAK1767/PESUClaw#installation" target="_blank" rel="noopener noreferrer">installation instructions</a> or <a className="text-accent underline" href="https://github.com/AAK1767/PESUClaw/releases/latest" target="_blank" rel="noopener noreferrer">download the latest release</a>.</p>
          </Topic>

          <Topic title="PESU Academy sign-in and result import">
            <p>Open <a className="text-accent underline" href="#/account">PESU Account</a> to sign in and fetch your profile, timetable, attendance, calendar and subject list.</p>
            <p>Result import maps your marks into the calculator in one click, which saves typing and avoids mistakes.</p>
          </Topic>

          <Topic title="Custom grading schemes">
            <p>You can use this for VTU, IIT, Manipal or any other college.</p>
            <ol className="list-decimal space-y-1 pl-5">
              <li>Go to Subjects and open &ldquo;Not from PES?&rdquo; near the bottom.</li>
              <li>Add your own components (say Midterm, Quiz, Finals) and their weights.</li>
              <li>Pick a grading scheme (VTU 10-point, US 4.0 and so on) or set your own cutoffs.</li>
              <li>Press &ldquo;Create subject&rdquo;.</li>
            </ol>
            <p>Your scheme is saved with that subject and used everywhere.</p>
            <div className="notice notice-warn text-xs">This mode is experimental and may not handle complicated custom curriculums.</div>
          </Topic>

          <Topic title="Saving, privacy and shortcuts">
            <p>The calculator saves marks and settings in your browser. Export a JSON backup to transfer subjects, marks, GPA history and targets, saved exam plans, attendance plans and display preferences.</p>
            <p>Backups exclude the PESU Academy sign-in and cached portal data. Sign in again to sync a timetable after restoring a class plan.</p>
            <div className="inset max-w-xs space-y-1.5 p-3 text-sm">
              <div className="flex justify-between"><span>Undo</span> <Kbd>Ctrl+Z</Kbd></div>
              <div className="flex justify-between"><span>Redo</span> <Kbd>Ctrl+Y</Kbd></div>
              <div className="flex justify-between"><span>Export backup</span> <Kbd>Ctrl+S</Kbd></div>
              <div className="flex justify-between"><span>Close a popup</span> <Kbd>Esc</Kbd></div>
            </div>
          </Topic>
        </div>
      </section>

      {/* Resources and support */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div className="panel panel-pad flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-ink">Open source</h2>
            <p className="mt-1 text-sm text-ink-2">
              The code is public. Read it, report an issue, or check the maths in the calculation guide.
            </p>
            <p className="mt-2 text-sm text-ink-2">
              Also try <strong className="font-medium text-ink">PESUClaw</strong>, a Chrome and Firefox extension that bulk-downloads course material from PESU Academy (slides, notes, assignments, question banks) as single files, zips or merged PDFs.
            </p>
          </div>
          <div className="mt-4 flex flex-wrap gap-2">
            <a href="https://github.com/aak1767/pes-sgpa-calculator" target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm">
              <Github className="h-4 w-4" /> Source code
            </a>
            <a href="https://github.com/aak1767/pes-sgpa-calculator/blob/main/CALCULATION_GUIDE.md" target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm">
              <BookOpen className="h-4 w-4" /> Calculation guide
            </a>
            <a href="https://github.com/AAK1767/PESUClaw/releases/latest" target="_blank" rel="noopener noreferrer" className="btn btn-secondary btn-sm">
              <Download className="h-4 w-4" /> PESUClaw
            </a>
          </div>
        </div>

        <div className="panel panel-pad flex flex-col justify-between">
          <div>
            <h2 className="text-base font-semibold text-ink">Support the project</h2>
            <p className="mt-1 text-sm text-ink-2">
              If this helped you plan your SGPA or your attendance, you can support the developer. It&apos;s optional.
            </p>
          </div>
          <div className="mt-4">
            <button type="button" onClick={onOpenToffee} className="btn btn-primary btn-sm">
              Buy me a toffee
            </button>
          </div>
        </div>
      </section>

      {/* Feedback */}
      <section className="panel panel-pad">
        <h2 className="text-base font-semibold text-ink">Send feedback</h2>
        <FeedbackForm />
      </section>

      {/* Disclaimer */}
      <section className="mx-auto max-w-2xl space-y-3 pb-2 text-center">
        <p className="text-xs leading-relaxed text-ink-3">
          <strong className="font-medium text-ink-2">Disclaimer.</strong> This is an unofficial tool for estimating and planning. All calculations, projections and attendance plans are estimates. We try to match the official grading rules, but results can differ because of internal rounding or later grade curves. The developer isn&apos;t responsible for academic decisions or outcomes that follow from using it.
        </p>
        <p className="text-xs text-ink-3">Built for PESU / PES / PESIT. AI assistance was used to some extent.</p>
      </section>
    </div>
  );
}
