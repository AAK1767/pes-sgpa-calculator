import {
  BookOpen, Activity, Target, CheckCircle2, Calculator, GraduationCap, HelpCircle,
} from 'lucide-react';

// Single source of truth for every page. Routes (the `id`) are unchanged so
// existing links like /#/attendance keep working.
export const NAV_ITEMS = [
  {
    id: 'subjects', label: 'Subjects', short: 'Subjects', icon: BookOpen,
    title: 'Semester overview',
    blurb: 'Enter your marks for each subject to see your grade and SGPA.',
  },
  {
    id: 'analysis', label: 'Grade analysis', short: 'Analysis', icon: Activity,
    title: 'Grade analysis',
    blurb: 'How much you need in the ESA to reach each grade.',
  },
  {
    id: 'reverse', label: 'SGPA goal', short: 'Goal', icon: Target,
    title: 'SGPA goal',
    blurb: 'Pick the SGPA you want and see what to score in each ESA.',
  },
  {
    id: 'attendance', label: 'Attendance', short: 'Attendance', icon: CheckCircle2,
    title: 'Attendance planner',
    blurb: 'How many classes you can miss, or need to attend.',
  },
  {
    id: 'cgpa', label: 'CGPA', short: 'CGPA', icon: Calculator,
    title: 'CGPA history',
    blurb: 'Combine your semester results into one CGPA.',
  },
  {
    id: 'pesu', label: 'PESU Academy', short: 'PESU', icon: GraduationCap,
    title: 'PESU Academy',
    blurb: 'Sync attendance and results, download course materials and practise MCQs.',
  },
  {
    id: 'guide', label: 'Guide', short: 'Guide', icon: HelpCircle,
    title: 'Calculator guide',
    blurb: 'How rounding, scaling and grade cutoffs are applied.',
  },
];
