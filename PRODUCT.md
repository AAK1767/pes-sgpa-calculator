# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

PES University students use PESU Perch throughout the semester to estimate grades, plan attendance, and get things done in PESU Academy. Students at other colleges can use the manual calculator with editable subjects, assessment weights, and grading schemes.

## Product Purpose

Give students one place to work out where they stand, plan what to do next, and use the academic information they already get from PESU Academy. Grade planning, attendance planning, and PESU Academy tools are equally important. A student should be able to turn partial marks into an exam plan, check the attendance impact of missing a class, or find and use current Academy information.

## Positioning

PESU Perch is an independent companion for PES University students. It combines PES-specific grading and semester presets, attendance projections based on a student's timetable and academic calendar, and Academy workflows for results, exam seating, and course materials. Manual entry supports the core calculations without requiring an Academy account.

## Operating Context

- Students plan before all marks are available. The calculator uses entered ISA, ESA, assignment, and lab marks, and can estimate missing marks to project grades and SGPA. Students can work backward from an SGPA target to ESA scores or use completed semesters and credits to plan a CGPA target.
- Students can enter held and attended classes manually or connect PESU Academy to plan around their timetable and calendar. The attendance tools show the effect of attending or missing classes against a baseline and a buffer target.
- Signed-in Academy workflows include syncing academic information, previewing and importing published results, checking exam seating, downloading and combining course materials, and practising or exporting MCQs from course units.

## Capabilities and Constraints

- Preserve existing calculation and application logic unless the maintainer explicitly requests a change. This includes grading rules, component scaling, rounding, credit weighting, projection assumptions, and existing workflow behavior.
- Ask the maintainer before removing any existing feature.
- Keep manual calculations available without sign-in. Calculator inputs and settings are saved in the browser, core tools support offline use, and students can export or restore a JSON backup.
- Live Academy data depends on a connection and a valid session. Backups exclude Academy sign-in and cached portal data.
- Keep the existing estimate and freshness labels. The result import preview identifies reconstructed ESA marks as estimates, and the Academy view identifies saved provisional results.

## Brand Commitments

Use PESU Perch as the product name and refer to PESU Calculator as the former name when introducing the rebrand. The app is unofficial and independent of PES University. Use familiar student terminology such as ISA, ESA, SGPA, CGPA, and PESU Academy where it identifies a real assessment, measure, or service.

## Evidence on Hand

- [README.md](README.md) records supported workflows, semester presets, grading schemes, and data handling.
- [CALCULATION_GUIDE.md](CALCULATION_GUIDE.md) documents formulas and worked examples. [The public calculator guide](public/calculator-guide.html) gives student-facing examples and links to the tools.
- [The in-app guide](src/tabs/GuideTab.jsx) documents current workflow details, including course materials, MCQs, and backups.

## Product Principles

- Give grades, attendance, and Academy tasks equal standing in product decisions.
- Help students act on the information they have. Show the assumptions behind a projection and the inputs students can change.
- Keep manual planning useful on its own. Use Academy data to save entry work and support timetable-aware planning.
- Preserve the calculations and workflows students rely on. Get approval before removing a feature.
