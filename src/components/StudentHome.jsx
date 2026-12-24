import { ArrowRight } from 'lucide-react';
import { MAIN_NAV, PAGES } from '../constants/navigation';

const [ , grades, attendance, academy] = MAIN_NAV;
const DESTINATIONS = [
  { ...grades, description: 'Enter marks, run grade analysis, plan ESA scores and calculate SGPA or CGPA.' },
  { ...attendance, description: 'See which classes you can miss and plan around your timetable.' },
  { ...academy, description: 'Find results, exam seating, course materials (slides, notes) and MCQ practice.' },
];

export default function StudentHome() {
  return (
    <>
      <nav aria-label="Student tools" className="home-destinations">
        {DESTINATIONS.map(item => (
          <a key={item.id} href={item.href} className="home-destination panel">
            <item.icon size={22} strokeWidth={1.7} aria-hidden="true" className="text-accent" />
            <div>
              <h2 className="text-lg font-semibold">{item.label}</h2>
              <p className="mt-1 text-sm text-ink-2">{item.description}</p>
            </div>
            <ArrowRight size={18} aria-hidden="true" className="text-accent" />
          </a>
        ))}
      </nav>
      <nav aria-label="Help and account" className="mt-4 flex flex-wrap gap-2">
        {[PAGES.guide, PAGES.account].map(item => (
          <a key={item.id} href={item.href} className="btn btn-ghost min-h-[44px]">
            <item.icon size={17} aria-hidden="true" /> {item.label}
          </a>
        ))}
      </nav>
    </>
  );
}
