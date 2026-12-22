import { useCallback, useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import TopNav from '@/components/ui/TopNav';
import SectionHeader from '@/components/ui/SectionHeader';
import PosterPlaceholder from '@/components/ui/PosterPlaceholder';
import Stamp from '@/components/ui/Stamp';
import Loading from '@/components/ui/Loading';
import { initialsFrom } from '@/components/ui/Avatar';
import { useRequireAuth } from '@/lib/useRequireAuth';
import { useSubscriptions } from '@/lib/useSubscriptions';
import { getPosterUrl } from '@/lib/anime-utils';
import { getJson } from '@/lib/format';
import { toast } from '@/lib/toast';

const FILTERS = [
  { id: 'all', label: 'ALL' },
  { id: 'airing', label: 'AIRING' },
  { id: 'complete', label: 'COMPLETE' },
  { id: 'upcoming', label: 'UPCOMING' },
];

// MyAnimeList statuses: "Currently Airing", "Finished Airing", "Not yet aired".
function statusOf(sub) {
  const s = (sub.anime?.status || '').toLowerCase();
  if (s.includes('not yet') || s.includes('hiatus')) return 'upcoming';
  if (s.includes('currently') || s.includes('publishing')) return 'airing';
  return 'complete';
}

function toDate(value) {
  if (!value) return null;
  const d = typeof value === 'string' ? new Date(value) : value;
  return Number.isNaN(d.getTime()) ? null : d;
}

function formatJoined(date) {
  const d = toDate(date);
  return d ? d.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }).toUpperCase() : '—';
}

function formatFollowed(date) {
  const d = toDate(date);
  return d
    ? `Followed ${d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' })}`
    : null;
}

function Toggle({ on, onClick, disabled, label }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={on}
      aria-label={label}
      className="toggle"
      onClick={onClick}
      disabled={disabled}
    />
  );
}

export default function ProfilePage() {
  const { user, isAdmin, logout, ready } = useRequireAuth();
  const { subs, loaded: subsLoaded, error: subsError, unfollow, pending, refresh } = useSubscriptions();
  const uid = user?.uid || null;

  const [profile, setProfile] = useState(null);
  const [profileError, setProfileError] = useState(null);
  const [filter, setFilter] = useState('all');
  const [savingPrefs, setSavingPrefs] = useState(false);
  const [adminBusy, setAdminBusy] = useState(false);
  const [adminMessage, setAdminMessage] = useState(null);

  const loadProfile = useCallback(() => {
    if (!uid) return undefined;
    let cancelled = false;
    setProfileError(null);
    getJson(`/api/users/me?firebaseUid=${encodeURIComponent(uid)}`)
      .then((d) => {
        if (cancelled) return;
        if (!d?.user) throw new Error('missing user');
        setProfile(d.user);
      })
      .catch(() => {
        if (!cancelled) setProfileError("We couldn't load your profile.");
      });
    return () => { cancelled = true; };
  }, [uid]);

  useEffect(() => {
    if (!ready) return undefined;
    // This page is the source of truth for subscriptions, so re-check them.
    refresh();
    return loadProfile();
  }, [ready, loadProfile, refresh]);

  const filteredSubs = useMemo(() => {
    if (filter === 'all') return subs;
    return subs.filter((s) => statusOf(s) === filter);
  }, [subs, filter]);

  const counts = useMemo(() => {
    const byStatus = { all: subs.length, airing: 0, complete: 0, upcoming: 0 };
    const genreSet = new Set();
    for (const s of subs) {
      byStatus[statusOf(s)] += 1;
      (s.anime?.genres || []).forEach((g) => genreSet.add(g));
    }
    return { ...byStatus, genres: genreSet.size };
  }, [subs]);

  async function patchPrefs(partial) {
    if (!uid || !profile || savingPrefs) return;
    const previous = profile;
    setSavingPrefs(true);
    setProfile({
      ...profile,
      preferences: {
        ...profile.preferences,
        ...partial,
        ...(partial.quietHours
          ? { quietHours: { ...profile.preferences?.quietHours, ...partial.quietHours } }
          : {}),
      },
    });
    try {
      const d = await getJson('/api/users/me', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ firebaseUid: uid, preferences: partial }),
      });
      if (d?.user) setProfile(d.user);
    } catch {
      // Put the switch back so the screen matches what is actually saved.
      setProfile(previous);
      toast("Couldn't save that setting. Please try again.", { tone: 'red' });
    } finally {
      setSavingPrefs(false);
    }
  }

  function exportData() {
    if (!profile) return;
    const payload = {
      user: profile,
      subscriptions: subs,
      exportedAt: new Date().toISOString(),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `animephile-${uid}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast('Export downloaded');
  }

  async function runAdminCron() {
    if (!uid || adminBusy) return;
    setAdminBusy(true);
    setAdminMessage(null);
    try {
      const d = await getJson('/api/cron/notify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ firebaseUid: uid }),
      });
      if (d.skipped) {
        setAdminMessage(`SKIPPED · ${String(d.reason || d.skipped).toUpperCase()}`);
      } else {
        setAdminMessage(`SENT ${d.sent ?? 0} · FAILED ${d.failed ?? 0} · MATCHED ${d.matched ?? 0}`);
      }
    } catch (err) {
      setAdminMessage(`ERROR · ${err.message || 'cron failed'}`);
    } finally {
      setAdminBusy(false);
    }
  }

  if (!ready) return null;

  if (!profile) {
    return (
      <div className="ink-root paper-bg page-shell">
        <Head>
          <title>My subscriptions · Animephile</title>
        </Head>
        <TopNav user={user} logout={logout} />
        {profileError ? (
          <div className="page-section">
            <div className="empty-state">
              <div className="display" style={{ fontSize: 22 }}>SOMETHING WENT WRONG</div>
              <p>{profileError} Check your connection and try again.</p>
              <button type="button" className="btn btn-sm" style={{ marginTop: 16 }} onClick={loadProfile}>
                TRY AGAIN
              </button>
            </div>
          </div>
        ) : (
          <Loading />
        )}
      </div>
    );
  }

  const initials = initialsFrom(profile.displayName, profile.email);
  const prefs = profile.preferences || {};
  const isPower = (profile.stats?.emailsSent || 0) > 100;
  const memberId = profile._id ? String(profile._id).slice(-6).toUpperCase() : '';

  const stats = [
    { n: counts.all, l: 'FOLLOWED' },
    { n: profile.stats?.emailsSent ?? 0, l: 'EMAILS SENT' },
    { n: counts.airing, l: 'AIRING NOW' },
    { n: counts.complete, l: 'COMPLETED' },
    { n: counts.upcoming, l: 'UPCOMING' },
    { n: counts.genres, l: 'GENRES' },
  ];

  const notifChip = prefs.muted
    ? 'PAUSED'
    : prefs.digestFrequency === 'weekly' ? 'EMAIL · WEEKLY'
    : prefs.digestFrequency === 'daily' ? 'EMAIL · DAILY'
    : 'EMAIL';

  const prefRows = [
    {
      l: 'Email when a new episode airs',
      on: !prefs.muted,
      toggle: () => patchPrefs({ muted: !prefs.muted }),
    },
    {
      l: 'Send a weekly digest on Sunday',
      on: prefs.digestFrequency === 'weekly',
      toggle: () => patchPrefs({ digestFrequency: prefs.digestFrequency === 'weekly' ? 'per-episode' : 'weekly' }),
    },
    {
      l: 'Notify me about season finales',
      on: !!prefs.notifyFinales,
      toggle: () => patchPrefs({ notifyFinales: !prefs.notifyFinales }),
    },
    {
      l: `Quiet hours (${prefs.quietHours?.start || '22:00'} – ${prefs.quietHours?.end || '08:00'})`,
      on: !!prefs.quietHours?.enabled,
      toggle: () => patchPrefs({ quietHours: { enabled: !prefs.quietHours?.enabled } }),
    },
  ];

  return (
    <div className="ink-root paper-bg page-shell">
      <Head>
        <title>My subscriptions · Animephile</title>
      </Head>
      <TopNav user={user} logout={logout} />

      <header className="page-hero">
        <div className="halftone-fade" />
        <div className="profile-hero-grid">
          <div className="profile-avatar reveal">
            <div className="profile-avatar-disc">{initials}</div>
            <Stamp size={60} fontSize={22} rotate={14} className="stamp-in">
              会員
            </Stamp>
          </div>

          <div className="reveal" style={{ minWidth: 0, '--i': 1 }}>
            <div className="idx" style={{ marginBottom: 8 }}>
              — READER PROFILE{memberId ? ` · MEMBER ${memberId}` : ''}
            </div>
            <h1 className="display" style={{ fontSize: 'clamp(32px, 6vw, 64px)', lineHeight: 0.9, overflowWrap: 'anywhere' }}>
              {(profile.displayName || profile.email || 'User').toUpperCase()}
            </h1>
            <div style={{ fontSize: 16, color: 'var(--muted)', marginTop: 8, overflowWrap: 'anywhere' }}>
              {profile.email}
            </div>
            <div className="chip-row" style={{ marginTop: 14 }}>
              <span className="chip">JOINED {formatJoined(profile.createdAt)}</span>
              {isPower && <span className="chip chip-ink">★ POWER USER</span>}
              <span className="chip chip-red">
                {counts.all} SUBSCRIPTION{counts.all === 1 ? '' : 'S'}
              </span>
              {isAdmin && <span className="chip chip-ink">ADMIN</span>}
            </div>
          </div>

          <div className="stat-grid cols-3 profile-stats reveal" style={{ '--i': 2 }}>
            {stats.map((s) => (
              <div key={s.l} className="stat-cell stat-cell-center">
                <div className="display accent" style={{ fontSize: 'clamp(22px, 3.4vw, 32px)' }}>{s.n}</div>
                <div className="idx" style={{ marginTop: 4, fontSize: 9 }}>{s.l}</div>
              </div>
            ))}
          </div>
        </div>
      </header>

      <div className="filter-bar" role="group" aria-label="Filter subscriptions">
        <span className="idx">FILTER:</span>
        {FILTERS.map((f) => (
          <button
            key={f.id}
            type="button"
            className={`tab-btn${filter === f.id ? ' is-active' : ''}`}
            aria-pressed={filter === f.id}
            onClick={() => setFilter(f.id)}
          >
            {f.label}
            <span className="tab-count">{counts[f.id]}</span>
          </button>
        ))}
      </div>

      <main className="page-section-tight">
        <SectionHeader
          idx="01"
          kicker="EVERYTHING YOU FOLLOW"
          title="MY SUBSCRIPTIONS"
          jp="購読中"
        />

        {subsError && subs.length === 0 && (
          <p className="error-note" role="alert">
            We couldn&apos;t load your subscriptions.{' '}
            <button
              type="button"
              onClick={refresh}
              style={{ background: 'none', border: 'none', padding: 0, color: 'inherit', textDecoration: 'underline', cursor: 'pointer', font: 'inherit' }}
            >
              Try again
            </button>
          </p>
        )}

        {!subsLoaded ? (
          <Loading />
        ) : filteredSubs.length === 0 ? (
          !subsError && (
            <div className="empty-state">
              <div className="display" style={{ fontSize: 24 }}>
                NOTHING HERE YET
                <span className="jp" style={{ fontSize: 20, color: 'var(--muted)', marginLeft: 12 }}>。</span>
              </div>
              <p>
                {filter === 'all'
                  ? 'Browse the home page and hit Follow on a show to start getting episode alerts.'
                  : 'None of your subscriptions match this filter.'}
              </p>
              {filter === 'all' ? (
                <Link href="/" className="btn btn-primary" style={{ marginTop: 18 }}>
                  BROWSE HOME →
                </Link>
              ) : (
                <button type="button" className="btn btn-sm" style={{ marginTop: 18 }} onClick={() => setFilter('all')}>
                  SHOW ALL
                </button>
              )}
            </div>
          )
        ) : (
          <div className="subs-table fade-in">
            <div className="subs-head" aria-hidden="true">
              <div>POSTER</div>
              <div>TITLE</div>
              <div>STATUS</div>
              <div>BROADCAST</div>
              <div className="subs-col-notifs">NOTIFS</div>
              <div className="subs-col-actions">ACTIONS</div>
            </div>

            {filteredSubs.map((s, i) => {
              const a = s.anime || {};
              const status = statusOf(s);
              const statusColor =
                status === 'airing' ? 'var(--vermilion)'
                : status === 'upcoming' ? 'var(--muted)'
                : 'var(--ink)';
              const title = a.titleEnglish || a.title || s.animeTitle;
              const isRemoving = !!pending[s.malId];
              const followed = formatFollowed(s.createdAt);

              return (
                <Link
                  key={s.malId}
                  href={`/anime/${s.malId}`}
                  className={`subs-row row-link${isRemoving ? ' is-removing' : ''}`}
                >
                  <div className="subs-row-poster">
                    <PosterPlaceholder
                      title={(title || '').split(/[:×]/)[0].trim().slice(0, 12)}
                      jp={(a.titleJapanese || '').slice(0, 1)}
                      variant={i % 2 ? 'halftone' : 'stripes'}
                      imageUrl={getPosterUrl(a)}
                      alt=""
                    />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 700, fontSize: 15, lineHeight: 1.2, overflowWrap: 'anywhere' }}>{title}</div>
                    {a.titleJapanese && (
                      <div className="jp" lang="ja" style={{ fontSize: 12, color: 'var(--muted)', marginTop: 2 }}>
                        {a.titleJapanese}
                      </div>
                    )}
                    <div className="idx" style={{ marginTop: 6 }}>
                      {(a.genres || []).slice(0, 2).map((g) => g.toUpperCase()).join(' · ') || '—'}
                    </div>
                    {followed && <div className="idx" style={{ marginTop: 2 }}>{followed}</div>}
                  </div>
                  <div className="subs-row-meta">
                    <div>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                        <span style={{ width: 8, height: 8, background: statusColor, borderRadius: 999 }} />
                        <span className="mono" style={{ fontSize: 11, fontWeight: 700, color: statusColor }}>
                          {status.toUpperCase()}
                        </span>
                      </div>
                      {a.episodes ? (
                        <div className="mono" style={{ fontSize: 11, marginTop: 4 }}>{a.episodes} EPS</div>
                      ) : null}
                    </div>
                    <div style={{ fontSize: 13, fontWeight: 600, minWidth: 0 }}>
                      {a.broadcast?.string && a.broadcast.string !== 'Unknown' ? a.broadcast.string : '—'}
                    </div>
                    <div className="subs-col-notifs">
                      <span className={`chip ${prefs.muted ? '' : 'chip-ink'}`}>{notifChip}</span>
                    </div>
                    <div className="subs-col-actions">
                      <button
                        type="button"
                        className="btn btn-xs btn-danger"
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          unfollow(s.malId);
                        }}
                        disabled={isRemoving}
                        aria-label={`Unfollow ${title}`}
                      >
                        {isRemoving ? 'REMOVING…' : 'REMOVE'}
                      </button>
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}

        <div className="settings-grid">
          <section className="panel shadow-hard">
            <div className="idx" style={{ marginBottom: 8 }}>— SETTINGS · GLOBAL DEFAULTS</div>
            <h2 className="display panel-title">NOTIFICATION PREFERENCES</h2>
            {prefRows.map((p) => (
              <div key={p.l} className="pref-row">
                <span>{p.l}</span>
                <Toggle on={p.on} onClick={p.toggle} disabled={savingPrefs} label={p.l} />
              </div>
            ))}
          </section>

          <section className="panel panel-warm">
            <div className="idx" style={{ marginBottom: 8 }}>— ACCOUNT · YOUR DATA</div>
            <h2 className="display panel-title">ACCOUNT</h2>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 14 }}>
              <button type="button" className="btn" onClick={exportData}>
                EXPORT MY DATA (.JSON)
              </button>
              <button
                type="button"
                className="btn"
                onClick={() => toast("Bulk unfollow isn't available yet. Remove series one at a time for now.")}
              >
                UNFOLLOW EVERYTHING
              </button>
            </div>
            <div className="bubble bubble-plain" style={{ marginTop: 20, fontWeight: 500 }}>
              Removing a series stops its emails straight away. You can follow it again any time.
            </div>
          </section>
        </div>

        {isAdmin && (
          <section className="panel panel-ink" style={{ marginTop: 32 }}>
            <div className="idx accent" style={{ marginBottom: 8 }}>
              — ADMIN · MANUAL CRON TRIGGER
            </div>
            <h2 className="display panel-title">SEND TODAY&apos;S NOTIFICATIONS</h2>
            <p style={{ fontSize: 13, color: 'var(--paper-3)', margin: '0 0 16px', maxWidth: 600, lineHeight: 1.5 }}>
              Fires the same job Vercel Cron runs daily at 09:00 UTC. Safe to run twice: nobody already
              notified today gets a second email.
            </p>
            <div style={{ display: 'flex', alignItems: 'center', gap: 14, flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-primary" onClick={runAdminCron} disabled={adminBusy}>
                {adminBusy ? 'RUNNING…' : 'TRIGGER NOTIFY'}
              </button>
              {adminMessage && (
                <span className="mono" role="status" style={{ fontSize: 12, color: 'var(--paper-3)' }}>
                  {adminMessage}
                </span>
              )}
            </div>
          </section>
        )}
      </main>
    </div>
  );
}
