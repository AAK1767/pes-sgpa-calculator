import {
  Activity, BookOpen, Calculator, CheckCircle2, GraduationCap, HelpCircle, House, Target, UserRound,
} from 'lucide-react';

// Keep existing hash URLs so bookmarks and links in the public guides still work.
export const PAGES = {
  home: {
    id: 'home', label: 'Home', icon: House, href: '#/',
    title: 'PESU Perch',
    blurb: 'Formerly PESU Calculator (pes-sgpa-calculator). Calculate SGPA and CGPA, plan attendance, and find PESU Academy slides and notes.',
  },
  subjects: {
    id: 'subjects', label: 'Subjects', icon: BookOpen, href: '#/subjects',
    title: 'Semester overview',
    blurb: 'Enter your marks for each subject to see your grade and SGPA.',
  },
  analysis: {
    id: 'analysis', label: 'Grade analysis', icon: Activity, href: '#/analysis',
    title: 'Grade analysis',
    blurb: 'How much you need in the ESA to reach each grade.',
  },
  reverse: {
    id: 'reverse', label: 'SGPA goal', icon: Target, href: '#/reverse',
    title: 'SGPA goal',
    blurb: 'Pick the SGPA you want and see what to score in each ESA.',
  },
  cgpa: {
    id: 'cgpa', label: 'CGPA', icon: Calculator, href: '#/cgpa',
    title: 'CGPA history',
    blurb: 'Combine your semester results into one CGPA.',
  },
  guide: {
    id: 'guide', label: 'Guide', icon: HelpCircle, href: '#/guide',
    title: 'Student tools guide',
    blurb: 'How to use the grade calculators, attendance planner and PESU Academy tools.',
  },
  account: {
    id: 'account', label: 'PESU Account', short: 'Account', icon: UserRound, href: '#/account',
    title: 'PESU Academy account',
    blurb: 'Connect your Academy account to use your academic data across Grades, Attendance and PESU Academy.',
  },
  attendance: {
    id: 'attendance', label: 'Attendance', icon: CheckCircle2, href: '#/attendance',
    title: 'Attendance planner',
    blurb: 'How many classes you can miss, or need to attend.',
  },
  pesu: {
    id: 'pesu', label: 'PESU Academy', short: 'Academy', icon: GraduationCap, href: '#/pesu',
    title: 'PESU Academy',
    blurb: 'Sync attendance and results, download course materials and practise MCQs.',
  },
};

export const GRADE_PAGES = [PAGES.subjects, PAGES.analysis, PAGES.reverse, PAGES.cgpa];

export const MAIN_NAV = [
  PAGES.home,
  { id: 'grades', label: 'Grades', icon: Calculator, href: PAGES.subjects.href },
  PAGES.attendance,
  PAGES.pesu,
];

export const MATERIALS_LINK = {
  href: '#/pesu/materials',
  blurb: 'Download slides, notes and question banks, or practise MCQs from your courses.',
};

const ACADEMY_DESTINATIONS = {
  results: '#/pesu/results',
  seating: '#/pesu/seating',
  timetable: '#/pesu/timetable',
  attendance: '#/pesu/attendance',
  calendar: '#/pesu/calendar',
  materials: MATERIALS_LINK.href,
};

export const RESULTS_FROM_SUBJECTS = '#/pesu/results?from=subjects';
export const MATERIALS_FROM_SUBJECTS = '#/pesu/materials?from=subjects';
export const SUBJECTS_FROM_ACADEMY = '#/subjects?from=pesu';

const RESOURCE_DESTINATIONS = {
  materials: MATERIALS_LINK.href,
  provisional: '#/pesu/provisional',
  seating: '#/pesu/seating',
};
const ACCOUNT_DESTINATIONS = {
  ...ACADEMY_DESTINATIONS,
  ...RESOURCE_DESTINATIONS,
  attendance: PAGES.attendance.href,
  pesu: PAGES.pesu.href,
  subjects: RESULTS_FROM_SUBJECTS,
  'academy-attendance': '#/pesu/attendance',
  'subjects-materials': MATERIALS_FROM_SUBJECTS,
  'subjects-provisional': '#/pesu/provisional?from=subjects',
  'attendance-from-academy': '#/attendance?from=pesu',
};

export function accountHref(from, resource) {
  const params = new URLSearchParams();
  if (from) params.set('from', from);
  if (resource) params.set('resource', resource);
  return params.size ? `${PAGES.account.href}?${params}` : PAGES.account.href;
}

export function isGradePage(id) {
  return GRADE_PAGES.some(page => page.id === id);
}

export function resolveRoute(hash) {
  const path = hash.replace(/^#\//, '');
  const [page, query] = path.split('?');
  if (page === 'account') {
    const params = new URLSearchParams(query);
    const from = params.get('from');
    const requestedResource = params.get('resource');
    const resource = Object.hasOwn(RESOURCE_DESTINATIONS, requestedResource) ? requestedResource : undefined;
    const destination = (resource === 'materials' && from === 'subjects-materials')
      || (resource === 'provisional' && from === 'subjects-provisional') ? from : resource || from;
    const returnHref = Object.hasOwn(ACCOUNT_DESTINATIONS, destination) ? ACCOUNT_DESTINATIONS[destination] : undefined;
    return {
      id: 'account',
      returnHref,
      cancelHref: !resource && from === 'subjects' ? PAGES.subjects.href : returnHref,
      resource,
    };
  }
  const from = new URLSearchParams(query).get('from');
  if (page === 'attendance' && from === 'pesu') return { id: 'attendance', fromAcademy: true };
  if (page === 'subjects' && from === 'pesu') return { id: 'subjects', fromAcademy: true };
  const academyTool = Object.keys(ACADEMY_DESTINATIONS).find(tool => ACADEMY_DESTINATIONS[tool] === `#/${page}`);
  if (academyTool) {
    return {
      id: 'pesu',
      academyResource: academyTool,
      fromSubjects: from === 'subjects' && ['results', 'materials'].includes(academyTool),
    };
  }
  if (page === 'pesu/provisional') return { id: 'pesu', academyResource: 'provisional', fromSubjects: from === 'subjects' };
  if (path === 'guide/materials') return { id: 'guide', openMaterials: false };
  return { id: Object.hasOwn(PAGES, path) ? path : 'home', openMaterials: false };
}
