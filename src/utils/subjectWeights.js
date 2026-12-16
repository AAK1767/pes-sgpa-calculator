import { seWeights } from "../constants/presets";

// Templates keep independent ISA weights and a combined legacy isaWeight.
export function changeWeight(subject, key, value) {
  const next = { ...subject, weightsEdited: true, showSeUpdate: false };
  const isIsa = key === "isa1" || key === "isa2";
  if (subject.customConfig) {
    const weights = { ...subject.customConfig.weights, [key]: value };
    next.customConfig = { ...subject.customConfig, weights };
    if (isIsa) next.isaWeight = (weights.isa1 ?? 0) + (weights.isa2 ?? 0);
  } else if (isIsa) {
    next.isaWeight = value;
  }
  if (!isIsa) next[key + "Weight"] = value;
  return next;
}

export function withSeWeights(subject) {
  const next = { ...subject, ...seWeights, hasIsa1: true, hasIsa2: true, weightsEdited: true };
  if (subject.customConfig) {
    next.isaWeight = seWeights.isaWeight * 2;
    next.customConfig = {
      ...subject.customConfig,
      weights: {
        isa1: seWeights.isaWeight, isa2: seWeights.isaWeight,
        assignment: seWeights.assignmentWeight, esa: seWeights.esaWeight, lab: 0,
      },
    };
  }
  return next;
}

export function restoreWeights(subject, entry) {
  const weights = subject.customConfig?.weights;
  const labels = subject.customConfig?.labels;
  // Older templates picked the first heaviest component as the exam.
  // Move each score and its raw maximum with its label when the two were reversed.
  if (/^(final exam|esa)$/i.test(labels?.assignment?.trim())
      && /^assignment$/i.test(labels?.esa?.trim())
      && weights.assignment === weights.esa && !subject.weightsEdited) {
    const swap = object => ({ ...object, assignment: object.esa, esa: object.assignment });
    const swapMax = object => ({ ...object, assignmentMax: object.esaMax, esaMax: object.assignmentMax });
    return {
      subject: { ...swapMax(subject), customConfig: { ...subject.customConfig, labels: swap(labels) } },
      entry: entry && swapMax(swap(entry)),
    };
  }
  const oldSe = /^(software\s+engineering|se)$/i.test(String(subject.name).trim())
    && !subject.weightsEdited && !subject.hasLab && subject.hasAssignment
    && subject.hasIsa1 !== false && subject.hasIsa2 !== false
    && (weights?.isa1 ?? subject.isaWeight) === 20
    && (weights?.isa2 ?? subject.isaWeight) === 20
    && (weights?.assignment ?? subject.assignmentWeight) === 10
    && subject.esaWeight === 50;
  if (!oldSe) return { subject, entry };

  // Only replace the old default maximum. Keep other raw scales and marks intact.
  const next = withSeWeights(subject);
  if (subject.assignmentMax && subject.assignmentMax !== 10) {
    next.assignmentMax = subject.assignmentMax;
  }
  return {
    subject: { ...next, showSeUpdate: true },
    entry: Number(entry?.assignmentMax) === 10
      ? { ...entry, assignmentMax: next.assignmentMax }
      : entry,
  };
}
