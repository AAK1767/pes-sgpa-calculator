import { expect, it } from "vitest";
import { getFinalIsaSummary, getSubjectMetrics } from "./calculations";
import { changeWeight, restoreWeights, withSeWeights } from "./subjectWeights";

const legacy = {
  id: 1, name: "Software Engineering", hasAssignment: true, hasLab: false,
  isaWeight: 20, assignmentWeight: 10, esaWeight: 50,
};
const template = {
  ...legacy, name: "My course", isaWeight: 40,
  customConfig: {
    labels: { isa1: "Quiz", isa2: "Test", assignment: "Project", esa: "Final Exam" },
    weights: { isa1: 15, isa2: 25, assignment: 10, esa: 50, lab: 0 },
  },
};

it("upgrades saved SE defaults once without changing entered marks", () => {
  const saved = restoreWeights(legacy, { assignment: 9, assignmentMax: "10", esa: 80 });
  expect(saved.entry).toEqual({ assignment: 9, assignmentMax: 40, esa: 80 });
  expect(saved.subject).toMatchObject({ isaWeight: 10, assignmentWeight: 40, esaWeight: 40 });
  expect(saved.subject.showSeUpdate).toBe(true);
  const dismissed = { ...saved.subject, showSeUpdate: false };
  expect(restoreWeights(dismissed, saved.entry).subject.showSeUpdate).toBe(false);
  expect(restoreWeights(saved.subject, saved.entry)).toEqual(saved);
  expect(restoreWeights({ ...legacy, name: "SE" }, { assignmentMax: 75 }).entry.assignmentMax).toBe(75);
});

it("leaves unrelated subjects and intentional edits alone", () => {
  for (const subject of [
    { ...legacy, name: "Physics" }, { ...legacy, esaWeight: 45 },
    { ...legacy, hasLab: true }, changeWeight(legacy, "esa", 50),
  ]) expect(restoreWeights(subject).subject).toBe(subject);
});

it("uses independently edited template weights in the summary and score", () => {
  let subject = changeWeight(template, "isa1", 5);
  subject = changeWeight(subject, "assignment", 30);
  subject = changeWeight(subject, "esa", 40);
  const marks = { 1: { isa1: 40, isa2: 20, assignment: 10, esa: 50 } };
  expect(getFinalIsaSummary(subject, marks)).toMatchObject({ isa1: 5, isa2: 12.5, total: 47.5, max: 60 });
  expect(getSubjectMetrics(subject, marks)).toMatchObject({ finalScore: 68, esaRounded: 20 });
  expect(subject.customConfig.weights.esa).toBe(40);
});

it("applies SE to any template while keeping labels and excluding lab marks", () => {
  const subject = withSeWeights({ ...template, hasLab: true, labWeight: 20 });
  expect(subject.customConfig.labels).toEqual(template.customConfig.labels);
  expect(getSubjectMetrics(subject, { 1: {
    isa1: 40, isa2: 40, assignment: 40, esa: 75, lab: 20,
  } })).toMatchObject({ cieRounded: 60, esaRounded: 30, labRounded: 0, finalScore: 90 });
});

it("repairs a saved template where the assignment won a tie with the exam", () => {
  const { subject, entry } = restoreWeights({
    ...template, assignmentMax: 100, esaMax: 40, esaWeight: 40, assignmentWeight: 40,
    customConfig: {
      labels: { assignment: "Final Exam", esa: "Assignment" },
      weights: { isa1: 10, isa2: 10, assignment: 40, esa: 40 },
    },
  }, { assignment: 80, esa: 30, esaMax: 40 });
  expect(subject.customConfig.labels.esa).toBe("Final Exam");
  expect(entry).toMatchObject({ assignment: 30, assignmentMax: 40, esa: 80 });
  expect(getSubjectMetrics(subject, { 1: entry })).toMatchObject({ cieRounded: 30, esaRounded: 32 });
});
