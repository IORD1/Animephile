import { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import TopNav from '@/components/ui/TopNav';
import SectionHeader from '@/components/ui/SectionHeader';
import PosterPlaceholder from '@/components/ui/PosterPlaceholder';
import Loading from '@/components/ui/Loading';
import { useRequireAuth } from '@/lib/useRequireAuth';
import { getJson, shortStatus } from '@/lib/format';

function cleanText(text) {
  return (text || '').replace(/\s*\[Written by MAL Rewrite\]\s*$/i, '').trim();
}

export default function BuzzDetailPage() {
  const router = useRouter();
  const { id } = router.query;
  const { user, logout, ready } = useRequireAuth();

  const [manga, setManga] = useState(null);
  const [error, setError] = useState(null);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    if (!ready || !id) return undefined;
    let cancelled = false;
    setManga(null);
    setError(null);
    getJson(`/api/manga/${encodeURIComponent(id)}`)
      .then((d) => {
        if (cancelled) return;
        if (!d?.manga) throw new Error('missing manga');
        setManga(d.manga);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err.status === 404 || err.status === 400
            ? { title: 'NOT FOUND', body: "We couldn't find that manga. It may have been removed or the link is wrong." }
            : { title: 'SOMETHING WENT WRONG', body: "We couldn't load this manga right now. Please try again in a moment.", retry: true },
        );
      });
    return () => { cancelled = true; };
  }, [id, ready, reloadKey]);

  if (!ready) return null;

  if (error || !manga) {
    return (
      <div className="ink-root paper-bg page-shell">
        <Head>
          <title>Animephile</title>
        </Head>
        <TopNav user={user} logout={logout} />
        {error ? (
          <div className="page-section">
            <div className="empty-state">
              <div className="display" style={{ fontSize: 24 }}>{error.title}</div>
              <p>{error.body}</p>
              <div className="empty-state-actions">
                {error.retry && (
                  <button type="button" className="btn btn-sm btn-ink" onClick={() => setReloadKey((k) => k + 1)}>
                    TRY AGAIN
                  </button>
                )}
                <Link href="/" className="btn btn-sm">← BACK TO DISCOVER</Link>
              </div>
            </div>
          </div>
        ) : (
          <Loading />
        )}
      </div>
    );
  }

  const title = manga.titleEnglish || manga.title;
  const status = shortStatus(manga.status);
  const synopsis = cleanText(manga.synopsis);
  const background = cleanText(manga.background);
  const score = typeof manga.score === 'number' ? manga.score.toFixed(2) : null;
  const stats = [
    { l: 'SCORE', v: score ?? '—', s: score ? '/10' : '', accent: true },
    { l: 'STATUS', v: status, s: '' },
    { l: 'CHAPTERS', v: manga.chapters ?? '—', s: '' },
    { l: 'PUBLISHED', v: manga.published ? manga.published.split(' to ')[0].toUpperCase() : '—', s: '' },
  ];

  return (
    <div className="ink-root paper-bg page-shell">
      <Head>
        <title>{`${title} · Animephile`}</title>
      </Head>
      <TopNav user={user} logout={logout} />

      <nav className="breadcrumb idx" aria-label="Breadcrumb">
        <Link href="/">DISCOVER</Link>
        {' / '}
        <span>MANGA BUZZ</span>
        {' / '}
        <span style={{ color: 'var(--ink)' }}>{(title || '').toUpperCase()}</span>
      </nav>

      <div className="page-hero">
        <div className="halftone-fade" style={{ opacity: 0.1 }} />
        <div className="detail-hero">
          <div className="detail-poster-col reveal">
            <div className="shadow-hard rotate-n2 detail-poster">
              <PosterPlaceholder
                title={title?.split(':')[0]}
                jp={(manga.titleJapanese || '').slice(0, 2)}
                variant="halftone"
                imageUrl={manga.imageUrl}
                alt={`${title} cover art`}
                eager
              />
            </div>
            <div className="detail-actions">
              <a
                className="btn btn-primary btn-lg btn-block"
                href={`https://myanimelist.net/manga/${manga.malId}`}
                target="_blank"
                rel="noopener noreferrer"
              >
                READ ON MAL ↗
              </a>
              <Link href="/" className="btn btn-ghost btn-sm btn-block">
                ← BACK TO DISCOVER
              </Link>
            </div>
          </div>

          <div className="reveal" style={{ minWidth: 0, '--i': 1 }}>
            <div className="idx" style={{ marginBottom: 8 }}>
              — {(manga.genres || []).slice(0, 4).map((g) => g.toUpperCase()).join(' · ') || 'GENRES UNKNOWN'}
            </div>
            <h1 className="display detail-title">
              {title}
              <span className="accent">.</span>
            </h1>
            {manga.titleJapanese && (
              <div className="jp" lang="ja" style={{ fontSize: 'clamp(18px, 3vw, 28px)', color: 'var(--muted)', marginTop: 10 }}>
                {manga.titleJapanese}
              </div>
            )}

            <div className="chip-row" style={{ marginTop: 18 }}>
              <span className={`chip ${manga.publishing ? 'chip-red' : 'chip-ink'}`}>
                {manga.publishing ? '● PUBLISHING' : status}
              </span>
              {manga.serializations?.[0] && (
                <span className="chip">{manga.serializations[0].toUpperCase()}</span>
              )}
              {manga.chapters != null && <span className="chip">{manga.chapters} CH</span>}
              {manga.volumes != null && <span className="chip">{manga.volumes} VOL</span>}
            </div>

            {manga.authors?.length > 0 && (
              <div className="idx" style={{ marginTop: 14 }}>
                BY {manga.authors.map((a) => a.toUpperCase()).join(' · ')}
              </div>
            )}

            {synopsis && (
              <p className="detail-summary" style={{ whiteSpace: 'pre-line' }}>
                {synopsis}
              </p>
            )}

            <div className="stat-grid cols-4 detail-stats">
              {stats.map((m) => (
                <div key={m.l} className="stat-cell">
                  <div className="idx" style={{ marginBottom: 4 }}>{m.l}</div>
                  <div className={`display stat-value${m.accent ? ' accent' : ''}`}>
                    {m.v}
                    {m.s && <span style={{ fontSize: 12, color: 'var(--muted)', marginLeft: 4 }}>{m.s}</span>}
                  </div>
                </div>
              ))}
            </div>
          </div>

          <aside className="detail-side shadow-hard reveal" style={{ '--i': 2 }}>
            <div className="idx accent" style={{ marginBottom: 8 }}>— SERIALIZED IN</div>
            <div className="display" style={{ fontSize: 18, lineHeight: 1.1, marginBottom: 14, overflowWrap: 'anywhere' }}>
              {(manga.serializations || []).map((s) => s.toUpperCase()).join(' / ') || 'NOT SERIALIZED'}
            </div>
            {(manga.themes || []).length > 0 && (
              <>
                <div className="idx" style={{ color: 'var(--paper-3)', marginBottom: 6, marginTop: 12 }}>
                  THEMES
                </div>
                <div className="chip-row">
                  {manga.themes.map((t) => (
                    <span key={t} className="chip">{t.toUpperCase()}</span>
                  ))}
                </div>
              </>
            )}
            {manga.published && (
              <div className="mono" style={{ fontSize: 11, color: 'var(--paper-3)', marginTop: 18, lineHeight: 1.5 }}>
                PUBLISHED · {manga.published.toUpperCase()}
              </div>
            )}
          </aside>
        </div>
      </div>

      {background && (
        <section className="page-section">
          <SectionHeader idx="01" kicker="BEHIND THE COVER" title="BACKGROUND" jp="背景" />
          <p style={{ fontSize: 15, lineHeight: 1.7, maxWidth: 800, margin: 0, color: 'var(--ink-2)', whiteSpace: 'pre-line' }}>
            {background}
          </p>
        </section>
      )}
    </div>
  );
}
