---
name: "PESU Calculator"
description: "A paper-toned semester planner with a dashboard layout."
colors:
  canvas: "#f5f6f0"
  surface: "#fffefa"
  raised: "#eaeee5"
  line: "#d5dcd1"
  line-strong: "#beb7a8"
  ink: "#1c1a16"
  ink-2: "#4e4940"
  ink-3: "#706a5f"
  accent: "#106552"
  accent-ink: "#ffffff"
  good: "#247842"
  warn: "#a0640a"
  bad: "#b83026"
  grade-s: "#1f8a54"
  grade-a: "#569634"
  grade-b: "#8a8e1c"
  grade-c: "#be820c"
  grade-d: "#c86418"
  grade-e: "#cd4632"
  grade-f: "#af2323"
  rail: "#173e35"
  rail-text: "#d2e4da"
  rail-hover: "#235144"
  rail-current: "#d9efbe"
  rail-current-ink: "#193b2d"
typography:
  page-title:
    fontFamily: "Georgia, 'Times New Roman', serif"
    fontSize: "clamp(2rem, 4vw, 3.1rem)"
    fontWeight: 500
    lineHeight: 1.1
    letterSpacing: "-0.045em"
  body:
    fontFamily: "\"Segoe UI Variable Text\", \"Segoe UI\", system-ui, -apple-system, BlinkMacSystemFont, Roboto, \"Helvetica Neue\", Arial, sans-serif"
    fontSize: "15px"
    fontWeight: 400
    lineHeight: 1.5
  panel-title:
    fontSize: "16px"
    fontWeight: 600
    lineHeight: "24px"
  body-small:
    fontSize: "14px"
    lineHeight: "20px"
  label:
    fontSize: "12px"
    fontWeight: 500
    lineHeight: "16px"
  mono:
    fontFamily: "ui-monospace, \"SF Mono\", \"Cascadia Mono\", Consolas, \"Liberation Mono\", monospace"
rounded:
  DEFAULT: "4px"
  md: "6px"
  lg: "8px"
  xl: "12px"
  summary: "0.9rem"
  rail: ".55rem"
spacing:
  1: "4px"
  2: "8px"
  3: "12px"
  4: "16px"
  5: "20px"
  6: "24px"
  8: "32px"
components:
  button-primary:
    backgroundColor: "{colors.accent}"
    textColor: "{colors.accent-ink}"
    typography: "{typography.body-small}"
    rounded: "{rounded.md}"
    padding: "8px 14px"
    height: "40px"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-small}"
    rounded: "{rounded.md}"
    padding: "8px 14px"
    height: "40px"
  button-ghost:
    backgroundColor: "transparent"
    textColor: "{colors.ink-2}"
    typography: "{typography.body-small}"
    rounded: "{rounded.md}"
    padding: "8px 14px"
    height: "40px"
  button-danger:
    backgroundColor: "transparent"
    textColor: "{colors.bad}"
    typography: "{typography.body-small}"
    rounded: "{rounded.md}"
    padding: "8px 14px"
    height: "40px"
  input:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "8px 10px"
    width: "100%"
  rail-link:
    backgroundColor: "{colors.rail}"
    textColor: "{colors.rail-text}"
    rounded: "{rounded.rail}"
    padding: "0.75rem 0.85rem"
  rail-link-current:
    backgroundColor: "{colors.rail-current}"
    textColor: "{colors.rail-current-ink}"
    rounded: "{rounded.rail}"
    padding: "0.75rem 0.85rem"
  chip:
    backgroundColor: "{colors.raised}"
    textColor: "{colors.ink-2}"
    typography: "{typography.label}"
    rounded: "{rounded.DEFAULT}"
    padding: "2px 6px"
  panel:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.xl}"
    padding: "{spacing.4}"
  segment-selected:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    typography: "{typography.body-small}"
    rounded: "{rounded.md}"
    padding: "6px 12px"
  semester-summary:
    textColor: "{colors.ink}"
    rounded: "{rounded.summary}"
    padding: "clamp(1rem, 2.4vw, 1.75rem)"
---

# Design System: PESU Calculator

## Overview

**Creative North Star — Semester planner**

PESU Calculator has the feel of a semester planner. Georgia headings sit above paper-toned surfaces, fine dividers, and compact tools. The forest-green desktop rail gives grades, attendance, and PESU Academy a consistent place in the app.

For future refinements, bring more of the dashboard structure into each page. Make key results easier to scan, keep related controls close together, and use the desktop rail as a consistent anchor. Keep the planner’s paper-like surfaces and restrained color.

**Key characteristics**

- Serif page titles and compact system-sans controls.
- Flat, bordered panels with a subtle accent wash on the semester summary.
- A fixed desktop rail and persistent bottom navigation on smaller screens.
- Tabular results, labeled progress, and an ordered grade scale.

## Colors

The app uses one forest-green accent, paper and charcoal neutrals, and separate colors for status and grades. Use the semantic CSS variables from [the global stylesheet](src/index.css) through the matching Tailwind classes. The frontmatter records light-mode values. Theme selectors supply the dark and pure-black variants.

### Primary

| Role | Light | Dark |
| --- | --- | --- |
| Forest green (`--accent`) | `#106552` | `#79d2af` |
| Text on accent (`--accent-ink`) | `#ffffff` | `#081e1e` |

Use the accent for primary actions, selected states, focus, and progress. The desktop rail uses a fixed forest background with a pale green selection and dark green selected text. Its pure-black variant uses `#070d0b` for the rail background.

### Neutral

| Role | Light | Dark | Pure black |
| --- | --- | --- | --- |
| Paper canvas (`--canvas`) | `#f5f6f0` | `#111211` | `#000000` |
| Panel surface (`--surface`) | `#fffefa` | `#191a18` | `#0a0a0a` |
| Raised surface (`--raised`) | `#eaeee5` | `#232522` | `#161616` |
| Quiet border (`--line`) | `#d5dcd1` | `#343732` | `#262626` |
| Control border (`--line-strong`) | `#beb7a8` | `#4e524b` | `#404040` |
| Primary ink (`--ink`) | `#1c1a16` | `#eeeee8` | Uses dark |
| Secondary ink (`--ink-2`) | `#4e4940` | `#bebeb6` | Uses dark |
| Muted ink (`--ink-3`) | `#706a5f` | `#8c8e85` | Uses dark |

Use canvas behind the page and inside inset blocks, surface for panels and inputs, and raised for chips, hover states, and switcher tracks. Use `ink` for content, `ink-2` for supporting text, and `ink-3` for hints and placeholders. Standard borders use `line`. Inputs and secondary buttons use `line-strong`.

### Status and grades

| Role | Light | Dark |
| --- | --- | --- |
| Success green (`--good`) | `#247842` | `#6fbf8c` |
| Warning amber (`--warn`) | `#a0640a` | `#e0b04a` |
| Error red (`--bad`) | `#b83026` | `#ee7a6e` |
| Grade S (`--grade-s`) | `#1f8a54` | `#5fb583` |
| Grade A (`--grade-a`) | `#569634` | `#8bbf72` |
| Grade B (`--grade-b`) | `#8a8e1c` | `#bdbd5f` |
| Grade C (`--grade-c`) | `#be820c` | `#e0b04a` |
| Grade D (`--grade-d`) | `#c86418` | `#e08f4a` |
| Grade E (`--grade-e`) | `#cd4632` | `#e0705a` |
| Grade F (`--grade-f`) | `#af2323` | `#d1483f` |

Use status tokens for feedback and keep grade colors tied to letter grades. The grade distribution follows S through F, shifting from green through amber to red. Use a label or icon to carry meaning alongside color.

## Typography

Page titles use Georgia with Times New Roman and serif fallbacks. The app shell uses the Segoe UI system stack defined in [Tailwind](tailwind.config.js). The configured system monospace stack appears on utility text such as keyboard shortcuts.

| Role | Size and weight | Usage |
| --- | --- | --- |
| Page title | 32–49.6px at the default root size, weight 500, 1.1 line height, −0.045em tracking | The single title at the start of an app page |
| Semester SGPA | 36px, rising to 48px at 640px, weight 600 | The principal number or range in the semester summary |
| Panel title | 16px, weight 600 | Section and dialog headings |
| Body | 15px at 1.5 line height. Compact text uses 14px at 20px line height. | Instructions, descriptions, and table content |
| Label | 12px at 16px line height, weight 500 | Form labels and compact supporting values |

Use tabular figures (`.num`) for GPA, scores, credits, dates, and other figures that benefit from steady alignment. Keep the label or unit close to the number. Input text is 16px below 768px and 14px from 768px.

## Layout

The app shell and page content are defined in [App.jsx](src/App.jsx) and [AppNav.jsx](src/components/AppNav.jsx). The header and page column cap at 1040px. Page gutters are 16px, increasing to 24px at 768px. Vertical page padding is 24px and increases to 32px at the same breakpoint. Standard panel padding is 16px and increases to 20px.

- **Below 640px** the semester summary stacks its content, the brand label shortens, and the header menu houses Guide and the dark theme’s pure-black switch.
- **At 640px** the summary moves to two columns and the header exposes its wider layout.
- **At 768px** the page gutters and panel padding increase. The ISA planner below this breakpoint uses stacked grid rows for its table content.
- **At 1024px** a fixed 212px rail replaces the bottom navigation and offsets the content. The Subjects card view can use two columns. Its classic view uses a single-column list.

The top header is 56px tall. The small-screen bottom navigation uses six items at least 56px tall, with space for the device’s bottom safe area. Attendance gets more width to fit its label. Guide sits in the top controls on small screens and at the end of the desktop rail.

## Elevation & Depth

Borders and changes in surface tone establish the hierarchy. A panel uses the surface color and a fine border. Inset blocks sit on the canvas tone. The semester summary has a low-opacity accent wash that fades into the surface. The sticky header uses a 95% canvas fill and backdrop blur. Modal dialogs use a 60% black scrim.

| Shadow | CSS value | Usage |
| --- | --- | --- |
| Small | `0 1px 2px 0 rgb(0 0 0 / 0.05)` | Selected segment on a raised switcher track |
| Large | `0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)` | Header overflow menu |

Shared control transitions use 150ms. App page content fades in over 150ms on tab changes when the system allows motion. With reduced motion enabled, the page appears immediately, CSS transitions are shortened, and smooth scrolling is disabled.

## Shapes

Chips use a 4px radius. Buttons, inputs, notices, and inset blocks use 6px. Segmented tracks and the overflow menu use 8px. Panels and dialog corners use 12px, while the semester summary uses 0.9rem. The progress track is 8px tall with 3px corners on its segments. Use the standard 1px border for panels, input fields, and chips.

## Components

| Component | Anatomy and states |
| --- | --- |
| Buttons | `.btn` is an inline-flex control with 8px between icon and label and a 40px minimum height. The compact variant uses 34px. Primary actions use the accent and brighten on hover. Secondary uses a surface fill and strong border, with a raised hover fill. Ghost uses supporting ink and gains a raised fill on hover. Danger pairs red text with a tinted red border and hover fill. Disabled controls reduce to 40% opacity. |
| Inputs | `.input` uses a surface fill, strong border, 10px horizontal padding, and a visible label. Focus uses an accent border and a 2px accent ring at 25% opacity. Shared keyboard focus for links, buttons, and disclosure summaries uses a 2px accent outline with a 2px offset. Numeric mark fields pair score and maximum around a slash and show the assessment weight nearby. |
| Panels and notices | `.panel` groups related controls or data. Use `.panel-pad` for padded sections and `.inset` for values or controls inside a panel. Status notices use a tinted fill and border matched to the status text. |
| Chips | `.chip` is a compact 12px label with a raised fill and quiet border. Use it for short metadata such as a subject's scaling note. |
| Navigation | Desktop links pair 18px Lucide icons with a text label. The active row has a pale fill and heavier text. Mobile items pair 20px icons with 11px labels. The active item uses accent text, a tinted fill, and a 2px top marker. Both views use `aria-current="page"`. |
| Switchers | `.seg` wraps compact mode buttons on a raised track with a 4px gap. The selected item uses a surface fill and a small shadow. The Subjects view switch uses an accent underline and heavier text for its selected mode. |
| Disclosures and tables | Disclosure summaries use a right-aligned 16px chevron that rotates on open. `.table-clean` uses a tinted header and horizontal row rules. Keep table labels and aligned figures legible as the layout compresses. |
| Semester summary | The Subjects summary puts the SGPA or range beside the semester name, credit count, progress segments, and target. It shows an em dash before marks are entered, a labeled range for partial data, and the calculated SGPA when complete. Count labels accompany the progress segments. |
| Dialogs | Support dialogs sit at the bottom on phones and center from 640px. They use a bordered surface, 20px padding, an icon close button, and a viewport-constrained scrolling body. |

## Do's and Don'ts

### Do

- Do use theme tokens for shared UI and review them in light, dark, and pure black.
- Do use `.num` for comparable figures and keep the unit, target, or estimate label near the value.
- Do reuse the shared panel, button, input, and disclosure classes and keep their focus and selected states.
- Do use text or an icon alongside color for grades, warnings, and validation.

### Don't

- Don't reuse grade colors as generic decoration. Each color represents a grade.
- Don't apply menu elevation to routine panels or to nested data blocks.
- Don't replace the active navigation state with text color alone. Keep its fill and the mobile top indicator.
