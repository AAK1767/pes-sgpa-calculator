import React from 'react';
import { BookOpen, MessageSquare, Moon, Sun, LayoutGrid, List, Contrast } from 'lucide-react';
import { GRADE_PAGES, MAIN_NAV, PAGES, isGradePage } from '../constants/navigation';

function currentSection(section, activeTab) {
  if (section === activeTab) return 'page';
  if (section === 'grades' && isGradePage(activeTab)) return activeTab === 'subjects' ? 'page' : 'location';
}

export function AppHeader({ activeTab, sgpa, partial, targetSgpa, theme, onToggleTheme, layout, onToggleLayout, amoled, onToggleAmoled, onFeedback }) {
  const meetsTarget = parseFloat(sgpa) >= targetSgpa;
  const showSgpa = isGradePage(activeTab);

  return (
    <>
    <aside className="app-rail">
      <a href={PAGES.home.href} className="rail-brand"><span className="brand-icon"><BookOpen size={22} aria-hidden="true" /></span><span>PESU Calculator</span></a>
      <nav aria-label="Main navigation" className="rail-links">
        {MAIN_NAV.map(item => <a key={item.id} href={item.href} aria-current={currentSection(item.id, activeTab)}>
          <item.icon size={18} strokeWidth={1.7} aria-hidden="true" />{item.label}
        </a>)}
      </nav>
      <nav aria-label="Help and account" className="rail-links mt-4 border-t border-white/20 pt-3">
        {[PAGES.guide, PAGES.account].map(item => (
          <a key={item.id} href={item.href} aria-current={item.id === activeTab ? 'page' : undefined}>
            <item.icon size={18} strokeWidth={1.7} aria-hidden="true" />{item.label}
          </a>
        ))}
      </nav>
      {showSgpa && (
        <div className="rail-result"><span>{partial ? 'SGPA floor' : 'Semester SGPA'}</span><strong className="num">{sgpa}</strong>
          <span>Target {targetSgpa || '—'}</span></div>
      )}
    </aside>
    <header className="sticky top-0 z-50 border-b border-line bg-canvas/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-[1040px] items-center justify-between gap-3 px-4 md:px-6">
        <a href={PAGES.home.href} className="flex min-w-0 items-center gap-2 text-sm font-semibold lg:hidden" aria-label="PESU Calculator home">
          <span className="brand-icon shrink-0"><BookOpen size={18} aria-hidden="true" /></span><span className="sm:hidden">PESU</span><span className="hidden sm:inline">PESU Calculator</span>
        </a>
        <span className="hidden text-sm font-medium text-ink-2 lg:block">{PAGES[activeTab].label}</span>
        <div className="flex shrink-0 items-center gap-1.5">
          {showSgpa && (
            <div className="mr-1 flex flex-col items-end justify-center min-[375px]:flex-row min-[375px]:items-baseline min-[375px]:gap-1.5 lg:hidden" title="SGPA from the marks you have entered">
              <span className="text-xs leading-none text-ink-3">{partial ? 'SGPA floor' : 'SGPA'}</span>
              <span className={`num text-lg font-semibold leading-none min-[375px]:text-2xl ${meetsTarget ? 'text-good' : 'text-ink'}`}>{sgpa}</span>
              <span className="num hidden text-xs text-ink-3 sm:inline">/ target {targetSgpa}</span>
            </div>
          )}
          {activeTab === 'subjects' && onToggleLayout && (
            <button
              type="button"
              onClick={onToggleLayout}
              className="btn btn-ghost btn-sm !px-2"
              aria-label={layout === 'cards' ? 'Switch to classic layout' : 'Switch to card layout'}
              title={layout === 'cards' ? 'Switch to classic layout' : 'Switch to card layout'}
            >
              {layout === 'cards' ? <List className="h-[18px] w-[18px]" /> : <LayoutGrid className="h-[18px] w-[18px]" />}
            </button>
          )}
          {theme === 'dark' && onToggleAmoled && (
            <button
              type="button"
              onClick={onToggleAmoled}
              aria-pressed={!!amoled}
              className={`btn btn-ghost btn-sm !px-2 ${amoled ? '!bg-raised !text-ink' : ''}`}
              aria-label={amoled ? 'Turn off pure black (AMOLED)' : 'Turn on pure black (AMOLED)'}
              title={amoled ? 'Pure black: on' : 'Pure black (AMOLED)'}
            >
              <Contrast className="h-[18px] w-[18px]" />
            </button>
          )}
          <button type="button" onClick={onToggleTheme} className="btn btn-ghost btn-sm !px-2" aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} title="Switch theme">
            {theme === 'dark' ? <Sun className="h-[18px] w-[18px]" /> : <Moon className="h-[18px] w-[18px]" />}
          </button>
          <button type="button" onClick={onFeedback} className="btn btn-ghost btn-sm !px-2" aria-label="Send feedback" title="Send feedback">
            <MessageSquare className="h-[18px] w-[18px]" />
          </button>

        </div>
      </div>

    </header>
    </>
  );
}

export function GradeNav({ activeTab }) {
  return (
    <nav aria-label="Grade tools" className="grade-nav mb-5">
      {GRADE_PAGES.map(item => (
        <a key={item.id} href={item.href} aria-current={activeTab === item.id ? 'page' : undefined}>
          {item.label}
        </a>
      ))}
    </nav>
  );
}

const MOBILE_NAV = [...MAIN_NAV, PAGES.account];

export function MobileNav({ activeTab }) {
  return (
    <nav
      aria-label="Main navigation"
      className="mobile-pages fixed inset-x-0 bottom-0 z-50 border-t border-line bg-canvas lg:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="flex">
        {MOBILE_NAV.map((item) => {
          const current = currentSection(item.id, activeTab);
          return (
            <a
              key={item.id}
              href={item.href}
              aria-current={current}
              className={`relative flex min-h-[56px] min-w-0 flex-1 flex-col items-center justify-center gap-0.5 px-0.5 text-[11px] font-medium leading-4 min-[375px]:text-xs ${current ? 'text-accent' : 'text-ink-3 active:text-ink'}`}
            >
              {current && <span className="absolute inset-x-3 top-0 h-0.5 rounded-b bg-accent" />}
              <item.icon className="h-5 w-5" aria-hidden="true" />
              <span>{item.short || item.label}</span>
            </a>
          );
        })}
      </div>
    </nav>
  );
}
