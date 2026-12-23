import React from 'react';
import { BookOpen, MessageSquare, Moon, Sun, HelpCircle, LayoutGrid, List, Contrast, MoreHorizontal } from 'lucide-react';
import { NAV_ITEMS } from '../constants/navigation';

const go = (id) => { window.location.hash = `#/${id}`; };

const MAIN_TABS = NAV_ITEMS.filter((i) => i.id !== 'guide');

export function AppHeader({ activeTab, sgpa, partial, targetSgpa, theme, onToggleTheme, layout, onToggleLayout, amoled, onToggleAmoled, onFeedback }) {
  const meetsTarget = parseFloat(sgpa) >= targetSgpa;

  return (
    <>
    <aside className="app-rail">
      <a href="#/subjects" className="rail-brand"><span className="brand-icon"><BookOpen size={22} /></span><span>PESU Calculator</span></a>
      <nav aria-label="Pages" className="rail-links">
        {NAV_ITEMS.map(item => <a key={item.id} href={'#/' + item.id} aria-current={item.id === activeTab ? 'page' : undefined}>
          <item.icon size={18} strokeWidth={1.7} />{item.label}
        </a>)}
      </nav>
      <div className="rail-result"><span>{partial ? 'SGPA floor' : 'Semester SGPA'}</span><strong className="num">{sgpa}</strong>
        <span>Target {targetSgpa || '—'}</span></div>
    </aside>
    <header className="sticky top-0 z-50 border-b border-line bg-canvas/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-[1040px] items-center justify-between gap-3 px-4 md:px-6">
        <a href="#/subjects" className="flex min-w-0 items-center gap-2 text-sm font-semibold lg:hidden" aria-label="PESU Calculator, go to Subjects">
          <span className="brand-icon"><BookOpen size={18} /></span><span className="sm:hidden">PESU</span><span className="hidden sm:inline">PESU Calculator</span>
        </a>
        <span className="hidden text-sm font-medium text-ink-2 lg:block">{NAV_ITEMS.find(item => item.id === activeTab)?.label}</span>
        <div className="flex shrink-0 items-center gap-1.5">
          <div className="mr-1 flex items-baseline lg:hidden gap-1.5" title="SGPA from the marks you have entered">
            <span className="text-xs text-ink-3">{partial ? 'SGPA floor' : 'SGPA'}</span>
            <span className={`num text-2xl font-semibold leading-none ${meetsTarget ? 'text-good' : 'text-ink'}`}>{sgpa}</span>
            <span className="num hidden text-xs text-ink-3 sm:inline">/ target {targetSgpa}</span>
          </div>
          <button
            type="button"
            onClick={() => go('guide')}
            className={`btn btn-ghost btn-sm !px-2 hidden sm:inline-flex lg:hidden ${activeTab === 'guide' ? '!bg-raised !text-ink' : ''}`}
            aria-label="Guide"
            title="Guide"
          >
            <HelpCircle className="h-[18px] w-[18px]" />
          </button>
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
              className={`btn btn-ghost btn-sm !px-2 hidden sm:inline-flex ${amoled ? '!bg-raised !text-ink' : ''}`}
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

          {/* Phones: Guide and pure black live in one menu so the title has room */}
          <details className="relative sm:hidden">
            <summary className="btn btn-ghost btn-sm !px-2 cursor-pointer" aria-label="More options" title="More">
              <MoreHorizontal className="h-[18px] w-[18px]" />
            </summary>
            <div className="absolute right-0 top-full z-50 mt-2 w-52 rounded-lg border border-line bg-surface p-1.5 shadow-lg">
              <button
                type="button"
                onClick={(e) => { e.currentTarget.closest('details')?.removeAttribute('open'); go('guide'); }}
                className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm text-ink hover:bg-raised"
              >
                <HelpCircle className="h-4 w-4 text-ink-3" /> Guide
              </button>
              {theme === 'dark' && onToggleAmoled && (
                <button
                  type="button"
                  onClick={(e) => { e.currentTarget.closest('details')?.removeAttribute('open'); onToggleAmoled(); }}
                  aria-pressed={!!amoled}
                  className="flex w-full items-center gap-2 rounded-md px-2.5 py-2 text-left text-sm text-ink hover:bg-raised"
                >
                  <Contrast className="h-4 w-4 text-ink-3" /> Pure black
                  <span className="ml-auto text-xs text-ink-3">{amoled ? 'On' : 'Off'}</span>
                </button>
              )}
            </div>
          </details>
        </div>
      </div>

    </header>
    </>
  );
}

export function MobileNav({ activeTab }) {
  return (
    <nav
      aria-label="Pages"
      className="mobile-pages fixed inset-x-0 bottom-0 z-50 border-t border-line bg-canvas lg:hidden"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      <div className="flex">
        {MAIN_TABS.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => go(item.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex min-h-[56px] min-w-0 flex-col items-center justify-center gap-0.5 px-0.5 text-[11px] font-medium leading-4 transition-colors ${item.id === 'attendance' ? 'flex-[1.25]' : 'flex-1'} ${active ? 'text-accent' : 'text-ink-3 active:text-ink'}`}
            >
              {active && <span className="absolute inset-x-3 top-0 h-0.5 rounded-b bg-accent" />}
              <item.icon className="h-5 w-5" />
              <span className="max-w-full truncate">{item.short}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
