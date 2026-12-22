import { useEffect, useMemo, useState } from 'react';
import Head from 'next/head';
import TopNav from '@/components/ui/TopNav';
import Hero from '@/components/home/Hero';
import TopRated from '@/components/home/TopRated';
import BuzzToday from '@/components/home/BuzzToday';
import HomeFooter from '@/components/home/HomeFooter';
import Login from '@/components/loginpage';
import { useAuth } from '@/lib/AuthContext';
import { useSubscriptions } from '@/lib/useSubscriptions';
import { useNavCounts } from '@/lib/useNavCounts';
import { dedupeAnime, sortByScore } from '@/lib/anime-utils';

const FEEDS = ['today', 'top', 'airing', 'manga'];
const EMPTY_FEEDS = { today: null, top: null, airing: null, manga: null };

export default function Home() {
  const { user, loading, login, logout } = useAuth();
  const { subs, subIds, loaded: subsLoaded } = useSubscriptions();
  const { unread } = useNavCounts(user?.uid);
  const uid = user?.uid || null;

  // Each feed is null until its request settles, so sections can show a
  // placeholder instead of popping in.
  const [feeds, setFeeds] = useState(EMPTY_FEEDS);

  useEffect(() => {
    if (!uid) return undefined;
    let cancelled = false;
    FEEDS.forEach((type) => {
      fetch(`/api/browse/${type}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => {
          if (!cancelled) setFeeds((prev) => ({ ...prev, [type]: d?.data || [] }));
        })
        .catch(() => {
          if (!cancelled) setFeeds((prev) => ({ ...prev, [type]: [] }));
        });
    });
    return () => {
      cancelled = true;
    };
  }, [uid]);

  const todayDeduped = useMemo(() => dedupeAnime(feeds.today || []), [feeds.today]);

  const featured = useMemo(() => {
    if (!todayDeduped.length) return [];
    const followed = todayDeduped.filter((t) => subIds.has(t.mal_id));
    const pool = followed.length >= 3 ? followed : todayDeduped;
    return sortByScore(pool).slice(0, 3);
  }, [todayDeduped, subIds]);

  const todayCount = useMemo(
    () => todayDeduped.filter((t) => subIds.has(t.mal_id)).length,
    [todayDeduped, subIds],
  );

  if (loading) return null;
  if (!user) return <Login loginfunc={login} />;

  const firstName = (user.displayName || user.email || 'You').split(/[\s@]/)[0];

  return (
    <div className="ink-root paper-bg page-shell">
      <Head>
        <title>Animephile · Never miss an episode</title>
      </Head>
      <TopNav user={user} logout={logout} />
      <Hero
        firstName={firstName}
        loading={feeds.today === null}
        todayCount={todayCount}
        totalToday={todayDeduped.length}
        subsCount={subsLoaded ? subs.length : null}
        unreadCount={unread}
        featured={featured}
      />
      <TopRated
        items={feeds.airing}
        idx="02"
        kicker="ON AIR · BY SCORE"
        title="TOP AIRING"
        jp="放送中"
        action={null}
        actionHref={null}
      />
      <TopRated items={feeds.top} idx="03" />
      <BuzzToday items={feeds.manga} />
      <HomeFooter />
    </div>
  );
}
