import { useEffect, useState } from 'react';
import Head from 'next/head';
import Link from 'next/link';
import { useRouter } from 'next/router';
import TopNav from '@/components/ui/TopNav';
import SectionHeader from '@/components/ui/SectionHeader';
import RankRow from '@/components/ui/RankRow';
import Loading from '@/components/ui/Loading';
import { useRequireAuth } from '@/lib/useRequireAuth';
import { getPosterUrl } from '@/lib/anime-utils';
import { getJson } from '@/lib/format';

const PAGE_SIZE = 25;

export default function TopPage() {
  const router = useRouter();
  const { user, logout, ready } = useRequireAuth();

  const page = Math.max(1, parseInt(router.query.page, 10) || 1);

  const [data, setData] = useState(null);
  const [loadedPage, setLoadedPage] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    // Wait for the router so a deep link to ?page=3 doesn't fetch page 1 first.
    if (!ready || !router.isReady) return undefined;
    let cancelled = false;
    setError(null);
    getJson(`/api/search?page=${page}&limit=${PAGE_SIZE}`)
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setLoadedPage(page);
      })
      .catch(() => { if (!cancelled) setError("Couldn't load the leaderboard. Please try again in a moment."); });
    return () => { cancelled = true; };
  }, [page, ready, router.isReady]);

  if (!ready) return null;

  const results = data?.results || [];
  const total = data?.total ?? 0;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const shownPage = loadedPage ?? page;
  const baseRank = (shownPage - 1) * PAGE_SIZE;
  const switching = data && loadedPage !== page && !error;

  return (
    <div className="ink-root paper-bg page-shell">
      <Head>
        <title>Top rated · Animephile</title>
      </Head>
      <TopNav user={user} logout={logout} />

      <header className="page-hero">
        <div className="halftone-fade" />
        <div className="page-header-stack">
          <div className="reveal">
            <div className="idx" style={{ marginBottom: 8 }}>
              — RANKED BY USER SCORE
            </div>
            <h1 className="display page-title">
              TOP RATED {data && <span className="accent">{total}</span>}
              <span className="jp">。</span>
            </h1>
          </div>
          {data && total > 0 && (
            <div className="bubble shadow-hard-sm reveal" style={{ maxWidth: 280, '--i': 2 }}>
              Page <b>{Math.min(page, totalPages)}</b> of <b>{totalPages}</b>.{' '}
              <b className="accent">{total}</b> anime ranked so far.
            </div>
          )}
        </div>
      </header>

      <main className="page-section">
        <SectionHeader idx="01" kicker="THE LEADERBOARD" title="EVERYTHING WE'VE GOT" jp="ランキング" />

        {error && <p className="error-note" role="alert">{error}</p>}

        {!data && !error && <Loading />}

        {data && results.length === 0 && (
          <div className="empty-state">
            <div className="display" style={{ fontSize: 22 }}>NOTHING RANKED YET</div>
            <p>
              {page > 1 ? (
                <>This page is past the end of the list. <Link href="/top" className="text-link">Back to page 1</Link></>
              ) : (
                'The leaderboard fills up as shows are added. Check back soon.'
              )}
            </p>
          </div>
        )}

        {results.length > 0 && (
          <div
            key={shownPage}
            className="rank-list fade-in"
            style={{ opacity: switching ? 0.5 : undefined, transition: 'opacity 0.2s ease' }}
            aria-busy={switching || undefined}
          >
            {results.map((r, i) => (
              <RankRow
                key={r.malId}
                rank={baseRank + i + 1}
                malId={r.malId}
                title={r.titleEnglish || r.title}
                titleJapanese={r.titleJapanese}
                genres={r.genres || []}
                status={r.status}
                episodes={r.episodes}
                score={r.score}
                cover={getPosterUrl(r)}
                followTitle={r.title}
                item={r}
              />
            ))}
          </div>
        )}

        {data && totalPages > 1 && (
          <nav
            aria-label="Pages"
            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 32, gap: 12 }}
          >
            {page > 1 ? (
              <Link href={`/top?page=${page - 1}`} className="btn">← PREV</Link>
            ) : (
              <span className="btn" aria-disabled="true">← PREV</span>
            )}
            <div className="idx">
              PAGE {Math.min(page, totalPages)} / {totalPages}
            </div>
            {page < totalPages ? (
              <Link href={`/top?page=${page + 1}`} className="btn">NEXT →</Link>
            ) : (
              <span className="btn" aria-disabled="true">NEXT →</span>
            )}
          </nav>
        )}
      </main>
    </div>
  );
}
