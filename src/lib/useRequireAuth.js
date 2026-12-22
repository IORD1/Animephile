import { useEffect } from 'react';
import { useRouter } from 'next/router';
import { useAuth } from './AuthContext';

// For pages that only make sense signed in: sends signed-out visitors to the
// landing page and tells the page when it is safe to render and fetch.
export function useRequireAuth() {
  const auth = useAuth();
  const router = useRouter();
  const { user, loading } = auth;

  useEffect(() => {
    if (!loading && !user) router.replace('/');
  }, [loading, user, router]);

  return { ...auth, ready: !loading && !!user };
}
