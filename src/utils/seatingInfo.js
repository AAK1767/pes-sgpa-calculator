const STATUS_ORDER = ['in-progress', 'upcoming', 'completed', 'time-unavailable'];

function examStatus(exam, now) {
  if (!Number.isFinite(exam.startsAt)) return 'time-unavailable';
  if (now < exam.startsAt) return 'upcoming';
  if (!Number.isFinite(exam.endsAt)) return 'time-unavailable';
  return now < exam.endsAt ? 'in-progress' : 'completed';
}

export function orderSeatingExams(entries, now) {
  return entries.map((exam) => ({ ...exam, status: examStatus(exam, now) })).sort((a, b) => {
    const statusOrder = STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status);
    if (statusOrder !== 0) return statusOrder;
    if (a.status === 'time-unavailable') return 0;
    return a.status === 'completed' ? b.startsAt - a.startsAt : a.startsAt - b.startsAt;
  });
}

export function nextSeatingChange(entries, now) {
  let next = Infinity;
  for (const { startsAt, endsAt } of entries) {
    if (startsAt > now && startsAt < next) next = startsAt;
    if (endsAt > now && endsAt < next) next = endsAt;
  }
  return next;
}
