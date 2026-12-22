import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import Logo from './Logo';
import Avatar, { initialsFrom } from './Avatar';
import SearchBar from './SearchBar';
import { useNavCounts } from '@/lib/useNavCounts';

const NAV_ITEMS = [
  { id: 'home', label: 'Discover', href: '/', match: (p) => p === '/' || p === '/today' || p === '/top' },
  { id: 'subs', label: 'My Subs', href: '/profile', match: (p) => p === '/profile' || p === '/following' },
  { id: 'inbox', label: 'Inbox', href: '/inbox', match: (p) => p.startsWith('/inbox') },
  { id: 'search', label: 'Search', href: '/search', match: (p) => p.startsWith('/search') },
];

export default function TopNav({ user, logout, searchEnabled = true }) {
  const router = useRouter();
  const counts = useNavCounts(user?.uid);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const firstName = (user?.displayName || user?.email || 'User').split(/[\s@]/)[0];
  const initials = initialsFrom(user?.displayName, user?.email);

  useEffect(() => {
    setDrawerOpen(false);
  }, [router.asPath]);

  useEffect(() => {
    if (!drawerOpen) return undefined;
    function onKeyDown(event) {
      if (event.key === 'Escape') setDrawerOpen(false);
    }
    window.addEventListener('keydown', onKeyDown);
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.body.style.overflow = previousOverflow;
    };
  }, [drawerOpen]);

  function countFor(id) {
    if (id === 'subs') return counts.subs;
    if (id === 'inbox') return counts.unread;
    return null;
  }

  return (
    <header className="topnav">
      <div className="topnav-row">
        <Logo />
        <div className="topnav-divider" aria-hidden="true" />
        <nav className="topnav-links" aria-label="Primary">
          {NAV_ITEMS.map((it) => {
            const active = it.match(router.pathname);
            const count = countFor(it.id);
            return (
              <Link
                key={it.id}
                href={it.href}
                className={`nav-link${active ? ' is-active' : ''}`}
                aria-current={active ? 'page' : undefined}
              >
                {it.label}
                {count != null && count > 0 && <span className="nav-count mono">{count}</span>}
              </Link>
            );
          })}
        </nav>
        <div className="topnav-search">
          <SearchBar enabled={searchEnabled} />
        </div>
        <div className="topnav-user">
          <Link href="/profile" className="topnav-profile">
            <Avatar initials={initials} />
            <div className="topnav-name">
              <div style={{ fontWeight: 700, fontSize: 13 }}>{firstName}</div>
              <div className="mono" style={{ fontSize: 9, color: 'var(--muted)' }}>
                VIEW PROFILE →
              </div>
            </div>
          </Link>
          {logout && (
            <button onClick={logout} className="btn btn-ghost btn-xs" type="button">
              LOGOUT
            </button>
          )}
        </div>

        <div className="topnav-mobile">
          <Link href="/search" className="icon-btn" aria-label="Search">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
              <circle cx="11" cy="11" r="7" />
              <line x1="21" y1="21" x2="16.5" y2="16.5" />
            </svg>
          </Link>
          <button
            type="button"
            className={`icon-btn hamburger${drawerOpen ? ' is-open' : ''}`}
            aria-label={drawerOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={drawerOpen}
            aria-controls="mobile-menu"
            onClick={() => setDrawerOpen((open) => !open)}
          >
            <span className="hamburger-bars" aria-hidden="true">
              <span />
              <span />
              <span />
            </span>
            {counts.unread > 0 && <span className="icon-btn-dot" aria-hidden="true" />}
          </button>
        </div>
      </div>

      <div
        className={`drawer-overlay${drawerOpen ? ' open' : ''}`}
        onClick={() => setDrawerOpen(false)}
        aria-hidden="true"
      />
      <aside
        id="mobile-menu"
        className={`drawer-panel${drawerOpen ? ' open' : ''}`}
        aria-hidden={!drawerOpen}
        aria-label="Menu"
      >
        <div className="drawer-inner">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
            <Logo href="/" />
            <button
              type="button"
              className="icon-btn"
              onClick={() => setDrawerOpen(false)}
              aria-label="Close menu"
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true">
                <line x1="5" y1="5" x2="19" y2="19" />
                <line x1="19" y1="5" x2="5" y2="19" />
              </svg>
            </button>
          </div>

          <div style={{ marginTop: 18 }}>
            <SearchBar enabled={searchEnabled} wide shortcut={false} />
          </div>

          <nav className="drawer-links" aria-label="Menu">
            {NAV_ITEMS.map((it) => {
              const active = it.match(router.pathname);
              const count = countFor(it.id);
              return (
                <Link
                  key={it.id}
                  href={it.href}
                  className={`drawer-nav-link${active ? ' is-active' : ''}`}
                  aria-current={active ? 'page' : undefined}
                >
                  <span className="drawer-nav-label">{it.label}</span>
                  {count != null && count > 0 ? (
                    <span className="chip chip-ink">{count}</span>
                  ) : (
                    <span className="idx" aria-hidden="true">→</span>
                  )}
                </Link>
              );
            })}

            <Link href="/profile" className="drawer-nav-link">
              <span style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
                <Avatar initials={initials} />
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: 'block', fontWeight: 700, fontSize: 13 }}>{firstName}</span>
                  <span
                    className="idx"
                    style={{ display: 'block', textTransform: 'none', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}
                  >
                    {user?.email}
                  </span>
                </span>
              </span>
              <span className="idx" aria-hidden="true">→</span>
            </Link>
          </nav>

          {logout && (
            <button
              onClick={logout}
              className="btn btn-block"
              style={{ marginTop: 20 }}
              type="button"
            >
              LOGOUT
            </button>
          )}
        </div>
      </aside>
    </header>
  );
}
