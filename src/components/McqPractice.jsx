import { memo } from 'react';
import { ChevronDown, Download } from 'lucide-react';

const Content = memo(function Content({ value }) {
  if (typeof value === 'string') return <span className="whitespace-pre-wrap break-words">{value}</span>;
  return <div className="min-w-0 overflow-x-auto break-words" ref={node => {
    if (node) node.replaceChildren(value.fragment.cloneNode(true));
  }} />;
});

function Topic({ topic, update }) {
  const { choices = {}, checked = false, start } = topic;
  const graded = topic.questions.filter(question => question.answer !== 'Unavailable');
  const score = topic.questions.filter((question, i) => choices[i]?.join(', ') === question.answer).length;
  const attempted = Object.values(choices).filter(selection => selection.length).length;

  function choose(index, letter, multiple) {
    const selected = choices[index] || [];
    const toggled = selected.includes(letter) ? selected.filter(item => item !== letter) : [...selected, letter].sort();
    update({ choices: { ...choices, [index]: multiple ? toggled : [letter] } });
  }

  return (
    <details className="disclosure">
      <summary className="min-h-12 scroll-mt-24 py-2 !text-ink">
        <span className="min-w-0 flex-1 break-words">{topic.title}</span>
        <span className="shrink-0 text-xs text-ink-2">{checked ? score + '/' + graded.length + ' correct' : attempted + '/' + topic.questions.length + ' answered'}</span>
        <ChevronDown className="chev" aria-hidden="true" />
      </summary>
      {topic.questions.map((question, index) => {
        const selected = choices[index] || [];
        const available = question.answer !== 'Unavailable';
        const correct = selected.join(', ') === question.answer;
        return (
          <fieldset key={index} className="mb-4 min-w-0" disabled={checked} aria-labelledby={'mcq-' + (start + index)}>
            <div className="mb-2 flex gap-2 font-medium" id={'mcq-' + (start + index)}>
              <span>{start + index}.</span><Content value={question.prompt} />
            </div>
            {question.multiple && <p className="mb-1 text-xs text-ink-2">Select all that apply.</p>}
            {question.options.map((option, i) => {
              const letter = String.fromCharCode(65 + i);
              const answer = checked && question.answer.split(', ').includes(letter);
              return (
                <label key={letter} className={'flex min-h-10 items-start gap-2 rounded-md px-2 py-2 ' +
                  (answer ? 'bg-good/10 text-good' : 'hover:bg-raised')}>
                  <input className="mt-1 shrink-0" type={question.multiple ? 'checkbox' : 'radio'}
                    name={'mcq-' + (start + index)} checked={selected.includes(letter)}
                    onChange={() => choose(index, letter, question.multiple)} />
                  <span>{letter}.</span><Content value={option} />
                </label>
              );
            })}
            {checked && <p className="mt-1 font-medium">
              {available ? (correct ? 'Correct' : 'Correct answer · ' + question.answer) : 'PESU did not provide an answer.'}
            </p>}
          </fieldset>
        );
      })}
      <div className="mb-4 flex flex-wrap items-center gap-3">
        {checked ? <>
          <p role="status">{score} of {graded.length} correct{graded.length < topic.questions.length && ' · Unavailable answers excluded'}</p>
          <button className="btn btn-secondary" onClick={event => {
            update({ choices: {}, checked: false });
            const summary = event.currentTarget.closest('details').querySelector('summary');
            summary.focus({ preventScroll: true });
            summary.scrollIntoView({ block: 'start' });
          }}>Try again</button>
        </> : <button className="btn btn-primary" onClick={() => update({ checked: true })}>Check answers</button>}
      </div>
    </details>
  );
}

export default function McqPractice({ quiz, scan, download, update }) {
  if (!quiz) return <button className="btn btn-primary" onClick={() => scan()}>Find MCQs</button>;
  const { topics, failures } = quiz;
  const questions = topics.flatMap(topic => topic.questions);
  const missing = questions.filter(question => question.answer === 'Unavailable').length;
  return (
    <div className="min-w-0 space-y-3">
      <p className="text-ink-2">
        {questions.length ? questions.length + (questions.length === 1 ? ' question in ' : ' questions across ') + topics.length + (topics.length === 1 ? ' topic.' : ' topics.') :
          failures.length ? 'The scan is incomplete.' : 'No MCQs in this unit.'}
        {missing > 0 && ' PESU did not provide ' + missing + (missing === 1 ? ' answer.' : ' answers.')}
      </p>
      {!!topics.length && <>
        <p className="text-xs text-ink-2">Open a topic to practise. Answers are checked locally and cleared when you leave PESU Academy or reload.</p>
        <div className="divide-y divide-line border-y border-line">
          {topics.map(topic => <Topic key={topic.id} topic={topic} update={changes => update(topic.id, changes)} />)}
        </div>
      </>}
      <div className="flex flex-wrap gap-2">
        {failures.length ? <button className="btn btn-secondary" onClick={() => scan(true)}>Retry failed topics ({failures.length})</button>
          : !!topics.length && <button className="btn btn-primary" onClick={download}>
            <Download size={16} className="shrink-0" />Download MCQs + answer key (PDF)
          </button>}
        <button className="btn btn-secondary" onClick={() => scan()}>Rescan MCQs</button>
      </div>
      {!!failures.length && <p className="text-xs text-ink-2">Retry missing topics before exporting the complete unit.</p>}
    </div>
  );
}
