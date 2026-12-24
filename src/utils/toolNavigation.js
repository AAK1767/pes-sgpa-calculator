export function jumpToTool(id) {
  const section = document.getElementById(id);
  if (!section) return;
  if (section instanceof HTMLDetailsElement) section.open = true;
  const summary = section.querySelector(':scope > summary');
  const target = summary || section;
  if (!summary && !target.hasAttribute('tabindex')) target.tabIndex = -1;
  target.focus({ preventScroll: true });
  section.scrollIntoView({ block: 'start', behavior: 'instant' });
}
