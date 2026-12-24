import { useCallback, useEffect, useRef, useState } from 'react';
import { trackEvent } from '../utils/analytics';
import { PESU_USERNAME_KEY, retainSavedPortalData } from '../utils/pesuStorage';

export function usePesuPortalSync({ hasProfile, setLastSynced, setPortalData }) {
  const [sessionStatus, setSessionStatus] = useState(hasProfile ? 'checking' : 'signed-out');
  const [portalStatus, setPortalStatus] = useState(hasProfile ? 'loading' : 'idle');
  const [portalError, setPortalError] = useState('');
  const syncRequest = useRef(null);

  const syncPortal = useCallback(async (user, { password, webResource, onSignIn } = {}) => {
    if (syncRequest.current) return;
    const controller = new AbortController();
    syncRequest.current = controller;
    if (password && !webResource) setSessionStatus('checking');
    setPortalStatus('loading');
    setPortalError('');

    try {
      const res = await fetch('/api/pesu-portal', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: user, password, webResource }),
        signal: controller.signal,
      });
      const data = await res.json();
      if (controller.signal.aborted || (!onSignIn && localStorage.getItem(PESU_USERNAME_KEY) !== user)) return;
      if (!res.ok || !data.ok) {
        setSessionStatus((status) => {
          if (webResource) return status;
          if (password) return 'sign-in-failed';
          if (res.status === 401) return 'expired';
          return status === 'checking' ? 'unknown' : status;
        });
        setPortalError(data.error || 'Could not load your academic data.');
        setPortalStatus('error');
        trackEvent('pesu_portal', { status: 'failed' });
        return;
      }
      onSignIn?.(data);
      const now = new Date().toISOString();
      const portalData = retainSavedPortalData(data);
      localStorage.setItem('pesu_portal_data', JSON.stringify(portalData));
      localStorage.setItem('pesu_last_synced', now);
      localStorage.setItem('pesu_saved_at', String(Date.now()));
      setPortalData(portalData);
      setLastSynced(now);
      setSessionStatus('active');
      setPortalStatus('success');
      trackEvent('pesu_portal', { status: 'success' });
      return portalData;
    } catch {
      if (controller.signal.aborted) return;
      setSessionStatus((status) => {
        if (webResource) return status;
        if (password) return 'sign-in-failed';
        return status === 'checking' ? 'unknown' : status;
      });
      setPortalStatus('error');
      setPortalError('Could not reach the portal service. Please try again.');
      trackEvent('pesu_portal', { status: 'network_error' });
    } finally {
      if (syncRequest.current === controller) syncRequest.current = null;
    }
  }, [setLastSynced, setPortalData]);

  const refreshPortal = useCallback(() => {
    const user = localStorage.getItem(PESU_USERNAME_KEY);
    if (user) return syncPortal(user);
  }, [syncPortal]);

  const cancelPortalSync = useCallback(() => {
    syncRequest.current?.abort();
    syncRequest.current = null;
  }, []);

  const resetPortalSync = useCallback(() => {
    cancelPortalSync();
    setSessionStatus('signed-out');
    setPortalStatus('idle');
    setPortalError('');
  }, [cancelPortalSync]);

  useEffect(() => cancelPortalSync, [cancelPortalSync]);

  return { sessionStatus, portalStatus, portalError, syncPortal, refreshPortal, resetPortalSync, cancelPortalSync };
}
