import { useState } from 'react';
import { Save, X } from 'lucide-react';

export default function SavedExamPlans({ rows, sgpa, credits }) {
  const storageKey = 'pes_exam_plans_v1:' + JSON.stringify(rows.map(row => [row.id, row.name]));
  const [plans, setPlans] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem(storageKey));
      if (Array.isArray(saved)) return [0, 1].map(i => Array.isArray(saved[i]?.rows) ? saved[i] : null);
    } catch { /* New or unavailable local storage. */ }
    return [null, null];
  });
  const [name, setName] = useState('');
  const [message, setMessage] = useState('');
  const next = plans.indexOf(null);

  function update(slot, snapshot) {
    const updated = plans.map((old, i) => i === slot ? snapshot : old);
    setPlans(updated);
    try {
      localStorage.setItem(storageKey, JSON.stringify(updated));
      setMessage(snapshot ? snapshot.name + ' saved on this device.' : 'Plan removed.');
    } catch { setMessage('Changes are available for this visit. Device storage is unavailable.'); }
  }

  function save(slot) {
    const title = name.trim() || plans[slot]?.name || (slot === 0 ? 'Plan A' : 'Plan B');
    update(slot, { name: title, sgpa, credits, rows });
    setName('');
  }

  const bothSaved = plans.every(Boolean);
  const delta = bothSaved ? Number(plans[1].sgpa) - Number(plans[0].sgpa) : 0;
  const changed = bothSaved ? plans[0].rows.filter((row, i) => {
    const other = plans[1].rows[i];
    return row.grade !== other?.grade || row.requirement !== other?.requirement || row.credits !== other?.credits;
  }) : [];

  return <section className="space-y-4 border-t border-line pt-5" aria-label="Saved exam plans">
    <h3 className="text-lg font-semibold">Saved plans</h3>
    <form className="flex flex-wrap items-end gap-2" onSubmit={event => { event.preventDefault(); if (next >= 0 && credits) save(next); }}>
      <label className="min-w-0 flex-1"><span className="label">Plan name</span>
        <input className="input" maxLength={48} placeholder={next === 0 ? 'Plan A' : next === 1 ? 'Plan B' : 'Keep current name'} value={name} onChange={e => setName(e.target.value)} /></label>
      {next >= 0 && <button className="btn btn-primary" disabled={!credits}><Save className="h-4 w-4" />Save draft</button>}
    </form>
    <div className="grid gap-3 sm:grid-cols-2">
      {plans.map((plan, i) => <div className="plan-slot" key={i}>
        {plan ? <>
          <div className="flex items-center justify-between gap-2"><h4 className="break-words font-semibold">{plan.name}</h4>
            <button type="button" aria-label={'Remove ' + plan.name} className="btn btn-ghost btn-sm" onClick={() => update(i, null)}><X className="h-4 w-4" /></button></div>
          <div className="flex items-baseline gap-2"><strong className="num text-3xl">{plan.sgpa}</strong><span className="text-xs text-ink-2">SGPA · {plan.credits} credits</span></div>
          <button type="button" className="btn btn-secondary btn-sm mt-3" disabled={!credits} onClick={() => save(i)}>Replace with draft</button>
        </> : <p className="text-sm text-ink-3">{i === 0 ? 'Save your first set of grades here.' : 'Save a second set to see the difference.'}</p>}
      </div>)}
    </div>
    <p role="status" className="text-xs text-ink-2 empty:hidden">{message}</p>
    {bothSaved && <>
      <h4 className="font-semibold">{plans[1].name} vs {plans[0].name} <span className="num ml-2 text-accent">{delta > 0 ? '+' : ''}{delta.toFixed(2)} SGPA</span></h4>
      {plans[0].credits !== plans[1].credits && <p className="notice notice-warn">These plans include different credit totals.</p>}
      {changed.length ? <div>
        <div role="table" aria-label="Differences between saved plans">
        <div role="row" className="plan-line text-xs text-ink-3"><span role="columnheader">Changed subject</span><strong role="columnheader">{plans[0].name}</strong><strong role="columnheader">{plans[1].name}</strong></div>
        {changed.map(row => <div role="row" key={row.id} className="plan-line text-sm">
          <span role="rowheader">{row.name}</span>
          {plans.map((plan, i) => {
            const item = plan.rows.find(subject => subject.id === row.id);
            return <div role="cell" key={i}><strong>{item?.grade || '—'}</strong><small className="block text-ink-2">{item?.requirement}</small></div>;
          })}
        </div>)}
        </div>
        <p className="mt-3 text-xs text-ink-3">ESA targets use the marks and projected internals at the time each plan was saved. An empty assignment or lab is projected at full marks.</p>
      </div> : <p className="text-sm text-ink-2">Both plans have the same subject grades and ESA requirements.</p>}
    </>}
  </section>;
}
