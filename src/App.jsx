import React, { lazy, useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { Analytics } from '@vercel/analytics/react';
import { SpeedInsights } from '@vercel/speed-insights/react';
import { changeWeight, restoreWeights, withSeWeights } from './utils/subjectWeights';
import SubjectsTab from './tabs/SubjectsTab';
import { trackEvent, setUserProperties } from './utils/analytics';
import { getCalculatorPresetName, getImportedPesuPreset, getPesuPresetAnalytics } from './utils/pesuAnalytics';
import { isRecord, makeBackup, readBackup, restoreBackup } from './utils/backup';
import { clearPESUStorage, isPESUCacheFresh, readFreshPESUStorage } from './utils/pesuStorage';
import { AppHeader, GradeNav, MobileNav } from './components/AppNav';
import StudentHome from './components/StudentHome';
import { ToffeeModal, FeedbackModal } from './components/SupportModals';
import RouteContent from './components/RouteContent';
import { MATERIALS_LINK, PAGES, SUBJECTS_FROM_ACADEMY, isGradePage, resolveRoute } from './constants/navigation';

import {
  seWeights,
  ChemistryCycleDefaults,
  PhysicsCycleDefaults,
  GenericCycleDefaults,
  SemesterPresets,
  GradeMap,
  GradingSchemes
} from './constants/presets';

import {
  markMaximum, clampEnteredMarks, safeCeil,
  getSubjectMetrics as getSubjectMetricsPure,
  getFinalIsaSummary as getFinalIsaSummaryPure,
  getGradePoint as getGradePointPure,
  getGradeInfo as getGradeInfoPure,
  getRequiredESAForGrade as getRequiredESAForGradePure,
  getRequiredISA2ForGrade as getRequiredISA2ForGradePure,
  getRequiredISA2ForPass as getRequiredISA2ForPassPure
} from './utils/calculations';
import { getSmartSuggestions as getSmartSuggestionsPure } from './utils/smartSuggestions';

import { useCustomTemplate } from './hooks/useCustomTemplate';
import { usePesuPortalSync } from './hooks/usePesuPortalSync';
import {
  parseNonNegativeInt,
  parseTargetPercent,
  buildCurrentAttendanceStats,
  buildAttendancePlan,
  consecutiveClassesNeeded
} from './utils/attendanceCalculations';


const AnalysisTab = lazy(() => import('./tabs/AnalysisTab'));
const ReverseTab = lazy(() => import('./tabs/ReverseTab'));
const AttendanceTab = lazy(() => import('./tabs/AttendanceTab'));
const CgpaTab = lazy(() => import('./tabs/CgpaTab'));
const GuideTab = lazy(() => import('./tabs/GuideTab'));
const PesuAcademyTab = lazy(() => import('./tabs/PesuAcademyTab'));

const CIE_L1_NAMES = new Set([
  'CIE L1',
  'CIE - Level 1',
  'CIE Essentials of Innovation & Entrepreneurship - Part 1',
]);

const DEFAULT_TARGET_SGPA = 9;
const DEFAULT_PRESET_NAME = 'Physics Cycle';
const SCORE_FIELDS = ['isa1', 'isa2', 'assignment', 'lab', 'esa'];

export default function PES_Universal_Calculator() {
  const reportedPesuPresets = useRef(new Set());
  const reportedDefaultPreset = useRef(false);
  const targetSgpaEditTab = useRef(null);
  const mainRef = useRef(null);

  // --- Theme State ---

  const [initialData] = useState(() => {
    // --- THE RESET LOGIC ---
    const CURRENT_VERSION = '2026_NOV_v6'; // Change this string whenever you want to nuke again
    const savedVersion = localStorage.getItem('pes_version');

    if (savedVersion !== CURRENT_VERSION) {
      console.log('New version detected. Wiping old data...');

      // Option A: Wipe SPECIFIC data (Safest)
      localStorage.removeItem('pes_subjects');
      localStorage.removeItem('pes_marks');
      localStorage.removeItem('pes_cgpa_details');

      // Option B: Wipe EVERYTHING (Themes, other apps on same domain)
      // localStorage.clear(); 

      // Save the new version so this doesn't happen on next reload
      localStorage.setItem('pes_version', CURRENT_VERSION);

      return { subjects: PhysicsCycleDefaults, marks: {} };
    }

    const saved = localStorage.getItem('pes_subjects');
    const savedSubjects = saved ? JSON.parse(saved) : PhysicsCycleDefaults;
    const savedMarks = JSON.parse(localStorage.getItem('pes_marks') || '{}');
    const restored = savedSubjects.map(savedSubject => {
      let { subject, entry } = restoreWeights(savedSubject, savedMarks[savedSubject.id]);
      if (CIE_L1_NAMES.has(subject.name)) {
        subject = { ...subject, esaWeight: subject.esaWeight ?? 50 };
        if (subject.isa1Max === 20 && subject.isa2Max === 20 && subject.esaMax === 50) {
          const maxima = { isa1Max: 45, isa2Max: 45, assignmentMax: 10, esaMax: 75 };
          subject = { ...subject, ...maxima };
          if (entry) entry = { ...entry, ...maxima };
        }
      }
      if (entry) savedMarks[subject.id] = clampEnteredMarks(subject, entry);
      return subject;
    });
    return { subjects: restored, marks: savedMarks };
  });
  const [subjects, setSubjects] = useState(initialData.subjects);
  const [marks, setMarks] = useState(initialData.marks);



  // --- CGPA Tab State (With Persistence) ---
  const [semesterData, setSemesterData] = useState(() => {
    // 1. Try to load from local storage
    const saved = localStorage.getItem('pes_cgpa_semesters');
    if (saved) {
      return JSON.parse(saved);
    }
    // 2. Fallback to empty default
    return Array(8).fill(null).map((_, i) => ({ id: i + 1, sgpa: '', credits: '' }));
  });

  // --- Persistence Effect for CGPA ---
  useEffect(() => {
    localStorage.setItem('pes_cgpa_semesters', JSON.stringify(semesterData));
  }, [semesterData]);

  const updateSemester = (id, field, value) => {
    setSemesterData(prev => prev.map(sem =>
      sem.id === id ? { ...sem, [field]: value } : sem
    ));
  };

  const resetCGPA = () => {
    if (window.confirm("Clear all semester data?")) {
      setSemesterData(Array(8).fill(null).map((_, i) => ({ id: i + 1, sgpa: '', credits: '' })));
    }
  };

  // State for Quick CGPA
  const [simpleCgpa, setSimpleCgpa] = useState({ prevCgpa: '', prevCredits: '', currSgpa: '', currCredits: '' });

  // --- PESU Auth State ---
  const [pesuProfile, setPesuProfile] = useState(() => {
    try {
      const saved = readFreshPESUStorage('pesu_profile');
      return saved ? JSON.parse(saved) : null;
    } catch { return null; }
  });
  const [portalData, setPortalData] = useState(() => {
    try {
      const saved = readFreshPESUStorage('pesu_portal_data');
      return saved ? JSON.parse(saved) : null;
    } catch { return null; }
  });
  const [lastSynced, setLastSynced] = useState(() => readFreshPESUStorage('pesu_last_synced') || '');
  const pesuSync = usePesuPortalSync({ hasProfile: !!pesuProfile, setLastSynced, setPortalData });
  const activePresetName = useMemo(
    () => getCalculatorPresetName(subjects, pesuProfile, portalData),
    [subjects, pesuProfile, portalData]
  );

  const trackPresetLoad = (presetName, source, subjectCount) => {
    if (presetName === DEFAULT_PRESET_NAME) reportedDefaultPreset.current = true;
    trackEvent('preset_load', {
      preset_name: presetName,
      preset_source: source,
      subject_count: subjectCount,
    });
  };

  useEffect(() => {
    if (!isPESUCacheFresh()) clearPESUStorage();
  }, []);

  useEffect(() => {
    if (!pesuProfile) {
      reportedPesuPresets.current.clear();
      return;
    }
    if (pesuSync.portalStatus !== 'success' || !portalData) return;

    const params = getPesuPresetAnalytics(pesuProfile, portalData);
    const key = JSON.stringify(params);
    if (reportedPesuPresets.current.has(key)) return;
    reportedPesuPresets.current.add(key);
    trackEvent('pesu_preset', params);
  }, [pesuProfile, pesuSync.portalStatus, portalData]);

  // --- UI State ---
  const [theme, setTheme] = useState(() => (
    document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light'
  ));
  const toggleTheme = () => {
    const next = theme === 'dark' ? 'light' : 'dark';
    setTheme(next);
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('pes_theme_v2', next); } catch { /* storage unavailable */ }
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', next === 'dark' ? '#111211' : '#f5f6f0');
  };

  // Pure-black (AMOLED) variant of the dark theme.
  const [amoled, setAmoled] = useState(() => {
    try { return localStorage.getItem('pes_amoled_v1') === '1'; } catch { return false; }
  });
  useEffect(() => {
    if (amoled) document.documentElement.dataset.amoled = 'true';
    else delete document.documentElement.dataset.amoled;
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta && theme === 'dark') meta.setAttribute('content', amoled ? '#000000' : '#111211');
    // In our dark theme, ask Dark Reader to leave the page alone; in light theme it may act as usual.
    const lock = document.querySelector('meta[name="darkreader-lock"]');
    if (theme === 'dark' && !lock) {
      const m = document.createElement('meta');
      m.name = 'darkreader-lock';
      document.head.appendChild(m);
    } else if (theme !== 'dark' && lock) {
      lock.remove();
    }
  }, [amoled, theme]);
  const toggleAmoled = () => {
    const next = !amoled;
    setAmoled(next);
    try { localStorage.setItem('pes_amoled_v1', next ? '1' : '0'); } catch { /* storage unavailable */ }
  };

  // Layout of the Subjects page: 'cards' (compact card per subject) or 'classic' (collapsible rows).
  const [layout, setLayout] = useState(() => {
    try {
      return localStorage.getItem('pes_layout_v1') === 'classic' ? 'classic' : 'cards';
    } catch {
      return 'cards';
    }
  });
  const toggleLayout = () => {
    const next = layout === 'cards' ? 'classic' : 'cards';
    setLayout(next);
    try { localStorage.setItem('pes_layout_v1', next); } catch { /* storage unavailable */ }
  };

  // The card layout is desktop-only; phones and narrow windows always get the classic layout.
  const [isDesktop, setIsDesktop] = useState(() => (
    typeof window !== 'undefined' && window.matchMedia('(min-width: 768px)').matches
  ));
  useEffect(() => {
    const mq = window.matchMedia('(min-width: 768px)');
    const onChange = (e) => setIsDesktop(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  const effectiveLayout = isDesktop ? layout : 'classic';

  const [targetSgpa, setTargetSgpa] = useState(() => {
    const saved = localStorage.getItem('pes_reverse_target_sgpa');
    const target = Number(saved);
    return saved === '' ? '' : saved != null && Number.isFinite(target) ? Math.min(10, Math.max(0, target)) : DEFAULT_TARGET_SGPA;
  });
  const [subjectView, setSubjectView] = useState('marks');
  const [expandedSubject, setExpandedSubject] = useState(null);
  const [marksOnlySubject, setMarksOnlySubject] = useState(null);
  const pendingMarkInput = useRef(null);

  const [route, setRoute] = useState(() => resolveRoute(window.location.hash));
  const { id: activeTab } = route;
  const openMaterials = route.academyResource === 'materials';
  const isAcademyPage = activeTab === 'pesu' || activeTab === 'account';
  const [hasOpenedAcademy, setHasOpenedAcademy] = useState(() => (
    isAcademyPage || Boolean(pesuProfile)
  ));
  const { refreshPortal } = pesuSync;

  useEffect(() => {
    if (!['account', 'attendance', 'pesu'].includes(activeTab)) return;
    const refreshSavedSession = () => {
      if (readFreshPESUStorage('pesu_profile')) refreshPortal();
    };
    const handlePageShow = (event) => {
      if (event.persisted) refreshSavedSession();
    };
    // Wait through React's development effect replay before sending a request.
    const startup = route.skipRefresh ? undefined : setTimeout(refreshSavedSession, 0);
    window.addEventListener('pageshow', handlePageShow);
    return () => {
      clearTimeout(startup);
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, [activeTab, refreshPortal, route.skipRefresh]);

  const updateTargetSgpa = (value) => {
    targetSgpaEditTab.current = activeTab;
    setTargetSgpa(value);
  };

  useEffect(() => {
    const handleHashChange = () => {
      const next = resolveRoute(window.location.hash);
      if (next.id === 'account' || next.id === 'pesu') setHasOpenedAcademy(true);
      setRoute(next);
      mainRef.current?.focus({ preventScroll: true });
      window.scrollTo({ top: 0, behavior: 'instant' });
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const replaceToolRoute = (href) => {
    window.history.replaceState(null, '', href);
    setRoute({ ...resolveRoute(href), skipRefresh: true });
    mainRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: 'instant' });
  };

  const openMarkInput = (subjectId, field) => {
    pendingMarkInput.current = `subject-mark-${subjectId}-${field}`;
    setExpandedSubject(null);
    setMarksOnlySubject(subjectId);
    setSubjectView('marks');
    window.location.hash = '#/subjects';
  };

  useEffect(() => {
    if (activeTab !== 'subjects' || !pendingMarkInput.current) return;
    const input = document.getElementById(pendingMarkInput.current);
    pendingMarkInput.current = null;
    input?.scrollIntoView({ block: 'center' });
    input?.focus({ preventScroll: true });
  }, [activeTab]);

  const [reverseEsaMode, setReverseEsaMode] = useState('safe');
  const [lockedSubjects, setLockedSubjects] = useState(() => {
    const saved = localStorage.getItem('pes_reverse_locked_subjects');
    return saved ? JSON.parse(saved) : {};
  });
  const [toffeeTrigger, setToffeeTrigger] = useState(null);
  const [feedbackTrigger, setFeedbackTrigger] = useState(null);
  // Feedback form state and submit logic live inside <FeedbackModal />.

  const ATTENDANCE_MIN_PERCENT = 75;
  // --- Attendance (Mode 1 is the source for all planners) ---
  const [attendanceStatusMode, setAttendanceStatusMode] = useState(() => {
    const saved = localStorage.getItem('pes_attendance_mode_status');
    if (!saved) return { total: '', attended: '', bufferPercent: '80' };
    const parsed = JSON.parse(saved);
    const bufferPercent = String(parsed.bufferPercent ?? '').trim();
    return {
      ...parsed,
      bufferPercent: bufferPercent && Number.isFinite(Number(bufferPercent))
        ? parsed.bufferPercent
        : '80',
    };
  });
  const [attendanceClassesLeftMode, setAttendanceClassesLeftMode] = useState(() => {
    const saved = localStorage.getItem('pes_attendance_mode_classes_left');
    return saved ? JSON.parse(saved) : { classesLeft: '' };
  });
  const [attendanceSemesterMode, setAttendanceSemesterMode] = useState(() => {
    const saved = localStorage.getItem('pes_attendance_mode_semester');
    return saved ? JSON.parse(saved) : { semesterTotal: '' };
  });
  const [attendanceWeeklyMode, setAttendanceWeeklyMode] = useState(() => {
    const saved = localStorage.getItem('pes_attendance_mode_weekly');
    return saved ? JSON.parse(saved) : {
      weeksLeft: '',
      minPerWeek: '',
      maxPerWeek: ''
    };
  });
  const [attendanceMissPlannerMode, setAttendanceMissPlannerMode] = useState(() => {
    const saved = localStorage.getItem('pes_attendance_mode_miss_planner');
    return saved ? JSON.parse(saved) : { misses: '' };
  });

  useEffect(() => {
    localStorage.setItem('pes_attendance_mode_status', JSON.stringify(attendanceStatusMode));
  }, [attendanceStatusMode]);

  useEffect(() => {
    localStorage.setItem('pes_attendance_mode_classes_left', JSON.stringify(attendanceClassesLeftMode));
  }, [attendanceClassesLeftMode]);

  useEffect(() => {
    localStorage.setItem('pes_attendance_mode_semester', JSON.stringify(attendanceSemesterMode));
  }, [attendanceSemesterMode]);

  useEffect(() => {
    localStorage.setItem('pes_attendance_mode_weekly', JSON.stringify(attendanceWeeklyMode));
  }, [attendanceWeeklyMode]);

  useEffect(() => {
    localStorage.setItem('pes_attendance_mode_miss_planner', JSON.stringify(attendanceMissPlannerMode));
  }, [attendanceMissPlannerMode]);

  const statusStats = useMemo(() => (
    buildCurrentAttendanceStats(attendanceStatusMode.total, attendanceStatusMode.attended)
  ), [attendanceStatusMode]);

  const sharedBufferPercent = useMemo(() => (
    parseTargetPercent(attendanceStatusMode.bufferPercent, 80)
  ), [attendanceStatusMode.bufferPercent]);

  const targetStatusStats = useMemo(() => {
    if (!statusStats.ready) return null;
    const targetPercent = sharedBufferPercent;
    const targetRatio = targetPercent / 100;
    const maxConsecutiveSkipsForTarget = Math.max(0, Math.floor((statusStats.attended / targetRatio) - statusStats.total));
    const classesToAttendForTarget = consecutiveClassesNeeded(statusStats.total, statusStats.attended, targetPercent);

    return {
      targetPercent,
      maxConsecutiveSkipsForTarget,
      classesToAttendForTarget,
      isAboveTarget: statusStats.currentPercentage >= targetPercent
    };
  }, [statusStats, sharedBufferPercent]);

  const classesLeftPlan = useMemo(() => {
    if (!statusStats.ready) return null;
    const classesLeft = parseNonNegativeInt(attendanceClassesLeftMode.classesLeft);
    if (classesLeft === null) return null;
    return buildAttendancePlan(
      statusStats.total,
      statusStats.attended,
      classesLeft,
      sharedBufferPercent
    );
  }, [statusStats, attendanceClassesLeftMode.classesLeft, sharedBufferPercent]);

  const semesterPlan = useMemo(() => {
    const semesterTotal = parseNonNegativeInt(attendanceSemesterMode.semesterTotal);
    if (!statusStats.ready || semesterTotal === null) return null;
    if (semesterTotal < statusStats.total) {
      return { invalid: true, semesterTotal };
    }

    const classesLeft = semesterTotal - statusStats.total;
    const result = buildAttendancePlan(
      statusStats.total,
      statusStats.attended,
      classesLeft,
      sharedBufferPercent
    );
    const requiredAttendanceWhole = Math.ceil((ATTENDANCE_MIN_PERCENT / 100) * semesterTotal);
    const maxTotalMissesWhole75 = Math.max(0, semesterTotal - requiredAttendanceWhole);
    return result ? { ...result, semesterTotal, classesLeft, maxTotalMissesWhole75 } : null;
  }, [statusStats, attendanceSemesterMode.semesterTotal, sharedBufferPercent]);

  const weeklyPlan = useMemo(() => {
    if (!statusStats.ready) return null;
    const weeksLeft = parseNonNegativeInt(attendanceWeeklyMode.weeksLeft);
    let minPerWeek = parseNonNegativeInt(attendanceWeeklyMode.minPerWeek);
    let maxPerWeek = parseNonNegativeInt(attendanceWeeklyMode.maxPerWeek);

    if (weeksLeft === null || minPerWeek === null || maxPerWeek === null) return null;
    if (minPerWeek > maxPerWeek) {
      [minPerWeek, maxPerWeek] = [maxPerWeek, minPerWeek];
    }

    const minRemaining = weeksLeft * minPerWeek;
    const maxRemaining = weeksLeft * maxPerWeek;

    return {
      weeksLeft,
      minPerWeek,
      maxPerWeek,
      minPlan: buildAttendancePlan(statusStats.total, statusStats.attended, minRemaining, sharedBufferPercent),
      maxPlan: buildAttendancePlan(statusStats.total, statusStats.attended, maxRemaining, sharedBufferPercent)
    };
  }, [statusStats, attendanceWeeklyMode.weeksLeft, attendanceWeeklyMode.minPerWeek, attendanceWeeklyMode.maxPerWeek, sharedBufferPercent]);

  const missImpactPlan = useMemo(() => {
    if (!statusStats.ready) return null;
    const plannedMisses = parseNonNegativeInt(attendanceMissPlannerMode.misses);
    if (plannedMisses === null) return null;

    const totalAfterPlannedMisses = statusStats.total + plannedMisses;
    const attendanceAfterPlannedMisses = totalAfterPlannedMisses > 0
      ? (statusStats.attended / totalAfterPlannedMisses) * 100
      : 0;

    const isBelowAfterMisses = attendanceAfterPlannedMisses < ATTENDANCE_MIN_PERCENT;
    const classesToRecoverAfterMisses = isBelowAfterMisses
      ? consecutiveClassesNeeded(totalAfterPlannedMisses, statusStats.attended, ATTENDANCE_MIN_PERCENT)
      : 0;

    const maxMissesFor75 = statusStats.maxConsecutiveSkipsNow;
    const totalAfterMaxMissesFor75 = statusStats.total + maxMissesFor75;
    const attendanceAfterMaxMissesFor75 = totalAfterMaxMissesFor75 > 0
      ? (statusStats.attended / totalAfterMaxMissesFor75) * 100
      : 0;

    return {
      plannedMisses,
      attendanceAfterPlannedMisses,
      isBelowAfterMisses,
      classesToRecoverAfterMisses,
      maxMissesFor75,
      attendanceAfterMaxMissesFor75
    };
  }, [statusStats, attendanceMissPlannerMode.misses]);

  // Load a subject's live numbers (from the PESU Academy tab) into the attendance
  // planner: fill Mode 1 (held/attended) + Mode 2 (classes left), then jump there.
  const sendToAttendancePlanner = ({ total, attended, classesLeft }) => {
    setAttendanceStatusMode((prev) => ({
      ...prev,
      total: total != null ? String(total) : prev.total,
      attended: attended != null ? String(attended) : prev.attended,
    }));
    if (classesLeft != null) {
      setAttendanceClassesLeftMode({ classesLeft: String(classesLeft) });
    }
    window.location.hash = '#/attendance?from=pesu';
  };

  // Turn a create/rebuild item from the results plan into a calculator subject
  // (fresh id + name + structural def from the course-code credit rule) plus its
  // marks in the calculator's shape, with the portal's imported scores overlaid.
  const buildImportedSubject = (item, id, presetName) => {
    const def = (item && item.subject) || {};
    const subject = {
      id,
      name: (item && item.name) || 'Imported Subject',
      credits: def.credits ?? 4,
      hasLab: def.hasLab ?? false,
      hasAssignment: def.hasAssignment ?? true,
      isaWeight: def.isaWeight ?? 20,
      assignmentWeight: def.assignmentWeight ?? (def.hasAssignment === false ? 0 : 10),
      labWeight: def.labWeight ?? (def.hasLab ? 20 : 0),
      esaWeight: def.esaWeight ?? 50,
      isa1Max: def.isa1Max ?? 40,
      isa2Max: def.isa2Max ?? 40,
      assignmentMax: def.assignmentMax ?? 10,
      labMax: def.labMax ?? 20,
      esaMax: def.esaMax ?? 100,
      ...(def.customConfig ? { customConfig: def.customConfig } : {}),
      ...(presetName ? { pesuPresetName: presetName } : {}),
    };
    const subjectMarks = {
      isa1: '', isa1Max: subject.isa1Max,
      isa2: '', isa2Max: subject.isa2Max,
      assignment: '', assignmentMax: subject.assignmentMax,
      lab: '', labMax: subject.labMax,
      esa: '', esaMax: subject.esaMax,
      ...(item && item.fields ? item.fields : {}),
    };
    const restored = restoreWeights(subject, subjectMarks);
    return { subject: restored.subject, subjectMarks: restored.entry };
  };

  // Apply a confirmed results-import plan (from the PESU Academy tab) onto the
  // Subjects tab. The payload is { mode, fills, creates, semester }:
  //   • mode 'merge'  — keep the current subjects; fill each fill's { calcId,
  //     fields } into existing marks, and APPEND any `creates` as brand-new
  //     subjects (used when the shown subjects already match a preset).
  //   • mode 'rebuild' — REPLACE the whole subject list with `creates` (each is
  //     { subject, name, fields }, credits/structure derived from the course
  //     code), reset marks/locks/shuffle (used when nothing matches, so we clear
  //     and import the semester as a fresh client-only set).
  // `fields` holds imported marks and their maxima, including final ESA estimates.
  // Snapshots for undo first, so the student
  // can revert the whole import from the Subjects tab. Returns the count changed.
  // A bare array is still accepted (treated as merge fills) for back-compat.
  const importResultsToSubjects = (payload) => {
    const plan = Array.isArray(payload)
      ? { mode: 'merge', fills: payload, creates: [] }
      : (payload || {});
    const mode = plan.mode === 'rebuild' ? 'rebuild' : 'merge';
    const fills = Array.isArray(plan.fills) ? plan.fills : [];
    const creates = Array.isArray(plan.creates) ? plan.creates : [];
    // Fresh, collision-free ids: one past the current max subject id. (A pure
    // computation, unlike Date.now(), which the React Compiler lint flags as an
    // impure call in this scope; the result is deterministic and never clashes
    // with an existing id when appending.)
    const baseId = subjects.reduce((mx, s) => Math.max(mx, Number(s && s.id) || 0), 0) + 1;
    let count = 0;

    if (mode === 'rebuild') {
      if (creates.length === 0) return 0;
      const presetName = getImportedPesuPreset(pesuProfile, plan.semester, creates);
      saveStateForUndo();
      const newSubjects = [];
      const newMarks = {};
      creates.forEach((item, i) => {
        const { subject, subjectMarks } = buildImportedSubject(item, baseId + i, presetName);
        newSubjects.push(subject);
        newMarks[subject.id] = subjectMarks;
      });
      setSubjects(newSubjects);
      setMarks(newMarks);
      setLockedSubjects({});
      setShuffledResults(null);
      count = newSubjects.length;
      trackPresetLoad(presetName ?? 'Custom/Other', 'pesu_import', count);
    } else {
      if (fills.length === 0 && creates.length === 0) return 0;
      saveStateForUndo();
      const appended = creates.map((item, i) => buildImportedSubject(item, baseId + i));
      setMarks((prev) => {
        const next = { ...prev };
        fills.forEach((item) => {
          if (item && item.calcId != null && item.fields) {
            next[item.calcId] = { ...next[item.calcId], ...item.fields };
          }
        });
        appended.forEach(({ subject, subjectMarks }) => { next[subject.id] = subjectMarks; });
        return next;
      });
      if (appended.length) {
        setSubjects((prev) => [...prev, ...appended.map((a) => a.subject)]);
      }
      count = fills.length + appended.length;
    }

    if (count === 0) return 0;
    setSubjectView('marks');
    if (route.fromSubjects) replaceToolRoute(SUBJECTS_FROM_ACADEMY);
    return count;
  };

  // --- Custom Template Builder State ---
  // --- Shuffle State ---
  const [shuffledResults, setShuffledResults] = useState(null);

  // Reset shuffle if user changes target or locks
  useEffect(() => {
    setShuffledResults(null);
  }, [targetSgpa, lockedSubjects, marks, subjects]);

  // --- Undo/Redo State ---
  const [undoStack, setUndoStack] = useState([]);
  const [redoStack, setRedoStack] = useState([]);

  // --- Persistence Effects ---
  useEffect(() => {
    localStorage.setItem('pes_subjects', JSON.stringify(subjects));
  }, [subjects]);

  useEffect(() => {
    localStorage.setItem('pes_marks', JSON.stringify(marks));
  }, [marks]);

  useEffect(() => {
    localStorage.setItem('pes_reverse_target_sgpa', targetSgpa.toString());
  }, [targetSgpa]);

  useEffect(() => {
    localStorage.setItem('pes_reverse_locked_subjects', JSON.stringify(lockedSubjects));
  }, [lockedSubjects]);

  const initialPresetNameRef = useRef(activePresetName === DEFAULT_PRESET_NAME ? null : activePresetName);
  useEffect(() => {
    // Set GA user properties
    const initialPresetName = initialPresetNameRef.current;
    setUserProperties({
      calculator_version: '2026_MAY_V4.5',
      ...(initialPresetName && { initial_cycle: initialPresetName })
    });

    // Track app environment (standalone PWA vs browser, online/offline status)
    const isStandalone = window.matchMedia('(display-mode: standalone)').matches;
    trackEvent('app_environment', {
      standalone: isStandalone,
      online_status: navigator.onLine,
      ...(initialPresetName && { preset_name: initialPresetName })
    });
  }, []);

  // --- Google Analytics Tab Tracking ---
  useEffect(() => {
    trackEvent('page_view', {
      page_path: '/' + activeTab,
      page_title: `${PAGES.home.title} - ${activeTab.charAt(0).toUpperCase() + activeTab.slice(1)}`,
      page_location: window.location.href
    });
  }, [activeTab]);

  // --- Google Analytics Modal Open Tracking ---
  useEffect(() => {
    if (toffeeTrigger) {
      trackEvent('toffee_modal_open');
    }
  }, [toffeeTrigger]);

  useEffect(() => {
    if (feedbackTrigger) {
      trackEvent('feedback_modal_open');
    }
  }, [feedbackTrigger]);

  // --- Google Analytics Target SGPA Tracking ---
  useEffect(() => {
    const tab = targetSgpaEditTab.current;
    if (tab && Number.isFinite(targetSgpa) && targetSgpa !== DEFAULT_TARGET_SGPA) {
      const timer = setTimeout(() => {
        trackEvent('target_sgpa_set', {
          target_sgpa: targetSgpa,
          tab
        });
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [targetSgpa]);



  // --- Google Analytics Attendance Buffer Tracking ---
  useEffect(() => {
    const buffer = parseFloat(attendanceStatusMode.bufferPercent);
    if (!isNaN(buffer) && buffer !== 80) {
      const timer = setTimeout(() => {
        trackEvent('attendance_target_change', {
          target_percentage: buffer
        });
      }, 1000);
      return () => clearTimeout(timer);
    }
  }, [attendanceStatusMode.bufferPercent]);



  // --- Undo/Redo Functions ---
  const saveStateForUndo = useCallback(() => {
    setUndoStack(prev => [...prev.slice(-20), { marks: JSON.parse(JSON.stringify(marks)), subjects: JSON.parse(JSON.stringify(subjects)) }]);
    setRedoStack([]);
  }, [marks, setRedoStack, setUndoStack, subjects]);

  const undo = useCallback(() => {
    if (undoStack.length === 0) return;
    const prev = undoStack[undoStack.length - 1];
    setRedoStack(r => [...r, { marks: JSON.parse(JSON.stringify(marks)), subjects: JSON.parse(JSON.stringify(subjects)) }]);
    setMarks(prev.marks);
    setSubjects(prev.subjects);
    setUndoStack(u => u.slice(0, -1));
  }, [marks, setMarks, setRedoStack, setSubjects, setUndoStack, subjects, undoStack]);

  const redo = useCallback(() => {
    if (redoStack.length === 0) return;
    const next = redoStack[redoStack.length - 1];
    setUndoStack(u => [...u, { marks: JSON.parse(JSON.stringify(marks)), subjects: JSON.parse(JSON.stringify(subjects)) }]);
    setMarks(next.marks);
    setSubjects(next.subjects);
    setRedoStack(r => r.slice(0, -1));
  }, [marks, redoStack, setMarks, setRedoStack, setSubjects, setUndoStack, subjects]);

  // --- Custom Template Builder State ---
  const {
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
    applyGradingSchemeToAll
  } = useCustomTemplate({ setSubjects, setExpandedSubject, saveStateForUndo });

  // --- Google Analytics Custom Template Tracking ---
  useEffect(() => {
    if (customTemplate) {
      trackEvent('custom_scheme_used', {
        custom_subject_count: subjects.filter(s => s.isCustom).length,
        modified_grading_schemes: subjects.some(s => s.customGradeMap)
      });
    }
  }, [customTemplate, subjects]);



  // --- Mark & Subject Handlers ---
  const handleMarkChange = (id, field, value) => {
    const subject = subjects.find(s => s.id === id);
    const newValue = value === '' ? '' : Math.max(0, Number(value));
    if (newValue !== '' && !Number.isFinite(newValue)) return;
    setMarks(prev => ({
      ...prev, [id]: clampEnteredMarks(subject, { ...prev[id], [field]: newValue }),
    }));

    if (!reportedDefaultPreset.current && activePresetName === DEFAULT_PRESET_NAME &&
        subject && newValue !== '' && SCORE_FIELDS.includes(field)) {
      trackPresetLoad(DEFAULT_PRESET_NAME, 'mark_entry', subjects.length);
    }
  };

  const handleSubjectChange = (id, field, value) => {
    saveStateForUndo();
    setSubjects(prev => prev.map(sub => sub.id === id ? { ...sub, [field]: value } : sub));
  };

  const applySeWeights = (id) => {
    saveStateForUndo();
    setSubjects(prev => prev.map(sub => sub.id === id ? withSeWeights(sub) : sub));
    // Keep a larger raw scale if switching to /40 would truncate a saved score.
    const subject = subjects.find(sub => sub.id === id);
    setMarks(prev => {
      const entry = prev[id];
      const assignmentMax = entry?.assignment > seWeights.assignmentMax
        ? markMaximum(subject, entry, 'assignment')
        : seWeights.assignmentMax;
      return { ...prev, [id]: { ...entry, assignmentMax } };
    });
  };

  const handleWeightChange = (id, key, value) => {
    saveStateForUndo();
    setSubjects(prev => prev.map(sub => sub.id === id ? changeWeight(sub, key, value) : sub));
  };

  const toggleComponent = (id, key) => {
    saveStateForUndo();
    const flag = key === 'lab' ? 'hasLab' : 'hasAssignment';
    setSubjects(prev => prev.map(sub => {
      if (sub.id !== id) return sub;
      const enabled = !sub[flag];
      const weight = enabled ? (key === 'lab' ? 20 : 10) : 0;
      return { ...changeWeight(sub, key, weight), [flag]: enabled };
    }));
  };

  const addNewSubject = () => {
    saveStateForUndo();
    const newId = Date.now();
    const newSubject = {
      id: newId,
      name: "New Subject",
      credits: 4,
      hasLab: false,
      hasAssignment: true,
      isaWeight: 20,
      assignmentWeight: 10,
      labWeight: 0,
      esaWeight: 50,
      isa1Max: 40,
      isa2Max: 40,
      esaMax: 100
    };
    setSubjects([...subjects, newSubject]);
    setExpandedSubject(newId);
  };

  const removeSubject = (id) => {
    if (subjects.length === 1) {
      alert("You need at least one subject!");
      return;
    }
    saveStateForUndo();
    setSubjects(subjects.filter(s => s.id !== id));
    const newMarks = { ...marks };
    delete newMarks[id];
    setMarks(newMarks);

    // Clear lock for this subject
    if (lockedSubjects[id] !== undefined) {
      const newLocked = { ...lockedSubjects };
      delete newLocked[id];
      setLockedSubjects(newLocked);
    }
  };

  const loadPreset = (presetName) => {
    if (!presetName) return;
    if (window.confirm(`Load ${presetName} preset?  This will replace your current subjects. `)) {
      saveStateForUndo();
      setSubjects(SemesterPresets[presetName]);
      setMarks({});
      setLockedSubjects({});
      setShuffledResults(null);

      trackPresetLoad(presetName, 'selection', SemesterPresets[presetName].length);
      return true;
    }
  };

  const clearAll = () => {
    if (window.confirm("Clear all subjects and start fresh? ")) {
      saveStateForUndo();
      setSubjects([{
        id: 1,
        name: "Subject 1",
        credits: 4,
        hasLab: false,
        hasAssignment: true,
        isaWeight: 20,
        assignmentWeight: 10,
        labWeight: 0,
        esaWeight: 50,
        isa1Max: 40,
        isa2Max: 40,
        esaMax: 100
      }]);
      setMarks({});
      setLockedSubjects({});
      setShuffledResults(null);

      trackEvent('data_action', { type: 'clear_all' });
    }
  };

  const normalizeSubject = (subject, index) => {
    const base = subject;
    const numberOr = (value, fallback) => {
      const parsed = parseFloat(value);
      return Number.isFinite(parsed) ? parsed : fallback;
    };
    const hasAssignment = base.hasAssignment ?? true;
    const hasLab = base.hasLab ?? false;

    return {
      ...base,
      id: base.id ?? (index + 1),
      name: typeof base.name === 'string' ? base.name : `Subject ${index + 1}`,
      credits: parseFloat(base.credits) || 4,
      hasAssignment,
      hasLab,
      isaWeight: numberOr(base.isaWeight, 20),
      assignmentWeight: numberOr(base.assignmentWeight, hasAssignment ? 10 : 0),
      labWeight: numberOr(base.labWeight, hasLab ? 20 : 0),
      esaWeight: numberOr(base.esaWeight, 50),
      isa1Max: parseFloat(base.isa1Max) || 40,
      isa2Max: parseFloat(base.isa2Max) || 40,
      assignmentMax: parseFloat(base.assignmentMax) || 10,
      labMax: parseFloat(base.labMax) || 20,
      esaMax: parseFloat(base.esaMax) || 100
    };
  };

  // --- Export/Import Functions ---
  const exportData = useCallback(() => {
    let data;
    try {
      data = makeBackup(localStorage, subjects, marks);
    } catch {
      alert('Could not export the calculator backup.');
      return;
    }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pesu-calculator-backup-${new Date().toISOString().split('T')[0]}.json`;
    a.click();
    URL.revokeObjectURL(url);

    trackEvent('data_action', { type: 'export', subject_count: subjects.length });
  }, [marks, subjects]);

  const importData = async (event) => {
    const input = event.currentTarget;
    const file = input.files[0];
    if (!file) return;
    input.value = '';

    let backup;
    try {
      backup = readBackup(await file.text());
    } catch {
      alert('Invalid or unsupported calculator backup.');
      return;
    }

    const restoredMarks = {};
    const restoredSubjects = backup.subjects.map(normalizeSubject).map(sub => {
      const { subject, entry } = restoreWeights(sub, backup.marks?.[sub.id]);
      if (isRecord(entry)) restoredMarks[sub.id] = clampEnteredMarks(subject, entry);
      return subject;
    });

    if (backup.settings) {
      if (!window.confirm('Restore the subjects, marks and saved settings from this backup? The page will reload.')) return;
      try {
        restoreBackup(localStorage, { subjects: restoredSubjects, marks: restoredMarks, settings: backup.settings });
      } catch {
        alert('Could not restore the backup to browser storage.');
        return;
      }
      trackEvent('data_action', { type: 'import', subject_count: restoredSubjects.length });
      window.location.reload();
      return;
    }

    saveStateForUndo();
    setSubjects(restoredSubjects);
    setMarks(restoredMarks);
    alert('Subjects and marks imported.');
    trackEvent('data_action', { type: 'import', subject_count: restoredSubjects.length });
  };

  // --- Keyboard Shortcuts ---
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.ctrlKey || e.metaKey) {
        switch (e.key) {
          case 'z':
            e.preventDefault();
            undo();
            break;
          case 'y':
            e.preventDefault();
            redo();
            break;
          case 's':
            e.preventDefault();
            exportData();
            break;
        }
      }
      if (e.key === 'Escape' && (expandedSubject != null || marksOnlySubject != null)) {
        setExpandedSubject(null);
        setMarksOnlySubject(null);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [expandedSubject, marksOnlySubject, undo, redo, exportData]);

  // --- Calculations ---
  const getSubjectMetrics = useCallback((subject) => getSubjectMetricsPure(subject, marks), [marks]);
  const getRequiredESAForGrade = useCallback((subject, targetScore, withSafetyMargin = true, options = {}) =>
    getRequiredESAForGradePure(subject, targetScore, withSafetyMargin, options, marks), [marks]);
  const getRequiredISA2ForGrade = useCallback((subject, targetScore, options = {}) =>
    getRequiredISA2ForGradePure(subject, targetScore, options, marks), [marks]);
  const getRequiredISA2ForPass = useCallback((subject) =>
    getRequiredISA2ForPassPure(subject, marks), [marks]);
  const getGradePoint = useCallback((totalMarks, subject = null) =>
    getGradePointPure(totalMarks, subject, GradeMap), []);
  const getGradeInfo = useCallback((score, subject = null) =>
    getGradeInfoPure(score, subject, GradeMap), []);
  const getFinalIsaSummary = useCallback((subject) =>
    getFinalIsaSummaryPure(subject, marks), [marks]);

  const isSubjectMarksComplete = (subject, m) => {
    if (!m) return false;
    if (subject.hasIsa1 !== false && (m.isa1 === '' || m.isa1 === undefined || isNaN(parseFloat(m.isa1)))) return false;
    if (subject.hasIsa2 !== false && (m.isa2 === '' || m.isa2 === undefined || isNaN(parseFloat(m.isa2)))) return false;
    if (subject.hasAssignment && (m.assignment === '' || m.assignment === undefined || isNaN(parseFloat(m.assignment)))) return false;
    if (subject.hasLab && (m.lab === '' || m.lab === undefined || isNaN(parseFloat(m.lab)))) return false;
    if (m.esa === '' || m.esa === undefined || isNaN(parseFloat(m.esa))) return false;
    return true;
  };

  const sgpa = useMemo(() => {
    let totalCredits = 0;
    let weightedPoints = 0;

    subjects.forEach(sub => {
      const { finalScore } = getSubjectMetrics(sub);
      const gp = getGradePoint(finalScore, sub);
      weightedPoints += gp * sub.credits;
      totalCredits += sub.credits;
    });

    return totalCredits > 0 ? (weightedPoints / totalCredits).toFixed(2) : '0';
  }, [subjects, getSubjectMetrics, getGradePoint]);

  // --- Analysis Calculations ---
  const calculateAnalysis = () => {
    let totalCredits = subjects.reduce((sum, s) => sum + s.credits, 0);
    let maxPossibleGP = totalCredits * 10;
    let targetGP = totalCredits * (parseFloat(targetSgpa) || 0);

    let currentLostGP = 0;
    let momentumWeightedGP = 0;

    let analysisData = [];

    subjects.forEach(sub => {
      const {
        finalScore,
        momentumScore,
        momentumIsa2Marks,
        momentumAssignmentMarks,
        momentumLabMarks,
        assignmentMax,
        labMax
      } = getSubjectMetrics(sub);
      const currentGP = getGradePoint(finalScore, sub);
      const momentumGP = getGradePoint(momentumScore, sub);
      const isa2Max = parseFloat(marks[sub.id]?.isa2Max ?? sub.isa2Max ?? 40) || 40;
      const isa2PassInfo = getRequiredISA2ForPass(sub);

      momentumWeightedGP += (momentumGP * sub.credits);

      const loss = 10 - currentGP;
      currentLostGP += (loss * sub.credits);

      // Use the new helper function with safety margin
      const reqSData = getRequiredESAForGrade(sub, 90, true, { useMomentumIsa2: true, useMomentumInternals: true });
      const reqAData = getRequiredESAForGrade(sub, 80, true, { useMomentumIsa2: true, useMomentumInternals: true });

      analysisData.push({
        id: sub.id,
        name: sub.name,
        credits: sub.credits,
        reqS: reqSData.safe,
        reqSMin: reqSData.minimum,
        reqSRequiresRounding: reqSData.requiresRounding || false,
        reqA: reqAData.safe,
        reqAMin: reqAData.minimum,
        reqARequiresRounding: reqAData.requiresRounding || false,
        currentGP,
        momentumGP,
        momentumScore,
        momentumIsa2Marks,
        momentumAssignmentMarks,
        momentumLabMarks,
        isa2Max,
        assignmentMax,
        labMax,
        isa2PassNeeded: isa2PassInfo ? isa2PassInfo.needed : null,
        isa2PassMax: isa2PassInfo ? isa2PassInfo.max : isa2Max,
        showIsa2PassNeeded: !!isa2PassInfo,
        finalScore
      });
    });

    const allowableLoss = maxPossibleGP - targetGP;
    const momentumSGPA = totalCredits > 0 ? (momentumWeightedGP / totalCredits).toFixed(2) : 0;

    return {
      totalCredits,
      maxPossibleGP,
      targetGP,
      currentLostGP,
      allowableLoss,
      momentumSGPA,
      analysisData
    };
  };

  // --- Advanced Reverse Calculator (Smart Greedy Strategy) ---
  const calculateReverseRequirements = () => {
    const totalCredits = subjects.reduce((sum, s) => sum + s.credits, 0);
    const targetTotalGP = (parseFloat(targetSgpa) || 0) * totalCredits;
    let usingMomentum = false;

    // 1. Initialization
    let state = subjects.map(sub => {
      const m = marks[sub.id] || {};
      const {
        cieRounded, labRounded,
        projectedCieRounded, projectedLabRounded,
        totalWeight, esaWeight
      } = getSubjectMetrics(sub);
      const esaMax = markMaximum(sub, m, 'esa');

      // Check if we are relying on projection (Empty fields)
      const missingIsa1 = m.isa1 === '' || m.isa1 === undefined;
      const missingIsa2 = m.isa2 === '' || m.isa2 === undefined;
      const missingAssign = sub.hasAssignment && (m.assignment === '' || m.assignment === undefined);
      const missingLab = sub.hasLab && (m.lab === '' || m.lab === undefined);

      const isProjecting = missingIsa1 || missingIsa2 || missingAssign || missingLab;
      if (isProjecting) usingMomentum = true;

      // LOGIC FIX 2: Check if subject is effectively "Locked"
      const isEsaEntered = m.esa !== '' && m.esa !== undefined && !isNaN(parseFloat(m.esa));
      const manualLockVal = lockedSubjects[sub.id];
      const isLocked = manualLockVal !== undefined || isEsaEntered;

      let effectiveEsa = 0;
      if (manualLockVal !== undefined) effectiveEsa = manualLockVal;
      else if (isEsaEntered) effectiveEsa = parseFloat(m.esa);

      const effectiveCieRounded = isProjecting ? projectedCieRounded : cieRounded;
      const effectiveLabRounded = isProjecting ? projectedLabRounded : labRounded;

      if (isLocked) {
        const esaComponent = (effectiveEsa / esaMax) * esaWeight;
        const esaRounded = safeCeil(esaComponent);

        const sumRounded = effectiveCieRounded + effectiveLabRounded + esaRounded;
        const totalScore = totalWeight > 0 ? safeCeil((sumRounded / totalWeight) * 100) : 0;
        const gradeInfo = getGradeInfo(Math.min(100, totalScore), sub);

        return {
          ...sub,
          locked: true,
          currentGradeInfo: gradeInfo,
          currentGP: gradeInfo.gp,
          requiredEsa: effectiveEsa,
          esaMax,
          isImpossible: effectiveEsa > esaMax,
          cieRounded: effectiveCieRounded,
          labRounded: effectiveLabRounded,
          totalWeight, esaWeight,
          isManualLock: manualLockVal !== undefined
        };
      }

      // Handle Unlocked
      // Calculate grade with 0 ESA using PROJECTED internals
      const sumRounded = effectiveCieRounded + effectiveLabRounded;
      const zeroEsaScore = totalWeight > 0 ? safeCeil((sumRounded / totalWeight) * 100) : 0;
      const startGradeInfo = getGradeInfo(zeroEsaScore, sub);

      return {
        ...sub,
        locked: false,
        currentGradeInfo: startGradeInfo,
        currentGP: startGradeInfo.gp,
        requiredEsa: 0,
        esaMax,
        isImpossible: false,
        cieRounded: effectiveCieRounded,
        labRounded: effectiveLabRounded,
        totalWeight,
        esaWeight
      };
    });

    let currentTotalGP = state.reduce((sum, s) => sum + (s.currentGP * s.credits), 0);

    // 2. Optimization Loop (Hill Climbing)
    let iterations = 0;
    while (currentTotalGP < targetTotalGP && iterations < 1000) {
      iterations++;
      let bestUpgrade = null;
      let maxEfficiency = -1;

      state.forEach((sub, idx) => {
        if (sub.locked || sub.isImpossible) return;

        const activeMap = sub.customGradeMap || GradeMap;
        const nextGrade = activeMap.slice().reverse().find(g => g.gp > sub.currentGP);
        if (!nextGrade) return;

        // Calculate Cost using new rounding logic
        const targetSum = sub.totalWeight > 0 ? safeCeil((nextGrade.min - 1 + 0.000001) * sub.totalWeight / 100) : 0;
        const targetEsaRounded = targetSum - (sub.cieRounded + sub.labRounded);
        let requiredEsa = 0;
        if (targetEsaRounded > 0) {
          requiredEsa = safeCeil((targetEsaRounded - 1 + 0.000001) * sub.esaMax / sub.esaWeight);
        }

        if (requiredEsa > sub.esaMax) return;

        const gpGain = (nextGrade.gp - sub.currentGP) * sub.credits;

        const efficiency = gpGain / (requiredEsa <= 0 ? 0.0001 : requiredEsa);

        if (efficiency > maxEfficiency) {
          maxEfficiency = efficiency;
          bestUpgrade = { idx, nextGrade, requiredEsa, gpGain };
        }
      });

      if (!bestUpgrade) break;

      const targetSub = state[bestUpgrade.idx];
      targetSub.currentGradeInfo = bestUpgrade.nextGrade;
      targetSub.currentGP = bestUpgrade.nextGrade.gp;
      targetSub.requiredEsa = Math.max(0, bestUpgrade.requiredEsa);
      currentTotalGP += bestUpgrade.gpGain;
    }

    // 3. Final Formatting
    const results = state.map(s => ({
      ...s,
      projectedScore: s.currentGradeInfo.min,
      projectedGrade: s.currentGradeInfo.grade,
      gp: s.currentGP,
      isImpossible: s.requiredEsa > s.esaMax,
      alreadyAchieved: s.requiredEsa <= 0,
      // Pass this flag so UI knows if it's a "Hard Lock" (User typed ESA in main tab)
      isHardLocked: !s.isManualLock && s.locked
    })).sort((a, b) => {
      if (a.locked !== b.locked) return a.locked ? -1 : 1;
      return a.name.localeCompare(b.name);
    });

    const achievableSGPA = (currentTotalGP / totalCredits).toFixed(2);
    const isTargetAchievable = parseFloat(achievableSGPA) >= (parseFloat(targetSgpa) || 0);

    return { results, isTargetAchievable, achievableSGPA, avgGPNeeded: 0, usingMomentum };
  };

  // --- Randomized Path (The "Biased Teacher" Method) ---
  const calculateRandomPath = () => {

    // 1. Generate Random Bias (The "Vibe Shift")
    const subjectBias = {};
    subjects.forEach(s => {
      subjectBias[s.id] = 0.2 + (Math.random() * 2.8);
    });

    // 2. Reset: Build initial state with 0 ESA
    let state = subjects.map(sub => {
      const m = marks[sub.id] || {};
      const {
        cieRounded, labRounded,
        projectedCieRounded, projectedLabRounded,
        totalWeight, esaWeight
      } = getSubjectMetrics(sub);
      const esaMax = markMaximum(sub, m, 'esa');

      const missingIsa1 = m.isa1 === '' || m.isa1 === undefined;
      const missingIsa2 = m.isa2 === '' || m.isa2 === undefined;
      const missingAssign = sub.hasAssignment && (m.assignment === '' || m.assignment === undefined);
      const missingLab = sub.hasLab && (m.lab === '' || m.lab === undefined);

      const isProjecting = missingIsa1 || missingIsa2 || missingAssign || missingLab;

      const isEsaEntered = m.esa !== '' && m.esa !== undefined && !isNaN(parseFloat(m.esa));
      const manualLockVal = lockedSubjects[sub.id];
      const isLocked = manualLockVal !== undefined || isEsaEntered;

      let effectiveEsa = 0;
      if (manualLockVal !== undefined) effectiveEsa = manualLockVal;
      else if (isEsaEntered) effectiveEsa = parseFloat(m.esa);

      const effectiveCieRounded = isProjecting ? projectedCieRounded : cieRounded;
      const effectiveLabRounded = isProjecting ? projectedLabRounded : labRounded;

      if (isLocked) {
        const esaComponent = (effectiveEsa / esaMax) * esaWeight;
        const esaRounded = safeCeil(esaComponent);

        const sumRounded = effectiveCieRounded + effectiveLabRounded + esaRounded;
        const totalScore = totalWeight > 0 ? safeCeil((sumRounded / totalWeight) * 100) : 0;
        const gradeInfo = getGradeInfo(totalScore);

        return {
          ...sub,
          locked: true,
          currentGradeInfo: gradeInfo,
          currentGP: gradeInfo.gp,
          requiredEsa: effectiveEsa,
          esaMax,
          cieRounded: effectiveCieRounded,
          labRounded: effectiveLabRounded,
          totalWeight, esaWeight
        };
      }

      // Unlocked starts at 0 ESA
      const sumRounded = effectiveCieRounded + effectiveLabRounded;
      const zeroEsaScore = totalWeight > 0 ? safeCeil((sumRounded / totalWeight) * 100) : 0;
      const startGradeInfo = getGradeInfo(zeroEsaScore);

      return {
        ...sub,
        locked: false,
        currentGradeInfo: startGradeInfo,
        currentGP: startGradeInfo.gp,
        requiredEsa: 0,
        esaMax,
        cieRounded: effectiveCieRounded,
        labRounded: effectiveLabRounded,
        totalWeight, esaWeight
      };
    });

    const totalCredits = subjects.reduce((sum, s) => sum + s.credits, 0);
    const targetTotalGP = (parseFloat(targetSgpa) || 0) * totalCredits;
    let currentTotalGP = state.reduce((sum, s) => sum + (s.currentGP * s.credits), 0);

    // 3. Optimization Loop (Hill Climbing with Bias)
    let iterations = 0;
    while (currentTotalGP < targetTotalGP && iterations < 1000) {
      iterations++;
      let bestUpgrade = null;
      let maxEfficiency = -Infinity; // Start very low

      state.forEach((sub, idx) => {
        if (sub.locked) return;

        const activeMap = sub.customGradeMap || GradeMap;
        const nextGrade = activeMap.slice().reverse().find(g => g.gp > sub.currentGP);
        if (!nextGrade) return;

        const targetSum = sub.totalWeight > 0 ? safeCeil((nextGrade.min - 1 + 0.000001) * sub.totalWeight / 100) : 0;
        const targetEsaRounded = targetSum - (sub.cieRounded + sub.labRounded);
        let requiredEsa = 0;
        if (targetEsaRounded > 0) {
          requiredEsa = safeCeil((targetEsaRounded - 1 + 0.000001) * sub.esaMax / sub.esaWeight);
        }

        if (requiredEsa > sub.esaMax) return;

        const gpGain = (nextGrade.gp - sub.currentGP) * sub.credits;

        const bias = subjectBias[sub.id];
        const biasedCost = (requiredEsa <= 0 ? 0.0001 : requiredEsa) * bias;

        const efficiency = gpGain / biasedCost;

        if (efficiency > maxEfficiency) {
          maxEfficiency = efficiency;
          bestUpgrade = { idx, nextGrade, requiredEsa, gpGain };
        }
      });

      if (!bestUpgrade) break;

      const targetSub = state[bestUpgrade.idx];
      targetSub.currentGradeInfo = bestUpgrade.nextGrade;
      targetSub.currentGP = bestUpgrade.nextGrade.gp;
      targetSub.requiredEsa = Math.max(0, bestUpgrade.requiredEsa);
      currentTotalGP += bestUpgrade.gpGain;
    }

    // 4. Return results (Standard Format)
    return state.map(s => ({
      ...s,
      projectedScore: s.currentGradeInfo.min,
      projectedGrade: s.currentGradeInfo.grade,
      gp: s.currentGP,
      isImpossible: s.requiredEsa > s.esaMax,
      alreadyAchieved: s.requiredEsa <= 0,
      isHardLocked: lockedSubjects[s.id] === undefined && marks[s.id]?.esa
    })).sort((a, b) => {
      if (a.locked !== b.locked) return a.locked ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  };

  // --- Balanced Path (The "Spread the Load" Method) ---
  const calculateBalancedPath = () => {
    // 1. Reset: Build initial state (Same as others)
    let state = subjects.map(sub => {
      const m = marks[sub.id] || {};
      const {
        cieRounded, labRounded,
        projectedCieRounded, projectedLabRounded,
        totalWeight, esaWeight
      } = getSubjectMetrics(sub);
      const esaMax = markMaximum(sub, m, 'esa');

      const missingIsa1 = m.isa1 === '' || m.isa1 === undefined;
      const missingIsa2 = m.isa2 === '' || m.isa2 === undefined;
      const missingAssign = sub.hasAssignment && (m.assignment === '' || m.assignment === undefined);
      const missingLab = sub.hasLab && (m.lab === '' || m.lab === undefined);

      const isProjecting = missingIsa1 || missingIsa2 || missingAssign || missingLab;

      const isEsaEntered = m.esa !== '' && m.esa !== undefined && !isNaN(parseFloat(m.esa));
      const manualLockVal = lockedSubjects[sub.id];
      const isLocked = manualLockVal !== undefined || isEsaEntered;

      let effectiveEsa = 0;
      if (manualLockVal !== undefined) effectiveEsa = manualLockVal;
      else if (isEsaEntered) effectiveEsa = parseFloat(m.esa);

      const effectiveCieRounded = isProjecting ? projectedCieRounded : cieRounded;
      const effectiveLabRounded = isProjecting ? projectedLabRounded : labRounded;

      if (isLocked) {
        const esaComponent = (effectiveEsa / esaMax) * esaWeight;
        const esaRounded = safeCeil(esaComponent);

        const sumRounded = effectiveCieRounded + effectiveLabRounded + esaRounded;
        const totalScore = totalWeight > 0 ? safeCeil((sumRounded / totalWeight) * 100) : 0;
        const gradeInfo = getGradeInfo(totalScore);

        return {
          ...sub,
          locked: true,
          currentGradeInfo: gradeInfo,
          currentGP: gradeInfo.gp,
          requiredEsa: effectiveEsa,
          esaMax,
          cieRounded: effectiveCieRounded,
          labRounded: effectiveLabRounded,
          totalWeight, esaWeight
        };
      }

      const sumRounded = effectiveCieRounded + effectiveLabRounded;
      const zeroEsaScore = totalWeight > 0 ? safeCeil((sumRounded / totalWeight) * 100) : 0;
      const startGradeInfo = getGradeInfo(zeroEsaScore);

      return {
        ...sub,
        locked: false,
        currentGradeInfo: startGradeInfo,
        currentGP: startGradeInfo.gp,
        requiredEsa: 0,
        esaMax,
        cieRounded: effectiveCieRounded,
        labRounded: effectiveLabRounded,
        totalWeight, esaWeight
      };
    });

    const totalCredits = subjects.reduce((sum, s) => sum + s.credits, 0);
    const targetTotalGP = (parseFloat(targetSgpa) || 0) * totalCredits;
    let currentTotalGP = state.reduce((sum, s) => sum + (s.currentGP * s.credits), 0);

    // 2. Optimization Loop (Quadratic Cost)
    let iterations = 0;
    while (currentTotalGP < targetTotalGP && iterations < 1000) {
      iterations++;
      let bestUpgrade = null;
      let maxEfficiency = -Infinity;

      state.forEach((sub, idx) => {
        if (sub.locked) return;

        const activeMap = sub.customGradeMap || GradeMap;
        const nextGrade = activeMap.slice().reverse().find(g => g.gp > sub.currentGP);
        if (!nextGrade) return;

        const targetSum = sub.totalWeight > 0 ? safeCeil((nextGrade.min - 1 + 0.000001) * sub.totalWeight / 100) : 0;
        const targetEsaRounded = targetSum - (sub.cieRounded + sub.labRounded);
        let requiredEsa = 0;
        if (targetEsaRounded > 0) {
          requiredEsa = safeCeil((targetEsaRounded - 1 + 0.000001) * sub.esaMax / sub.esaWeight);
        }

        if (requiredEsa > sub.esaMax) return;

        const gpGain = (nextGrade.gp - sub.currentGP) * sub.credits;

        const currentStrain = Math.pow(Math.max(0, sub.requiredEsa), 2);
        const nextStrain = Math.pow(requiredEsa, 2);
        const strainIncrease = nextStrain - currentStrain;

        const efficiency = gpGain / (strainIncrease <= 0 ? 0.0001 : strainIncrease);

        if (efficiency > maxEfficiency) {
          maxEfficiency = efficiency;
          bestUpgrade = { idx, nextGrade, requiredEsa, gpGain };
        }
      });

      if (!bestUpgrade) break;

      const targetSub = state[bestUpgrade.idx];
      targetSub.currentGradeInfo = bestUpgrade.nextGrade;
      targetSub.currentGP = bestUpgrade.nextGrade.gp;
      targetSub.requiredEsa = Math.max(0, bestUpgrade.requiredEsa);
      currentTotalGP += bestUpgrade.gpGain;
    }

    return state.map(s => ({
      ...s,
      projectedScore: s.currentGradeInfo.min,
      projectedGrade: s.currentGradeInfo.grade,
      gp: s.currentGP,
      isImpossible: s.requiredEsa > s.esaMax,
      alreadyAchieved: s.requiredEsa <= 0,
      isHardLocked: lockedSubjects[s.id] === undefined && marks[s.id]?.esa
    })).sort((a, b) => {
      if (a.locked !== b.locked) return a.locked ? -1 : 1;
      return a.name.localeCompare(b.name);
    });
  };

  // --- Minimum Passing Table Logic ---
  const getMinimumPassingTable = () => {
    return subjects.map(sub => {
      const entry = marks[sub.id];
      const esaMax = markMaximum(sub, entry, 'esa');
      const {
        hasIsa1, hasIsa2, hasAssignment, hasLab,
        momentumIsa2Marks, momentumAssignmentMarks, momentumLabMarks,
      } = getSubjectMetrics(sub);
      const internals = [
        ['isa1', sub.hasIsa1 !== false, hasIsa1, null],
        ['isa2', sub.hasIsa2 !== false, hasIsa2, momentumIsa2Marks],
        ['assignment', sub.hasAssignment, hasAssignment, momentumAssignmentMarks],
        ['lab', sub.hasLab, hasLab, momentumLabMarks],
      ].filter(([, enabled]) => enabled);
      const missingInternals = internals
        .filter(([, , entered]) => !entered)
        .map(([field, , , estimate]) => ({ field, estimate, max: markMaximum(sub, entry, field) }));
      const activeMap = sub.customGradeMap || GradeMap;

      const internalMarks = { [sub.id]: { ...entry, esa: 0 } };
      const gradeRequirements = activeMap.slice(0, -1).map(g => {
        const result = getRequiredESAForGrade(sub, g.min, true, { useMomentumInternals: true });
        const isa2Info = getRequiredISA2ForGradePure(
          sub, g.min, { assumeFullForEmptyInternals: true }, internalMarks,
        );

        return {
          grade: g.grade,
          gp: g.gp,
          requiredEsa: result.safe !== null ? Math.max(0, result.safe) : null,
          minimumEsa: result.minimum !== null ? Math.max(0, result.minimum) : null,
          possible: result.safe !== null,
          alreadyAchieved: result.safe === 0,
          requiresRounding: result.requiresRounding || false,
          easy: result.safe > 0 && result.safe <= 50 && !result.requiresRounding,
          moderate: result.safe > 50 && result.safe <= 75 && !result.requiresRounding,
          hard: (result.safe > 75 && !result.requiresRounding) || result.requiresRounding,
          showIsa2Needed: !!isa2Info,
          isa2Needed: isa2Info ? isa2Info.needed : null,
          isa2Max: isa2Info ? isa2Info.max : null
        };
      });

      const passReq = gradeRequirements[gradeRequirements.length - 1];

      return {
        ...sub,
        esaMax,
        isa2Max: markMaximum(sub, entry, 'isa2'),
        isa2Entered: hasIsa2,
        missingInternals,
        awaitingInternals: missingInternals.length > 0 && missingInternals.length === internals.length,
        gradeRequirements,
        minimumToPass: passReq?.requiredEsa || 0,
        canPass: passReq?.possible || false
      };
    });
  };
  // --- Range Calculation (Min/Max Achievable) ---
  const sgpaRange = useMemo(() => {
    let totalCredits = 0;
    let minWeightedGP = 0;
    let maxWeightedGP = 0;

    subjects.forEach(sub => {
      const m = marks[sub.id] || {};
      const bestMarks = { ...m };
      for (const field of ['isa1', 'isa2', 'assignment', 'lab', 'esa']) {
        if (m[field] == null || m[field] === '') bestMarks[field] = markMaximum(sub, m, field);
      }
      const minimum = getSubjectMetricsPure(sub, marks).finalScore;
      const maximum = getSubjectMetricsPure(sub, { [sub.id]: bestMarks }).finalScore;
      minWeightedGP += getGradePoint(minimum, sub) * sub.credits;
      maxWeightedGP += getGradePoint(maximum, sub) * sub.credits;
      totalCredits += sub.credits;
    });

    return {
      min: totalCredits > 0 ? (minWeightedGP / totalCredits).toFixed(2) : 0,
      max: totalCredits > 0 ? (maxWeightedGP / totalCredits).toFixed(2) : 10
    };
  }, [subjects, marks, getGradePoint]);

  const metrics = activeTab === 'analysis' ? calculateAnalysis() : null;
  const strategy = activeTab === 'analysis' ? getSmartSuggestionsPure(subjects, marks, targetSgpa) : null;
  const reverseResults = activeTab === 'reverse' ? calculateReverseRequirements() : null;
  const minimumPassingTable = activeTab === 'analysis' || activeTab === 'reverse' ? getMinimumPassingTable() : null;

  // Grade Distribution Calculation
  const gradeDistribution = useMemo(() => {
    const dist = {};
    for (const sub of subjects) {
      if (!isSubjectMarksComplete(sub, marks[sub.id])) continue;
      const { finalScore } = getSubjectMetrics(sub);
      const { grade } = getGradeInfo(finalScore, sub);
      dist[grade] = (dist[grade] || 0) + 1;
    }
    return dist;
  }, [subjects, marks, getSubjectMetrics, getGradeInfo]);

  const startedCount = subjects.filter(sub => SCORE_FIELDS
    .some(field => marks[sub.id]?.[field] != null && marks[sub.id][field] !== '')).length;

  // --- Theme classes ---
  // Kept for tabs that still take a `themeClasses` prop; they now resolve to the shared tokens.
  const themeClasses = {
    bg: 'bg-canvas',
    text: 'text-ink',
    card: 'bg-surface border border-line',
    cardHover: 'hover:border-line-strong',
    input: 'bg-canvas border-line text-ink placeholder:text-ink-3 focus:ring-2 focus:ring-accent/25 focus:border-accent transition-colors',
    inputBg: 'bg-canvas',
    muted: 'text-ink-3',
    border: 'border-line',
  };

  const activeNav = PAGES[activeTab];

  return (
    <div className="app-frame min-h-screen bg-canvas pb-24 font-sans text-ink lg:pb-8">
      <a
        className="btn btn-primary sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-3 focus:z-[60] focus:px-3.5 focus:py-2"
        href="#main-content"
        onClick={(event) => {
          event.preventDefault();
          mainRef.current.focus({ preventScroll: true });
          mainRef.current.scrollIntoView({ block: 'start', behavior: 'instant' });
        }}
      >
        Skip to main content
      </a>
      <AppHeader
        activeTab={activeTab}
        partial={startedCount > 0 && Object.values(gradeDistribution).reduce((a, b) => a + b, 0) < subjects.length}
        sgpa={startedCount ? sgpa : '—'}
        targetSgpa={targetSgpa}
        theme={theme}
        onToggleTheme={toggleTheme}
        layout={effectiveLayout}
        onToggleLayout={isDesktop ? toggleLayout : undefined}
        amoled={amoled}
        onToggleAmoled={toggleAmoled}
        onFeedback={(event) => setFeedbackTrigger(event.currentTarget)}
      />

      <main id="main-content" ref={mainRef} tabIndex={-1} className="scroll-mt-14 focus:outline-none">
      {/* Keep Academy mounted after its first use so syncing and tab state persist. */}
      <div className={`mx-auto max-w-[1040px] px-4 py-6 md:px-6 md:py-8 ${isAcademyPage ? '' : 'hidden'}`}>
        {isAcademyPage && (
          <div className="page-heading">
            <h1 className="page-title">{activeNav.title}</h1>
            <p className="mt-1 max-w-2xl text-sm text-ink-2">
              {openMaterials ? MATERIALS_LINK.blurb : activeNav.blurb}
            </p>
          </div>
        )}
        {hasOpenedAcademy && (
          <RouteContent title="PESU Academy tools">
            <PesuAcademyTab
              account={activeTab === 'account' ? route : null}
              onReturnFromAccount={replaceToolRoute}
              openMaterials={openMaterials}
              academyResource={route.academyResource}
              fromSubjects={route.fromSubjects}
              themeClasses={themeClasses}
              loadPreset={loadPreset}
              setActiveTab={(tab) => { window.location.hash = `#/${tab}`; }}
              onSendToPlanner={sendToAttendancePlanner}
              subjects={subjects}
              marks={marks}
              onImportResults={importResultsToSubjects}
              pesuProfile={pesuProfile}
              setPesuProfile={setPesuProfile}
              portalData={portalData}
              setPortalData={setPortalData}
              lastSynced={lastSynced}
              setLastSynced={setLastSynced}
              pesuSync={pesuSync}
            />
          </RouteContent>
        )}
      </div>

      <div
        key={activeTab}
        className="route-content mx-auto max-w-[1040px] px-4 py-6 md:px-6 md:py-8"
      >
        {!isAcademyPage && (
          <div className="page-heading">
            <h1 className="page-title">{activeNav.title}</h1>
            {activeNav.blurb && <p className="mt-1 max-w-2xl text-sm text-ink-2">{activeNav.blurb}</p>}
          </div>
        )}

        {isGradePage(activeTab) && <GradeNav activeTab={activeTab} />}
        {activeTab === 'home' && <StudentHome />}

        <RouteContent title={activeNav.title}>
        {/* ==================== SUBJECTS TAB ==================== */}
        {activeTab === 'subjects' && (
          <SubjectsTab
            setTargetSgpa={updateTargetSgpa}
            view={subjectView}
            setView={setSubjectView}
            subjects={subjects}
            marks={marks}
            expandedSubject={expandedSubject}
            marksOnlySubject={marksOnlySubject}
            setExpandedSubject={id => {
              setMarksOnlySubject(null);
              setExpandedSubject(id);
            }}
            undoStack={undoStack}
            redoStack={redoStack}
            undo={undo}
            redo={redo}
            exportData={exportData}
            importData={importData}
            clearAll={clearAll}
            loadPreset={loadPreset}
            SemesterPresets={SemesterPresets}
            GradeMap={GradeMap}
            GradingSchemes={GradingSchemes}
            totalCredits={subjects.reduce((sum, subject) => sum + subject.credits, 0)}
            semesterName={activePresetName}
            sgpaRange={sgpaRange}
            startedCount={startedCount}
            gradeDistribution={gradeDistribution}
            getRequiredESAForGrade={getRequiredESAForGrade}
            getSubjectMetrics={getSubjectMetrics}
            getGradePoint={getGradePoint}
            getGradeInfo={getGradeInfo}
            getFinalIsaSummary={getFinalIsaSummary}
            handleMarkChange={handleMarkChange}
            applySeWeights={applySeWeights}
            handleSubjectChange={handleSubjectChange}
            handleWeightChange={handleWeightChange}
            toggleComponent={toggleComponent}
            removeSubject={removeSubject}
            addNewSubject={addNewSubject}
            setActiveTab={(tab) => { window.location.hash = `#/${tab}`; }}
            showTemplateBuilder={showTemplateBuilder}
            setShowTemplateBuilder={setShowTemplateBuilder}
            manualGrades={manualGrades}
            setManualGrades={setManualGrades}
            customTemplate={customTemplate}
            setCustomTemplate={setCustomTemplate}
            addComponentToTemplate={addComponentToTemplate}
            removeComponentFromTemplate={removeComponentFromTemplate}
            updateTemplateComponent={updateTemplateComponent}
            updateCustomGrade={updateCustomGrade}
            addCustomGrade={addCustomGrade}
            removeCustomGrade={removeCustomGrade}
            applyCustomTemplate={applyCustomTemplate}
            applyGradingSchemeToAll={applyGradingSchemeToAll}
            layout={effectiveLayout}
            fromAcademy={route.fromAcademy}
            sgpa={sgpa}
            targetSgpa={targetSgpa}
            pesuProfile={pesuProfile}
            portalData={portalData}
          />
        )}

        {/* ==================== ANALYSIS TAB ==================== */}
        {activeTab === 'analysis' && (
          <AnalysisTab
            onOpenMark={openMarkInput}
            themeClasses={themeClasses}
            targetSgpa={targetSgpa}
            setTargetSgpa={updateTargetSgpa}
            sgpaRange={sgpaRange}
            sgpa={sgpa}
            metrics={metrics}
            subjects={subjects}
            marks={marks}
            getSubjectMetrics={getSubjectMetrics}
            getRequiredESAForGrade={getRequiredESAForGrade}
            getRequiredISA2ForPass={getRequiredISA2ForPass}
            getRequiredISA2ForGrade={getRequiredISA2ForGrade}
            GradeMap={GradeMap}
            strategy={strategy}
            minimumPassingTable={minimumPassingTable}
          />
        )}

        {/* ==================== REVERSE CALCULATOR TAB ==================== */}
        {activeTab === 'reverse' && (
          <ReverseTab
            onOpenMark={openMarkInput}
            onCompareGrades={rows => {
              setManualGrades(Object.fromEntries(rows.map(row => [row.id, row.projectedGrade])));
              setSubjectView('plans');
              window.location.hash = '#/subjects';
            }}
            themeClasses={themeClasses}
            subjects={subjects}
            marks={marks}
            lockedSubjects={lockedSubjects}
            setLockedSubjects={setLockedSubjects}
            reverseTargetSgpa={targetSgpa}
            setReverseTargetSgpa={updateTargetSgpa}
            reverseEsaMode={reverseEsaMode}
            setReverseEsaMode={setReverseEsaMode}
            shuffledResults={shuffledResults}
            setShuffledResults={setShuffledResults}
            reverseResults={reverseResults}
            minimumPassingTable={minimumPassingTable}
            calculateRandomPath={calculateRandomPath}
            calculateBalancedPath={calculateBalancedPath}
            setActiveTab={(tab) => { window.location.hash = `#/${tab}`; }}
            getSubjectMetrics={getSubjectMetrics}
            getRequiredESAForGrade={getRequiredESAForGrade}
            getRequiredISA2ForGrade={getRequiredISA2ForGrade}
            GradeMap={GradeMap}
          />
        )}

        {/* ==================== ATTENDANCE TAB ==================== */}
        {activeTab === 'attendance' && (
          <AttendanceTab
            themeClasses={themeClasses}
            attendanceStatusMode={attendanceStatusMode}
            setAttendanceStatusMode={setAttendanceStatusMode}
            attendanceClassesLeftMode={attendanceClassesLeftMode}
            setAttendanceClassesLeftMode={setAttendanceClassesLeftMode}
            attendanceSemesterMode={attendanceSemesterMode}
            setAttendanceSemesterMode={setAttendanceSemesterMode}
            attendanceWeeklyMode={attendanceWeeklyMode}
            setAttendanceWeeklyMode={setAttendanceWeeklyMode}
            attendanceMissPlannerMode={attendanceMissPlannerMode}
            setAttendanceMissPlannerMode={setAttendanceMissPlannerMode}
            statusStats={statusStats}
            sharedBufferPercent={sharedBufferPercent}
            targetStatusStats={targetStatusStats}
            classesLeftPlan={classesLeftPlan}
            semesterPlan={semesterPlan}
            weeklyPlan={weeklyPlan}
            missImpactPlan={missImpactPlan}
            ATTENDANCE_MIN_PERCENT={ATTENDANCE_MIN_PERCENT}
            pesuProfile={pesuProfile}
            portalData={portalData}
            pesuSync={pesuSync}
            lastSynced={lastSynced}
            fromAcademy={route.fromAcademy}
            subjects={subjects}
            marks={marks}
            setActiveTab={(tab) => { window.location.hash = `#/${tab}`; }}
            onSendToPlanner={sendToAttendancePlanner}
          />
        )}

        {/* ==================== CGPA TAB ==================== */}
        {activeTab === 'cgpa' && (
          <CgpaTab
            themeClasses={themeClasses}
            semesterData={semesterData}
            updateSemester={updateSemester}
            resetCGPA={resetCGPA}
            simpleCgpa={simpleCgpa}
            setSimpleCgpa={setSimpleCgpa}
          />
        )}

        {/* ==================== GUIDE TAB ==================== */}
        {activeTab === 'guide' && (
          <GuideTab
            themeClasses={themeClasses}
            onOpenToffee={(event) => setToffeeTrigger(event.currentTarget)}
          />
        )}
        </RouteContent>

        {/* Footer */}
        <footer className="mt-10 border-t border-line pt-5 text-center text-xs text-ink-3">
          {activeTab !== 'guide' && (
            <p className="mb-3">
              Found an issue or have an idea?{' '}
              <button type="button" onClick={(event) => setFeedbackTrigger(event.currentTarget)}
                className="py-1 text-ink-2 underline underline-offset-4 hover:text-ink">
                Share feedback
              </button>
            </p>
          )}
          <div className="mb-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-accent underline">
            {activeTab !== 'guide' && activeTab !== 'home' && <a href={PAGES.guide.href} className="lg:hidden">Guide</a>}
            <a href="/calculator-guide.html">Calculator formulas and examples</a>
          </div>
          <p>{PAGES.home.title} · Formerly PESU Calculator · v1.5.0 · Made by AAK · © Dec 2026</p>
          <button
            type="button"
            onClick={(event) => setToffeeTrigger(event.currentTarget)}
            className="mt-2 text-ink-2 underline decoration-line-strong underline-offset-4 hover:text-ink"
          >
            Buy me a toffee
          </button>
        </footer>

      </div>
      </main>

      {toffeeTrigger && <ToffeeModal returnFocusTo={toffeeTrigger} onClose={() => setToffeeTrigger(null)} />}
      {feedbackTrigger && <FeedbackModal returnFocusTo={feedbackTrigger} onClose={() => setFeedbackTrigger(null)} />}
      <MobileNav activeTab={activeTab} />
      <Analytics />
      <SpeedInsights />
    </div>
  );
}
