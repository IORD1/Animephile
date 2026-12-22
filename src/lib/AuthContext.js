import { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { signInWithPopup, signOut, onAuthStateChanged } from 'firebase/auth';
import { auth, googleProvider } from './firebase';

const ADMIN_EMAILS = (process.env.NEXT_PUBLIC_ADMIN_EMAILS || '')
  .split(',')
  .map((s) => s.trim())
  .filter(Boolean);

const CANCELLED_CODES = new Set([
  'auth/popup-closed-by-user',
  'auth/cancelled-popup-request',
  'auth/user-cancelled',
]);

function isAdminEmail(email) {
  return !!email && ADMIN_EMAILS.includes(email);
}

function syncUserToBackend(user) {
  fetch('/api/users/me', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      firebaseUid: user.uid,
      email: user.email,
      displayName: user.displayName,
      photoURL: user.photoURL,
    }),
  })
    .then((res) => {
      if (!res.ok) console.error('user sync failed: status', res.status);
      // Read the body so the browser can finish and reuse the connection.
      return res.text();
    })
    .catch((err) => console.error('user sync failed:', err));
}

const AuthContext = createContext({
  user: null,
  isAdmin: false,
  loading: true,
  login: async () => {},
  logout: async () => {},
});

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (u) => {
      setUser(u);
      setLoading(false);
      if (u) syncUserToBackend(u);
    });
    return unsub;
  }, []);

  // Resolves to { ok } instead of throwing, so the login button can show
  // what happened. Closing the Google popup is not an error.
  const login = useCallback(async () => {
    try {
      await signInWithPopup(auth, googleProvider);
      return { ok: true };
    } catch (err) {
      const code = err?.code || '';
      if (CANCELLED_CODES.has(code)) return { ok: false, cancelled: true };
      console.error('login failed:', err);
      return {
        ok: false,
        error:
          code === 'auth/popup-blocked'
            ? 'Your browser blocked the sign-in popup. Allow popups for this site and try again.'
            : code === 'auth/network-request-failed'
              ? 'Network problem while signing in. Check your connection and try again.'
              : 'Sign-in failed. Please try again.',
      };
    }
  }, []);

  const logout = useCallback(async () => {
    await signOut(auth);
  }, []);

  const value = {
    user,
    isAdmin: isAdminEmail(user?.email),
    loading,
    login,
    logout,
  };

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}
