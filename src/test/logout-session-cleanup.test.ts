import { describe, it, expect, beforeEach } from 'vitest';
import { clearStoredAuthSession, settleWithin } from '@/lib/authSessionCleanup';

const KEY = 'sb-project-auth-token';

/** Mimics the preview: one copy in the browser, a second copy held elsewhere. */
function twoCopyStorage() {
  const remote = new Map<string, string>([[KEY, 'session']]);
  return {
    remote,
    storage: {
      removeItem: async (key: string) => {
        localStorage.removeItem(key);
        await Promise.resolve();
        remote.delete(key);
      },
    },
  };
}

describe('logout clears every saved copy of the session', () => {
  beforeEach(() => {
    localStorage.clear();
    sessionStorage.clear();
    localStorage.setItem(KEY, 'session');
    localStorage.setItem('theme', 'blue');
  });

  it('clearing only the browser copy leaves the second copy signed in', () => {
    const { remote } = twoCopyStorage();
    localStorage.removeItem(KEY);
    expect(remote.get(KEY)).toBe('session');
  });

  it('removes the session from the browser and from the second copy', async () => {
    const { remote, storage } = twoCopyStorage();
    sessionStorage.setItem('supabase.auth.token', 'old');
    await clearStoredAuthSession(storage, [localStorage, sessionStorage]);
    expect(remote.has(KEY)).toBe(false);
    expect(localStorage.getItem(KEY)).toBeNull();
    expect(sessionStorage.getItem('supabase.auth.token')).toBeNull();
    expect(localStorage.getItem('theme')).toBe('blue');
  });

  it('still clears the browser copy when the second copy fails', async () => {
    const failing = { removeItem: () => Promise.reject(new Error('offline')) };
    await clearStoredAuthSession(failing, [localStorage, sessionStorage]);
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('never waits longer than the limit for a hanging sign-out', async () => {
    const started = Date.now();
    await settleWithin(new Promise(() => undefined), 50);
    expect(Date.now() - started).toBeLessThan(1000);
  });
});
