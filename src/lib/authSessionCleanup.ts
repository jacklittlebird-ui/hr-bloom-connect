// Sign-out helpers. The session can live in more than one place (the browser
// and, inside the Lovable preview, the editor that shares one login between
// preview windows), so sign-out must go through the same storage the auth
// client uses and must finish before the page reloads.

export interface AuthSessionStorage {
  removeItem: (key: string) => void | Promise<void>;
}

const isAuthKey = (key: string) => key.startsWith('sb-') || key.includes('supabase.auth');

const authKeysOf = (storage: Storage | undefined): string[] => {
  try {
    return storage ? Object.keys(storage).filter(isAuthKey) : [];
  } catch {
    return [];
  }
};

/** Resolves with the task's result, or after `ms` when the task hangs or fails. */
export async function settleWithin(task: Promise<unknown>, ms: number): Promise<void> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      task.catch(() => undefined),
      new Promise<void>((resolve) => { timer = setTimeout(resolve, ms); }),
    ]);
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Removes every saved auth session key from the auth client's own storage and
 * from the browser's local/session storage. Resolves once every copy is gone.
 */
export async function clearStoredAuthSession(
  authStorage: AuthSessionStorage | undefined,
  browserStorages: Array<Storage | undefined>,
): Promise<void> {
  const keys = Array.from(new Set(browserStorages.flatMap(authKeysOf)));

  // The auth storage goes first: it reads the browser copy to tell the other
  // holder which session to revoke, so the browser copy must still be there.
  const pending = keys.map((key) => {
    try {
      return Promise.resolve(authStorage?.removeItem(key)).catch(() => undefined);
    } catch {
      return Promise.resolve();
    }
  });

  for (const storage of browserStorages) {
    for (const key of keys) {
      try { storage?.removeItem(key); } catch { /* blocked storage */ }
    }
  }

  await Promise.all(pending);
}
