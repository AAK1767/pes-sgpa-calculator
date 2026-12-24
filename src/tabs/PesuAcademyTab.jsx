import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LogIn, LogOut, Eye, EyeOff, Loader2, ShieldCheck,
  ArrowRight, Github, ChevronDown, Check,
} from 'lucide-react';
import { trackEvent } from '../utils/analytics';
import { mapProfileToPreset } from '../utils/pesuMapping';
import { clearPESUStorage, PESU_USERNAME_KEY, readFreshPESUStorage } from '../utils/pesuStorage';
import { accountHref, MATERIALS_LINK, PAGES, SUBJECTS_FROM_ACADEMY } from '../constants/navigation';
import AcademySyncButton from '../components/AcademySyncButton';
import { PortalData } from '../components/PesuPortalData';
import CourseMaterials from '../components/CourseMaterials';

// Fields we know how to show from a PESUAuth profile, in display order.
// Only the ones actually present in the response are rendered.
const PROFILE_FIELDS = [
  { key: 'name', label: 'Name' },
  { key: 'srn', label: 'SRN' },
  { key: 'prn', label: 'PRN' },
  { key: 'program', label: 'Program' },
  { key: 'branch', label: 'Branch' },
  { key: 'semester', label: 'Semester' },
  { key: 'section', label: 'Section' },
  { key: 'campus', label: 'Campus' },
  { key: 'email', label: 'Email' },
  { key: 'phone', label: 'Phone' },
];

const PORTAL_SIGN_IN = {
  materials: { title: 'Sign in to access course materials', sectionId: 'materials-section' },
  provisional: { title: 'Sign in to refresh provisional results', sectionId: 'results-section' },
  seating: { title: 'Sign in to refresh seating info', sectionId: 'seating-section' },
};

function formatLastSynced(iso) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    return d.toLocaleString([], {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

async function loadPesuProfile(username, password) {
  try {
    const response = await fetch('/api/pesu-auth', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password, profile: true }),
      signal: AbortSignal.timeout(12000),
    });
    if (!response.ok) return null;
    const data = await response.json();
    return data.status !== false && data.profile && Object.keys(data.profile).length ? data.profile : null;
  } catch {
    return null;
  }
}

function PasswordField({ id, value, onChange, disabled, show, onToggle, placeholder }) {
  return (
    <div className="relative">
      <input
        id={id}
        type={show ? 'text' : 'password'}
        autoComplete="current-password"
        placeholder={placeholder}
        value={value}
        onChange={onChange}
        disabled={disabled}
        className="input pr-10"
      />
      <button
        type="button"
        onClick={onToggle}
        aria-label={show ? 'Hide password' : 'Show password'}
        className="absolute right-2 top-1/2 -translate-y-1/2 p-1 text-ink-3 hover:text-ink"
      >
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
}

function AcademySignInForm({ initialUsername, title, readOnly, isSigningIn, isSigningOut, portalError, errorMsg, onSubmit, onCancel }) {
  const [username, setUsername] = useState(initialUsername);
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const busy = isSigningIn || isSigningOut;

  return (
    <section className="panel panel-pad max-w-md">
      <h2 className="text-base font-semibold">{title}</h2>
      <form className="mt-4 space-y-4" onSubmit={(event) => {
        event.preventDefault();
        onSubmit(username.trim(), password);
      }}>
        <div>
          <label htmlFor="pesu-username" className="label">SRN or PRN</label>
          <input
            id="pesu-username"
            type="text"
            autoComplete="username"
            placeholder="e.g. PES1UG23CS001"
            value={username}
            onChange={(event) => setUsername(event.target.value)}
            readOnly={readOnly}
            disabled={busy}
            className="input"
          />
        </div>
        <div>
          <label htmlFor="pesu-password" className="label">Password</label>
          <PasswordField
            id="pesu-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
            disabled={busy}
            show={showPassword}
            onToggle={() => setShowPassword((show) => !show)}
            placeholder="Academy password"
          />
        </div>
        {portalError && !isSigningIn && <p className="notice notice-info text-xs" role="status">{portalError}</p>}
        {errorMsg && <p className="notice notice-bad text-xs" role="alert">{errorMsg}</p>}
        <button type="submit" disabled={busy || !username.trim() || !password} className="btn btn-primary w-full">
          {isSigningIn ? <><Loader2 className="h-4 w-4 animate-spin" /> Signing in…</> : <><LogIn className="h-4 w-4" /> Sign in</>}
        </button>
        {onCancel && (
          <button type="button" onClick={onCancel} disabled={busy} className="btn btn-secondary w-full">Cancel</button>
        )}
        <p className="flex items-start gap-2 text-xs leading-relaxed text-ink-3">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
          <span>Your session syncs when you open PESU Account, Attendance or PESU Academy. PESU may ask you to sign in again. You can sign out anytime, and the app never stores your password.</span>
        </p>
      </form>
    </section>
  );
}

export default function PesuAcademyTab({
  account, onReturnFromAccount, openMaterials, academyResource, fromSubjects, loadPreset, setActiveTab, onSendToPlanner, subjects, marks, onImportResults,
  pesuProfile: profile, setPesuProfile, portalData, setPortalData, lastSynced, setLastSynced,
  pesuSync,
}) {
  const [username, setUsername] = useState(() => readFreshPESUStorage(PESU_USERNAME_KEY) || '');
  const focusOnReturn = useRef(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [loadedPreset, setLoadedPreset] = useState('');
  const [viewChoice, setViewChoice] = useState(null);
  const [materialsSession, setMaterialsSession] = useState(0);
  const { sessionStatus, portalStatus, portalError, syncPortal, refreshPortal, resetPortalSync, cancelPortalSync } = pesuSync;

  const resetPESUView = useCallback(() => {
    resetPortalSync();
    setUsername('');
    setPesuProfile(null);
    setPortalData(null);
    setLastSynced('');
    setErrorMsg('');
    setLoadedPreset('');
    setViewChoice(null);
  }, [resetPortalSync, setLastSynced, setPesuProfile, setPortalData]);

  useEffect(() => {
    function onStorage(event) {
      if (event.key === PESU_USERNAME_KEY && event.oldValue && event.newValue !== event.oldValue) {
        resetPESUView();
      }
    }

    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, [resetPESUView]);

  const mapping = useMemo(() => (profile ? mapProfileToPreset(profile) : null), [profile]);

  const presentFields = useMemo(() => {
    if (!profile) return [];
    return PROFILE_FIELDS.filter(({ key }) => {
      const v = profile[key];
      return v !== undefined && v !== null && String(v).trim() !== '' && String(v).trim().toUpperCase() !== 'NA';
    });
  }, [profile]);

  const signInFor = profile ? account?.resource : undefined;
  const returnHref = account?.returnHref;
  const cancelHref = account?.cancelHref;
  const signInTitle = PORTAL_SIGN_IN[signInFor]?.title
    || (returnHref?.split('?')[0] === MATERIALS_LINK.href ? PORTAL_SIGN_IN.materials.title : 'Sign in to PESU Academy');

  const handleSubmit = async (user, pass) => {
    if (!user || !pass || isSigningIn) return;
    const signInHash = window.location.hash;
    setIsSigningIn(true);
    setErrorMsg('');

    try {
      if (signInFor) {
        cancelPortalSync();
        const refreshed = await syncPortal(user, { password: pass, webResource: signInFor });
        if (refreshed && signInFor === 'materials') setMaterialsSession((session) => session + 1);
        if (refreshed && returnHref && window.location.hash === signInHash) {
          focusOnReturn.current = PORTAL_SIGN_IN[signInFor].sectionId;
          onReturnFromAccount(returnHref);
        }
        return;
      }

      const fetchedProfile = await loadPesuProfile(user, pass);
      cancelPortalSync();
      const signedIn = await syncPortal(user, {
        password: pass,
        onSignIn: (data) => {
          const sameAccount = localStorage.getItem(PESU_USERNAME_KEY) === user;
          if (!sameAccount) clearPESUStorage();
          const nextProfile = fetchedProfile || (sameAccount && profile) || {
            [/^PES\d{10}$/i.test(user) ? 'prn' : 'srn']: user,
            semester: data.attendance?.[0]?.semester,
          };
          localStorage.setItem('pesu_profile', JSON.stringify(nextProfile));
          localStorage.setItem(PESU_USERNAME_KEY, user);
          setUsername(user);
          setPesuProfile(nextProfile);
        },
      });
      if (signedIn) {
        setMaterialsSession((session) => session + 1);
        if (returnHref && window.location.hash === signInHash) onReturnFromAccount(returnHref);
      }
      trackEvent('pesu_login', { status: signedIn ? 'success' : 'failed' });
    } catch {
      setErrorMsg('Could not reach the login service. Please try again.');
      trackEvent('pesu_login', { status: 'network_error' });
    } finally {
      setIsSigningIn(false);
    }
  };

  const handleLogout = async () => {
    if (isSigningOut || isSigningIn) return;
    setIsSigningOut(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/pesu-portal', { method: 'DELETE' });
      if (!res.ok) throw new Error('Sign-out failed');
      resetPESUView();
      clearPESUStorage();
    } catch {
      setErrorMsg('Could not sign out. Check your connection and try again.');
    } finally {
      setIsSigningOut(false);
    }
  };

  const handlePrefill = (presetName) => {
    if (!presetName || !loadPreset(presetName)) return;
    trackEvent('pesu_prefill', { preset_name: presetName });
    if (fromSubjects) {
      onReturnFromAccount(SUBJECTS_FROM_ACADEMY);
      return;
    }
    setLoadedPreset(presetName);
  };

  const needsSignIn = sessionStatus === 'expired' || sessionStatus === 'sign-in-failed';
  const showSignIn = !profile || needsSignIn || !!signInFor;
  const isSyncing = portalStatus === 'loading';
  const hasCourseSemesters = Array.isArray(portalData?.attendance) && portalData.attendance.length > 0;
  const initialView = !academyResource || ['materials', 'provisional'].includes(academyResource) ? 'results' : academyResource;
  const activeView = viewChoice && viewChoice.section === academyResource ? viewChoice.view : initialView;
  const requestedTool = openMaterials || academyResource === 'provisional' ? academyResource : activeView;
  const accountSource = fromSubjects
    ? { materials: 'subjects-materials', provisional: 'subjects-provisional' }[academyResource] || 'subjects'
    : requestedTool === 'attendance' ? 'academy-attendance'
      : requestedTool === 'results' && !academyResource ? 'pesu' : requestedTool;

  useEffect(() => {
    if (account || !focusOnReturn.current) return;
    document.getElementById(focusOnReturn.current)?.focus();
    focusOnReturn.current = null;
  }, [account]);

  const openPortalSignIn = (section) => {
    setErrorMsg('');
    const source = fromSubjects ? { materials: 'subjects-materials', provisional: 'subjects-provisional' }[section] : undefined;
    window.location.hash = accountHref(source, section);
  };

  const cancelSignIn = () => {
    if (signInFor) focusOnReturn.current = `pesu-${signInFor}-sign-in`;
    setErrorMsg('');
    onReturnFromAccount(cancelHref);
  };

  return (
    <div className="space-y-4">

      {account && showSignIn && (
        <AcademySignInForm
          key={signInFor || username}
          initialUsername={username}
          title={signInTitle}
          readOnly={!!signInFor}
          isSigningIn={isSigningIn}
          isSigningOut={isSigningOut}
          portalError={needsSignIn || (signInFor && portalStatus === 'error') ? portalError : ''}
          errorMsg={errorMsg}
          onSubmit={handleSubmit}
          onCancel={cancelHref ? cancelSignIn : undefined}
        />
      )}

      {account && profile && (
          <section className="panel panel-pad">
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                {sessionStatus === 'active' && (
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-good/15 text-good">
                    <Check className="h-4 w-4" />
                  </span>
                )}
                <h2 className="text-base font-semibold text-ink">{sessionStatus === 'active' ? 'Signed in' : 'Saved PESU profile'}</h2>
                {lastSynced && (
                  <span className="chip">Synced {formatLastSynced(lastSynced)}</span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {!needsSignIn && <AcademySyncButton onSync={refreshPortal} syncing={isSyncing} disabled={isSigningIn || isSigningOut} />}
                <button type="button" onClick={handleLogout} disabled={isSigningIn || isSigningOut} className="btn btn-secondary btn-sm">
                  <LogOut className="h-3.5 w-3.5" /> {isSigningOut ? 'Signing out…' : 'Sign out'}
                </button>
                {returnHref && !showSignIn && (
                  <button type="button" onClick={() => onReturnFromAccount(returnHref)} className="btn btn-primary btn-sm">
                    Continue
                  </button>
                )}
              </div>
            </div>

            {!showSignIn && errorMsg && <div className="notice notice-bad mb-3 text-xs" role="alert">{errorMsg}</div>}
            {!needsSignIn && portalStatus === 'error' && (
              <p className="mb-3 text-xs text-ink-3" role="status">{portalError}</p>
            )}

            {presentFields.length > 0 ? (
              <dl className="grid grid-cols-1 gap-x-6 gap-y-3 sm:grid-cols-2">
                {presentFields.map(({ key, label }) => (
                  <div key={key} className="border-b border-line pb-2">
                    <dt className="text-xs text-ink-3">{label}</dt>
                    <dd className="break-words text-sm text-ink">{String(profile[key])}</dd>
                  </div>
                ))}
              </dl>
            ) : (
              <p className="text-sm text-ink-3">Sign-in worked, but no profile details were returned.</p>
            )}
          </section>
      )}

      <div hidden={!!account} className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <AcademySyncButton
          signInHref={!profile || needsSignIn ? accountHref(accountSource) : undefined}
          onSync={refreshPortal}
          syncing={isSyncing}
          disabled={isSigningIn || isSigningOut}
        />
        {lastSynced && <span className="chip" role="status">Synced {formatLastSynced(lastSynced)}</span>}
        {fromSubjects && <a href={PAGES.subjects.href} className="btn btn-ghost">Back to Subjects</a>}
      </div>
      {(!profile || needsSignIn) && (
        <div className="notice notice-info flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm">{needsSignIn
            ? 'Sign in again to refresh your PESU Academy data.'
            : 'Use your PESU Academy account to access results, exam seating and course materials.'}</p>
          <a href={accountHref(accountSource)} className="btn btn-primary btn-sm">
            {needsSignIn ? 'Sign in again' : 'Sign in to PESU Academy'}
          </a>
        </div>
      )}
      {portalStatus === 'error' && !needsSignIn && (portalData || openMaterials) && (
        <p className="notice notice-info text-xs" role="status">
          {portalError}{portalData && ' Showing your last synced data.'}
        </p>
      )}
      {profile && (
        <>
          {hasCourseSemesters && !needsSignIn && !isSigningOut && (
            <CourseMaterials key={`${username}:${materialsSession}`} username={username} semesters={portalData.attendance} onSignIn={openPortalSignIn} openOnArrival={openMaterials && !account} />
          )}
          {openMaterials && !hasCourseSemesters && !showSignIn && (
            <p className="notice notice-info text-sm" role="status">
              {isSyncing ? 'Loading your course semesters…' : 'Your course semesters are unavailable. Refresh your PESU Academy data to try again.'}
            </p>
          )}

          {/* Academic data */}
          <section className="pt-2">
            <h2 className="mb-2 text-base font-semibold text-ink">Your academic data</h2>
            <p className="mb-4 mt-1 text-sm text-ink-2">
              To fill in your ISA marks automatically, open Results and choose &ldquo;Import marks to calculator&rdquo;.
            </p>
            <PortalData
              key={academyResource || 'overview'}
              initialSection={academyResource}
              view={activeView}
              onViewChange={(view) => setViewChoice({ section: academyResource, view })}
              status={portalData ? 'success' : portalStatus}
              data={portalData}
              error={portalError}
              onRetry={refreshPortal}
              canRetry={!needsSignIn}
              isSyncing={isSyncing}
              onSendToPlanner={onSendToPlanner}
              subjects={subjects}
              marks={marks}
              onImportResults={onImportResults}
              onSignInFor={isSigningIn || isSigningOut ? undefined : openPortalSignIn}
            />
          </section>
        </>
      )}


      {/* Attribution */}
      <section className="panel panel-pad">
        <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 className="flex items-center gap-2 text-sm font-semibold text-ink">
            <Github className="h-4 w-4" /> PESU integration credits
          </h2>
          {profile && (
            <details className="disclosure group min-w-0 max-w-full">
              <summary className="inline-flex w-fit items-center gap-1 text-xs text-ink-2">
                Load semester <ChevronDown className="h-3 w-3 group-open:rotate-180" />
              </summary>
            <div className="w-full space-y-2 rounded-md border border-line bg-surface p-3">
              <p className="text-sm text-ink-2">{mapping?.message}</p>
              {loadedPreset && (
                <p className="text-sm text-good" role="status">
                  Loaded {loadedPreset}. <a href={SUBJECTS_FROM_ACADEMY} className="underline">View in Subjects</a>
                </p>
              )}

              {mapping?.status === 'matched' && (
                <button type="button" onClick={() => handlePrefill(mapping.presetName)} className="btn btn-primary">
                  Load {mapping.presetName} <ArrowRight className="h-4 w-4" />
                </button>
              )}

              {mapping?.status === 'cycle-choice' && (
                <div className="flex flex-wrap gap-2">
                  {mapping.cycleOptions.map((cycle) => (
                    <button key={cycle} type="button" onClick={() => handlePrefill(cycle)} className="btn btn-primary">
                      {cycle} <ArrowRight className="h-4 w-4" />
                    </button>
                  ))}
                </div>
              )}

              {(mapping?.status === 'no-preset' || mapping?.status === 'unknown') && (
                <div className="flex flex-wrap gap-2">
                  {mapping.fallback && (
                    <button type="button" onClick={() => handlePrefill(mapping.fallback)} className="btn btn-secondary">
                      Load an editable template <ArrowRight className="h-4 w-4" />
                    </button>
                  )}
                  <button type="button" onClick={() => setActiveTab('subjects')} className="btn btn-secondary">
                    Go to Subjects <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              )}
            </div>
            </details>
          )}
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-ink-3">
          Profile lookup uses the community-run{' '}
          <a
            href="https://github.com/pesu-dev/auth"
            target="_blank"
            rel="noopener noreferrer"
            className="text-accent underline underline-offset-2"
          >
            PESUAuth API
          </a>{' '}
          from the PESU Developer Group. Academic data comes from PESU Academy’s website and mobile app API. This is an unofficial tool and is not affiliated with or endorsed by PES University.
        </p>
      </section>
      </div>
    </div>
  );
}
