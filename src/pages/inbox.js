import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import TopNav from '@/components/ui/TopNav';
import PosterPlaceholder from '@/components/ui/PosterPlaceholder';
import Stamp from '@/components/ui/Stamp';
import Loading from '@/components/ui/Loading';
import { useRequireAuth } from '@/lib/useRequireAuth';
import { setUnreadCount } from '@/lib/useNavCounts';
import { getPosterUrl } from '@/lib/anime-utils';
import { getJson } from '@/lib/format';
import { toast } from '@/lib/toast';

const TABS = [
  { id: 'all', label: 'ALL' },
  { id: 'episode', label: 'NEW EPISODES' },
  { id: 'finale', label: 'FINALES' },
  { id: 'digest', label: 'WEEKLY DIGEST' },
  { id: 'news', label: 'PRODUCT NEWS' },
];

const TYPE_META = {
  episode: { chip: 'chip chip-ink', label: 'NEW EP', headline: 'NEW EP JUST DROPPED', stamp: '新' },
  finale: { chip: 'chip chip-red', label: '★ FINALE', headline: 'SEASON FINALE', stamp: '終' },
  digest: { chip: 'chip', label: 'DIGEST', headline: 'YOUR WEEKLY DIGEST', stamp: '週' },
  news: { chip: 'chip', label: 'NEWS', headline: 'NEWS FROM ANIMEPHILE', stamp: '報' },
};

function typeOf(n) {
  return TYPE_META[n?.type] ? n.type : 'episode';
}

function titleOf(n) {
  const a = n?.anime || {};
  return a.titleEnglish || a.title || n?.animeTitle || '';
}

function formatWhen(date) {
  if (!date) return '—';
  const d = new Date(date);
  if (Number.isNaN(d.getTime())) return '—';
  const min = Math.floor((Date.now() - d.getTime()) / 60000);
  if (min < 60) return min <= 1 ? 'JUST NOW' : `${min} MIN AGO`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return hrs === 1 ? '1 HR AGO' : `${hrs} HRS AGO`;
  const days = Math.floor(hrs / 24);
  if (days === 1) return 'YESTERDAY';
  if (days < 7) return `${days} DAYS AGO`;
  return d.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' }).toUpperCase();
}

// The stored plain-text email starts with a banner and the title and ends
// with a footer; the preview already shows those, so keep only the message.
function bodyLines(n) {
  if (!n?.bodyText) return [];
  const title = (n.animeTitle || '').trim();
  const lines = [];
  for (const raw of n.bodyText.split('\n')) {
    const line = raw.trim();
    if (line === '---') break;
    if (!line || line === title) continue;
    if (/^ANIMEPHILE\b/i.test(line) || /^View on MyAnimeList/i.test(line)) continue;
    lines.push(line);
  }
  return lines.slice(0, 6);
}

export default function InboxPage() {
  const { user, logout, ready } = useRequireAuth();
  const uid = user?.uid || null;

  const [tab, setTab] = useState('all');
  const [list, setList] = useState(null);
  const [unread, setUnread] = useState(null);
  const [selectedId, setSelectedId] = useState(null);
  const [error, setError] = useState(null);
  const [markingAll, setMarkingAll] = useState(false);
  const previewRef = useRef(null);

  const load = useCallback(() => {
    if (!uid) return undefined;
    let cancelled = false;
    setError(null);
    // One request for everything; the tabs filter this list in the browser,
    // so their counts stay put when you switch between them.
    getJson(`/api/notifications?firebaseUid=${encodeURIComponent(uid)}&limit=100`)
      .then((d) => {
        if (cancelled) return;
        setList(d.notifications || []);
        setUnread(d.unreadCount || 0);
      })
      .catch(() => {
        if (!cancelled) setError("We couldn't load your inbox.");
      });
    return () => { cancelled = true; };
  }, [uid]);

  useEffect(() => {
    if (!ready) return undefined;
    return load();
  }, [ready, load]);

  // Keep the nav badge in step with what this page knows.
  useEffect(() => {
    if (uid && unread != null) setUnreadCount(uid, unread);
  }, [uid, unread]);

  const tabCounts = useMemo(() => {
    const out = { all: list?.length || 0 };
    for (const n of list || []) {
      const t = typeOf(n);
      out[t] = (out[t] || 0) + 1;
    }
    return out;
  }, [list]);

  const visible = useMemo(() => {
    if (!list) return [];
    return tab === 'all' ? list : list.filter((n) => typeOf(n) === tab);
  }, [list, tab]);

  const selected = useMemo(
    () => visible.find((n) => n._id === selectedId) || visible[0] || null,
    [visible, selectedId],
  );

  async function markRead(notif) {
    if (!notif || notif.readAt || !uid) return;
    const stamp = new Date().toISOString();
    setList((prev) => (prev || []).map((n) => (n._id === notif._id ? { ...n, readAt: stamp } : n)));
    setUnread((u) => Math.max(0, (u || 0) - 1));
    try {
      await getJson(`/api/notifications/${notif._id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ firebaseUid: uid, read: true }),
      });
    } catch {
      // Not saved: show it as unread again.
      setList((prev) => (prev || []).map((n) => (n._id === notif._id ? { ...n, readAt: null } : n)));
      setUnread((u) => (u || 0) + 1);
    }
  }

  function open(notif) {
    setSelectedId(notif._id);
    markRead(notif);
    // On narrow screens the preview sits under the list; bring it into view.
    if (typeof window !== 'undefined' && window.matchMedia('(max-width: 1024px)').matches) {
      window.requestAnimationFrame(() => {
        previewRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    }
  }

  async function markAllRead() {
    if (!uid || markingAll) return;
    setMarkingAll(true);
    try {
      await getJson('/api/notifications/mark-all-read', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ firebaseUid: uid }),
      });
      const now = new Date().toISOString();
      setList((prev) => (prev || []).map((n) => ({ ...n, readAt: n.readAt || now })));
      setUnread(0);
      toast('Inbox marked as read');
    } catch {
      toast("Couldn't mark everything as read. Please try again.", { tone: 'red' });
    } finally {
      setMarkingAll(false);
    }
  }

  if (!ready) return null;

  return (
    <div className="ink-root paper-bg page-shell">
      <Head>
        <title>{unread ? `(${unread}) Inbox · Animephile` : 'Inbox · Animephile'}</title>
      </Head>
      <TopNav user={user} logout={logout} />

      <header className="page-hero">
        <div className="page-header-stack">
          <div className="reveal">
            <div className="idx" style={{ marginBottom: 6 }}>
              — EVERY EMAIL WE&apos;VE SENT YOU · IN ONE PLACE
            </div>
            <h1 className="display page-title">
              INBOX{' '}
              {unread == null ? null : unread > 0 ? (
                <><span className="accent">{unread}</span> NEW</>
              ) : (
                'ALL READ'
              )}
              <span className="jp">。</span>
            </h1>
          </div>
          <div className="reveal" style={{ display: 'flex', gap: 12, flexWrap: 'wrap', '--i': 2 }}>
            <button type="button" className="btn" onClick={markAllRead} disabled={!unread || markingAll}>
              {markingAll ? 'MARKING…' : 'MARK ALL READ'}
            </button>
            <Link href="/profile" className="btn btn-primary">EMAIL SETTINGS</Link>
          </div>
        </div>
      </header>

      <div className="filter-bar" role="tablist" aria-label="Notification type">
        {TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            className={`tab-btn${tab === t.id ? ' is-active' : ''}`}
            onClick={() => setTab(t.id)}
          >
            {t.label}
            <span className="tab-count">{tabCounts[t.id] || 0}</span>
          </button>
        ))}
      </div>

      <div className="inbox-layout">
        <div className="inbox-list">
          {error ? (
            <div style={{ padding: 'clamp(28px, 6vw, 48px) 20px', textAlign: 'center' }}>
              <div className="display" style={{ fontSize: 22 }}>SOMETHING WENT WRONG</div>
              <p style={{ color: 'var(--muted)', margin: '12px 0 0' }}>{error} Check your connection and try again.</p>
              <button type="button" className="btn btn-sm" style={{ marginTop: 16 }} onClick={load}>
                TRY AGAIN
              </button>
            </div>
          ) : list === null ? (
            <Loading />
          ) : visible.length === 0 ? (
            <div style={{ padding: 'clamp(28px, 6vw, 48px) 20px', textAlign: 'center' }}>
              <div className="display" style={{ fontSize: 24 }}>
                {list.length === 0 ? 'NO NOTIFICATIONS YET' : 'NOTHING IN THIS TAB'}
              </div>
              <p style={{ color: 'var(--muted)', margin: '12px auto 0', maxWidth: '44ch' }}>
                {list.length === 0
                  ? 'Once you follow a show, its episode alerts will land here.'
                  : 'No emails of this kind have been sent to you yet.'}
              </p>
            </div>
          ) : (
            <div key={tab} className="fade-in">
              {visible.map((n) => {
                const type = typeOf(n);
                const meta = TYPE_META[type];
                const title = titleOf(n);
                const isSelected = selected?._id === n._id;
                const isUnread = !n.readAt;
                const ep = n.episodeId ? String(n.episodeId).padStart(2, '0') : null;
                return (
                  <div
                    key={n._id}
                    className={`inbox-row${isSelected ? ' is-selected' : ''}${isUnread ? ' is-unread' : ''}`}
                    role="button"
                    tabIndex={0}
                    aria-current={isSelected ? 'true' : undefined}
                    onClick={() => open(n)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        open(n);
                      }
                    }}
                  >
                    <div className="inbox-row-marker" />
                    <div className="inbox-row-poster">
                      <PosterPlaceholder
                        title={title.split(/[:×]/)[0].trim().slice(0, 12)}
                        variant="halftone"
                        imageUrl={getPosterUrl(n.anime)}
                        alt=""
                      />
                    </div>
                    <div style={{ minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6, flexWrap: 'wrap' }}>
                        <span className={meta.chip} style={{ fontSize: 9 }}>{meta.label}</span>
                        {n.status === 'failed' && (
                          <span className="chip" style={{ fontSize: 9, borderStyle: 'dashed' }}>NOT DELIVERED</span>
                        )}
                        {isUnread && <span className="sr-only">Unread</span>}
                      </div>
                      <div className="display inbox-row-title">{title || n.subject}</div>
                      <div style={{ fontSize: 13, color: 'var(--ink-2)', lineHeight: 1.4, marginTop: 4, overflowWrap: 'anywhere' }}>
                        {n.subject}
                      </div>
                      <div className="idx" style={{ marginTop: 8 }}>{formatWhen(n.sentAt)}</div>
                    </div>
                    {ep ? (
                      <div style={{ textAlign: 'right' }}>
                        <div className="ep-badge">{ep}</div>
                        <div className="idx" style={{ marginTop: 4 }}>EP</div>
                      </div>
                    ) : (
                      <span className="idx" aria-hidden="true">→</span>
                    )}
                  </div>
                );
              })}
              <div style={{ padding: '18px 24px', textAlign: 'center' }} className="idx">
                — END OF FEED · SHOWING {visible.length} —
              </div>
            </div>
          )}
        </div>

        <div className="inbox-preview" ref={previewRef}>
          <div className="inbox-preview-inner">
            <div className="idx" style={{ marginBottom: 12 }}>— SELECTED · EMAIL PREVIEW</div>
            {selected ? (
              <EmailPreview key={selected._id} notification={selected} userEmail={user.email} />
            ) : (
              <div className="bubble bubble-plain" style={{ fontWeight: 500 }}>
                {list === null ? 'Loading your emails…' : 'Pick a notification to preview the email.'}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function EmailPreview({ notification, userEmail }) {
  const meta = TYPE_META[typeOf(notification)];
  const animeTitle = (titleOf(notification) || 'YOUR ANIME').toUpperCase();
  const lines = bodyLines(notification);
  const hasAnime = Number.isInteger(notification.malId);

  return (
    <div className="shadow-hard fade-in" style={{ background: 'var(--paper)', border: '1.5px solid var(--ink)' }}>
      <div
        style={{
          padding: '14px 18px',
          borderBottom: '1.5px solid var(--ink)',
          background: 'var(--ink)',
          color: 'var(--paper)',
        }}
      >
        <div className="mono" style={{ fontSize: 10, marginBottom: 6, color: 'var(--paper-3)', overflowWrap: 'anywhere' }}>
          FROM: ANIMEPHILE &lt;{process.env.NEXT_PUBLIC_FROM_EMAIL || 'updates@animephile.app'}&gt;
        </div>
        <div className="mono" style={{ fontSize: 10, color: 'var(--paper-3)', overflowWrap: 'anywhere' }}>
          TO: {notification.email || userEmail}
        </div>
        <div className="display" style={{ fontSize: 22, marginTop: 10, lineHeight: 1.08, overflowWrap: 'anywhere' }}>
          {notification.subject}
        </div>
      </div>

      <div style={{ padding: '24px 22px' }}>
        <Stamp size={60} fontSize={22} rotate={-8} className="stamp-in" style={{ marginBottom: 16 }}>
          {meta.stamp}
        </Stamp>

        <div className="display" style={{ fontSize: 30, lineHeight: 0.95 }}>
          {meta.headline}
          <span className="jp" style={{ fontSize: 24 }}>、</span>
        </div>
        <div className="display accent" style={{ fontSize: 22, lineHeight: 1.05, marginTop: 8, overflowWrap: 'anywhere' }}>
          {animeTitle}
        </div>

        <div style={{ fontSize: 14, lineHeight: 1.6, marginTop: 18, color: 'var(--ink-2)' }}>
          {lines.length > 0 ? (
            lines.map((line, i) => (
              <p key={i} style={{ margin: i === 0 ? 0 : '6px 0 0', overflowWrap: 'anywhere' }}>{line}</p>
            ))
          ) : (
            <p style={{ margin: 0 }}>
              {notification.status === 'failed'
                ? "We tried to send this one, but the email didn't go through."
                : 'A new episode is out. Open the show to see the details.'}
            </p>
          )}
        </div>

        {hasAnime && (
          <div style={{ display: 'flex', gap: 12, marginTop: 22, flexWrap: 'wrap' }}>
            <Link href={`/anime/${notification.malId}`} className="btn btn-primary">
              OPEN ANIME →
            </Link>
            <a
              className="btn"
              href={`https://myanimelist.net/anime/${notification.malId}`}
              target="_blank"
              rel="noopener noreferrer"
            >
              VIEW ON MAL
            </a>
          </div>
        )}

        <div className="mono" style={{ marginTop: 28, paddingTop: 18, borderTop: '1.5px solid var(--paper-3)' }}>
          <div style={{ fontSize: 11, color: 'var(--muted)', lineHeight: 1.6 }}>
            You&apos;re getting this because you follow <b>{animeTitle}</b>.<br />
            <Link href="/profile" className="text-link">Manage subscriptions and email settings</Link>
          </div>
        </div>
      </div>
    </div>
  );
}
