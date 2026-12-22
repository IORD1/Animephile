import { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import TopNav from '@/components/ui/TopNav';
import SectionHeader from '@/components/ui/SectionHeader';
import RankRow from '@/components/ui/RankRow';
import Loading from '@/components/ui/Loading';
import { useRequireAuth } from '@/lib/useRequireAuth';
import { getPosterUrl, dedupeAnime, sortByScore } from '@/lib/anime-utils';
import { getJson } from '@/lib/format';

const DAY_NAMES = ['SUNDAY', 'MONDAY', 'TUESDAY', 'WEDNESDAY', 'THURSDAY', 'FRIDAY', 'SATURDAY'];

export default function TodayPage() {
  const { user, logout, ready } = useRequireAuth();

  const [items, setItems] = useState(null);
  const [error, setError] = useState(null);

  useEffect(() => {
    if (!ready) return undefined;
    let cancelled = false;
    setError(null);
    getJson('/api/browse/today')
      .then((d) => { if (!cancelled) setItems(d.data || []); })
      .catch(() => { if (!cancelled) setError("Couldn't load today's schedule. Please try again in a moment."); });
    return () => { cancelled = true; };
  }, [ready]);

  const ranked = useMemo(() => sortByScore(dedupeAnime(items || [])), [items]);

  if (!ready) return null;

  const total = ranked.length;
  const dayName = DAY_NAMES[new Date().getDay()];

  return (
    <div className="ink-root paper-bg page-shell">
      <Head>
        <title>Drops today · Animephile</title>
      </Head>
      <TopNav user={user} logout={logout} />

      <header className="page-hero">
        <div className="halftone-fade" />
        <div className="page-header-stack">
          <div className="reveal">
            <div className="idx" style={{ marginBottom: 8 }}>
              — {dayName} · RANKED BY USER SCORE
            </div>
            <h1 className="display page-title">
              DROPS <span className="accent">TODAY</span>
              <span className="jp">。</span>
            </h1>
          </div>
          {items && (
            <div className="bubble shadow-hard-sm reveal" style={{ maxWidth: 280, '--i': 2 }}>
              <b className="accent">{total}</b> {total === 1 ? 'anime drops' : 'anime drop'} today.
              Ranked by user score, highest first.
            </div>
          )}
        </div>
      </header>

      <main className="page-section">
        <SectionHeader idx="01" kicker="THE LINEUP" title="EVERYTHING AIRING" jp="本日放送" />

        {error && <p className="error-note" role="alert">{error}</p>}

        {!items && !error && <Loading />}

        {items && total === 0 && (
          <div className="empty-state">
            <div className="display" style={{ fontSize: 22 }}>NOTHING SCHEDULED TODAY</div>
            <p>Check back tomorrow for the next batch of episodes.</p>
          </div>
        )}

        {total > 0 && (
          <div className="rank-list fade-in">
            {ranked.map((r, i) => (
              <RankRow
                key={r.mal_id}
                rank={i + 1}
                malId={r.mal_id}
                title={r.title_english || r.title}
                titleJapanese={r.title_japanese}
                genres={(r.genres || []).map((g) => g.name || g).filter(Boolean)}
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
      </main>
    </div>
  );
}
