import React, { useEffect, useRef, useState } from 'react';
import { X, Star, CheckCircle2 } from 'lucide-react';
import { trackEvent } from '../utils/analytics';

function ModalFrame({ title, onClose, returnFocusTo, children, width = 'max-w-sm' }) {
  const dialogRef = useRef(null);
  const closeRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    dialog.showModal();
    closeRef.current.focus();
    return () => {
      dialog.close();
      if (returnFocusTo?.isConnected) returnFocusTo.focus({ preventScroll: true });
    };
  }, [returnFocusTo]);

  const wrapTab = (event) => {
    event.stopPropagation();
    if (event.key !== 'Tab') return;
    const controls = [...event.currentTarget.querySelectorAll('button, input, textarea')]
      .filter(control => !control.disabled);
    const first = controls[0];
    const last = controls.at(-1);
    if (document.activeElement === (event.shiftKey ? first : last)) {
      event.preventDefault();
      (event.shiftKey ? last : first).focus();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-label={title}
      className="support-dialog fixed inset-0 m-0 h-full max-h-none w-full max-w-none overflow-hidden bg-transparent p-0 text-ink backdrop:bg-black/60"
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onKeyDown={wrapTab}
    >
      <div
        className="flex h-full items-end justify-center sm:items-center"
        onClick={(event) => { if (event.target === event.currentTarget) onClose(); }}
      >
        <div
          className={`relative max-h-[95dvh] w-full overflow-y-auto overscroll-contain ${width} rounded-t-xl border border-line bg-surface p-5 sm:mx-4 sm:rounded-xl`}
          style={{ paddingBottom: 'max(env(safe-area-inset-bottom), 20px)' }}
        >
          <button ref={closeRef} type="button" onClick={onClose} className="btn btn-ghost !absolute right-2 top-2 !min-h-0 !p-2" aria-label="Close">
            <X className="h-4 w-4" />
          </button>
          <h2 className="pr-8 text-base font-semibold text-ink">{title}</h2>
          {children}
        </div>
      </div>
    </dialog>
  );
}

export function ToffeeModal({ onClose, returnFocusTo }) {
  return (
    <ModalFrame title="Buy me a toffee" onClose={onClose} returnFocusTo={returnFocusTo} width="max-w-xs">
      <p className="mt-1 text-sm text-ink-2">
        If this tool helped you out, support it with whatever you like. Totally optional.
      </p>
      <div className="mt-4 flex justify-center">
        <div className="inline-block rounded-lg bg-white p-3">
          <img
            src="/upi-qr.png"
            alt="UPI QR code"
            className="h-48 w-48 object-contain"
            onError={(e) => {
              e.target.style.display = 'none';
              e.target.nextSibling.style.display = 'block';
            }}
          />
          <p className="hidden text-xs text-neutral-500">QR code not found. Add upi-qr.png to /public.</p>
        </div>
      </div>
      <p className="mt-3 text-center text-xs text-ink-3">Scan with any UPI app</p>
    </ModalFrame>
  );
}

export function FeedbackModal({ onClose, returnFocusTo }) {
  return (
    <ModalFrame title="Send feedback" onClose={onClose} returnFocusTo={returnFocusTo}>
      <FeedbackForm />
    </ModalFrame>
  );
}

export function FeedbackForm() {
  const id = React.useId();
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [rating, setRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [status, setStatus] = useState('idle'); // 'idle' | 'submitting' | 'success' | 'error'

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!text.trim()) return;

    const email = e.currentTarget.elements.replyEmail.value.trim();
    setStatus('submitting');
    try {
      const response = await fetch('/api/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: name.trim(),
          ...(email && { email }),
          feedback: text.trim(),
          rating,
        }),
      });

      if (response.ok) {
        trackEvent('feedback_submitted', {
          rating,
          has_name: !!name.trim(),
          feedback_length: text.trim().length,
          status: 'success',
        });
        setStatus('success');
        setName('');
        setText('');
        setRating(0);
      } else {
        trackEvent('feedback_submitted', { status: 'failed' });
        setStatus('error');
      }
    } catch {
      trackEvent('feedback_submitted', { status: 'failed' });
      setStatus('error');
    }
  };

  return (
    <>
      <p className="mt-1 text-sm text-ink-2">
        Found a bug or have an idea? This goes straight to the developer.
      </p>

      {status === 'success' ? (
        <div className="notice notice-good mt-4 text-center">
          <CheckCircle2 className="mx-auto mb-1 h-5 w-5" />
          <p className="font-medium">Feedback sent. Thank you!</p>
          <button type="button" onClick={() => setStatus('idle')} className="mt-2 text-sm underline">
            Send more feedback
          </button>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="mt-4 space-y-4">
          <div>
            <span className="label">Rating (optional)</span>
            <div className="flex items-center gap-0.5">
              {[1, 2, 3, 4, 5].map((star) => (
                <button
                  key={star}
                  type="button"
                  onClick={() => setRating(rating === star ? 0 : star)}
                  onMouseEnter={() => setHoverRating(star)}
                  onMouseLeave={() => setHoverRating(0)}
                  className="rounded p-1"
                  aria-label={`${star} star${star > 1 ? 's' : ''}`}
                  aria-pressed={star <= rating}
                >
                  <Star className={`h-5 w-5 transition-colors ${star <= (hoverRating || rating) ? 'fill-warn text-warn' : 'text-ink-3'}`} />
                </button>
              ))}
            </div>
          </div>

          <div>
            <label htmlFor={id + '-name'} className="label">Name (optional)</label>
            <input id={id + '-name'} type="text" maxLength={100} placeholder="Anonymous" value={name} onChange={(e) => setName(e.target.value)} className="input" />
          </div>

          <div>
            <label htmlFor={id + '-msg'} className="label">Message</label>
            <textarea
              id={id + '-msg'}
              required
              rows={4}
              maxLength={2000}
              placeholder="What should be better?"
              value={text}
              onChange={(e) => setText(e.target.value)}
              className="input resize-none"
            />
          </div>

          <div>
            <label htmlFor={id + '-email'} className="label">Email (optional)</label>
            <input
              id={id + '-email'}
              name="replyEmail"
              type="email"
              pattern=".+@.+[.].+"
              title="Enter an address such as name@example.com"
              maxLength={254}
              autoComplete="off"
              aria-describedby={id + '-privacy'}
              className="input"
            />
            <p id={id + '-privacy'} className="mt-1 text-xs text-ink-2">
              Enter your email if you want a reply.
            </p>
          </div>

          {status === 'error' && <p className="text-sm text-bad">Couldn&apos;t send that. Please try again.</p>}

          <button type="submit" disabled={status === 'submitting' || !text.trim()} className="btn btn-primary w-full">
            {status === 'submitting' ? 'Sending…' : 'Send feedback'}
          </button>
        </form>
      )}
    </>
  );
}
