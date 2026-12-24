import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  LogIn, LogOut, Eye, EyeOff, Loader2, ShieldCheck,
  ArrowRight, Github, RefreshCw, ChevronDown, Check,
} from 'lucide-react';
import { trackEvent } from '../utils/analytics';
import { mapProfileToPreset } from '../utils/pesuMapping';
import { clearPESUStorage, PESU_USERNAME_KEY, readFreshPESUStorage } from '../utils/pesuStorage';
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

export default function PesuAcademyTab({
  shouldAutoSync, openMaterials, loadPreset, setActiveTab, onSendToPlanner, subjects, marks, onImportResults,
  pesuProfile: profile, setPesuProfile, portalData, setPortalData, lastSynced, setLastSynced,
  pesuSync,
}) {
  const [username, setUsername] = useState(() => readFreshPESUStorage(PESU_USERNAME_KEY) || '');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [signInFor, setSignInFor] = useState(null);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const { sessionStatus, portalStatus, portalError, syncPortal, refreshPortal, resetPortalSync, cancelPortalSync } = pesuSync;

  const resetPESUView = useCallback(() => {
    resetPortalSync();
    setUsername('');
    setPassword('');
    setShowPassword(false);
    setSignInFor(null);
    setPesuProfile(null);
    setPortalData(null);
    setLastSynced('');
    setErrorMsg('');
  }, [resetPortalSync, setLastSynced, setPesuProfile, setPortalData]);

  useEffect(() => {
    if (!shouldAutoSync) return;

    function refreshSavedSession() {
      if (readFreshPESUStorage('pesu_profile')) refreshPortal();
    }

    function onPageShow(event) {
      if (event.persisted) refreshSavedSession();
    }

    // Let React's development effect check finish before starting a request.
    const startup = setTimeout(refreshSavedSession, 0);
    window.addEventListener('pageshow', onPageShow);
    return () => {
      clearTimeout(startup);
      window.removeEventListener('pageshow', onPageShow);
    };
  }, [refreshPortal, shouldAutoSync]);

  useEffect(() => {
    function onStorage(event) {
      if (event.key === PESU_USERNAME_KEY && event.oldValue && event.newValue !== event.oldValue) {
        resetPESUView();
      }
    }

    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('storage', onStorage);
      cancelPortalSync();
    };
  }, [cancelPortalSync, resetPESUView]);

  const mapping = useMemo(() => (profile ? mapProfileToPreset(profile) : null), [profile]);

  const presentFields = useMemo(() => {
    if (!profile) return [];
    return PROFILE_FIELDS.filter(({ key }) => {
      const v = profile[key];
      return v !== undefined && v !== null && String(v).trim() !== '' && String(v).trim().toUpperCase() !== 'NA';
    });
  }, [profile]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!username.trim() || !password || isSigningIn) return;

    const user = username.trim();
    const pass = password;
    setIsSigningIn(true);
    setErrorMsg('');

    try {
      if (signInFor) {
        cancelPortalSync();
        const refreshed = await syncPortal(user, { password: pass, webResource: signInFor });
        if (refreshed) {
          setPassword('');
          setShowPassword(false);
          setSignInFor(null);
          requestAnimationFrame(() => document.getElementById(PORTAL_SIGN_IN[signInFor].sectionId)?.focus());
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
        setPassword('');
        setShowPassword(false);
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
    if (!presetName) return;
    // loadPreset (from App) shows its own confirm before replacing subjects.
    loadPreset(presetName);
    trackEvent('pesu_prefill', { preset_name: presetName });
    setActiveTab('subjects');
  };

  const needsSignIn = sessionStatus === 'expired' || sessionStatus === 'sign-in-failed';
  const showSignIn = !profile || needsSignIn || !!signInFor;
  const isSyncing = portalStatus === 'loading';
  const hasCourseSemesters = Array.isArray(portalData?.attendance) && portalData.attendance.length > 0;
  const focusMaterialsSignIn = openMaterials && showSignIn && !signInFor;

  useEffect(() => {
    if (!focusMaterialsSignIn) return;
    const title = document.getElementById('pesu-sign-in-heading');
    title?.focus({ preventScroll: true });
    title?.scrollIntoView({ block: 'start', behavior: 'instant' });
  }, [focusMaterialsSignIn]);

  const openPortalSignIn = (section) => {
    if (!showSignIn) setErrorMsg('');
    setSignInFor(section);
    requestAnimationFrame(() => document.getElementById('pesu-password')?.focus());
  };

  const cancelPortalSignIn = () => {
    setPassword('');
    setShowPassword(false);
    setErrorMsg('');
    setSignInFor(null);
    document.getElementById(`pesu-${signInFor}-sign-in`)?.focus();
  };

  return (
    <div className="space-y-4">

      {showSignIn && (
        <section className="panel panel-pad mx-auto max-w-md">
          <h2 id="pesu-sign-in-heading" tabIndex={-1} className="scroll-mt-24 text-base font-semibold text-ink">
            {PORTAL_SIGN_IN[signInFor]?.title || (openMaterials ? PORTAL_SIGN_IN.materials.title : 'Sign in to PESU Academy')}
          </h2>
          <form onSubmit={handleSubmit} className="mt-4 space-y-4">
            <div>
              <label htmlFor="pesu-username" className="label">SRN or PRN</label>
              <input
                id="pesu-username"
                type="text"
                autoComplete="username"
                placeholder="e.g. PES1UG23CS001"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                readOnly={!!signInFor}
                disabled={isSigningIn || isSigningOut}
                className="input"
              />
            </div>

            <div>
              <label htmlFor="pesu-password" className="label">Password</label>
              <PasswordField
                id="pesu-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={isSigningIn || isSigningOut}
                show={showPassword}
                onToggle={() => setShowPassword((s) => !s)}
                placeholder="Your PESU Academy password"
              />
            </div>

            {(needsSignIn || (signInFor && portalStatus === 'error')) && !isSigningIn && (
              <p className="notice notice-info text-xs" role="status">{portalError}</p>
            )}
            {errorMsg && <div className="notice notice-bad text-xs" role="alert">{errorMsg}</div>}

            <button
              type="submit"
              disabled={isSigningIn || isSigningOut || !username.trim() || !password}
              className="btn btn-primary w-full"
            >
              {isSigningIn ? (
                <><Loader2 className="h-4 w-4 animate-spin" /> Signing in…</>
              ) : (
                <><LogIn className="h-4 w-4" /> Sign in</>
              )}
            </button>
            {signInFor && !needsSignIn && (
              <button type="button" onClick={cancelPortalSignIn} disabled={isSigningIn || isSigningOut} className="btn btn-secondary w-full">
                Cancel
              </button>
            )}
            <p className="flex items-start gap-2 text-xs leading-relaxed text-ink-3">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>The app remembers your encrypted PESU session for up to 30 days and syncs when you open Attendance or PESU Academy. PESU may ask you to sign in sooner. You can sign out anytime, and the app never stores your password.</span>
            </p>
          </form>
        </section>
      )}

      {profile && (
        <>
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
              <div className="flex shrink-0 items-center gap-2">
                {!needsSignIn && (
                  <button type="button" onClick={refreshPortal} disabled={isSyncing || isSigningIn || isSigningOut} className="btn btn-secondary btn-sm">
                    {isSyncing ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}
                    {isSyncing ? 'Refreshing…' : 'Refresh'}
                  </button>
                )}
                <button type="button" onClick={handleLogout} disabled={isSigningIn || isSigningOut} className="btn btn-secondary btn-sm">
                  <LogOut className="h-3.5 w-3.5" /> {isSigningOut ? 'Signing out…' : 'Sign out'}
                </button>
              </div>
            </div>

            {!showSignIn && errorMsg && <div className="notice notice-bad mb-3 text-xs" role="alert">{errorMsg}</div>}
            {!needsSignIn && portalStatus === 'error' && (
              <p className="mb-3 text-xs text-ink-3">If it still doesn&apos;t update, sign out and back in.</p>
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

          {hasCourseSemesters && !needsSignIn && !isSigningOut && (
            <CourseMaterials key={username + lastSynced} username={username} semesters={portalData.attendance} onSignIn={openPortalSignIn} openOnArrival={openMaterials && !showSignIn} />
          )}
          {openMaterials && !hasCourseSemesters && !showSignIn && (
            <p className="notice notice-info text-sm" role="status">
              {isSyncing ? 'Loading your course semesters…' : 'Your course semesters are unavailable. Refresh your PESU Academy data to try again.'}
            </p>
          )}

          {/* Academic data */}
          <section id="academic-data-section" className="pt-2">
            <h2 className="text-base font-semibold text-ink">Your academic data</h2>
            <p className="mb-4 mt-1 text-sm text-ink-2">
              To fill in your ISA marks automatically, open Results and choose &ldquo;Import marks to calculator&rdquo;.
            </p>
            {portalData && portalStatus === 'error' && !needsSignIn && (
              <p className="notice notice-info mb-3 text-xs" role="status">{portalError} Showing your last synced data.</p>
            )}
            <PortalData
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
  );
}
