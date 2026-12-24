import { RefreshCw } from 'lucide-react';
import { useId } from 'react';

export default function AcademySyncButton({ signInHref, onSync, syncing, disabled, label = 'Sync from PESU' }) {
  const helpId = useId();
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
      {signInHref ? (
        <a href={signInHref} aria-describedby={helpId} className="btn btn-secondary min-h-[44px]">
          <RefreshCw size={16} aria-hidden="true" /> {label}
        </a>
      ) : (
        <button type="button" onClick={onSync} disabled={syncing || disabled} aria-describedby={helpId} className="btn btn-secondary min-h-[44px]">
          <RefreshCw size={16} className={syncing ? 'animate-spin' : ''} aria-hidden="true" />
          {syncing ? 'Syncing…' : label}
        </button>
      )}
      <p id={helpId} className="text-xs text-ink-2">If it still doesn’t sync, sign out and sign back in.</p>
    </div>
  );
}
